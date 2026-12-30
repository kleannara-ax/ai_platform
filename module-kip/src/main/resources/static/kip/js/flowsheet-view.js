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
  // tab: cards(시트 카드) · changes(설비 변경) · history(이력관리) · sheet(카드에서 들어가는 문구 상세)
  var view = { file: 0, sheet: 0, tab: 'cards', picked: false, onlyIssues: false, issueFilter: '' };   // picked: 시트 간 대조 탭에서 왼쪽 시트를 골랐는지
  // 플랫폼 메뉴(시트 카드·설비 변경·시나리오 생성·이력관리)에서 열면 주소의 tab 값에 맞는 탭으로 시작한다
  (function () {
    var t = new URLSearchParams(window.location.search || '').get('tab');
    // 예전 메뉴 주소(sheet · check)는 둘을 합친 시트 카드로 연다
    view.tab = t === 'changes' || t === 'history' || t === 'scenario' ? t : 'cards';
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

  // 한쪽 시트는 합계 하나로, 다른 쪽은 나눠서 적은 유량(예: 5.99 + 10 = 15.99)은 합이 같으므로 일치로 본다.
  // 합이 맞는 묶음은 redistribute.js 가 배관을 묶을 때 이미 찾아 두었다(text.parts · text.group)
  function matchSums(result, graph) {
    graph.pipes.forEach(function (p) {
      if (!p.texts.some(function (t) { return t.parts || t.group; })) return;
      p.texts.forEach(function (t) {
        var x = result.status[t.key];
        if (!x || x.status !== 'amount') return;
        x.status = 'match'; result.stats.amount--; result.stats.match++;
      });
    });
  }

  function analysis() {
    var d = data(), m = KIP.app.state.project.master, gone = d ? KIP.redistribute.graph(d).closed.length : 0;      // 배치 정보가 들어오면 폐쇄된 배관이 늘어난다
    // 합류 판정(merge.js)도 배치 정보가 들어와야 생기고, 시트 간 대조가 그것을 쓴다
    if (d) d.files.forEach(function (f) { f.sheets.forEach(function (s) { gone += ((KIP.merge && KIP.merge.known(s.blocks)) || []).length * 10000; }); });
    if (cache.data !== d || cache.master !== m || cache.gone !== gone) {
      var keys = null, names = {};
      if (m) {
        keys = {};
        var k = m.columns.indexOf(m.keyColumn), n = m.columns.indexOf('시설명');
        m.rows.forEach(function (r) { keys[r[k]] = true; if (n >= 0) names[r[k]] = r[n]; });
      }
      cache = { data: d, master: m, gone: gone, masterKeys: keys, names: names, result: KIP.flowsheet.analyze(d, keys) };
      if (d) matchSums(cache.result, KIP.redistribute.graph(d));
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
      if (view.tab === 'changes') KIP.requestView.pickSheet(view.file, view.sheet);
      else if (view.tab === 'history') view.tab = 'cards';
      if (view.tab === 'cards') view.jump = true;      // 그 시트의 카드가 보이게 옮긴다
      render();
    });
    $('sheetsTabs').addEventListener('click', function (e) {
      if (e.target.closest('[data-fold]')) { view.listOff = !view.listOff; render(); return; }
      var b = e.target.closest('[data-tab]');
      if (!b) return;
      // 탭을 오가도 작업 중인 변경안은 그대로 둔다(시트 카드에서 수치를 보고 돌아와 이어서 고칠 수 있게)
      view.tab = b.dataset.tab;
      if (view.tab === 'history' && KIP.server && KIP.server.loadComments) KIP.server.loadComments();
      render();
    });
    $('sheetMain').addEventListener('change', function (e) {
      if (e.target.id === 'issueFilter') { view.issueFilter = e.target.value; renderMain(); return; }
      if (view.tab === 'changes' || view.tab === 'scenario') KIP.requestView.onChange(e);
      else if (view.tab === 'history' && KIP.requestView.onHistoryChange(e)) renderMain();
    });
    $('sheetMain').addEventListener('input', function (e) {
      if (view.tab === 'changes' || view.tab === 'scenario' || view.tab === 'history') KIP.requestView.onInput(e);
    });
    $('sheetMain').addEventListener('click', function (e) {
      if ((view.tab === 'changes' || view.tab === 'scenario') && KIP.requestView.onClick(e)) return;
      if (view.tab === 'history') {
        var hr = KIP.requestView.onHistoryClick(e);
        if (hr) { if (hr === 'changes' || hr === 'scenario') view.tab = hr; render(); return; }
      }
      var cf = e.target.closest('[data-card-filter]');
      if (cf) { view.onlyIssues = !view.onlyIssues; render(); return; }
      var tg = e.target.closest('[data-tab-go]');
      if (tg) { view.tab = tg.dataset.tabGo; view.jump = true; render(); return; }
      // 카드의 불일치 항목: 그 설비가 있는 공정도로 가서 바로 고친다
      var cg = e.target.closest('[data-card-go]');
      if (cg) { view.tab = 'changes'; KIP.requestView.showEquipment(cg.dataset.cardGo); render(); return; }
      var dz = e.target.closest('[data-dz]');
      if (dz) { view.zoom = Math.max(0.4, Math.min(1.4, Math.round(((view.zoom || 1) + Number(dz.dataset.dz)) * 10) / 10)); render(); return; }
      var cs = e.target.closest('[data-card-sheet]');
      if (cs) {
        var cp = cs.dataset.cardSheet.split(':');
        view.file = Number(cp[0]); view.sheet = Number(cp[1]); view.tab = cs.dataset.to === 'sheet' || cs.dataset.to === 'diagram' ? cs.dataset.to : 'changes';
        if (view.tab === 'changes') KIP.requestView.pickSheet(view.file, view.sheet);
        render(); return;
      }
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
    // 공정·시트 목록은 설비 변경에서만 둔다(사용자 요구 2026-12-30). 다른 화면에서는 목록과 접기 단추가 없다
    var hasList = view.tab === 'changes';
    document.querySelector('.sheets-body').classList.toggle('list-off', !hasList || !!view.listOff);
    $('sheetsTabs').innerHTML =
      (!hasList ? '' : '<button data-fold="list" class="fold-btn" title="왼쪽 공정·시트 목록을 ' + (view.listOff ? '폅니다' : '왼쪽 끝으로 접습니다') + '">' + (view.listOff ? '▸ 목록' : '◂ 목록') + '</button>') +
      // 플랫폼 화면 안(iframe)에서는 옆 메뉴(시트 카드·설비 변경·시나리오 생성·이력관리)로 오가므로 탭 단추를 두지 않는다(사용자 요구 2026-12-30).
      // 이 화면만 따로 열었을 때는 옆 메뉴가 없으니 탭 단추를 그대로 둔다
      (window.self !== window.top ? '' :
      '<button data-tab="cards" class="' + (view.tab === 'cards' || view.tab === 'sheet' || view.tab === 'diagram' ? 'on' : '') + '" title="공정(시트)별 물질수지 현황과 시트 간 유량 불일치">시트 카드 <small>확인 필요 ' + n(issues) + '</small></button>' +
      '<button data-tab="changes" class="' + (view.tab === 'changes' ? 'on' : '') + '" title="신규 설비·배관 추가, 기존 설비 정보 수정, 배관 유량 변경을 한 화면에서 합니다">설비 변경 <small>' + KIP.requestView.count() + '</small></button>' +
      '<button data-tab="scenario" class="' + (view.tab === 'scenario' ? 'on' : '') + '" title="설비를 골라 그 설비들 사이의 경로와 유량을 고치고 물질수지 변동을 확인합니다">시나리오 생성</button>' +
      '<button data-tab="history" class="' + (view.tab === 'history' ? 'on' : '') + '" title="임시저장한 시나리오와 확정한 변경">이력관리</button>');
  }

  function renderList() {
    var d = data(), esc = KIP.util.esc, box = $('sheetList');
    if (!d) { box.innerHTML = ''; return; }
    var st = analysis().result.status;
    var sel = view.tab === 'sheet' || view.tab === 'cards' || view.tab === 'diagram' ? view : view.tab === 'changes' ? KIP.requestView.selected() : null;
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
    var g = KIP.redistribute.graph(data()), amts = KIP.redistribute.designAmounts(d);
    g.pipes.forEach(function (p) {
      var gone = d.removedPipes[p.key] || (p.from && d.removedEquipment[p.from]) || (p.to && d.removedEquipment[p.to]);
      var now = gone ? 0 : amts[p.key];
      if (now === undefined) return;
      p.texts.forEach(function (t) { if (!t.group) o.byText[t.key] = { old: t.amount, now: gone || !(t.parts || t.join) ? now : KIP.redistribute.textAmount(t, p, amts) }; });
    });
    // 묶음 문구: 설비별 배관이 바뀌거나 없어진 만큼 달라진다
    var all = {};
    Object.keys(amts).forEach(function (k) { all[k] = amts[k]; });
    g.pipes.forEach(function (p) { if (d.removedPipes[p.key] || (p.from && d.removedEquipment[p.from]) || (p.to && d.removedEquipment[p.to])) all[p.key] = 0; });
    g.groups.forEach(function (t) {
      var v = KIP.redistribute.textAmount(t, null, all);
      if (Math.abs(v - t.amount) > 1e-9) o.byText[t.key] = { old: t.amount, now: v };
    });
    d.pipes.forEach(function (p) {
      if (d.removedPipes[p.key] || p.amount === null || KIP.redistribute.isGas(p.material)) return;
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
      (fl.closed || fl.gone ? '<span class="tag">폐쇄(합계 제외)</span>' : '') + (fl.joins ? '<span class="tag gray">합류</span>' : '') + (fl.duplicate ? '<span class="tag gray">중복 표기(합계 제외)</span>' : '') + (fl.remark ? '<span class="tag gray">' + esc(fl.remark) + '</span>' : '');
    return '<tr class="' + (fl.strike || fl.closed || fl.gone ? 'struck' : '') + '">' +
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
    var key = view.tab === 'cards' || view.tab === 'history' || view.tab === 'scenario' ? view.tab : view.tab + ':' + view.file + ':' + view.sheet, keep = box.dataset.key === key ? box.scrollTop : 0;
    rd = designOverlay();
    KIP.requestView.setMode(view.tab === 'scenario' ? 'scenario' : '');
    box.innerHTML = view.tab === 'cards' ? cardsHtml(d) : view.tab === 'diagram' ? diagramHtml(d) : view.tab === 'history' ? KIP.requestView.historyHtml() : view.tab === 'changes' || view.tab === 'scenario' ? KIP.requestView.html() : sheetHtml(d);
    box.dataset.key = key;
    box.scrollTop = keep;
    if (view.tab === 'cards' && view.jump) {
      var cardEl = document.getElementById('pc-' + view.file + '-' + view.sheet);
      if (cardEl) { box.scrollTop += cardEl.getBoundingClientRect().top - box.getBoundingClientRect().top - 12; cardEl.classList.add('hit'); }
    }
    view.jump = false;
    if (view.tab === 'changes' || view.tab === 'scenario') KIP.requestView.afterRender(box);
  }

  function sheetHtml(d) {
    var esc = KIP.util.esc, a = analysis();
    var f = d.files[view.file] || d.files[0], s = f.sheets[view.sheet] || f.sheets[0];
    var fi = d.files.indexOf(f), si = f.sheets.indexOf(s);
    var newHere = changes().design.equipment.filter(function (e) { return e.sheetName === s.name; });
    var html = '<p class="pc-back"><a data-tab-go="cards">← 시트 카드로</a></p><h2>' + esc(s.name) + ' <small>' + esc(f.fileName) + '</small></h2>' +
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

  /* ---------- 시트 카드 (사용자 요구 2026-12-10) ----------
   * "시트 내용"과 "시트 간 대조"를 합친 화면. 시트 한 장이 카드 한 장이다.
   *   총유입 = 그 시트 밖(다른 시트·외부)에서 시트 안 설비로 들어오는 배관의 합, 총유출 = 시트 안 설비에서 밖으로 나가는 배관의 합.
   *   시트 안 설비끼리 오가는 배관은 넣지 않는다(시트 경계 기준, 사용자 결정). 수치는 확정 설계 기준이고, 작업 중인 변경안이 있으면 그 계산 결과를 쓴다.
   *   Bar: 총유입을 기준(100%)으로 두고 총유출이 얼마나 찼는지 그린다. 일치 = 초록, 부족 = 파랑, 초과 = 빨강.
   */
  // 카드의 "공정도": 그 시트를 엑셀 배치 그대로 보기만 한다(사용자 요구 2026-12-10). 확정 설계 기준이고 여기서는 고치지 않는다
  function diagramHtml(d) {
    var esc = KIP.util.esc, f = d.files[view.file] || d.files[0], s = f.sheets[view.sheet] || f.sheets[0], k = d.files.indexOf(f) + ':' + f.sheets.indexOf(s);
    var scene = KIP.sheetEditor.exportScene(f.fileName, s.name), z = view.zoom || 1;
    return '<p class="pc-back"><a data-tab-go="cards">← 시트 카드로</a></p>' +
      '<h2>' + esc(s.name) + ' <small>' + esc(f.fileName.replace(/\.xlsx$/i, '')) + ' · 공정도 보기</small></h2>' +
      '<div class="rq-row pc-viewbar"><span class="note">확정 설계 기준의 공정도입니다. 이 화면에서는 보기만 합니다.</span><span class="spacer"></span>' +
      '<a data-card-sheet="' + k + '" data-to="sheet">문구 상세</a><a data-card-sheet="' + k + '" data-to="changes">설비 변경에서 고치기</a>' +
      '<span>크기 <button class="small" data-dz="-0.1">−</button> <b>' + Math.round(z * 100) + '%</b> <button class="small" data-dz="0.1">＋</button></span></div>' +
      (scene ? '<div class="se-wrap pc-view"><div class="se-inner">' + KIP.sheetEditor.svgHtml(scene, z) + '</div></div>'
        : '<p class="empty">이 시트의 배치를 아직 불러오지 못했거나 표준 양식이 아니어서 공정도를 그릴 수 없습니다. 잠시 뒤 다시 열어 보세요.</p>');
  }

  var CARD_TOL = 0.0051, BAR_MAX = 1.5;      // BAR_MAX: 막대 끝이 기준의 150%
  var LINE_TIP = { '외부 유입': '이 시트 밖(다른 시트·외부)에서 들어온 양', '외부 유출': '이 시트 밖으로 나간 양', '공정 안 순환': '이 시트 안 설비끼리 오가는 양', '공정 차이': '외부 유입 − 외부 유출' };
  // 설비별 유입·유출 합계. 배관을 그냥 더하면 합류 뒤의 양이나 지나가는 배관을 두 번 세므로, 설비 목록 화면과 같은 방법(flowsheet.js balances)으로
  // 공정도 문구를 읽어 더한다. 문구의 수치는 확정 설계·작업 중인 변경안의 값으로 바꾸고, 신규 배관은 문구가 없으니 따로 더한다.
  function nodeBalances(d, list, draft, cards) {
    var dz = changes().design.amounts || {}, amounts = {}, text = {}, added = {}, seen = {};
    // 배관 합계(설비를 눌렀을 때 오른쪽에 보이는 입량·출량과 같은 값)를 따로 둔다
    Object.keys(cards).forEach(function (k) { Object.keys(cards[k].nodes).forEach(function (id) { var nd = cards[k].nodes[id]; nd.pin = nd['in']; nd.pout = nd.out; }); });
    list.forEach(function (x) { if (x.amount !== null && x.amount !== undefined) amounts[x.p.key] = x.amount; });
    list.forEach(function (x) {
      var p = x.p, v = amounts[p.key];
      if (v === undefined) return;
      if (p.isNew) {
        if (KIP.redistribute.isGas(p.material)) return;
        if (p.from) (added[p.from] = added[p.from] || { 'in': 0, out: 0 }).out += v;
        if (p.to) (added[p.to] = added[p.to] || { 'in': 0, out: 0 })['in'] += v;
        return;
      }
      var set = v !== p.permit || dz[p.key] !== undefined || (draft && draft.fixed[p.key] !== undefined);
      (p.texts || []).forEach(function (t) {
        if (t.parts || t.join || t.group) text[t.key] = KIP.redistribute.textAmount(t, p, amounts); else if (set) text[t.key] = v;
      });
    });
    d.files.forEach(function (f, fi) { f.sheets.forEach(function (s, si) {
      var card = cards[fi + ':' + si];
      if (!card) return;
      var bal = KIP.flowsheet.balances({ blocks: s.blocks, flows: s.flows.map(function (fl) {
        var k = fi + ':' + si + ':' + fl.cell;
        if (text[k] === undefined) return fl;
        var copy = {};
        Object.keys(fl).forEach(function (q) { copy[q] = fl[q]; });
        copy.amount = text[k]; copy.standby = false;
        return copy;
      }) }, null, amounts);
      s.blocks.forEach(function (blk) {
        var x = bal[blk.cell], nd = card.nodes[blk.id];
        if (!nd || !(x['in'] || x.out)) return;
        var plus = !seen[blk.id] && added[blk.id] || { 'in': 0, out: 0 }, i = x['in'] + plus['in'], o = x.out + plus.out;
        seen[blk.id] = true;
        // 한 시트에 같은 설비 상자가 둘이면 더 어긋난 쪽을 보여 준다
        if (nd.byText && Math.abs(nd['in'] - nd.out) >= Math.abs(i - o)) return;
        nd['in'] = i; nd.out = o; nd.byText = true;
      });
      s.blocks.forEach(function (blk) { var nd = card.nodes[blk.id]; if (nd && !nd.byText) { nd['in'] = 0; nd.out = 0; } });
    }); });
    // 문구는 그 설비가 있는 시트에 적힌 것만 더한다. 그래서 유량이 상대 설비 쪽에만 적혀 있으면(다른 시트의 유출 문구, 같은 시트라도
    // 받는 설비 옆에만 적힌 유입 문구) 빠지고, 같은 배관을 두 번 적은 문구는 두 번 더해진다. 배관 합계로는 입출량이 맞는 설비라면
    // 배관 합계를 쓴다(설비를 눌렀을 때의 판정과 같게). 예: 유출 쪽 시트에만 30.9 가 적힌 순환 배관(사용자 지적 2026-12-29)
    Object.keys(cards).forEach(function (k) { Object.keys(cards[k].nodes).forEach(function (id) {
      var nd = cards[k].nodes[id];
      if (nd.byText && Math.abs(nd['in'] - nd.out) > CARD_TOL && nd.pin > 0 && Math.abs(nd.pin - nd.pout) <= CARD_TOL) { nd['in'] = nd.pin; nd.out = nd.pout; nd.byPipe = true; }
    }); });
    return text;
  }
  function cardData(d) {
    var p = KIP.app.state.project, b = KIP.redistribute.base(p), req = KIP.requestView.currentRequest(), draft = req && req.status === 'draft' ? req : null;
    var result = draft ? KIP.redistribute.compute(b, draft) : null, idx = KIP.equipEdit.index(draft), byName = {}, cards = {}, files = {};
    d.files.forEach(function (f, fi) { f.sheets.forEach(function (s, si) { if (byName[s.name] === undefined) byName[s.name] = fi + ':' + si; }); });
    function sheetKey(id) { var e = id && idx[id]; return !e ? '' : e.fi >= 0 ? e.fi + ':' + e.si : (byName[e.sheet] || ''); }
    function card(k) { return cards[k] = cards[k] || { 'in': 0, out: 0, loop: 0, nodes: {}, links: {} }; }
    function node(k, id) { var c = card(k); return c.nodes[id] = c.nodes[id] || { 'in': 0, out: 0, links: {} }; }
    var exempt = result ? result.exempt || {} : (p.changes.design.noBalance || {});
    var list = result ? result.all.map(function (x) { return { p: x.p, amount: x.removed ? 0 : x.now }; }) : b.pipes.map(function (x) { return { p: x, amount: x.amount }; });
    list.forEach(function (x) {
      if (KIP.redistribute.isGas(x.p.material)) return;      // 기체(공기) 유량은 정합성 합계에 넣지 않는다
      var v = x.amount === null || x.amount === undefined ? 0 : x.amount, pp = x.p, to = pp.to || (pp.toIds && pp.toIds[0]) || '';
      var sf = sheetKey(pp.from), st = sheetKey(to);
      // 엑셀 파일별 합계도 같은 기준: 그 파일 밖(다른 파일·외부)에서 들어오는 양과 밖으로 나가는 양
      var ff = sf ? sf.split(':')[0] : '', ft = st ? st.split(':')[0] : '';
      if (ff !== ft) {
        if (ff) (files[ff] = files[ff] || { 'in': 0, out: 0, loop: 0 }).out += v;
        if (ft) (files[ft] = files[ft] || { 'in': 0, out: 0, loop: 0 })['in'] += v;
      } else if (ff) (files[ff] = files[ff] || { 'in': 0, out: 0, loop: 0 }).loop += v;      // 파일 안에서 도는 양
      if (sf && sf === st) card(sf).loop += v;      // 시트 안 설비끼리 오가는 양
      if (sf && sf !== st) card(sf).out += v;
      if (st && st !== sf) card(st)['in'] += v;
      if (sf) { var nf = node(sf, pp.from); nf.out += v; if (st && st !== sf) nf.links[st] = true; }
      if (st && pp.to) { var nt = node(st, to); nt['in'] += v; if (sf && sf !== st) nt.links[sf] = true; }
    });
    var text = nodeBalances(d, list, draft, cards);
    return { cards: cards, files: files, draft: draft, idx: idx, exempt: exempt, text: text, byName: byName };
  }
  function cardsHtml(d) {
    var esc = KIP.util.esc, a = analysis(), data = cardData(d), r3 = function (v) { return Math.round(v * 1000) / 1000; };
    var names = {}, total = { all: 0, ok: 0, under: 0, over: 0, cross: 0 }, body = '';
    d.files.forEach(function (f, fi) { f.sheets.forEach(function (s, si) { names[fi + ':' + si] = s.name; }); });
    d.files.forEach(function (f, fi) {
      var part = '', fs = { sheets: 0, bad: 0, eq: 0 };
      f.sheets.forEach(function (s, si) {
        var k = fi + ':' + si, c = data.cards[k] || { 'in': 0, out: 0, loop: 0, nodes: {} }, tin = r3(c['in']), tout = r3(c.out), diff = r3(tout - tin);
        var state = !tin && !tout ? 'none' : Math.abs(diff) <= CARD_TOL ? 'ok' : diff < 0 ? 'under' : 'over';
        // 시트 간 대조: 이 시트의 문구 중 상대 시트와 수치가 다른 것(유량 불일치)과 그 밖의 확인 필요
        var cross = [], other = 0;
        s.flows.forEach(function (fl) {
          var x = a.result.status[k + ':' + fl.cell];
          if (!x || x.status === 'match') return;
          // 확정 설계·변경안에서 두 시트의 수치가 같아졌으면 불일치로 세지 않는다
          function nowOf(key, v) { return data.text[key] === undefined ? v : data.text[key]; }
          var mine = nowOf(k + ':' + fl.cell, fl.amount);
          if (x.status === 'amount' && data.text[k + ':' + fl.cell] !== undefined && x.others.some(function (o) { return Math.abs(nowOf(data.byName[o.sheet] + ':' + o.cell, o.amount) - mine) <= CARD_TOL; })) return;
          if (x.status === 'amount') cross.push({ fl: fl, x: x }); else other++;
        });
        // 설비별 수지: 들어오는 양과 나가는 양이 모두 있는데 서로 다른 설비
        var bad = Object.keys(c.nodes).filter(function (id) {
          var nd = c.nodes[id];
          return !data.exempt[id] && nd['in'] > 0 && nd.out > 0 && Math.abs(nd['in'] - nd.out) > CARD_TOL;
        }).map(function (id) { var nd = c.nodes[id]; return { id: id, gap: r3(nd['in'] - nd.out), links: Object.keys(nd.links) }; })
          .sort(function (x, y) { return Math.abs(y.gap) - Math.abs(x.gap); });
        total.all++; if (state === 'ok' || state === 'none') total.ok++; else total[state]++; if (cross.length) total.cross++;
        fs.sheets++; fs.eq += s.blocks.length; if (state === 'under' || state === 'over' || cross.length || bad.length) fs.bad++;
        if (view.onlyIssues && (state === 'ok' || state === 'none') && !cross.length && !bad.length) return;
        var ratio = tin > 0 ? tout / tin : tout > 0 ? BAR_MAX : 1, pct = tin > 0 ? Math.round(ratio * 1000) / 10 : null;
        var fill = Math.max(state === 'none' ? 0 : 1.5, Math.min(ratio, BAR_MAX) / BAR_MAX * 100);
        var pill = state === 'ok' ? '<span class="pill ok">일치</span>' : state === 'under' ? '<span class="pill pc-under">부족</span>' : state === 'over' ? '<span class="pill error">초과</span>' : '<span class="pill">유량 없음</span>';
        var issues = '';
        if (state === 'under' || state === 'over') issues += '<li>' + (state === 'over' ? '초과' : '부족') + ' 유량 <b>' + fmtAmount(Math.abs(diff)) + '</b> 톤/일 — 시트로 들어오는 양 ' + fmtAmount(tin) + ', 나가는 양 ' + fmtAmount(tout) + '</li>';
        bad.slice(0, 4).forEach(function (n) {
          var e = data.idx[n.id] || {};
          issues += '<li><a data-card-go="' + esc(n.id) + '" title="이 설비가 있는 공정도로 가서 고칩니다"><b>' + esc(n.id) + '</b> ' + esc(e.name || a.names[n.id] || '') + '</a> — 유입이 유출보다 ' + (n.gap > 0 ? fmtAmount(n.gap) + ' 많음' : fmtAmount(-n.gap) + ' 적음') +
            (n.links.length ? ' <small>· 연결 공정: ' + esc(n.links.slice(0, 3).map(function (x) { return names[x] || ''; }).filter(Boolean).join(', ')) + (n.links.length > 3 ? ' 외' : '') + '</small>' : '') + '</li>';
        });
        if (bad.length > 4) issues += '<li>설비 수지 불일치 외 ' + (bad.length - 4) + '건</li>';
        cross.slice(0, 4).forEach(function (q) {
          var fl = q.fl, o = q.x.others[0];
          issues += '<li>시트 간 유량 불일치: ' + (fl.owner ? '<a data-card-go="' + esc(fl.owner) + '" title="이 설비가 있는 공정도로 가서 고칩니다"><b>' + esc(fl.owner) + '</b></a> ' : '') +
            '<span class="cellref">' + esc(fl.cell) + '</span> ' + esc(fl.text) + (o ? ' ↔ ' + esc(o.sheet) + ' <span class="cellref">' + esc(o.cell) + '</span> ' + esc(o.text) : '') + '</li>';
        });
        if (cross.length > 4) issues += '<li>시트 간 유량 불일치 외 ' + (cross.length - 4) + '건</li>';
        // 카드 디자인(사용자 요구 2026-12-10, 참고 화면대로): 번호 · 이름 칸 · 막대 · 설비 집계 · 유량 네 줄 · 상태 줄 · 단추
        var issueCount = (state === 'under' || state === 'over' ? 1 : 0) + bad.length + cross.length;
        var nm = String(s.name).match(/^(.*?)\s*\((.+)\)\s*$/), code = nm ? nm[1] : s.name, label = nm ? nm[2] : '';
        var both = 0, gapSum = 0;
        Object.keys(c.nodes).forEach(function (id) { var nd = c.nodes[id]; if (nd['in'] > 0 && nd.out > 0) both++; });
        bad.forEach(function (n) { gapSum += Math.abs(n.gap); });
        var okCount = Math.max(0, both - bad.length), d2 = r3(tin - tout);
        var good = state !== 'under' && state !== 'over' && !bad.length && !cross.length;
        var statusText = good ? (state === 'none' ? '외부 출입 유량 없음' : '외부 출입 맞음') + ' · 시트 간 유량 일치' + (other ? ' · 그 밖의 확인 ' + other + '건' : '')
          : [state === 'under' ? '유출 부족 ' + fmtAmount(Math.abs(diff)) : state === 'over' ? '유출 초과 ' + fmtAmount(Math.abs(diff)) : '',
            bad.length ? '설비 수지 불일치 ' + bad.length + '곳' : '', cross.length ? '시트 간 유량 불일치 ' + cross.length + '건' : '', other ? '그 밖의 확인 ' + other + '건' : ''].filter(Boolean).join(' · ');
        function line(t, v, cls) { return '<dt title="' + LINE_TIP[t] + '">' + t + '</dt><dd' + (cls ? ' class="' + cls + '"' : '') + '>' + v + '</dd>'; }
        part += '<article class="pc-card ' + state + (good ? ' pc-good' : ' pc-bad') + '" id="pc-' + fi + '-' + si + '">' +
          '<header><b title="' + esc(s.name) + '">' + esc(code) + '</b></header>' +
          '<div class="pc-name" title="' + esc(label || s.name) + '">' + esc(label || ' ') + '</div>' +
          '<div class="pc-bar" title="기준 100% = 외부에서 들어온 양 ' + fmtAmount(tin) + ' 톤/일 · 외부로 나간 양 ' + fmtAmount(tout) + ' 톤/일' + (pct === null ? '' : ' (' + pct + '%)') + '"><i class="fill" style="width:' + fill.toFixed(2) + '%"></i><i class="base" style="left:' + (100 / BAR_MAX).toFixed(2) + '%"></i></div>' +
          '<p class="pc-stat">설비 <b>' + s.blocks.length + '</b> <span>일치 <b>' + okCount + '</b></span> <span>불일치 <b>' + bad.length + '</b></span> <span>시트 간 <b>' + cross.length + '</b></span></p>' +
          '<p class="pc-stat">차이 합계(절대값) <b>' + fmtAmount(r3(gapSum)) + '</b></p>' +
          '<dl class="pc-nums">' + line('외부 유입', fmtAmount(tin)) + line('외부 유출', fmtAmount(tout)) + line('공정 안 순환', fmtAmount(r3(c.loop || 0))) +
          line('공정 차이', (d2 > 0 ? '+' : '') + fmtAmount(d2), state === 'over' ? 'over' : state === 'under' ? 'under' : 'ok') + '</dl>' +
          '<p class="pc-status">' + esc(statusText) + '</p>' +
          (issues ? '<details class="pc-more"><summary>불일치 자세히 <small>' + issueCount + '건</small></summary><ul class="pc-issues">' + issues + '</ul></details>' : '') +
          '<footer><button class="small" data-card-sheet="' + k + '" data-to="sheet">설비 목록</button><button class="small" data-card-sheet="' + k + '" data-to="diagram">공정도</button></footer></article>';
      });
      var ft2 = data.files[fi] || { 'in': 0, out: 0, loop: 0 }, fin = r3(ft2['in']), fout = r3(ft2.out), fd2 = r3(fin - fout), fok = Math.abs(fd2) <= CARD_TOL;
      var fname = f.fileName.replace(/\.xlsx$/i, ''), fm = fname.match(/^(\S+)\s+(.*)$/);
      if (part) body += '<section class="pc-group"><div class="pc-file"><b>' + esc(fm ? fm[1] : fname) + '</b>' + (fm ? '<span class="pc-name" title="' + esc(fm[2]) + '">' + esc(fm[2]) + '</span>' : '') +
        '<em>시트 ' + fs.sheets + ' · 설비 ' + fs.eq + ' · 불일치 시트 <b class="' + (fs.bad ? 'over' : '') + '">' + fs.bad + '</b> · 차이 합계 <b class="' + (fok ? '' : fd2 > 0 ? 'under' : 'over') + '">' + (fd2 > 0 ? '+' : '') + fmtAmount(fd2) + '</b></em></div>' +
        '<div class="pc-sum' + (fok && !fs.bad ? ' good' : '') + '" title="이 엑셀 파일 밖(다른 파일·외부)에서 들어오는 양과 밖으로 나가는 양입니다. 파일 안 시트끼리 오가는 양은 순환으로 따로 셉니다">' +
        '<span>파일 외부 유입 <b>' + fmtAmount(fin) + '</b></span><span>외부 유출 <b>' + fmtAmount(fout) + '</b></span><span>파일 안 순환 <b>' + fmtAmount(r3(ft2.loop || 0)) + '</b></span><span>공정 차이 <b>' + (fd2 > 0 ? '+' : '') + fmtAmount(fd2) + '</b></span>' +
        '<i>' + (fok ? '외부 출입 맞음' : fd2 > 0 ? '외부 유출이 유입보다 ' + fmtAmount(fd2) + ' 적음' : '외부 유출이 유입보다 ' + fmtAmount(-fd2) + ' 많음') + (fs.bad ? ' · 불일치가 있는 시트 ' + fs.bad + '장' : ' · 모든 시트 일치') + ' · 톤/일</i></div>' +
        '<div class="pc-grid">' + part + '</div></section>';
    });
    return '<h2>시트 카드 <small>공정(시트)별 물질수지 현황과 시트 간 유량 불일치</small></h2>' +
      '<p class="note">카드 한 장이 엑셀 시트 한 장입니다. <b>총유입</b>은 그 시트 밖(다른 시트·외부)에서 들어오는 양, <b>총유출</b>은 밖으로 나가는 양의 합이고, 시트 안 설비끼리 오가는 양은 넣지 않습니다. ' +
      '막대는 총유입을 기준(100%)으로 총유출이 얼마나 되는지 보여 줍니다. 수치는 확정 설계 기준이며 (필요시) 배관은 0으로 셉니다.</p>' +
      (data.draft ? '<p class="msg info">작업 중인 변경안 <b>' + esc(data.draft.title || '(제목 없음)') + '</b>의 계산 결과를 반영한 수치입니다. 설비 변경 화면에서 유량을 고치면 여기 수치도 바뀝니다.</p>' : '') +
      '<p class="sums">전체 <b>' + total.all + '</b>장 — <span class="pc-dot ok"></span>일치 <b>' + total.ok + '</b> · <span class="pc-dot under"></span>부족 <b>' + total.under + '</b> · <span class="pc-dot over"></span>초과 <b>' + total.over + '</b> · 시트 간 유량 불일치가 있는 시트 <b>' + total.cross + '</b>' +
      ' &nbsp; <label class="chk"><input type="checkbox" data-card-filter="1"' + (view.onlyIssues ? ' checked' : '') + '> 불일치가 있는 카드만</label></p>' +
      (body || '<p class="empty">해당하는 카드가 없습니다.</p>');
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
