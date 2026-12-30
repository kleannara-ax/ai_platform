/*
 * server.js — 서버 저장·불러오기와 자동 갱신
 *
 * 데이터는 모두 서버(/kip-api/**)에 있다. 이 파일은
 *   - 서버 데이터를 화면이 쓰는 구조(project.master / flowsheets / changes, KIP.FLOWSHEET_LAYOUT)로 바꾸고,
 *   - 화면이 바꾼 변경 요청을 서버에 저장하고(고칠 때마다 잠깐 뒤 자동 저장),
 *   - 몇 초마다 서버에 "바뀐 것이 있는지" 물어 다른 사람의 수정 내용을 반영한다.
 *
 * 동시에 고칠 때: 변경 요청마다 판 번호(versionNo)가 있다. 내가 받은 뒤 다른 사람이 먼저 저장했으면 서버가 저장을 막고(409),
 * 화면은 알린 뒤 최신 내용을 다시 불러온다. 확정은 확정 설계의 판 번호(designVersion)로 같은 확인을 한다.
 *
 * 로그인: 플랫폼(AiPlatform) 로그인 세션의 토큰을 그대로 쓴다(module-safety 와 같은 방식).
 */
(function (KIP) {
  'use strict';

  var API = '/kip-api';
  var PLATFORM_KEY = 'fireweb_user';
  var POLL_MS = 4000, SAVE_DELAY_MS = 800, CHUNK = 4 * 1024 * 1024;

  var known = { master: null, flowsheet: null, design: 0 };   // 화면이 갖고 있는 데이터의 판 번호
  var versions = {};      // 변경 요청 uid → 서버 판 번호
  var snap = {};          // 변경 요청 uid → 서버에 저장된 내용(비교용 글자)
  var me = { loginId: '', canWrite: false, canImport: false, canDelete: false };
  var busy = false, saveTimer = null, pollTimer = null, loading = false, failed = false;

  /* ---------- 통신 ---------- */

  function token() {
    try { return (JSON.parse(localStorage.getItem(PLATFORM_KEY) || '{}') || {}).token || ''; } catch (e) { return ''; }
  }

  function fail(status, message) { var e = new Error(message); e.status = status; return e; }

  function call(method, path, body, raw) {
    var opt = { method: method, headers: { 'Authorization': 'Bearer ' + token() } };
    if (body instanceof FormData) opt.body = body;
    else if (body !== undefined && body !== null) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    return fetch(API + path, opt).then(function (res) {
      if (raw && res.ok) return res.arrayBuffer();
      return res.text().then(function (text) {
        var json = null;
        try { json = text ? JSON.parse(text) : null; } catch (e) { /* JSON 이 아닌 응답 */ }
        if (!res.ok || (json && json.success === false)) {
          var msg = json && json.message ? json.message : '서버 오류 (' + res.status + ')';
          if (res.status === 401) msg = '로그인이 끝났습니다. 플랫폼에 다시 로그인해 주세요.';
          if (res.status === 403) msg = '이 작업을 할 권한이 없습니다.';
          throw fail(res.status, msg);
        }
        return json ? json.data : null;
      });
    });
  }

  function info(text, bad) {
    var el = document.getElementById('syncInfo');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('bad', !!bad);
  }

  function yn(v) { return v ? 'Y' : 'N'; }
  function isY(v) { return v === 'Y'; }
  function cut(v, n) { v = v === null || v === undefined ? '' : String(v); return v.length > n ? v.slice(0, n) : v; }
  function orNull(v) { return v === undefined || v === null || v === '' ? null : v; }
  function numOrNull(v) { return v === undefined || v === null || v === '' ? null : Number(v); }
  function groupBy(list, key) { var m = {}; (list || []).forEach(function (x) { (m[x[key]] = m[x[key]] || []).push(x); }); return m; }

  /* ---------- 설비 마스터 ---------- */

  // 엑셀 열 제목 ↔ 서버 항목. 순서는 엑셀 열 순서
  var MASTER_FIELDS = [
    ['인허가 관리번호', 'permitNo'], ['사업장ItemNo.', 'itemNo'], ['중분류번호', 'midClassNo'], ['대분류번호', 'mainClassNo'], ['공정분류', 'processClass'],
    ['시설명', 'facilityName'], ['인허가 명칭', 'permitName'], ['인허가 대분류', 'permitMainClass'], ['수질', 'water'], ['비점', 'nonpoint'], ['대기', 'air'],
    ['소음진동', 'noise'], ['토양', 'soil'], ['폐기물', 'waste'], ['일지작성대상', 'logTarget'], ['기록보존대상1', 'recordTarget1'], ['수집방법1', 'collectMethod1'],
    ['기록보존대상2', 'recordTarget2'], ['수집방법2', 'collectMethod2'], ['기록보존대상3', 'recordTarget3'], ['수집방법3', 'collectMethod3'], ['용량', 'capacity'],
    ['용량단위', 'capacityUnit'], ['수량', 'quantity'], ['운전온도(℃)', 'operTemp'], ['운전압력(kPa)', 'operPressure'], ['일일 가동시간(시간/일)', 'dailyHours'],
    ['연간 가동일수(일/년)', 'yearlyDays'], ['용도', 'purpose'], ['폐기물종류', 'wasteKind'], ['폐기물량 (톤/일)', 'wasteAmount'], ['폐기물 이동처', 'wasteDest'],
    ['폐수 종류', 'wwKind'], ['폐수량 (톤/일)', 'wwAmount'], ['폐수 이동처', 'wwDest'], ['P&ID No.', 'pidNo'], ['폐쇄여부', 'closed'], ['서류상 현존', 'existsOnPaper']
  ];

  function masterFromServer(data) {
    if (!data || !data.source) return null;
    return {
      keyColumn: MASTER_FIELDS[0][0],
      columns: MASTER_FIELDS.map(function (f) { return f[0]; }),
      rows: (data.rows || []).map(function (r) { return MASTER_FIELDS.map(function (f) { return r[f[1]] === undefined ? null : r[f[1]]; }); }),
      source: { fileName: data.source.fileName, sheetName: data.source.sheetName, importedAt: data.source.importedAt }
    };
  }

  // 엑셀에서 읽은 마스터를 서버에 올린다. 서버 테이블에 없는 열은 저장되지 않으므로 먼저 알린다.
  function importMaster(m) {
    var index = {}, missing = [], unknown = [];
    m.columns.forEach(function (c, i) { index[c] = i; });
    MASTER_FIELDS.forEach(function (f) { if (index[f[0]] === undefined) missing.push(f[0]); });
    m.columns.forEach(function (c) { if (!MASTER_FIELDS.some(function (f) { return f[0] === c; })) unknown.push(c); });
    if (index[MASTER_FIELDS[0][0]] === undefined) return Promise.reject(new Error('"인허가 관리번호" 열이 없어 저장할 수 없습니다.'));
    if (missing.length || unknown.length) {
      var lines = ['엑셀의 열 구성이 시스템에 등록된 것과 다릅니다.', ''];
      if (unknown.length) lines.push('저장되지 않는 열(시스템에 없는 열): ' + unknown.join(', '));
      if (missing.length) lines.push('엑셀에 없는 열(빈 값으로 저장): ' + missing.join(', '));
      lines.push('', '그래도 저장할까요? 새 열을 저장하려면 시스템 담당자에게 테이블 변경을 요청해야 합니다.');
      if (!window.confirm(lines.join('\n'))) return Promise.resolve(false);
    }
    var keyAt = index[MASTER_FIELDS[0][0]];
    var rows = m.rows.filter(function (r) { return r[keyAt] !== null && r[keyAt] !== undefined && String(r[keyAt]).trim() !== ''; }).map(function (r, i) {
      var o = { sortNo: i + 1 };
      MASTER_FIELDS.forEach(function (f) { var v = index[f[0]] === undefined ? null : r[index[f[0]]]; o[f[1]] = v === null || v === undefined ? null : String(v); });
      return o;
    });
    info('설비 마스터 올리는 중…');
    return call('POST', '/master', { fileName: m.source.fileName, sheetName: m.source.sheetName, rows: rows }).then(function () { return reloadMaster(); }).then(function () { info(''); return true; });
  }

  function reloadMaster() {
    return call('GET', '/master').then(function (data) {
      KIP.app.state.project.master = KIP.master.validate(masterFromServer(data));
      known.master = data && data.source ? data.source.masterImportId : 0;
    });
  }

  /* ---------- 공정도 원본 ---------- */

  // 인쇄영역 안인가. 엑셀에서 인쇄영역 밖(회색 부분)에 적어 둔 것은 여백 메모라 화면과 계산에서 뺀다(사용자 요구 2026-12-21).
  // 저장된 원본 자료는 그대로 두고 화면으로 가져올 때만 거른다. 인쇄영역이 없는 시트(pa 없음)는 모두 쓴다.
  // 엑셀에서 숨긴 행(높이 0)에 적힌 것도 같은 방식으로 화면과 계산에서 뺀다(사용자 결정 2026-12-28). pa.hid = { 행: true }
  function inArea(pa, row, col) { return !pa || (!(pa.hid && pa.hid[row]) && (pa.c2 === undefined || (row >= pa.r1 && row <= pa.r2 && col >= pa.c1 && col <= pa.c2))); }
  function refInArea(pa, ref) {
    var m = /^([A-Z]+)(\d+)/.exec(ref || ''), col = 0, i;
    if (!pa || !m) return true;
    for (i = 0; i < m[1].length; i++) col = col * 26 + m[1].charCodeAt(i) - 64;
    return inArea(pa, Number(m[2]), col - 1);
  }

  function flowsheetsFromServer(d) {
    var sheetsByFile = groupBy(d.sheets, 'fileId'), blocksBySheet = groupBy(d.blocks, 'sheetId'), flowsBySheet = groupBy(d.flows, 'sheetId');
    var linesByBlock = groupBy(d.blockLines, 'blockId'), permitsByBlock = groupBy(d.blockPermits, 'blockId');
    var othersByFlow = groupBy(d.flowOthers, 'flowId'), dashedBySheet = groupBy(d.dashed, 'sheetId'), hidBySheet = groupBy(d.hiddenRows, 'sheetId');
    var files = (d.files || []).map(function (f) {
      var all = (sheetsByFile[f.fileId] || []).slice().sort(function (a, b) { return a.sortNo - b.sortNo; });
      return {
        fileId: f.fileId, fileName: f.fileName, importedAt: f.importedAt,
        hiddenSheets: all.filter(function (s) { return isY(s.hiddenYn); }).map(function (s) { return s.sheetName; }),
        sheets: all.filter(function (s) { return !isY(s.hiddenYn); }).map(function (s) {
          var pa = s.printColTo === null || s.printColTo === undefined || s.printRowTo === null || s.printRowTo === undefined ? null : { c1: s.printColFrom || 0, r1: s.printRowFrom || 1, c2: s.printColTo, r2: s.printRowTo };
          var hidRows = hidBySheet[s.sheetId] || [];
          if (hidRows.length) { pa = pa || {}; pa.hid = {}; hidRows.forEach(function (r) { pa.hid[r.rowNo] = true; }); }
          var sheet = {
            sheetId: s.sheetId, name: s.sheetName, hidden: false, format: s.formatType || 'other',
            blocks: (blocksBySheet[s.sheetId] || []).filter(function (b) { return refInArea(pa, b.cellRef); }).map(function (b) {
              var o = {
                id: b.permitNo, zone: b.zone, cell: b.cellRef,
                lines: (linesByBlock[b.blockId] || []).slice().sort(function (x, y) { return x.lineNo - y.lineNo; }).map(function (l) { return l.lineText || ''; }),
                strike: isY(b.strikeYn), fill: b.fillColor || null
              };
              if (b.note) o.note = b.note;
              var ps = (permitsByBlock[b.blockId] || []).slice().sort(function (x, y) { return x.seqNo - y.seqNo; });
              if (ps.length) o.ids = ps.map(function (p) { return p.permitNo; });
              return o;
            }),
            flows: (flowsBySheet[s.sheetId] || []).filter(function (p) { return refInArea(pa, p.cellRef); }).map(function (p) {
              var o = {
                cell: p.cellRef, text: p.flowText, material: p.material || '', amount: numOrNull(p.amount), unit: p.unit || '', remark: p.remark || '',
                dir: p.dir, method: p.method || '', owner: p.ownerPermitNo || null, ownerCell: p.ownerCellRef || null,
                standby: isY(p.standbyYn), strike: isY(p.strikeYn), color: p.fontColor || null, other: null
              };
              if (isY(p.otherYn)) {
                var os = (othersByFlow[p.flowId] || []).slice().sort(function (x, y) { return x.seqNo - y.seqNo; });
                o.other = {
                  code: p.otherCode || '', name: p.otherName || '', label: p.otherLabel || '', strike: isY(p.otherStrikeYn),
                  ids: os.filter(function (x) { return x.permitNo; }).map(function (x) { return x.permitNo; }),
                  items: os.filter(function (x) { return x.permitNo; }).map(function (x) { return x.itemNo || ''; })
                };
                // 항목 번호가 하나도 없으면 엑셀을 읽었을 때와 같이 빈 목록으로 둔다
                if (!o.other.items.some(function (x) { return x; })) o.other.items = [];
              }
              if (isY(p.closedYn)) o.closed = true;
              if (isY(p.duplicateYn)) o.duplicate = true;
              if (p.inStream) o.inStream = p.inStream;
              if (isY(p.joinsYn)) o.joins = true;
              if (isY(p.passingYn)) o.passing = true;
              if (isY(p.upwardYn)) o.upward = true;
              return o;
            }),
            arrows: s.arrowCount || 0, cellCount: s.cellCount || 0, refCount: s.refCount || 0, closedBoxes: s.closedBoxCount || 0,
            dashed: dashedGroups((dashedBySheet[s.sheetId] || []).filter(function (r) { return r.itemKind === 'range' || refInArea(pa, r.cellRef); }))
          };
          if (s.headerRow !== undefined && s.headerRow !== null) sheet.header = { row: s.headerRow, emit: s.emitCol, prevent: s.preventCol, 'final': s.finalCol };
          sheet._layout = { dh: s.defaultRowHeight, maxCol: s.maxCol, maxRow: s.maxRow, pa: pa };
          if (pa && pa.hid) acrossHidden(sheet, pa.hid);
          return sheet;
        })
      };
    });
    files.sort(function (a, b) { return a.fileName.localeCompare(b.fileName, 'ko', { numeric: true }); });
    return { files: files };
  }

  // 숨긴 행을 건너 아래 설비로 들어가는 유량(사용자 결정 2026-12-28).
  // 위 설비 바로 아래에 적힌 유량 문구와 그 아래 설비 사이가 모두 숨긴 행이면, 엑셀을 읽을 때는 사이가 멀어 방향을 정하지 못한 문구다.
  // 숨긴 행을 빼면 아래 설비 바로 위에 적힌 문구가 되므로 위 설비 → 아래 설비 유량으로 본다. 저장된 원본은 그대로 두고 화면으로 가져올 때만 바꾼다.
  function acrossHidden(sheet, hid) {
    function rowOf(ref) { var m = /(\d+)$/.exec(ref || ''); return m ? Number(m[1]) : 0; }
    sheet.flows.forEach(function (fl) {
      if (fl.dir !== 'unknown' || fl.amount === null || fl.strike || !fl.owner || !fl.ownerCell) return;
      var r = rowOf(fl.cell), up = sheet.blocks.filter(function (b) { return b.cell === fl.ownerCell; })[0], low = null, q;
      if (!up || rowOf(up.cell) >= r) return;
      sheet.blocks.forEach(function (b) { var br = rowOf(b.cell); if (b.zone === up.zone && br > r && (!low || br < rowOf(low.cell))) low = b; });
      if (!low || rowOf(low.cell) - r < 2) return;
      for (q = r + 1; q < rowOf(low.cell); q++) if (!hid[q]) return;
      fl.dir = 'internal'; fl.owner = low.id; fl.ownerCell = low.cell;
      fl.other = { ids: [up.id], items: [], code: '', name: '', label: '' };
      fl.method = '숨긴 행을 건너 아래 설비로 유입 · 출발 설비는 바로 위 설비';
    });
  }

  function dashedGroups(rows) {
    var groups = [];
    rows.slice().sort(function (a, b) { return a.groupNo - b.groupNo || a.seqNo - b.seqNo; }).forEach(function (r) {
      var g = groups[r.groupNo] = groups[r.groupNo] || { ranges: [], blocks: [], texts: [] };
      if (r.itemKind === 'range') g.ranges.push(r.cellRef);
      else if (r.itemKind === 'block') g.blocks.push({ id: r.permitNo || '', cell: r.cellRef });
      else g.texts.push({ cell: r.cellRef, text: r.nearText || '', amount: isY(r.amountYn), strike: isY(r.strikeYn) });
    });
    return groups.filter(Boolean);
  }

  // 서버 배치 → 화면 배치(KIP.FLOWSHEET_LAYOUT 의 한 칸). 구조는 xlsx-reader.js 의 parseLayout 참고
  function layoutFromServer(l, sheet) {
    var cw = [], rh = {}, st = [], rows = {}, pa = sheet._layout.pa || null;
    var area = pa && pa.c2 !== undefined;       // 인쇄영역이 있는가(pa 에 숨긴 행만 든 시트도 있다)
    var maxCol = area ? Math.min(sheet._layout.maxCol, pa.c2) : sheet._layout.maxCol, maxRow = area ? Math.min(sheet._layout.maxRow, pa.r2) : sheet._layout.maxRow;
    l.cols.forEach(function (c) { cw[c[0]] = c[1]; });
    for (var i = 0; i < cw.length; i++) if (cw[i] === undefined) cw[i] = 0;
    l.rows.forEach(function (r) { rh[r[0]] = r[1]; });
    l.styles.forEach(function (s) {
      var o = { a: s.align || '', b: s.borderMask || 0, c: s.fontColor || null, f: s.fillColor || null, k: isY(s.strikeYn) ? 1 : 0, w: isY(s.boldYn) ? 1 : 0, z: s.fontSizePx };
      if (isY(s.shrinkYn)) o.h = 1;
      st[s.styleNo] = o;
    });
    // 인쇄영역 밖의 칸·글자·선은 그리지 않는다. 옆 칸과 묶인 줄(테두리가 위아래뿐)은 인쇄영역 끝에서 자른다
    l.cellRuns.forEach(function (r) {
      var a = r[1], b = r[2];
      if (area) { if (r[0] < pa.r1 || r[0] > pa.r2 || b < pa.c1 || a > pa.c2) return; a = Math.max(a, pa.c1); b = Math.min(b, pa.c2); }
      (rows[r[0]] = rows[r[0]] || []).push([a, b, r[3]]);
    });
    if (area) cw = cw.slice(0, maxCol + 2);
    var out = {
      cw: cw, dh: sheet._layout.dh, rh: rh, maxRow: maxRow, maxCol: maxCol, st: st, rows: rows,
      tx: l.texts.filter(function (t) {
        if (pa && pa.hid && pa.hid[t.rowNo]) { for (var q = t.rowNo; q < t.rowNo + (t.rowSpan || 1); q++) if (!pa.hid[q]) return inArea({ c1: pa.c1, r1: pa.r1, c2: pa.c2, r2: pa.r2 }, t.rowNo, t.colNo); }       // 병합 칸이 보이는 행까지 걸치면 남긴다
        return inArea(pa, t.rowNo, t.colNo);
      }).map(function (t) { return [t.rowNo, t.colNo, t.cellText, t.styleNo, t.colSpan, t.rowSpan]; }),
      // 선의 끝점은 "행·열 + 그 칸 안에서의 위치" 라서, 인쇄영역 마지막 행·열의 바깥 테두리(다음 칸의 위치 0)까지가 영역 안이다
      cn: l.connectors.filter(function (c) {
        if (c[8] & 64) return false;        // 교차 구간의 반원은 ar 에 따로 둔다
        function inside(col, colOff, row, rowOff) {
          return row >= pa.r1 && (row <= pa.r2 || (row === pa.r2 + 1 && !rowOff)) && col >= pa.c1 && (col <= pa.c2 || (col === pa.c2 + 1 && !colOff));
        }
        return !area || inside(c[0], c[1], c[2], c[3]) || inside(c[4], c[5], c[6], c[7]);
      }),
      refs: l.refBoxes.filter(function (r) { return inArea(pa, r.rowFrom, r.colNo); }).map(function (r) { return [r.side, r.colNo, r.rowFrom, r.rowTo]; })
    };
    // 엑셀 내려받기에서 올린 파일이 같은 판인지 견줄 때는 인쇄영역·숨긴 행으로 걸러 내기 전의 것을 쓴다
    out.ar = l.connectors.filter(function (c) { return (c[8] & 64) && inArea(pa, c[2], c[0]); });
    out.all = { cn: l.connectors.filter(function (c) { return !(c[8] & 64); }), tx: l.texts.map(function (t) { return [t.rowNo, t.colNo, t.cellText]; }) };
    if (sheet.header) out.header = sheet.header;
    return out;
  }

  // 공정도 원본(배치 제외)을 받아 화면 데이터에 넣는다. 반환: Promise<{files}>
  function loadFlowsheetData() {
    return call('GET', '/flowsheets').then(function (d) {
      var fs = flowsheetsFromServer(d);
      KIP.app.state.project.flowsheets = fs.files.length ? fs : null;
      known.flowsheet = d.flowsheetVersion;
      KIP.FLOWSHEET_LAYOUT = {};
      return fs;
    });
  }

  // 배치는 양이 많아 파일별로 따로 받는다. 다 받기 전에도 화면은 쓸 수 있다(시트 그림만 나중에 나온다).
  function loadLayouts(fs) {
    var reread = false;
    return Promise.all(fs.files.map(function (f) {
      return call('GET', '/flowsheets/files/' + f.fileId + '/layouts').then(function (list) {
        var byId = {};
        list.forEach(function (l) { byId[l.sheetId] = l; });
        f.sheets.forEach(function (s) {
          if (!byId[s.sheetId]) return;
          var L = KIP.FLOWSHEET_LAYOUT[f.fileName + '|' + s.name] = layoutFromServer(byId[s.sheetId], s);
          if (byLines(s, L)) reread = true;
        });
      });
    })).then(function () {
      // 선 모양으로 다시 읽은 유량이 있으면 화면이 계산을 새로 하도록 묶음을 새로 만든다(시트·유량은 같은 것을 가리킨다)
      var pr = KIP.app.state.project;
      if (reread && pr.flowsheets === fs) pr.flowsheets = { files: fs.files };
    });
  }

  // 선 모양으로 유량의 출발·도착 설비를 다시 읽는다(사용자 확인 2026-12-28, 예: P-02-01(TOP) I219·O236).
  // 저장된 원본은 그대로 두고 화면으로 가져올 때만 바꾼다. 톤 단위 유량만 본다. 반환: 바꾼 것이 있는가
  //  1) 꺾여 들어가는 화살표: 위 설비 아래로 내려온 세로선에서 옆으로 꺾여 다른 설비의 왼쪽 옆면을 가리키는 화살표가 있고,
  //     꺾이는 자리 옆에 방향을 정하지 못한 유량 문구가 있으면 위 설비 → 화살표가 가리키는 설비의 유량이다.
  //  2) 바로 위 설비: 아래 설비 머리로 내려오는 화살표 중 문구에 가장 가까운 것이 어떤 설비의 바닥에서 곧게 내려온 것이면
  //     그 설비가 출발 설비다(그 선을 가로지르는 다른 선을 따라가 더 위의 설비를 출발 설비로 읽은 것을 바로잡는다).
  //  3) 위로 가는 화살표(사용자 확인 2026-12-29, 예: P-02-06(APPROACH) N242): 위·아래 두 설비 사이의 세로선 중 문구에 가장 가까운 것의
  //     화살표 머리가 위쪽에만 있으면 아래 설비 → 위 설비의 유량이다(아래 설비로 유입으로 읽은 것을 뒤집는다).
  //  4) 양쪽 머리 화살표(사용자 확인 2026-12-29, 예: P-02-06(APPROACH) P50·S58): 위·아래 두 설비 사이의 세로선 하나에 머리가 위·아래 모두 있고
  //     그 옆에 유량 문구가 둘이면, 위쪽 머리 옆(위에 적힌) 문구는 아래 설비 → 위 설비, 아래쪽 머리 옆 문구는 위 설비 → 아래 설비다.
  //     문구가 하나뿐이면 어느 방향인지 알 수 없어 그대로 둔다.
  function byLines(sheet, L) {
    var hdr = sheet.header || L.header, changed = false;
    if (!hdr || !L.cn || !KIP.sheetEditor) return false;
    function cellOf(ref) { var m = /^([A-Z]+)(\d+)/.exec(ref || ''), c = 0, i; if (!m) return null; for (i = 0; i < m[1].length; i++) c = c * 26 + m[1].charCodeAt(i) - 64; return { r: Number(m[2]), c: c - 1 }; }
    function ton(u) { u = String(u || '').toLowerCase(); return u === '톤/일' || u === 'ton/일' || u === '/일'; }
    function rh(r) { return L.rh[r] === undefined ? L.dh : L.rh[r]; }
    var todo = sheet.flows.filter(function (fl) {
      if (fl.strike || fl.closed || fl.duplicate || fl.amount === null || !fl.owner || !ton(fl.unit)) return false;
      return fl.dir === 'unknown' || (fl.dir === 'internal' && !fl.passing && !fl.upward && fl.other && fl.other.ids.length);
    });
    if (!todo.length) return false;
    var boxes = sheet.blocks.filter(function (b) { return b.zone === 'emit' || b.zone === 'prevent'; }).map(function (b) {
      var x = KIP.sheetEditor.blockBox(L, hdr, b);
      return { b: b, top: x.top, bottom: x.bottom, left: x.left, outer: x.outer };
    });
    // 선: 행은 "행 번호 + 그 행 안에서의 위치(0~1)" 로 본다
    var V = [], H = [];
    L.cn.forEach(function (c) {
      var f = c[8], ya = c[2] + (rh(c[2]) ? c[3] / rh(c[2]) : 0), yb = c[6] + (rh(c[6]) ? c[7] / rh(c[6]) : 0);
      var s = { c: f & 8 ? c[4] : c[0], y: f & 16 ? yb : ya }, e = { c: f & 8 ? c[0] : c[4], y: f & 16 ? ya : yb };
      var l = { minC: Math.min(c[0], c[4]), maxC: Math.max(c[0], c[4]), top: Math.min(ya, yb), bot: Math.max(ya, yb) };
      l.headBottom = !!((f & 2) && e.y >= s.y) || !!((f & 1) && s.y > e.y);
      l.headTop = !!((f & 2) && e.y < s.y) || !!((f & 1) && s.y < e.y);
      l.headRight = !!((f & 2) && e.c >= s.c) || !!((f & 1) && s.c > e.c);
      if (l.maxC === l.minC && l.bot - l.top > 0.5) V.push(l);
      else if (l.bot - l.top < 0.3 && l.maxC > l.minC) H.push(l);
    });
    function above(v) {       // 이 세로선이 바닥에서 시작하는 설비
      var hit = null;
      boxes.forEach(function (x) { if (Math.abs(v.top - (x.bottom + 1)) <= 0.6 && v.minC >= x.left && v.minC <= x.outer + 1) hit = x; });
      return hit;
    }
    function set(fl, from, to, how) {
      fl.dir = 'internal'; fl.owner = to.b.id; fl.ownerCell = to.b.cell;
      fl.other = { ids: [from.b.id], items: [], code: '', name: '', label: '' };
      fl.method = how; changed = true;
    }
    // 4) 양쪽 머리 화살표
    var both = [];
    V.forEach(function (v) {
      if (!v.headTop || !v.headBottom) return;
      var up = above(v), down = boxes.filter(function (x) { return Math.abs(v.bot - x.top) <= 1.01 && v.minC >= x.left - 1 && v.minC <= x.outer + 1; })[0];
      if (!up || !down || up === down) return;
      var near = todo.filter(function (fl) {
        var q = cellOf(fl.cell);
        if (!q || q.r < v.top - 1.5 || q.r > v.bot + 0.5 || Math.abs(q.c - v.minC) > 4) return false;
        if (fl.owner !== up.b.id && fl.owner !== down.b.id) return false;
        return fl.dir === 'unknown' || fl.other.ids[0] === up.b.id || fl.other.ids[0] === down.b.id;
      }).sort(function (a, b) { return cellOf(a.cell).r - cellOf(b.cell).r; });
      if (near.length !== 2 || cellOf(near[0].cell).r === cellOf(near[1].cell).r) return;
      set(near[0], down, up, '양쪽 머리 화살표 · 위쪽 머리 옆 문구 · 아래 설비 → 위 설비');
      set(near[1], up, down, '양쪽 머리 화살표 · 아래쪽 머리 옆 문구 · 위 설비 → 아래 설비');
      both.push(near[0], near[1]);
    });
    todo.forEach(function (fl) {
      var q = cellOf(fl.cell);
      if (!q || both.indexOf(fl) >= 0) return;
      if (fl.dir === 'unknown') {
        var S = null, D = null;
        H.forEach(function (h) {
          if (S || !h.headRight || h.top < q.r - 0.2 || h.top > q.r + 1.2 || q.c > h.maxC || q.c < h.minC - 8) return;
          var d = boxes.filter(function (x) { return Math.abs(h.maxC - x.left) <= 1 && h.top >= x.top && h.top <= x.bottom + 1; })[0];
          var v = d && V.filter(function (v) { return v.minC === h.minC && h.top >= v.top - 0.3 && h.top <= v.bot + 0.3 && !v.headTop; }).sort(function (a, b) { return a.top - b.top; })[0];
          var s = v && above(v);
          if (s && s !== d) { S = s; D = d; }
        });
        if (S) set(fl, S, D, '꺾여 들어가는 화살표 · 출발 설비는 세로선 윗끝의 설비');
        return;
      }
      var dest = boxes.filter(function (x) { return x.b.cell === fl.ownerCell; })[0], best = null;
      if (!dest) return;
      V.forEach(function (v) {
        if (!(v.headBottom || v.headTop) || Math.abs(v.bot - dest.top) > 1.01 || v.minC < dest.left - 1 || v.minC > dest.outer + 1) return;
        if (q.r < v.top - 1.5 || q.r > v.bot + 0.5) return;
        var dd = Math.abs(v.minC - q.c);
        if (!best || dd < best.d) best = { v: v, d: dd };
      });
      var src = best && best.d <= 3 && above(best.v);
      if (src && src !== dest && best.v.headTop && !best.v.headBottom) { set(fl, dest, src, '위 설비로 유입 · 화살표 머리가 위쪽 · 출발 설비는 바로 아래 설비'); return; }
      if (src && src !== dest && best.v.headBottom && src.b.id !== fl.other.ids[0]) set(fl, src, dest, '아래 설비로 유입 · 출발 설비는 화살표가 시작하는 바로 위 설비');
    });
    return changed;
  }

  function reloadFlowsheets() { return loadFlowsheetData().then(loadLayouts); }

  function sheetBody(s, layout, sortNo) {
    var h = s.header || null, L = layout || null;
    var body = {
      sheetName: s.name, sortNo: sortNo, hiddenYn: 'N', formatType: s.format || null,
      headerRow: h ? h.row : null, emitCol: h ? h.emit : null, preventCol: h ? h.prevent : null, finalCol: h ? h['final'] : null,
      cellCount: s.cellCount || 0, refCount: s.refCount || 0, arrowCount: s.arrows || 0, closedBoxCount: typeof s.closedBoxes === 'number' ? s.closedBoxes : 0,
      defaultRowHeight: L ? L.dh : null, maxCol: L ? L.maxCol : null, maxRow: L ? L.maxRow : null,
      printColFrom: L && L.pa ? L.pa.c1 : null, printRowFrom: L && L.pa ? L.pa.r1 : null, printColTo: L && L.pa ? L.pa.c2 : null, printRowTo: L && L.pa ? L.pa.r2 : null,
      blocks: s.blocks.map(function (b) {
        return { permitNo: b.id, zone: b.zone, cellRef: b.cell, strikeYn: yn(b.strike), fillColor: orNull(b.fill), note: orNull(b.note), lines: (b.lines || []).map(function (x) { return cut(x, 300); }), permits: b.ids || [] };
      }),
      flows: s.flows.map(function (p) {
        var o = p.other || null, others = [];
        if (o) (o.ids || []).forEach(function (id, i) { others.push({ seqNo: i + 1, permitNo: id, itemNo: orNull((o.items || [])[i]) }); });
        return {
          cellRef: p.cell, flowText: cut(p.text, 300), material: orNull(p.material), amount: numOrNull(p.amount), unit: orNull(p.unit), remark: orNull(cut(p.remark, 300)),
          dir: p.dir, method: orNull(p.method), ownerPermitNo: orNull(p.owner), ownerCellRef: orNull(p.ownerCell),
          standbyYn: yn(p.standby), strikeYn: yn(p.strike), fontColor: orNull(p.color), closedYn: yn(p.closed), duplicateYn: yn(p.duplicate),
          inStream: orNull(p.inStream), joinsYn: yn(p.joins), passingYn: yn(p.passing), upwardYn: yn(p.upward),
          otherYn: yn(o), otherCode: o ? orNull(o.code) : null, otherName: o ? orNull(o.name) : null, otherLabel: o ? orNull(o.label) : null, otherStrikeYn: yn(o && o.strike),
          others: others
        };
      }),
      dashed: [], cols: [], rows: [], styles: [], cellRuns: [], texts: [], connectors: [], refBoxes: []
    };
    (Array.isArray(s.dashed) ? s.dashed : []).forEach(function (g, gi) {
      var seq = 1;
      (g.ranges || []).forEach(function (r) { body.dashed.push({ groupNo: gi, seqNo: seq++, itemKind: 'range', cellRef: r, amountYn: 'N', strikeYn: 'N' }); });
      (g.blocks || []).forEach(function (b) { body.dashed.push({ groupNo: gi, seqNo: seq++, itemKind: 'block', cellRef: b.cell, permitNo: orNull(b.id), amountYn: 'N', strikeYn: 'N' }); });
      (g.texts || []).forEach(function (t) { body.dashed.push({ groupNo: gi, seqNo: seq++, itemKind: 'text', cellRef: t.cell, nearText: cut(t.text, 300), amountYn: yn(t.amount), strikeYn: yn(t.strike) }); });
    });
    (s.refs || []).forEach(function (r) { body.refBoxes.push({ side: r[0], colNo: r[1], rowFrom: r[2], rowTo: r[3] }); });
    if (!L) return body;
    L.cw.forEach(function (w, i) { body.cols.push({ colNo: i, widthPx: w }); });
    Object.keys(L.rh).forEach(function (r) { body.rows.push({ rowNo: Number(r), heightPx: L.rh[r] }); });
    L.st.forEach(function (x, i) {
      body.styles.push({ styleNo: i, fillColor: orNull(x.f), borderMask: x.b || 0, fontSizePx: x.z, boldYn: yn(x.w), align: orNull(x.a), strikeYn: yn(x.k), fontColor: orNull(x.c), shrinkYn: yn(x.h) });
    });
    Object.keys(L.rows).forEach(function (r) { L.rows[r].forEach(function (run) { body.cellRuns.push({ rowNo: Number(r), colFrom: run[0], colTo: run[1], styleNo: run[2] }); }); });
    L.tx.forEach(function (t) { body.texts.push({ rowNo: t[0], colNo: t[1], cellText: cut(t[2], 2000), styleNo: t[3], colSpan: t[4], rowSpan: t[5] }); });
    L.cn.forEach(function (c, i) {
      body.connectors.push({
        seqNo: i, fromCol: c[0], fromColOff: c[1], fromRow: c[2], fromRowOff: c[3], toCol: c[4], toColOff: c[5], toRow: c[6], toRowOff: c[7],
        arrowStartYn: yn(c[8] & 1), arrowEndYn: yn(c[8] & 2), dashedYn: yn(c[8] & 4), flipHYn: yn(c[8] & 8), flipVYn: yn(c[8] & 16), bentYn: yn(c[8] & 32), arcYn: 'N'
      });
    });
    (L.ar || []).forEach(function (c, i) {
      body.connectors.push({
        seqNo: L.cn.length + i, fromCol: c[0], fromColOff: c[1], fromRow: c[2], fromRowOff: c[3], toCol: c[4], toColOff: c[5], toRow: c[6], toRowOff: c[7],
        arrowStartYn: 'N', arrowEndYn: 'N', dashedYn: 'N', flipHYn: 'N', flipVYn: 'N', bentYn: 'N', arcYn: 'Y'
      });
    });
    return body;
  }

  /*
   * 엑셀에서 읽은 공정도 파일들을 서버에 올린다.
   * items: [{ parsed: KIP.flowsheet.parseWorkbook 결과, layouts: { 시트 이름: 배치 }, file: 원본 File }]
   * 파일마다 ① 등록 → ② 시트별 저장 → ③ 원본 엑셀을 조각으로 올리기. ③이 끝나야 다른 사람 화면에 나타난다.
   */
  function importFlowsheets(items) {
    var chain = Promise.resolve(), done = 0;
    items.forEach(function (it) {
      chain = chain.then(function () {
        var p = it.parsed, label = '공정도 올리는 중 ' + (done + 1) + '/' + items.length + ' — ' + p.fileName;
        info(label);
        return call('POST', '/flowsheets/files', { fileName: p.fileName, hiddenSheets: p.hiddenSheets || [] }).then(function (file) {
          var c = Promise.resolve();
          p.sheets.forEach(function (s, i) {
            c = c.then(function () {
              info(label + ' (시트 ' + (i + 1) + '/' + p.sheets.length + ')');
              return call('POST', '/flowsheets/files/' + file.fileId + '/sheets', sheetBody(s, it.layouts[s.name], i + 1));
            });
          });
          var total = Math.max(1, Math.ceil(it.file.size / CHUNK));
          for (var k = 0; k < total; k++) {
            (function (k) {
              c = c.then(function () {
                info(label + ' (원본 파일 ' + (k + 1) + '/' + total + ')');
                var fd = new FormData();
                fd.append('chunk', it.file.slice(k * CHUNK, (k + 1) * CHUNK), 'chunk');
                return call('POST', '/flowsheets/files/' + file.fileId + '/original-chunks?index=' + k + '&total=' + total, fd);
              });
            })(k);
          }
          return c;
        }).then(function () { done++; });
      });
    });
    return chain.then(function () { info('공정도 다시 불러오는 중…'); return reloadFlowsheets(); }).then(function () { info(''); KIP.app.render(); });
  }

  // 서버가 보관한 원본 엑셀 (엑셀 내려받기용)
  function fetchOriginal(fileName) {
    var fs = KIP.app.state.project.flowsheets;
    var f = fs && fs.files.filter(function (x) { return x.fileName === fileName; })[0];
    if (!f) return Promise.reject(new Error('시스템에 등록된 파일을 찾지 못했습니다: ' + fileName));
    return call('GET', '/flowsheets/files/' + f.fileId + '/original', null, true);
  }

  /* ---------- 변경 요청·확정 설계: 서버 → 화면 ---------- */

  function equipmentFromServer(e) {
    var codes = {};
    if (e.wwCode) codes.ww = e.wwCode;
    if (e.wasteCode) codes['폐기물'] = e.wasteCode;
    if (e.noiseCode) codes['소음진동'] = e.noiseCode;
    if (e.airCode) codes['대기'] = e.airCode;
    return {
      id: e.permitNo || '', name: e.facilityName || '', permitName: e.permitName || '', itemNo: e.itemNo || '????', capacity: e.capacity || '', count: e.countText || '',
      limit: numOrNull(e.inflowLimit), sheetName: e.sheetName || '',
      place: e.placeSheet ? { file: e.placeFile || '', sheet: e.placeSheet, after: e.placeAfter || '', zone: e.placeZone || '' } : null,
      color: e.boxColor || '', extras: [e.extraKind1, e.extraKind2].filter(Boolean), codes: codes, ww: e.wwYn !== 'N'
    };
  }
  function pipeFromServer(p) {
    var text = {};
    if (p.boxTextSheet !== undefined && p.boxTextSheet !== null) text.sheet = p.boxTextSheet;
    if (p.boxTextItemNo !== undefined && p.boxTextItemNo !== null) text.itemNo = p.boxTextItemNo;
    if (p.boxTextPurpose !== undefined && p.boxTextPurpose !== null) text.purpose = p.boxTextPurpose;
    return {
      from: p.fromPermitNo || '', to: p.toPermitNo || '', fromLabel: p.fromLabel || '', toLabel: p.toLabel || '', material: p.material || '', amount: numOrNull(p.amount),
      box: p.boxEquipmentNo ? { eq: p.boxEquipmentNo, side: p.boxSide === 'out' ? 'out' : 'in', row: numOrNull(p.boxRow), lane: p.boxLane || 'main', text: text } : null,
      via: p.viaText || '', labelCell: p.labelCell || ''
    };
  }

  function changesFromServer(d) {
    var uidById = {}, meta = {};
    var requests = (d.requests || []).map(function (x) {
      var r = x.request, replacesByPipe = groupBy(x.pipeReplaces, 'requestPipeId');
      uidById[r.requestId] = r.requestUid;
      // 배치 대기(엑셀로 올린 뒤 아직 놓지 않은 것)는 따로 모은다
      function rowsOf(list, waiting) { return (list || []).filter(function (y) { return isY(y.waitingYn) === waiting; }).sort(function (a, b) { return a.seqNo - b.seqNo; }); }
      function requestPipe(p) {
        var o = pipeFromServer(p);
        o.uid = p.pipeUid;
        o.replaces = (replacesByPipe[p.requestPipeId] || []).map(function (y) { return { pipe: y.targetPipeKey, amount: numOrNull(y.amount), toStandby: isY(y.toStandbyYn) }; });
        return o;
      }
      meta[r.requestUid] = { versionNo: r.versionNo, createdBy: r.createdBy || '', updatedBy: r.updatedBy || r.createdBy || '', confirmedBy: r.confirmedBy || '' };
      var q = {
        uid: r.requestUid, title: r.title || '', status: r.status === 'confirmed' ? 'confirmed' : r.status === 'scenario' ? 'scenario' : 'draft',
        scenarioNo: r.scenarioNo === undefined ? null : r.scenarioNo, sourceUid: r.sourceUid || '',
        createdAt: r.createdAt || '', updatedAt: r.updatedAt || r.createdAt || '', confirmedAt: r.confirmedAt || '',
        autoRatio: isY(r.autoRatioYn), autoAsked: isY(r.autoAskedYn),
        addEquipment: rowsOf(x.equipment, false).map(equipmentFromServer), waitEquipment: rowsOf(x.equipment, true).map(equipmentFromServer),
        removeEquipment: [], removePipes: [],
        addPipes: rowsOf(x.pipes, false).map(requestPipe), waitPipes: rowsOf(x.pipes, true).map(requestPipe),
        fixed: {}, standby: {}, keep: {}, editEquipment: {}, noBalance: {}, summary: null,
        memos: (x.memos || []).slice().sort(function (a, b) { return a.seqNo - b.seqNo; }).map(function (m) { return { uid: m.memoUid, file: m.fileName, sheet: m.sheetName, cell: m.cellRef, text: m.memoText, eq: m.permitNo || '' }; }),
        scope: (x.scopeEquipment || []).slice().sort(function (a, b) { return a.seqNo - b.seqNo; }).map(function (y) { return y.permitNo; })
      };
      (x.pipeSettings || []).forEach(function (s) {
        if (s.fixedAmount !== undefined && s.fixedAmount !== null) q.fixed[s.pipeKey] = Number(s.fixedAmount);
        if (s.standbyYn === 'Y' || s.standbyYn === 'N') q.standby[s.pipeKey] = isY(s.standbyYn);
      });
      (x.equipmentSettings || []).forEach(function (s) {
        if (isY(s.keepInYn) || isY(s.keepOutYn)) q.keep[s.permitNo] = { 'in': isY(s.keepInYn), out: isY(s.keepOutYn) };
        var ed = {};
        if (s.editName !== undefined && s.editName !== null) ed.name = s.editName;
        if (s.editItemNo !== undefined && s.editItemNo !== null) ed.itemNo = s.editItemNo;
        if (s.editCapacity !== undefined && s.editCapacity !== null) ed.capacity = s.editCapacity;
        if (s.editCount !== undefined && s.editCount !== null) ed.count = s.editCount;
        CODE_EDITS.forEach(function (c) { if (s[c[1]] !== undefined && s[c[1]] !== null) ed[c[0]] = s[c[1]]; });
        moveFromServer(s, ed);
        if (Object.keys(ed).length) q.editEquipment[s.permitNo] = ed;
        // 물질수지 미계산 지정(Y) · 해제(C), 설비 폐쇄(Y)
        if (s.noBalanceYn === 'Y') q.noBalance[s.permitNo] = true; else if (s.noBalanceYn === 'C') q.noBalance[s.permitNo] = false;
        if (isY(s.closeYn)) q.removeEquipment.push(s.permitNo);
      });
      if (q.status === 'confirmed') {
        q.summary = {
          rows: (x.resultRows || []).slice().sort(function (a, b) { return a.seqNo - b.seqNo; }).map(function (w) {
            return { key: w.pipeKey, name: w.pipeName, old: numOrNull(w.oldAmount), now: numOrNull(w.newAmount), diff: numOrNull(w.diffAmount), rules: w.ruleText || '' };
          }),
          checks: (x.resultChecks || []).slice().sort(function (a, b) { return a.seqNo - b.seqNo; }).map(function (c) { return c.checkText; })
        };
      }
      return q;
    });
    var g = d.design || {}, design = { amounts: {}, removedPipes: {}, standby: {}, pipes: [], equipment: [], removedEquipment: {}, equipmentEdits: {}, noBalance: {} };
    (g.amounts || []).forEach(function (a) {
      if (a.amount !== undefined && a.amount !== null) design.amounts[a.pipeKey] = Number(a.amount);
      if (a.standbyYn === 'Y' || a.standbyYn === 'N') design.standby[a.pipeKey] = isY(a.standbyYn);
    });
    (g.pipes || []).forEach(function (p) { var o = pipeFromServer(p); o.key = p.pipeKey; o.request = uidById[p.requestId] || ''; design.pipes.push(o); });
    (g.equipment || []).forEach(function (e) { var o = equipmentFromServer(e); o.request = uidById[e.requestId] || ''; design.equipment.push(o); });
    (g.edits || []).forEach(function (e) {
      var ed = {};
      if (e.editName !== undefined && e.editName !== null) ed.name = e.editName;
      if (e.editItemNo !== undefined && e.editItemNo !== null) ed.itemNo = e.editItemNo;
      if (e.editCapacity !== undefined && e.editCapacity !== null) ed.capacity = e.editCapacity;
      if (e.editCount !== undefined && e.editCount !== null) ed.count = e.editCount;
      CODE_EDITS.forEach(function (c) { if (e[c[1]] !== undefined && e[c[1]] !== null) ed[c[0]] = e[c[1]]; });
      moveFromServer(e, ed);
      if (Object.keys(ed).length) design.equipmentEdits[e.permitNo] = ed;
      if (isY(e.noBalanceYn)) design.noBalance[e.permitNo] = true;
      if (isY(e.closedYn)) design.removedEquipment[e.permitNo] = true;
    });
    return { changes: KIP.changes.validate({ requests: requests, design: design }), meta: meta };
  }

  /* ---------- 변경 요청·확정 설계: 화면 → 서버 ---------- */

  function equipmentBody(e) {
    var c = e.codes || {}, x = e.extras || [], p = e.place || null;
    return {
      permitNo: orNull(cut(e.id, 30)), facilityName: orNull(cut(e.name, 200)), permitName: orNull(cut(e.permitName, 200)), itemNo: orNull(cut(e.itemNo, 50)),
      capacity: orNull(cut(e.capacity, 50)), countText: orNull(cut(e.count, 20)), inflowLimit: numOrNull(e.limit), sheetName: orNull(cut(e.sheetName, 100)),
      placeFile: p ? orNull(p.file) : null, placeSheet: p ? orNull(p.sheet) : null, placeAfter: p ? orNull(p.after) : null, placeZone: p ? orNull(p.zone) : null,
      boxColor: orNull(e.color), extraKind1: orNull(x[0]), extraKind2: orNull(x[1]), wwYn: e.ww === false ? 'N' : 'Y',
      wwCode: orNull(cut(c.ww, 30)), wasteCode: orNull(cut(c['폐기물'], 30)), noiseCode: orNull(cut(c['소음진동'], 30)), airCode: orNull(cut(c['대기'], 30))
    };
  }
  function pipeBody(p) {
    var b = p.box || null, t = b && b.text ? b.text : {};
    return {
      fromPermitNo: orNull(cut(p.from, 30)), toPermitNo: orNull(cut(p.to, 30)), fromLabel: orNull(cut(p.fromLabel, 200)), toLabel: orNull(cut(p.toLabel, 200)),
      material: orNull(cut(p.material, 100)), amount: numOrNull(p.amount), viaText: orNull(cut(p.via, 100)), labelCell: orNull(cut(p.labelCell, 150)),
      boxEquipmentNo: b ? orNull(b.eq) : null, boxSide: b ? b.side : null, boxRow: b ? numOrNull(b.row) : null, boxLane: b ? orNull(b.lane) : null,
      boxTextSheet: t.sheet === undefined ? null : cut(t.sheet, 100), boxTextItemNo: t.itemNo === undefined ? null : cut(t.itemNo, 100), boxTextPurpose: t.purpose === undefined ? null : cut(t.purpose, 200)
    };
  }

  // 변경 요청 한 건의 저장 내용 (판 번호 제외 — 비교에 쓴다)
  function requestBody(r) {
    var settingKeys = {}, eqKeys = {};
    Object.keys(r.fixed || {}).forEach(function (k) { settingKeys[k] = true; });
    Object.keys(r.standby || {}).forEach(function (k) { settingKeys[k] = true; });
    Object.keys(r.keep || {}).forEach(function (k) { eqKeys[k] = true; });
    Object.keys(r.editEquipment || {}).forEach(function (k) { eqKeys[k] = true; });
    Object.keys(r.noBalance || {}).forEach(function (k) { eqKeys[k] = true; });
    (r.removeEquipment || []).forEach(function (k) { eqKeys[k] = true; });
    var s = r.summary || null;
    return {
      requestUid: r.uid, title: cut(r.title, 200), status: r.status, scenarioNo: r.scenarioNo === undefined ? null : r.scenarioNo, sourceUid: orNull(r.sourceUid), autoRatioYn: yn(r.autoRatio), autoAskedYn: yn(r.autoAsked),
      equipment: (r.addEquipment || []).concat(r.waitEquipment || []).map(function (e, i) { var o = equipmentBody(e); o.seqNo = i + 1; o.waitingYn = yn(i >= (r.addEquipment || []).length); return o; }),
      pipes: (r.addPipes || []).concat(r.waitPipes || []).map(function (p, i) {
        var o = pipeBody(p);
        o.seqNo = i + 1; o.pipeUid = p.uid; o.waitingYn = yn(i >= (r.addPipes || []).length);
        o.replaces = (p.replaces || []).filter(function (x) { return x.pipe; }).map(function (x) { return { targetPipeKey: x.pipe, amount: numOrNull(x.amount), toStandbyYn: yn(x.toStandby) }; });
        return o;
      }),
      pipeSettings: Object.keys(settingKeys).sort().map(function (k) {
        return { pipeKey: k, fixedAmount: r.fixed && r.fixed[k] !== undefined ? numOrNull(r.fixed[k]) : null, standbyYn: r.standby && r.standby[k] !== undefined ? yn(r.standby[k]) : null };
      }),
      equipmentSettings: Object.keys(eqKeys).sort().map(function (k) {
        var keep = (r.keep || {})[k] || {}, ed = (r.editEquipment || {})[k] || {};
        return codeEdits(ed, {
          permitNo: k, keepInYn: yn(keep['in']), keepOutYn: yn(keep.out),
          editName: ed.name === undefined ? null : cut(ed.name, 200), editItemNo: ed.itemNo === undefined ? null : cut(ed.itemNo, 50),
          editCapacity: ed.capacity === undefined ? null : cut(ed.capacity, 50), editCount: ed.count === undefined ? null : cut(ed.count, 20),
          noBalanceYn: (r.noBalance || {})[k] === true ? 'Y' : (r.noBalance || {})[k] === false ? 'C' : 'N', closeYn: yn((r.removeEquipment || []).indexOf(k) !== -1)
        });
      }),
      scopeEquipment: (r.scope || []).map(function (id, i) { return { seqNo: i + 1, permitNo: cut(id, 30) }; }),
      memos: (r.memos || []).map(function (m, i) { return { seqNo: i + 1, memoUid: cut(m.uid, 40), fileName: cut(m.file, 255), sheetName: cut(m.sheet, 100), cellRef: cut(m.cell, 10), memoText: cut(m.text, 500), permitNo: orNull(cut(m.eq || '', 30)) }; }),
      resultRows: s ? (s.rows || []).map(function (w, i) {
        return { seqNo: i + 1, pipeKey: w.key, pipeName: cut(w.name, 500), oldAmount: numOrNull(w.old), newAmount: numOrNull(w.now), diffAmount: numOrNull(w.diff), ruleText: orNull(cut(w.rules, 500)) };
      }) : [],
      resultChecks: s ? (s.checks || []).map(function (t, i) { return { seqNo: i + 1, checkText: cut(t, 1000) }; }) : []
    };
  }

  // 기존 설비의 배출 번호 수정: [화면 항목, 서버 항목]
  var CODE_EDITS = [['wwCode', 'editWwCode'], ['wasteCode', 'editWasteCode'], ['noiseCode', 'editNoiseCode'], ['airCode', 'editAirCode']];
  function codeEdits(ed, o) {
    CODE_EDITS.forEach(function (c) { o[c[1]] = ed[c[0]] === undefined ? null : cut(ed[c[0]], 30); });
    // 기존 설비 위치 이동. 빈 글자는 "원래 자리로", null 은 이동 없음
    var mv = ed.move;
    o.moveFile = mv ? cut(mv.file, 200) : null; o.moveSheet = mv ? cut(mv.sheet, 100) : null; o.moveAfter = mv ? cut(mv.after, 30) : null; o.moveZone = mv ? cut(mv.zone, 10) : null;
    return o;
  }
  function moveFromServer(x, ed) { if (x.moveAfter !== undefined && x.moveAfter !== null) ed.move = { file: x.moveFile || '', sheet: x.moveSheet || '', after: x.moveAfter, zone: x.moveZone || '' }; }

  function designBody(d) {
    var keys = {};
    Object.keys(d.amounts || {}).forEach(function (k) { keys[k] = true; });
    Object.keys(d.standby || {}).forEach(function (k) { keys[k] = true; });
    // 설비별 확정 기록: 정보 수정 · 물질수지 미계산 지정 · 폐쇄
    var editKeys = {};
    Object.keys(d.equipmentEdits || {}).forEach(function (k) { editKeys[k] = true; });
    Object.keys(d.noBalance || {}).forEach(function (k) { if (d.noBalance[k]) editKeys[k] = true; });
    Object.keys(d.removedEquipment || {}).forEach(function (k) { if (d.removedEquipment[k]) editKeys[k] = true; });
    return {
      amounts: Object.keys(keys).sort().map(function (k) {
        return { pipeKey: k, amount: d.amounts[k] === undefined ? null : numOrNull(d.amounts[k]), standbyYn: d.standby[k] === undefined ? null : yn(d.standby[k]) };
      }),
      pipes: (d.pipes || []).map(function (p) { var o = pipeBody(p); o.pipeKey = p.key; o.requestUid = p.request; return o; }),
      equipment: (d.equipment || []).filter(function (e) { return e.id; }).map(function (e) { var o = equipmentBody(e); o.requestUid = e.request; return o; }),
      edits: Object.keys(editKeys).sort().map(function (id) {
        var ed = (d.equipmentEdits || {})[id] || {};
        return codeEdits(ed, {
          permitNo: id, editName: ed.name === undefined ? null : cut(ed.name, 200), editItemNo: ed.itemNo === undefined ? null : cut(ed.itemNo, 50),
          editCapacity: ed.capacity === undefined ? null : cut(ed.capacity, 50), editCount: ed.count === undefined ? null : cut(ed.count, 20),
          noBalanceYn: yn((d.noBalance || {})[id]), closedYn: yn((d.removedEquipment || {})[id])
        });
      })
    };
  }

  /* ---------- 변경 요청 저장 (화면 → 서버) ---------- */

  function changes() { return KIP.app.state.project.changes; }

  function applyChanges(d) {
    var built = changesFromServer(d);
    KIP.app.state.project.changes = built.changes;
    known.design = d.designVersion;
    versions = {}; snap = {};
    KIP.server.meta = built.meta;
    built.changes.requests.forEach(function (r) {
      versions[r.uid] = built.meta[r.uid].versionNo;
      snap[r.uid] = JSON.stringify(requestBody(r));
    });
  }

  function reloadChanges() { return call('GET', '/changes').then(applyChanges); }

  // 화면 데이터와 서버에 저장된 내용을 비교해 할 일을 찾는다
  function pending() {
    var list = [], local = {};
    changes().requests.forEach(function (r) {
      local[r.uid] = true;
      var text = JSON.stringify(requestBody(r));
      if (snap[r.uid] === text) return;
      list.push({ kind: r.status === 'confirmed' ? 'confirm' : 'save', uid: r.uid, text: text });
    });
    Object.keys(snap).forEach(function (uid) { if (!local[uid]) list.push({ kind: 'delete', uid: uid }); });
    return list;
  }

  // commit() 때마다 불린다. 확정·삭제는 바로, 작성 중인 내용은 잠깐 뒤에 저장한다.
  function afterCommit() {
    if (loading || !KIP.app.state.project || KIP.app.state.exporting) return;      // 내려받기용 임시 자료(xlsx-writer.js exportDraft)는 저장하지 않는다
    var list = pending();
    if (!list.length) return;
    clearTimeout(saveTimer);
    var urgent = list.some(function (x) { return x.kind !== 'save'; });
    info('저장 대기 중…');
    saveTimer = setTimeout(flush, urgent ? 0 : SAVE_DELAY_MS);
  }

  function flush() {
    if (busy || KIP.app.state.exporting) { saveTimer = setTimeout(flush, 300); return; }
    var list = pending();
    if (!list.length) { if (!failed) info(''); return; }
    var job = list.filter(function (x) { return x.kind !== 'save'; })[0] || list[0];
    busy = true;
    info('저장 중…');
    var work;
    if (job.kind === 'delete') {
      // 확정된 요청을 지울 때는 나머지 확정 요청으로 다시 만든 확정 설계를 함께 보낸다(request-view.js 의 deleteConfirmed)
      var wasConfirmed = false;
      try { wasConfirmed = JSON.parse(snap[job.uid]).status === 'confirmed'; } catch (e) { /* 비교용 글자가 없으면 작성 중인 요청으로 본다 */ }
      work = (wasConfirmed
        ? call('POST', '/changes/requests/' + encodeURIComponent(job.uid) + '/delete-confirmed', { designVersion: known.design, design: designBody(changes().design) })
        : call('DELETE', '/changes/requests/' + encodeURIComponent(job.uid))
      ).then(function (res) { delete snap[job.uid]; delete versions[job.uid]; if (res && res.designVersion !== undefined && res.designVersion !== null) known.design = res.designVersion; });
    } else {
      var body = JSON.parse(job.text);
      body.versionNo = versions[job.uid] || 0;
      work = (job.kind === 'confirm'
        ? call('POST', '/changes/requests/' + encodeURIComponent(job.uid) + '/confirm', { request: body, designVersion: known.design, design: designBody(changes().design) })
        : call('PUT', '/changes/requests/' + encodeURIComponent(job.uid), body)
      ).then(function (res) {
        versions[job.uid] = res.versionNo; snap[job.uid] = job.text; known.design = res.designVersion;
        // 시나리오 번호는 서버가 매긴다(여러 사람이 동시에 저장해도 겹치지 않게). 받은 번호로 맞춘다
        var rq = changes().requests.filter(function (x) { return x.uid === job.uid; })[0];
        if (rq && rq.status === 'scenario' && res.scenarioNo !== undefined && res.scenarioNo !== null && rq.scenarioNo !== res.scenarioNo) {
          rq.scenarioNo = res.scenarioNo; snap[job.uid] = JSON.stringify(requestBody(rq)); KIP.app.render();
        }
        if (KIP.server.meta && !KIP.server.meta[job.uid]) KIP.server.meta[job.uid] = { versionNo: res.versionNo, createdBy: me.loginId || '', updatedBy: me.loginId || '', confirmedBy: '' };
      });
    }
    work.then(function () {
      busy = false; failed = false;
      flush();
    }).catch(function (err) {
      busy = false;
      if (err.status === 409 || err.status === 404 || err.status === 403 || err.status === 400) {
        // 서버가 받아 주지 않은 변경: 알리고 서버의 최신 내용으로 되돌린다
        window.alert((job.kind === 'confirm' ? '확정하지 못했습니다.' : job.kind === 'delete' ? '삭제하지 못했습니다.' : '저장하지 못했습니다.') + '\n\n' + err.message +
          (err.status === 403 && job.kind === 'delete' ? '\n(변경 요청 삭제는 관리자만 할 수 있습니다.)' : '') + '\n\n서버의 최신 내용을 다시 불러옵니다.');
        reloadChanges().then(function () { failed = false; info(''); KIP.app.render(); }).catch(function (e) { info('불러오기 실패: ' + e.message, true); });
        return;
      }
      failed = true;
      info('저장 실패 — 다시 시도합니다 (' + err.message + ')', true);
      saveTimer = setTimeout(flush, 5000);
    });
  }

  /* ---------- 자동 갱신 ---------- */

  function poll() {
    if (KIP.app.state.exporting) return;
    if (loading || busy || pending().length) return;      // 내 변경을 저장하는 중에는 비교하지 않는다
    call('GET', '/sync').then(function (s) {
      if (loading || busy || pending().length) return;
      setMe(s);
      var jobs = [];
      if (s.masterVersion !== known.master) jobs.push(reloadMaster());
      if (s.flowsheetVersion !== known.flowsheet) jobs.push(reloadFlowsheets());
      var stale = s.designVersion !== known.design, seen = {};
      (s.requests || []).forEach(function (r) { seen[r.requestUid] = true; if (versions[r.requestUid] !== r.versionNo) stale = true; });
      Object.keys(versions).forEach(function (uid) { if (!seen[uid]) stale = true; });
      if (stale) jobs.push(reloadChanges());
      if (!jobs.length) { if (failed) { failed = false; info(''); } return; }
      loading = true;
      Promise.all(jobs).then(function () { loading = false; info(''); KIP.app.render(); })
        .catch(function (e) { loading = false; info('불러오기 실패: ' + e.message, true); });
    }).catch(function (e) { failed = true; info('서버 연결 끊김 — 다시 시도합니다 (' + e.message + ')', true); });
  }

  function setMe(s) {
    me.loginId = s.loginId; me.canWrite = !!s.canWrite; me.canImport = !!s.canImport; me.canDelete = !!s.canDelete;
    document.body.classList.toggle('kip-readonly', !me.canWrite);
    document.body.classList.toggle('kip-noimport', !me.canImport);
    document.body.classList.toggle('kip-nodelete', !me.canDelete);
    var who = document.getElementById('syncUser');
    if (who) who.textContent = me.loginId + (me.canWrite ? '' : ' (보기 전용)');
  }

  /* ---------- 시작 ---------- */

  // 서버에서 전부 받아 project 를 만든다. 반환: Promise<project>
  function start() {
    if (!token()) return Promise.reject(new Error('플랫폼에 로그인한 뒤 이용해 주세요.'));
    loading = true;
    info('불러오는 중…');
    var project = { schemaVersion: KIP.model.SCHEMA_VERSION, name: '통합공정도', master: null, flowsheets: null, changes: KIP.changes.empty() };
    KIP.app.state.project = project;
    return call('GET', '/sync').then(function (s) {
      setMe(s);
      return Promise.all([reloadMaster(), reloadChanges(), loadFlowsheetData()]);
    }).then(function (res) {
      var fs = res[2];
      loading = false;
      info(fs.files.length ? '시트 배치 불러오는 중…' : '');
      // 배치는 화면을 먼저 띄운 뒤 받는다
      loadLayouts(fs).then(function () { info(''); KIP.app.render(); }).catch(function (e) { info('시트 배치 불러오기 실패: ' + e.message, true); });
      pollTimer = setInterval(poll, POLL_MS);
      loadComments();
      return project;
    }).catch(function (e) { loading = false; throw e; });
  }

  /* ---------- 이력 댓글 (사용자 요구 2026-12-11) ---------- */

  // 댓글 전체를 받아 요청 uid 별로 묶어 둔다. 실패해도 화면은 그대로 둔다
  function loadComments() {
    return call('GET', '/changes/comments').then(function (list) {
      var by = {};
      (list || []).forEach(function (c) { (by[c.requestUid] = by[c.requestUid] || []).push(c); });
      KIP.server.comments = by;
      KIP.app.render();
    }).catch(function () { /* 다음에 다시 받는다 */ });
  }
  function addComment(uid, text) {
    return call('POST', '/changes/requests/' + encodeURIComponent(uid) + '/comments', { commentText: text }).then(loadComments);
  }
  function deleteComment(id) { return call('DELETE', '/changes/comments/' + encodeURIComponent(id)).then(loadComments); }

  KIP.server = {
    loadComments: loadComments, addComment: addComment, deleteComment: deleteComment, comments: {},
    start: start, afterCommit: afterCommit, importMaster: importMaster, importFlowsheets: importFlowsheets, fetchOriginal: fetchOriginal,
    me: me, meta: {}
  };
})(window.KIP = window.KIP || {});
