/*
 * flowsheet.js — 통합공정도 엑셀 시트 해석기 (읽기 전용)
 *
 * 환경부 인허가 고정 양식의 시트에서 "설비 블록"과 "유량 문구"를 찾아 구조화한다.
 * 양식(열 배치, 색, 테두리)은 건드리지 않으며, 여기서는 읽기만 한다.
 *
 * 표준 양식 (2행 제목: 공정 | 배출시설 | 발생물질 | 방지시설 및 저감대책 | 발생물질 | 최종처리)
 *
 *   [왼쪽: 유입]                 [배출시설 열]        [방지시설 열]          [최종처리 열: 유출처]
 *   I-PU12009 | UW-DA-009        I-PU21001            C-PU21001              I-PU21003 | WWTK-201
 *   PU-01-02  | 정수시설(탈기기)  보일러               저녹스버너             PU-02-01  | 중간집수조
 *   UW 495.0톤/일  ───────────▶  NO.2 20T/h BOILER    ...        블로우다운수 15.0톤/일 ──▶
 *
 *   - 설비 블록 : 인허가 관리번호가 단독으로 적힌 셀 + 아래 줄들(인허가 명칭, 시설명, ItemNo, 용량, 수량)
 *   - 참조 블록 : 관리번호 | ItemNo  /  (~끝 번호)  /  공정번호(예: PU-01-02) | 명칭  — 유입원·유출처
 *   - 유량 문구 : "물질명 숫자 단위" (예: "UW 495.0톤/일")
 *
 * 유량 문구의 분류 (flow.dir)
 *   in       왼쪽 구역의 문구 → 그 행의 설비로 들어오는 유입. 바로 위 참조 블록이 유입원
 *   out      최종처리 열 바로 왼쪽의 문구 → 설비에서 나가는 유출. 같은 행의 참조 블록이 유출처
 *   treat    방지시설 블록 바로 왼쪽의 문구 → 배출시설에서 방지시설로 가는 흐름
 *   internal 설비 블록 바로 위의 문구 → 같은 시트의 위쪽 설비에서 그 설비로 들어가는 흐름
 *   note     설비 블록 안에 적힌 문구
 *   unknown  위 규칙으로 판별하지 못한 문구 (버리지 않고 그대로 보여 준다)
 *
 * [확정 2026-11-23, 담당자 확인] 취소선 글자는 삭제 표시다. 합계와 시트 간 대조에서 뺀다.
 * [검증 필요] 위 분류 규칙은 15개 파일을 관찰해 만든 것으로, 담당자 확인 전까지는 참고용이다.
 */
