/* ============================================================
   move-summary-pages.js — 운영 최적화 › 연료비 요약 (energy-move-summary.html)

   · 당월    = 운영 최적화 › 최적화가 계산한 값 (move-plan-data.js 로 같은 저장값 · 같은 기본값을 읽어 move-plan-calc.js 로 계산)
   · 비교 월 = 고른 달의 실적. 에너지 회계비용 › 연료비 요약과 같은 값을 쓴다
               (그 화면에서 직접 고친 값 /energy-fuel-summaries 가 먼저, 없으면 연료비 배분비율 /energy-ratio-*).
   · 읽기만 한다 — 이 화면에서 저장하는 값은 없다 (비교 월 고른 것만 브라우저에 기억).
   · 표 계산은 move-summary-calc.js.
   ============================================================ */
(function () {
  "use strict";

  const Api = window.SteamEnergyApi;
  const Data = window.MovePlanData;
  const Summary = window.MoveSummaryCalc;
  const Store = window.EnergyStore;
  const yearSelect = document.getElementById("filterYear");
  const monthSelect = document.getElementById("filterMonth");
  const cmpYearSelect = document.getElementById("compareYear");
  const cmpMonthSelect = document.getElementById("compareMonth");
  if (!Api || !Data || !Summary || !Store || !yearSelect || !monthSelect || !cmpYearSelect || !cmpMonthSelect) return;

  const $ = (id) => document.getElementById(id);
  const PERIOD_KEY = "steamlog:shared-period";
  const COMPARE_KEY = "steamlog:move-summary-compare";
  const fin = Number.isFinite;
  const esc = (s) => String(s === null || s === undefined ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const fmt = (v, digits) => (fin(v) ? v.toLocaleString("ko-KR", { minimumFractionDigits: digits, maximumFractionDigits: digits }) : "—");
  const num = (v) => {
    if (v === null || v === undefined || v === "") return null;
    const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, ""));
    return fin(n) ? n : null;
  };

  function showMessage(lines, kind) {
    const box = $("msMessage");
    if (!lines || !lines.length) { box.hidden = true; box.textContent = ""; return; }
    box.hidden = false;
    box.className = "mp-message" + (kind ? " mp-message-" + kind : "");
    box.innerHTML = lines.map(esc).join("<br>");
  }

  // ───────────────────────── 비교 월 (실적) 불러오기 ─────────────────────────
  /** 그 해의 연료비 배분비율과 연료비 요약 직접 입력값 — Map("표|줄|열" → 값) */
  const actualCache = new Map();
  function loadActualYear(year) {
    if (!actualCache.has(year)) {
      const overrides = Store.forLegacy("energy_fuel_summary");
      actualCache.set(year, Promise.all([
        Store.fetchLegacy("energy_fuel_ratio", year),
        overrides.load(year).then(() => new Map(overrides.cells().map((c) => [`${c.row_key}|${c.col_index}`, c.cell_value]))),
      ]).then(([ratio, ov]) => ({ ratio, ov })));
    }
    return actualCache.get(year);
  }

  async function actualModelOf(year, month) {
    const data = await loadActualYear(year);
    const col = month + 1;   // 연료비 배분비율 열: 1 = 전년 12월, 2 ~ 13 = 1 ~ 12월
    return Summary.actualModel(year, month, {
      ratio: (table, rowNo) => num(data.ratio.get(`${table}|r${String(rowNo).padStart(2, "0")}|${col}`)),
      override: (key) => num(data.ov.get(`${key}|${month}`)),
    });
  }

  // ───────────────────────── 그리기 ─────────────────────────
  /** 숫자 칸 — group: cmp(비교 월) · cur(당월) · eff(증감 · 효과) · ref(참고), edge: 묶음의 첫 칸(굵은 세로선) */
  function td(v, digits, group, edge) {
    const cls = ["ms-g-" + group];
    if (edge) cls.push("ms-edge");
    if (!fin(v)) cls.push("ms-none");
    else if (v < 0 && Math.abs(v) >= 0.5 * Math.pow(10, -digits)) cls.push("ms-neg");
    return `<td class="${cls.join(" ")}">${fmt(v, digits)}</td>`;
  }
  const blank = (group, edge) => `<td class="ms-g-${group} ms-none${edge ? " ms-edge" : ""}">—</td>`;
  const th = (text, group, extra) => `<th class="ms-g-${group}${extra ? " " + extra : ""}">${text}</th>`;

  function renderT1(rows, labels) {
    const body = rows.map((r) => `<tr class="${r.isSum ? "summary-row" : ""}"><th>${esc(r.label)}</th>`
      + td(r.prodP, 0, "cmp", true) + td(r.unitP, 1, "cmp") + td(r.fuelP, 1, "cmp")
      + td(r.prodC, 0, "cur", true) + td(r.unitC, 1, "cur") + td(r.fuelC, 1, "cur")
      + td(r.unitDelta, 1, "eff", true) + td(r.fuelDelta, 1, "eff") + td(r.impact, 1, "eff")
      + td(r.analyzed, 1, "ref", true) + td(r.errCost, 1, "ref") + td(r.steamEff, 1, "ref") + td(r.lngEff, 1, "ref")
      + td(r.usageEff, 1, "ref") + td(r.refTotal, 1, "ref") + "</tr>");
    const three = (g) => th("제품생산량<br>(톤)", g, "ms-edge") + th("톤당연료비<br>(천원/톤)", g) + th("총연료비용<br>(백만원)", g);
    $("msT1").innerHTML = `<thead><tr><th rowspan="2">설비명</th>
      <th colspan="3" class="ms-g-cmp ms-edge">${esc(labels.cmp)}</th><th colspan="3" class="ms-g-cur ms-edge">${esc(labels.cur)}</th>
      <th colspan="3" class="ms-g-eff ms-edge">비교 월 대비 증감</th><th colspan="6" class="ms-g-ref ms-edge">참고 (백만원)</th></tr>
      <tr>${three("cmp")}${three("cur")}
      ${th("톤당연료비<br>(천원/톤)", "eff", "ms-edge")}${th("연료비용<br>(백만원)", "eff")}${th("손익영향<br>(백만원)", "eff")}
      ${th("분석된<br>연료비", "ref", "ms-edge")}${th("오차비용", "ref")}${th("스팀운영<br>단가영향", "ref")}${th("LNG<br>단가영향", "ref")}${th("사용량<br>증감영향", "ref")}${th("합계", "ref")}
      </tr></thead><tbody>${body.join("")}</tbody>`;
  }

  function renderT2(rows, labels) {
    const body = rows.map((r) => {
      const head = r.idx === 0 ? `<th rowspan="5" class="ms-group">스팀생산설비</th><th>${esc(r.label)}</th>`
        : r.idx < 5 ? `<th>${esc(r.label)}</th>` : `<th colspan="2">${esc(r.label)}</th>`;
      return `<tr class="${r.isSum ? "summary-row" : ""}">${head}`
        + td(r.usageP, 0, "cmp", true) + td(r.priceP, 1, "cmp") + td(r.costP, 1, "cmp")
        + td(r.usageC, 0, "cur", true) + td(r.priceC, 1, "cur") + td(r.costC, 1, "cur")
        + td(r.usageDelta, 0, "eff", true) + td(r.priceDelta, 1, "eff") + td(r.costDelta, 1, "eff") + td(r.impact, 1, "eff") + "</tr>";
    });
    const three = (g) => th("스팀사용량<br>(톤)", g, "ms-edge") + th("스팀단가<br>(천원/톤)", g) + th("운영비용<br>(백만원)", g);
    $("msT2").innerHTML = `<thead><tr><th rowspan="2">대분류</th><th rowspan="2">설비명</th>
      <th colspan="3" class="ms-g-cmp ms-edge">${esc(labels.cmp)}</th><th colspan="3" class="ms-g-cur ms-edge">${esc(labels.cur)}</th>
      <th colspan="3" class="ms-g-eff ms-edge">비교 월 대비 증감</th><th rowspan="2" class="ms-g-eff">손익영향<br>(백만원)</th></tr>
      <tr>${three("cmp")}${three("cur")}${three("eff")}</tr></thead><tbody>${body.join("")}</tbody>`;
  }

  function renderEffect(id, rows, labels, lngMode, combined) {
    const body = rows.map((r) => `<tr class="${r.isSum ? "summary-row" : ""}"><th>${esc(r.label)}</th>`
      + td(r.pP, 0, "cmp", true) + td(r.uP, 3, "cmp") + td(r.gP, 0, "cmp") + td(r.priceP, 1, "cmp") + td(r.fP, 1, "cmp") + td(r.mP, 1, "cmp")
      + td(r.pC, 0, "cur", true) + td(r.uC, 3, "cur") + td(r.gC, 0, "cur") + td(r.priceC, 1, "cur") + td(r.fC, 1, "cur") + td(r.mC, 1, "cur")
      + td(r.nEff, 1, "eff", true) + td(r.oEff, 1, "eff") + td(r.pEff, 1, "eff") + td(r.totEff, 1, "eff")
      + (lngMode ? td(r.bothEff, 1, "ref", true) : "") + "</tr>");
    if (lngMode && combined) {
      // 연료비 복합효과 — ③ 합계 + ④ 합계 (엑셀 58행)
      const five = (g) => blank(g, true) + blank(g) + blank(g) + blank(g) + blank(g);
      body.push(`<tr class="summary-row"><th>연료비 복합효과</th>` + five("cmp") + td(combined.mP, 1, "cmp") + five("cur") + td(combined.mC, 1, "cur")
        + td(combined.nEff, 1, "eff", true) + td(combined.oEff, 1, "eff") + td(combined.pEff, 1, "eff") + td(combined.totEff, 1, "eff")
        + td(combined.bothEff, 1, "ref", true) + "</tr>");
    }
    const six = (g) => th("생산량<br>(톤)", g, "ms-edge")
      + (lngMode ? th("원단위<br>(㎥/톤)", g) + th("LNG사용량<br>(㎥)", g) + th("LNG단가<br>(원/㎥)", g)
        : th("원단위<br>(스팀톤/톤)", g) + th("스팀사용량<br>(스팀톤)", g) + th("스팀단가<br>(천원/톤)", g))
      + th("연료비<br>(천원/톤)", g) + th("연료비<br>(백만원)", g);
    $(id).innerHTML = `<thead><tr><th rowspan="2">호기</th>
      <th colspan="6" class="ms-g-cmp ms-edge">${esc(labels.cmp)}</th><th colspan="6" class="ms-g-cur ms-edge">${esc(labels.cur)}</th>
      <th colspan="4" class="ms-g-eff ms-edge">손익효과 (백만원)</th>${lngMode ? `<th rowspan="2" class="ms-g-ref ms-edge">합계<br>(스팀 + LNG)</th>` : ""}</tr>
      <tr>${six("cmp")}${six("cur")}${th("연료비효과", "eff", "ms-edge")}${th("원단위효과", "eff")}${th("단가효과", "eff")}${th("종합효과", "eff")}</tr>
      </thead><tbody>${body.join("")}</tbody>`;
  }

  function renderT5(t5, labels) {
    const body = [];
    t5.sections.forEach((s, index) => {
      const unitDigits = index === 0 ? 3 : 2;
      [["PS", s.ps], ["화)초지", s.ts]].forEach(([label, r], i) => {
        body.push(`<tr>${i === 0 ? `<th rowspan="3" class="ms-group">${esc(s.name)}</th>` : ""}<th>${label}</th>`
          + td(r.pC, 0, "cur", true) + td(r.uC, unitDigits, "cur") + td(r.priceC, 1, "cur") + td(r.mC, 1, "cur")
          + td(r.pP, 0, "cmp", true) + td(r.uP, unitDigits, "cmp") + td(r.priceP, 1, "cmp") + td(r.mP, 1, "cmp")
          + td(r.usageEff, 1, "eff", true) + td(r.priceEff, 1, "eff") + td(r.total, 1, "eff") + "</tr>");
      });
      body.push(`<tr class="summary-row"><th>소 계</th>`
        + td(s.sum.pC, 0, "cur", true) + blank("cur") + blank("cur") + td(s.sum.mC, 1, "cur")
        + td(s.sum.pP, 0, "cmp", true) + blank("cmp") + blank("cmp") + td(s.sum.mP, 1, "cmp")
        + td(s.sum.usageEff, 1, "eff", true) + td(s.sum.priceEff, 1, "eff") + td(s.sum.total, 1, "eff") + "</tr>");
    });
    const t = t5.total;
    body.push(`<tr class="summary-row"><th colspan="2">합  계</th>`
      + blank("cur", true) + blank("cur") + blank("cur") + td(t.mC, 1, "cur")
      + blank("cmp", true) + blank("cmp") + blank("cmp") + td(t.mP, 1, "cmp")
      + td(t.usageEff, 1, "eff", true) + td(t.priceEff, 1, "eff") + td(t.total, 1, "eff") + "</tr>");
    const four = (g) => th("생산량<br>(톤)", g, "ms-edge") + th("원단위", g) + th("단가", g) + th("연료비<br>(백만원)", g);
    $("msT5").innerHTML = `<thead><tr><th rowspan="2" colspan="2">구분</th>
      <th colspan="4" class="ms-g-cur ms-edge">${esc(labels.cur)}</th><th colspan="4" class="ms-g-cmp ms-edge">${esc(labels.cmp)}</th>
      <th colspan="3" class="ms-g-eff ms-edge">손익영향 (백만원)</th></tr>
      <tr>${four("cur")}${four("cmp")}${th("사용량", "eff", "ms-edge")}${th("단가", "eff")}${th("합계", "eff")}</tr></thead><tbody>${body.join("")}</tbody>`;
  }

  function renderT6(t6, labels) {
    const body = [];
    t6.sections.forEach((s, index) => {
      const unitDigits = index === 0 ? 3 : 2;
      [["PS", s.ps], ["화)초지", s.ts]].forEach(([label, r], i) => {
        body.push(`<tr>${i === 0 ? `<th rowspan="3" class="ms-group">${esc(s.name)}</th>` : ""}<th>${label}</th>`
          + td(r.prod, 0, "cur", true) + td(r.unit, unitDigits, "cmp") + td(r.price, 1, "cmp") + td(r.fuel, 1, "eff") + "</tr>");
      });
      body.push(`<tr class="summary-row"><th>소 계</th>` + td(s.sum.prod, 0, "cur", true) + blank("cmp") + blank("cmp") + td(s.sum.fuel, 1, "eff") + "</tr>");
    });
    body.push(`<tr class="summary-row"><th colspan="2">합  계</th>` + blank("cur", true) + blank("cmp") + blank("cmp") + td(t6.total, 1, "eff") + "</tr>");
    $("msT6Title").textContent = `⑥ ${labels.curShort} 연료비 (${labels.cmpShort} 원단위 동일 기준)`;
    $("msT6").innerHTML = `<thead><tr><th colspan="2">구분</th>
      ${th(`생산량 (톤)<br><small>${esc(labels.curShort)}</small>`, "cur", "ms-edge")}${th(`원단위<br><small>${esc(labels.cmpShort)}</small>`, "cmp")}
      ${th(`단가<br><small>${esc(labels.cmpShort)}</small>`, "cmp")}${th("연료비<br>(백만원)", "eff")}</tr></thead><tbody>${body.join("")}</tbody>`;
  }

  function renderSummary(tables, cur, labels) {
    // 카드는 ① 합계 줄과 같은 값이다 (호기별 총 연료비). ① 이 비면 ② 연료비 합계로 대신한다.
    const all = tables.t1[7];
    const total = tables.t2[7];
    const costC = fin(all.fuelC) ? all.fuelC : total.costC;
    const costP = fin(all.fuelP) ? all.fuelP : total.costP;
    const delta = fin(costC) && fin(costP) ? costC - costP : null;
    const cards = [];
    const card = (label, value, sub, tone) => `<div class="mp-stat${tone ? " mp-stat-" + tone : ""}"><span class="mp-stat-label">${esc(label)}</span>`
      + `<strong class="mp-stat-value">${esc(value)}</strong><span class="mp-stat-sub">${esc(sub || "")}</span></div>`;
    const million = (v) => (fin(v) ? fmt(v, 1) + " 백만원" : "—");
    const signed = (v, digits) => (!fin(v) ? "—" : (v > 0 ? "+" : v < 0 ? "−" : "") + fmt(Math.abs(v), digits));
    const tone = (v) => (!fin(v) || Math.abs(v) < 0.05 ? "" : v > 0 ? "bad" : "good");
    const split = !cur.meta.hasPlan ? "생산계획 없음" : cur.meta.actualDays > 0 ? `실적 ${cur.meta.actualDays}일 + 계획 ${cur.meta.planDays}일` : "전부 계획";
    cards.push(card(`당월 연료비 합계 (${labels.curShort})`, million(costC), `운영 최적화 · ${split}`));
    cards.push(card(`비교 월 연료비 합계 (${labels.cmpShort})`, million(costP), "실적 · 연료비 배분비율"));
    cards.push(card("연료비 증감", fin(delta) ? signed(delta, 1) + " 백만원" : "—",
      fin(delta) && costP !== 0 ? `비교 월 대비 ${signed((delta / costP) * 100, 1)}%` : "", tone(delta)));
    cards.push(card("톤당 연료비 (당월)", fin(all.unitC) ? fmt(all.unitC, 1) + " 천원/톤" : "—",
      fin(all.unitP) ? `비교 월 ${fmt(all.unitP, 1)} (${signed(all.unitDelta, 1)})` : "비교 월 값 없음", tone(all.unitDelta)));
    $("msSummary").innerHTML = cards.join("");
  }

  // ───────────────────────── 기간 ─────────────────────────
  function previousOf(year, month) {
    return month > 1 ? { year, month: month - 1 } : { year: year - 1, month: 12 };
  }

  /** 비교 월 — '전월'(자동)이면 당월의 앞 달, 아니면 고른 연 · 월 */
  function comparePeriod() {
    const year = Number(yearSelect.value);
    const month = Number(monthSelect.value);
    if (cmpMonthSelect.value === "auto") return previousOf(year, month);
    return { year: Number(cmpYearSelect.value), month: Number(cmpMonthSelect.value) };
  }

  function populatePeriod() {
    const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || "{}") || {}; } catch (e) { return {}; } };
    const saved = read(PERIOD_KEY);
    const savedCmp = read(COMPARE_KEY);
    const now = new Date();
    const currentYear = now.getFullYear();
    const savedYear = saved.year || String(currentYear);
    const savedMonth = saved.month || String(now.getMonth() + 1).padStart(2, "0");
    for (let year = currentYear + 1; year >= currentYear - 5; year -= 1) {
      yearSelect.add(new Option(String(year), String(year), false, String(year) === savedYear));
      cmpYearSelect.add(new Option(String(year), String(year)));
    }
    cmpMonthSelect.add(new Option("전월", "auto"));
    for (let month = 1; month <= 12; month += 1) {
      const value = String(month).padStart(2, "0");
      monthSelect.add(new Option(`${month}월`, value, false, value === savedMonth));
      cmpMonthSelect.add(new Option(`${month}월`, value));
    }
    const fixed = /^(0[1-9]|1[0-2])$/.test(String(savedCmp.month || "")) && savedCmp.year;
    cmpMonthSelect.value = fixed ? savedCmp.month : "auto";
    if (fixed) cmpYearSelect.value = String(savedCmp.year);
    syncCompare();
  }

  /** '전월'이면 연도 칸을 잠그고 당월의 앞 달 연도를 보여 준다 */
  function syncCompare() {
    // 고른 값이 목록에 없으면(저장해 둔 연도가 목록 밖 등) 전월로 돌린다
    if (cmpMonthSelect.value !== "auto" && (!cmpMonthSelect.value || !cmpYearSelect.value)) cmpMonthSelect.value = "auto";
    const auto = cmpMonthSelect.value === "auto";
    cmpYearSelect.disabled = auto;
    if (auto) {
      const prev = previousOf(Number(yearSelect.value), Number(monthSelect.value));
      if (![...cmpYearSelect.options].some((o) => o.value === String(prev.year))) cmpYearSelect.add(new Option(String(prev.year), String(prev.year)));
      cmpYearSelect.value = String(prev.year);
      cmpMonthSelect.options[0].textContent = `전월 (${prev.month}월)`;
    } else {
      cmpMonthSelect.options[0].textContent = "전월";
    }
  }

  // ───────────────────────── 엑셀 다운로드 ─────────────────────────
  // 에너지 회계비용 › 연료비 요약과 같은 서식. 당월 값은 여기서 계산한 것이라 화면에 그린 두 달의 값을 보낸다.
  const excelButton = $("msExcelDownload");
  let shown = null;   // 지금 화면에 그려진 값 { year, month, compareYear, compareMonth, current, compare }
  let exporting = false;

  function setShown(value) {
    shown = value;
    excelButton.disabled = exporting || !shown;
  }

  function excelModel(model) {
    const byMachine = (values) => [0, 1, 3, 4, 5].map((i) => (fin(values[i]) ? values[i] : null));
    return {
      production: byMachine(model.prod), fuel: byMachine(model.fuel),
      steamUnit: byMachine(model.steamUnit), lngUnit: byMachine(model.lngUnit),
      boilers: model.boiler.map((b) => ({ usage: b.usage, price: b.price, cost: b.cost })),
      procLngCost: model.procLngCost, lngPrice: model.lngPrice,
    };
  }

  async function downloadExcel() {
    if (!shown || exporting) return;
    const body = shown;
    const label = excelButton.innerHTML;
    exporting = true;
    excelButton.disabled = true;
    excelButton.textContent = "만드는 중…";
    try {
      const response = await fetch("/steam-energy-api/energy-excel/move-summary/export-excel", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error(await window.ExcelUploadErrors.message(response, "엑셀 다운로드에 실패했습니다."));
      const url = URL.createObjectURL(await response.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `연료비 요약 ${body.year}년 ${body.month}월 (운영 최적화).xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      window.alert(error && error.message ? error.message : "엑셀 다운로드에 실패했습니다.");
    } finally {
      exporting = false;
      excelButton.innerHTML = label;
      excelButton.disabled = !shown;
    }
  }

  let loadSeq = 0;
  async function reload() {
    syncCompare();
    const year = Number(yearSelect.value);
    const month = Number(monthSelect.value);
    const cmp = comparePeriod();
    try {
      localStorage.setItem(PERIOD_KEY, JSON.stringify({ year: yearSelect.value, month: monthSelect.value }));
      localStorage.setItem(COMPARE_KEY, JSON.stringify(cmpMonthSelect.value === "auto" ? { month: "auto" }
        : { year: cmpYearSelect.value, month: cmpMonthSelect.value }));
    } catch (e) { /* 저장 못 해도 화면은 쓴다 */ }
    const seq = ++loadSeq;
    setShown(null);
    try {
      const [ctx, cmpModel] = await Promise.all([Data.load(year), actualModelOf(cmp.year, cmp.month)]);
      if (seq !== loadSeq) return;   // 그 사이 다른 달을 골랐다
      const { resolved, result } = Data.compute(year, month, ctx.yd, ctx.prev);
      const curModel = Summary.planModel(resolved, result);
      const tables = Summary.build(curModel, cmpModel);
      const labels = {
        cur: `${year}년 ${month}월 (당월 · 운영 최적화)`, cmp: `${cmp.year}년 ${cmp.month}월 (비교 · 실적)`,
        curShort: `${String(year).slice(2)}년 ${month}월`, cmpShort: `${String(cmp.year).slice(2)}년 ${cmp.month}월`,
      };
      renderSummary(tables, curModel, labels);
      renderT1(tables.t1, labels);
      renderT2(tables.t2, labels);
      renderEffect("msT3", tables.t3, labels, false);
      renderEffect("msT4", tables.t4, labels, true, tables.t4c);
      renderT5(tables.t5, labels);
      renderT6(tables.t6, labels);
      setShown({ year, month, compareYear: cmp.year, compareMonth: cmp.month, current: excelModel(curModel), compare: excelModel(cmpModel) });

      const notes = [];
      const failed = ctx.yd.failed.concat(ctx.prev.failed);
      if (failed.length) notes.push(`일부 자료를 불러오지 못했습니다 (${failed.length}건). 해당 값은 빈 값으로 계산했습니다.`);
      if (!curModel.meta.hasPlan) notes.push(`운영 최적화에 ${year}년 ${month}월 생산계획이 없습니다 — 당월의 호기별 값이 비어 있습니다. 운영 최적화 › 최적화에서 생산계획을 넣어 주세요.`);
      else if (!curModel.meta.costKnown) notes.push("당월: 단가가 없는 항목은 비용에서 빠져 있습니다 (운영 최적화 › 최적화의 단가를 확인해 주세요).");
      if ([0, 1, 3, 4, 5].every((i) => !fin(cmpModel.prod[i]))) {
        notes.push(`비교 월 ${cmp.year}년 ${cmp.month}월의 연료비 배분비율 자료가 없습니다 — 비교 월 값이 비어 있습니다.`);
      }
      showMessage(notes, failed.length ? "error" : "");
    } catch (error) {
      if (seq !== loadSeq) return;
      console.error(error);
      showMessage(["자료를 불러오지 못했습니다: " + (error && error.message ? error.message : error)], "error");
    }
  }

  excelButton.addEventListener("click", downloadExcel);
  populatePeriod();
  [yearSelect, monthSelect, cmpYearSelect, cmpMonthSelect].forEach((el) => el.addEventListener("change", reload));
  $("filterSubmit").addEventListener("click", () => {
    // 다른 화면에서 값을 고쳤을 수 있다 — 조회를 누르면 새로 읽는다
    Data.clearCache();
    actualCache.clear();
    reload();
  });
  reload();
})();
