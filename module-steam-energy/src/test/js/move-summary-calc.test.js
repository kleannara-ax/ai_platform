/* 운영 최적화 › 연료비 요약 계산(move-summary-calc.js) 확인.
 *
 * 실행:  node module-steam-energy/src/test/js/move-summary-calc.test.js
 * (gradle 테스트에는 묶여 있지 않다 — 계산 규칙을 고쳤을 때 손으로 돌린다. Node 18 이상.)
 *
 * 기준 자료: "6. 2025년 에너지 회계비용 실적 (10월마감)_20251104.xlsx" 의 연료비 요약(10월) 시트
 *   '1. 전월대비 연료비 분석' — 시트의 숫자 칸을 fixtures/fuel-summary-2025-10.json 에 옮겨 두었다 (원본 파일은 저장소에 없다).
 */
"use strict";
const assert = require("node:assert/strict");
const path = require("node:path");
const JS = path.join(__dirname, "../../main/resources/static/steam/js");
const plan = require(path.join(JS, "move-plan-calc.js"));
const calc = require(path.join(JS, "move-summary-calc.js"));

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log("  ok  " + name);
  } catch (error) {
    console.error("FAIL  " + name);
    console.error(error);
    process.exitCode = 1;
  }
}
const near = (actual, expected, tolerance, label) =>
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance, `${label || ""} ${actual} ≉ ${expected} (±${tolerance})`);

/** 손으로 만든 한 달 값 */
function model(over) {
  return Object.assign({
    prod: { 0: 4000, 1: 30000, 3: 600, 4: 900, 5: 2000 },
    fuel: { 0: 200, 1: 1200, 3: 80, 4: 110, 5: 230 },
    boiler: [
      { usage: 5000, price: 80, cost: 400 },
      { usage: 40000, price: 17.5, cost: 700 },
      { usage: 10000, price: 14, cost: 140 },
      { usage: 10000, price: 26, cost: 260 },
      { usage: null, price: null, cost: null },
    ],
    procLngCost: 300,
    steamUnit: { 0: 2, 1: 1.7, 3: 2.2, 4: 2.4, 5: 1.6 },
    lngUnit: { 0: 0, 1: 0.8, 3: 78, 4: 50, 5: 66 },
    lngPrice: 1200,
    meta: {},
  }, over || {});
}

test("비교 월 실적 — 직접 고친 값이 먼저, 없으면 연료비 배분비율", () => {
  const ratio = {
    "t06|1": 4563200, "t06|2": 28308850, "t04|1": 229.92, "t04|2": 1146.28, "t17|1": 1.915, "t17|2": 1.702,
    "t12|1": 0.78, "t12|2": 78.95, "t01|1": 4941, "t03|1": 80.12, "t02|1": 395.88, "t11|9": 307.0, "t11|2": 1209.85,
  };
  const overrides = { "t1|1|fuel": 1100, "t2|0|usage": 5000 };
  const m = calc.actualModel(2026, 10, {
    ratio: (table, row) => (Object.prototype.hasOwnProperty.call(ratio, `${table}|${row}`) ? ratio[`${table}|${row}`] : null),
    override: (key) => (Object.prototype.hasOwnProperty.call(overrides, key) ? overrides[key] : null),
  });
  near(m.prod[0], 4563.2, 1e-9, "제품생산량은 kg → 톤");
  assert.equal(m.fuel[0], 229.92);
  assert.equal(m.fuel[1], 1100);                 // 직접 고친 값
  assert.equal(m.boiler[0].usage, 5000);         // 직접 고친 값
  assert.equal(m.boiler[0].cost, 395.88);
  assert.equal(m.lngUnit[0], 0);                 // 제지2 는 버너 LNG 가 없다
  assert.equal(m.lngUnit[1], 0.78);              // 제지3 = t12 1번 줄
  assert.equal(m.lngUnit[3], 78.95);             // 화장지3 = t12 2번 줄
  assert.equal(m.lngUnit[5], null);              // 자료가 없으면 null
  assert.equal(m.procLngCost, 307.0);
  assert.equal(m.lngPrice, 1209.85);
  assert.equal(m.prod[3], null);
});