(function (KIP) {
  'use strict';

  var ID_RE = /^[A-Z]-[A-Z]{2}\d{5}[A-Za-z0-9\-]*$/;
  var RANGE_END_RE = /^~\s*([A-Z]-[A-Z]{2}\d{5}[A-Za-z0-9\-]*)$/;
  var CODE_RE = /^P[UWP]?-\d{2}-\d{2}/;
  // 물질명 + 숫자 + 단위(…/일·시·분·년·min·hr) + (덧붙인 말)
  var FLOW_RE = /^(.*?)\s*(\d[\d,]*(?:\.\d*)?)\s*([A-Za-z㎥ℓ³톤]*\s?\/\s?(?:일|시|분|년|min|hr|day|h))\s*(.*)$/i;

  function norm(v) { return String(v).replace(/\s+/g, ' ').trim(); }
  function cellRef(col, row) { return KIP.xlsx.columnName(col) + row; }

  function parseFlowText(text) {
    var m = FLOW_RE.exec(text);
    if (!m) return null;
    var name = m[1].trim();
    if (/^[※*]/.test(name)) return null;                // "※ 하루 최대량 30.0톤/일 입고" 같은 주석은 유량 문구가 아니다
    if (!/[A-Za-z가-힣]/.test(name)) return null;       // 물질명이 없으면 용량 표기(예: "20톤/시")로 본다
    var amount = Number(m[2].replace(/,/g, ''));
    if (!isFinite(amount)) return null;
    return { material: name, amount: amount, unit: m[3].replace(/\s+/g, ''), remark: m[4].trim() };
  }

  // 수치 없이 "(필요시)"라고만 적은 배관: "(필요시)", "(필요시) 세척수", "세척수 (필요시)"
  // 양이 정해지지 않은 흐름으로 읽는다(amount = null). 합계와 시트 간 대조에는 넣지 않는다.
  function parseStandby(text) {
    var m = /^\(\s*필요\s?시\s*\)\s*(.*)$/.exec(text) || /^(.*?)\s*\(\s*필요\s?시\s*\)$/.exec(text);
    if (!m) return null;
    return { material: m[1].trim(), amount: null, unit: '', remark: '', standby: true };
  }

  // "I-PP31031" ~ "I-PP31033" → 사이 번호를 모두 펼친다 (같은 머리글자, 50개 이하일 때만)
  function expandRange(a, b) {
    var ma = /^(.*?)(\d+)$/.exec(a), mb = /^(.*?)(\d+)$/.exec(b);
    if (!ma || !mb || ma[1] !== mb[1] || ma[2].length !== mb[2].length) return [a, b];
    var from = parseInt(ma[2], 10), to = parseInt(mb[2], 10);
    if (to < from || to - from > 50) return [a, b];
    var list = [];
    for (var n = from; n <= to; n++) {
      var s = String(n);
      while (s.length < ma[2].length) s = '0' + s;
      list.push(ma[1] + s);
    }
    return list;
  }

  // 셀 글자에서 관리번호 읽기. 표기 세 가지를 받아들인다.
  //   I-PU21001            (표준 양식)
  //   [I-PW25014] 기존시설   (대괄호 표기, 뒤에 덧붙인 말 가능)
  //   [I-PW25049~52], I-PW25030~31   (끝자리만 적은 범위)
  var ID_ANY_RE = /^\[?\s*([A-Z]-[A-Z]{2}\d{5}[A-Za-z0-9\-]*?)(?:\s*~\s*(\d{1,5}))?\s*\]?\s*(?:[,\s(].*)?$/;
  function idsOf(text) {
    if (ID_RE.test(text)) return { ids: [text], note: '' };
    // 대괄호 표기, 범위 표기, 번호 뒤에 덧붙인 말이 있는 표기(예: "I-PU13001 (신설)")만 받는다
    if (text.charAt(0) !== '[' && !/^[A-Z]-[A-Z]{2}\d{5}(~\d{1,5})?(\s.*)?$/.test(text)) return null;
    var m = ID_ANY_RE.exec(text);
    if (!m) return null;
    var ids = [m[1]];
    if (m[2]) {
      var end = m[1].slice(0, m[1].length - m[2].length) + m[2];
      ids = expandRange(m[1], end);
    }
    var close = text.indexOf(']');
    var rest = close >= 0 ? text.slice(close + 1) : text.replace(/^[A-Z]-[A-Z]{2}\d{5}(~\d{1,5})?/, '');
    return { ids: ids, note: rest.replace(/^[\s,]+/, '') };
  }

  function parseSheet(sheet) {
    var out = {
      name: sheet.name, hidden: !!sheet.hidden, format: 'other',
      blocks: [], flows: [], arrows: sheet.connectors.length, cellCount: sheet.cells.length
    };

    var at = {};
    sheet.cells.forEach(function (c) {
      c.text = typeof c.value === 'string' ? norm(c.value) : String(c.value);
      at[c.row + ':' + c.col] = c;
    });
    function get(row, col) { return at[row + ':' + col] || null; }
    function rightOf(row, col) {
      for (var k = 1; k <= 6; k++) { var x = get(row, col + k); if (x) return x; }
      return null;
    }

    /* 1. 제목 행에서 열 구역 찾기 */
    var header = null, headerRow = 0;
    for (var r = 1; r <= 6 && !header; r++) {
      var found = {};
      sheet.cells.forEach(function (c) {
        if (c.row !== r) return;
        if (c.text === '배출시설') found.emit = c.col;
        else if (c.text.indexOf('방지시설') === 0) found.prevent = c.col;
        else if (c.text === '최종처리') found.final = c.col;
      });
      if (found.emit !== undefined && found.final !== undefined) { header = found; headerRow = r; }
    }
    if (!header) return out;
    if (header.prevent === undefined) header.prevent = header.final;
    out.format = 'standard';
    out.header = { row: headerRow, emit: header.emit, prevent: header.prevent, final: header.final };
    function zoneOf(col) {
      return col < header.emit ? 'left' : col < header.prevent ? 'emit' : col < header.final ? 'prevent' : 'final';
    }

    /* 2. 관리번호 셀을 "참조"와 "설비 블록"으로 나누기 */
    var idCells = sheet.cells.filter(function (c) { c.idInfo = idsOf(c.text); return !!c.idInfo; });
    idCells.sort(function (a, b) { return a.col - b.col || a.row - b.row; });
    var used = {}, refs = [];
    // 한 상자에 번호 범위를 가로로 적은 경우: [C-PW13013] [~] [C-PW13014] → 하나의 설비(범위)로 묶는다
    idCells.forEach(function (c) {
      if (used[c.row + ':' + c.col]) return;
      for (var k = 1; k <= 8; k++) {
        var t = get(c.row, c.col + k);
        if (!t) continue;
        if (t.text !== '~') break;
        var right = null;
        for (var k2 = k + 1; k2 <= k + 4 && !right; k2++) right = get(c.row, c.col + k2);
        if (right && right.idInfo && right.idInfo.ids.length === 1 && c.idInfo.ids.length === 1) {
          c.idInfo = { ids: expandRange(c.idInfo.ids[0], right.idInfo.ids[0]), note: c.idInfo.note };
          used[right.row + ':' + right.col] = true;
        }
        break;
      }
    });
    idCells.forEach(function (c) {
      if (used[c.row + ':' + c.col]) return;
      // 같은 열에 관리번호(또는 "~끝 번호")가 연달아 있고 그 바로 아래가 공정번호이면 참조 블록
      var rows = [c], ids = c.idInfo.ids.map(function (id) { return { id: id, cell: c }; }), next = get(c.row + 1, c.col);
      while (next) {
        var range = RANGE_END_RE.exec(next.text);
        if (range) {
          var last = ids.pop();
          expandRange(last.id, range[1]).forEach(function (id) { ids.push({ id: id, cell: last.cell }); });
        } else if (next.idInfo) next.idInfo.ids.forEach(function (id) { ids.push({ id: id, cell: next }); });
        else break;
        rows.push(next);
        next = get(next.row + 1, c.col);
      }
      if (!next || !CODE_RE.test(next.text)) {
        // 공정번호 줄이 없는 참조(대괄호 표기 양식): 왼쪽·최종처리 구역의 관리번호는 유입원·유출처를 가리킨다
        var z = zoneOf(c.col);
        if (z !== 'left' && z !== 'final') return;
        var plain = next && typeof next.value === 'string' && !parseFlowText(next.text) && !parseStandby(next.text) ? next : null;
        refs.push({
          zone: z, col: c.col, rowStart: c.row, rowEnd: plain ? plain.row : rows[rows.length - 1].row,
          ids: ids.map(function (x) { return { id: x.id, item: '' }; }),
          code: '', name: plain ? plain.text : c.idInfo.note,
          strike: rows.every(function (x) { return x.strike; })
        });
        rows.forEach(function (x) { used[x.row + ':' + x.col] = true; });
        return;
      }
      var nameCell = rightOf(next.row, c.col);
      refs.push({
        zone: zoneOf(c.col), col: c.col, rowStart: c.row, rowEnd: next.row,
        ids: ids.map(function (x) { var item = rightOf(x.cell.row, x.cell.col); return { id: x.id, item: item ? item.text : '' }; }),
        code: next.text, name: nameCell ? nameCell.text : '',
        strike: rows.every(function (x) { return x.strike; })
      });
      rows.forEach(function (x) { used[x.row + ':' + x.col] = true; });
    });

    var blocks = [], blockLine = {};
    idCells.forEach(function (c) {
      if (used[c.row + ':' + c.col]) return;
      var lines = [], gap = 0;
      for (var rr = c.row + 1; rr <= c.row + 9 && gap < 2; rr++) {
        var x = get(rr, c.col);
        if (!x) { if (lines.length) gap++; continue; }
        // 대괄호 표기 양식은 번호 바로 아래 한 줄이 설비 설명이다(용량 숫자가 들어 있어도 유량 문구로 보지 않는다)
        var isDesc = c.text.charAt(0) === '[' && rr === c.row + 1;
        if (x.idInfo || (!isDesc && parseFlowText(x.text))) break;
        gap = 0;
        lines.push(x.text);
        blockLine[rr + ':' + c.col] = true;
      }
      blocks.push({ id: c.idInfo.ids[0], ids: c.idInfo.ids, note: c.idInfo.note, zone: zoneOf(c.col), col: c.col, row: c.row, cell: cellRef(c.col, c.row), lines: lines, strike: c.strike, fill: c.fill });
    });
    blocks.sort(function (a, b) { return a.row - b.row || a.col - b.col; });
    var boxBlocks = blocks.filter(function (b) { return b.zone === 'emit' || b.zone === 'prevent'; });

    // 그 행 이전에 시작한 블록 중 가장 가까운 것 (구역 지정 가능, 열이 가까운 쪽 우선)
    function blockAbove(row, zones, nearCol, exclude) {
      var best = null;
      boxBlocks.forEach(function (b) {
        if (b === exclude || b.row > row || (zones && zones.indexOf(b.zone) === -1)) return;
        if (!best || b.row > best.row ||
          (b.row === best.row && nearCol !== undefined && Math.abs(b.col - nearCol) < Math.abs(best.col - nearCol))) best = b;
      });
      return best;
    }

    /* 3. 화살표(연결선) */
    var lines = sheet.connectors.map(function (c) {
      var rowA = c.from.row + (c.from.rowOff > 95000 ? 1 : 0), rowB = c.to.row + (c.to.rowOff > 95000 ? 1 : 0);
      return {
        minCol: Math.min(c.from.col, c.to.col), maxCol: Math.max(c.from.col, c.to.col),
        top: Math.min(rowA, rowB), bottom: Math.max(rowA, rowB), dashed: c.dashed,
        // 세로선의 화살머리 위치: 선은 위에서 아래로 그린 것이 기본이고 flipV 면 아래에서 위로 그린 것
        headRight: !!((c.arrowAtEnd && !c.flipH) || (c.arrowAtStart && c.flipH)),
        headTop: !!((c.arrowAtEnd && c.flipV) || (c.arrowAtStart && !c.flipV)),
        headBottom: !!((c.arrowAtEnd && !c.flipV) || (c.arrowAtStart && c.flipV))
      };
    });
    var hLines = lines.filter(function (l) { return l.top === l.bottom && l.maxCol > l.minCol; });
    function hLineNear(row, test) {
      var best = null;
      hLines.forEach(function (l) {
        if ((l.top !== row && l.top !== row + 1) || !test(l)) return;
        if (!best || l.top > best.top) best = l;
      });
      return best;
    }

    /* 4. 유량 문구 */
    var flowCells = [];
    sheet.cells.forEach(function (c) {
      if (c.row <= headerRow || typeof c.value !== 'string') return;
      var f = parseFlowText(c.text) || parseStandby(c.text);
      if (!f) return;
      f.cellObj = c;
      flowCells.push(f);
    });
    flowCells.sort(function (a, b) { return a.cellObj.row - b.cellObj.row || a.cellObj.col - b.cellObj.col; });

    // 왼쪽 참조가 주로 놓이는 열 (유입 문구의 기준 열)
    var leftCols = {};
    refs.forEach(function (rf) { if (rf.zone === 'left') leftCols[rf.col] = (leftCols[rf.col] || 0) + 1; });
    var leftRefCol = Object.keys(leftCols).sort(function (a, b) { return leftCols[b] - leftCols[a]; })[0];
    leftRefCol = leftRefCol === undefined ? null : Number(leftRefCol);

    function refEndingAbove(row, col) {
      var best = null;
      refs.forEach(function (rf) {
        if (rf.zone !== 'left' || (rf.rowEnd !== row - 1 && rf.rowEnd !== row - 2) || Math.abs(rf.col - col) > 8) return;
        if (!best || rf.rowEnd > best.rowEnd) best = rf;
      });
      return best;
    }
    function refOnRow(row) {
      for (var i = 0; i < refs.length; i++) {
        if (refs[i].zone === 'final' && row >= refs[i].rowStart - 1 && row <= refs[i].rowEnd) return refs[i];
      }
      return null;
    }
    function plainLabel(row, colFrom, colTo) {
      for (var cc = colFrom; cc <= colTo; cc++) {
        var x = get(row, cc);
        if (x && typeof x.value === 'string' && x.text && !x.idInfo && !idsOf(x.text) && !CODE_RE.test(x.text) && !parseFlowText(x.text) && !parseStandby(x.text)) return x.text;
      }
      return '';
    }
    function refInfo(rf) {
      return {
        ids: rf.ids.map(function (x) { return x.id; }), items: rf.ids.map(function (x) { return x.item; }),
        code: rf.code, name: rf.name, label: '', strike: rf.strike
      };
    }
    function external(label) { return { ids: [], items: [], code: '', name: '', label: label || '' }; }
    function setOwner(flow, block) { flow.owner = block ? block.id : null; flow.ownerCell = block ? block.cell : null; }

    // 문구 바로 아래(1~2행)에서 시작하는 설비 블록 = 그 설비로 들어가는 시트 내부 흐름
    function blockBelow(row, col) {
      var best = null;
      boxBlocks.forEach(function (b) {
        if (b.row <= row || b.row > row + 3 || Math.abs(b.col - col) > 14) return;
        if (!best || b.row < best.row || (b.row === best.row && Math.abs(b.col - col) < Math.abs(best.col - col))) best = b;
      });
      return best;
    }
    // 꺾어 그린 배관: 문구 옆에서 시작한 선이 옆으로 빠져 다른 설비들을 돌아 내려간 뒤, 화살머리가 어떤 설비의
    // 왼쪽 옆면을 가리키면 그 설비가 도착 설비다 (예: P-02-02 R350 → I-PP22077, 폐쇄된 설비 둘을 돌아감. 사용자 확인 2026-11-25)
    // 반환: 도착 설비 또는 null
    function routedDest(below, row, col) {
      var starts = lines.filter(function (l) {
        return l.bottom > l.top && l.maxCol - l.minCol <= 1 && Math.abs(l.minCol - col) <= 3 && l.top <= row + 1 && l.bottom >= row && l.bottom <= below.row;
      });
      if (!starts.length) return null;
      var seen = starts.slice(), queue = starts.map(function (l) { return { l: l, depth: 0 }; }), found = null;
      while (queue.length && !found) {
        var cur = queue.shift();
        lines.forEach(function (o) {
          if (found || seen.indexOf(o) !== -1 || cur.depth >= 4) return;
          if (o.minCol < header.emit || o.maxCol >= header.final - 1 || o.top < cur.l.top) return;
          if (!(cur.l.minCol <= o.maxCol + 1 && o.minCol <= cur.l.maxCol + 1 && cur.l.top <= o.bottom + 1 && o.top <= cur.l.bottom + 1)) return;
          seen.push(o);
          if (o.top === o.bottom && o.headRight && cur.depth >= 1) {
            var hit = null;
            boxBlocks.forEach(function (b) {
              if (Math.abs(b.col - o.maxCol) > 1 || b.row > o.top || b === below) return;
              if (!hit || b.row > hit.row) hit = b;
            });
            // 그 상자가 지금도 이어지는 설비여야 한다(화살표 행 이전에 다른 설비가 같은 열에서 시작하지 않음)
            if (hit && hit.row > below.row && o.top - hit.row <= 3) { found = hit; return; }
          }
          queue.push({ l: o, depth: cur.depth + 1 });
        });
      }
      return found;
    }
    // 설비 옆을 지나가는 흐름: 문구 옆의 세로선이 바로 아래 설비의 머리에서 끝나지 않고 그 설비 왼쪽을 따라
    // 더 내려가면, 그 설비로 들어가는 것이 아니다. 선을 따라 내려가 끝이 닿는 설비를 찾는다.
    // 반환: null(지나가는 흐름 아님) | { dest: 도착 설비 또는 null }
    function passingBy(below, row, col) {
      // 아래 설비의 머리로 들어가는 선들 중 문구에서 가장 가까운 것까지의 거리
      var headDist = null;
      lines.forEach(function (l) {
        if (!(l.bottom > l.top && Math.abs(l.bottom - below.row) <= 1 && l.maxCol >= below.col - 1 && l.minCol <= below.col + 24)) return;
        var dd = Math.abs(l.minCol - col);
        if (headDist === null || dd < headDist) headDist = dd;
      });
      var v = null;
      lines.forEach(function (l) {
        if (l.bottom <= l.top || l.maxCol - l.minCol > 1) return;                    // 세로선만
        if (l.minCol >= below.col || l.minCol < col - 2) return;                     // 설비 상자의 왼쪽 바깥
        if (l.top > below.row || l.bottom < below.row + 2) return;                   // 설비 머리를 지나 더 내려감
        if (!v || l.bottom > v.bottom) v = l;
      });
      if (!v) return null;
      // 설비 머리로 들어가는 선이 있으면, 문구가 지나가는 선 쪽에 더 가까울 때만 지나가는 흐름으로 본다
      if (headDist !== null && Math.abs(v.minCol - col) >= headDist) return null;
      // 그 세로선에서 가지가 나와 설비의 왼쪽 옆면으로 들어가면, 설비를 거쳐 가는 흐름이다(지나가는 흐름 아님)
      var branch = lines.some(function (l) {
        return l.top === l.bottom && l.top >= below.row - 1 && l.top <= below.row + 14 &&
          Math.abs(l.minCol - v.minCol) <= 1 && Math.abs(l.maxCol - below.col) <= 1;
      });
      if (branch) return null;
      var seen = [v], queue = [v], low = v;
      while (queue.length) {
        var cur = queue.pop();
        lines.forEach(function (o) {
          if (seen.indexOf(o) !== -1) return;
          if (o.minCol < header.emit || o.maxCol >= header.final - 1 || o.top < below.row) return;
          if (!(cur.minCol <= o.maxCol + 1 && o.minCol <= cur.maxCol + 1 && cur.top <= o.bottom + 1 && o.top <= cur.bottom + 1)) return;
          seen.push(o); queue.push(o);
          if (o.bottom > low.bottom) low = o;
        });
      }
      var dest = null;
      boxBlocks.forEach(function (b) {
        if (b === below || Math.abs(b.row - low.bottom) > 1 || b.col < low.minCol - 14 || b.col > low.maxCol + 1) return;
        if (!dest || Math.abs(b.col - low.minCol) < Math.abs(dest.col - low.minCol)) dest = b;
      });
      return { dest: dest, weak: headDist !== null };
    }
    // 그 블록 머리로 내려오는 화살표의 윗끝이 속한 설비 = 출발 설비
    //   1) 도착 설비 머리로 내려오는 선 중 문구와 열이 가장 가까운 것을 고른다
    //      (두 갈래가 나란히 내려올 때 각 문구가 자기 선을 따라가도록)
    //   2) 그 선에 이어 그린 선들을 거슬러 올라가 가장 높은 지점을 찾는다
    //   3) 그 지점 바로 위에서 시작한, 열이 맞는 설비가 출발 설비
    function sourceByArrow(dest, labelCol) {
      var start = null, startDist = 0;
      lines.forEach(function (l) {
        if (l.bottom <= l.top || Math.abs(l.bottom - dest.row) > 1) return;
        if (l.maxCol < dest.col - 1 || l.minCol > dest.col + 24) return;
        var dist = Math.abs(l.minCol - labelCol);
        if (!start || dist < startDist || (dist === startDist && l.top < start.top)) { start = l; startDist = dist; }
      });
      if (!start) return null;
      var seen = [start], queue = [start], top = start;
      while (queue.length) {
        var cur = queue.pop();
        lines.forEach(function (o) {
          if (seen.indexOf(o) !== -1) return;
          if (o.minCol < header.emit || o.maxCol >= header.final - 1 || o.bottom > start.bottom) return;   // 유입·유출 화살표는 따라가지 않는다
          if (!(cur.minCol <= o.maxCol + 1 && o.minCol <= cur.maxCol + 1 && cur.top <= o.bottom + 1 && o.top <= cur.bottom + 1)) return;
          seen.push(o); queue.push(o);
          if (o.top < top.top) top = o;
        });
      }
      var best = null;
      boxBlocks.forEach(function (b) {
        if (b === dest || b.row > top.top || b.col > top.minCol + 1 || b.col < top.minCol - 14) return;
        if (!best || b.row > best.row) best = b;
      });
      return best || blockAbove(top.top, null, top.minCol, dest);
    }

    // "폐쇄" 상자: 이 상자에서 나가거나 이 상자로 들어가는 화살표는 무시한다(사용자 결정 2026-11-25).
    //   상자는 화살표 위에 놓여 있다 → 문구와 같은 가로 화살표 위(문구 행 또는 바로 윗행)에 "폐쇄" 셀이 있으면 폐쇄 배관
    var closedCells = sheet.cells.filter(function (c) { return c.row > headerRow && c.text === '폐쇄'; });
    out.closedBoxes = closedCells.length;
    function isClosed(row, col) {
      return closedCells.some(function (p) {
        if (p.row !== row && p.row !== row - 1) return false;
        return hLines.some(function (l) {
          return (l.top === row || l.top === row + 1) &&
            l.minCol - 6 <= p.col && p.col <= l.maxCol + 3 && l.minCol - 3 <= col && col <= l.maxCol + 3;   // 상자 너비(병합 셀)만큼 왼쪽 여유
        });
      });
    }

    var prevIn = null, lastFlowAt = {};
    flowCells.forEach(function (f) {
      var c = f.cellObj, zone = zoneOf(c.col);
      var flow = {
        dir: 'unknown', owner: null, ownerCell: null, other: null, material: f.material, amount: f.amount, unit: f.unit, remark: f.remark,
        text: c.text, cell: cellRef(c.col, c.row), strike: c.strike, color: c.color, method: '', standby: !!f.standby
      };
      var row = c.row, col = c.col, done = false;

      if (blockLine[row + ':' + col]) { flow.dir = 'note'; flow.method = '설비 블록 안의 문구'; done = true; }

      // 유입: 왼쪽 구역
      if (!done && zone === 'left') {
        var rf = refEndingAbove(row, col);
        var stacked = prevIn && prevIn.row === row - 1 && prevIn.col === col ? prevIn.flow : null;
        var atRefCol = leftRefCol === null || Math.abs(col - leftRefCol) <= 2;
        if (rf || stacked || atRefCol) {
          var line = hLineNear(row, function (l) { return l.minCol <= col + 3 && l.maxCol >= header.emit - 1; });
          var endZone = line ? zoneOf(Math.min(line.maxCol, header.final - 1)) : null;
          var own = null;
          // 화살표가 설비 상자의 왼쪽 변을 지나 더 안쪽에서 끝나고 바로 아래에 설비가 시작하면,
          // 위 설비에서 내려오는 흐름에 합류해 "아래 설비"로 들어가는 유입이다
          if (line && line.maxCol > header.emit + 1) {
            boxBlocks.forEach(function (b) {
              // 화살표가 아래 설비의 왼쪽 변보다 안쪽까지 들어와야 합류다(변에서 끝나면 위 설비 옆면으로 들어가는 유입)
              if (b.row > row && b.row <= row + 3 && b.col + 1 < line.maxCol && (!own || b.row < own.row)) own = b;
            });
          }
          // 화살표 끝이 설비 사이의 세로선(위 설비 → 아래 설비)에 닿으면 그 흐름에 합류한다.
          // 아래 설비가 몇 행 떨어져 있어도 세로선이 그 설비 머리에서 끝나면 합류로 읽는다 (예: P-01-03 C392, 사용자 확인 2026-11-25)
          //   단, 화살표 끝이 닿는 상자(아래 ±2열 규칙)가 지금도 이어지는 설비면 그 설비의 유입이다.
          //   그 상자 뒤에 다른 설비가 이미 시작했으면(상자가 끝났으면) 세로선 합류로 본다.
          var cand = null;
          if (!own && line) {
            boxBlocks.forEach(function (b) {
              if (b.row > row || Math.abs(b.col - (line.maxCol + 1)) > 2) return;
              if (!cand || b.row > cand.row) cand = b;
            });
          }
          var stale = cand && boxBlocks.some(function (b) { return b.row > cand.row && b.row <= row; });
          if (!own && line && line.maxCol > header.emit + 1 && cand && stale) {
            lines.forEach(function (v) {
              if (own || v.bottom <= v.top || v.maxCol - v.minCol > 1) return;
              if (Math.abs(v.minCol - line.maxCol) > 1 || v.top > line.top || v.bottom < line.top) return;
              boxBlocks.forEach(function (b) {
                if (Math.abs(b.row - v.bottom) <= 1 && b.row > row && b.col <= v.minCol + 1 && b.col >= v.minCol - 14 && (!own || b.row < own.row)) own = b;
              });
            });
          }
          if (own) flow.joins = true;
          // 화살표 끝이 닿는 상자: 화살표가 끝나는 열 바로 오른쪽(±2열)에서 시작하는 설비 중 가장 가까운 위쪽 것
          if (!own && line) {
            boxBlocks.forEach(function (b) {
              if (b.row > row || Math.abs(b.col - (line.maxCol + 1)) > 2) return;
              if (!own || b.row > own.row) own = b;
            });
          }
          own = own || (endZone && endZone !== 'left' && blockAbove(row, [endZone])) || blockAbove(row, ['emit']) || blockAbove(row, null);
          flow.dir = 'in';
          setOwner(flow, own);
          if (rf) { flow.other = refInfo(rf); flow.method = '바로 위 참조'; }
          else if (stacked && stacked.other && stacked.other.ids.length) { flow.other = stacked.other; flow.method = '위 문구와 같은 참조'; }
          else { flow.other = external(plainLabel(row - 1, col, col + 2)); flow.method = '참조 없음(외부 유입)'; }
          prevIn = { row: row, col: col, flow: flow };
          done = true;
        }
      }

      // 유출: 최종처리 열 바로 왼쪽
      if (!done && (zone === 'prevent' || zone === 'final' || header.prevent === header.final)) {
        var dest = refOnRow(row);
        var destLabel = dest ? '' : plainLabel(row, header.final, header.final + 12);
        var l2 = hLineNear(row, function (l) { return Math.abs(l.maxCol - header.final) <= 1; });
        // 문구는 보통 최종처리 열 바로 왼쪽(6열 안)에 적는다. 수치가 길어 조금 더 왼쪽에서 시작하는 문구도,
        // 최종처리 열까지 가는 화살표 위에 있고 도착 참조가 있으면 유출로 읽는다 (예: P-04-01 AY561)
        var nearFinal = header.final - col <= 6 || (dest && l2 && header.final - col <= 10 && col > l2.minCol);
        if (nearFinal && col < header.final + 2 && (dest || destLabel || l2)) {
          var o = null;
          if (l2 && l2.minCol >= header.prevent && header.prevent < header.final) { o = blockAbove(row, ['prevent']); flow.method = '화살표 시작 위치(방지시설)'; }
          // 문구는 화살표 바로 위에 적는다. 화살표가 문구 다음 행에 있고 그 행에서 설비가 시작하면 그 설비의 유출이다
          var orow = l2 ? Math.max(row, l2.top) : row;
          if (!o) { o = blockAbove(orow, ['emit'], l2 ? l2.minCol : undefined) || blockAbove(orow, null); flow.method = l2 ? '화살표 시작 위치' : '행 범위'; }
          flow.dir = 'out';
          setOwner(flow, o);
          flow.other = dest ? refInfo(dest) : external(destLabel);
          done = true;
        }
      }

      // 배출시설 → 방지시설
      if (!done && zone === 'emit' && header.prevent - col <= 4) {
        var from = blockAbove(row, ['emit']), to = blockAbove(row, ['prevent']);
        if (from && to) {
          flow.dir = 'treat'; setOwner(flow, from); flow.other = external(''); flow.other.ids = [to.id];
          flow.method = '방지시설 왼쪽 문구';
          done = true;
        }
      }

      // 시트 내부: 바로 아래 설비로 들어가는 흐름
      if (!done) {
        var below = blockBelow(row, col);
        if (below) {
          var src = sourceByArrow(below, col), pass = passingBy(below, row, col);
          var routed = pass ? null : routedDest(below, row, col);
          if (routed) { pass = { dest: routed, weak: false }; if (!src) src = blockAbove(row, null, col, routed); }
          flow.dir = 'internal';
          setOwner(flow, pass ? pass.dest : below);
          flow.other = external('');
          if (src && pass && src === pass.dest) src = null;
          if (src) { flow.other.ids = [src.id]; flow.method = '아래 설비로 유입 · 출발 설비는 화살표 윗끝'; }
          else flow.method = '아래 설비로 유입 · 출발 설비 미확인';
          if (pass) { flow.passing = true; flow.passWeak = pass.weak; flow.passedBy = below.id; flow.passedByCell = below.cell; flow.method = '설비 옆을 지나가는 흐름 · ' + (pass.dest ? '선이 닿는 설비로 유입' : '도착 설비 미확인'); }
          done = true;
        }
      }

      // 아래 설비에서 위 설비로 올라가는 흐름: 문구 옆 세로선의 화살머리가 위쪽에 있으면,
      // 화살머리가 가리키는 위 설비의 유입이고 선 아래 끝의 설비가 출발 설비다 (예: P-02-06 N35, 사용자 확인 2026-11-25)
      if (!done) {
        var up = null;
        lines.forEach(function (l) {
          if (l.bottom <= l.top || l.maxCol - l.minCol > 1 || !l.headTop || l.headBottom) return;
          if (l.top > row + 1 || l.bottom < row || Math.abs(l.minCol - col) > 4) return;
          if (l.minCol < header.emit || l.maxCol >= header.final - 1) return;
          if (!up || Math.abs(l.minCol - col) < Math.abs(up.minCol - col)) up = l;
        });
        if (up) {
          var upDest = null, upSrc = null;
          boxBlocks.forEach(function (b) {
            if (b.row <= up.top && b.col <= up.minCol + 1 && b.col >= up.minCol - 14 && (!upDest || b.row > upDest.row)) upDest = b;
            if (b.row >= up.bottom - 1 && b.row <= up.bottom + 3 && Math.abs(b.col - up.minCol) <= 14 && (!upSrc || b.row < upSrc.row)) upSrc = b;
          });
          if (upDest && upSrc && upDest !== upSrc) {
            flow.dir = 'internal'; setOwner(flow, upDest);
            flow.other = external(''); flow.other.ids = [upSrc.id];
            flow.upward = true; flow.method = '아래 설비에서 위 설비로 올라가는 흐름 · 화살머리가 가리키는 설비로 유입';
            done = true;
          }
        }
      }

      if (!done) {
        var near = blockAbove(row, null, col);
        setOwner(flow, near);
        flow.method = '규칙으로 판별하지 못함';
      }
      // 같은 배관을 두 번 적은 표기: 위 상자에서 나가는 자리와 아래 상자로 들어가는 자리에 같은 문구가
      // 바로 위아래 행으로 붙어 있으면(예: AQ320, AQ321) 두 번째는 중복으로 보고 합계에서 뺀다
      var above = lastFlowAt[(row - 1) + ':' + col];
      if (flow.amount !== null && above && above.text === flow.text && above.ownerCell === flow.ownerCell && above.dir === flow.dir) flow.duplicate = true;
      lastFlowAt[row + ':' + col] = flow;
      if (flow.dir !== 'note' && isClosed(row, col)) flow.closed = true;
      out.flows.push(flow);
    });

    // 지나가는 흐름으로 읽었지만, 건너뛴 설비 B에서 도착 설비 D로 가는 같은 물질·수치의 흐름이 따로 있으면
    // 실제로는 A → B → D 로 차례로 거치는 것이다. 지나가는 흐름 판정을 취소하고 B의 유입으로 되돌린다.
    out.flows.forEach(function (p) {
      if (!p.passing || !p.passedBy || !p.ownerCell || p.amount === null) return;
      var chained = out.flows.some(function (q) {
        return q !== p && q.dir === 'internal' && q.ownerCell === p.ownerCell && q.amount === p.amount && q.unit === p.unit &&
          q.material.replace(/\s+/g, '') === p.material.replace(/\s+/g, '') && q.other && q.other.ids[0] === p.passedBy;
      });
      if (!chained) return;
      p.owner = p.passedBy; p.ownerCell = p.passedByCell; p.passing = false;
      p.method = '아래 설비로 유입 · 다음 설비로 같은 양이 다시 나감';
    });

    // 같은 배관을 떨어진 두 자리에 적은 표기: 같은 도착 설비로 가는 시트 내부 흐름 문구의 물질·수치·단위가 같고
    // 출발 설비가 같거나 한쪽의 출발 설비를 모르면 하나만 센다(출발 설비를 아는 쪽을 남긴다)
    var sameInternal = {};
    out.flows.forEach(function (fl) {
      if (fl.dir !== 'internal' || fl.amount === null || fl.duplicate || fl.strike || !fl.ownerCell) return;
      var k = fl.ownerCell + '|' + fl.material.replace(/\s+/g, '') + '|' + fl.amount + '|' + fl.unit, prev = sameInternal[k];
      var src = fl.other && fl.other.ids.length ? fl.other.ids[0] : null;
      if (!prev) { sameInternal[k] = { flow: fl, src: src }; return; }
      if (prev.src && src && prev.src !== src) return;
      if (!prev.src && src) { prev.flow.duplicate = true; sameInternal[k] = { flow: fl, src: src }; }
      else fl.duplicate = true;
    });

    // 합류 유입과 그 아래에 적힌 흐름 수치: 위 설비 A에서 아래 설비 B로 내려가는 선에 옆에서 X가 합류하고,
    // 합류 지점 아래에 "A→B" 수치 T가 적혀 있으면 T에는 X가 이미 들어 있다(A가 내보낸 양은 T − X).
    // 합류 유입에 그 흐름 문구의 셀을 적어 두고, 합계 계산에서 X를 B의 유입에 또 더하지 않고 A의 유출에서 뺀다.
    function rowOfCell(ref) { return Number(/\d+$/.exec(ref)[0]); }
    out.flows.forEach(function (j) {
      if (!j.joins || j.amount === null || j.strike || j.closed || !j.ownerCell) return;
      var jr = rowOfCell(j.cell), stream = null;
      out.flows.forEach(function (x) {
        if (x.dir !== 'internal' || x.ownerCell !== j.ownerCell || x.duplicate || x.strike || x.amount === null) return;
        if (x.unit !== j.unit || rowOfCell(x.cell) < jr || x.amount <= j.amount) return;
        if (!x.other || !x.other.ids.length) return;
        if (!stream) stream = x;
      });
      if (stream) j.inStream = stream.cell;
    });

    out.blocks = blocks.map(function (b) {
      var o = { id: b.id, zone: b.zone, cell: b.cell, lines: b.lines, strike: b.strike, fill: b.fill };
      if (b.ids.length > 1) o.ids = b.ids;
      if (b.note) o.note = b.note;
      return o;
    });

    /* 5. 점선 화살표 — 모두 "필요시" 배관으로 본다 (담당자 결정 2026-11-23)
     *   이어 그린 토막들은 하나의 경로로 묶고, 경로의 양 끝이 닿는 설비 블록을 찾는다.
     *   그 설비의 유입·유출 합계가 다른지는 balances()로 계산해 화면에서 알린다.
     *   화살표 바로 위·아래·좌·우 셀의 문구를 함께 기록한다(수치는 보통 그 자리에 적는다).
     */
    var flowByCell = {};
    out.flows.forEach(function (fl) { flowByCell[fl.cell] = fl; });
    var segs = sheet.connectors.filter(function (cn) { return cn.dashed; }).map(function (cn) {
      return {
        c1: Math.min(cn.from.col, cn.to.col), c2: Math.max(cn.from.col, cn.to.col),
        r1: Math.min(cn.from.row, cn.to.row), r2: Math.max(cn.from.row, cn.to.row), group: -1
      };
    });
    function touch(a, b) {
      // 두 토막의 테두리 상자가 한 칸 이내로 맞닿으면 같은 경로
      return a.c1 <= b.c2 + 1 && b.c1 <= a.c2 + 1 && a.r1 <= b.r2 + 1 && b.r1 <= a.r2 + 1;
    }
    var groups = [];
    segs.forEach(function (s, i) {
      if (s.group >= 0) return;
      var g = [s], queue = [s];
      s.group = groups.length;
      while (queue.length) {
        var cur = queue.pop();
        segs.forEach(function (o) {
          if (o.group < 0 && touch(cur, o)) { o.group = s.group; g.push(o); queue.push(o); }
        });
      }
      groups.push(g);
    });
    // 그 위치(열·행)에 있는 설비 블록: 같은 구역에서 그 행 이전에 시작한 가장 가까운 블록.
    // 왼쪽 구역의 끝점은 설비가 아니라 유입원 쪽이므로 블록이 없다.
    function blockAt(col, row) {
      var z = zoneOf(col);
      if (z === 'left' && col >= header.emit - 2) z = 'emit';   // 상자 왼쪽 변 바로 앞에서 끝나는 화살표
      if (z === 'left' || z === 'final') return null;
      return blockAbove(row + 1, [z], col) || null;
    }
    out.dashed = groups.map(function (g) {
      var found = {}, texts = [], seenText = {};
      g.forEach(function (s) {
        var horizontal = s.r1 === s.r2 || (s.c2 - s.c1) > (s.r2 - s.r1);
        // 경로의 끝점 후보: 각 토막의 양 끝
        [[s.c1, s.r1], [s.c2, s.r2]].forEach(function (p) {
          var b = blockAt(p[0], p[1]);
          if (b) found[b.cell] = b;
        });
        // 바로 옆 셀의 문구
        sheet.cells.forEach(function (x) {
          if (typeof x.value !== 'string' || !x.text) return;
          var near = horizontal
            ? (x.row >= s.r1 - 1 && x.row <= s.r2 && x.col >= s.c1 - 1 && x.col <= s.c2 + 1)
            : (x.col >= s.c1 - 3 && x.col <= s.c2 + 3 && x.row >= s.r1 - 1 && x.row <= s.r2 + 1);
          if (!near || x.idInfo || CODE_RE.test(x.text) || blockLine[x.row + ':' + x.col]) return;
          var ref = cellRef(x.col, x.row);
          if (seenText[ref]) return;
          seenText[ref] = true;
          texts.push({ cell: ref, text: x.text, amount: !!flowByCell[ref], strike: !!x.strike });
        });
      });
      return {
        ranges: g.map(function (s) { return cellRef(s.c1, s.r1) + ':' + cellRef(s.c2, s.r2); }),
        blocks: Object.keys(found).map(function (k) { return { id: found[k].id, cell: k }; }),
        texts: texts.slice(0, 12)
      };
    });
    // 지나가는 흐름 판정이 약한 경우(설비 머리로 들어가는 다른 선도 있을 때)의 재확인:
    // 도착 설비의 유입·유출이 이 문구 때문에 어긋나고, 문구를 건너뛴 설비로 돌려 놓으면 맞으면 판정을 취소한다.
    out.flows.forEach(function (p) {
      if (!p.passing || !p.passWeak || !p.ownerCell || p.amount === null) return;
      var b1 = balances(out)[p.ownerCell];
      if (!b1 || Math.abs(b1['in'] - b1.out) <= 0.03) return;
      var keepId = p.owner, keepCell = p.ownerCell;
      p.owner = p.passedBy; p.ownerCell = p.passedByCell;
      var b2 = balances(out)[keepCell];
      if (b2 && Math.abs(b2['in'] - b2.out) <= 0.03) { p.passing = false; p.method = '아래 설비로 유입 · 지나가는 흐름 판정 취소(도착 설비 수지 기준)'; }
      else { p.owner = keepId; p.ownerCell = keepCell; }
    });
    out.flows.forEach(function (p) { delete p.passedBy; delete p.passedByCell; delete p.passWeak; if (!p.passing) delete p.passing; });
    out.refCount = refs.length;
    // 참조 상자(유입원·유출처)의 위치. 화면에 배치대로 그릴 때만 쓴다(flowsheet-layout.js 로 옮겨 저장).
    out.refs = refs.map(function (r) { return [r.zone, r.col, r.rowStart, r.rowEnd]; });
    if (!boxBlocks.length) out.format = 'noblocks';   // 제목 행은 있으나 관리번호가 적힌 설비 블록이 없는 시트
    return out;
  }

  /* ---------- 설비 블록별 유입·유출 합계 ----------
   * 반환: { 블록 셀: { in, out, units: { 단위: { in, out } } } }
   *   유입 = 그 설비로 들어오는 문구(in, internal)
   *   유출 = 그 설비에서 나가는 문구(out, treat) + 그 설비에서 출발하는 시트 내부 흐름
   * 취소선 문구는 뺀다. 단위가 다른 수치는 섞지 않고 단위별로 따로 더한다. in/out 은 "톤/일" 합계.
   */
  // "ton/일"은 톤/일과 같고, "187.28/일"처럼 톤을 빠뜨린 문구도 톤/일이다(담당 부서 점검결과 2026-12-09 의 질량과 같음)
  function unitOf(fl) { var u = String(fl.unit || '').toLowerCase(); return u === 'ton/일' || u === '/일' ? '톤/일' : fl.unit; }
  // merges: 합류 배관 목록(merge.js). 주지 않으면 이 시트에서 이미 판정한 것을 쓴다. calcNow: 문구 없는 합류 배관의 지금 유량
  function balances(sheet, merges, calcNow) {
    var list = merges || (KIP.merge && KIP.merge.known(sheet.blocks)), joined = list && list.length ? KIP.merge.apply(sheet.flows, list, calcNow) : null;
    if (joined) sheet = { blocks: sheet.blocks, flows: joined.flows };
    var res = {}, byId = {};
    sheet.blocks.forEach(function (b) { res[b.cell] = { 'in': 0, out: 0, units: {} }; if (!byId[b.id]) byId[b.id] = b.cell; });
    function add(cell, side, fl) {
      var r = res[cell];
      if (!r) return;
      var unit = unitOf(fl);   // "ton/일" 표기는 톤/일과 같다
      var u = r.units[unit] = r.units[unit] || { 'in': 0, out: 0 };
      u[side] += fl.amount;
      if (unit === '톤/일') r[side] += fl.amount;
      if (fl.dir === 'unknown') r.unknown = (r.unknown || 0) + 1;
    }
    var byCell = {};
    sheet.flows.forEach(function (fl) { byCell[fl.cell] = fl; });
    sheet.flows.forEach(function (fl) {
      if (fl.strike || fl.closed || fl.gone || fl.duplicate || fl.amount === null) return;
      if (KIP.redistribute && KIP.redistribute.isGas(fl.material)) return;      // 기체(공기) 유량은 입출량 합계에 넣지 않는다(사용자 결정 2026-12-22)
      if (!fl.ownerCell && fl.dir !== 'internal') return;   // 도착 설비를 못 찾은 시트 내부 흐름도 출발 설비의 유출로는 센다
      if (fl.dir === 'in' || fl.dir === 'internal') add(fl.ownerCell, 'in', fl);
      if (fl.dir === 'out' || fl.dir === 'treat') add(fl.ownerCell, 'out', fl);
      if (fl.dir === 'internal' && fl.other && fl.other.ids.length && byId[fl.other.ids[0]]) add(byId[fl.other.ids[0]], 'out', fl);
      // 배출시설 → 방지시설 문구는 방지시설 쪽에서는 유입이다
      if (fl.dir === 'treat' && fl.other && fl.other.ids.length && byId[fl.other.ids[0]]) add(byId[fl.other.ids[0]], 'in', fl);
    });
    // 설비 옆을 지나가는 배관의 수치를 위·아래 두 자리에 적은 경우:
    //   A에서 나가는 시트 내부 흐름 두 개가 물질·수치·단위가 같고 도착 설비만 다르며(가까운 B1, 먼 B2),
    //   A의 유출이 유입보다 꼭 그 수치만큼 많으면, 배관은 A → B2 하나이고 B1 위의 문구는 같은 배관을 한 번 더 적은 것이다.
    //   예: P-04-02 PRESSURE SCREEN → TWIN WIRE FORMER 56,008.0 (WIRE PIT 옆을 지나감, 사용자 확인 2026-11-25)
    //   A에서 똑같은 양으로 두 설비에 나눠 보내는 경우(A의 수지가 이미 맞음)는 건드리지 않는다.
    var bySrc = {};
    sheet.flows.forEach(function (fl) {
      if (fl.dir !== 'internal' || fl.strike || fl.closed || fl.gone || fl.duplicate || fl.amount === null || !fl.ownerCell) return;
      if (!fl.other || !fl.other.ids.length || !byId[fl.other.ids[0]]) return;
      var k = byId[fl.other.ids[0]] + '|' + fl.material.replace(/\s+/g, '') + '|' + fl.amount + '|' + fl.unit;
      var prev = bySrc[k];
      if (!prev) { bySrc[k] = fl; return; }
      if (prev.ownerCell === fl.ownerCell) return;
      var a = res[byId[fl.other.ids[0]]], unit = unitOf(fl);
      if (unit !== '톤/일' || Math.abs((a.out - a['in']) - fl.amount) > 0.03) return;
      a.out -= fl.amount; a.units[unit].out -= fl.amount;
      res[prev.ownerCell]['in'] -= fl.amount; res[prev.ownerCell].units[unit]['in'] -= fl.amount;
      (a.passed = a.passed || []).push(prev.cell);
      (res[prev.ownerCell].passed = res[prev.ownerCell].passed || []).push(prev.cell);
    });
    if (joined) joined.add.forEach(function (a) {
      var r = res[a.cell], u;
      if (!r) return;
      u = r.units['톤/일'] = r.units['톤/일'] || { 'in': 0, out: 0 };
      u[a.side] += a.amount; r[a.side] += a.amount;
    });
    // 아래는 합류 배관으로 판정하지 못한 것(배치 정보가 없는 시트 등)에만 쓰는 예전 규칙이다.
    // 합류 유입 X 와 그 아래에 적힌 흐름 수치 T (출발 설비 A → 도착 설비 B):
    //   T 가 합류 뒤의 양이면 A가 내보낸 양은 T − X 이고 B의 유입은 T 다(X를 또 더하면 안 된다).
    //   T 가 합류 앞의 양이면 A의 유출은 T, B의 유입은 T + X 다.
    // 그림만으로는 어느 쪽인지 셀 위치로 가를 수 없어, A의 유입·유출이 T 그대로 이미 맞으면 "합류 앞",
    // 아니면 "합류 뒤"로 읽는다. 적용한 문구는 res[셀].merged 에 적어 화면에서 알린다.
    sheet.flows.forEach(function (fl) {
      if (!fl.inStream || fl.strike || fl.closed || fl.gone || fl.duplicate || fl.amount === null || !res[fl.ownerCell]) return;
      var st = byCell[fl.inStream], src = st && st.other && st.other.ids.length ? byId[st.other.ids[0]] : null;
      if (!src || !res[src] || src === fl.ownerCell) return;
      var unit = unitOf(fl);
      if (unit !== '톤/일') return;
      if (Math.abs(res[src]['in'] - res[src].out) <= 0.03) return;   // 합류 앞의 양으로 이미 맞음
      if (Math.abs(res[fl.ownerCell]['in'] - res[fl.ownerCell].out) <= 0.03) return;
      // "합류 뒤"로 읽을 때: X 는 위 설비 A로 들어온 것으로 센다(A 유입 + X, B 유입 − X).
      // 예: P-01-03 I-PP13004 — 위에서 1,415.53, 옆에서 백수 360.22 가 들어와 1,775.75 가 나간다(사용자 확인 2026-11-25)
      [[src, 1], [fl.ownerCell, -1]].forEach(function (x) {
        var u = res[x[0]].units[unit] = res[x[0]].units[unit] || { 'in': 0, out: 0 };
        res[x[0]]['in'] += x[1] * fl.amount;
        u['in'] += x[1] * fl.amount;
        (res[x[0]].merged = res[x[0]].merged || []).push(fl.cell);
      });
    });
    return res;
  }

  /* ---------- 시트 간 대조 ----------
   * 설비 A → 설비 B 흐름은 두 곳에 적힌다: A가 있는 시트의 "유출" 문구, B가 있는 시트의 "유입" 문구.
   * 두 문구의 물질명과 수치가 같은지 비교한다. (취소선·숨김 시트·설비 미배정 문구는 제외)
   *   match    : 물질명과 수치가 같은 상대 문구가 있음
   *   amount   : 물질명은 같은데 수치가 다름
   *   material : 같은 두 설비 사이의 문구는 있으나 물질명이 다름
   *   none     : 상대 문구를 찾지 못함 (실제 누락일 수도, 해석 규칙의 한계일 수도 있다)
   */
  function analyze(data, masterKeys) {
    var stats = { files: 0, sheets: 0, hidden: 0, noblocks: 0, blocks: 0, flows: 0, strike: 0, unknown: 0, match: 0, amount: 0, material: 0, none: 0, notInMaster: 0, standby: 0 };
    var status = {}, list = [], seenIds = {};
    if (!data) return { stats: stats, status: status };
    data.files.forEach(function (f, fi) {
      stats.files++;
      f.sheets.forEach(function (s, si) {
        stats.sheets++;
        if (s.hidden) stats.hidden++;
        if (s.format !== 'standard') stats.noblocks++;
        stats.blocks += s.blocks.length;
        s.blocks.forEach(function (b) {
          if (masterKeys && !masterKeys[b.id] && !seenIds[b.id]) { seenIds[b.id] = true; stats.notInMaster++; }
        });
        var alt = {};
        ((KIP.merge && KIP.merge.known(s.blocks)) || []).forEach(function (m) {
          if (!m.mode) return;
          var o = m.mode === 'up' ? { id: m.up, cell: m.upCell } : { id: m.low, cell: m.lowCell };
          m.xs.forEach(function (c) { alt[c] = o; });
        });
        s.flows.forEach(function (fl) {
          stats.flows++;
          if (fl.strike) stats.strike++;
          if (fl.dir === 'unknown') stats.unknown++;
          if (fl.amount === null) { stats.standby++; return; }
          if (fl.duplicate || fl.closed || fl.gone) return;
          if (s.hidden || fl.strike || !fl.owner || !fl.other || !fl.other.ids.length) return;
          if (fl.dir !== 'in' && fl.dir !== 'out') return;
          list.push({ key: fi + ':' + si + ':' + fl.cell, sheet: s.name, flow: fl, alt: alt[fl.cell] || null });
        });
      });
    });
    function same(a, b) { return a.replace(/\s+/g, '') === b.replace(/\s+/g, ''); }
    var index;   // "출발>도착" → 문구 목록 (방향별)
    function build() {
      index = {};
      list.forEach(function (x) {
        x.flow.other.ids.forEach(function (id) {
          var pair = x.flow.dir === 'in' ? id + '>' + x.flow.owner : x.flow.owner + '>' + id;
          var k = x.flow.dir + '|' + pair;
          (index[k] = index[k] || []).push(x);
        });
      });
    }
    function hit(fl, owner) {
      return fl.other.ids.some(function (id) {
        var pair = fl.dir === 'in' ? id + '>' + owner : owner + '>' + id;
        return (index[(fl.dir === 'in' ? 'out' : 'in') + '|' + pair] || []).some(function (y) { return same(y.flow.material, fl.material) && y.flow.unit === fl.unit && Math.abs(y.flow.amount - fl.amount) < 0.0051; });
      });
    }
    build();
    // 두 설비 사이 세로선 중간에 붙는 유입 문구(합류, merge.js)는 위 설비 옆에 적혀 있어도 아래 설비로 들어가는 것이다.
    // 원래 읽은 설비로는 짝이 맞지 않고 합류로 읽은 설비로는 물질·수치가 같은 짝이 있을 때만 그 설비의 문구로 대조한다
    // (예: 위 설비와 아래 설비 사이로 들어오는 7.36 — 사용자 지적 2026-12-29)
    var moved = 0;
    list.forEach(function (x) {
      if (!x.alt || x.alt.id === x.flow.owner || hit(x.flow, x.flow.owner) || !hit(x.flow, x.alt.id)) return;
      var copy = {};
      Object.keys(x.flow).forEach(function (k) { copy[k] = x.flow[k]; });
      copy.owner = x.alt.id; copy.ownerCell = x.alt.cell;
      x.flow = copy; moved++;
    });
    if (moved) build();
    list.forEach(function (x) {
      var fl = x.flow, cands = [], seen = {};
      fl.other.ids.forEach(function (id) {
        var pair = fl.dir === 'in' ? id + '>' + fl.owner : fl.owner + '>' + id;
        (index[(fl.dir === 'in' ? 'out' : 'in') + '|' + pair] || []).forEach(function (y) {
          if (!seen[y.key]) { seen[y.key] = true; cands.push(y); }
        });
      });
      var sameMat = cands.filter(function (y) { return same(y.flow.material, fl.material); });
      var st = sameMat.some(function (y) { return y.flow.unit === fl.unit && Math.abs(y.flow.amount - fl.amount) < 0.0051; }) ? 'match'
        : sameMat.length ? 'amount' : cands.length ? 'material' : 'none';
      stats[st]++;
      status[x.key] = {
        status: st,
        others: (sameMat.length ? sameMat : cands).slice(0, 6).map(function (y) { return { sheet: y.sheet, cell: y.flow.cell, text: y.flow.text, amount: y.flow.amount }; })
      };
    });
    return { stats: stats, status: status };
  }

  // 엑셀 파일 하나 → { fileName, importedAt, sheets:[...], hiddenSheets:[이름...] }
  // 숨김 시트는 읽지 않는다(담당자 결정 2026-11-23). 15개 파일의 숨김 시트 5개는 보이는 시트의
  // 설비·유량과 연결된 것이 없음을 확인했다. 이름만 기록해 화면에 알려 준다.
  function parseWorkbook(workbook, fileName) {
    return {
      fileName: fileName, importedAt: new Date().toISOString(),
      sheets: workbook.sheets.filter(function (s) { return !s.hidden; }).map(parseSheet),
      hiddenSheets: workbook.sheets.filter(function (s) { return s.hidden; }).map(function (s) { return s.name; })
    };
  }

  /* ---------- 저장 구조 검증 (JSON 불러오기용) ---------- */
  function validate(data) {
    if (!data || !Array.isArray(data.files)) return null;
    var ok = data.files.every(function (f) {
      return f && typeof f.fileName === 'string' && Array.isArray(f.sheets) && f.sheets.every(function (s) {
        return s && typeof s.name === 'string' && Array.isArray(s.blocks) && Array.isArray(s.flows);
      });
    });
    return ok ? { files: data.files } : null;
  }

  KIP.flowsheet = { parseSheet: parseSheet, parseWorkbook: parseWorkbook, parseFlowText: parseFlowText, validate: validate, analyze: analyze, balances: balances, ID_RE: ID_RE };
})(window.KIP = window.KIP || {});
