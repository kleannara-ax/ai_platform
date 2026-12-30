/*
 * master-view.js — "설비 마스터" 화면: 목록 표, 검색·조건·정렬, 상세 보기, 엑셀 불러오기
 */
(function (KIP) {
  'use strict';

  var PAGE = 200;
  var $ = function (id) { return document.getElementById(id); };
  var view = { q: '', filterCol: '', filterVal: '', sortCol: -1, sortDir: 1, limit: PAGE, selected: -1 };
  var searchCache = null, searchCacheFor = null;
  var timer = 0;

  function master() { return KIP.app.state.project.master; }

  function init() {
    $('masterSearch').addEventListener('input', function (e) {
      clearTimeout(timer);
      var value = e.target.value;
      timer = setTimeout(function () { view.q = value.trim().toLowerCase(); view.limit = PAGE; renderTable(); }, 150);
    });
    $('masterFilterCol').addEventListener('change', function (e) {
      view.filterCol = e.target.value; view.filterVal = ''; view.limit = PAGE;
      renderFilterValues(); renderTable();
    });
    $('masterFilterVal').addEventListener('change', function (e) {
      view.filterVal = e.target.value; view.limit = PAGE; renderTable();
    });
    $('masterClear').addEventListener('click', function () {
      view.q = ''; view.filterCol = ''; view.filterVal = ''; view.sortCol = -1; view.limit = PAGE;
      $('masterSearch').value = '';
      render();
    });
    $('masterTable').addEventListener('click', function (e) {
      var th = e.target.closest('th[data-col]');
      if (th) {
        var col = Number(th.dataset.col);
        if (view.sortCol === col) view.sortDir = -view.sortDir; else { view.sortCol = col; view.sortDir = 1; }
        renderTable();
        return;
      }
      var more = e.target.closest('[data-more]');
      if (more) { view.limit = more.dataset.more === 'all' ? Infinity : view.limit + PAGE; renderTable(); return; }
      var tr = e.target.closest('tr[data-i]');
      if (tr) { view.selected = Number(tr.dataset.i); renderTable(); renderDetail(); }
    });
    $('btnMasterExport').addEventListener('click', exportAll);
    $('btnMasterImport').addEventListener('click', function () { $('fileMaster').click(); });
    $('fileMaster').addEventListener('change', function (e) {
      var file = e.target.files[0];
      e.target.value = '';
      if (file) importFile(file);
    });
  }

  /* ---------- 전체 설비 엑셀 출력 (사용자 결정 2026-12-16: 검색·조건과 상관없이 전체 설비) ---------- */

  // 공정도에 놓인 설비: 확정 설계 기준(신규·위치 이동 반영, 폐쇄한 설비 제외)
  function sheetRows() {
    var p = KIP.app.state.project, idx = KIP.equipEdit.index(null), sums = {};
    function add(id, f, v) { if (id) { var s = sums[id] = sums[id] || { 'in': 0, out: 0 }; s[f] += v; } }
    KIP.redistribute.base(p).pipes.forEach(function (x) { var v = x.amount || 0; add(x.from, 'out', v); if (x.to) add(x.to, 'in', v); });      // 여러 설비로 묶어 적은 유출은 받는 설비가 정해지지 않아 어느 설비의 유입에도 넣지 않는다
    function n(v) { return Math.round(v * 1e6) / 1e6; }
    var rows = [['설비번호', '설비명', '설비 목적', '환경부 인허가 번호', '용량', '수량', '공정', '시트', '구분', '유입 합계(톤/일)', '유출 합계(톤/일)']];
    Object.keys(idx).sort().forEach(function (id) {
      var e = idx[id], s = sums[id] || { 'in': 0, out: 0 };
      rows.push([e.ids ? e.ids.join(', ') : id, e.name, e.permitName, e.itemNo, e.capacity, e.count, String(e.file || '').replace(/\.xlsx?$/i, '').replace(/\s*★.*$/, ''), e.sheet,
        e.isNew ? '신규(확정)' : e.moved ? '기존 · 위치 이동' : '기존', n(s['in']), n(s.out)]);
    });
    return rows;
  }
  function exportAll() {
    var m = master(), sheets = [], d = new Date();
    if (m) sheets.push({ name: '설비 마스터', rows: [m.columns].concat(m.rows) });
    if (KIP.app.state.project.flowsheets) sheets.push({ name: '공정도 설비', rows: sheetRows() });
    if (!sheets.length) { alert('내보낼 설비가 없습니다.'); return; }
    KIP.xlsxWrite.tables(sheets).then(function (blob) {
      KIP.xlsxWrite.download(blob, '전체 설비 목록_' + d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '.xlsx');
    }).catch(function (err) { alert('엑셀을 만들지 못했습니다.\n\n' + err.message); });
  }

  /* ---------- 엑셀 불러오기 ---------- */

  function importFile(file) {
    file.arrayBuffer().then(KIP.xlsx.readFirstSheet).then(function (sheet) {
      var result = KIP.master.fromSheet(sheet, file.name);
      var m = result.master, d = KIP.master.diff(master(), m);
      var lines = [
        '파일: ' + file.name,
        '첫 번째 시트: ' + sheet.sheetName + (sheet.sheetCount > 1 ? ' (전체 ' + sheet.sheetCount + '개 시트 중 첫 번째만 읽습니다)' : ''),
        '설비 ' + m.rows.length.toLocaleString('ko-KR') + '건, 열 ' + m.columns.length + '개',
        ''
      ];
      if (master()) {
        lines.push('현재 저장된 마스터와 비교: 추가 ' + d.added + ' / 삭제 ' + d.removed + ' / 변경 ' + d.changed + ' / 동일 ' + d.same +
          (d.columnsChanged ? '\n※ 열 구성이 달라졌습니다.' : ''), '');
      }
      if (result.issues.length) lines.push('확인이 필요한 항목:', '- ' + result.issues.join('\n- '), '');
      lines.push('이 내용으로 마스터 데이터를 ' + (master() ? '교체' : '저장') + '할까요?');
      if (!confirm(lines.join('\n'))) return;
      view.selected = -1; view.limit = PAGE;
      KIP.app.setMaster(m);
    }).catch(function (err) {
      alert('마스터 엑셀 불러오기 실패: ' + err.message);
    });
  }

  /* ---------- 표시할 행 고르기 ---------- */

  function searchText(m) {
    if (searchCacheFor !== m.rows) {
      searchCacheFor = m.rows;
      searchCache = m.rows.map(function (r) {
        return r.filter(function (v) { return v !== null; }).join('\u0001').toLowerCase();
      });
    }
    return searchCache;
  }

  function visibleIndexes(m) {
    var text = view.q ? searchText(m) : null;
    var col = view.filterCol === '' ? -1 : Number(view.filterCol);
    var idx = [];
    for (var i = 0; i < m.rows.length; i++) {
      if (text && text[i].indexOf(view.q) === -1) continue;
      if (col >= 0 && view.filterVal !== '') {
        var v = m.rows[i][col];
        if ((v === null ? '\u0000' : String(v)) !== view.filterVal) continue;
      }
      idx.push(i);
    }
    if (view.sortCol >= 0) {
      var c = view.sortCol, dir = view.sortDir;
      idx.sort(function (a, b) {
        var x = m.rows[a][c], y = m.rows[b][c];
        if (x === null || y === null) return x === y ? a - b : x === null ? 1 : -1;   // 빈 값은 항상 뒤로
        if (typeof x === 'number' && typeof y === 'number') return (x - y) * dir || a - b;
        return String(x).localeCompare(String(y), 'ko', { numeric: true }) * dir || a - b;
      });
    }
    return idx;
  }

  /* ---------- 그리기 ---------- */

  function render() {
    var m = master(), esc = KIP.util.esc;
    $('masterCount').textContent = m ? m.rows.length.toLocaleString('ko-KR') : '없음';
    if (KIP.app.state.view !== 'master') return;

    $('masterFilterCol').innerHTML = '<option value="">조건 열 선택…</option>' + (m ? m.columns.map(function (name, i) {
      return '<option value="' + i + '"' + (String(i) === view.filterCol ? ' selected' : '') + '>' + esc(name) + '</option>';
    }).join('') : '');
    renderFilterValues();
    renderTable();
    renderDetail();
  }

  function renderFilterValues() {
    var m = master(), esc = KIP.util.esc, el = $('masterFilterVal');
    if (!m || view.filterCol === '') { el.innerHTML = '<option value="">값 선택…</option>'; el.disabled = true; return; }
    var col = Number(view.filterCol), counts = {};
    m.rows.forEach(function (r) {
      var k = r[col] === null ? '\u0000' : String(r[col]);
      counts[k] = (counts[k] || 0) + 1;
    });
    var keys = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b, 'ko'); });
    el.disabled = false;
    el.innerHTML = '<option value="">전체 (' + keys.length + '종)</option>' + keys.map(function (k) {
      return '<option value="' + esc(k) + '"' + (k === view.filterVal ? ' selected' : '') + '>' +
        (k === '\u0000' ? '(빈 값)' : esc(k)) + ' — ' + counts[k] + '</option>';
    }).join('');
  }

  function renderTable() {
    var m = master(), esc = KIP.util.esc, box = $('masterTable');
    if (!m) {
      $('masterInfo').textContent = '';
      box.innerHTML = '<p class="empty">저장된 마스터 데이터가 없습니다. 오른쪽 위 <b>마스터 엑셀 불러오기</b>로 "전체 목록.xlsx"를 선택하세요.</p>';
      return;
    }
    var idx = visibleIndexes(m), shown = idx.slice(0, view.limit);
    var when = m.source.importedAt ? new Date(m.source.importedAt).toLocaleString('ko-KR') : '';
    $('masterInfo').innerHTML = '<b>' + idx.length.toLocaleString('ko-KR') + '</b> / ' + m.rows.length.toLocaleString('ko-KR') + '건' +
      ' · 원본: ' + esc(m.source.fileName || '?') + ' › ' + esc(m.source.sheetName || '?') + (when ? ' · ' + esc(when) + ' 불러옴' : '');

    var head = '<tr><th class="no">#</th>' + m.columns.map(function (name, i) {
      var mark = view.sortCol === i ? (view.sortDir > 0 ? ' ▲' : ' ▼') : '';
      return '<th data-col="' + i + '" title="클릭하면 정렬">' + esc(name) + mark + '</th>';
    }).join('') + '</tr>';

    var body = shown.map(function (i, n) {
      return '<tr data-i="' + i + '"' + (i === view.selected ? ' class="selected"' : '') + '><td class="no">' + (n + 1) + '</td>' +
        m.rows[i].map(function (v) {
          if (v === null) return '<td></td>';
          return typeof v === 'number' ? '<td class="num">' + v + '</td>' : '<td>' + esc(v) + '</td>';
        }).join('') + '</tr>';
    }).join('');

    var rest = idx.length - shown.length;
    box.innerHTML = '<table><thead>' + head + '</thead><tbody>' +
      (body || '<tr><td class="empty" colspan="' + (m.columns.length + 1) + '">조건에 맞는 설비가 없습니다.</td></tr>') +
      '</tbody></table>' +
      (rest > 0 ? '<div class="more">나머지 ' + rest.toLocaleString('ko-KR') + '건 ' +
        '<button data-more="page">' + Math.min(PAGE, rest) + '건 더 보기</button> <button data-more="all">전체 보기</button></div>' : '');
  }

  function renderDetail() {
    var m = master(), esc = KIP.util.esc, box = $('masterDetail');
    var row = m && view.selected >= 0 ? m.rows[view.selected] : null;
    if (!row) {
      box.innerHTML = '<h2>설비 상세</h2><p class="note">목록에서 설비를 클릭하면 모든 항목을 여기에서 볼 수 있습니다.</p>';
      return;
    }
    var key = row[m.columns.indexOf(m.keyColumn)];
    box.innerHTML = '<h2>설비 상세 <code>' + esc(key) + '</code></h2><dl>' + m.columns.map(function (name, i) {
      return '<dt>' + esc(name) + '</dt><dd' + (row[i] === null ? ' class="none">–' : '>' + esc(row[i])) + '</dd>';
    }).join('') + '</dl>';
  }

  KIP.masterView = { init: init, render: render };
})(window.KIP = window.KIP || {});