test("① 호기별 총 연료비 — 손익영향 = 톤당연료비 증감 × 당월 생산량, 합계는 소계의 합", () => {
  const cmp = model();
  const cur = model({ prod: { 0: 4400, 1: 27000, 3: 660, 4: 900, 5: 2400 }, fuel: { 0: 198, 1: 1080, 3: 99, 4: 81, 5: 180 } });
  const t = calc.build(cur, cmp).t1;
  near(t[0].unitP, 50, 1e-9); near(t[0].unitC, 45, 1e-9);
  near(t[0].impact, (-5 * 4400) / 1000, 1e-9, "제지2 손익영향");
  near(t[2].prodC, 31400, 1e-9, "제지 소계 생산량");
  near(t[2].fuelC, 1278, 1e-9, "제지 소계 연료비");
  near(t[2].impact, ((1278 / 31400 - 1400 / 34000) * 1000 * 31400) / 1000, 1e-9, "소계는 소계 줄의 톤당연료비로");
  near(t[7].fuelC, 1638, 1e-9, "합계 연료비");
  near(t[7].fuelDelta, 1638 - 1820, 1e-9);
  near(t[7].impact, t[2].impact + t[6].impact, 1e-9, "합계 손익영향 = 제지 소계 + 화장지 소계");
});

test("② 스팀생산설비 — 소계 단가는 가중평균, 연료비 합계 = 소계 + 공정 LNG", () => {
  const cmp = model();
  const cur = model({
    boiler: [
      { usage: 3600, price: 42.5, cost: 153 }, { usage: 46000, price: 20.5, cost: 943 },
      { usage: 11000, price: 13.5, cost: 148.5 }, { usage: 7500, price: 25.8, cost: 193.5 },
      { usage: null, price: null, cost: null },
    ],
    procLngCost: 209.2,
  });
  const t = calc.build(cur, cmp).t2;
  near(t[5].usageP, 65000, 1e-9); near(t[5].costP, 1500, 1e-9);
  near(t[5].priceP, (1500 * 1000) / 65000, 1e-9, "소계 단가 = 비용 ÷ 사용량");
  near(t[0].impact, (-(42.5 - 80) * 3600) / 1000, 1e-9, "손익영향 = −단가 증감 × 당월 사용량");
  assert.equal(t[4].usageC, null);               // 외부보일러 — 값 없음
  assert.equal(t[6].usageC, null);               // 공정 LNG 는 비용만
  near(t[6].costDelta, 209.2 - 300, 1e-9);
  near(t[7].costC, 153 + 943 + 148.5 + 193.5 + 209.2, 1e-9, "당월 연료비 합계");
  near(t[7].costP, 1800, 1e-9, "비교 월 연료비 합계");
});

