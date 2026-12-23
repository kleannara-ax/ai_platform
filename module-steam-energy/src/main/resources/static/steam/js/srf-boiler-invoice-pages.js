document.addEventListener("DOMContentLoaded", () => {
  const page = window.location.pathname.split("/").pop();
  if (page !== "srf-boiler-invoice.html") return;

  const PERIOD_KEY = "steamlog:shared-period";
  const CELL_TABLE = "steam_cell_value";
  const SUMMARY_TABLE = "srf_boiler_invoice_summary";
  // Client Invoice 저장 표 — 원본 Summary(VK) 의 ='Client Invoice'!F20 같은 참조를 여기서 계산한다.
  const CLIENT_TABLE = "srf_boiler_invoice_client";
  const TABLES_BASE = "/tables";
  const yearSelect = document.getElementById("invoiceYear");
  const monthSelect = document.getElementById("invoiceMonth");
  const searchButton = document.getElementById("invoiceSearch");
  const printButton = document.getElementById("invoicePrint");
  const tableShell = document.getElementById("invoiceTableShell");
  const sheetLabel = document.getElementById("invoiceSheetLabel");
  if (!yearSelect || !monthSelect || !searchButton || !tableShell) return;

  // 인쇄: 입력 중인 셀의 미저장 값이 잘리지 않도록 blur 후 print.
  printButton?.addEventListener("click", () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setTimeout(() => window.print(), 50);
  });

  const now = new Date();
  const saved = readPeriod();
  const state = {
    year: Number(saved.year) || now.getFullYear(),
    month: String(saved.month || now.getMonth() + 1).padStart(2, "0"),
    cellRows: [],
    clientRows: [],
  };

  // 계약 양식별 자리표 — 줄·열은 0부터. 2026-10 까지는 옛 양식(BSC · ASC), 2026-11 부터는 새 계약 양식(BSCⅠ · BSCⅡ · ASC).
  const PRICE_HINT = (name) => `단가 입력 ▸ 복합보일러 ${name}에서 가져옵니다 (여기서 직접 고칠 수도 있습니다)`;
  const OLD_LAYOUT = {
    wide: [0, 2, 11],
    leftTotal: [45, 48, 59, 65],
    bodyTotal: [39, 41, 43, 61, 63],
    labelMerge: [4, 6, 8, 13, 15, 17, 19, 21, 24, 26, 28, 30, 33, 35, 36, 37, 39, 41, 43, 50, 52, 54, 56, 58, 61, 63],
    unitMerge: [15, 19, 21, 26, 30, 35, 36, 37, 50, 52, 54, 56, 58, 61, 63],
    // 다른 페이지에서 값이 오는 칸 — 출처를 툴팁으로 알려 준다.
    //   단가 입력 → BASE/ADDITIONAL SERVICE CHARGE,  Client Invoice → OTHERS / DEDUCTION (원본의 ='Client Invoice'!F.. 참조)
    hints: {
      "15:3": PRICE_HINT("BSC 단가"), "17:3": PRICE_HINT("BSC FACTOR "), "21:3": PRICE_HINT("BSC 보증량"),
      "26:3": PRICE_HINT("ASC 단가"), "28:3": PRICE_HINT("ASC FACTOR "),
      "33:3": "Client Invoice ▸ 3. Other Charge (깨끗한 나라 ← 베올리아) 첫째 줄 청구금액",
      "35:3": "Client Invoice ▸ 3. Other Charge (깨끗한 나라 ← 베올리아) 둘째 줄 청구금액",
      "54:3": "Client Invoice ▸ 1. Utilities Sub total",
      "56:3": "Client Invoice ▸ 2. Other Charge (깨끗한 나라 → 베올리아) 첫째 줄 청구금액",
      "58:3": "Client Invoice ▸ 2. Other Charge (깨끗한 나라 → 베올리아) 둘째 줄 청구금액",
    },
    // 52:3 ASC REFUND(Annual) — 원본은 다른 칸을 곱하는 수식인데 그 칸들이 비어 있어, 여기서는 직접 넣는다.
    // 연동 칸(33·35·54·56·58)은 연동값이 기본으로 채워지고 여기서 고치면 고친 값이 우선한다(비우면 다시 연동값).
    inputs: ["15:3", "17:3", "19:3", "21:3", "26:3", "28:3", "30:3", "33:3", "35:3", "36:3", "37:3", "43:5",
      "50:3", "52:3", "54:3", "56:3", "58:3"],
    // Excel 원본 (Summary(VK) 시트) 셀별 fill 색상
    fills: {
      "4:3":"#FFFF99","4:5":"#FFFF99","6:3":"#FFFF99","8:3":"#FFFF99",
      "13:3":"#CCFFFF","19:3":"#FFFF99","21:3":"#FFFF99","24:3":"#CCFFFF",
      "30:3":"#FFFF99","33:3":"#FFFF99","39:5":"#FFFF00","45:5":"#CCFFFF",
      "48:5":"#CCFFFF","50:3":"#FFFF99","52:3":"#FFFF99","54:3":"#FFFF99",
      "56:3":"#FFFF99","58:3":"#FFFF99","59:5":"#CCFFFF","65:5":"#CCFFFF",
    },
    thick: [39, 45, 48, 59, 65],
    // 원본의 참조: D34 =F24, D36 =F25, D55 =F20 (1. Utilities Sub total), D57 =F21, D59 =F22
    links: {
      33: () => clientAmount("other-in", 0),
      35: () => clientAmount("other-in", 1),
      54: () => clientSubtotal("utilities"),
      56: () => clientAmount("other-out", 0),
      58: () => clientAmount("other-out", 1),
    },
    // 화면에서 계산하는 칸: [값이 있어야 하는 줄들, 계산식]
    calc: {
      "13:3": [[15, 17, 19, 21], () => (round(n(15, 3) * n(17, 3), 0) + n(19, 3)) * n(21, 3)],
      "24:3": [[26, 28, 30], () => round(n(26, 3) * n(28, 3), 0) * n(30, 3)],
      "39:5": [[13, 24, 33, 35], () => roundup(n(13, 3) + n(24, 3) + n(33, 3) + n(35, 3), 0)],
      "41:5": [[39], () => round(n(39, 5) * 0.1, 0)],
      "45:5": [[39, 41, 43], () => n(39, 5) + n(41, 5) + n(43, 5)],
      "48:5": [[50, 52, 54], () => roundup(n(50, 3) + n(52, 3) + n(54, 3), 0)],
      "59:5": [[39, 48], () => n(39, 5) - n(48, 5)],
      "61:5": [[59], () => round(n(59, 5) * 0.1, 0)],
      "63:5": [[56], () => n(56, 3)],
      "65:5": [[59, 61, 63], () => n(59, 5) + n(61, 5) - n(63, 5)],
    },
  };
  const NEW_LAYOUT = {
    wide: [0, 2, 11],
    leftTotal: [54, 57, 69, 75],
    bodyTotal: [48, 50, 52, 71, 73],
    labelMerge: [4, 6, 8, 13, 15, 17, 19, 21, 24, 26, 28, 31, 33, 35, 37, 40, 42, 43, 44, 45, 48, 50, 52, 59, 61, 63, 65, 67, 71, 73],
    unitMerge: [15, 19, 21, 26, 28, 33, 37, 42, 43, 44, 45, 59, 61, 63, 65, 67, 71, 73],
    hints: {
      "15:3": PRICE_HINT("BSC 단가"), "17:3": PRICE_HINT("BSC FACTOR "),
      "21:3": PRICE_HINT("BSC 보증량에서 BSCⅡ 보증량을 뺀 값"),
      "26:3": PRICE_HINT("BSCⅡ 단가"), "28:3": PRICE_HINT("BSCⅡ 보증량"),
      "33:3": PRICE_HINT("ASC 단가"), "35:3": PRICE_HINT("ASC FACTOR "),
      "42:3": "Client Invoice ▸ 3. Other Charge (깨끗한 나라 ← 베올리아) 첫째 줄 청구금액을 뺍니다 (−)",
      "63:3": "Client Invoice ▸ 총 청구 금액 (1. Utilities + 2. Other Charge)",
      "65:3": "Client Invoice ▸ 2. Other Charge (깨끗한 나라 → 베올리아) 첫째 줄 청구금액",
      "67:3": "Client Invoice ▸ 2. Other Charge (깨끗한 나라 → 베올리아) 둘째 줄 청구금액",
    },
    inputs: ["15:3", "17:3", "19:3", "21:3", "26:3", "28:3", "33:3", "35:3", "37:3", "42:3", "43:3", "44:3", "45:3",
      "52:5", "59:3", "61:3", "63:3", "65:3", "67:3"],
    fills: {
      "4:3":"#FFFF99","4:5":"#FFFF99","6:3":"#FFFF99","8:3":"#FFFF99",
      "13:3":"#CCFFFF","19:3":"#FFFF99","21:3":"#FFFF99","24:3":"#CCFFFF","28:3":"#FFFF99","31:3":"#CCFFFF",
      "37:3":"#FFFF99","40:3":"#CCFFFF","48:5":"#FFFF00","54:5":"#CCFFFF",
      "57:5":"#CCFFFF","59:3":"#FFFF99","61:3":"#FFFF99","63:3":"#FFFF99",
      "65:3":"#FFFF99","67:3":"#FFFF99","69:5":"#CCFFFF","75:5":"#CCFFFF",
    },
    thick: [48, 54, 57, 69, 75],
    // 원본의 참조: D43 =-F24, D64 =F8 (총 청구 금액), D66 =F21, D68 =F22
    links: {
      42: () => { const amount = clientAmount("other-in", 0); return amount === "" ? "" : String(0 - Number(amount)); },
      63: () => sumTexts([clientSubtotal("utilities"), clientAmount("other-out", 0), clientAmount("other-out", 1)]),
      65: () => clientAmount("other-out", 0),
      67: () => clientAmount("other-out", 1),
    },
    calc: {
      "13:3": [[15, 17, 19, 21], () => (round(n(15, 3) * n(17, 3), 0) + n(19, 3)) * n(21, 3)],
      "24:3": [[26, 28], () => round(n(26, 3) * n(28, 3), 0)],
      "31:3": [[33, 35, 37], () => round(n(33, 3) * n(35, 3), 0) * n(37, 3)],
      "40:3": [[42, 43, 44, 45], () => n(42, 3) + n(43, 3) + n(44, 3) + n(45, 3)],
      "48:5": [[13, 24, 31, 40], () => roundup(n(13, 3) + n(24, 3) + n(31, 3) + n(40, 3), 0)],
      "50:5": [[48], () => round(n(48, 5) * 0.1, 0)],
      "54:5": [[48, 50, 52], () => n(48, 5) + n(50, 5) + n(52, 5)],
      "57:5": [[59, 61, 63], () => roundup(n(59, 3) + n(61, 3) + n(63, 3), 0)],
      "69:5": [[48, 57], () => n(48, 5) - n(57, 5)],
      "71:5": [[69], () => round(n(69, 5) * 0.1, 0)],
      "73:5": [[65], () => n(65, 3)],
      "75:5": [[69, 71, 73], () => n(69, 5) + n(71, 5) - n(73, 5)],
    },
  };
  /** 지금 보고 있는 달의 자리표 */
  function layout() {
    return window.SrfStore.isNewContract(state.year, Number(state.month)) ? NEW_LAYOUT : OLD_LAYOUT;
  }

  initPeriodControls();
  bindEvents();
  loadSummary();

  function monthKey() {
    return `${state.year}-${state.month}`;
  }

  function initPeriodControls() {
    const currentYear = now.getFullYear();
    yearSelect.innerHTML = "";
    for (let year = currentYear - 5; year <= currentYear + 2; year += 1) {
      const option = document.createElement("option");
      option.value = String(year);
      option.textContent = `${year}\uB144`;
      yearSelect.appendChild(option);
    }
    monthSelect.innerHTML = "";
    for (let month = 1; month <= 12; month += 1) {
      const option = document.createElement("option");
      option.value = String(month).padStart(2, "0");
      option.textContent = `${month}\uC6D4`;
      monthSelect.appendChild(option);
    }
    yearSelect.value = String(state.year);
    monthSelect.value = state.month;
  }

  function bindEvents() {
    searchButton.addEventListener("click", () => {
      state.year = Number(yearSelect.value);
      state.month = monthSelect.value;
      writePeriod();
      loadSummary();
    });
    yearSelect.addEventListener("change", writePeriodFromSelects);
    monthSelect.addEventListener("change", writePeriodFromSelects);
    tableShell.addEventListener("change", handleCellChange);
    tableShell.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && event.target instanceof HTMLInputElement) {
        event.target.blur();
      }
    });
    window.addEventListener("storage", (event) => {
      if (event.key !== PERIOD_KEY) return;
      const period = readPeriod();
      if (!period.year || !period.month) return;
      state.year = Number(period.year);
      state.month = String(period.month).padStart(2, "0");
      yearSelect.value = String(state.year);
      monthSelect.value = state.month;
      loadSummary();
    });
  }

  function writePeriodFromSelects() {
    state.year = Number(yearSelect.value);
    state.month = monthSelect.value;
    writePeriod();
  }

  function readPeriod() {
    try {
      return JSON.parse(localStorage.getItem(PERIOD_KEY) || "{}");
    } catch (error) {
      return {};
    }
  }

  function writePeriod() {
    localStorage.setItem(PERIOD_KEY, JSON.stringify({ year: state.year, month: state.month }));
  }

  async function loadSummary() {
    tableShell.innerHTML = `<div class="invoice-empty">\uB85C\uB529 \uC911</div>`;
    try {
      const [summaryResponse, cellsResponse] = await Promise.all([
        fetch(`/steam-energy-api/srf-invoice-view/summary?year=${encodeURIComponent(state.year)}&month=${encodeURIComponent(Number(state.month))}`),
        window.SrfStore.fetch(`${TABLES_BASE}/${CELL_TABLE}?page=1&limit=5000&tableNames=${SUMMARY_TABLE},${CLIENT_TABLE}&month=${encodeURIComponent(monthKey())}`),
      ]);
      const summaryBody = await summaryResponse.json();
      const payload = summaryBody && summaryBody.data ? summaryBody.data : summaryBody;
      if (!summaryResponse.ok) throw new Error(summaryBody.message || "\uB370\uC774\uD130\uB97C \uBD88\uB7EC\uC624\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4.");
      const cellsPayload = cellsResponse.ok ? await cellsResponse.json() : { data: [] };
      const cellRows = Array.isArray(cellsPayload?.data) ? cellsPayload.data : [];
      state.cellRows = cellRows.filter((row) => row.table_name === SUMMARY_TABLE);
      state.clientRows = cellRows.filter((row) => row.table_name === CLIENT_TABLE);
      renderTable(payload);
      if (sheetLabel) sheetLabel.textContent = payload.sheet || "Summary(VK)";
    } catch (error) {
      tableShell.innerHTML = `<div class="invoice-empty">${escapeHtml(error.message || "\uB370\uC774\uD130\uB97C \uBD88\uB7EC\uC624\uC9C0 \uBABB\uD588\uC2B5\uB2C8\uB2E4.")}</div>`;
    }
  }

  function renderTable(payload) {
    const columns = Array.isArray(payload.columns) ? payload.columns : [];
    const rows = Array.isArray(payload.rows) ? payload.rows : [];
    if (!rows.length) {
      tableShell.innerHTML = `<div class="invoice-empty">\uD45C\uC2DC\uD560 \uB370\uC774\uD130\uAC00 \uC5C6\uC2B5\uB2C8\uB2E4.</div>`;
      return;
    }
    const colgroup = columns.map((column) => `<col style="width:${Number(column.width) || 48}px">`).join("");
    const body = rows.map((row) => {
      const cells = Array.isArray(row.cells) ? row.cells : [];
      const height = Number(row.height) || 20;
      const printH = Math.max(8, Math.round(height * 0.7));
      const trStyle = `height:${height}px;--print-row-h:${printH}px`;
      if (isWideTitleRow(Number(row.index))) {
        const titleCell = cells.find((cell) => String(cell?.value ?? "").trim()) || cells[0] || {};
        return `<tr style="${trStyle}">${wideTitleCellHtml(titleCell)}</tr>`;
      }
      if (isLeftTotalMergeRow(Number(row.index))) {
        return `<tr style="${trStyle}">${leftTotalMergeRowHtml(cells)}</tr>`;
      }
      if (isBodyTotalMergeRow(Number(row.index))) {
        return `<tr style="${trStyle}">${bodyTotalMergeRowHtml(cells)}</tr>`;
      }
      if (isLabelMergeRow(Number(row.index))) {
        return `<tr style="${trStyle}">${labelMergeRowHtml(cells)}</tr>`;
      }
      return `<tr style="${trStyle}">${cells.map(cellHtml).join("")}</tr>`;
    }).join("");
    tableShell.innerHTML = `<table class="invoice-table" data-no-resize><colgroup>${colgroup}</colgroup><tbody>${body}</tbody></table>`;
  }

  function wideTitleCellHtml(cell) {
    const value = cell?.value ?? "";
    const style = cell?.style || "";
    return `<td class="invoice-wide-title" colspan="7" style="${escapeAttribute(style)}">${escapeHtml(value)}</td>`;
  }

  function labelMergeRowHtml(cells) {
    const rowIndex = Number(cells[0]?.row ?? cells[1]?.row ?? 0);
    if (isUnitMergeRow(rowIndex)) {
      return [
        cellHtml(cells[0] || {}),
        mergedCellHtml(cells[1] || {}, 2),
        cellHtml(cells[3] || {}),
        mergedCellHtml(cells[4] || {}, 3),
      ].join("");
    }
    return [
      cellHtml(cells[0] || {}),
      mergedCellHtml(cells[1] || {}, 2),
      cellHtml(cells[3] || {}),
      cellHtml(cells[4] || {}),
      cellHtml(cells[5] || {}),
      cellHtml(cells[6] || {}),
    ].join("");
  }

  function leftTotalMergeRowHtml(cells) {
    return [
      mergedCellHtml(cells[0] || {}, 5),
      cellHtml(cells[5] || {}),
      cellHtml(cells[6] || {}),
    ].join("");
  }

  function bodyTotalMergeRowHtml(cells) {
    return [
      cellHtml(cells[0] || {}),
      mergedCellHtml(cells[1] || {}, 4),
      cellHtml(cells[5] || {}),
      cellHtml(cells[6] || {}),
    ].join("");
  }

  function mergedCellHtml(cell, colspan) {
    const rowIndex = Number(cell?.row ?? 0);
    const columnIndex = Number(cell?.col ?? 0);
    const value = formatCellValue(valueForCell(rowIndex, columnIndex, cell?.value ?? ""), cell?.format || "", false);
    const style = normalizedCellStyle(cell, rowIndex, columnIndex);
    const editable = isEditableCell(cell, rowIndex, columnIndex);
    const autoDate = autoDateCellValue(rowIndex, columnIndex) !== null;
    const calcAttrs = cell?.formula ? ` data-calc-row="${rowIndex}" data-calc-col="${columnIndex}" data-format="${escapeAttribute(cell?.format || "")}"` : "";
    const classes = [
      cell?.formula ? "formula-cell" : "",
      editable ? "editable-cell" : "",
      autoDate ? "auto-date-cell" : "",
    ].filter(Boolean).join(" ");
    if (editable) {
      return `
        <td class="${classes}" colspan="${colspan}" style="${escapeAttribute(style)}">
          <input class="invoice-cell-input" type="text" value="${escapeHtml(value)}" data-row="${rowIndex}" data-col="${columnIndex}" />
        </td>
      `;
    }
    return `<td class="${classes}" colspan="${colspan}" style="${escapeAttribute(style)}"${calcAttrs}>${escapeHtml(value)}</td>`;
  }

  function isWideTitleRow(rowIndex) {
    return layout().wide.includes(rowIndex);
  }

  function isLeftTotalMergeRow(rowIndex) {
    return layout().leftTotal.includes(rowIndex);
  }

  function isBodyTotalMergeRow(rowIndex) {
    return layout().bodyTotal.includes(rowIndex);
  }

  function isLabelMergeRow(rowIndex) {
    return layout().labelMerge.includes(rowIndex);
  }

  function isUnitMergeRow(rowIndex) {
    return layout().unitMerge.includes(rowIndex);
  }

  function linkHint(rowIndex, columnIndex) {
    return layout().hints[`${rowIndex}:${columnIndex}`] || "";
  }

  // 화면에서 계산하는 칸 — 서버는 formula 표시를 주지 않으므로(늘 false) 여기서 정한다.
  // 이 표시가 있어야 입력칸을 고쳤을 때 renderCalculatedCells 가 다시 계산해 넣는다.
  // (전에는 표시가 없어 1. BSC·TOTAL 같은 계산값이 새로고침 전까지 옛 값으로 남았다)
  function isCalcCell(rowIndex, columnIndex) {
    return Boolean(layout().calc[`${rowIndex}:${columnIndex}`]) || clientLinkedValue(rowIndex, columnIndex) !== null;
  }

  function cellHtml(cell) {
    const rowIndex = Number(cell?.row ?? 0);
    const columnIndex = Number(cell?.col ?? 0);
    const value = formatCellValue(valueForCell(rowIndex, columnIndex, cell?.value ?? ""), cell?.format || "", false);
    const style = normalizedCellStyle(cell, rowIndex, columnIndex);
    const editable = isEditableCell(cell, rowIndex, columnIndex);
    const autoDate = autoDateCellValue(rowIndex, columnIndex) !== null;
    const hint = linkHint(rowIndex, columnIndex);
    const titleAttr = hint ? ` title="${escapeAttribute(hint)}"` : "";
    const calc = isCalcCell(rowIndex, columnIndex);
    const calcAttrs = calc ? ` data-calc-row="${rowIndex}" data-calc-col="${columnIndex}" data-format="${escapeAttribute(cell?.format || "")}"` : "";
    const classes = [
      calc ? "formula-cell" : "",
      editable ? "editable-cell" : "",
      autoDate ? "auto-date-cell" : "",
      hint && !editable ? "linked-cell" : "",
    ].filter(Boolean).join(" ");
    if (editable) {
      return `
        <td class="${classes}" style="${escapeAttribute(style)}"${titleAttr}>
          <input class="invoice-cell-input" type="text" value="${escapeHtml(value)}" data-row="${rowIndex}" data-col="${columnIndex}" />
        </td>
      `;
    }
    return `<td class="${classes}" style="${escapeAttribute(style)}"${calcAttrs}${titleAttr}>${escapeHtml(value)}</td>`;
  }

  function rowKey(rowIndex) {
    return `summary-vk-r${rowIndex + 1}`;
  }

  function isForcedReadonlyCell(rowIndex, columnIndex) {
    return false;
  }

  function isEditableCell(cell, rowIndex, columnIndex) {
    return Boolean(cell?.editable) && isMarkedInputCell(rowIndex, columnIndex);
  }

  function isMarkedInputCell(rowIndex, columnIndex) {
    return layout().inputs.includes(`${rowIndex}:${columnIndex}`);
  }

  function excelFillFor(rowIndex, columnIndex) {
    return layout().fills[`${rowIndex}:${columnIndex}`] || "#ffffff";
  }

  function normalizedCellStyle(cell, rowIndex, columnIndex) {
    let style = cell?.style || "";
    // 서버가 emit 한 background 제거 → JS 매핑으로 덮어쓰기
    style = String(style).replace(/background(-color)?\s*:[^;]*;/gi, "");
    const fill = excelFillFor(rowIndex, columnIndex);
    style += `background:${fill};`;
    const autoDate = autoDateCellValue(rowIndex, columnIndex) !== null;
    if (isEditableCell(cell, rowIndex, columnIndex) || isCalcCell(rowIndex, columnIndex) || autoDate) {
      style = removeBorderStyles(style);
      const width = isThickBorderCell(rowIndex, columnIndex) ? 1.4 : 0.7;
      style += `border:${width}px solid #000;`;
    }
    return style;
  }

  function removeBorderStyles(style) {
    return String(style || "")
      .replace(/border-(top|right|bottom|left):[^;]*;/g, "")
      .replace(/border:[^;]*;/g, "");
  }

  function isThickBorderCell(rowIndex, columnIndex) {
    return columnIndex === 5 && layout().thick.includes(rowIndex);
  }

  function storedCell(rowIndex, columnIndex) {
    return state.cellRows.find((row) => row.row_key === rowKey(rowIndex) && Number(row.col_index || 0) === columnIndex + 1) || null;
  }

  /**
   * Client Invoice 에서 오는 칸의 값. 원본 Summary(VK) 의 참조를 그대로 옮겼다 (자리표의 links).
   * 청구금액 = 양 × 단가 — Client Invoice 화면과 같은 계산이다. 연동 칸이 아니면 null.
   */
  function clientLinkedValue(rowIndex, columnIndex) {
    if (columnIndex !== 3) return null;
    const link = layout().links[rowIndex];
    return link ? link() : null;
  }

  function clientField(sectionId, index, field) {
    const row = state.clientRows.find((item) => item.row_key === `${sectionId}|${index}|${field}`);
    return parseNumber(row ? row.cell_value : "");
  }

  function clientAmount(sectionId, index) {
    const qty = clientField(sectionId, index, "qty");
    const price = clientField(sectionId, index, "price");
    return qty === null || price === null ? "" : String(qty * price);
  }

  function clientSubtotal(sectionId) {
    return sumTexts(Array.from({ length: 10 }, (_, index) => clientAmount(sectionId, index)));
  }

  /** 빈 글자를 뺀 합 — 모두 비어 있으면 빈 글자 */
  function sumTexts(texts) {
    const filled = texts.filter((text) => text !== "");
    return filled.length ? String(filled.reduce((sum, text) => sum + Number(text), 0)) : "";
  }

  /** 저장값 — 비어 있으면 null (빈 칸으로 저장된 것은 "없음"으로 본다 → 연동값으로 돌아간다). */
  function storedValue(rowIndex, columnIndex) {
    const stored = storedCell(rowIndex, columnIndex);
    if (!stored) return null;
    const text = String(stored.cell_value ?? "").trim();
    return text === "" ? null : text;
  }

  // 우선순위: 날짜 자동칸 → 손으로 넣은 저장값 → 다른 페이지 연동값 → 화면 계산값
  function valueForCell(rowIndex, columnIndex, fallback) {
    const autoDateValue = autoDateCellValue(rowIndex, columnIndex);
    if (autoDateValue !== null) return autoDateValue;
    const storedText = storedValue(rowIndex, columnIndex);
    if (storedText !== null) return storedText;
    const linkedValue = clientLinkedValue(rowIndex, columnIndex);
    if (linkedValue !== null) return linkedValue;
    const calculatedValue = calculatedCellValue(rowIndex, columnIndex);
    if (calculatedValue !== null) return calculatedValue;
    const stored = storedCell(rowIndex, columnIndex);
    if (stored) return String(stored.cell_value ?? "");
    if (isValueColumn(columnIndex)) return "";
    return String(fallback ?? "");
  }

  function isValueColumn(columnIndex) {
    return columnIndex === 3 || columnIndex === 5;
  }

  function autoDateCellValue(rowIndex, columnIndex) {
    const firstDay = new Date(state.year, Number(state.month) - 1, 1);
    const lastDay = new Date(state.year, Number(state.month), 0);
    const invoiceDate = new Date(lastDay);
    invoiceDate.setDate(invoiceDate.getDate() + 10);
    if (rowIndex === 4 && columnIndex === 3) return formatDate(firstDay);
    if (rowIndex === 4 && columnIndex === 5) return formatDate(lastDay);
    if (rowIndex === 6 && columnIndex === 3) return formatDate(invoiceDate);
    if (rowIndex === 8 && columnIndex === 3) return String(lastDay.getDate());
    return null;
  }

  function formatDate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function calculatedCellValue(rowIndex, columnIndex) {
    const calc = layout().calc[`${rowIndex}:${columnIndex}`];
    return calc ? blankableCalc(calc[0], calc[1]) : null;
  }

  function blankableCalc(dependencyRows, calculator) {
    const hasAnyValue = dependencyRows.some((rowIndex) => hasNumberValue(rowIndex, 3) || hasNumberValue(rowIndex, 5));
    if (!hasAnyValue) return "";
    const value = calculator();
    return Number.isFinite(value) ? String(value) : "";
  }

  function hasNumberValue(rowIndex, columnIndex) {
    return parseNumber(rawCellValue(rowIndex, columnIndex)) !== null;
  }

  function n(rowIndex, columnIndex) {
    return parseNumber(rawCellValue(rowIndex, columnIndex)) ?? 0;
  }

  function rawCellValue(rowIndex, columnIndex) {
    const autoDateValue = autoDateCellValue(rowIndex, columnIndex);
    if (autoDateValue !== null) return autoDateValue;
    const storedText = storedValue(rowIndex, columnIndex);
    if (storedText !== null) return storedText;
    const linkedValue = clientLinkedValue(rowIndex, columnIndex);
    if (linkedValue !== null) return linkedValue;
    const stored = storedCell(rowIndex, columnIndex);
    if (stored) return String(stored.cell_value ?? "");
    const calculatedValue = calculatedCellValue(rowIndex, columnIndex);
    if (calculatedValue !== null) return calculatedValue;
    return "";
  }

  function parseNumber(value) {
    const text = String(value ?? "").replace(/,/g, "").trim();
    if (!text || text === "-") return null;
    const parsed = Number(text);
    return Number.isFinite(parsed) ? parsed : null;
  }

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

  function formatCellValue(value, format, editing) {
    const text = String(value ?? "").trim();
    if (!text || editing) return text;
    const normalizedFormat = String(format || "").toLowerCase();
    if (normalizedFormat.includes("m/") || normalizedFormat.includes("d/") || normalizedFormat.includes("yy")) return text;
    const numericText = text.replace(/,/g, "");
    if (!/^-?\d+(\.\d+)?$/.test(numericText)) return text;
    const number = Number(numericText);
    if (!Number.isFinite(number)) return text;
    const decimalMatch = normalizedFormat.match(/0\.([0#]+)/);
    const digits = decimalMatch ? decimalMatch[1].length : 0;
    return new Intl.NumberFormat("en-US", {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(number);
  }

  async function handleCellChange(event) {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || !input.classList.contains("invoice-cell-input")) return;
    const rowIndex = Number(input.dataset.row);
    const columnIndex = Number(input.dataset.col);
    if (!Number.isFinite(rowIndex) || !Number.isFinite(columnIndex)) return;
    const existing = storedCell(rowIndex, columnIndex);
    const payload = {
      month: monthKey(),
      year_no: state.year,
      month_no: Number(state.month),
      table_name: SUMMARY_TABLE,
      row_key: rowKey(rowIndex),
      col_index: columnIndex + 1,
      cell_value: input.value,
    };
    const response = await window.SrfStore.fetch(existing ? `${TABLES_BASE}/${CELL_TABLE}/${existing.id}` : `${TABLES_BASE}/${CELL_TABLE}`, {
      method: existing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) return;
    const saved = await response.json();
    const index = state.cellRows.findIndex((row) => row.id === saved.id);
    if (index >= 0) state.cellRows[index] = saved;
    else state.cellRows.push(saved);
    // 연동 칸을 비우면 다시 연동값으로 돌아간다 — 칸에도 그 값을 보여 준다.
    if (input.value.trim() === "") {
      const linked = clientLinkedValue(rowIndex, columnIndex);
      if (linked !== null && linked !== "") input.value = formatCellValue(linked, "", false);
    }
    renderCalculatedCells();
  }

  function renderCalculatedCells() {
    tableShell.querySelectorAll("[data-calc-row][data-calc-col]").forEach((cell) => {
      const rowIndex = Number(cell.dataset.calcRow);
      const columnIndex = Number(cell.dataset.calcCol);
      const format = cell.dataset.format || "";
      cell.textContent = formatCellValue(valueForCell(rowIndex, columnIndex, ""), format, false);
    });
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeAttribute(value) {
    return String(value ?? "").replace(/"/g, "&quot;");
  }
});
