/*
 * scenario-view.js — "시나리오 생성" 화면 (사용자 요구 2026-12-11)
 *   ① 설비를 고른다 → ② 고른 설비들 사이의 경로만 흐름도로 본다(전·후단 설비 영향은 켜고 끌 수 있다)
 *   → ③ 배관 유량을 고친다 → ④ 아래 검증 화면에서 물질수지 변동(어디가 얼마나 늘고 줄었는지, 배출량, 총 유입·유출)을 본다.
 *   시나리오는 작업 중인 변경안(draft)과 같은 구조다(changes.js). 그래서 계산·검증은 설비 변경과 같은 엔진(redistribute.js)을 쓰고,
 *   "시나리오 생성(저장)"은 설비 변경의 시나리오 임시저장과 같은 기록을 남긴다. 고른 설비는 req.scope 에 담겨 함께 저장된다.
 *   화면 전환·단추 연결은 request-view.js 가 한다.
 */
(function (KIP) {
  'use strict';

  var SAME = 0.0051, NEAR_MAX = 80;

  function esc(s) { return KIP.util.esc(s); }
  function fmt(v) { return KIP.changes.fmt(v); }
  function val(x) { return x === null || x === undefined ? 0 : x; }
  function r6(v) { return Math.round(v * 1e6) / 1e6; }
  function signed(v) { v = r6(v); return Math.abs(v) <= SAME ? '0' : (v > 0 ? '+' : '−') + fmt(Math.abs(v)); }
  function dir(v) { return v > SAME ? 'up' : v < -SAME ? 'down' : ''; }

  // 흐름도에 넘기는 상태: 고른 설비(scope)만 그리고, near 가 켜져 있으면 전·후단 설비와 영향 받은 설비까지 그린다
  function state(ui, req) {
    var s = ui.scn = ui.scn || { near: true, depth: 0, extra: {}, scroll: [0, 0] };
    s.scope = req ? req.scope : [];
    s.title = '② 선택 설비 경로';
    return s;
  }

  function html(req, b, result, ui) {
    var head = '<h2>시나리오 생성 <small>설비를 골라 그 설비들 사이의 경로와 유량을 고치고, 물질수지 변동을 확인해 시나리오로 저장합니다</small></h2>';
    if (!req) {
      return head + '<p class="empty">작업 중인 시나리오가 없습니다. <button class="small primary" data-act="scn-new">＋ 새 시나리오 시작</button> ' +
        '<button class="small" data-tab-go="history">시나리오 목록</button></p>';
    }
    var s = state(ui, req), set = {}, info = result.nodeInfo || {};
    req.scope.forEach(function (id) { set[id] = true; });
    function nm(id) { return KIP.redistribute.idText(id) + (info[id] && info[id].name ? ' ' + info[id].name : ''); }

    var out = head +
      '<p class="note">여기서 고친 값은 <b>작업 중인 변경안</b>에만 들어갑니다. 확정 설계와 인허가 기준은 바뀌지 않습니다. 계산과 검증은 <b>설비 변경</b>과 같은 규칙을 씁니다.</p>' +
      '<div class="rq-row scn-top"><label>시나리오 제목 <input data-rf="title" value="' + esc(req.title) + '" placeholder="예: 3호기 백수 회수량 조정" size="40"></label>' +
      '<span class="spacer"></span><button data-tab-go="history" title="저장한 시나리오를 날짜·사용자로 찾고 댓글을 남깁니다">시나리오 목록</button></div>';

    // ① 설비 선택
    out += '<section class="block request"><h3>① 설비 선택 <small>고른 설비 ' + req.scope.length + '개</small></h3><div class="rq-body">' +
      '<div class="rq-row"><label>설비 번호 · 이름 <input id="scnPick" list="rqSug" data-sug="1" autocomplete="off" placeholder="번호나 설비명 일부를 적고 고르세요" size="30"></label> ' +
      '<button class="small primary" data-act="scn-add">＋ 선택에 추가</button>' +
      (req.scope.length ? ' <button class="small" data-act="scn-clear">모두 빼기</button>' : '') + '</div>' +
      (req.scope.length ? '<div class="rq-row chips">' + req.scope.map(function (id) {
        return '<span class="chip' + (info[id] ? '' : ' bad') + '">' + esc(nm(id)) + (info[id] ? '' : ' (공정도에 없음)') + ' <button data-act="scn-del" data-id="' + esc(id) + '" title="선택에서 빼기">✕</button></span>';
      }).join('') + '</div>' : '<p class="empty">경로를 볼 설비를 두 개 이상 고르세요. 고른 설비들 사이를 잇는 배관만 흐름도에 나옵니다.</p>') +
      '</div></section>';

    if (req.scope.length) {
      // ② 흐름도 (flow-diagram.js): 화살표를 누르면 유량을 고친다
      out += '<div class="rq-row scn-near"><label class="chk"><input type="checkbox" data-scn="near"' + (s.near ? ' checked' : '') + '> 전·후단 설비 영향 함께 보기</label>' +
        '<em>끄면 고른 설비들 사이의 경로만, 켜면 고른 설비에 바로 이어진 전단·후단 설비와 이번 변경으로 유량이 달라진 설비까지 함께 그립니다.</em></div>' +
        KIP.flowDiagram.html(req, result, s);

      // ③ 배관 유량
      var inner = [], near = [];
      result.all.forEach(function (x) {
        var p = x.p, f = !!(p.from && set[p.from]), t = !!(p.to && set[p.to]) || (p.toIds || []).some(function (id) { return set[id]; });
        if (f && t) inner.push(x); else if (f || t) near.push(x);
      });
      var HEAD = '<thead><tr><th>출발 설비</th><th>도착 설비</th><th>물질</th><th class="num">기존</th><th class="num">변경 (톤/일)</th><th class="num">증감</th><th></th></tr></thead>';
      var prow = function (x) {
        var p = x.p, d = r6(val(x.now) - val(x.old));
        var from = p.from ? nm(p.from) : (p.fromLabel || '외부'), to = p.to ? nm(p.to) : p.toIds && p.toIds.length ? p.toIds[0] + ' 등 ' + p.toIds.length + '개' : (p.toLabel || '외부');
        return '<tr class="' + (x.isNew ? 'new' : x.removed ? 'gone' : '') + '"><td>' + esc(from) + '</td><td>' + esc(to) + '</td><td>' + esc(p.material || '') + '</td>' +
          '<td class="num">' + (x.old === null ? (x.isNew ? '—' : '(필요시)') : fmt(x.old)) + '</td>' +
          '<td class="num">' + (x.removed ? '0' : '<input class="se-pamt" data-scn-amt="' + esc(x.key) + '" value="' + (x.now === null ? '' : x.now) + '" size="8" inputmode="decimal"' + (x.fixed ? ' data-fixed="1"' : '') +
            ' title="' + (x.isNew ? '이 배관의 유량(톤/일)' : '이 값으로 고정합니다. 비우면 고정을 풀고 계산값으로 돌아갑니다') + '">') + '</td>' +
          '<td class="num ' + dir(d) + '">' + signed(d) + '</td>' +
          '<td>' + (x.isNew ? '<span class="pill new">신규</span> ' : '') + (x.removed ? '<span class="pill error">폐쇄</span> ' : '') +
          (x.fixed && !x.isNew ? '<span class="pill auto">고정</span> <button class="small" data-act="scn-unfix" data-key="' + esc(x.key) + '">되돌리기</button> ' : '') +
          (x.over > 0 ? '<span class="pill warn">기준 초과</span>' : '') + '</td></tr>';
      };
      out += '<section class="block request"><h3>③ 배관 유량 수정 <small>선택 설비 사이 배관 ' + inner.length + '개' + (s.near ? ' · 전·후단 연결 배관 ' + near.length + '개' : '') + '</small></h3><div class="rq-body">' +
        '<p class="note">값을 적으면 그 배관의 유량이 그 값으로 <b>고정</b>되고 나머지는 다시 계산됩니다. 배관을 새로 놓으려면 흐름도 위의 <b>＋ 배관설치</b>를, 배관을 닫으려면 0을 적으세요.</p>' +
        (inner.length ? '<h4>선택 설비 사이 배관</h4><table class="check rq-table scn-pipes">' + HEAD + '<tbody>' + inner.map(prow).join('') + '</tbody></table>'
          : '<p class="empty">고른 설비들 사이를 직접 잇는 배관이 없습니다. 설비를 더 고르거나 <b>전·후단 설비 영향 함께 보기</b>를 켜 보세요.</p>') +
        (s.near && near.length ? '<h4>전·후단 연결 배관 <small>한쪽 끝만 고른 설비인 배관</small></h4><table class="check rq-table scn-pipes">' + HEAD + '<tbody>' + near.slice(0, NEAR_MAX).map(prow).join('') + '</tbody></table>' +
          (near.length > NEAR_MAX ? '<p class="note">' + near.length + '개 가운데 ' + NEAR_MAX + '개만 보였습니다. 나머지는 흐름도의 화살표를 눌러 고칠 수 있습니다.</p>' : '') : '') +
        '</div></section>';
    }

    out += checkHtml(req, result, set, nm);

    var opts = Object.keys(b.nodes).sort().concat(req.addEquipment.map(function (e) { return e.id; }).filter(function (id) { return id && !b.nodes[id]; }));
    ui.nodeOpts = opts.map(function (id) { return [id, b.nodes[id] ? b.nodes[id].name || '' : '신규 설비']; });
    return out + '<datalist id="rqSug"></datalist>';
  }

  // ④ 하단 검증 화면: 물질수지 변동과 검증 결과
  function checkHtml(req, result, set, nm) {
    var t = result.totals, em = { old: 0, now: 0 }, emRows = [];
    result.all.forEach(function (x) {
      var p = x.p, ext = !!p.from && !p.to && !(p.toIds || []).length, isEm = !!x.emission;
      if (ext && isEm) { em.old += val(x.old); em.now += val(x.now); }
      if ((ext || isEm) && (x.isNew || x.removed || Math.abs(val(x.now) - val(x.old)) > SAME)) emRows.push(x);
    });
    em.old = r6(em.old); em.now = r6(em.now);
    var range = null;
    if (req.scope.length) range = KIP.flowDiagram.model(result, { scope: req.scope, near: false, depth: 0, extra: {} }).range;

    function tile(label, o, tip) {
      var d = r6(o.now - o.old);
      return '<div class="scn-tile ' + dir(d) + '" title="' + esc(tip) + '"><span>' + label + '</span><b>' + fmt(o.now) + '</b>' +
        '<small>기존 ' + fmt(o.old) + ' · 증감 <i>' + signed(d) + '</i></small></div>';
    }
    var errors = result.issues.filter(function (x) { return x.level === 'error'; });
    var checks = result.issues.filter(function (x) { return x.level === 'check'; });
    var infos = result.issues.filter(function (x) { return x.level === 'info'; });
    var has = result.rows.length > 0 || Object.keys(req.editEquipment || {}).length > 0 || Object.keys(req.noBalance || {}).length > 0 || req.removeEquipment.length > 0 || (req.memos || []).length > 0;

    var out = '<section class="block request scn-check"><h3>④ 물질수지 변동 · 검증 <small>배관 ' + result.rows.length + '개 · 설비 ' + result.nodes.length + '개가 달라짐</small> ' +
      (!has ? '<span class="pill warn">변경 없음</span>' : errors.length ? '<span class="pill error">검증 불일치 ' + errors.length + '</span>' : '<span class="pill ok">검증 통과</span>') +
      (checks.length ? ' <span class="pill warn">확인 ' + checks.length + '</span>' : '') + '</h3><div class="rq-body">' +
      '<div class="scn-tiles">' +
      tile('총 유입', t.extIn, '공정 전체로 외부에서 들어오는 양(설비 사이를 도는 순환수 제외)') +
      tile('총 유출', t.extOut, '공정 전체에서 외부로 나가는 양(설비 사이를 도는 순환수 제외)') +
      tile('배출량', em, '외부로 나가는 배관 가운데 배출 물질(폐수·폐기물·소음진동·대기)의 합. 폐합성수지·재·배출가스처럼 이름만으로 알 수 없는 것은 나가는 설비의 오른쪽 칸에 그 종류가 있을 때 넣습니다') +
      tile('하천 유입', t.riverIn, '하천에서 끌어 쓰는 양. 이번에 새로 넣는 설비가 쓰는 양만 늘릴 수 있습니다') +
      tile('하천 방류', t.riverOut, '하천으로 방류하는 양. 바뀌면 확정할 수 없습니다') +
      (range ? tile('선택 설비 묶음 유입', range.inn, '고른 설비 묶음으로 밖에서 들어오는 양') + tile('선택 설비 묶음 유출', range.out, '고른 설비 묶음에서 밖으로 나가는 양') : '') +
      '</div><p class="note">단위는 톤/일입니다. 증감은 확정 설계와 비교한 값입니다.</p>' +
      errors.map(function (x) { return '<p class="msg error">' + esc(x.text) + '</p>'; }).join('') +
      checks.map(function (x) { return '<p class="msg warn">확인: ' + esc(x.text) + '</p>'; }).join('') +
      infos.map(function (x) { return '<p class="msg info">' + esc(x.text) + '</p>'; }).join('');

    if (!has) out += '<p class="empty">아직 달라진 값이 없습니다. 위에서 배관 유량을 고치면 어디가 얼마나 늘고 줄었는지 여기에 나옵니다.</p>';
    else {
      // 설비별: 어디가 얼마나 늘고 줄었는지
      var nodes = result.nodes.slice().sort(function (a, c) {
        return Math.max(Math.abs(c.inNow - c.inOld), Math.abs(c.outNow - c.outOld)) - Math.max(Math.abs(a.inNow - a.inOld), Math.abs(a.outNow - a.outOld));
      });
      out += '<h4>설비별 증감 <small>이번 변경으로 유입·유출이 달라진 설비</small></h4>' +
        '<table class="check rq-table"><thead><tr><th>설비</th><th>구분</th><th class="num">유입 기존</th><th class="num">유입 변경</th><th class="num">유입 증감</th><th class="num">유출 기존</th><th class="num">유출 변경</th><th class="num">유출 증감</th><th class="num">수지 차이</th></tr></thead><tbody>' +
        nodes.map(function (n) {
          var di = r6(n.inNow - n.inOld), dout = r6(n.outNow - n.outOld);
          return '<tr class="' + (n.removed ? 'gone' : n.isNew ? 'new' : '') + '"><td><code>' + esc(n.id) + '</code> ' + esc(n.name || '') + (n.isNew ? ' <span class="pill new">신규</span>' : '') + (n.removed ? ' <span class="pill error">폐쇄</span>' : '') + '</td>' +
            '<td>' + (set[n.id] ? '<span class="tag">선택 설비</span>' : '<span class="tag gray">전·후단 영향</span>') + (n.loop ? ' <span class="tag gray">순환 구간</span>' : '') + '</td>' +
            '<td class="num">' + fmt(n.inOld) + '</td><td class="num"><b>' + fmt(n.inNow) + '</b></td><td class="num ' + dir(di) + '">' + signed(di) + '</td>' +
            '<td class="num">' + fmt(n.outOld) + '</td><td class="num"><b>' + fmt(n.outNow) + '</b></td><td class="num ' + dir(dout) + '">' + signed(dout) + '</td>' +
            '<td class="num">' + (n.removed ? '—' : Math.abs(n.gap) > SAME ? (n.loopOk ? signed(n.gap) + ' <small>순환 구간 · 허용</small>' : '<b class="bad">' + signed(n.gap) + '</b>') : '0') + '</td></tr>';
        }).join('') + '</tbody></table>';

      // 배출량: 외부로 나가는 배관과 배출 물질 배관 가운데 달라진 것
      out += '<h4>배출량 변화 <small>외부로 나가는 배관과 배출 물질(폐수·폐기물·소음진동·대기, 설비 오른쪽 칸 기준) 배관 가운데 달라진 것</small></h4>' +
        (emRows.length ? '<table class="check rq-table"><thead><tr><th>출발 설비</th><th>도착 · 배출처</th><th>물질</th><th class="num">기존</th><th class="num">변경</th><th class="num">증감</th></tr></thead><tbody>' +
          emRows.map(function (x) {
            var p = x.p, d = r6(val(x.now) - val(x.old));
            return '<tr><td>' + esc(p.from ? nm(p.from) : (p.fromLabel || '외부')) + '</td><td>' + esc(p.to ? nm(p.to) : p.toIds && p.toIds.length ? p.toIds[0] + ' 등 ' + p.toIds.length + '개' : (p.toLabel || '외부')) + '</td>' +
              '<td>' + esc(p.material || '') + '</td><td class="num">' + (x.old === null ? '—' : fmt(x.old)) + '</td><td class="num"><b>' + (x.now === null ? '—' : fmt(x.now)) + '</b></td>' +
              '<td class="num ' + dir(d) + '">' + signed(d) + (d > SAME ? ' 증가' : d < -SAME ? ' 감소' : '') + '</td></tr>';
          }).join('') + '</tbody></table>'
          : '<p class="empty">배출량이 달라진 배관이 없습니다.</p>');

      // 배관별
      if (result.rows.length) {
        out += '<h4>배관별 증감</h4><table class="check rq-table"><thead><tr><th>배관</th><th class="num">기존(확정 설계)</th><th class="num">변경</th><th class="num">증감</th><th>적용 규칙 · 사유</th></tr></thead><tbody>' +
          result.rows.map(function (r) {
            return '<tr class="' + (r.isNew ? 'new' : r.removed ? 'gone' : '') + '"><td>' + esc(r.name) + (r.isNew ? ' <span class="pill new">신규</span>' : '') + (r.removed ? ' <span class="pill error">폐쇄 · 0</span>' : '') + '</td>' +
              '<td class="num">' + (r.old === null ? (r.isNew ? '—' : '(필요시)') : fmt(r.old)) + '</td><td class="num"><b>' + (r.now === null ? '' : fmt(r.now)) + '</b></td>' +
              '<td class="num ' + dir(r.diff) + '">' + signed(r.diff) + '</td>' +
              '<td>' + esc(r.rules.join(', ')) + (r.notes.length ? '<br><small>' + esc(r.notes.join(' / ')) + '</small>' : '') + '</td></tr>';
          }).join('') + '</tbody></table>';
      }
    }
    out += '<div class="rq-row buttons"><button class="primary" data-act="rq-scn-save" title="지금까지 고른 설비와 고친 유량을 시나리오로 저장합니다">시나리오 생성(저장)</button> ' +
      '<button data-tab-go="history">시나리오 목록</button>' +
      '<em>검증 불일치가 남아 있어도 시나리오로 저장할 수 있습니다. 확정은 <b>설비 변경</b>의 ② 변경안 흐름도 · 확정에서 합니다.</em></div>';
    return out + '</div></section>';
  }

  /* ---------- 입력 처리 ---------- */

  function known(req, id) {
    return !!KIP.redistribute.base(KIP.app.state.project).nodes[id] || req.addEquipment.some(function (e) { return e.id === id; });
  }
  // 적은 글자로 설비를 찾는다: 번호가 정확히 맞거나, 번호·이름에 그 글자가 들어간 설비가 하나뿐일 때
  function resolve(req, ui, text) {
    var q = String(text || '').trim().toUpperCase();
    if (!q) return '';
    if (known(req, q)) return q;
    var hit = (ui.nodeOpts || []).filter(function (o) { return o[0].toUpperCase().indexOf(q) >= 0 || o[1].toUpperCase().indexOf(q) >= 0; });
    return hit.length === 1 ? hit[0][0] : '';
  }
  function add(req, id) {
    if (!id || req.scope.indexOf(id) !== -1) return false;
    req.scope.push(id);
    req.updatedAt = new Date().toISOString();
    return true;
  }

  function onClick(e, req, ui) {
    var btn = e.target.closest('[data-act^="scn-"]');
    if (!btn) return false;
    var act = btn.dataset.act;
    if (act === 'scn-add') {
      var inp = document.getElementById('scnPick'), id = resolve(req, ui, inp ? inp.value : '');
      if (!id) { alert('설비를 찾지 못했습니다. 설비 번호를 끝까지 적거나, 아래에 나오는 목록에서 골라 주세요.'); return true; }
      add(req, id); KIP.app.commit(); return true;
    }
    if (act === 'scn-del') { req.scope = req.scope.filter(function (x) { return x !== btn.dataset.id; }); req.updatedAt = new Date().toISOString(); KIP.app.commit(); return true; }
    if (act === 'scn-clear') { req.scope = []; req.updatedAt = new Date().toISOString(); KIP.app.commit(); return true; }
    if (act === 'scn-unfix') { delete req.fixed[btn.dataset.key]; req.updatedAt = new Date().toISOString(); KIP.app.commit(); return true; }
    return false;
  }

  function onChange(e, req, ui) {
    var t = e.target;
    if (t.id === 'scnPick') {            // 목록에서 고르면 바로 넣는다
      var q = t.value.trim().toUpperCase();
      if (q && known(req, q)) { add(req, q); KIP.app.commit(); }
      return true;
    }
    if (t.dataset.scn === 'near') { state(ui, req).near = t.checked; KIP.app.commit(); return true; }
    if (t.dataset.scnAmt) {
      var key = t.dataset.scnAmt, raw = t.value.trim(), v = raw === '' ? null : Number(raw.replace(/,/g, ''));
      if (v !== null && (!isFinite(v) || v < 0)) { alert('유량은 0 이상의 숫자로 적어 주세요.'); KIP.app.commit(); return true; }
      var np = req.addPipes.filter(function (x) { return 'new:' + x.uid === key; })[0];
      if (np) np.amount = v;
      else if (v === null) delete req.fixed[key];
      else req.fixed[key] = KIP.redistribute.stored(key, v);
      req.updatedAt = new Date().toISOString();
      KIP.app.commit();
      return true;
    }
    return false;
  }

  KIP.scenarioView = { html: html, onClick: onClick, onChange: onChange, state: state };
})(window.KIP = window.KIP || {});
