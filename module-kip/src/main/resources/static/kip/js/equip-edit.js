/*
 * equip-edit.js — 기존 설비 검색·수정 (사용자 요구 2026-12-02)
 *   신규 설비를 만들지 않고, 기존 설비의 기본정보와 연결 배관을 고친다. 화면은 변경안 흐름도(flow-diagram.js)를 그대로 쓴다.
 *   - 검색/수정: 설비명·번호로 찾아 고르면 그 설비 중심의 흐름도를 연다(requestView.editNode).
 *   - 설비 박스 클릭: 설비명·환경부 인허가 번호·용량·수량을 고친다. 연결은 설비 번호(고유 식별자) 기준이라 그대로 유지된다.
 *       기존 설비 → req.editEquipment[번호] 에 바뀐 항목만 담는다. 이 요청의 신규 설비 → req.addEquipment 항목을 직접 고친다.
 *   - ＋ 배관설치: 기준 설비와 방향(유입·유출), 상대 설비를 고른 뒤 반투명 상자를 흐름도에 끌어다 놓으면 req.addPipes 에 배관이 생긴다.
 *   창은 문서에 직접 붙이고 자기 안에서 이벤트를 처리한다(화면을 다시 그려도 다른 화면 코드와 엮이지 않게).
 */
(function (KIP) {
  'use strict';

  function esc(s) { return KIP.util.esc(s === null || s === undefined ? '' : String(s)); }
  function project() { return KIP.app.state.project; }
  function fmt(v) { return KIP.changes.fmt(v); }
  var FIELDS = [['name', '설비명'], ['itemNo', '환경부 인허가 번호'], ['capacity', '용량'], ['count', '수량']];
  var pending = null;      // 배관설치: 끌어다 놓기를 기다리는 배관 { base, dir, target, material }

  /* ---------- 설비 색인: 번호 → 기본정보와 위치 ---------- */

  // req 를 주면 그 요청에서 추가·수정한 내용까지 반영한다. orig 는 이 요청이 고치기 전(확정 설계) 값.
  /* 같은 번호의 상자가 여러 시트(또는 한 시트의 여러 자리)에 그려져 있을 때 그 설비의 자리 (사용자 요구 2026-12-18)
   *   다른 시트에는 옆 상자(유입원·유출처)로만 그려진 것이므로, 가운데 배출시설(방지시설)로 그려진 자리를 고른다.
   *   ① 시트 이름이 설비 번호의 공정·시트 번호로 시작하는 것(번호 I-AB12xxx → 시트 A(B)-01-02)
   *   ② 상자가 그 시트의 배출시설(방지시설) 열에 가까운 것  ③ 먼저 나온 것
   */
  function homeRank(b, s) {
    var m = /^[A-Z]-([A-Z])([A-Z])(\d)(\d)/.exec(b.id), pre = m ? (m[1] === m[2] ? m[1] : m[1] + m[2]) + '-0' + m[3] + '-0' + m[4] : '';
    var col = 0, hc = s.header ? s.header[b.zone] : null;
    String(b.cell || '').replace(/[^A-Z]/g, '').split('').forEach(function (ch) { col = col * 26 + ch.charCodeAt(0) - 64; });
    return [pre && String(s.name || '').indexOf(pre) === 0 ? 1 : 0, typeof hc === 'number' && col ? Math.abs(col - 1 - hc) : 0];
  }
  function index(req) {
    var p = project(), d = (p.changes && p.changes.design) || {}, out = {}, rank = {};
    if (p.flowsheets) p.flowsheets.files.forEach(function (f, fi) {
      f.sheets.forEach(function (s, si) {
        if (s.hidden) return;
        (s.blocks || []).forEach(function (b) {
          if (!b.id) return;
          var L = b.lines || [], r = homeRank(b, s), r0 = rank[b.id];
          if (r0 && !(r[0] > r0[0] || (r[0] === r0[0] && r[1] < r0[1]))) return;
          rank[b.id] = r;
          out[b.id] = { id: b.id, ids: b.ids && b.ids.length > 1 ? b.ids : null, fill: b.fill || '', permitName: L[0] || '', name: L[1] || '', itemNo: L[2] || '', capacity: L[3] || '', count: L[4] || '',
            file: f.fileName, fi: fi, sheet: s.name, si: si, cell: b.cell, isNew: false, kind: 'sheet' };
        });
      });
    });
    Object.keys(d.removedEquipment || {}).forEach(function (id) { delete out[id]; });
    (d.equipment || []).forEach(function (e) {
      out[e.id] = { id: e.id, ids: null, permitName: e.permitName || '', name: e.name || '', itemNo: e.itemNo || '', capacity: e.capacity || '', count: e.count || '',
        file: e.place ? e.place.file : '', fi: -1, sheet: e.sheetName || (e.place ? e.place.sheet : ''), si: -1, isNew: true, kind: 'design' };
    });
    Object.keys(d.equipmentEdits || {}).forEach(function (id) { if (out[id]) { apply(out[id], d.equipmentEdits[id]); moveTo(out[id], d.equipmentEdits[id].move); } });
    Object.keys(out).forEach(function (id) { out[id].orig = pick(out[id]); });
    if (req) {
      (req.addEquipment || []).forEach(function (e) {
        if (!e.id) return;
        out[e.id] = { id: e.id, ids: null, permitName: e.permitName || '', name: e.name || '', itemNo: e.itemNo || '', capacity: e.capacity || '', count: e.count || '',
          file: e.place ? e.place.file : '', fi: -1, sheet: e.sheetName || '', si: -1, isNew: true, kind: 'request' };
        out[e.id].orig = pick(out[e.id]);
      });
      Object.keys(req.editEquipment || {}).forEach(function (id) { if (out[id]) { apply(out[id], req.editEquipment[id]); moveTo(out[id], req.editEquipment[id].move); out[id].edited = true; } });
    }
    // 파일·시트 번호를 못 찾은 신규 설비는 이름으로 다시 찾는다(배치 화면으로 넘어갈 때 쓴다)
    if (p.flowsheets) Object.keys(out).forEach(function (id) {
      var e = out[id];
      if (e.fi >= 0 || !e.file) return;
      p.flowsheets.files.forEach(function (f, fi) { if (f.fileName === e.file) { e.fi = fi; f.sheets.forEach(function (s, si) { if (s.name === e.sheet) e.si = si; }); } });
    });
    return out;
  }
  // 위치를 옮긴 설비: 파일·시트를 새 자리로 바꾸고 원래 자리는 home 에 남긴다
  function moveTo(e, mv) {
    if (!mv) return;
    if (!e.home) e.home = { file: e.file, sheet: e.sheet, fi: e.fi, si: e.si };
    if (mv.after) { e.file = mv.file; e.sheet = mv.sheet; e.fi = -1; e.si = -1; e.moved = mv; }
    else { e.file = e.home.file; e.sheet = e.home.sheet; e.fi = e.home.fi; e.si = e.home.si; delete e.moved; }
  }
  function pick(e) { return { name: e.name, itemNo: e.itemNo, capacity: e.capacity, count: e.count }; }
  var CODE_FIELDS = [['wwCode', '폐수 번호'], ['wasteCode', '폐기물 번호'], ['noiseCode', '소음진동 번호'], ['airCode', '대기 번호']];
  function apply(e, ed) { FIELDS.forEach(function (f) { if (ed && ed[f[0]] !== undefined) e[f[0]] = ed[f[0]]; }); }
  function processName(file) { return String(file || '').replace(/\.xlsx?$/i, '').replace(/\s*★.*$/, ''); }
  function where(e) { return [processName(e.file), e.sheet].filter(Boolean).join(' · '); }

  // 옮긴 자리를 글자로: 공정 · 시트 · 어느 설비 아래
  function spot(mv) {
    var d = project().flowsheets, f = d && d.files.filter(function (x) { return x.fileName === mv.file; })[0], s = f && f.sheets.filter(function (x) { return x.name === mv.sheet; })[0];
    var blk = s && mv.after && (s.blocks || []).filter(function (x) { return x.cell === mv.after; })[0];
    return where(mv) + (blk ? ' · ' + blk.id + ' 아래' : '');
  }

  // 검색: 설비명·번호·인허가 번호·시트명에 낱말이 모두 들어 있는 설비
  function search(idx, q, limit) {
    var words = String(q || '').trim().toUpperCase().split(/\s+/).filter(Boolean), hit = [];
    if (!words.length) return hit;
    Object.keys(idx).sort().some(function (id) {
      var e = idx[id], hay = [e.id, (e.ids || []).join(' '), e.name, e.itemNo, e.permitName, e.sheet, processName(e.file)].join(' ').toUpperCase();
      if (words.every(function (w) { return hay.indexOf(w) >= 0; })) hit.push(e);
      return hit.length >= (limit || 60);
    });
    return hit;
  }
  function resultRows(list, act) {
    if (!list.length) return '<p class="empty">맞는 설비가 없습니다. 설비명이나 관리번호의 일부를 적어 보세요.</p>';
    return '<table class="check ee-list"><thead><tr><th>관리번호</th><th>설비명</th><th>공정 · 시트</th><th>환경부 인허가 번호</th><th>용량 · 수량</th><th></th></tr></thead><tbody>' +
      list.map(function (e) {
        return '<tr><td><b>' + esc(e.id) + '</b>' + (e.ids ? '<br><small>' + esc(e.ids.join(', ')) + '</small>' : '') + (e.isNew ? ' <span class="pill new">신규</span>' : '') + '</td>' +
          '<td>' + esc(e.name) + (e.permitName ? '<br><small>' + esc(e.permitName) + '</small>' : '') + '</td>' +
          '<td>' + esc(where(e)) + '</td><td>' + esc(e.itemNo) + '</td><td>' + esc([e.capacity, e.count].filter(Boolean).join(' · ')) + '</td>' +
          '<td><button class="small primary" data-ee="' + act + '" data-id="' + esc(e.id) + '">선택</button></td></tr>';
      }).join('') + '</tbody></table>' + (list.length >= 60 ? '<p class="note">60개까지만 보여 줍니다. 낱말을 더 적어 좁혀 주세요.</p>' : '');
  }

  /* ---------- 창 띄우기 ---------- */

  function closeModal() { var m = document.querySelector('.ee-back'); if (m) m.parentNode.removeChild(m); }
  function modal(html, wide) {
    closeModal();
    var back = document.createElement('div');
    back.className = 'se-modal-back ee-back';
    back.innerHTML = '<div class="se-modal ee-modal' + (wide ? ' wide' : '') + '">' + html + '</div>';
    back.addEventListener('click', function (e) { if (e.target === back || e.target.closest('[data-ee="close"]')) closeModal(); });
    back.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeModal(); });
    document.body.appendChild(back);
    return back;
  }
  function draft() { var r = KIP.requestView.currentRequest(); return r && r.status === 'draft' ? r : null; }

  // 1) 검색/수정
  function openSearch() {
    var idx = index(draft());
    var m = modal('<h4>설비 검색 · 수정</h4><p class="note">설비명이나 관리번호의 일부를 적으세요. 낱말을 띄어 적으면 모두 들어 있는 설비만 나옵니다(예: <b>mixing 135</b>). 고른 설비를 중심으로 수정용 흐름도가 열립니다.</p>' +
      '<input class="ee-q" placeholder="설비명 · 관리번호 · 인허가 번호 · 시트명" autocomplete="off">' +
      '<div class="ee-results"><p class="empty">검색어를 적으면 결과가 나옵니다.</p></div>' +
      '<div class="se-modal-foot"><button class="small" data-ee="close">닫기</button></div>', true);
    var q = m.querySelector('.ee-q'), box = m.querySelector('.ee-results');
    q.addEventListener('input', function () { box.innerHTML = q.value.trim() ? resultRows(search(idx, q.value), 'pick') : '<p class="empty">검색어를 적으면 결과가 나옵니다.</p>'; });
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-ee="pick"]');
      if (!b) return;
      closeModal();
      KIP.requestView.editNode(b.dataset.id, idx[b.dataset.id]);
    });
    q.focus();
  }

  // 3) 설비 정보 수정
  function openEdit(id) {
    var req = draft();
    if (!req) return;
    var idx = index(req), e = idx[id];
    if (!e) return;
    var m = modal('<h4>설비 정보 수정</h4>' +
      '<p class="note">관리번호 <b>' + esc(e.id) + '</b>' + (e.ids ? ' (' + esc(e.ids.join(', ')) + ')' : '') + (where(e) ? ' · ' + esc(where(e)) : '') + (e.isNew ? ' · 신규 설비' : '') +
      '<br>관리번호는 배관 연결의 기준이라 바꿀 수 없습니다. 아래 항목을 고쳐도 연결된 배관은 그대로 유지됩니다.</p>' +
      '<div class="se-grid">' + FIELDS.map(function (f) {
        return '<label>' + f[1] + (e.orig && e.orig[f[0]] !== e[f[0]] ? ' <small class="ee-was">기존: ' + esc(e.orig[f[0]] || '(없음)') + '</small>' : '') +
          '<input data-f="' + f[0] + '" value="' + esc(e[f[0]]) + '"></label>';
      }).join('') + '</div>' +
      '<p class="note">확정 전에는 변경안에만 담깁니다. 확정하면 설비 정보와 배관·유량 변경이 함께 반영됩니다.</p>' +
      '<div class="se-modal-foot">' + (e.edited ? '<button class="small" data-ee="undo">수정 취소(기존 값으로)</button>' : '') +
      '<button class="small" data-ee="close">취소</button><button class="small primary" data-ee="save">저장</button></div>');
    m.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-ee]');
      if (!b || b.dataset.ee === 'close') return;
      if (b.dataset.ee === 'undo') { delete req.editEquipment[id]; done(req); return; }
      var vals = {};
      Array.prototype.forEach.call(m.querySelectorAll('input[data-f]'), function (inp) { vals[inp.dataset.f] = inp.value.trim(); });
      if (!vals.name) { alert('설비명을 적어 주세요.'); return; }
      if (e.kind === 'request') {                    // 이 요청에서 새로 만든 설비
        var own = req.addEquipment.filter(function (x) { return x.id === id; })[0];
        if (own) FIELDS.forEach(function (f) { own[f[0]] = f[0] === 'itemNo' ? (vals.itemNo || '????') : vals[f[0]]; });
      } else {
        var diff = {};
        FIELDS.forEach(function (f) { if (vals[f[0]] !== e.orig[f[0]]) diff[f[0]] = vals[f[0]]; });
        req.editEquipment = req.editEquipment || {};
        var kept = req.editEquipment[id] || {};        // 설비 정보 창에서 고친 배출 번호는 그대로 둔다
        CODE_FIELDS.forEach(function (f) { if (kept[f[0]] !== undefined) diff[f[0]] = kept[f[0]]; });
        if (kept.move) diff.move = kept.move;
        if (Object.keys(diff).length) req.editEquipment[id] = diff; else delete req.editEquipment[id];
      }
      done(req);
    });
    var first = m.querySelector('input[data-f]');
    if (first) { first.focus(); first.select(); }
  }
  function done(req) { closeModal(); req.updatedAt = new Date().toISOString(); KIP.requestView.adoptNow(); KIP.app.commit(); }

  // 4) ＋ 배관설치
  function openPipe(baseId) {
    var req = draft();
    if (!req) return;
    var idx = index(req), b = KIP.redistribute.base(project()), st = { base: idx[baseId] ? baseId : '', dir: 'in', target: '' };
    var m = modal('<h4>＋ 배관설치 <small>기존 설비 사이에 새 배관을 놓습니다</small></h4>' +
      '<div class="ee-step"><b>① 기준 설비</b> <span class="ee-base"></span> <button class="small" data-ee="base-change">바꾸기</button></div>' +
      '<div class="ee-step"><b>② 방향</b> <label class="chk"><input type="radio" name="eeDir" value="in" checked> 유입 <small>(상대 설비 → 기준 설비)</small></label> ' +
      '<label class="chk"><input type="radio" name="eeDir" value="out"> 유출 <small>(기준 설비 → 상대 설비)</small></label></div>' +
      '<div class="ee-step"><b class="ee-pick-title">③ 연결할 설비</b> <span class="ee-target"></span><br><input class="ee-q" placeholder="설비명 · 관리번호로 검색" autocomplete="off">' +
      '<div class="ee-results"></div></div>' +
      '<div class="ee-step"><b>④ 물질</b> <input class="ee-mat" list="eeMats" placeholder="예: 제지원질" size="18"><datalist id="eeMats"></datalist> <small>같은 물질의 기존 배관끼리 유량을 조절합니다.</small></div>' +
      '<p class="note">확인을 누르면 상대 설비가 반투명 상자로 나옵니다. 그 상자를 흐름도 안으로 끌어다 놓으면 배관이 생깁니다. 유량은 생긴 화살표를 눌러 적습니다.</p>' +
      '<div class="se-modal-foot"><button class="small" data-ee="close">취소</button><button class="small primary" data-ee="pipe-ok">확인</button></div>', true);
    var q = m.querySelector('.ee-q'), box = m.querySelector('.ee-results'), picking = st.base ? 'target' : 'base';
    function name(id) { return id ? esc(id + (idx[id] && idx[id].name ? ' ' + idx[id].name : '')) : '<em>(아직 고르지 않음)</em>'; }
    function paint() {
      m.querySelector('.ee-base').innerHTML = '<b>' + name(st.base) + '</b>';
      m.querySelector('.ee-target').innerHTML = picking === 'base' ? '' : '<b>' + name(st.target) + '</b>';
      m.querySelector('.ee-pick-title').textContent = picking === 'base' ? '① 기준 설비를 먼저 고르세요' : '③ 연결할 설비';
      var mats = {};
      b.pipes.forEach(function (p) { if (p.material && (p.from === st.base || p.to === st.base || p.from === st.target || p.to === st.target)) mats[p.material] = true; });
      m.querySelector('#eeMats').innerHTML = Object.keys(mats).sort().map(function (x) { return '<option value="' + esc(x) + '">'; }).join('');
    }
    paint();
    q.addEventListener('input', function () { box.innerHTML = q.value.trim() ? resultRows(search(idx, q.value, 30), 'choose') : ''; });
    m.addEventListener('change', function (e) { if (e.target.name === 'eeDir') st.dir = e.target.value; });
    m.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-ee]');
      if (!btn) return;
      var act = btn.dataset.ee;
      if (act === 'base-change') { picking = 'base'; st.base = ''; q.value = ''; box.innerHTML = ''; paint(); q.focus(); }
      else if (act === 'choose') {
        if (picking === 'base') { st.base = btn.dataset.id; picking = 'target'; } else st.target = btn.dataset.id;
        q.value = ''; box.innerHTML = ''; paint();
      }
      else if (act === 'pipe-ok') {
        var mat = m.querySelector('.ee-mat').value.trim();
        if (!st.base || !st.target) { alert('기준 설비와 연결할 설비를 모두 골라 주세요.'); return; }
        if (st.base === st.target) { alert('같은 설비끼리는 연결할 수 없습니다.'); return; }
        if (!mat) { alert('물질을 적어 주세요.'); return; }
        pending = { base: st.base, dir: st.dir, target: st.target, material: mat, uid: req.uid };
        closeModal();
        KIP.app.commit();
      }
    });
    q.focus();
  }

  // 끌어다 놓기를 기다리는 반투명 상자(흐름도 위쪽에 놓인다)
  function pendingHtml(req) {
    if (!pending || !req || pending.uid !== req.uid) return '';
    var idx = index(req), t = idx[pending.target] || { id: pending.target, name: '' }, bs = idx[pending.base] || { id: pending.base, name: '' };
    var from = pending.dir === 'in' ? t : bs, to = pending.dir === 'in' ? bs : t;
    return '<div class="ee-pending"><div class="ee-ghost" data-eedrag="1" title="흐름도 안으로 끌어다 놓으세요"><b>' + esc(t.id) + '</b><span>' + esc(t.name) + '</span></div>' +
      '<div class="ee-pending-text"><b>' + (pending.dir === 'in' ? '유입' : '유출') + ' 배관 설치 대기</b> · ' + esc(from.id + ' ' + from.name) + ' → ' + esc(to.id + ' ' + to.name) + ' · ' + esc(pending.material) +
      '<br><small>왼쪽 반투명 상자를 아래 흐름도 안으로 끌어다 놓으면 배관이 생깁니다.</small></div>' +
      '<button class="small" data-act="ee-pending-cancel">취소</button></div>';
  }
  function dropPending() {
    var req = draft();
    if (!pending || !req || pending.uid !== req.uid) return;
    var p = KIP.changes.createPipe();
    if (pending.dir === 'in') { p.from = pending.target; p.to = pending.base; } else { p.from = pending.base; p.to = pending.target; }
    p.material = pending.material; p.amount = null;
    req.addPipes.push(p);
    KIP.requestView.ui.extra[pending.target] = true;      // 상대 설비가 화면에 없으면 펼쳐서 보여 준다
    pending = null;
    req.updatedAt = new Date().toISOString();
    KIP.requestView.adoptNow();
    KIP.app.commit();
  }

  // 끌기: 반투명 상자를 잡으면 따라다니는 상자를 만들고, 흐름도(.fd-wrap) 위에서 놓으면 배관을 만든다
  var drag = null, hooked = false;
  function hook() {
    if (hooked) return;
    hooked = true;
    document.addEventListener('pointerdown', function (e) {
      var el = e.target.closest ? e.target.closest('[data-eedrag]') : null;
      if (!el || e.button !== 0) return;
      var r = el.getBoundingClientRect(), g = el.cloneNode(true);
      g.removeAttribute('data-eedrag');
      g.className = 'ee-ghost ee-flying';
      g.style.width = r.width + 'px';
      document.body.appendChild(g);
      drag = { g: g, dx: e.clientX - r.left, dy: e.clientY - r.top };
      move(e);
      e.preventDefault();
    });
    document.addEventListener('pointermove', function (e) { if (drag) move(e); });
    document.addEventListener('pointerup', function (e) {
      if (!drag) return;
      var g = drag.g;
      drag = null;
      g.parentNode.removeChild(g);
      var wrap = document.querySelector('.fd-wrap');
      Array.prototype.forEach.call(document.querySelectorAll('.fd-wrap.ee-over'), function (x) { x.classList.remove('ee-over'); });
      if (wrap && inside(wrap, e)) dropPending();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && drag) { drag.g.parentNode.removeChild(drag.g); drag = null; } });
  }
  function inside(el, e) { var r = el.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; }
  function move(e) {
    drag.g.style.left = (e.clientX - drag.dx) + 'px'; drag.g.style.top = (e.clientY - drag.dy) + 'px';
    var wrap = document.querySelector('.fd-wrap');
    if (wrap) wrap.classList.toggle('ee-over', inside(wrap, e));
  }

  // 변경 요청 화면의 클릭 처리에서 부른다. 처리했으면 true
  function onClick(e) {
    var btn = e.target.closest('[data-act^="ee-"]');
    if (!btn) return false;
    var act = btn.dataset.act;
    if (act === 'ee-search') openSearch();
    else if (act === 'ee-pipe') openPipe(KIP.requestView.ui.pickNode || '');
    else if (act === 'ee-pending-cancel') { pending = null; KIP.app.commit(); }
    return true;
  }

  // 변경표 아래에 붙이는 "설비 정보 수정" 목록
  function editsHtml(req) {
    var ids = Object.keys(req.editEquipment || {});
    if (!ids.length) return '';
    var idx = index(req);
    return '<h4>설비 정보 수정 <small>' + ids.length + '개 · 확정하면 함께 반영됩니다</small></h4><table class="check rq-table"><thead><tr><th>설비</th><th>항목</th><th>기존</th><th>변경</th><th></th></tr></thead><tbody>' +
      ids.sort().map(function (id) {
        var e = idx[id], ed = req.editEquipment[id], keys = FIELDS.concat(CODE_FIELDS).filter(function (f) { return ed[f[0]] !== undefined; });
        var was = {};
        FIELDS.forEach(function (f) { was[f[0]] = e && e.orig ? e.orig[f[0]] : ''; });
        var codes = KIP.sheetEditor && KIP.sheetEditor.emissionCodes ? KIP.sheetEditor.emissionCodes(id) : {};
        CODE_FIELDS.forEach(function (f) { was[f[0]] = codes[f[0]] || ''; });
        if (ed.move) {       // 위치 이동도 한 줄로 보여 준다
          var dMove = ((project().changes.design.equipmentEdits || {})[id] || {}).move, from = e && e.home ? e.home : e || {};
          keys = keys.concat([['move', '설치 위치']]);
          was.move = dMove && dMove.after ? spot(dMove) : where(from) + ' · 원래 자리';
          ed = Object.assign({}, ed, { move: ed.move.after ? spot(ed.move) : where(from) + ' · 원래 자리' });
        }
        return keys.map(function (f, i) {
          return '<tr>' + (i ? '' : '<td rowspan="' + keys.length + '"><b>' + esc(id) + '</b>' + (e ? '<br><small>' + esc(where(e)) + '</small>' : '') + '</td>') +
            '<td>' + f[1] + '</td><td>' + esc(was[f[0]]) + '</td><td><b>' + esc(ed[f[0]]) + '</b></td>' +
            (i ? '' : '<td rowspan="' + keys.length + '"><button class="small" data-act="fd-eq" data-id="' + esc(id) + '">고치기</button></td>') + '</tr>';
        }).join('');
      }).join('') + '</tbody></table>';
  }

  KIP.equipEdit = { spot: spot, index: index, search: search, openSearch: openSearch, openEdit: openEdit, openPipe: openPipe, pendingHtml: pendingHtml, editsHtml: editsHtml,
    onClick: onClick, hook: hook, fmt: fmt, cancelPending: function () { pending = null; } };
})(window.KIP = window.KIP || {});
