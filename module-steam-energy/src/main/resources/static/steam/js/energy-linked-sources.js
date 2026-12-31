/**
 * 에너지 회계비용 페이지들이 함께 쓰는 연동 값.
 *
 * 마감비교(energy-month-compare)와 연료비 배분비율(energy-fuel-ratio)이 같은 값을 쓰므로
 * 한 곳에 둔다. 두 페이지가 따로 들고 있으면 한쪽만 바뀌어 숫자가 어긋난다.
 *
 *  1) 차감비 고정값 — 월마다 바뀌지 않는다 (백만원)
 *  2) 복합보일러 스팀구매 — SRF Boiler 인보이스 Summary(VK) 의
 *     "TOTAL SERVICE CHARGES FOR THE MONTH" (원) 를 백만원으로 바꾼 값
 *  3) 복합 LNG 사용량, 처분부담금 등 — SRF Boiler Client Invoice 1. Utilities(전력 제외) + 2. Other Charge
 *     청구금액 합을 백만원으로 바꾼 값
 *  4) 호기별 스팀사용량(톤) — 원단위 일지 › 스팀 사용량의 일별 값 월 합계
 *  5) 버너 LNG 사용량(㎥) — 원단위 일지 › LNG 연료 사용 비용의 버너 사용량 월 합계
 *  6) LNG 단가(원/㎥) — 원단위 일지 › 단가 입력의 LNG 단가
 */