test("③ · ④ 손익분석 — 원단위효과 + 단가효과 = 연료비효과, LNG 는 ㎥ · 원/㎥", () => {
  const cmp = model();
  const cur = model({
    prod: { 0: 4400, 1: 27000, 3: 660, 4: 900, 5: 2400 },
    steamUnit: { 0: 2.2, 1: 1.9, 3: 2.3, 4: 2.5, 5: 1.7 },
    lngUnit: { 0: 0, 1: 0.6, 3: 74, 4: 52, 5: 64 },
    lngPrice: 640,
    boiler: [
      { usage: 3600, price: 42.5, cost: 153 }, { usage: 46000, price: 20.5, cost: 943 },
      { usage: 11000, price: 13.5, cost: 148.5 }, { usage: 7500, price: 25.8, cost: 193.5 },
      { usage: null, price: null, cost: null },
    ],
  });
  const { t2, t3, t4, t5, t6 } = calc.build(cur, cmp);
  // 스팀단가는 ② 소계 단가
  near(t3[0].priceC, t2[5].priceC, 1e-12); near(t3[0].priceP, t2[5].priceP, 1e-12);
  near(t3[1].gC, 27000 * 1.9, 1e-9, "스팀사용량 = 생산량 × 원단위");
  near(t3[1].mC, (27000 * 1.9 * t2[5].priceC) / 1000, 1e-9, "스팀 연료비(백만원)");
  near(t3[1].oEff, ((1.7 - 1.9) * t2[5].priceP * 27000) / 1000, 1e-9, "스팀 원단위효과");
  near(t3[1].pEff, ((t2[5].priceP - t2[5].priceC) * 1.9 * 27000) / 1000, 1e-9, "스팀 단가효과");
  near(t4[3].gC, 660 * 74, 1e-9, "LNG 사용량");
  near(t4[3].mC, (660 * 74 * 640) / 1e6, 1e-9, "LNG 연료비(백만원)");
  near(t4[3].fC, (74 * 640) / 1000, 1e-9, "LNG 톤당 연료비(천원/톤) = 사용비용 원단위");
  near(t4[3].pEff, ((1200 - 640) * 74 * 660) / 1e6, 1e-9, "LNG 단가효과");
  assert.equal(t4[0].gC, 0);                     // 제지2 는 0
  // 스팀 표는 모든 줄에서, LNG 표는 호기 줄에서 원단위효과 + 단가효과 = 연료비효과
  t3.forEach((r) => near(r.totEff, r.nEff, 1e-6, `③ ${r.label} 종합효과 = 연료비효과`));
  [0, 1, 3, 4, 5].forEach((i) => near(t4[i].totEff, t4[i].nEff, 1e-6, `④ ${t4[i].label} 종합효과 = 연료비효과`));
  near(t3[2].uC, (4400 * 2.2 + 27000 * 1.9) / 31400, 1e-12, "소계 원단위 = 사용량 합 ÷ 생산량 합");
  near(t3[2].fC, (t3[2].gC * t3[2].priceC) / 31400, 1e-9, "③ 소계 연료비(천원/톤) = 소계 사용량 × 단가 ÷ 소계 생산량");
  near(t3[7].nEff, t3[2].nEff + t3[6].nEff, 1e-9, "합계 효과 = 소계의 합");
  // LNG 표의 소계 줄 연료비(천원/톤)는 호기별 값을 더한 것 (엑셀 F55 = SUM(F52:F54)) — 연료비효과도 그 값으로 구한다
  near(t4[6].fC, t4[3].fC + t4[4].fC + t4[5].fC, 1e-9, "④ 화장지 소계 연료비(천원/톤) = 호기별 합");
  near(t4[6].fP, t4[3].fP + t4[4].fP + t4[5].fP, 1e-9);
  near(t4[6].nEff, ((t4[6].fP - t4[6].fC) * 3960) / 1000, 1e-9, "④ 화장지 소계 연료비효과");
  near(t4[6].uC, (660 * 74 + 900 * 52 + 2400 * 64) / 3960, 1e-9, "④ 소계 원단위 = 사용량 합 ÷ 생산량 합");
  near(t4[7].nEff, t4[2].nEff + t4[6].nEff, 1e-9);
  // 합계 줄은 원단위 · 단가 · 연료비(천원/톤)를 비운다 (스팀 표는 스팀사용량 합을 보여 주고 LNG 표는 비운다)
  [t3[7], t4[7]].forEach((r) => { assert.equal(r.uC, null); assert.equal(r.priceC, null); assert.equal(r.fC, null); assert.equal(r.uP, null); assert.equal(r.priceP, null); assert.equal(r.fP, null); });
  near(t3[7].gC, 4400 * 2.2 + 27000 * 1.9 + 660 * 2.3 + 900 * 2.5 + 2400 * 1.7, 1e-9, "③ 합계 스팀사용량");
  assert.equal(t4[7].gC, null);
  near(t4[7].mC, t4[2].mC + t4[6].mC, 1e-9, "④ 합계 연료비(백만원)");
  // ⑤ 는 ③ · ④ 의 소계
  near(t5.sections[0].ps.mC, t3[2].mC, 1e-12); near(t5.sections[1].ts.usageEff, t4[6].oEff, 1e-12);
  near(t5.total.mC, t3[2].mC + t3[6].mC + t4[2].mC + t4[6].mC, 1e-9);
  near(t5.total.total, t3[7].totEff + t4[7].totEff, 1e-9);
  // ⑥ 당월 생산량 × 비교 월 원단위 × 비교 월 단가
  near(t6.sections[0].ps.fuel, (31400 * t3[2].uP * t3[2].priceP) / 1000, 1e-9);
  near(t6.sections[1].ts.fuel, (3960 * t4[6].uP * 1200) / 1e6, 1e-9);
  near(t6.total, t6.sections[0].sum.fuel + t6.sections[1].sum.fuel, 1e-9);
});

