/* ============================================================
   move-summary-calc.js — 운영 최적화 › 연료비 요약 계산 (화면과 떨어진 순수 계산)

   두 달의 값(model)을 받아 엑셀 '에너지 회계비용 실적' 의 연료비 요약 시트 '1. 전월대비 연료비 분석'과 같은 식으로 표 6개를 만든다.
   (식은 엑셀 그대로다 — 시트의 9월 · 10월 값을 넣으면 시트의 계산 칸과 모두 같다: move-summary-calc.test.js 의 엑셀 대조 시험)
     당월    = 운영 최적화가 계산한 값          → planModel(resolved, result)
     비교 월 = 고른 달의 실적(연료비 배분비율 등) → actualModel(src)

   model = {
     prod:      { 0, 1, 3, 4, 5 → 제품생산량(톤) },            // 줄 번호: 0 제지2 · 1 제지3 · 3 화장지3 · 4 화장지4 · 5 화장지5
     fuel:      { 0, 1, 3, 4, 5 → 총연료비용(백만원) },
     boiler:    [ { usage(톤), price(천원/톤), cost(백만원) } × 5 ],   // 0 LNG 보일러 · 1 복합 · 2 폐합성 · 3 유동상 · 4 외부
     procLngCost: 공정(버너) LNG 연료비(백만원),
     steamUnit: { 0, 1, 3, 4, 5 → 스팀 원단위(스팀톤/톤, 기타 스팀량 포함) },
     lngUnit:   { 0, 1, 3, 4, 5 → 버너 LNG 원단위(㎥/톤) },     // 제지2 는 0
     lngPrice:  LNG 단가(원/㎥),
   }
   모르는 값은 null. 소계 · 합계 줄(2 · 6 · 7)은 여기서 더한다.

   DOM·네트워크를 쓰지 않는다. 브라우저에서는 window.MoveSummaryCalc, Node 에서는 require 로 쓴다
   (확인: node module-steam-energy/src/test/js/move-summary-calc.test.js).
   ============================================================ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MoveSummaryCalc = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /** 호기 줄 — sum 이 있으면 그 줄들을 더한 소계 · 합계 */
  const ROWS = [
    { idx: 0, label: "제지 2호기", code: "PM-2" },
    { idx: 1, label: "제지 3호기", code: "PM-3" },
    { idx: 2, label: "제지 소계", sum: [0, 1] },
    { idx: 3, label: "화장지 3호기", code: "TM-3" },
    { idx: 4, label: "화장지 4호기", code: "TM-4" },
    { idx: 5, label: "화장지 5호기", code: "TM-5" },
    { idx: 6, label: "화장지 소계", sum: [3, 4, 5] },
    { idx: 7, label: "합  계", sum: [2, 6] },
  ];
  const MACHINE_IDX = { "PM-2": 0, "PM-3": 1, "TM-3": 3, "TM-4": 4, "TM-5": 5 };
  const BOILER_LABELS = ["LNG 보일러", "복합보일러(LNG 포함)", "폐합성소각로", "유동상소각로", "외부보일러"];
  const EPS = 1e-6;

  const fin = Number.isFinite;
  const safeDiv = (a, b) => (fin(a) && fin(b) && b !== 0 ? a / b : null);
  const add = (a, b) => (!fin(a) && !fin(b) ? null : (a || 0) + (b || 0));
  const sub = (a, b) => (fin(a) && fin(b) ? a - b : null);
  const orNull = (v) => (fin(v) ? v : null);

  /** 당월 — 운영 최적화 계산 결과(MovePlanCalc.computeMonth)에서 */
  function planModel(resolved, result) {
    const prod = {}, fuel = {}, steamUnit = {}, lngUnit = {};
    const burnerBy = {};
    result.burner.machines.forEach((m) => { burnerBy[m.code] = m; });
    const hasPlan = result.demandTarget !== null && result.demandTarget > EPS;
    result.machines.forEach((m) => {
      const i = MACHINE_IDX[m.code];
      const b = burnerBy[m.code];
      prod[i] = orNull(m.productionTon);
      steamUnit[i] = orNull(m.unit);
      lngUnit[i] = b ? orNull(b.unit) : 0;   // 제지 2호기는 버너 LNG 를 쓰지 않는다
      // 총연료비용 = 스팀 비용 × (그 호기 필요 스팀량 ÷ 전체 필요 스팀량) + 그 호기 버너 LNG 비용
      const share = hasPlan && m.steamTon !== null ? m.steamTon / result.demandTarget : null;
      fuel[i] = share === null ? null : (share * result.costTotal + ((b && b.cost) || 0)) / 1e6;
    });
    const by = {};
    result.boilers.forEach((b) => { by[b.code] = b; });
    const row = (tons, cost) => ({
      usage: tons,
      cost: cost === null ? null : cost / 1e6,
      price: cost !== null && tons > EPS ? cost / tons / 1000 : null,
    });
    const wasteCost = by.WASTE1.cost === null || by.WASTE2.cost === null ? null : by.WASTE1.cost + by.WASTE2.cost;
    const actualDays = result.days.filter((x) => x.isActual).length;
    return {
      kind: "plan", year: result.year, month: result.month,
      prod, fuel, steamUnit, lngUnit,
      boiler: [
        row(by.LNG.tons, by.LNG.cost),
        row(by.COMBO.tons, by.COMBO.cost),
        row(by.WASTE1.tons + by.WASTE2.tons, wasteCost),
        row(by.FLUID.tons, by.FLUID.cost),
        { usage: result.extTons > EPS ? result.extTons : null, price: null, cost: null },   // 외부보일러 — 실적 스팀량만 (비용은 계산하지 않는다)
      ],
      procLngCost: result.burner.cost === null ? null : result.burner.cost / 1e6,
      lngPrice: orNull(result.burner.unitPrice),
      meta: {
        hasPlan, actualDays, planDays: result.daysInMonth - actualDays,
        costKnown: result.costKnown && result.burner.cost !== null,
        burnerActualDays: result.burner.actualDays,
      },
    };
  }

  /**
   * 비교 월 — 실적. 에너지 회계비용 › 연료비 요약과 같은 값을 쓴다 (그 화면에서 직접 고친 값이 먼저, 없으면 연료비 배분비율).
   * src = { ratio(표, 줄번호) → 숫자|null,     // 연료비 배분비율 (t01 스팀생산량 · t02 보일러 연료비 · t03 스팀단가 · t04 호기별 연료비배분 ·
   *                                            //  t06 제품생산량 kg · t11 버너 LNG 비용 · t12 버너 LNG 원단위 · t17 스팀 원단위(기타 포함))
   *         override(키) → 숫자|null }         // 연료비 요약에서 직접 고친 값 (t1|줄|prod · t1|줄|fuel · t2|줄|usage · price · cost)
   */
  function actualModel(year, month, src) {
    const pick = (key, fallback) => {
      const o = src.override(key);
      return o !== null && o !== undefined ? o : fallback();
    };
    const prod = {}, fuel = {}, steamUnit = {}, lngUnit = { 0: 0 };
    [0, 1, 3, 4, 5].forEach((idx) => {
      prod[idx] = pick(`t1|${idx}|prod`, () => { const kg = src.ratio("t06", idx + 1); return kg === null ? null : kg / 1000; });
      fuel[idx] = pick(`t1|${idx}|fuel`, () => src.ratio("t04", idx + 1));
      steamUnit[idx] = src.ratio("t17", idx + 1);
    });
    const LNG_ROW = { 1: 1, 3: 2, 4: 3, 5: 4 };   // 호기 줄 → 버너 LNG 원단위 표(t12) 줄
    Object.keys(LNG_ROW).forEach((idx) => { lngUnit[idx] = src.ratio("t12", LNG_ROW[idx]); });
    const boiler = [0, 1, 2, 3, 4].map((idx) => ({
      usage: pick(`t2|${idx}|usage`, () => src.ratio("t01", idx + 1)),
      price: pick(`t2|${idx}|price`, () => src.ratio("t03", idx + 1)),
      cost: pick(`t2|${idx}|cost`, () => src.ratio("t02", idx + 1)),
    }));
    return {
      kind: "actual", year, month,
      prod, fuel, steamUnit, lngUnit, boiler,
      procLngCost: src.ratio("t11", 9),   // 버너 LNG 비용 합계(백만원)
      lngPrice: src.ratio("t11", 2),      // 그 해 LNG 단가(원/㎥)
      meta: {},
    };
  }

  // ── 줄 값 ──
  function machineVal(model, metric, idx) {
    const row = ROWS[idx];
    if (row.sum) {
      let s = 0, has = false;
      row.sum.forEach((p) => { const v = machineVal(model, metric, p); if (fin(v)) { s += v; has = true; } });
      return has ? s : null;
    }
    return orNull(model[metric][idx]);
  }

  /** 보일러 줄 값 — 0~4 보일러, 5 소계, 6 공정 LNG 연료비(비용만), 7 연료비 합계(비용만) */
  function boilerVal(model, metric, idx) {
    if (idx === 5) {
      if (metric === "price") return safeDiv((boilerVal(model, "cost", 5) || 0) * 1000, boilerVal(model, "usage", 5));   // 가중평균
      let s = 0, has = false;
      model.boiler.forEach((b) => { if (fin(b[metric])) { s += b[metric]; has = true; } });
      return has ? s : null;
    }
    if (idx === 6) return metric === "cost" ? orNull(model.procLngCost) : null;
    if (idx === 7) return metric === "cost" ? add(boilerVal(model, "cost", 5), boilerVal(model, "cost", 6)) : null;
    return orNull(model.boiler[idx][metric]);
  }

  /** 스팀 · LNG 손익분석 표 한 개 — lngMode: 사용량 ㎥, 단가 원/㎥ (연료비 백만원 = 사용량 × 단가 ÷ 1,000,000) */
  function effectTable(cur, cmp, lngMode, priceC, priceP) {
    const div = lngMode ? 1000000 : 1000;
    const unitOf = (model, idx) => orNull((lngMode ? model.lngUnit : model.steamUnit)[idx]);
    const prod = (model, idx) => machineVal(model, "prod", idx);
    const usage = (model, idx) => {
      const row = ROWS[idx];
      if (row.sum) {
        let s = 0, has = false;
        row.sum.forEach((p) => { const v = usage(model, p); if (fin(v)) { s += v; has = true; } });
        return has ? s : null;
      }
      const p = prod(model, idx), u = unitOf(model, idx);
      return fin(p) && fin(u) ? p * u : null;
    };
    const unit = (model, idx) => (ROWS[idx].sum ? safeDiv(usage(model, idx), prod(model, idx)) : unitOf(model, idx));
    const fuelMan = (model, idx, price) => { const us = usage(model, idx); return fin(us) && fin(price) ? (us * price) / div : null; };
    const fuelTon = (model, idx, price) => { const m = fuelMan(model, idx, price); return m === null ? null : safeDiv(m * 1000, prod(model, idx)); };
    const sumOf = (values) => { let t = 0, has = false; values.forEach((x) => { if (fin(x)) { t += x; has = true; } }); return has ? t : null; };
    const rows = [];
    ROWS.forEach((r) => {
      const i = r.idx;
      const pP = prod(cmp, i), mP = fuelMan(cmp, i, priceP);
      const pC = prod(cur, i), mC = fuelMan(cur, i, priceC);
      let uP = unit(cmp, i), gP = usage(cmp, i), fP = fuelTon(cmp, i, priceP), rowPriceP = priceP;
      let uC = unit(cur, i), gC = usage(cur, i), fC = fuelTon(cur, i, priceC), rowPriceC = priceC;
      let nEff, oEff, pEff;
      if (i === 7) {
        // 합계 줄 — 엑셀은 생산량 · 연료비(백만원) · 손익효과만 채운다 (스팀 표는 스팀사용량 합도). 원단위 · 단가 · 연료비(천원/톤)는 비워 둔다.
        // 손익효과는 제지 소계 + 화장지 소계 (N42 = N37 + N41 — 식을 합계 줄에 바로 쓰면 맞지 않는다)
        nEff = add(rows[2].nEff, rows[6].nEff); oEff = add(rows[2].oEff, rows[6].oEff); pEff = add(rows[2].pEff, rows[6].pEff);
        uP = null; uC = null; fP = null; fC = null; rowPriceP = null; rowPriceC = null;
        if (lngMode) { gP = null; gC = null; }
      } else {
        // LNG 표의 소계 줄 연료비(천원/톤)는 호기별 값을 더한 것이다 (엑셀 F51 = SUM(F49:F50), F55 = SUM(F52:F54)).
        // 스팀 표의 소계는 소계 사용량 × 단가 ÷ 소계 생산량 (F37 = D37 × E37 ÷ B37) — 엑셀 식 그대로 둘이 다르다.
        if (lngMode && r.sum) { fP = sumOf(r.sum.map((k) => rows[k].fP)); fC = sumOf(r.sum.map((k) => rows[k].fC)); }
        nEff = fin(fP) && fin(fC) && fin(pC) ? ((fP - fC) * pC) / 1000 : null;                              // 연료비효과
        oEff = fin(uP) && fin(uC) && fin(priceP) && fin(pC) ? ((uP - uC) * priceP * pC) / div : null;        // 원단위효과
        pEff = fin(priceP) && fin(priceC) && fin(uC) && fin(pC) ? ((priceP - priceC) * uC * pC) / div : null; // 단가효과
      }
      rows.push({ idx: i, label: r.label, isSum: !!r.sum, pP, uP, gP, priceP: rowPriceP, fP, mP, pC, uC, gC, priceC: rowPriceC, fC, mC, nEff, oEff, pEff, totEff: add(oEff, pEff) });
    });
    return rows;
  }

  /** 표 6개 — cur = 당월, cmp = 비교 월 */
  function build(cur, cmp) {
    const steamPriceC = boilerVal(cur, "price", 5), steamPriceP = boilerVal(cmp, "price", 5);
    const t3 = effectTable(cur, cmp, false, steamPriceC, steamPriceP);
    const t4 = effectTable(cur, cmp, true, orNull(cur.lngPrice), orNull(cmp.lngPrice));
    // ④ 오른쪽 '합계' 열 = 스팀 종합효과 + LNG 종합효과 (엑셀 R49 = Q35 + Q49), 맨 아래 '연료비 복합효과' 줄 = ③ 합계 + ④ 합계 (엑셀 58행)
    t4.forEach((r, i) => { r.bothEff = add(t3[i].totEff, r.totEff); });
    const t4c = {
      mP: add(t3[7].mP, t4[7].mP), mC: add(t3[7].mC, t4[7].mC),
      nEff: add(t3[7].nEff, t4[7].nEff), oEff: add(t3[7].oEff, t4[7].oEff), pEff: add(t3[7].pEff, t4[7].pEff),
      totEff: add(t3[7].totEff, t4[7].totEff),
    };
    t4c.bothEff = t4c.totEff;

    // ① 호기별 총 연료비 손익
    const t1 = [];
    ROWS.forEach((r) => {
      const i = r.idx;
      const prodP = machineVal(cmp, "prod", i), prodC = machineVal(cur, "prod", i);
      const fuelP = machineVal(cmp, "fuel", i), fuelC = machineVal(cur, "fuel", i);
      const unitP = fuelP === null ? null : safeDiv(fuelP * 1000, prodP);
      const unitC = fuelC === null ? null : safeDiv(fuelC * 1000, prodC);
      const unitDelta = sub(unitC, unitP);
      // 손익영향 = 톤당연료비 증감 × 당월 생산량 ÷ 1000. 합계는 제지 소계 + 화장지 소계.
      const impact = i === 7 ? add(t1[2].impact, t1[6].impact) : (fin(unitDelta) && fin(prodC) ? (unitDelta * prodC) / 1000 : null);
      const analyzed = add(t3[i].mC, t4[i].mC);             // 분석된 연료비 = ③ 당월 연료비 + ④ 당월 연료비
      const usageEff = add(t3[i].oEff, t4[i].oEff);
      t1.push({
        idx: i, label: r.label, isSum: !!r.sum, prodP, unitP, fuelP, prodC, unitC, fuelC,
        unitDelta, fuelDelta: sub(fuelC, fuelP), impact,
        analyzed, errCost: sub(analyzed, fuelC), steamEff: t3[i].pEff, lngEff: t4[i].pEff, usageEff,
        refTotal: [t3[i].pEff, t4[i].pEff, usageEff].some(fin) ? (t3[i].pEff || 0) + (t4[i].pEff || 0) + (usageEff || 0) : null,
      });
    });

    // ② 스팀생산설비 운영단가
    const labels = BOILER_LABELS.concat(["소  계", "공정 LNG 연료비", "연료비 합계"]);
    const t2 = labels.map((label, i) => {
      const usageP = boilerVal(cmp, "usage", i), usageC = boilerVal(cur, "usage", i);
      const priceP = boilerVal(cmp, "price", i), priceC = boilerVal(cur, "price", i);
      const costP = boilerVal(cmp, "cost", i), costC = boilerVal(cur, "cost", i);
      const priceDelta = sub(priceC, priceP);
      return {
        idx: i, label, isSum: i === 5 || i === 7, usageP, priceP, costP, usageC, priceC, costC,
        usageDelta: sub(usageC, usageP), priceDelta, costDelta: sub(costC, costP),
        impact: fin(priceDelta) && fin(usageC) ? (-priceDelta * usageC) / 1000 : null,
      };
    });

    // ⑤ 경영실적 보고용 — ③ · ④ 의 제지 소계(2) · 화장지 소계(6)
    const section = (name, rows) => {
      const pick = (r) => ({ pC: r.pC, uC: r.uC, priceC: r.priceC, mC: r.mC, pP: r.pP, uP: r.uP, priceP: r.priceP, mP: r.mP,
        usageEff: r.oEff, priceEff: r.pEff, total: add(r.oEff, r.pEff) });
      const ps = pick(rows[2]), ts = pick(rows[6]);
      const sum = { pC: add(ps.pC, ts.pC), mC: add(ps.mC, ts.mC), pP: add(ps.pP, ts.pP), mP: add(ps.mP, ts.mP),
        usageEff: add(ps.usageEff, ts.usageEff), priceEff: add(ps.priceEff, ts.priceEff) };
      sum.total = add(sum.usageEff, sum.priceEff);
      return { name, ps, ts, sum };
    };
    const steam = section("스팀", t3), lng = section("LNG", t4);
    const t5 = {
      sections: [steam, lng],
      total: { mC: add(steam.sum.mC, lng.sum.mC), mP: add(steam.sum.mP, lng.sum.mP),
        usageEff: add(steam.sum.usageEff, lng.sum.usageEff), priceEff: add(steam.sum.priceEff, lng.sum.priceEff) },
    };
    t5.total.total = add(t5.total.usageEff, t5.total.priceEff);

    // ⑥ 당월 생산량 × 비교 월 원단위 × 비교 월 단가
    const assume = (name, rows, lngMode) => {
      const one = (r) => {
        const fuel = fin(r.pC) && fin(r.uP) && fin(r.priceP) ? (r.pC * r.uP * r.priceP) / (lngMode ? 1000000 : 1000) : null;
        return { prod: r.pC, unit: r.uP, price: r.priceP, fuel };
      };
      const ps = one(rows[2]), ts = one(rows[6]);
      return { name, ps, ts, sum: { prod: add(ps.prod, ts.prod), fuel: add(ps.fuel, ts.fuel) } };
    };
    const a3 = assume("스팀", t3, false), a4 = assume("LNG", t4, true);
    const t6 = { sections: [a3, a4], total: add(a3.sum.fuel, a4.sum.fuel) };

    return { t1, t2, t3, t4, t4c, t5, t6 };
  }

  return { ROWS, MACHINE_IDX, BOILER_LABELS, planModel, actualModel, build, machineVal, boilerVal };
});
