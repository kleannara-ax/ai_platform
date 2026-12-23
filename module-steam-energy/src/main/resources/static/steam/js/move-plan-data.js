/* ============================================================
   move-plan-data.js — 운영 최적화 자료 불러오기 (화면 공용)

   운영 최적화 › 최적화(energy-move-plan.html)와 운영 최적화 › 연료비 요약(energy-move-summary.html)이
   같은 값으로 계산하도록, 저장값·다른 화면 값 불러오기와 기본값 채우기(resolve)를 여기에 모았다.
   계산은 move-plan-calc.js 가 한다 (window.MovePlanCalc). 이 파일은 화면(DOM)을 건드리지 않는다.

   · 저장한 값: 호기별 생산계획, 보일러 기준값, 월 기준값, 일자별 운휴 (/steam-energy-api/move-plan-*)
   · 가져다 쓰는 값 (다른 화면, 읽기만):
       전년 종합 원단위        /energy-ratio-steam-units        (연료비 배분비율 › 종합 원단위 › 기타 스팀량 포함)
       전년 버너 LNG 원단위    /energy-ratio-burners            (연료비 배분비율 › 버너 LNG › 사용량 원단위 · LNG 단가)
       보일러별 일 실적        /combo-daily-productions         (복합보일러 › 스팀생산실적)
       폐합성 2호기 실 스팀량  /incinerator-contract-dailies    (스팀생산실적의 2호 칸이 비어 있을 때)
       유동상 도급 스팀량      /fluidized-contract-dailies      (정산 톤/시간 기본값)
       LNG 사용량              /lng-daily-usages                (스팀 톤당 LNG 사용량 기본값 · 버너 LNG 일 실적)
       유동상 설비개선비       /fluidized-months                (월별 운영내역 › 도급비 원단위: 설비개선비용 − 차감비 + 추가 지급분, 천원)
       단가                    /prices/year/{연도}              (단가 입력)

   사용:
     const ctx = await MovePlanData.load(2026);          // { yd, prev } — 그 해와 전년(2년 전 원단위 포함)
     const { resolved, result } = MovePlanData.compute(2026, 11, ctx.yd, ctx.prev);
     MovePlanData.clearCache();                           // 엑셀을 올린 뒤 다시 읽을 때
   ============================================================ */