test("값이 없는 달 — 계산하지 않고 비워 둔다", () => {
  const empty = { prod: {}, fuel: {}, steamUnit: {}, lngUnit: { 0: 0 }, lngPrice: null, procLngCost: null, meta: {},
    boiler: [0, 1, 2, 3, 4].map(() => ({ usage: null, price: null, cost: null })) };
  const { t1, t2, t3, t5, t6 } = calc.build(model(), empty);
  assert.equal(t1[7].fuelP, null); assert.equal(t1[7].fuelDelta, null); assert.equal(t1[7].impact, null);
  near(t1[7].fuelC, 1820, 1e-9, "당월 값은 그대로");
  assert.equal(t2[7].costP, null); assert.equal(t2[5].priceP, null);
  assert.equal(t3[1].oEff, null); assert.equal(t5.total.total, null); assert.equal(t6.total, null);
});

test("당월 — 운영 최적화 결과를 그대로 옮긴다 (연료비 합계 = 스팀 비용 + 버너 LNG 비용)", () => {
  const BOILERS = {
    WASTE1: { use: false, maxTonDay: 0, idleHourPrice: 50700 },
    WASTE2: { maxTonDay: 384, minTonDay: 336, steamUnitPrice: 11700, idleHourPrice: 96000 },
    COMBO: { maxTonDay: 1704, minTonDay: 0 },
    FLUID: { maxTonDay: 432, minTonDay: 300, steamUnitPrice: 18760, idleHourPrice: 160000 },
    LNG: { maxTonDay: 1680 },
  };
  const SETTINGS = {
    waste2BillCapTon: 336, comboGuaranteeTon: 41200, comboBscPrice: 19910, comboAscPrice: 12650,
    fluidBillTonHour: 21.1, fluidImprovementCost: 30000000, lngM3PerTon: 66, lngUnitPrice: 638.13,
  };
  const result = plan.computeMonth({
    year: 2026, month: 11,
    machines: {
      "PM-2": { productionTon: 4349, unit: 2.21 },
      "PM-3": { productionTon: 26990, unit: 1.9307, lngUnit: 0.6 },
      "TM-3": { productionTon: 656, unit: 2.3076, lngUnit: 74.4 },
      "TM-4": { productionTon: 914, unit: 2.5072, lngUnit: 52.7 },
      "TM-5": { productionTon: 2401, unit: 1.691, lngUnit: 64.8 },
    },
    boilers: BOILERS, settings: SETTINGS, days: {}, actuals: {},
  });
  const m = calc.planModel(null, result);
  assert.equal(m.meta.hasPlan, true);
  assert.equal(m.meta.actualDays, 0);
  assert.equal(m.meta.planDays, 30);
  assert.equal(m.prod[1], 26990);
  assert.equal(m.steamUnit[0], 2.21);
  assert.equal(m.lngUnit[0], 0);
  assert.equal(m.lngUnit[3], 74.4);
  assert.equal(m.lngPrice, 638.13);
  const fuelSum = [0, 1, 3, 4, 5].reduce((s, i) => s + m.fuel[i], 0);
  near(fuelSum, result.fuelCostTotal / 1e6, 1e-6, "호기별 총연료비 합 = 운영 최적화 연료비 합계");
  near(m.procLngCost, result.burner.cost / 1e6, 1e-9, "공정 LNG 연료비");
  const boilerCost = m.boiler.reduce((s, b) => s + (b.cost || 0), 0);
  near(boilerCost, result.costTotal / 1e6, 1e-6, "보일러 운영비 합 = 운영 최적화 스팀 비용");
  const boilerTons = m.boiler.reduce((s, b) => s + (b.usage || 0), 0);
  near(boilerTons, result.boilers.reduce((s, b) => s + b.tons, 0), 1e-6, "보일러 스팀량 합");
  // 제지2 는 스팀 몫만, 화장지3 은 스팀 몫 + 버너 LNG
  near(m.fuel[0], ((4349 * 2.21) / result.demandTarget) * result.costTotal / 1e6, 1e-6, "제지2 = 스팀 비용 × 스팀량 비율");
  near(m.fuel[3], (((656 * 2.3076) / result.demandTarget) * result.costTotal + 656 * 74.4 * 638.13) / 1e6, 1e-6, "화장지3 = 스팀 몫 + 버너 LNG");
  const t = calc.build(m, model());
  near(t.t1[7].fuelC, result.fuelCostTotal / 1e6, 1e-6, "① 합계");
  near(t.t2[7].costC, result.fuelCostTotal / 1e6, 1e-6, "② 연료비 합계");

  // 생산계획이 없는 달 — 호기별 값은 비고, 표는 깨지지 않는다
  const none = plan.computeMonth({ year: 2026, month: 12, machines: {}, boilers: BOILERS, settings: SETTINGS, days: {}, actuals: {} });
  const nm = calc.planModel(null, none);
  assert.equal(nm.meta.hasPlan, false);
  assert.equal(nm.fuel[1], null);
  assert.equal(calc.build(nm, model()).t1[7].fuelC, null);
});