(function (global) {
  "use strict";

  const LAND_LEASE_FIXED = 6.7;        // 토지 지상권 지료
  const COMPOSITE_INCOME_FIXED = 63.2; // 복합보일러 처분수익 연료비 차감분
  const COMPOSITE_INVEST_FIXED = 31.9; // 복합 투자비 감가상각 (월 고정)

  // ── SRF Boiler 인보이스 Summary(VK) ─────────────────────────────────────
  // 저장: steam_cell_value (table_name=srf_boiler_invoice_summary, month="YYYY-MM")
  //       row_key = "summary-vk-r{행번호}", col_index = 열번호(0-based) + 1
  // 계산식은 js/srf-boiler-invoice-pages.js 의 calculatedCellValue 와 같아야 한다.
  const SRF_TABLE = "srf_boiler_invoice_summary";
  // 규격 표(steam_srf_invoice_*)는 js/srf-store.js 가 옛 호출 모양으로 읽어 준다.
  function srfFetch(url) {
    return (window.SrfStore ? window.SrfStore.fetch : window.fetch)(url);
  }
  const VALUE_COLUMNS = [3, 5];        // 금액이 적히는 두 열 (D, F)

  function round(value, digits) {
    const factor = 10 ** digits;
    return Math.round((Number(value) + Number.EPSILON) * factor) / factor;
  }

  function roundup(value, digits) {
    const factor = 10 ** digits;
    const number = Number(value);
    if (!Number.isFinite(number)) return 0;
    return Math.ceil(number * factor) / factor;
  }

  function parseNumber(value) {
    const text = String(value ?? "").replace(/,/g, "").trim();
    if (!text || text === "-") return null;
    const parsed = Number(text);
    return Number.isFinite(parsed) ? parsed : null;
  }

  /**
   * 한 달치 인보이스 칸으로 TOTAL SERVICE CHARGES FOR THE MONTH(원)를 계산한다.
   * 인보이스 화면과 같은 순서로 — 저장값이 있으면 저장값, 없으면 계산값.
   *
   * @param {Map<string,string>} stored  "행|열" → 저장값
   * @param {boolean} newContract  2026-11 부터의 새 계약 양식(BSCⅠ · BSCⅡ · ASC)인가
   * @returns {number|null} 입력이 하나도 없으면 null
   */
  function srfTotalServiceCharges(stored, newContract) {
    const raw = (row, col) => {
      const key = `${row}|${col}`;
      if (stored.has(key)) return stored.get(key);
      const calc = calculated(row, col);
      return calc === null ? "" : calc;
    };
    const n = (row, col) => parseNumber(raw(row, col)) ?? 0;
    const hasAny = (rows) => rows.some((row) => VALUE_COLUMNS.some((col) => parseNumber(raw(row, col)) !== null));
    const blankable = (rows, calc) => {
      if (!hasAny(rows)) return "";
      const value = calc();
      return Number.isFinite(value) ? String(value) : "";
    };
    function calculated(row, col) {
      if (newContract) {
        if (row === 13 && col === 3) return blankable([15, 17, 19, 21], () => (round(n(15, 3) * n(17, 3), 0) + n(19, 3)) * n(21, 3));
        if (row === 24 && col === 3) return blankable([26, 28], () => round(n(26, 3) * n(28, 3), 0));
        if (row === 31 && col === 3) return blankable([33, 35, 37], () => round(n(33, 3) * n(35, 3), 0) * n(37, 3));
        if (row === 40 && col === 3) return blankable([42, 43, 44, 45], () => n(42, 3) + n(43, 3) + n(44, 3) + n(45, 3));
        if (row === 48 && col === 5) return blankable([13, 24, 31, 40], () => roundup(n(13, 3) + n(24, 3) + n(31, 3) + n(40, 3), 0));
        return null;
      }
      if (row === 13 && col === 3) return blankable([15, 17, 19, 21], () => (round(n(15, 3) * n(17, 3), 0) + n(19, 3)) * n(21, 3));
      if (row === 24 && col === 3) return blankable([26, 28, 30], () => round(n(26, 3) * n(28, 3), 0) * n(30, 3));
      if (row === 39 && col === 5) return blankable([13, 24, 33, 35], () => roundup(n(13, 3) + n(24, 3) + n(33, 3) + n(35, 3), 0));
      return null;
    }
    return parseNumber(raw(newContract ? 48 : 39, 5));   // TOTAL SERVICE CHARGES FOR THE MONTH
  }

  // ── SRF Boiler Client Invoice ───────────────────────────────────────────
  // 저장: steam_cell_value (table_name=srf_boiler_invoice_client, month="YYYY-MM")
  //       row_key = "{구역}|{순번}|{qty|price|…}", 청구금액 = 양 × 단가 (화면 srf-boiler-invoice-client.html 과 같다)
  // 복합 LNG 사용량, 처분부담금 등 = 1. Utilities(전력 제외) + 2. Other Charge(깨끗한 나라 → 베올리아) 청구금액 합.
  //   3. Other Charge(베올리아 → 깨끗한 나라)는 넣지 않는다.
  const CLIENT_TABLE = "srf_boiler_invoice_client";
  const CLIENT_SECTIONS = new Set(["utilities", "other-out"]);
  const CLIENT_EXCLUDED = new Set(["utilities|0"]);   // · Electricity (전력)

  function clientNonPowerCharges(stored) {
    const byItem = new Map();
    stored.forEach((value, key) => {
      const [section, idx, field] = key.split("|");
      if (!CLIENT_SECTIONS.has(section) || (field !== "qty" && field !== "price")) return;
      const itemKey = `${section}|${idx}`;
      if (CLIENT_EXCLUDED.has(itemKey)) return;
      if (!byItem.has(itemKey)) byItem.set(itemKey, {});
      byItem.get(itemKey)[field] = parseNumber(value);
    });
    let sum = 0;
    let any = false;
    byItem.forEach((item) => {
      if (item.qty == null || item.price == null) return;
      sum += item.qty * item.price;
      any = true;
    });
    return any ? sum : null;
  }

  const srfCache = { year: null, data: null };
  const clientCache = { year: null, data: null };

  /** 한 해의 Client Invoice 칸 — Map(월 → Map("구역|순번|항목" → 값)) */
  async function fetchClientCells(yearKey) {
    const byMonth = new Map();
    const params = new URLSearchParams({
      fromMonth: `${yearKey}-01`, toMonth: `${yearKey}-12`, tableNames: CLIENT_TABLE, limit: "10000",
    });
    const resp = await srfFetch(`/tables/steam_cell_value?${params.toString()}`);
    if (!resp.ok) return byMonth;
    ((await resp.json()).data || []).forEach((row) => {
      if (row.table_name !== CLIENT_TABLE) return;
      const monthNo = Number(String(row.month).split("-")[1]);
      if (!(monthNo >= 1 && monthNo <= 12)) return;
      if (!byMonth.has(monthNo)) byMonth.set(monthNo, new Map());
      byMonth.get(monthNo).set(String(row.row_key), String(row.cell_value ?? ""));
    });
    return byMonth;
  }

  /**
   * 한 해의 복합 LNG 사용량, 처분부담금 등(백만원)을 월별로 돌려준다 — { 1: 값, …, 12: 값 }.
   * Client Invoice 를 입력하지 않은 달은 빠진다.
   */
  async function fetchCompositeLngEtc(year) {
    const yearKey = String(year);
    if (clientCache.year === yearKey && clientCache.data) return clientCache.data;
    const out = {};
    try {
      const params = new URLSearchParams({
        fromMonth: `${yearKey}-01`, toMonth: `${yearKey}-12`, tableNames: CLIENT_TABLE, limit: "10000",
      });
      const resp = await srfFetch(`/tables/steam_cell_value?${params.toString()}`);
      if (resp.ok) {
        const payload = await resp.json();
        const byMonth = new Map();
        (payload.data || []).forEach((row) => {
          if (row.table_name !== CLIENT_TABLE) return;
          const monthNo = Number(String(row.month).split("-")[1]);
          if (!(monthNo >= 1 && monthNo <= 12)) return;
          if (!byMonth.has(monthNo)) byMonth.set(monthNo, new Map());
          byMonth.get(monthNo).set(String(row.row_key), String(row.cell_value ?? ""));
        });
        byMonth.forEach((stored, monthNo) => {
          const won = clientNonPowerCharges(stored);
          if (won !== null) out[monthNo] = won / 1000000;   // 원 → 백만원
        });
      }
    } catch (e) {
      console.error("[energy-linked-sources] Client Invoice 조회 실패", e);
    }
    clientCache.year = yearKey;
    clientCache.data = out;
    return out;
  }

  function compositeLngEtcSync(year) {
    return (clientCache.year === String(year) && clientCache.data) ? clientCache.data : {};
  }

  /**
   * 한 해의 복합보일러 스팀구매(백만원)를 월별로 돌려준다 — { 1: 값, …, 12: 값 }.
   * 인보이스를 입력하지 않은 달은 빠진다.
   */
  async function fetchCompositeSteamPurchase(year) {
    const yearKey = String(year);
    if (srfCache.year === yearKey && srfCache.data) return srfCache.data;
    const out = {};
    try {
      const params = new URLSearchParams({
        fromMonth: `${yearKey}-01`, toMonth: `${yearKey}-12`, tableNames: SRF_TABLE, limit: "10000",
      });
      const resp = await srfFetch(`/tables/steam_cell_value?${params.toString()}`);
      if (resp.ok) {
        const payload = await resp.json();
        const byMonth = new Map();
        (payload.data || []).forEach((row) => {
          if (row.table_name !== SRF_TABLE) return;
          const match = /^summary-vk-r(\d+)$/.exec(String(row.row_key));
          if (!match) return;
          const monthNo = Number(String(row.month).split("-")[1]);
          if (!(monthNo >= 1 && monthNo <= 12)) return;
          if (!byMonth.has(monthNo)) byMonth.set(monthNo, new Map());
          const rowIndex = Number(match[1]) - 1;
          const colIndex = Number(row.col_index) - 1;
          byMonth.get(monthNo).set(`${rowIndex}|${colIndex}`, String(row.cell_value ?? ""));
        });
        // 3. OTHERS 의 두 칸(33행·35행)은 비어 있으면 Client Invoice 의 깨끗한나라←베올리아 1·2번째 줄(수량×단가)을 따른다
        // — 인보이스 화면(clientLinkedValue)과 같은 규칙이라야 두 화면의 합계가 같다.
        const clientByMonth = await fetchClientCells(yearKey);
        const months = new Set([...byMonth.keys(), ...clientByMonth.keys()]);
        months.forEach((monthNo) => {
          const stored = byMonth.get(monthNo) || new Map();
          const client = clientByMonth.get(monthNo) || new Map();
          // 새 계약 양식은 4. OTHERS 1) 이 첫째 줄을 뺀다 (원본 D43 =-'Client Invoice'!F24)
          const newContract = window.SrfStore.isNewContract(year, monthNo);
          (newContract ? [[42, 0, -1]] : [[33, 0, 1], [35, 1, 1]]).forEach(([rowIndex, line, sign]) => {
            const key = `${rowIndex}|3`;
            if (parseNumber(stored.get(key)) !== null) return;
            const qty = parseNumber(client.get(`other-in|${line}|qty`));
            const price = parseNumber(client.get(`other-in|${line}|price`));
            if (qty !== null && price !== null) stored.set(key, String(sign * qty * price));
          });
          const won = srfTotalServiceCharges(stored, newContract);
          if (won !== null) out[monthNo] = won / 1000000;   // 원 → 백만원
        });
      }
    } catch (e) {
      console.error("[energy-linked-sources] SRF 인보이스 조회 실패", e);
    }
    srfCache.year = yearKey;
    srfCache.data = out;
    return out;
  }

  function hasValue(value) { return value !== null && value !== undefined && value !== ""; }

  /** out[월][항목] 에 더한다. 빈 값은 더하지 않아, 한 번도 적지 않은 달은 그 항목이 없다. */
  function addMonthly(out, usageDate, key, value) {
    if (!hasValue(value)) return;
    const month = Number(String(usageDate).slice(5, 7));
    if (!out[month]) out[month] = {};
    out[month][key] = round((out[month][key] || 0) + Number(value), 6);
  }

  /**
   * 한 해의 호기별 월 스팀사용량(톤) — { 월: { pm2, pm3, tm3, tm4, tm5 } }. 스팀 사용량 화면(steamMetric)과 같은 식이다.
   *   제지 2호기 = 본체 + 코터,  제지 3호기 = 본체 + 코터 + 디스퍼저 + 환기,  화장지 = 스팀
   */
  async function fetchSteamUsage(year) {
    const [units, commons] = await Promise.all([
      global.SteamEnergyApi.get(`/unit-daily-usages?year=${Number(year)}`),
      global.SteamEnergyApi.get(`/unit-daily-commons?year=${Number(year)}`),
    ]);
    const out = {};
    const TISSUE = { "TM-3": "tm3", "TM-4": "tm4", "TM-5": "tm5" };
    (units || []).forEach((row) => {
      if (row.machineCode === "PM-2") [row.mainSteam, row.coaterSteam].forEach((v) => addMonthly(out, row.usageDate, "pm2", v));
      if (row.machineCode === "PM-3") [row.mainSteam, row.coaterSteam, row.ventilationSteam].forEach((v) => addMonthly(out, row.usageDate, "pm3", v));
      if (TISSUE[row.machineCode]) addMonthly(out, row.usageDate, TISSUE[row.machineCode], row.steam);
    });
    // 디스퍼저는 공용 표에 따로 있다. 제지 3호기를 적지 않은 달에 0 만 들어 있을 수 있어, 3호기 값이 있는 달에만 더한다
    (commons || []).forEach((row) => {
      if (out[Number(String(row.usageDate).slice(5, 7))]?.pm3 !== undefined) addMonthly(out, row.usageDate, "pm3", row.disperserTotal);
    });
    return out;
  }

  /** 한 해의 호기별 월 버너 LNG 사용량(㎥) — { 월: { pm3, tm3, tm4, tm5 } } */
  async function fetchBurnerLng(year) {
    const rows = await global.SteamEnergyApi.get(`/lng-daily-usages?year=${Number(year)}`);
    const out = {};
    (rows || []).forEach((row) => {
      addMonthly(out, row.usageDate, "pm3", row.burnerPm3);
      addMonthly(out, row.usageDate, "tm3", row.burnerTm3);
      addMonthly(out, row.usageDate, "tm4", row.burnerTm4);
      addMonthly(out, row.usageDate, "tm5", row.burnerTm5);
    });
    return out;
  }

  // 단가 입력은 2026년부터 달마다 등록한다. 2025년 이전 단가는 원본 엑셀에서 옮긴 저장값을 그대로 쓴다
  const LNG_PRICE_FROM_YEAR = 2026;

  /** 전년 · 당년 LNG 단가(원/㎥) — { 월: { prev, curr } }. 단가 입력에 값이 없는 달은 그 항목이 없다. */
  async function fetchLngPrices(year) {
    const out = {};
    await Promise.all([["prev", Number(year) - 1], ["curr", Number(year)]].map(async ([key, priceYear]) => {
      if (priceYear < LNG_PRICE_FROM_YEAR) return;
      const rows = await global.SteamEnergyApi.get(`/prices/year/${priceYear}`);
      (rows || []).forEach((row) => {
        if (row.itemCode !== "lng_unit" || !hasValue(row.priceValue)) return;
        const month = Number(row.monthNo);
        if (!out[month]) out[month] = {};
        out[month][key] = Number(row.priceValue);
      });
    }));
    return out;
  }

  /** 캐시된 값을 바로 돌려준다 — 미리 fetchCompositeSteamPurchase 를 불러 둬야 한다. */
  function compositeSteamPurchaseSync(year) {
    return (srfCache.year === String(year) && srfCache.data) ? srfCache.data : {};
  }

  function resetCache() {
    srfCache.year = null;
    srfCache.data = null;
    clientCache.year = null;
    clientCache.data = null;
  }

  global.EnergyLinkedSources = {
    LAND_LEASE_FIXED,
    COMPOSITE_INCOME_FIXED,
    COMPOSITE_INVEST_FIXED,
    fetchCompositeSteamPurchase,
    compositeSteamPurchaseSync,
    fetchCompositeLngEtc,
    compositeLngEtcSync,
    fetchSteamUsage,
    fetchBurnerLng,
    fetchLngPrices,
    resetCache,
  };
})(window);