(function (global) {
  "use strict";

  const Api = global.SteamEnergyApi;
  const Calc = global.MovePlanCalc;
  if (!Api || !Calc) return;

  const num = Calc.num;
  const MACHINES = Calc.MACHINES;
  const BOILERS = Calc.BOILERS;
  const iso = (y, m, d) => Api.isoDate(y, m, d);
  const yearCache = new Map();

  /** 기본값 — 하루 최대는 사람이 세운 계획서 기준(폐합성2 384, 복합 1,704, 유동상 432)으로 고정, LNG 는 설비 용량 */
  const FALLBACK = {
    maxTonDay: { WASTE1: 0, WASTE2: 384, COMBO: 1704, FLUID: 432, LNG: 1680 },   // LNG = (20 + 50톤/시간) × 24
    minTonDay: { WASTE1: 0, WASTE2: 336, COMBO: 0, FLUID: 300, LNG: 0 },
    waste2BillCapTon: 336,
    fluidBillTonHour: 21.1,
    lngM3PerTon: 66,
  };
  const STEAM_PRICE_CODE = { WASTE2: "waste2_steam", FLUID: "fluid_steam" };
  const IDLE_PRICE_CODE = { WASTE1: "waste1_fixed_hr", WASTE2: "waste2_fixed_hr", FLUID: "fluid_fixed_hr" };

  function loadYear(year) {
    if (!yearCache.has(year)) yearCache.set(year, fetchYear(year));
    return yearCache.get(year);
  }

  async function fetchYear(year) {
    const failed = [];
    const get = (path) => Api.get(path).catch((error) => {
      console.warn("[move-plan] 불러오기 실패", path, error);
      failed.push(path);
      return [];
    });
    const [machines, boilers, months, days, production, contract, fluidContract, lng, prices, units, fluidMonths, burners] = await Promise.all([
      get(`/move-plan-machines?year=${year}`),
      get(`/move-plan-boilers?year=${year}`),
      get(`/move-plan-months?year=${year}`),
      get(`/move-plan-days?year=${year}`),
      get(`/combo-daily-productions?year=${year}`),
      get(`/incinerator-contract-dailies?year=${year}`),
      get(`/fluidized-contract-dailies?year=${year}`),
      get(`/lng-daily-usages?year=${year}`),
      get(`/prices/year/${year}`),
      get(`/energy-ratio-steam-units?year=${year}`),
      get(`/fluidized-months?year=${year}`),
      get(`/energy-ratio-burners?year=${year}`),
    ]);
    const byDate = (rows, field) => {
      const map = new Map();
      (rows || []).forEach((row) => map.set(String(row[field || "usageDate"]).slice(0, 10), row));
      return map;
    };
    const priceMap = new Map();
    (prices || []).forEach((p) => priceMap.set(`${p.itemCode}|${p.monthNo}`, num(p.priceValue)));
    return {
      year, failed,
      machines: new Map((machines || []).map((r) => [`${r.monthNo}|${r.machineCode}`, r])),
      boilers: new Map((boilers || []).map((r) => [`${r.monthNo}|${r.boilerCode}`, r])),
      months: new Map((months || []).map((r) => [r.monthNo, r])),
      days: byDate(days, "planDate"),
      production: byDate(production),
      contract: byDate(contract),
      fluidContract: byDate(fluidContract),
      lng: byDate(lng),
      prices: priceMap,
      units: new Map((units || []).map((r) => [r.monthNo, r])),
      fluidMonths: new Map((fluidMonths || []).map((r) => [r.monthNo, r])),
      burners: new Map((burners || []).map((r) => [r.monthNo, r])),
    };
  }

  /** 원단위만 필요한 해(2년 전) — 종합 원단위 표만 읽는다 */
  const unitCache = new Map();
  function loadUnits(year) {
    if (!unitCache.has(year)) {
      unitCache.set(year, Api.get(`/energy-ratio-steam-units?year=${year}`)
        .then((rows) => new Map((rows || []).map((r) => [r.monthNo, r])))
        .catch((error) => { console.warn("[move-plan] 원단위 불러오기 실패", year, error); return new Map(); }));
    }
    return unitCache.get(year);
  }

  /** 버너 LNG 원단위만 필요한 해(2년 전) — 연료비 배분비율 › 버너 LNG 표만 읽는다 */
  const burnerCache = new Map();
  function loadBurners(year) {
    if (!burnerCache.has(year)) {
      burnerCache.set(year, Api.get(`/energy-ratio-burners?year=${year}`)
        .then((rows) => new Map((rows || []).map((r) => [r.monthNo, r])))
        .catch((error) => { console.warn("[move-plan] 버너 LNG 원단위 불러오기 실패", year, error); return new Map(); }));
    }
    return burnerCache.get(year);
  }

  /**
   * 호기 원단위(기타 스팀량 제외) — 원단위 일지 › 스팀사용 원단위와 같은 식.
   * 월 원단위(톤/톤) = 그 달 스팀 합(톤) × 1000 ÷ 생산량 합(kg).
   * 스팀: 제지2 = Main + Coater, 제지3 = Main + Coater + 디스퍼져(공통값) + Ventilation, 화장지 = 스팀.
   * 반환: Map(월 → { "PM-2": 원단위 | null, … })
   */
  const machineUnitCache = new Map();
  function loadMachineUnits(year) {
    if (!machineUnitCache.has(year)) {
      const fail = (path) => (error) => { console.warn("[move-plan] 호기 원단위 불러오기 실패", path, error); return []; };
      machineUnitCache.set(year, Promise.all([
        Api.get(`/unit-daily-usages?year=${year}`).catch(fail("unit-daily-usages")),
        Api.get(`/unit-daily-commons?year=${year}`).catch(fail("unit-daily-commons")),
      ]).then(([usages, commons]) => {
        const sums = new Map();   // "월|호기" → { steam, kg }
        const add = (month, code, steam, kg) => {
          const key = `${month}|${code}`;
          const t = sums.get(key) || { steam: 0, kg: 0 };
          t.steam += steam; t.kg += kg;
          sums.set(key, t);
        };
        (usages || []).forEach((r) => {
          const month = Number(String(r.usageDate).slice(5, 7));
          const v = (f) => num(r[f]) || 0;
          const steam = r.machineCode === "PM-2" ? v("mainSteam") + v("coaterSteam")
            : r.machineCode === "PM-3" ? v("mainSteam") + v("coaterSteam") + v("ventilationSteam")
            : v("steam");
          add(month, r.machineCode, steam, v("productionKg"));
        });
        (commons || []).forEach((r) => add(Number(String(r.usageDate).slice(5, 7)), "PM-3", num(r.disperserTotal) || 0, 0));
        const byMonth = new Map();
        for (let m = 1; m <= 12; m += 1) {
          const units = {};
          MACHINES.forEach((x) => {
            const t = sums.get(`${m}|${x.code}`);
            units[x.code] = t && t.kg > 0 && t.steam > 0 ? (t.steam * 1000) / t.kg : null;
          });
          byMonth.set(m, units);
        }
        return byMonth;
      }));
    }
    return machineUnitCache.get(year);
  }

  /** 그 날의 보일러별 실적. 값이 하나도 없으면 null. */
  function actualOf(yd, date) {
    const p = yd.production.get(date);
    if (!p) return null;
    let waste2 = num(p.wasteSteam2);
    if (waste2 === null) {
      const c = yd.contract.get(date);   // 스팀생산실적의 2호 칸이 비어 있으면 도급내역 실 스팀량을 따른다
      if (c) waste2 = num(c.realSteam2);
    }
    const contract = yd.contract.get(date) || {};
    const fluidContract = yd.fluidContract.get(date) || {};
    const a = {
      WASTE1: num(p.wasteSteam1), WASTE2: waste2, COMBO: num(p.comboSteam), FLUID: num(p.fluidizedSteam),
      LNG: num(p.kn20) === null && num(p.kn50) === null ? null : (num(p.kn20) || 0) + (num(p.kn50) || 0), EXT: num(p.externalSteam), fluidRunHours: num(p.runtimeFluidized),
      // 도급내역 화면에 적힌 운휴시간 — 있으면 그 날의 고정비는 이 시간으로 계산한다
      idleHours: { WASTE1: num(contract.u1Runtime), WASTE2: num(contract.u2Runtime), FLUID: num(fluidContract.stopHours) },
    };
    const has = ["WASTE1", "WASTE2", "COMBO", "FLUID", "LNG", "EXT"].some((k) => a[k] !== null);
    return has ? a : null;
  }

  /** 단가 입력 값 — 그 달에 없으면 가장 가까운 앞 달 (최대 24개월) */
  function priceOf(code, year, month, yd, prev) {
    let y = year;
    let m = month;
    for (let i = 0; i < 24; i += 1) {
      const source = y === yd.year ? yd : (prev && y === prev.year ? prev : null);
      if (!source) break;
      const v = source.prices.get(`${code}|${m}`);
      if (v !== null && v !== undefined) return { value: v, exact: i === 0, ym: `${y}-${String(m).padStart(2, "0")}` };
      m -= 1;
      if (m < 1) { m = 12; y -= 1; }
    }
    return { value: null, exact: false, ym: null };
  }

  /**
   * 유동상 설비개선비(원/월) 기본값 — 월별 운영내역 › 도급비 원단위의 설비개선비용 − 차감비 + 추가 지급분 (천원 → 원).
   * 그 달에 세 칸이 모두 비어 있으면 가장 가까운 앞 달 (최대 12개월).
   */
  function fluidImprovementOf(year, month, yd, prev) {
    let y = year;
    let m = month;
    for (let i = 0; i < 13; i += 1) {
      const source = y === yd.year ? yd : (prev && y === prev.year ? prev : null);
      const row = source && source.fluidMonths ? source.fluidMonths.get(m) : null;
      if (row) {
        const imp = num(row.improvementCost), ded = num(row.deductionCost), extra = num(row.extraPayment);
        if (imp !== null || ded !== null || extra !== null) {
          return { value: ((imp || 0) - (ded || 0) + (extra || 0)) * 1000, exact: i === 0, ym: `${y}-${String(m).padStart(2, "0")}`,
            parts: { imp, ded, extra } };
        }
      }
      m -= 1;
      if (m < 1) { m = 12; y -= 1; }
    }
    return { value: null, exact: false, ym: null, parts: null };
  }

  /** 계획 달 직전 12개월의 실적 요약 — 참고 열(실적)과 정산 기준 기본값의 근거 */
  function recentStats(year, month, yd, prev) {
    const daily = {};
    const monthly = {};
    BOILERS.forEach((b) => { daily[b.code] = []; monthly[b.code] = new Map(); });
    let fluidBill = 0, fluidHours = 0, lngM3 = 0, lngSteam = 0;
    let y = year;
    let m = month;
    for (let i = 0; i < 12; i += 1) {
      m -= 1;
      if (m < 1) { m = 12; y -= 1; }
      const source = y === yd.year ? yd : (prev && y === prev.year ? prev : null);
      if (!source) continue;
      const dim = Calc.daysInMonth(y, m);
      for (let d = 1; d <= dim; d += 1) {
        const date = iso(y, m, d);
        const a = actualOf(source, date);
        if (a) {
          BOILERS.forEach((b) => {
            const v = a[b.code];
            if (v === null || v <= 0) return;
            daily[b.code].push(v);
            const key = `${y}-${m}`;
            monthly[b.code].set(key, (monthly[b.code].get(key) || 0) + v);
          });
          const contractRow = source.fluidContract.get(date);
          const billed = contractRow ? num(contractRow.steamTon) : null;
          if (billed !== null && billed > 0 && a.fluidRunHours !== null && a.fluidRunHours > 0) {
            fluidBill += billed;
            fluidHours += a.fluidRunHours;
          }
          const lngRow = source.lng.get(date);
          const steam = a.LNG || 0;
          if (lngRow && steam > 0) {
            const gas = (num(lngRow.boiler20t1) || 0) + (num(lngRow.boiler20t2) || 0) + (num(lngRow.boiler50t) || 0);
            if (gas > 0) { lngM3 += gas; lngSteam += steam; }
          }
        }
      }
    }
    const stats = { topAverage: {}, monthMax: {}, days: {} };
    BOILERS.forEach((b) => {
      stats.topAverage[b.code] = Calc.topDecileAverage(daily[b.code]);
      stats.days[b.code] = daily[b.code].length;
      const sums = Array.from(monthly[b.code].values());
      stats.monthMax[b.code] = sums.length ? Math.max.apply(null, sums) : null;
    });
    stats.fluidBillTonHour = fluidHours > 0 ? fluidBill / fluidHours : null;
    stats.lngM3PerTon = lngSteam > 0 ? lngM3 / lngSteam : null;
    return stats;
  }

  /** 저장값 + 기본값 → 계산에 넣을 값 */
  function resolve(year, month, yd, prev) {
    const dim = Calc.daysInMonth(year, month);
    const stats = recentStats(year, month, yd, prev);
    const lastYearUnits = prev ? prev.units : new Map();
    const unitRow = lastYearUnits.get(month) || {};
    // 버너 LNG 사용량 원단위(N㎥/제품톤) — 전년 같은 달, 없으면 2년 전 같은 달 (연료비 배분비율 › 버너 LNG)
    const burnerRow = (prev && prev.burners ? prev.burners.get(month) : null) || {};
    const olderBurnerRow = (prev && prev.olderBurners ? prev.olderBurners.get(month) : null) || {};

    const machines = {};
    MACHINES.forEach((m) => {
      const saved = yd.machines.get(`${month}|${m.code}`) || {};
      // 전년 같은 달 → 없으면 2년 전 같은 달 → 그것도 없으면 비워 두고 '입력 필요'로 표시한다 (평균으로 채우지 않음)
      const positive = (v) => (v !== null && v > 0 ? v : null);
      let lastYear = positive(num(unitRow[m.unit]));
      let source = lastYear !== null ? "lastYear" : null;
      if (lastYear === null && prev && prev.olderUnits) {
        lastYear = positive(num((prev.olderUnits.get(month) || {})[m.unit]));
        if (lastYear !== null) source = "twoYearsAgo";
      }
      const override = num(saved.unitOverride);
      // 호기 원단위(기타 제외): 전년 같은 달 → 2년 전 같은 달 → 없으면 종합 원단위 전체를 호기 몫으로 본다
      let machineUnit = positive(((prev && prev.machineUnits && prev.machineUnits.get(month)) || {})[m.code]);
      let machineUnitSource = machineUnit !== null ? "lastYear" : null;
      if (machineUnit === null && prev && prev.olderMachineUnits) {
        machineUnit = positive((prev.olderMachineUnits.get(month) || {})[m.code]);
        if (machineUnit !== null) machineUnitSource = "twoYearsAgo";
      }
      let lastYearLng = null;
      let lastYearLngSource = null;
      let lastYearLngPrice = null;     // 그 원단위가 나온 달의 버너 LNG 단가(원/N㎥) — 전년 사용비용 원단위(천원/제품톤) 참고용
      if (m.lngUnit) {
        lastYearLng = positive(num(burnerRow[m.lngUnit]));
        if (lastYearLng !== null) { lastYearLngSource = "lastYear"; lastYearLngPrice = num(burnerRow.lngPrice); }
        else {
          lastYearLng = positive(num(olderBurnerRow[m.lngUnit]));
          if (lastYearLng !== null) { lastYearLngSource = "twoYearsAgo"; lastYearLngPrice = num(olderBurnerRow.lngPrice); }
        }
      }
      const lngOverride = m.lngUnit ? num(saved.lngUnitOverride) : null;
      machines[m.code] = {
        lngUnitOverride: lngOverride, lastYearLngUnit: lastYearLng, lastYearLngSource, lastYearLngPrice,
        lngUnit: !m.lngUnit ? null : lngOverride !== null ? lngOverride : lastYearLng,
        machineUnit, machineUnitSource,
        productionTon: num(saved.productionTon), runtimeHours: num(saved.runtimeHours), planKind: saved.planKind || null,
        unitOverride: override, lastYearUnit: lastYear, lastYearSource: source,
        unit: override !== null ? override : lastYear,
      };
    });

    const boilers = {};
    BOILERS.forEach((b) => {
      const saved = yd.boilers.get(`${month}|${b.code}`) || {};
      const defaults = {
        use: b.code !== "WASTE1",
        maxTonDay: FALLBACK.maxTonDay[b.code],
        minTonDay: FALLBACK.minTonDay[b.code],
        steamUnitPrice: STEAM_PRICE_CODE[b.code] ? priceOf(STEAM_PRICE_CODE[b.code], year, month, yd, prev).value : null,
        idleHourPrice: IDLE_PRICE_CODE[b.code] ? priceOf(IDLE_PRICE_CODE[b.code], year, month, yd, prev).value : null,
      };
      const pick = (field) => (num(saved[field]) !== null ? num(saved[field]) : defaults[field]);
      boilers[b.code] = {
        saved, defaults,
        use: saved.useYn === "Y" ? true : saved.useYn === "N" ? false : defaults.use,
        maxTonDay: pick("maxTonDay"), minTonDay: pick("minTonDay"),
        steamUnitPrice: pick("steamUnitPrice"), idleHourPrice: pick("idleHourPrice"),
      };
    });

    const savedMonth = yd.months.get(month) || {};
    const bsc = priceOf("comb_bsc", year, month, yd, prev).value;
    const bscFactor = priceOf("comb_bsc_factor", year, month, yd, prev).value;
    const asc = priceOf("comb_asc", year, month, yd, prev).value;
    const ascFactor = priceOf("comb_asc_factor", year, month, yd, prev).value;
    const improvement = fluidImprovementOf(year, month, yd, prev);
    const settingDefaults = {
      waste2BillCapTon: FALLBACK.waste2BillCapTon,
      comboGuaranteeTon: priceOf("comb_bsc_guarantee", year, month, yd, prev).value,
      comboBscPrice: bsc === null ? null : Math.round(bsc * (bscFactor === null ? 1 : bscFactor)),
      // 2026-11 새 계약: 보증량 중 BSCⅡ 몫은 BSCⅡ 단가(계수 없음)로 낸다. 그 전 달은 null → 전과 같은 계산
      comboBsc2Ton: year * 100 + month < 202611 ? null : priceOf("comb_bsc2_guarantee", year, month, yd, prev).value,
      comboBsc2Price: year * 100 + month < 202611 ? null : priceOf("comb_bsc2", year, month, yd, prev).value,
      comboAscPrice: asc === null ? null : Math.round(asc * (ascFactor === null ? 1 : ascFactor)),
      fluidBillTonHour: stats.fluidBillTonHour !== null ? Number(stats.fluidBillTonHour.toFixed(1)) : FALLBACK.fluidBillTonHour,
      fluidBillFromActual: stats.fluidBillTonHour !== null,
      fluidImprovementCost: improvement.value !== null ? Math.max(0, Math.round(improvement.value)) : 0,
      fluidImprovementSource: improvement,
      lngM3PerTon: stats.lngM3PerTon !== null ? Number(stats.lngM3PerTon.toFixed(1)) : FALLBACK.lngM3PerTon,
      lngFromActual: stats.lngM3PerTon !== null,
      lngUnitPrice: priceOf("lng_unit", year, month, yd, prev).value,
    };
    const pickSetting = (field) => (num(savedMonth[field]) !== null ? num(savedMonth[field]) : settingDefaults[field]);
    const settings = {
      saved: savedMonth, defaults: settingDefaults,
      actualUntilDay: num(savedMonth.actualUntilDay),
      waste2BillCapTon: pickSetting("waste2BillCapTon"),
      comboGuaranteeTon: pickSetting("comboGuaranteeTon"),
      comboBscPrice: pickSetting("comboBscPrice"),
      comboAscPrice: pickSetting("comboAscPrice"),
      comboBsc2Ton: settingDefaults.comboBsc2Ton,
      comboBsc2Price: settingDefaults.comboBsc2Price,
      fluidBillTonHour: pickSetting("fluidBillTonHour"),
      fluidImprovementCost: pickSetting("fluidImprovementCost"),
      lngM3PerTon: pickSetting("lngM3PerTon"),
      lngUnitPrice: pickSetting("lngUnitPrice"),
    };

    const days = {};
    const actuals = {};
    const burnerActuals = {};
    for (let d = 1; d <= dim; d += 1) {
      const date = iso(year, month, d);
      days[d] = yd.days.get(date) || {};
      const a = actualOf(yd, date);
      if (a) actuals[d] = a;
      // 버너 LNG 일 실적 (원단위 일지 › LNG 연료 사용 비용) — 네 칸이 모두 비어 있으면 실적이 없는 날
      const lngRow = yd.lng.get(date);
      if (lngRow) {
        const b = {};
        let has = false;
        Calc.LNG_MACHINES.forEach((m) => { b[m.code] = num(lngRow[m.burner]); if (b[m.code] !== null) has = true; });
        if (has) burnerActuals[d] = b;
      }
    }
    // 전년 같은 달 버너 LNG 단가 (참고)
    const burnerRef = { lastYearPrice: num(burnerRow.lngPrice) };
    return { year, month, machines, boilers, settings, days, actuals, burnerActuals, burnerRef, stats };
  }

  function compute(year, month, yd, prev) {
    const resolved = resolve(year, month, yd, prev);
    return { resolved, result: Calc.computeMonth(resolved) };
  }

  /** 그 해 계산에 필요한 것을 모두 읽는다 — 그 해, 전년, 2년 전 원단위 */
  async function load(year) {
    const [yd, prev, older, machineUnits, olderMachineUnits, olderBurners] = await Promise.all([loadYear(year), loadYear(year - 1), loadUnits(year - 2),
      loadMachineUnits(year - 1), loadMachineUnits(year - 2), loadBurners(year - 2)]);
    prev.olderUnits = older;   // 전년 원단위가 없는 달은 2년 전 같은 달을 쓴다
    prev.olderBurners = olderBurners;   // 버너 LNG 원단위도 같다
    prev.machineUnits = machineUnits;   // 호기 원단위(스팀사용 원단위, 기타 제외)
    prev.olderMachineUnits = olderMachineUnits;
    return { yd, prev };
  }

  function clearCache() {
    yearCache.clear();
    unitCache.clear();
    machineUnitCache.clear();
    burnerCache.clear();
  }

  global.MovePlanData = { FALLBACK, load, loadYear, clearCache, resolve, compute, actualOf, priceOf };
})(window);