test("엑셀 연료비 요약(10월) 시트와 같은 값 — 시트의 9월 · 10월 값을 넣으면 계산 칸이 모두 같다", () => {
  const X = require(path.join(__dirname, "fixtures/fuel-summary-2025-10.json"));
  const v = (addr) => (typeof X[addr] === "number" ? X[addr] : null);
  const MR = { 0: 7, 1: 8, 3: 10, 4: 11, 5: 12 };     // ① 호기 줄
  const SR = { 0: 35, 1: 36, 3: 38, 4: 39, 5: 40 };    // ③ 호기 줄
  const LR = { 0: 49, 1: 50, 3: 52, 4: 53, 5: 54 };    // ④ 호기 줄
  // 입력 칸만 읽어 한 달 값을 만든다: 생산량 · 총연료비용(①), 보일러 스팀량 · 단가 · 운영비 · 공정 LNG(②), 스팀 원단위(③), LNG 원단위 · 단가(④)
  const monthOf = (c) => {
    const m = { prod: {}, fuel: {}, steamUnit: {}, lngUnit: {}, boiler: [], meta: {} };
    [0, 1, 3, 4, 5].forEach((i) => {
      m.prod[i] = v(c.prod + MR[i]); m.fuel[i] = v(c.fuel + MR[i]);
      m.steamUnit[i] = v(c.unit + SR[i]); m.lngUnit[i] = i === 0 ? 0 : v(c.unit + LR[i]);
    });
    for (let b = 0; b < 5; b += 1) m.boiler.push({ usage: v(c.bUse + (20 + b)), price: v(c.bPrice + (20 + b)), cost: v(c.bCost + (20 + b)) });
    m.procLngCost = v(c.bCost + 26); m.lngPrice = v(c.lngPrice + 49);
    return m;
  };
  const sep = monthOf({ prod: "B", fuel: "D", unit: "C", bUse: "C", bPrice: "D", bCost: "E", lngPrice: "E" });
  const oct = monthOf({ prod: "E", fuel: "G", unit: "I", bUse: "F", bPrice: "G", bCost: "H", lngPrice: "K" });
  const t = calc.build(oct, sep);

  const cells = [];   // [시트 칸, 화면 값]
  [7, 8, 9, 10, 11, 12, 13, 14].forEach((row, i) => { const r = t.t1[i];
    [["B", r.prodP], ["C", r.unitP], ["D", r.fuelP], ["E", r.prodC], ["F", r.unitC], ["G", r.fuelC], ["H", r.unitDelta], ["I", r.fuelDelta], ["J", r.impact],
      ["L", r.analyzed], ["M", r.errCost], ["N", r.steamEff], ["O", r.lngEff], ["P", r.usageEff], ["Q", r.refTotal]].forEach(([c, val]) => cells.push([c + row, val])); });
  [20, 21, 22, 23, 24, 25, 26, 27].forEach((row, i) => { const r = t.t2[i];
    [["C", r.usageP], ["D", r.priceP], ["E", r.costP], ["F", r.usageC], ["G", r.priceC], ["H", r.costC], ["I", r.usageDelta], ["J", r.priceDelta], ["K", r.costDelta], ["L", r.impact]]
      .forEach(([c, val]) => cells.push([c + row, val])); });
  const effect = (rows, first, lng) => rows.forEach((r, i) => {
    [["B", r.pP], ["C", r.uP], ["D", r.gP], ["E", r.priceP], ["F", r.fP], ["G", r.mP], ["H", r.pC], ["I", r.uC], ["J", r.gC], ["K", r.priceC], ["L", r.fC], ["M", r.mC],
      ["N", r.nEff], ["O", r.oEff], ["P", r.pEff], ["Q", r.totEff]].concat(lng ? [["R", r.bothEff]] : []).forEach(([c, val]) => cells.push([c + (first + i), val])); });
  effect(t.t3, 35, false); effect(t.t4, 49, true);
  [["G", t.t4c.mP], ["M", t.t4c.mC], ["N", t.t4c.nEff], ["O", t.t4c.oEff], ["P", t.t4c.pEff], ["Q", t.t4c.totEff], ["R", t.t4c.bothEff]].forEach(([c, val]) => cells.push([c + 58, val]));
  const report = (s5, s6, a, b, sum) => {
    [[s5.ps, s6.ps, a], [s5.ts, s6.ts, b]].forEach(([x, y, row]) => {
      [["B", x.pC], ["C", x.uC], ["D", x.priceC], ["E", x.mC], ["F", x.pP], ["G", x.uP], ["H", x.priceP], ["I", x.mP], ["K", x.usageEff], ["L", x.priceEff], ["M", x.total],
        ["O", y.prod], ["P", y.unit], ["Q", y.price], ["R", y.fuel]].forEach(([c, val]) => cells.push([c + row, val])); });
    [["B", s5.sum.pC], ["E", s5.sum.mC], ["F", s5.sum.pP], ["I", s5.sum.mP], ["K", s5.sum.usageEff], ["L", s5.sum.priceEff], ["M", s5.sum.total], ["O", s6.sum.prod], ["R", s6.sum.fuel]]
      .forEach(([c, val]) => cells.push([c + sum, val]));
  };
  report(t.t5.sections[0], t.t6.sections[0], 66, 67, 68); report(t.t5.sections[1], t.t6.sections[1], 71, 72, 73);
  [["E", t.t5.total.mC], ["I", t.t5.total.mP], ["K", t.t5.total.usageEff], ["L", t.t5.total.priceEff], ["M", t.t5.total.total], ["R", t.t6.total]].forEach(([c, val]) => cells.push([c + 74, val]));

  let compared = 0;
  cells.forEach(([addr, mine]) => {
    const excel = v(addr);
    if (excel === null) {
      // 시트가 비워 둔 칸(값이 없거나 '-')은 화면도 비우거나 0 이어야 한다
      assert.ok(mine === null || mine === undefined || mine === 0, `${addr}: 시트는 빈 칸인데 화면 값 ${mine}`);
      return;
    }
    if (mine === null || mine === undefined) { assert.equal(excel, 0, `${addr}: 시트 ${excel} 인데 화면은 빈 값`); return; }
    near(mine, excel, 1e-6 * Math.max(1, Math.abs(excel)), addr);
    compared += 1;
  });
  assert.ok(compared >= 500, `대조한 칸 수 ${compared}`);
  // 눈으로 확인하기 쉬운 값 몇 개 (시트에 보이는 숫자)
  near(t.t1[7].impact, 203.948, 1e-3, "① 합계 손익영향 J14");
  near(t.t2[7].costC, 1508.9987, 1e-3, "② 10월 연료비 합계 H27");
  near(t.t4[6].fC, 169.155, 1e-3, "④ 화장지 소계 연료비(천원/톤) L55 — 호기별 합");
  near(t.t4[6].nEff, -17.4977, 1e-3, "④ 화장지 소계 연료비효과 N55");
  near(t.t4c.totEff, -203.9309, 1e-3, "연료비 복합효과 종합 Q58");
  near(t.t5.total.total, -203.9309, 1e-3, "⑤ 합계 M74");
  near(t.t6.total, 1305.0677, 1e-3, "⑥ 합계 R74");
});

console.log(`\n${passed} passed${process.exitCode ? ", some FAILED" : ""}`);
