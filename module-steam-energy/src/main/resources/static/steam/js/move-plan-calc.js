/* ============================================================
   move-plan-calc.js — 운영 최적화 계산 (화면과 떨어진 순수 계산)

   생산계획(호기별 생산량) × 원단위 = 월 필요 스팀량
     → 날짜별 필요 스팀량 (호기별 가동시간 비례, 실적이 있는 날은 실적)
     → 보일러 배분 (폐합성 → 복합 → 유동상 → LNG 순서, 하루 최대·최소 운용량 안에서)
     → 예상 비용 (기존 화면의 정산 규칙)
   생산계획(호기별 생산량) × 버너 LNG 사용량 원단위 = 월 버너 LNG 사용량
     → 날짜별 버너 LNG 사용량 (호기별 가동시간 비례, 실적이 있는 날은 실적) × LNG 단가 = 버너 LNG 비용

   DOM·네트워크를 쓰지 않는다. 브라우저에서는 window.MovePlanCalc, Node 에서는 require 로 쓴다
   (확인: node module-steam-energy/src/test/js/move-plan-calc.test.js).
   ============================================================ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MovePlanCalc = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /**
   * 생산설비 — down: 일자별 운휴시간 필드, unit: 전년 종합 원단위 필드(energy-ratio-steam-units),
   * lngUnit: 전년 버너 LNG 사용량 원단위 필드(energy-ratio-burners, N㎥/제품톤), burner: 버너 LNG 일 실적 필드(lng-daily-usages).
   * 제지 2호기는 버너 LNG 를 쓰지 않는다 (lngUnit 없음).
   */
  const MACHINES = [
    { code: "PM-2", label: "제지2", down: "downPm2", unit: "unitPm2" },
    { code: "PM-3", label: "제지3", down: "downPm3", unit: "unitPm3", lngUnit: "lngUnitPm3", burner: "burnerPm3" },
    { code: "TM-3", label: "화장지3", down: "downTm3", unit: "unitTm3", lngUnit: "lngUnitTm3", burner: "burnerTm3" },
    { code: "TM-4", label: "화장지4", down: "downTm4", unit: "unitTm4", lngUnit: "lngUnitTm4", burner: "burnerTm4" },
    { code: "TM-5", label: "화장지5", down: "downTm5", unit: "unitTm5", lngUnit: "lngUnitTm5", burner: "burnerTm5" },
  ];
  /** 버너 LNG 를 쓰는 생산설비 */
  const LNG_MACHINES = MACHINES.filter((m) => m.lngUnit);

  /**
   * 보일러 — 배열 순서가 배분 순서다 (앞에서부터 채운다).
   * plan: 일자별 계획 스팀량(톤/일) 직접 입력 필드(비우면 자동 배분), stop: 일자별 보일러 정비 운휴시간 필드, idle: 일자별 자체 운휴시간 필드(수동), actual: 스팀생산실적(combo-daily-productions) 필드,
   * idleFee: 자체 운휴로 세우면 운휴시간당 고정비가 나가는 보일러
   */
  const BOILERS = [
    { code: "WASTE1", plan: "planWaste1", label: "폐합성 1호기", short: "폐합성1", stop: "stopWaste1", idle: "idleWaste1", actual: "wasteSteam1", idleFee: true },
    { code: "WASTE2", plan: "planWaste2", label: "폐합성 2호기", short: "폐합성2", stop: "stopWaste2", idle: "idleWaste2", actual: "wasteSteam2", idleFee: true },
    { code: "COMBO", plan: "planCombo", label: "복합보일러", short: "복합", stop: "stopCombo", idle: "idleCombo", actual: "comboSteam", idleFee: false },
    { code: "FLUID", plan: "planFluid", label: "유동상", short: "유동상", stop: "stopFluid", idle: "idleFluid", actual: "fluidizedSteam", idleFee: true },
    // LNG 는 20톤·50톤(시간당 최대) 두 대를 하나로 본다 — 단가가 같고 하루 최대 (20 + 50) × 24 = 1,680톤
    { code: "LNG", plan: "planLng", label: "LNG 보일러", short: "LNG", stop: "stopLng", idle: "idleLng", actual: "kn20+kn50", idleFee: false, lng: true },
  ];

  const EPS = 1e-6;

  function daysInMonth(year, month) {
    return new Date(year, month, 0).getDate();
  }

  /** 숫자면 그 값, 아니면 null (빈 글자·null·NaN → null) */
  function num(value) {
    if (value === null || value === undefined || value === "") return null;
    const n = typeof value === "number" ? value : Number(String(value).replace(/,/g, ""));
    return Number.isFinite(n) ? n : null;
  }

  function clampHours(value) {
    const n = num(value);
    if (n === null) return 0;
    return Math.min(24, Math.max(0, n));
  }

  /** 0 보다 큰 값들 가운데 큰 쪽 10% 의 평균 — 하루 최대 공급량 기본값 (한두 번 튄 최대값에 끌려가지 않게) */
  function topDecileAverage(values) {
    const v = (values || []).map(num).filter((n) => n !== null && n > 0).sort((a, b) => a - b);
    if (!v.length) return null;
    const top = v.slice(Math.floor(v.length * 0.9));
    return top.reduce((a, b) => a + b, 0) / top.length;
  }

  /**
   * 한 달 계산.
   *
   * input = {
   *   year, month,
   *   machines: { "PM-2": { productionTon, runtimeHours, unit, machineUnit, lngUnit }, … },  // unit = 종합 원단위(기타 포함), machineUnit = 호기 원단위(기타 제외),
   *                                                                                  // lngUnit = 버너 LNG 사용량 원단위(N㎥/제품톤)
   *   boilers:  { WASTE1: { use, maxTonDay, minTonDay, steamUnitPrice, idleHourPrice }, … },
   *   settings: { actualUntilDay, waste2BillCapTon, comboGuaranteeTon, comboBscPrice, comboAscPrice,
   *               fluidBillTonHour, fluidImprovementCost, lngM3PerTon, lngUnitPrice },
   *   days:     { 1: { downPm2, …, stopWaste1, …, idleWaste1, … }, … },     // 시간(0~24). idle* = 자체 운휴(수동)
   *   actuals:  { 1: { WASTE1, WASTE2, COMBO, FLUID, LNG, EXT, fluidRunHours,          // 톤, 없으면 null
   *                    idleHours: { WASTE1, WASTE2, FLUID } }, … },                             // 도급내역에 적힌 운휴시간
   *   burnerActuals: { 1: { "PM-3": N㎥, "TM-3": …, "TM-4": …, "TM-5": … }, … }                // 버너 LNG 일 실적, 없으면 null
   * }
   */
  function computeMonth(input) {
    const year = input.year;
    const month = input.month;
    const dim = daysInMonth(year, month);
    const settings = input.settings || {};
    const dayInput = input.days || {};
    const actualInput = input.actuals || {};

    // ── 1. 호기별 월 필요 스팀량과 시간당 스팀량 ──
    const machines = MACHINES.map((m) => {
      const src = (input.machines || {})[m.code] || {};
      const productionTon = num(src.productionTon);
      const unit = num(src.unit);   // 종합 원단위 (기타 스팀량 포함)
      const steamTon = productionTon !== null && unit !== null ? productionTon * unit : null;
      // 호기 원단위(스팀사용 원단위, 기타 제외) — 생산 운휴에 따라 빠지는 몫. 나머지(종합 − 호기)는 기타 스팀량으로 매일 고정.
      // 호기 원단위가 없으면 종합 원단위 전체를 호기 몫으로 본다 (예전 방식).
      const rawMachineUnit = num(src.machineUnit);
      const machineUnit = rawMachineUnit !== null && rawMachineUnit > 0 && unit !== null ? Math.min(rawMachineUnit, unit) : null;
      const machineTon = steamTon === null ? null : machineUnit !== null ? productionTon * machineUnit : steamTon;
      const otherTon = steamTon === null ? null : steamTon - machineTon;
      let runHours = 0;
      for (let d = 1; d <= dim; d += 1) runHours += 24 - clampHours((dayInput[d] || {})[m.down]);
      // 시간당 스팀량은 생산계획의 예상 가동시간으로 고정한다 (하루 예상 생산량 = 생산량 ÷ 가동시간 × 24).
      // 일별 표에서 운휴를 더 골라도 남은 날에 몰아 주지 않고 그 날 몫만 빠진다. 가동시간이 없으면 한 달 내내 가동으로 본다.
      const planHours = num(src.runtimeHours);
      const basisHours = planHours !== null && planHours > 0 ? planHours : dim * 24;
      const ratePerHour = machineTon !== null ? machineTon / basisHours : 0;
      const otherDaily = otherTon !== null ? otherTon / dim : 0;
      // 버너 LNG — 스팀과 같은 방식: 생산량 × 원단위 = 월 사용량, 시간당 사용량은 계획 가동시간으로 고정 (기타 몫은 없다)
      const lngUnit = m.lngUnit ? num(src.lngUnit) : null;
      const lngM3 = m.lngUnit && productionTon !== null && lngUnit !== null ? productionTon * lngUnit : null;
      const lngRatePerHour = lngM3 !== null ? lngM3 / basisHours : 0;
      return {
        lngUnit, lngM3, lngRatePerHour,
        code: m.code, label: m.label, productionTon, unit, steamTon,
        machineUnit, machineTon, otherTon, otherDaily,
        planHours, runHours, basisHours, ratePerHour,
        dailyTon: steamTon !== null ? ratePerHour * 24 + otherDaily : null,   // 하루(24시간) 예상 스팀량 = 호기 몫 + 기타
        planSteamTon: steamTon !== null ? ratePerHour * runHours + otherTon : null,   // 일별 표 운휴를 반영한 월 스팀량
        unplaced: machineTon !== null && machineTon > 0 && runHours <= 0,   // 한 달 내내 운휴로 골라 넣을 날이 없다
      };
    });
    const demandTarget = machines.some((m) => m.steamTon !== null)
      ? machines.reduce((sum, m) => sum + (m.steamTon || 0), 0) : null;

    // ── 2. 실적이 있는 날 ──
    const actualTotals = {};
    let lastActualDay = 0;
    for (let d = 1; d <= dim; d += 1) {
      const a = actualInput[d];
      if (!a) continue;
      let total = 0;
      let has = false;
      for (const key of ["WASTE1", "WASTE2", "COMBO", "FLUID", "LNG", "EXT"]) {
        const v = num(a[key]);
        if (v === null) continue;
        has = true;
        total += v;
      }
      if (!has) continue;
      actualTotals[d] = total;
      if (total > 0) lastActualDay = d;
    }
    const cutoffSetting = num(settings.actualUntilDay);
    const actualUntilDay = cutoffSetting === null ? lastActualDay : Math.min(dim, Math.max(0, Math.round(cutoffSetting)));
    const isActualDay = (d) => d <= actualUntilDay && actualTotals[d] !== undefined;

    // ── 3. 날짜별 필요 스팀량 (가동시간 비례) ──
    const modelDemand = {};
    const machineDemand = {};
    for (let d = 1; d <= dim; d += 1) {
      const row = dayInput[d] || {};
      machineDemand[d] = {};
      let sum = 0;
      for (const m of machines) {
        const down = MACHINES.find((x) => x.code === m.code).down;
        // 호기 몫은 운휴시간만큼 빠지고, 기타 스팀량은 운휴와 상관없이 매일 같다
        const v = m.ratePerHour * (24 - clampHours(row[down])) + m.otherDaily;
        machineDemand[d][m.code] = v;
        sum += v;
      }
      modelDemand[d] = sum;
    }
    // 남은 날은 보정하지 않는다 — 하루 생산량은 계획대로 고정 (월 계획 ÷ 가동시간 × 그 날 가동시간).
    // 운휴가 없으면 남은 날 합계 = 월 계획 × 남은 날 수 ÷ 그 달 일수. 실적이 많고 적음에 끌려가지 않는다.
    let actualSum = 0;
    for (let d = 1; d <= dim; d += 1) if (isActualDay(d)) actualSum += actualTotals[d];

    // ── 4. 보일러 기준값 ──
    const boilers = BOILERS.map((b) => {
      const src = (input.boilers || {})[b.code] || {};
      const maxTonDay = Math.max(0, num(src.maxTonDay) || 0);
      return {
        ...b,
        use: src.use !== false && maxTonDay > 0,
        maxTonDay,
        minTonDay: Math.min(maxTonDay, Math.max(0, num(src.minTonDay) || 0)),
        steamUnitPrice: num(src.steamUnitPrice),
        idleHourPrice: num(src.idleHourPrice),
      };
    });
    const waste2Cap = num(settings.waste2BillCapTon);
    const fluidBillTonHour = num(settings.fluidBillTonHour);

    /** 하루 필요량을 보일러에 나눈다 (계획일 배분 — 실적일 비교에도 쓴다) */
    function allocate(demand, runHours, fixed) {
      const alloc = {};
      const on = [];
      // 직접 넣은 계획값이 있는 보일러는 그 값을 먼저 쓰고, 나머지 필요량만 다른 보일러에 나눈다.
      let fixedSum = 0;
      for (const b of boilers) {
        if (fixed && fixed[b.code] !== undefined) fixedSum += fixed[b.code];
      }
      const demandBefore = demand;
      demand = Math.max(0, demand - fixedSum);
      for (const b of boilers) {
        alloc[b.code] = 0;
        if (fixed && fixed[b.code] !== undefined) { alloc[b.code] = fixed[b.code]; continue; }
        if (!b.use || runHours[b.code] <= 0) continue;
        const frac = runHours[b.code] / 24;
        const cap = b.maxTonDay * frac;
        on.push({ code: b.code, cap, min: Math.min(b.minTonDay * frac, cap) });
      }
      // 최소 운용량을 다 채울 수 없으면 뒤 순서 보일러부터 세운다 (자체 운휴).
      const dropForMinimum = (list) => {
        let minSum = list.reduce((s, x) => s + x.min, 0);
        while (minSum > demand + EPS) {
          let dropIndex = -1;
          for (let i = list.length - 1; i >= 0; i -= 1) {
            if (list[i].min > EPS) { dropIndex = i; break; }
          }
          if (dropIndex < 0) break;
          minSum -= list[dropIndex].min;
          list.splice(dropIndex, 1);
        }
        return list;
      };
      // 복합보일러를 먼저 세운다 — 용량이 커서 가장 먼저 멈춘다. 복합·LNG 없이 나머지(폐합성·유동상)로
      // 최소 운용량을 지키면서 하루 필요량을 감당할 수 있는 날은 복합(과 LNG)을 돌리지 않는다.
      const withoutCombo = dropForMinimum(on.filter((x) => x.code !== "COMBO" && x.code !== "LNG"));
      const comboStopped = on.some((x) => x.code === "COMBO")
        && withoutCombo.reduce((s, x) => s + x.cap, 0) >= demand - EPS;
      if (comboStopped) on.splice(0, on.length, ...withoutCombo);
      else dropForMinimum(on);
      let rest = demand;
      for (const x of on) {
        const v = Math.min(x.min, Math.max(0, rest));
        alloc[x.code] = v;
        rest -= v;
      }
      for (const x of on) {
        if (rest <= EPS) break;
        const add = Math.min(x.cap - alloc[x.code], rest);
        alloc[x.code] += add;
        rest -= add;
      }
      const total = Object.keys(alloc).reduce((s, k) => s + alloc[k], 0);
      return { alloc, total, shortage: rest > EPS ? rest : 0, surplus: Math.max(0, fixedSum - demandBefore) };
    }

    // ── 5. 날짜별 배분 ──
    const days = [];
    for (let d = 1; d <= dim; d += 1) {
      const row = dayInput[d] || {};
      const actual = isActualDay(d);
      const alloc = {};
      const status = {};
      const idleHours = {};
      const availHours = {};   // 정비를 뺀 시간
      const manualIdle = {};   // 일별 표에서 고른 자체 운휴시간
      const runHours = {};     // 정비·자체 운휴를 뺀, 배분에 쓰는 시간
      let demand;
      // 직접 넣은 그 날 필요 스팀량(톤/일) — 계획일에만 쓴다 (실적일은 실적 합계)
      const demandFixed = !actual && num(row.planDemand) !== null && num(row.planDemand) >= 0 ? num(row.planDemand) : null;
      let shortage = 0;
      let surplus = 0;          // 직접 넣은 계획값 합이 필요량보다 많은 양
      let ext = 0;

      const fixed = {};        // 직접 넣은 보일러 계획 스팀량(톤/일)
      const autoIdle = {};     // 직접 고르지 않았는데 규칙으로 들어간 운휴 (제지 3호기 운휴 → 복합보일러)
      for (const b of boilers) {
        availHours[b.code] = 24 - clampHours(row[b.stop]);
        let idleValue = row[b.idle];
        autoIdle[b.code] = false;
        // 제지 3호기가 운휴하면 복합보일러도 그 시간만큼 자체 운휴한다 (직접 넣은 시간과 둘 중 큰 값).
        // 빼려면 그 날 복합 정비를 넣는다 — 정비가 자체 운휴보다 먼저다.
        // 실적일은 실제로 돌린 양이 있으므로 자동으로 넣지 않는다.
        if (b.code === "COMBO" && !actual && clampHours(row.downPm3) > clampHours(idleValue)) {
          idleValue = row.downPm3;
          autoIdle[b.code] = true;
        }
        manualIdle[b.code] = Math.min(clampHours(idleValue), availHours[b.code]);
        if (manualIdle[b.code] <= 0) autoIdle[b.code] = false;
        runHours[b.code] = availHours[b.code] - manualIdle[b.code];
        // 직접 넣은 계획 스팀량 — 돌릴 시간이 남아 있을 때만 쓴다 (정비·자체 운휴로 하루 종일 세운 날은 무시)
        const planValue = num(row[b.plan]);
        if (planValue !== null && planValue >= 0 && runHours[b.code] > EPS) fixed[b.code] = planValue;
      }

      if (actual) {
        const a = actualInput[d] || {};
        for (const b of boilers) alloc[b.code] = Math.max(0, num(a[b.code]) || 0);
        ext = Math.max(0, num(a.EXT) || 0);
        demand = actualTotals[d];
      } else {
        demand = demandFixed !== null ? demandFixed : modelDemand[d];
        const planned = allocate(demand, runHours, fixed);
        Object.assign(alloc, planned.alloc);
        shortage = planned.shortage;
        surplus = planned.surplus;
      }
      // 실적일에도 계획이었다면 어땠을지 — 일별 표 '비교' 에 쓴다
      const plan = actual ? Object.assign({ demand: modelDemand[d] }, allocate(modelDemand[d], runHours, fixed)) : null;

      // 유동상 정산 가동시간: 실적일에 가동시간 실적이 있으면 그 값, 아니면 돌린 날의 가용시간
      const actualFluidHours = actual ? num((actualInput[d] || {}).fluidRunHours) : null;
      const fluidRunHours = actualFluidHours !== null
        ? Math.min(24, Math.max(0, actualFluidHours)) : (alloc.FLUID > EPS ? runHours.FLUID : 0);

      const recordedIdle = actual ? ((actualInput[d] || {}).idleHours || {}) : {};
      const idleRecorded = {};
      for (const b of boilers) {
        // 스팀을 보내지 않았어도 보일러를 돌린 시간(유동상 가동시간 실적)은 운휴가 아니다.
        const ranHours = b.code === "FLUID" ? fluidRunHours : 0;
        // 고른 자체 운휴시간 + 스팀을 받지 않은 나머지 시간
        const auto = b.idleFee && alloc[b.code] <= EPS ? Math.max(0, runHours[b.code] - ranHours) : 0;
        // 고정비가 없는 보일러(복합 · LNG)도 직접 고른 · 자동 자체 운휴시간은 센다 (비용은 0)
        let idle = b.idleFee ? manualIdle[b.code] + auto : manualIdle[b.code];
        // 실적일: 도급내역에 운휴시간이 적혀 있으면 그 값이 실제 정산이다. 이 화면에서 정비로 고른 시간은 그래도 뺀다.
        const recorded = b.idleFee ? num(recordedIdle[b.code]) : null;
        idleRecorded[b.code] = recorded !== null;
        if (recorded !== null) idle = Math.min(Math.max(0, recorded), availHours[b.code]);
        if (alloc[b.code] > EPS) status[b.code] = "run";
        else if (availHours[b.code] <= 0) status[b.code] = "maint";        // 보일러 정비 — 고정비 없음
        else if (manualIdle[b.code] >= availHours[b.code] - EPS) status[b.code] = "idle";   // 일별 표에서 고른 자체 운휴
        else if (idle > EPS) status[b.code] = b.use ? "idle" : "unused";   // 자체 운휴 · 미가동 — 고정비 발생
        else status[b.code] = "off";
        idleHours[b.code] = idle;
      }
      // 생산계획이 없는 달의 남은 날은 계획을 세우지 않은 날이다 — 배분도 운휴 고정비도 계산하지 않는다.
      const noPlan = !actual && demandTarget === null && demandFixed === null;
      if (noPlan) {
        for (const b of boilers) {
          idleHours[b.code] = 0;
          status[b.code] = availHours[b.code] <= 0 ? "maint" : manualIdle[b.code] > EPS ? "idle" : "off";
        }
      }

      const total = boilers.reduce((s, b) => s + alloc[b.code], 0) + ext;
      const scaled = {};
      for (const m of machines) scaled[m.code] = machineDemand[d][m.code];
      days.push({
        day: d, isActual: actual, noPlan, demandModel: modelDemand[d], demandFixed, demand, machineDemand: scaled,
        alloc, ext, total, shortage, surplus, fixed: actual ? {} : fixed, status, idleHours, idleRecorded, availHours, manualIdle, autoIdle, runHours, fluidRunHours, plan,
        lng: alloc.LNG,
        waste2BillTon: waste2Cap !== null ? Math.min(alloc.WASTE2, waste2Cap) : alloc.WASTE2,
      });
    }

    // ── 6. 월 합계와 비용 ──
    const sumOf = (pick) => days.reduce((s, x) => s + pick(x), 0);
    const totalSteam = sumOf((x) => x.total);
    const planSum = sumOf((x) => (x.isActual ? 0 : x.total));
    const shortageSum = sumOf((x) => x.shortage);
    const lngM3PerTon = num(settings.lngM3PerTon);
    const lngUnitPrice = num(settings.lngUnitPrice);

    const comboTons = sumOf((x) => x.alloc.COMBO);
    const guaranteeFull = num(settings.comboGuaranteeTon);
    const bscPrice = num(settings.comboBscPrice);
    const ascPrice = num(settings.comboAscPrice);
    const hasGuarantee = guaranteeFull !== null && guaranteeFull > 0;
    // 복합보일러를 정비로 세운 시간은 보일러 쪽 사정이라 그만큼 보증량을 줄인다 (자체 운휴가 아니면 기본 금액이 없다).
    const comboMaintHours = sumOf((x) => 24 - x.availHours.COMBO);
    const guarantee = hasGuarantee ? guaranteeFull * (1 - comboMaintHours / (dim * 24)) : null;
    // 새 계약(2026-11~): 보증량 = BSCⅠ + BSCⅡ. BSCⅡ 몫은 단가가 따로이고, 정비로 보증량이 줄면 같은 비율로 준다.
    const bsc2Price = num(settings.comboBsc2Price);
    const bsc2Full = hasGuarantee && bsc2Price !== null ? Math.min(guaranteeFull, Math.max(0, num(settings.comboBsc2Ton) || 0)) : 0;
    const bsc2Tons = bsc2Full > 0 ? bsc2Full * (guarantee / guaranteeFull) : 0;
    const bscTons = hasGuarantee ? guarantee : comboTons;
    const combo = {
      tons: comboTons,
      guaranteeFull: hasGuarantee ? guaranteeFull : null,
      maintHours: comboMaintHours,
      guarantee: hasGuarantee ? guarantee : null,
      shortfall: hasGuarantee ? Math.max(0, guarantee - comboTons) : 0,   // 보증량 미달 — 쓰지 않아도 내는 양
      excess: hasGuarantee ? Math.max(0, comboTons - guarantee) : 0,
      bscTons, bsc2Tons,
      bscPrice, bsc2Price, ascPrice,
      bscCost: bscPrice === null ? null : bscPrice * (bscTons - bsc2Tons) + (bsc2Tons > 0 ? bsc2Price * bsc2Tons : 0),
      ascCost: !hasGuarantee ? 0 : (ascPrice === null ? null : ascPrice * Math.max(0, comboTons - guarantee)),
    };

    const boilerTotals = boilers.map((b) => {
      const tons = sumOf((x) => x.alloc[b.code]);
      const idle = sumOf((x) => x.idleHours[b.code]);
      const maintHours = sumOf((x) => 24 - x.availHours[b.code]);
      const runDays = days.filter((x) => x.alloc[b.code] > EPS).length;
      let billTons = tons;
      let steamCost = null;
      let extraCost = 0;
      const notes = [];
      if (b.code === "WASTE2") {
        billTons = sumOf((x) => x.waste2BillTon);
        if (waste2Cap !== null && billTons < tons - EPS) notes.push(`하루 ${fmt(waste2Cap)}톤까지만 정산`);
      }
      if (b.code === "FLUID" && fluidBillTonHour !== null) {
        billTons = sumOf((x) => x.fluidRunHours) * fluidBillTonHour;
        notes.push(`가동 ${fmt(sumOf((x) => x.fluidRunHours))}시간 × ${fluidBillTonHour.toFixed(1)}톤/시간으로 정산`);
      }
      if (b.code === "COMBO") {
        steamCost = combo.bscCost === null || combo.ascCost === null ? null : combo.bscCost + combo.ascCost;
        billTons = combo.bscTons + combo.excess;
        if (combo.maintHours > EPS && hasGuarantee) notes.push(`보일러 정비 ${fmt(combo.maintHours)}시간만큼 보증량을 줄임 (${fmt(combo.guaranteeFull)} → ${fmt(combo.guarantee)}톤)`);
        if (combo.bsc2Tons > EPS) notes.push(`BSCⅠ ${fmt(combo.bscTons - combo.bsc2Tons)}톤 + BSCⅡ ${fmt(combo.bsc2Tons)}톤`);
        if (combo.shortfall > EPS) notes.push(`보증량 ${fmt(combo.guarantee)}톤에 ${fmt(combo.shortfall)}톤 미달 — 보증량만큼 정산`);
        else if (combo.excess > EPS) notes.push(`보증량 초과 ${fmt(combo.excess)}톤은 ASC 단가`);
      } else if (b.lng) {
        const m3 = lngM3PerTon === null ? null : tons * lngM3PerTon;
        steamCost = m3 === null || lngUnitPrice === null ? null : m3 * lngUnitPrice;
        if (tons > EPS && m3 !== null) notes.push(`LNG ${fmt(m3)} N㎥`);
      } else {
        steamCost = b.steamUnitPrice === null ? (billTons > EPS ? null : 0) : billTons * b.steamUnitPrice;
      }
      if (b.code === "FLUID") extraCost = Math.max(0, num(settings.fluidImprovementCost) || 0);
      const idleCost = !b.idleFee ? 0 : (b.idleHourPrice === null ? (idle > EPS ? null : 0) : idle * b.idleHourPrice);
      const cost = steamCost === null || idleCost === null ? null : steamCost + idleCost + extraCost;
      return {
        code: b.code, label: b.label, short: b.short, use: b.use, idleFee: b.idleFee,
        maxTonDay: b.maxTonDay, minTonDay: b.minTonDay,
        tons, billTons, runDays, idleHours: idle, maintHours,
        steamCost, idleCost, extraCost, cost,
        costPerTon: cost !== null && tons > EPS ? cost / tons : null,
        notes,
      };
    });
    const extTons = sumOf((x) => x.ext);
    const costKnown = boilerTotals.every((b) => b.cost !== null);
    const costTotal = boilerTotals.reduce((s, b) => s + (b.cost || 0), 0);

    // ── 7. 버너 LNG (공정 LNG) — 설비별 사용량 × LNG 단가 ──
    // 실적 반영일 안에서 버너 LNG 실적이 있는 날은 실적, 나머지는 계획(시간당 사용량 × 그 날 가동시간).
    const burnerInput = input.burnerActuals || {};
    const burnerMachines = machines.filter((m) => LNG_MACHINES.some((x) => x.code === m.code));
    const burnerTarget = burnerMachines.some((m) => m.lngM3 !== null)
      ? burnerMachines.reduce((s, m) => s + (m.lngM3 || 0), 0) : null;
    const burnerDays = [];
    for (let d = 1; d <= dim; d += 1) {
      const row = dayInput[d] || {};
      const a = burnerInput[d];
      const actual = d <= actualUntilDay && !!a && burnerMachines.some((m) => num(a[m.code]) !== null);
      const noPlan = !actual && burnerTarget === null;
      const use = {};
      const plan = {};
      let total = 0;
      let planTotal = 0;
      for (const m of burnerMachines) {
        const down = MACHINES.find((x) => x.code === m.code).down;
        plan[m.code] = m.lngRatePerHour * (24 - clampHours(row[down]));
        use[m.code] = actual ? Math.max(0, num(a[m.code]) || 0) : plan[m.code];
        total += use[m.code];
        planTotal += plan[m.code];
      }
      burnerDays.push({
        day: d, isActual: actual, noPlan, machine: use, plan, total, planTotal,
        cost: lngUnitPrice === null ? null : total * lngUnitPrice,
      });
    }
    const burnerTotalM3 = burnerDays.reduce((s, x) => s + x.total, 0);
    const burner = {
      unitPrice: lngUnitPrice,
      target: burnerTarget,                                             // 생산량 × 원단위 합 (월 계획)
      machines: burnerMachines.map((m) => {
        const totalM3 = burnerDays.reduce((s, x) => s + x.machine[m.code], 0);
        return {
          code: m.code, label: m.label, productionTon: m.productionTon, unit: m.lngUnit, m3: m.lngM3,
          dailyM3: m.lngM3 !== null ? m.lngRatePerHour * 24 : null,     // 하루(24시간) 예상 사용량
          totalM3,                                                      // 일별 표 합 (실적일 실적 + 계획일 계획, 운휴 반영)
          cost: lngUnitPrice === null ? null : totalM3 * lngUnitPrice,
          planCost: m.lngM3 === null || lngUnitPrice === null ? null : m.lngM3 * lngUnitPrice,   // 월 계획(생산량 × 원단위) 기준
          costPerTon: m.lngUnit === null || lngUnitPrice === null ? null : m.lngUnit * lngUnitPrice,   // 사용비용 원단위(원/제품톤)
        };
      }),
      days: burnerDays,
      actualDays: burnerDays.filter((x) => x.isActual).length,
      totalM3: burnerTotalM3,
      actualM3: burnerDays.reduce((s, x) => s + (x.isActual ? x.total : 0), 0),
      cost: lngUnitPrice === null ? null : burnerTotalM3 * lngUnitPrice,
    };

    return {
      year, month, daysInMonth: dim,
      machines, demandTarget,
      actualUntilDay, lastActualDay, actualSum, planSum,
      actualPlanSum: days.reduce((s, x) => s + (x.plan ? x.plan.demand : 0), 0),   // 실적일의 계획 필요량 합 (예상치 실적치 비교)
      totalSteam, diff: demandTarget === null ? null : totalSteam - demandTarget,
      shortageSum, lngTons: sumOf((x) => x.lng), extTons,
      days, boilers: boilerTotals, combo,
      costTotal, costKnown, costPerTon: totalSteam > EPS ? costTotal / totalSteam : null,
      burner,
      fuelCostTotal: costTotal + (burner.cost || 0),   // 스팀 비용 + 버너 LNG 비용
    };
  }

  function fmt(value) {
    return Math.round(value).toLocaleString("ko-KR");
  }

  return { MACHINES, LNG_MACHINES, BOILERS, daysInMonth, num, topDecileAverage, computeMonth };
});
