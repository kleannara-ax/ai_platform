/* 단가 입력 페이지 — 엑셀 "2. 단가 등록 (관리자)" 시트 구조를 반영한 확장판.
 *  - 시설별 세부 단가 항목을 연/월(1~12) 그리드로 등록. 저장 표: steam_price (규격 API /steam-energy-api/prices, 2026-11 전환).
 *  - 단가를 고치면 연동 대상 페이지의 그 달 전체 일자에 일괄 적용 (unit-price-common.js 의 PRICE_LINKS).
 *    LNG → LNG 연료 사용 비용 / 유동상·폐합성 → 유동상·소각로·복합 일일 사용량 + 세부 운영내역·도급내역 /
 *    복합보일러 BSC·ASC → Invoice Summary(VK) 의 그 달 단가 칸.
 *  - 신설소각로: 항목/DB만 존재, 아직 아무것도 연결하지 않음.
 *  - "자동계산" 항목은 화면에서 직접 입력하지 않음(계산식 안내만 표시).
 */
document.addEventListener("DOMContentLoaded", () => {
  if ((window.location.pathname.split("/").pop() || "") !== "unit-price.html") return;
  const UP = window.UnitPrice;
  if (!UP) { console.error("UnitPrice 공용 모듈이 로드되지 않았습니다."); return; }

  const SHARED_PERIOD_KEY = "steamlog:shared-period";
  const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1);

  // 엑셀 "2. 단가 등록 (관리자)" 시트의 시설·항목 구성.
  //  method: "direct"(직접입력) | "auto"(자동계산, 화면 입력 불가)
  const GROUPS = [
    {
      facility: "LNG",
      items: [
        { code: "lng_unit", label: "LNG 단가", unit: "원/㎥", method: "direct" },
      ],
    },
    {
      facility: "복합보일러",
      items: [
        // Invoice Summary(VK) 의 BSC·ASC 블록 — 단가(Won/ton steam)와 ESCALATION FACTOR 를 여기서 넣는다.
        { code: "comb_bsc",          label: "BSC 단가",                    unit: "원/톤", method: "direct" },
        { code: "comb_bsc_factor",   label: "BSC FACTOR",                  unit: "",      method: "direct" },
        // 2026-11 새 계약: BSC 단가·FACTOR 는 BSCⅠ 에 쓰고, 보증량 중 BSCⅡ 몫은 BSCⅡ 단가로 계산한다 (계수 없음).
        { code: "comb_bsc2",         label: "BSCⅡ 단가 (2026.11~)",        unit: "원/톤", method: "direct" },
        { code: "comb_asc",          label: "ASC 단가",                    unit: "원/톤", method: "direct" },
        { code: "comb_asc_factor",   label: "ASC FACTOR",                  unit: "",      method: "direct" },
        // 보증량은 달마다 다르므로 월별로만 넣는다. 일괄 칸은 입력이 아니라 12개월 합을 보여 준다.
        { code: "comb_bsc_guarantee",label: "BSC 보증량",                  unit: "",      method: "direct", bulk: "sum" },
        // BSC 보증량 안에 들어 있는 BSCⅡ 몫. BSCⅠ 물량 = BSC 보증량 − BSCⅡ 보증량
        { code: "comb_bsc2_guarantee", label: "└ 그중 BSCⅡ (2026.11~)",   unit: "",      method: "direct", bulk: "sum" },
      ],
    },
    // 폐합성소각로 1호기는 고정단가만 등록한다 — 스팀단가는 쓰지 않아 뺐다(2026-10).
    {
      facility: "폐합성소각로 1호기",
      items: [
        { code: "waste1_fixed_hr",   label: "고정단가",          unit: "원/HR", method: "direct" },
      ],
    },
    {
      facility: "폐합성소각로 2호기",
      items: [
        { code: "waste2_steam",      label: "스팀단가",          unit: "원/톤", method: "direct" },
        { code: "waste2_fixed_hr",   label: "고정단가",          unit: "원/HR", method: "direct" },
      ],
    },
    {
      facility: "유동상소각로",
      items: [
        { code: "fluid_steam",      label: "스팀단가",          unit: "원/톤", method: "direct" },
        { code: "fluid_fixed_hr",   label: "고정단가",          unit: "원/HR", method: "direct" },
      ],
    },
    {
      facility: "신설소각로",
      badge: "미연결",
      items: [
        { code: "newinc_steam",      label: "스팀단가",   unit: "원/톤", method: "direct" },
        { code: "newinc_fixed_cost", label: "고정비용",   unit: "",      method: "direct" },
      ],
    },
  ];
  // 항목에 시설명을 붙여 둔다 — 저장 시 facility·itemName·unit 을 표에 같이 넣는다.
  GROUPS.forEach((g) => g.items.forEach((item) => { item.facility = g.facility; }));
  const ALL_ITEMS = GROUPS.reduce((a, g) => a.concat(g.items), []);
  const ITEM_BY_CODE = ALL_ITEMS.reduce((m, item) => { m[item.code] = item; return m; }, {});
  function metaOf(code) {
    const item = ITEM_BY_CODE[code] || {};
    return { facility: item.facility, label: item.label, unit: item.unit };
  }
  const COLSPAN = 2 + MONTHS.length; // 항목 + 일괄 + 12개월

  const yearSelect = document.getElementById("priceYear");
  const reloadBtn = document.getElementById("priceReload");
  const headRow = document.getElementById("priceHeadRow");
  const body = document.getElementById("priceBody");
  const msg = document.getElementById("priceMsg");

  function readSharedYear() {
    try { const p = JSON.parse(localStorage.getItem(SHARED_PERIOD_KEY) || "{}"); return Number(p.year) || new Date().getFullYear(); }
    catch (e) { return new Date().getFullYear(); }
  }
  let currentYear = readSharedYear();

  (function initYears() {
    const now = new Date().getFullYear();
    for (let y = now - 5; y <= now + 2; y += 1) {
      const opt = document.createElement("option");
      opt.value = String(y); opt.textContent = `${y}년`;
      yearSelect.appendChild(opt);
    }
    yearSelect.value = String(currentYear);
  })();

  function setMsg(text, ok) { msg.textContent = text || ""; msg.className = "up-msg " + (ok ? "ok" : "err"); }

  // ── 천단위 구분 기호 ────────────────────────────────────────
  //  화면에는 18,760 으로 보이고 입력·저장은 숫자만 쓴다.
  function rawNumber(value) { return String(value == null ? "" : value).replace(/[,\s]/g, ""); }
  function withCommas(value) {
    const raw = rawNumber(value);
    if (raw === "") return "";
    const number = Number(raw);
    if (!Number.isFinite(number)) return String(value);
    return number.toLocaleString("ko-KR", { maximumFractionDigits: 4 });
  }
  function showFormatted(input) { if (input) input.value = withCommas(input.value); }

  // 입력 중에는 숫자 그대로, 벗어나면 콤마 표기로.
  body.addEventListener("focusin", (e) => {
    const input = e.target.closest("input[data-role]");
    if (input) input.value = rawNumber(input.value);
  });
  body.addEventListener("focusout", (e) => {
    const input = e.target.closest("input[data-role]");
    if (input) showFormatted(input);
  });
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

  function buildTable() {
    // 헤더: 항목 · 일괄 뒤에 1~12월
    MONTHS.forEach((m) => {
      const th = document.createElement("th");
      th.textContent = `${m}월`;
      headRow.appendChild(th);
    });

    const rows = [];
    GROUPS.forEach((g) => {
      const badge = g.badge ? ` <span class="grp-badge">${esc(g.badge)}</span>` : "";
      rows.push(`<tr class="group-row"><td class="group-cell" colspan="${COLSPAN}">${esc(g.facility)}${badge}</td></tr>`);
      g.items.forEach((item) => {
        const isAuto = item.method === "auto";
        const methodBadge = isAuto
          ? `<span class="mtd mtd-auto" title="${esc(item.note || "자동계산")}">자동</span>`
          : `<span class="mtd mtd-direct">직접</span>`;
        const unit = item.unit ? ` <span class="up-unit">${esc(item.unit)}</span>` : "";
        // 다른 페이지 단가 칸과 연동되는 항목 표시
        const link = UP.priceLink(item.code);
        const linkBadge = link
          ? ` <span class="mtd mtd-link" title="이 단가를 고치면 해당 월 ${esc(link.label)} 에 일괄 적용됩니다">연동</span>`
          : "";
        const note = isAuto && item.note ? `<div class="auto-note">${esc(item.note)}</div>` : "";
        const dis = isAuto ? " disabled" : "";
        const bulk = item.bulk === "sum"
          ? `<td class="bulk-col"><input data-role="bulk-sum" data-code="${item.code}" readonly tabindex="-1" placeholder="—" title="12개월 합계 (입력은 월별 칸에)"></td>`
          : `<td class="bulk-col"><input data-role="bulk" data-undo-skip data-code="${item.code}" inputmode="decimal" placeholder="—"${dis}></td>`;
        const months = MONTHS.map((m) =>
          `<td><input data-role="month" data-code="${item.code}" data-month="${m}" inputmode="decimal"${dis}></td>`
        ).join("");
        rows.push(`<tr class="item-row${isAuto ? " auto-row" : ""}">
          <th class="item-col" scope="row"><span class="item-label">${esc(item.label)}${unit}</span> ${methodBadge}${linkBadge}${note}</th>
          ${bulk}${months}
        </tr>`);
      });
    });
    body.innerHTML = rows.join("");
  }

  function monthInput(code, m) { return body.querySelector(`input[data-role="month"][data-code="${code}"][data-month="${m}"]`); }

  // 일괄 칸이 합계인 항목(BSC 보증량): 12개월 칸을 더해 보여 준다. 하나도 없으면 빈 칸.
  function refreshBulkSum(code) {
    const target = body.querySelector(`input[data-role="bulk-sum"][data-code="${code}"]`);
    if (!target) return;
    let sum = 0;
    let any = false;
    MONTHS.forEach((m) => {
      const raw = rawNumber(monthInput(code, m)?.value);
      if (raw === "" || !Number.isFinite(Number(raw))) return;
      sum += Number(raw);
      any = true;
    });
    target.value = any ? withCommas(sum) : "";
  }
  function refreshAllBulkSums() {
    ALL_ITEMS.filter((item) => item.bulk === "sum").forEach((item) => refreshBulkSum(item.code));
  }

  /** 저장된 단가를 칸에 보여 준다. 화면은 소수 4자리까지라 원래 값은 따로 둔다 (되돌리기가 쓴다) */
  function showStored(input, value) {
    input.value = withCommas(value);
    input.dataset.rawValue = rawNumber(value);
  }

  async function load() {
    reloadBtn.disabled = true;
    setMsg("불러오는 중…", true);
    try {
      const reg = await UP.fetchPrices(currentYear);
      ALL_ITEMS.forEach((item) => {
        MONTHS.forEach((m) => {
          const input = monthInput(item.code, m);
          if (input) showStored(input, UP.registeredValue(reg, item.code, m) ?? "");
        });
        const bulk = body.querySelector(`input[data-role="bulk"][data-code="${item.code}"]`);
        if (bulk) bulk.value = "";
      });
      refreshAllBulkSums();
      setMsg("", true);
    } catch (e) {
      setMsg("불러오기 실패" + (e && e.message ? ` · ${e.message}` : ""), false);
    } finally {
      reloadBtn.disabled = false;
    }
  }

  async function saveMonth(code, m, value) {
    try {
      await UP.savePrice(currentYear, code, m, value, metaOf(code));
      const link = UP.priceLink(code);
      if (!link) { setMsg("저장됨", true); return; }
      // 연동 항목은 그 달 대상 페이지 전체 일자에 함께 반영한다.
      setMsg(`저장됨 · ${m}월 ${link.label} 반영 중…`, true);
      const result = await UP.applyPriceLink(code, currentYear, m, value);
      setMsg(result.applied
        ? (result.monthly
            ? `저장됨 · ${currentYear}년 ${m}월 ${link.label} 적용`
            : `저장됨 · ${m}월 ${link.label} ${result.applied}일 적용`)
        : "저장됨", true);
    } catch (e) { setMsg("저장 실패" + (e && e.message ? ` · ${e.message}` : ""), false); }
  }

  // 개별 월 저장 (change/blur)
  body.addEventListener("change", (e) => {
    const input = e.target.closest('input[data-role="month"]');
    if (!input || input.disabled) return;
    input.dataset.rawValue = rawNumber(input.value);
    refreshBulkSum(input.dataset.code);
    saveMonth(input.dataset.code, Number(input.dataset.month), rawNumber(input.value));
  });

  // 일괄: 값 입력 후 blur/Enter → 12개월 채우고 저장
  async function applyBulk(input) {
    if (input.disabled) return;
    const code = input.dataset.code;
    const raw = rawNumber(input.value);
    if (raw === "") return;
    const before = MONTHS.map((m) => monthInput(code, m)?.dataset.rawValue ?? "");
    if (before.some((value) => value !== raw)) {
      window.SteamUndo?.push({ undo: () => putMonths(code, before), redo: () => putMonths(code, MONTHS.map(() => raw)) });
    }
    input.value = "";
    await putMonths(code, MONTHS.map(() => raw));
  }

  /** 12개월 단가를 한꺼번에 넣고 저장한다 (일괄 입력, 그 되돌리기) */
  async function putMonths(code, values) {
    setMsg("일괄 적용 중…", true);
    for (const m of MONTHS) {
      const mi = monthInput(code, m);
      if (mi) showStored(mi, values[m - 1]);
    }
    refreshBulkSum(code);
    try {
      await Promise.all(MONTHS.map((m) => UP.savePrice(currentYear, code, m, values[m - 1], metaOf(code))));

      const link = UP.priceLink(code);
      if (!link) { setMsg("일괄 적용·저장 완료", true); return; }
      // 연동 항목은 12개월 각각의 대상 페이지에도 일괄 반영한다.
      for (const m of MONTHS) {
        setMsg(`${link.label} 반영 중… (${m}/12월)`, true);
        await UP.applyPriceLink(code, currentYear, m, values[m - 1]);
      }
      setMsg(`일괄 적용·저장 완료 · ${link.label} 12개월 반영`, true);
    } catch (e) { setMsg("일괄 저장 실패" + (e && e.message ? ` · ${e.message}` : ""), false); }
  }
  body.addEventListener("change", (e) => {
    const bulk = e.target.closest('input[data-role="bulk"]');
    if (bulk) applyBulk(bulk);
  });
  body.addEventListener("keydown", (e) => {
    const bulk = e.target.closest('input[data-role="bulk"]');
    if (bulk && e.key === "Enter") { e.preventDefault(); applyBulk(bulk); }
  });

  // 조회 연도를 바꾸면 [조회] 를 누르지 않아도 바로 불러온다.
  function applyYear() {
    currentYear = Number(yearSelect.value) || new Date().getFullYear();
    try {
      const prev = JSON.parse(localStorage.getItem(SHARED_PERIOD_KEY) || "{}");
      localStorage.setItem(SHARED_PERIOD_KEY, JSON.stringify({ year: currentYear, month: prev.month || "01" }));
    } catch (e) {}
    load();
  }
  yearSelect.addEventListener("change", applyYear);
  reloadBtn.addEventListener("click", applyYear);

  buildTable();
  load();
});
