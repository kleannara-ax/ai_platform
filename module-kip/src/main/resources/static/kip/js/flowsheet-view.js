/*
 * flowsheet-view.js — "공정도 원본" 화면
 *   통합공정도 엑셀 15개에서 읽어 온 설비 블록과 유량 문구를 시트별로 보여 주고,
 *   시트 간 대조 결과(같은 흐름이 두 시트에 같은 값으로 적혀 있는지)를 표시한다.
 *   원본에서 읽은 내용은 고치지 않는다. 신규 설비 같은 수정 사항은 "변경안"으로 따로 쌓아
 *   원본 위에 겹쳐 보여 준다(changes.js). 엑셀 파일은 바꾸지 않는다.
 */
(function (KIP) {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var view = { file: 0, sheet: 0, tab: 'sheet', picked: false, onlyIssues: false, issueFilter: '' };   // picked: 시트 간 대조 탭에서 왼쪽 시트를 골랐는지
  // 플랫폼 메뉴(시트 내용·시트 간 대조·변경 요청)에서 열면 주소의 tab 값에 맞는 탭으로 시작한다
  (function () {
    var t = new URLSearchParams(window.location.search || '').get('tab');
    if (t === 'sheet' || t === 'check' || t === 'changes') view.tab = t;
  })();
  var cache = { data: null, master: null, result: null, masterKeys: null, names: null };

  var DIR = { 'in': '유입', out: '유출', treat: '방지시설로', internal: '내부 유입', note: '블록 안 문구', unknown: '미판별' };
  var STATUS = { match: ['ok', '일치'], amount: ['error', '수치 다름'], material: ['warn', '물질명 다름'], none: ['warn', '상대 문구 없음'] };

  // 필요시(점선) 배관마다 연결된 설비의 유입·유출 합계를 붙인다 (규칙은 flowsheet.js 5번, balances 참고)
  var dashCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function dashInfo(sheet) {
    if (!sheet.dashed || !sheet.dashed.length) return [];
    if (dashCache && dashCache.has(sheet)) return dashCache.get(sheet);
    var bal = KIP.flowsheet.balances(sheet);
    var list = sheet.dashed.map(function (g) {
      var blocks = (g.blocks || []).map(function (b) {
        var r = bal[b.cell] || { 'in': 0, out: 0, units: {} };
        var others = Object.keys(r.units).filter(function (u) { return u !== '톤/일'; });
        return {
          id: b.id, cell: b.cell, inSum: Math.round(r['in'] * 1000) / 1000, outSum: Math.round(r.out * 1000) / 1000,
          differs: Math.abs(r['in'] - r.out) > 0.0051, otherUnits: others.join(', ')
        };
      });
      return { ranges: g.ranges || [g.range], texts: g.texts || [], blocks: blocks, differs: blocks.some(function (b) { return b.differs; }) };
    });
    if (dashCache) dashCache.set(sheet, list);
    return list;
  }

  function data() { return KIP.app.state.project.flowsheets; }
  function changes() { return KIP.app.state.project.changes; }

  function analysis() {
    var d = data(), m = KIP.app.state.project.master;
    if (cache.data !== d || cache.master !== m) {
      var keys = null, names = {};
      if (m) {
        keys = {};
        var k = m.columns.indexOf(m.keyColumn), n = m.columns.indexOf('시설명');
        m.rows.forEach(function (r) { keys[r[k]] = true; if (n >= 0) names[r[k]] = r[n]; });
      }
      cache = { data: d, master: m, masterKeys: keys, names: names, result: KIP.flowsheet.analyze(d, keys) };
    }
    return cache;
  }

  function init() {
    $('btnSheetsImport').addEventListener('click', function () { $('fileSheets').click(); });
    $('fileSheets').addEventListener('change', function (e) {
      var files = Array.prototype.slice.call(e.target.files);
      e.target.value = '';
      if (files.length) importFiles(files);
    });
    $('sheetList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-file]');
      if (!b) return;
      // 왼쪽 시트 목록은 지금 켜진 탭 안에서 움직인다(사용자 요구 2026-12-02): 시트 내용 / 그 시트의 대조 결과 / 그 시트의 설비 배치 화면
      view.file = Number(b.dataset.file); view.sheet = Number(b.dataset.sheet);
      if (view.tab === 'check') view.picked = true;
      else if (view.tab === 'changes') KIP.requestView.pickSheet(view.file, view.sheet);
      render();
    });
    $('sheetsTabs').addEventListener('click', function (e) {
      if (e.target.closest('[data-fold]')) { view.listOff = !view.listOff; render(); return; }
      var b = e.target.closest('[data-tab]');
      if (!b) return;
      var wasChanges = view.tab === 'changes';
      view.tab = b.dataset.tab;
      // "신규"와 "수정"은 같은 변경 요청 화면이다. 둘 사이를 오갈 때는 보던 시트를 그대로 둔다
      if (view.tab === 'changes') KIP.requestView.setEditMode(b.dataset.mode === 'edit');
      if (!(wasChanges && view.tab === 'changes')) {
        view.picked = false;      // 대조·변경 요청 탭은 시트를 고르기 전에는 비워 둔다
        if (view.tab === 'changes') KIP.requestView.reset();
      }
      render();
    });
    $('sheetMain').addEventListener('change', function (e) {
      if (e.target.id === 'issueFilter') { view.issueFilter = e.target.value; renderMain(); return; }
      if (view.tab === 'changes') KIP.requestView.onChange(e);
    });
    $('sheetMain').addEventListener('input', function (e) {
      if (view.tab === 'changes') KIP.requestView.onInput(e);
    });
    $('sheetMain').addEventListener('click', function (e) {
      if (view.tab === 'changes' && KIP.requestView.onClick(e)) return;
      var go = e.target.closest('[data-goto]');
      if (!go) return;
      var parts = go.dataset.goto.split(':');
      view.file = Number(parts[0]); view.sheet = Number(parts[1]); view.tab = 'sheet';
      render();
    });
  }

  /* ---------- 엑셀 불러오기 (여러 파일) ---------- */

  function importFiles(files) {
    var parsed = [], failed = [], items = [];
    var chain = Promise.resolve();
    files.forEach(function (file) {
      chain = chain.then(function () {
        return file.arrayBuffer().then(KIP.xlsx.readWorkbook).then(function (wb) {
          var p = KIP.flowsheet.parseWorkbook(wb, file.name);
          // 시트 배치(칸 크기·테두리·글자·연결선)도 함께 서버에 올린다
          var layouts = {};
          wb.sheets.forEach(function (s) { if (!s.hidden && s.layout) layouts[s.name] = s.layout; });
          parsed.push(p); items.push({ parsed: p, layouts: layouts, file: file });
        }).catch(function (err) { failed.push(file.name + ': ' + err.message); });
      });
    });
    chain.then(function () {
      if (!parsed.length) { alert('불러오지 못했습니다.\n\n' + failed.join('\n')); return; }
      var current = data() ? data().files.slice() : [];
      var lines = ['읽은 파일 ' + parsed.length + '개', ''];
      parsed.forEach(function (p) {
        var idx = current.findIndex(function (f) { return f.fileName === p.fileName; });
        var blocks = 0, flows = 0;
        p.sheets.forEach(function (s) { blocks += s.blocks.length; flows += s.flows.length; });
        lines.push((idx >= 0 ? '[교체] ' : '[추가] ') + p.fileName + ' — 시트 ' + p.sheets.length + ', 설비 블록 ' + blocks + ', 유량 문구 ' + flows);
        if (idx >= 0) current[idx] = p; else current.push(p);
      });
      if (failed.length) lines.push('', '읽지 못한 파일:', failed.join('\n'));
      lines.push('', '이 내용으로 서버에 저장할까요? 모든 사용자의 화면에 반영됩니다. (엑셀 파일 자체는 바뀌지 않습니다)');
      if (!confirm(lines.join('\n'))) return;
      view.file = 0; view.sheet = 0;
      KIP.app.importFlowsheets(items);
    });
  }

  /* ---------- 그리기 ---------- */

  function render() {
    var d = data();
    var count = 0;
    if (d) d.files.forEach(function (f) { count += f.sheets.length; });
    $('sheetsCount').textContent = d ? count : '없음';
    if (KIP.app.state.view !== 'sheets') return;
    renderInfo();
    renderList();
    renderMain();
  }

  function renderInfo() {
    var d = data();
    if (!d) { $('sheetsInfo').textContent = ''; $('sheetsTabs').innerHTML = ''; return; }
    var s = analysis().result.stats, n = function (v) { return v.toLocaleString('ko-KR'); };
    var paths = 0, differ = 0;
    d.files.forEach(function (f) { f.sheets.forEach(function (sh) { var di = dashInfo(sh); paths += di.length; differ += di.filter(function (x) { return x.differs; }).length; }); });
    $('sheetsInfo').innerHTML = '파일 <b>' + s.files + '</b> · 시트 <b>' + s.sheets + '</b> · 설비 블록 <b>' + n(s.blocks) + '</b> · 유량 문구 <b>' + n(s.flows) + '</b>' +
      ' · 필요시(점선) 배관 <b>' + paths + '</b>곳, 그중 연결 설비 수지 다름 <b>' + differ + '</b>';
    var issues = s.amount + s.material + s.none;
    document.querySelector('.sheets-body').classList.toggle('list-off', !!view.listOff);
    $('sheetsTabs').innerHTML =
      '<button data-fold="list" class="fold-btn" title="왼쪽 공정·시트 목록을 ' + (view.listOff ? '폅니다' : '왼쪽 끝으로 접습니다') + '">' + (view.listOff ? '▸ 목록' : '◂ 목록') + '</button>' +
      '<button data-tab="sheet" class="' + (view.tab === 'sheet' ? 'on' : '') + '">시트 내용</button>' +
      '<button data-tab="check" class="' + (view.tab === 'check' ? 'on' : '') + '">시트 간 대조 <small>확인 필요 ' + n(issues) + '</small></button>' +
      '<button data-tab="changes" data-mode="new" class="' + (view.tab === 'changes' && !KIP.requestView.editMode() ? 'on' : '') + '" title="변경 요청: 시트에 신규 설비·배관을 추가합니다">신규 <small>' + KIP.requestView.count() + '</small></button>' +
      '<button data-tab="changes" data-mode="edit" class="' + (view.tab === 'changes' && KIP.requestView.editMode() ? 'on' : '') + '" title="변경 요청: 왼쪽에서 공정·시트를 고르고 설비를 한 번 누르면 설비 정보가 열려 고칠 수 있습니다">수정</button>';
  }

  function renderList() {
    var d = data(), esc = KIP.util.esc, box = $('sheetList');
    if (!d) { box.innerHTML = ''; return; }
    var st = analysis().result.status;
    var sel = view.tab === 'sheet' ? view : view.tab === 'check' ? (view.picked ? view : null) : KIP.requestView.selected();
    box.innerHTML = d.files.map(function (f, fi) {
      var hiddenNote = f.hiddenSheets && f.hiddenSheets.length
        ? '<small title="' + esc(f.hiddenSheets.join(', ')) + '">숨김 시트 ' + f.hiddenSheets.length + '개 제외</small>' : '';
      return '<div class="file">' + esc(f.fileName.replace(/\.xlsx$/i, '')) + hiddenNote + '</div>' + f.sheets.map(function (s, si) {
        var dashIssues = dashInfo(s).filter(function (x) { return x.differs; }).length;
        var issues = 0;
        s.flows.forEach(function (fl) { var x = st[fi + ':' + si + ':' + fl.cell]; if (x && x.status !== 'match') issues++; });
        return '<button class="sheet' + (sel && fi === sel.file && si === sel.sheet ? ' on' : '') +
          '" data-file="' + fi + '" data-sheet="' + si + '">' +
          '<span class="name">' + esc(s.name) + '</span>' +
          (s.hidden ? '<span class="tag">숨김</span>' : '') +
          (s.format !== 'standard' ? '<span class="tag gray">설비 블록 없음</span>' : '') +
          '<span class="cnt">' + s.blocks.length + ' / ' + s.flows.length + '</span>' +
          (dashIssues ? '<span class="pill error" title="필요시(점선) 배관이 연결된 설비의 유입·유출 합계가 다름">점선 ' + dashIssues + '</span>' : '') +
          (issues ? '<span class="pill warn" title="시트 간 대조에서 확인이 필요한 문구">' + issues + '</span>' : '') + '</button>';
      }).join('');
    }).join('');
  }

  // 확정 설계가 인허가 기준(엑셀 수치)과 다른 곳: byText = 문구별 { old, now }, added = 설비별 신규 배관 유량 합계
  var rd = { byText: {}, added: {} };
  function designOverlay() {
    var o = { byText: {}, added: {} }, d = changes().design;
    if (!data()) return o;
    var g = KIP.redistribute.graph(data());
    g.pipes.forEach(function (p) {
      var gone = d.removedPipes[p.key] || (p.from && d.removedEquipment[p.from]) || (p.to && d.removedEquipment[p.to]);
      var now = gone ? 0 : d.amounts[p.key];
      if (now === undefined) return;
      p.texts.forEach(function (t) { o.byText[t.key] = { old: t.amount, now: now }; });
    });
    d.pipes.forEach(function (p) {
      if (d.removedPipes[p.key] || p.amount === null) return;
      var v = d.amounts[p.key] !== undefined ? d.amounts[p.key] : p.amount;
      if (p.from) (o.added[p.from] = o.added[p.from] || { 'in': 0, out: 0 }).out += v;
      if (p.to) (o.added[p.to] = o.added[p.to] || { 'in': 0, out: 0 })['in'] += v;
    });
    return o;
  }

  // 확정 설계 기준의 설비별 유입·유출 합계: 바뀐 문구 수치로 다시 더한다
  function balancesAfter(sheet, fi, si) {
    return KIP.flowsheet.balances({
      blocks: sheet.blocks,
      flows: sheet.flows.map(function (fl) {
        var x = rd.byText[fi + ':' + si + ':' + fl.cell];
        if (!x) return fl;
        var copy = {};
        Object.keys(fl).forEach(function (k) { copy[k] = fl[k]; });
        copy.amount = x.now; copy.standby = false;
        return copy;
      })
    });
  }

  function fmtAmount(v) { return v === null || v === undefined ? '(필요시)' : v.toLocaleString('ko-KR', { maximumFractionDigits: 6 }); }

  function otherText(fl, names) {
    var esc = KIP.util.esc, o = fl.other;
    if (!o) return '';
    if (o.ids.length) {
      var shown = o.ids.length > 3 ? [o.ids[0], '…', o.ids[o.ids.length - 1]] : o.ids;
      var name = o.name || names[o.ids[0]] || '';
      return '<b>' + esc(shown.join(o.ids.length > 3 ? '' : ', ')) + '</b>' + (o.ids.length > 3 ? ' (' + o.ids.length + '개)' : '') +
        (o.code ? ' <span class="code">' + esc(o.code) + '</span>' : '') + (name ? '<br><small>' + esc(name) + '</small>' : '');
    }
    return o.label ? esc(o.label) : '<i>(표기 없음)</i>';
  }

  function flowRow(fl, key, a) {
    var esc = KIP.util.esc, st = a.result.status[key];
    var marks = (fl.strike ? '<span class="tag">취소선</span>' : '') + 
      (fl.closed ? '<span class="tag">폐쇄(합계 제외)</span>' : '') + (fl.joins ? '<span class="tag gray">합류</span>' : '') + (fl.duplicate ? '<span class="tag gray">중복 표기(합계 제외)</span>' : '') + (fl.remark ? '<span class="tag gray">' + esc(fl.remark) + '</span>' : '');
    return '<tr class="' + (fl.strike || fl.closed ? 'struck' : '') + '">' +
      '<td><span class="dir ' + fl.dir + '">' + DIR[fl.dir] + '</span></td>' +
      '<td>' + esc(fl.material) + '</td>' +
      '<td class="num">' + (rd.byText[key] ? '<s>' + fmtAmount(fl.amount) + '</s><span class="chg" title="확정 설계 유량 (줄 그은 값은 인허가 기준)">' + fmtAmount(rd.byText[key].now) + '</span>' : fmtAmount(fl.amount)) + '</td><td>' + esc(fl.unit) + '</td>' +
      '<td>' + otherText(fl, a.names) + '</td>' +
      '<td class="cellref">' + esc(fl.cell) + '</td>' +
      '<td>' + (st ? '<span class="pill ' + STATUS[st.status][0] + '" title="' + esc(st.others.map(function (o) { return o.sheet + '!' + o.cell + ' ' + o.text; }).join('\n')) + '">' + STATUS[st.status][1] + '</span>' : '') + '</td>' +
      '<td>' + marks + '</td></tr>';
  }

  var FLOW_HEAD = '<thead><tr><th>구분</th><th>물질</th><th class="num">수치</th><th>단위</th><th>상대 설비 / 출처</th><th>셀</th><th>시트 간 대조</th><th>표시</th></tr></thead>';

  function renderMain() {
    var d = data(), box = $('sheetMain');
    if (!d) {
      box.innerHTML = '<p class="empty">저장된 공정도 데이터가 없습니다. 위의 <b>공정도 엑셀 불러오기</b>로 통합공정도 파일(여러 개 선택 가능)을 선택하세요.</p>';
      return;
    }
    // 같은 화면을 다시 그릴 때(신규 설비 저장 등)는 보던 위치를 유지한다
    var key = view.tab + ':' + view.file + ':' + view.sheet, keep = box.dataset.key === key ? box.scrollTop : 0;
    rd = designOverlay();
    box.innerHTML = view.tab === 'check' ? checkHtml(d) : view.tab === 'changes' ? KIP.requestView.html() : sheetHtml(d);
    box.dataset.key = key;
    box.scrollTop = keep;
    if (view.tab === 'changes') KIP.requestView.afterRender(box);
  }

  function sheetHtml(d) {
    var esc = KIP.util.esc, a = analysis();
    var f = d.files[view.file] || d.files[0], s = f.sheets[view.sheet] || f.sheets[0];
    var fi = d.files.indexOf(f), si = f.sheets.indexOf(s);
    var newHere = changes().design.equipment.filter(function (e) { return e.sheetName === s.name; });
    var html = '<h2>' + esc(s.name) + ' <small>' + esc(f.fileName) + '</small></h2>' +
      (newHere.length ? '<p class="msg info">확정된 신규 설비: ' + newHere.map(function (e) { return '<b>' + esc(e.id) + '</b> ' + esc(e.name); }).join(', ') + ' (변경 요청 탭에서 확인)</p>' : '') +
      '<p class="note">설비 블록 ' + s.blocks.length + '개 · 유량 문구 ' + s.flows.length + '개 · 화살표 ' + s.arrows + '개' +
      (s.hidden ? ' · <b>엑셀에서 숨겨진 시트</b>(시트 간 대조에서 제외)' : '') + '</p>';
    var di = dashInfo(s);
    if (di.length) {
      html += '<section class="block dashed"><h3>필요시 배관 (점선 화살표) <small>' + di.length + '곳</small></h3>' +
        '<p class="lines">점선 화살표는 모두 필요시 배관으로 봅니다. 점선이 닿는 설비의 유입 합계와 유출 합계(톤/일, 취소선 제외)가 다를 때만 "수지 다름"으로 알립니다.</p>' +
        '<table><thead><tr><th>결과</th><th>화살표 위치</th><th>연결된 설비 (유입 / 유출)</th><th>화살표 옆 문구</th></tr></thead><tbody>' +
        di.map(function (x) {
          var blocks = x.blocks.map(function (b) {
            return '<code>' + esc(b.id) + '</code> ' + esc(a.names[b.id] || '') + ' <span class="cellref">' + esc(b.cell) + '</span><br>' +
              '<small>유입 ' + fmtAmount(b.inSum) + ' / 유출 ' + fmtAmount(b.outSum) + (b.differs ? ' · <b class="bad">차이 ' + fmtAmount(Math.round((b.inSum - b.outSum) * 1000) / 1000) + '</b>' : '') +
              (b.otherUnits ? ' · 다른 단위 문구 있음(' + esc(b.otherUnits) + ')' : '') + '</small>';
          }).join('<br>') || '<i>연결된 설비를 찾지 못함</i>';
          var texts = x.texts.map(function (t) {
            return (t.strike ? '<s>' : '') + esc(t.text) + (t.strike ? '</s>' : '') + ' <span class="cellref">' + esc(t.cell) + '</span>';
          }).join('<br>') || '<i>없음</i>';
          var pill = x.differs ? '<span class="pill error">수지 다름</span>' : !x.blocks.length ? '<span class="pill warn">설비 미확인</span>' : '<span class="pill ok">필요시</span>';
          return '<tr><td>' + pill + '</td><td class="cellref">' + esc(x.ranges.join(' ')) + '</td><td>' + blocks + '</td><td>' + texts + '</td></tr>';
        }).join('') + '</tbody></table></section>';
    }
    if (s.format === 'other') html += '<p class="msg warn">이 시트에는 표준 제목 행(공정 | 배출시설 | … | 최종처리)이 없어 해석하지 않았습니다.</p>';
    if (s.format === 'noblocks') html += '<p class="msg warn">이 시트에는 인허가 관리번호가 적힌 설비 블록이 없습니다. 유량 문구만 읽었고 설비에 배정하지 못했습니다.</p>';

    var byOwner = {}, loose = [];
    s.flows.forEach(function (fl) {
      if (fl.ownerCell && fl.dir !== 'unknown') (byOwner[fl.ownerCell] = byOwner[fl.ownerCell] || []).push(fl);
      else loose.push(fl);
    });
    var bal = KIP.flowsheet.balances(s);   // 설비별 유입·유출 합계(취소선·중복 표기·필요시 제외)
    var balAfter = balancesAfter(s, fi, si);

    s.blocks.forEach(function (b) {
      var flows = byOwner[b.cell] || [];
      var touched = changes().design.removedEquipment[b.id] ? '<p class="msg warn">확정된 변경 요청에서 폐쇄한 설비입니다. 연결된 배관의 확정 설계 유량은 0입니다.</p>' : '';
      var sum = bal[b.cell] || { 'in': 0, out: 0 }, inSum = sum['in'], outSum = sum.out;
      var differs = (inSum || outSum) && Math.abs(inSum - outSum) > 0.0051;
      // 확정 설계 기준 합계: 바뀐 문구 수치 + 확정된 신규 배관
      var s2 = balAfter[b.cell] || { 'in': 0, out: 0 }, ad = rd.added[b.id] || { 'in': 0, out: 0 };
      var in2 = s2['in'] + ad['in'], out2 = s2.out + ad.out;
      var moved = Math.abs(in2 - inSum) > 1e-6 || Math.abs(out2 - outSum) > 1e-6;
      var afterText = moved ? '<br><span class="after">확정 설계 — 유입' + fmtAmount(Math.round(in2 * 1000) / 1000) + ' / 유출 ' + fmtAmount(Math.round(out2 * 1000) / 1000) +
        (Math.abs(in2 - out2) > 0.0051 ? ' · <b class="bad">차이 ' + fmtAmount(Math.round((in2 - out2) * 1000) / 1000) + '</b>' : ' · 일치') + '</span>' : '';
      var known = !a.masterKeys || a.masterKeys[b.id];
      html += '<section class="block ' + b.zone + (b.strike ? ' struck' : '') + '">' +
        '<h3><code>' + esc(b.id) + (b.ids ? ' ~ ' + esc(b.ids[b.ids.length - 1]) : '') + '</code> ' +
        esc(a.names[b.id] || b.lines[1] || '') +
        ' <small>' + esc(b.lines.length > 2 ? b.lines[2] : '') + (b.note ? ' ' + esc(b.note) : '') + '</small>' +
        '<span class="tag gray">' + (b.zone === 'emit' ? '배출시설 열' : b.zone === 'prevent' ? '방지시설 열' : b.zone === 'left' ? '왼쪽 구역' : '최종처리 열') + '</span>' +
        (known ? '' : '<span class="tag">마스터에 없음</span>') + (b.strike ? '<span class="tag">취소선</span>' : '') +
        '<span class="cellref">' + esc(b.cell) + '</span></h3>' +
        '<p class="lines">' + esc(b.lines.join(' · ')) + '</p>' + touched +
        (flows.length ? '<table>' + FLOW_HEAD + '<tbody>' + flows.map(function (fl) { return flowRow(fl, fi + ':' + si + ':' + fl.cell, a); }).join('') + '</tbody></table>' : '') +
        (inSum || outSum ? '<p class="sums">톤/일 문구 합계(참고) — 유입 ' + fmtAmount(Math.round(inSum * 1000) / 1000) + ' / 유출 ' + fmtAmount(Math.round(outSum * 1000) / 1000) +
          (differs ? ' · <b class="bad">차이 ' + fmtAmount(Math.round((inSum - outSum) * 1000) / 1000) + '</b>' : '') + afterText + '</p>' : '') +
        '</section>';
    });
    if (loose.length) {
      html += '<section class="block loose"><h3>설비에 배정하지 못한 문구 <small>' + loose.length + '개</small></h3>' +
        '<table>' + FLOW_HEAD + '<tbody>' + loose.map(function (fl) { return flowRow(fl, fi + ':' + si + ':' + fl.cell, a); }).join('') + '</tbody></table></section>';
    }
    return html;
  }

  function checkHtml(d) {
    var esc = KIP.util.esc, a = analysis(), s = a.result.stats, rows = [];
    var intro = '<p class="note">설비 A → 설비 B 흐름은 A가 있는 시트에 "유출"로, B가 있는 시트에 "유입"으로 두 번 적힙니다. 두 문구의 물질명과 수치가 같은지 비교한 결과입니다. ' +
      '취소선 문구, 숨김 시트, 설비번호가 없는 상대는 비교하지 않았습니다. <b>해석 규칙은 아직 담당자 확인 전이므로 아래 목록은 "확인 대상"이지 오류 확정이 아닙니다.</b></p>';
    // 시트를 고르기 전에는 결과를 펼치지 않는다(사용자 요구 2026-12-02). 왼쪽에서 시트를 누르면 그 시트의 결과만 보여 준다.
    if (!view.picked || !d.files[view.file] || !d.files[view.file].sheets[view.sheet]) {
      return '<h2>시트 간 대조</h2>' + intro +
        '<p class="sums">전체 — 일치 <b>' + s.match + '</b> · 수치 다름 <b>' + s.amount + '</b> · 물질명 다름 <b>' + s.material + '</b> · 상대 문구 없음 <b>' + s.none + '</b></p>' +
        '<p class="empty">왼쪽 목록에서 <b>공정·시트</b>를 고르면 그 시트의 대조 결과가 나옵니다. 시트 이름 옆의 주황색 숫자가 확인이 필요한 문구 수입니다.</p>';
    }
    var pf = view.file, ps = view.sheet, cnt = { match: 0, amount: 0, material: 0, none: 0 };
    d.files.forEach(function (f, fi) {
      if (fi !== pf) return;
      f.sheets.forEach(function (sh, si) {
        if (si !== ps) return;
        sh.flows.forEach(function (fl) {
          var x = a.result.status[fi + ':' + si + ':' + fl.cell];
          if (x && cnt[x.status] !== undefined) cnt[x.status]++;
          if (!x || x.status === 'match') return;
          if (view.issueFilter && x.status !== view.issueFilter) return;
          rows.push('<tr><td><span class="pill ' + STATUS[x.status][0] + '">' + STATUS[x.status][1] + '</span></td>' +
            '<td><a data-goto="' + fi + ':' + si + '">' + esc(sh.name) + '</a> <span class="cellref">' + esc(fl.cell) + '</span></td>' +
            '<td><span class="dir ' + fl.dir + '">' + DIR[fl.dir] + '</span></td>' +
            '<td><code>' + esc(fl.owner) + '</code> ' + (fl.dir === 'in' ? '←' : '→') + ' ' + esc(fl.other.ids.slice(0, 2).join(', ')) + (fl.other.ids.length > 2 ? ' 외' : '') +
            (fl.other.code ? ' <span class="code">' + esc(fl.other.code) + '</span>' : '') + '</td>' +
            '<td>' + esc(fl.text) + '</td>' +
            '<td>' + (x.others.length ? x.others.map(function (o) { return esc(o.sheet) + ' <span class="cellref">' + esc(o.cell) + '</span> ' + esc(o.text); }).join('<br>') : '<i>없음</i>') + '</td></tr>');
        });
      });
    });
    function opt(v, label) { return '<option value="' + v + '"' + (view.issueFilter === v ? ' selected' : '') + '>' + label + '</option>'; }
    var pSheet = d.files[pf].sheets[ps];
    return '<h2>시트 간 대조 — ' + esc(pSheet.name) + ' <small>' + esc(d.files[pf].fileName) + '</small></h2>' + intro +
      '<p class="sums">이 시트 — 일치 <b>' + cnt.match + '</b> · 수치 다름 <b>' + cnt.amount + '</b> · 물질명 다름 <b>' + cnt.material + '</b> · 상대 문구 없음 <b>' + cnt.none + '</b>' +
      ' &nbsp; <select id="issueFilter">' + opt('', '확인 필요 전체') + opt('amount', '수치 다름') + opt('material', '물질명 다름') + opt('none', '상대 문구 없음') + '</select></p>' +
      '<table class="check"><thead><tr><th>결과</th><th>시트 · 셀</th><th>구분</th><th>설비 ↔ 상대</th><th>이 시트의 문구</th><th>상대 시트의 문구</th></tr></thead><tbody>' +
      (rows.join('') || '<tr><td colspan="6" class="empty">해당하는 항목이 없습니다.</td></tr>') + '</tbody></table>';
  }

  KIP.flowsheetView = { init: init, render: render };
})(window.KIP = window.KIP || {});
