/*
 * request-view.js — "변경 요청" 화면 (공정도 원본 화면의 변경 요청 탭)
 *   한 화면에서: 변경 요청 입력 → 유량 계산(미리보기) → 영향 검토(변경표) → 확정
 *   입력을 바꿀 때마다 확정 설계에서 새로 계산한다. 확정하기 전에는 확정 설계와 인허가 기준을 바꾸지 않는다.
 *   계산 규칙은 redistribute.js, 저장 구조는 changes.js 참고.
 */
(function (KIP) {
  'use strict';

  var ui = { open: null, pickNode: '', depth: 0, extra: {}, scroll: [0, 0], step: 'place', se: null };

  function project() { return KIP.app.state.project; }
  function changes() { return project().changes; }
  // 배관의 출발(from)·도착(to)이 "관리번호 없음"인지: 체크해 둔 상태이거나, 번호 없이 이름만 적혀 있을 때
  function noId(p, side) {
    var k = p.uid + side;
    return ui.noId && k in ui.noId ? !!ui.noId[k] : (!p[side] && !!p[side + 'Label']);
  }
  // "끼워 넣기"로 만든 경유 배관(p.via)의 한쪽 끝이 번호도 이름도 없이 비어 있으면 원래대로 되돌린다.
  // (예전 "관리번호 없음" 체크박스가 켰다 끄는 것만으로 번호를 지우던 때 생긴 끊긴 배관을 살린다)
  function repairVia(req, b) {
    var isNew = {}, n = 0;
    req.addEquipment.forEach(function (e) { if (e.id) isNew[e.id] = true; });
    req.addPipes.forEach(function (p) {
      if (!p.via) return;
      var o = b.pipes.filter(function (x) { return x.key === p.via; })[0];
      if (!o) return;
      var mate = req.addPipes.filter(function (x) { return x !== p && x.via === p.via; })[0];
      var eqId = isNew[p.from] ? p.from : isNew[p.to] ? p.to : mate ? (isNew[mate.from] ? mate.from : isNew[mate.to] ? mate.to : '') : '';
      var noFrom = !p.from && !p.fromLabel, noTo = !p.to && !p.toLabel;
      if (!noFrom && !noTo) return;
      if (noFrom && noTo) return;                       // 양쪽 다 비면 어느 쪽 배관인지 알 수 없다
      if (noTo) p.to = p.from === eqId ? o.to : eqId;   // 신규 → (비어 있음) 이면 원래 도착 설비, 앞 설비 → (비어 있음) 이면 신규 설비
      else p.from = p.to === eqId ? o.from : eqId;
      if (!p.from || !p.to) { if (noTo) p.to = ''; else p.from = ''; return; }
      if (p.to === eqId && p.from === o.from && !p.replaces.length) p.replaces = [{ pipe: o.key, amount: null, toStandby: false }];
      n++;
    });
    if (n) req.updatedAt = new Date().toISOString();
    return n;
  }
  // 체크박스로 가려 둔 값(번호 또는 이름) 보관분을 버린다: 보이는 칸에 직접 적었을 때 부른다
  function dropKeep(k, what) {
    var keep = ui.keep && ui.keep[k];
    if (!keep) return;
    if (what === 'id') { delete keep.id; delete keep.replaces; } else delete keep.label;
  }
  function current() {
    var found = changes().requests.filter(function (r) { return r.uid === ui.open; })[0];
    return found || (ui.temp && ui.temp.uid === ui.open ? ui.temp : null);     // ui.temp: 시트를 골라 열었지만 아직 내용이 없어 목록에 넣지 않은 초안
  }
  function touch(req) { req.updatedAt = new Date().toISOString(); KIP.app.commit(); }
  function numOrNull(v) { v = String(v).trim(); if (v === '') return null; var n = Number(v.replace(/,/g, '')); return isFinite(n) ? n : null; }

  function pipeText(p, b, withAmount) {
    function nm(id) { return KIP.redistribute.idText(id) + (b.nodes[id] && b.nodes[id].name ? ' ' + b.nodes[id].name : ''); }
    var from = p.from ? nm(p.from) : (p.fromLabel || '외부');
    var to = p.to ? nm(p.to) : p.toIds && p.toIds.length ? p.toIds[0] + ' 등 ' + p.toIds.length + '개' : (p.toLabel || '외부');
    return from + ' → ' + to + ' · ' + p.material + (withAmount ? ' · ' + (p.amount === null ? '(필요시)' : KIP.changes.fmt(p.amount)) : '');
  }

  /* ---------- 그리기 ---------- */

  function html() {
    var esc = KIP.util.esc, fmt = KIP.changes.fmt, list = changes().requests.filter(shown), req = current();
    var b = KIP.redistribute.base(project());
    // 시나리오 생성 탭(사용자 요구 2026-12-11): 같은 작업본을 설비 선택 중심으로 보여 준다 (scenario-view.js)
    if (ui.mode === 'scenario') {
      if (!req || req.status !== 'draft') return KIP.scenarioView.html(null, b, null, ui);
      repairVia(req, b);
      return KIP.scenarioView.html(req, b, KIP.redistribute.compute(b, req), ui);
    }
    var d = changes().design;
    var designCount = Object.keys(d.amounts).length + Object.keys(d.removedPipes).length + d.pipes.length;
    var out = '<h2>설비 변경 <small>설비·배관을 추가하거나 기존 설비를 수정하고 전·후단 유량을 조정합니다</small></h2>' +
      '<p class="note">순서: <b>입력</b> → <b>유량 계산</b>(입력할 때마다 자동) → <b>영향 검토</b>(변경표) → <b>확정</b>. ' +
      '확정하기 전에는 아무 값도 바뀌지 않습니다. 엑셀에서 읽은 <b>인허가 기준 최대량</b>은 확정해도 바뀌지 않으며 상한으로만 씁니다. ' +
      '지금 확정 설계는 인허가 기준과 ' + (designCount ? '<b>' + designCount + '곳</b>이 다릅니다.' : '같습니다.') + '</p>';

    out += '<table class="check"><thead><tr><th>제목</th><th>상태</th><th>내용</th><th>수정한 때</th><th></th></tr></thead><tbody>' +
      (list.length ? list.map(function (r) {
        var what = [r.addEquipment.length ? '설비 추가 ' + r.addEquipment.length : '', r.waitEquipment.length ? '배치 대기 ' + r.waitEquipment.length : '', r.addPipes.length ? '배관 추가 ' + r.addPipes.length : '',
          r.removeEquipment.length ? '설비 폐쇄 ' + r.removeEquipment.length : '', r.removePipes.length ? '배관 제거 ' + r.removePipes.length : '',
          Object.keys(r.fixed).length ? '고정 ' + Object.keys(r.fixed).length : '', Object.keys(r.editEquipment || {}).length ? '설비 정보 수정 ' + Object.keys(r.editEquipment).length : '', (r.memos || []).length ? '메모 ' + r.memos.length : ''].filter(Boolean).join(' · ') || '(내용 없음)';
        return '<tr class="' + (r.uid === ui.open ? 'on' : '') + '"><td>' + esc(r.title || '(제목 없음)') + '</td>' +
          '<td>' + (r.status === 'confirmed' ? '<span class="pill ok">확정</span>' : '<span class="pill warn">작업 중</span>') + '</td>' +
          '<td>' + esc(what) + '</td><td>' + esc(localTime(r.confirmedAt || r.updatedAt)) + '</td>' +
          '<td><button class="small" data-act="rq-open" data-uid="' + esc(r.uid) + '">' + (r.uid === ui.open ? '닫기' : '열기') + '</button>' +
          ' <button class="small danger" data-act="rq-del-row" data-uid="' + esc(r.uid) + '" title="' + (r.status === 'draft' ? '이 요청에 담긴 변경 내용(설비·배관·유량 지정)을 한 번에 지웁니다' : '확정된 요청을 지우고, 확정 설계에서 이 요청이 바꾼 부분을 되돌립니다') + '">삭제</button></td></tr>';
      }).join('') : '<tr><td colspan="5" class="empty">변경 요청이 없습니다. 왼쪽에서 시트를 고르면 시작됩니다.</td></tr>') + '</tbody></table>';

    if (!req) return out + '<div class="rq-steps">' + KIP.sheetEditor.findHtml(ui) + '</div><p class="empty">왼쪽 목록에서 <b>공정·시트</b>를 고르면 그 시트가 엑셀 배치 그대로 나오고, 거기서 설비를 추가할 수 있습니다. 저장된 요청은 위 표의 <b>열기</b>로 다시 엽니다.</p>';
    // 확정된 요청을 열어 둔 화면에서도 새 변경을 어디서 시작하는지 보이게 한다(사용자 요구 2026-12-10)
    if (req.status === 'confirmed') return out + '<div class="rq-steps">' + KIP.sheetEditor.findHtml(ui) + '</div>' +
      '<p class="note">새 변경을 시작하려면 왼쪽 목록에서 <b>공정·시트</b>를 고르세요. 그 시트가 엑셀 배치 그대로 나오고, 거기서 설비를 추가할 수 있습니다.</p>' + confirmedHtml(req);

    repairVia(req, b);
    var result = KIP.redistribute.compute(b, req);
    var steps =[['place', '① 설비 배치'], ['review', '② 변경안 흐름도 · 확정']];
    out += '<div class="rq-steps">' + steps.map(function (s) { return '<button data-act="rq-step" data-step="' + s[0] + '" class="' + (ui.step === s[0] ? 'on' : '') + '">' + s[1] + '</button>'; }).join('<i>→</i>') + '' + (ui.step === 'place' ? '' : ' ' + KIP.sheetEditor.findHtml(ui)) + '</div>';
    if (ui.step === 'place') return out + KIP.sheetEditor.html(req, b, ui, result) + scnBar();
    var sheets = [];
    if (project().flowsheets) project().flowsheets.files.forEach(function (f) { f.sheets.forEach(function (s) { sheets.push(s.name); }); });

    var inputMark = out.length;
    out += '<section class="block request"><h3>변경 요청 입력 <span class="pill warn">초안</span></h3><div class="rq-body">' +
      '<div class="rq-row"><label>제목 <input data-rf="title" value="' + esc(req.title) + '" placeholder="예: 탈수기 증설" size="40"></label> ' +
      '<label class="chk"><input type="checkbox" data-rf="autoRatio"' + (req.autoRatio ? ' checked' : '') + '> 기존 배관의 비율 자동 조절</label>' +
      '<em>켜면 남은 유량을 조정 가능한 기존 배관에 확정 설계 비율대로 나눕니다. 끄면 배관 유량을 직접 지정하고, 미배분량만 알려 줍니다.</em></div>';

    // 1) 신규 설비
    out += '<h4>① 추가할 설비</h4>' +
      (req.addEquipment.length ? '<table class="rq"><thead><tr><th>인허가 관리번호 *</th><th>시설명</th><th>들어갈 시트</th><th>유입 한도(톤/일)</th><th>환경부 인허가 번호</th><th>설비 용량</th><th></th></tr></thead><tbody>' +
        req.addEquipment.map(function (e, i) {
          var bad = e.id && !KIP.changes.ID_FORMAT.test(e.id);
          return '<tr data-eq="' + i + '"><td><input data-ef="id" value="' + esc(e.id) + '" placeholder="예: C-PW12099"' + (bad ? ' class="bad" title="형식: 영문 1자 - 영문 2자 + 숫자 5~6자"' : '') + '></td>' +
            '<td><input data-ef="name" value="' + esc(e.name) + '" placeholder="예: SCREW PRESS #2" size="26"></td>' +
            '<td><select data-ef="sheetName"><option value="">(미정)</option>' + sheets.map(function (s) { return '<option' + (s === e.sheetName ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '</select></td>' +
            '<td><input data-ef="limit" value="' + (e.limit === null ? '' : e.limit) + '" placeholder="비우면 검사 안 함" size="10"></td>' +
            '<td><input data-ef="itemNo" value="' + esc(e.itemNo === '????' ? '' : e.itemNo) + '" placeholder="예: TK-135-007" title="직접 정해 적습니다. 비우면 ????로 표시됩니다." size="12"></td>' +
            '<td><input data-ef="capacity" value="' + esc(KIP.changes.capacityText(e.capacity).replace('㎥', '')) + '" inputmode="decimal" placeholder="숫자" size="7"> ㎥</td>' +
            '<td><button class="small" data-act="eq-del" data-i="' + i + '">✕</button></td></tr>';
        }).join('') + '</tbody></table>' : '') +
      '<button class="small" data-act="eq-add">＋ 설비 추가</button>';

    // 각 줄 아래에 "그래서 기존 배관이 어떻게 되는지"를 한 줄로 적는다(사용자 요구 2026-12-02)
    function takeNote(p, r, b, result) {
      if (!r) return '→ 기존 배관에서 가져오지 않습니다. 이 배관의 유량만큼 <b>새로 늘어나는 양</b>으로 계산합니다.';
      var o = b.pipes.filter(function (x) { return x.key === r.pipe; })[0];
      if (!o) return '→ 고른 기존 배관을 찾을 수 없습니다.';
      var st = (result.all || []).filter(function (x) { return x.key === r.pipe; })[0];
      var old = o.amount === null || o.amount === undefined ? null : o.amount;
      if (old === null) return '→ <b>' + esc(pipeText(o, b, false)) + '</b> 은(는) 수치가 없는 (필요시) 배관이라 가져올 양이 없습니다(0으로 계산).';
      var moved = r.amount === null || r.amount === undefined ? old : r.amount, now = st && st.now !== null && st.now !== undefined ? st.now : old - moved;
      return '→ <b>' + esc(pipeText(o, b, false)) + '</b> 에서 <b>' + fmt(moved) + '</b>' + (r.amount === null || r.amount === undefined ? '(전부)' : '') + ' 을(를) 가져옵니다. 기존 배관: ' + fmt(old) + ' → <b>' + fmt(Math.round(now * 1e6) / 1e6) + '</b>' +
        (r.toStandby ? ' · 수치 없이 (필요시) 배관으로 남깁니다' : '') +
        (p.via && p.via === r.pipe ? ' <em>· 설비 배치에서 "이 배관 중간에 끼워 넣기"를 골라 자동으로 지정된 것입니다</em>' : '') +
        (p.amount !== null && Math.abs(p.amount - moved) > 1e-9 ? ' <span class="bad">· 이 배관의 유량(' + fmt(p.amount) + ')과 가져오는 양(' + fmt(moved) + ')이 다릅니다' + (p.amount > moved ? ' — 차이 ' + fmt(Math.round((p.amount - moved) * 1e6) / 1e6) + ' 은(는) 새로 늘어나는 양' : '') + '</span>' : '');
    }
    // 출발·도착 칸: 평소에는 설비 번호만, "관리번호 없음"을 체크하면 이름 칸만 보인다
    function endCell(p, side, hint) {
      var none = noId(p, side);
      return '<td>' + (none
        ? '<input data-pf="' + side + 'Label" value="' + esc(p[side + 'Label']) + '" placeholder="' + hint + '" size="18">'
        : '<input data-pf="' + side + '" value="' + esc(p[side]) + '" list="rqSug" data-sug="1" autocomplete="off" placeholder="설비 번호 직접 입력" title="번호나 설비명 일부를 적으면 맞는 설비가 아래에 나옵니다. 목록에서 고르지 않고 끝까지 직접 적어도 됩니다." size="14">') +
        '<br><label class="chk rq-noid" title="설비가 아니어서 관리번호가 없는 상대(외부 유입, 별도 배출, 손실 등)일 때 체크하고 이름을 적습니다"><input type="checkbox" data-pf="' + side + 'NoId"' + (none ? ' checked' : '') + '> 관리번호 없음</label></td>';
    }
    // 2) 신규 배관
    out += '<h4>② 추가할 배관 <small>전단 설비별 공급량, 후단 설비별 수취량을 배관 한 줄씩 적습니다. 설비 번호를 비우면 외부(별도 유입·배출·손실)입니다.</small></h4>' +
      (req.addPipes.length ? '<table class="rq"><thead><tr><th>출발 설비</th><th>도착 설비</th><th>물질 *</th><th>유량(톤/일) *</th><th>어느 배관에서 가져오나</th><th>얼마를 가져오나</th><th title="체크하면 가져온 뒤 기존 배관을 수치 없이 (필요시) 배관으로 남깁니다. 체크하지 않으면 남은 수치로 남습니다.">가져온 뒤 기존 배관을<br>(필요시)로 남김</th><th></th></tr></thead><tbody>' +
        req.addPipes.map(function (p, i) {
          var cands = b.pipes.filter(function (x) { return (p.from && x.from === p.from) || (p.to && x.to === p.to); });
          var r = p.replaces[0] || null;
          return '<tr data-pipe="' + i + '">' +
            endCell(p, 'from', '출처 이름 (예: 외부 유입)') + endCell(p, 'to', '처리처 이름 (예: 별도 배출)') +
            '<td><input data-pf="material" value="' + esc(p.material) + '" list="rqMats" placeholder="예: 일반폐수" size="12"></td>' +
            '<td><input data-pf="amount" value="' + (p.amount === null ? '' : p.amount) + '" size="9"></td>' +
            '<td><select data-pf="replace"><option value="">(가져오지 않음: 새로 늘어나는 유량)</option>' + cands.map(function (x) {
              return '<option value="' + esc(x.key) + '"' + (r && r.pipe === x.key ? ' selected' : '') + '>' + esc(pipeText(x, b, true)) + '</option>';
            }).join('') + '</select></td>' +
            '<td><input data-pf="replaceAmount" value="' + (r && r.amount !== null ? r.amount : '') + '" placeholder="비우면 전부" size="8"' + (r ? '' : ' disabled') + '></td>' +
            '<td class="c"><input type="checkbox" data-pf="toStandby"' + (r && r.toStandby ? ' checked' : '') + (r ? '' : ' disabled') + '></td>' +
            '<td><button class="small" data-act="pipe-del" data-i="' + i + '">✕</button></td></tr>' +
            '<tr class="rq-result"><td colspan="8">' + takeNote(p, r, b, result) + '</td></tr>';
        }).join('') + '</tbody></table>' : '') +
      '<button class="small" data-act="pipe-add">＋ 배관 추가</button>';

    // 3) 제거, 고정, 총량 유지
    var pickPipes = ui.pickNode ? b.pipes.filter(function (x) { return x.from === ui.pickNode || x.to === ui.pickNode; }) : [];
    function chip(text, act, attr) { return '<span class="chip">' + esc(text) + ' <button data-act="' + act + '" ' + attr + '>✕</button></span>'; }
    var byKey = {};
    b.pipes.forEach(function (x) { byKey[x.key] = x; });
    out += '<h4>③ 폐쇄 · 고정 · 총량 유지</h4>' +
      '<div class="rq-row"><label>설비 번호 <input id="rqPickNode" value="' + esc(ui.pickNode) + '" list="rqSug" data-sug="1" autocomplete="off" placeholder="예: C-PW12010" size="14"></label>' +
      (ui.pickNode && !b.nodes[ui.pickNode] ? ' <span class="bad">공정도에 없는 번호입니다</span>' : '') +
      (ui.pickNode && b.nodes[ui.pickNode] ? ' <b>' + esc(b.nodes[ui.pickNode].name) + '</b> ' +
        '<button class="small" data-act="keep-in">총유입 유지</button> <button class="small" data-act="keep-out">총유출 유지</button>' : '') + '</div>' +
      (ui.pickNode && b.nodes[ui.pickNode] ? '<div class="rq-row"><label>이 설비의 배관 <select id="rqPickPipe">' + pickPipes.map(function (x) {
        return '<option value="' + esc(x.key) + '">' + (x.from === ui.pickNode ? '[유출] ' : '[유입] ') + esc(pipeText(x, b, true)) + '</option>';
      }).join('') + '</select></label> ' +
        '<label>고정 유량 <input id="rqFixValue" size="8" placeholder="수치"></label> <button class="small" data-act="fix-pipe">이 값으로 고정</button>' +
        '<em>수치 없는 (필요시) 배관에 유량을 배정할 때도 "고정"을 씁니다.</em></div>' : '') +
      '<div class="rq-row chips">' +
      req.removeEquipment.map(function (id) { return chip('설비 폐쇄: ' + id + (b.nodes[id] ? ' ' + b.nodes[id].name : ''), 'rm-eq-undo', 'data-id="' + esc(id) + '"'); }).join('') +
      req.removePipes.map(function (k) { return chip('배관 제거: ' + (byKey[k] ? pipeText(byKey[k], b, true) : k), 'rm-pipe-undo', 'data-key="' + esc(k) + '"'); }).join('') +
      Object.keys(req.keep).map(function (id) {
        return (req.keep[id]['in'] ? chip('총유입 유지: ' + id, 'keep-undo', 'data-id="' + esc(id) + '" data-side="in"') : '') +
          (req.keep[id].out ? chip('총유출 유지: ' + id, 'keep-undo', 'data-id="' + esc(id) + '" data-side="out"') : '');
      }).join('') + '</div>';
    out += '</div></section>';

    // 흐름도: 화살표를 클릭해 배관 유량을 고친다 (flow-diagram.js)
    // 유량 조정 입력 화면은 쓰지 않는다(회의 결정 2026-12-02: 설비 배치와 변경안 흐름도 두 단계만). 위에서 만든 입력 영역은 버린다.
    out = out.slice(0, inputMark) + KIP.flowDiagram.html(req, result, ui);

    // 4) 변경표
    var errors = result.issues.filter(function (x) { return x.level === 'error'; });
    var checks = result.issues.filter(function (x) { return x.level === 'check'; });
    var infos = result.issues.filter(function (x) { return x.level === 'info'; });
    var editCount = Object.keys(req.editEquipment || {}).length;
    var waitN = req.waitEquipment.length;
    var hasContent = result.rows.length > 0 || editCount > 0 || Object.keys(req.noBalance || {}).length > 0 || req.removeEquipment.length > 0 || (req.memos || []).length > 0;
    out += '<section class="block request"><h3>변경표 <small>배관 ' + result.rows.length + '개 · 설비 ' + result.nodes.length + '개</small> ' +
      (!hasContent ? '<span class="pill warn">내용 없음</span>' : errors.length ? '<span class="pill error">확정 불가 ' + errors.length + '</span>' : '<span class="pill ok">검증 통과</span>') +
      (checks.length ? ' <span class="pill warn">확인 ' + checks.length + '</span>' : '') + '</h3><div class="rq-body">' +
      (waitN ? '<p class="msg warn">확인: 엑셀로 올린 설비 ' + waitN + '개가 아직 배치 대기 중이라 계산에 들어가지 않았습니다. 확정하려면 시트에 모두 놓거나 대기 목록에서 빼 주세요.</p>' : '') +
      errors.map(function (x) { return '<p class="msg error">' + esc(x.text) + '</p>'; }).join('') +
      checks.map(function (x) { return '<p class="msg warn">확인: ' + esc(x.text) + '</p>'; }).join('') +
      infos.map(function (x) { return '<p class="msg info">' + esc(x.text) + '</p>'; }).join('');

    out += KIP.equipEdit.editsHtml(req);
    if (result.rows.length) {
      out += '<table class="check rq-table"><thead><tr><th>배관</th><th class="num">인허가 기준</th><th class="num">기존(확정 설계)</th><th class="num">변경</th><th class="num">증감</th><th>적용 규칙 · 사유</th><th>(필요시) 표기</th><th>고정</th></tr></thead><tbody>' +
        result.rows.map(function (r) {
          var cls = r.isNew ? 'new' : r.removed ? 'gone' : '';
          var fixable = !r.isNew && !r.removed;
          return '<tr class="' + cls + '"><td>' + esc(r.name) + (r.isNew ? ' <span class="pill new">신규</span>' : '') + (r.removed ? ' <span class="pill error">폐쇄 · 0</span>' : '') +
            (r.isNew ? '' : '<br><small class="cellref">' + esc(r.key) + '</small>') + '</td>' +
            '<td class="num">' + (r.pipe.permit === null || r.pipe.permit === undefined ? (r.isNew ? '—' : '(필요시)') : fmt(r.pipe.permit)) + '</td>' +
            '<td class="num">' + (r.old === null ? (r.isNew ? '—' : '(필요시)') : fmt(r.old)) + '</td>' +
            '<td class="num"><b>' + (r.now === null ? '' : fmt(r.now)) + '</b></td>' +
            '<td class="num ' + (r.diff > 0 ? 'up' : r.diff < 0 ? 'down' : '') + '">' + (r.diff > 0 ? '+' : '') + fmt(r.diff) + '</td>' +
            '<td>' + esc(r.rules.join(', ')) + (r.notes.length ? '<br><small>' + esc(r.notes.join(' / ')) + '</small>' : '') + '</td>' +
            '<td class="c">' + (r.isNew ? '' : '<label class="chk"><input type="checkbox" data-sb="' + esc(r.key) + '" data-orig="' + (r.standbyOld ? 1 : 0) + '" title="(필요시) 배관으로 바꾸면 유량도 0이 됩니다"' + (r.standbyNow ? ' checked' : '') + '>' +
              (r.standbyNow !== r.standbyOld ? ' <b>' + (r.standbyNow ? '전환' : '해제') + '</b>' : '') + '</label>') + '</td>' +
            '<td>' + (fixable ? '<label class="chk"><input type="checkbox" data-fix="' + esc(r.key) + '"' + (r.fixed ? ' checked' : '') + '></label> ' +
              (r.fixed ? '<input data-fixv="' + esc(r.key) + '" value="' + KIP.redistribute.unstored(r.key, req.fixed[r.key]) + '" size="8">' : '') : '') + '</td></tr>';
        }).join('') + '</tbody></table>';
      out += '<h4>설비 수지 <small>이번 변경으로 유입과 유출이 같은 만큼 변했는지 봅니다</small></h4>' +
        '<table class="check rq-table"><thead><tr><th>설비</th><th class="num">유입 기존</th><th class="num">유입 변경</th><th class="num">유출 기존</th><th class="num">유출 변경</th><th class="num">수지 차이</th><th></th></tr></thead><tbody>' +
        result.nodes.map(function (n) {
          return '<tr class="' + (n.removed ? 'gone' : n.isNew ? 'new' : '') + '"><td><code>' + esc(n.id) + '</code> ' + esc(n.name) + (n.isNew ? ' <span class="pill new">신규</span>' : '') + (n.removed ? ' <span class="pill error">제거</span>' : '') + '</td>' +
            '<td class="num">' + fmt(n.inOld) + '</td><td class="num"><b>' + fmt(n.inNow) + '</b></td><td class="num">' + fmt(n.outOld) + '</td><td class="num"><b>' + fmt(n.outNow) + '</b></td>' +
            '<td class="num">' + (n.removed ? '—' : Math.abs(n.gap) > 0.0051 ? (n.loopOk ? (n.gap > 0 ? '+' : '') + fmt(n.gap) + ' <small>순환 구간 · 허용</small>' : '<b class="bad">' + (n.gap > 0 ? '+' : '') + fmt(n.gap) + '</b>') : '0') + '</td>' +
            '<td>' + (n.loop ? '<span class="tag gray">순환 구간</span>' : '') + '</td></tr>';
        }).join('') + '</tbody></table>';
      var t = result.totals;
      out += '<p class="sums">공정 전체(순환수 제외) — 외부 유입 ' + fmt(t.extIn.old) + ' → <b>' + fmt(t.extIn.now) + '</b> · 외부 배출 ' + fmt(t.extOut.old) + ' → <b>' + fmt(t.extOut.now) + '</b>' +
        (t.extOut.now - t.extOut.old > 0.0051 ? ' <b class="bad">(배출 ' + fmt(Math.round((t.extOut.now - t.extOut.old) * 1e6) / 1e6) + ' 증가)</b>' : '') + '</p>';
    } else out += '<p class="empty">위에서 추가할 설비나 배관을 입력하면 변경표가 여기에 나옵니다.</p>';

    out += '<div class="rq-row buttons"><button class="danger" data-act="rq-delete">요청 취소(삭제)</button><span class="spacer"></span>' +
      '<button data-act="rq-xl-draft" title="이 변경안으로 고쳐지는 시트만 든 엑셀 파일을 내려받습니다. 확정 설계는 바뀌지 않습니다">엑셀 내려받기(고친 시트만)</button> ' +
      '<button data-act="rq-scn-save" title="지금까지의 설비·배관·유량·배치를 시나리오로 저장합니다. 이력관리에서 다시 불러올 수 있습니다">시나리오 임시저장</button> ' +
      '<button class="primary" data-act="rq-confirm"' + (result.valid && hasContent && !waitN ? '' : ' disabled') + '>확정</button>' +
      (result.valid && hasContent && !waitN ? '' : '<em>검증을 통과해야 확정할 수 있습니다. 불일치가 남아 있어도 시나리오 임시저장과 추가 수정은 할 수 있습니다.</em>') + '</div>';
    out += '</div></section>';

    var matSet = {};
    b.pipes.forEach(function (x) { matSet[x.material] = true; });
    // 설비 번호 추천: 1,300개를 한꺼번에 목록으로 걸면 칸을 누르자마자 긴 목록이 떠서 직접 적기 어렵다.
    // 그래서 목록은 비워 두고, 글자를 적을 때마다 맞는 설비만 30개까지 채운다(onInput).
    ui.nodeOpts = Object.keys(b.nodes).sort().concat(req.addEquipment.map(function (e) { return e.id; }).filter(function (id) { return id && !b.nodes[id]; }))
      .map(function (id) { return [id, b.nodes[id] ? b.nodes[id].name || '' : '신규 설비']; });
    out += '<datalist id="rqSug"></datalist>' +
      '<datalist id="rqMats">' + Object.keys(matSet).sort().map(function (m) { return '<option value="' + esc(m) + '">'; }).join('') + '</datalist>';
    return out;
  }

  // 엑셀 내려받기(사용자 결정 2026-12-04): 확정한 변경안만. 서버가 보관한 원본 파일에서 변경한 시트만 고친 새 파일을 내려받는다
  function exportHtml(req) {
    var esc = KIP.util.esc, list = KIP.xlsxWrite ? KIP.xlsxWrite.targetsFor(req) : [];
    if (!list.length) return '';
    return '<div class="rq-xl"><b>엑셀 내려받기</b> <small>서버에 보관된 원본 엑셀을 복사한 뒤 아래 시트만 확정 설계대로 고친 새 파일을 내려받습니다. 원본 파일은 바뀌지 않습니다.</small>' +
      list.map(function (t, i) {
        return '<p><button type="button" class="small" data-act="rq-xl" data-i="' + i + '">엑셀 내려받기</button> ' +
          '<span>' + esc(t.file) + '</span> <small>고치는 시트: ' + esc(t.sheets.join(', ')) + '</small></p>';
      }).join('') + '</div>';
  }

  function confirmedHtml(req) {

    var esc = KIP.util.esc, fmt = KIP.changes.fmt, s = req.summary || { rows: [], checks: [] };
    return '<section class="block request"><h3>' + esc(req.title || '(제목 없음)') + ' <span class="pill ok">확정</span> <small>' + esc(localTime(req.confirmedAt)) + '</small></h3><div class="rq-body">' +
      '<p class="note">확정된 변경 요청입니다. 아래 내용이 확정 설계에 반영돼 있습니다. 인허가 기준(엑셀 수치)은 그대로입니다.</p>' +
      (s.checks || []).map(function (t) { return '<p class="msg warn">확인: ' + esc(t) + '</p>'; }).join('') +
      exportHtml(req) +
      '<table class="check rq-table"><thead><tr><th>배관</th><th class="num">기존</th><th class="num">변경</th><th class="num">증감</th><th>적용 규칙 · 사유</th></tr></thead><tbody>' +
      (s.rows || []).map(function (r) {
        return '<tr><td>' + esc(r.name) + '</td><td class="num">' + (r.old === null ? '—' : fmt(r.old)) + '</td><td class="num"><b>' + (r.now === null ? '' : fmt(r.now)) + '</b></td>' +
          '<td class="num">' + (r.diff > 0 ? '+' : '') + fmt(r.diff) + '</td><td>' + esc(r.rules) + '</td></tr>';
      }).join('') + '</tbody></table></div></section>';
  }

  /* ---------- 입력 처리 ---------- */

  function handleChange(e) {
    var t = e.target, req = current();
    if (t.dataset.fdk !== undefined) return true;     // 흐름도 편집창의 입력은 "적용"을 눌러야 반영한다
    if (ui.mode === 'scenario') { if (req && req.status === 'draft' && KIP.scenarioView.onChange(e, req, ui)) return true; }
    else if (req && req.status === 'draft' && ui.step === 'place' && KIP.sheetEditor.onChange(e, req, ui)) return true;
    if (t.id === 'rqPickNode') { ui.pickNode = t.value.trim().toUpperCase(); KIP.app.commit(); return true; }
    if (!req || req.status !== 'draft') return false;
    if (t.dataset.rf === 'title') { req.title = t.value; touch(req); return true; }
    if (t.dataset.rf === 'autoRatio') {
      if (t.checked && !window.confirm('연결 배관 비율별 분배를 켭니다.\n\n이 변경으로 영향을 받는 전단·후단의 모든 설비에서, 조정 가능한 기존 배관 유량을 확정 설계 비율대로 자동 계산합니다.\n직접 지정한 유량과 (필요시) 전환은 그대로 둡니다.\n\n정말 자동으로 배관 유량을 계산할까요?')) { t.checked = false; return true; }
      req.autoRatio = t.checked; req.autoAsked = true; touch(req); return true;
    }
    var row;
    if (t.dataset.ef && (row = t.closest('[data-eq]'))) {
      var eq = req.addEquipment[Number(row.dataset.eq)], f = t.dataset.ef;
      eq[f] = f === 'limit' ? numOrNull(t.value) : f === 'id' ? t.value.trim().toUpperCase() : f === 'capacity' ? KIP.changes.capacityText(t.value) : f === 'itemNo' ? (t.value.trim() || '????') : t.value.trim();
      touch(req); return true;
    }
    if (t.dataset.pf && (row = t.closest('[data-pipe]'))) {
      var p = req.addPipes[Number(row.dataset.pipe)], pf = t.dataset.pf;
      if (pf === 'amount') p.amount = numOrNull(t.value);
      else if (pf === 'from' || pf === 'to') { p[pf] = t.value.trim().toUpperCase(); p.replaces = []; dropKeep(p.uid + pf, 'label'); }
      else if (pf === 'fromLabel' || pf === 'toLabel') { p[pf] = t.value.trim(); dropKeep(p.uid + pf.replace('Label', ''), 'id'); }
      else if (pf === 'fromNoId' || pf === 'toNoId') {
        // 체크만 켰다 끄는 것으로는 지우지 않는다: 가려지는 쪽 값을 보관해 두었다가 되돌리고,
        // 보이는 칸에 직접 적었을 때만(dropKeep) 보관한 값을 버린다.
        var sd = pf === 'fromNoId' ? 'from' : 'to', k = p.uid + sd;
        var keep = (ui.keep = ui.keep || {})[k] = ui.keep[k] || {};
        (ui.noId = ui.noId || {})[k] = t.checked;
        if (t.checked) {
          if (p[sd]) { keep.id = p[sd]; keep.replaces = p.replaces; p.replaces = []; p[sd] = ''; }
          if (!p[sd + 'Label'] && keep.label) { p[sd + 'Label'] = keep.label; delete keep.label; }
        } else {
          if (p[sd + 'Label']) { keep.label = p[sd + 'Label']; p[sd + 'Label'] = ''; }
          if (!p[sd] && keep.id) { p[sd] = keep.id; p.replaces = keep.replaces || []; delete keep.id; delete keep.replaces; }
        }
      }
      else if (pf === 'replace') p.replaces = t.value ? [{ pipe: t.value, amount: null, toStandby: false }] : [];
      else if (pf === 'replaceAmount') { if (p.replaces[0]) p.replaces[0].amount = numOrNull(t.value); }
      else if (pf === 'toStandby') { if (p.replaces[0]) p.replaces[0].toStandby = t.checked; }
      else p[pf] = t.value.trim();
      touch(req); return true;
    }
    if (t.dataset.fix) {
      if (t.checked) {
        var b = KIP.redistribute.base(project()), result = KIP.redistribute.compute(b, req);
        var v = result.amountOf[t.dataset.fix];
        req.fixed[t.dataset.fix] = KIP.redistribute.stored(t.dataset.fix, v === null || v === undefined ? 0 : v);
      } else delete req.fixed[t.dataset.fix];
      touch(req); return true;
    }
    if (t.dataset.fixv) { var n = numOrNull(t.value); if (n !== null) req.fixed[t.dataset.fixv] = KIP.redistribute.stored(t.dataset.fixv, n); touch(req); return true; }
    if (t.dataset.sb) {      // (필요시)로 바꾸면 유량도 0으로(사용자 결정 2026-12-02), 풀면 0으로 묶은 것을 푼다
      var sbKey = t.dataset.sb, sbOrig = t.dataset.orig === '1';
      if (t.checked === sbOrig) delete req.standby[sbKey]; else req.standby[sbKey] = t.checked;
      if (t.checked && !sbOrig) req.fixed[sbKey] = KIP.redistribute.stored(sbKey, 0); else if (!t.checked && req.fixed[sbKey] === KIP.redistribute.stored(sbKey, 0)) delete req.fixed[sbKey];
      touch(req); return true;
    }
    return false;
  }

  function handleClick(e) {
    var cur = current();
    if (KIP.equipEdit.onClick(e)) return true;
    var stepBtn = e.target.closest('[data-act="rq-step"]');
    if (stepBtn) { ui.step = stepBtn.dataset.step; KIP.app.commit(); return true; }
    if (ui.mode === 'scenario') {
      var newBtn = e.target.closest('[data-act="scn-new"]');
      if (newBtn) { ui.temp = KIP.changes.createRequest(''); ui.temp.sheetHint = '시나리오'; ui.open = ui.temp.uid; ui.scn = null; KIP.app.commit(); return true; }
      if (cur && cur.status === 'draft' && KIP.scenarioView.onClick(e, cur, ui)) return true;
      if (cur && cur.status === 'draft' && KIP.flowDiagram.onClick(e, cur, KIP.scenarioView.state(ui, cur))) return true;
    } else {
      if (cur && cur.status === 'draft' && ui.step === 'place' && KIP.sheetEditor.onClick(e, cur, KIP.redistribute.base(project()), ui)) return true;
      if (cur && cur.status === 'draft' && KIP.flowDiagram.onClick(e, cur, ui)) return true;
    }
    var btn = e.target.closest('[data-act]');
    if (!btn) return false;
    var act = btn.dataset.act, req = current(), box = document.getElementById('sheetMain');
    if (act === 'rq-xl-draft') { if (req && req.status !== 'confirmed') KIP.xlsxWrite.exportDraft(req); return true; }
    if (act === 'rq-xl') {
      var xt = req && req.status === 'confirmed' ? KIP.xlsxWrite.targetsFor(req)[Number(btn.dataset.i)] : null;
      if (xt) KIP.xlsxWrite.pickAndExport(xt.file, xt.sheets);
      return true;
    }
    if (act === 'rq-back') { goBack(); return true; }
    if (act === 'rq-scn-save') { if (req && req.status === 'draft') saveScenario(req); return true; }
    if (act === 'rq-new') {

      var r = KIP.changes.createRequest('');
      changes().requests.push(r); ui.open = r.uid; ui.extra = {}; ui.depth = 0; ui.scroll = [0, 0]; ui.step = 'place'; KIP.app.commit(); return true;
    }
    if (act === 'rq-open') { ui.open = ui.open === btn.dataset.uid ? null : btn.dataset.uid; ui.extra = {}; ui.depth = 0; ui.scroll = [0, 0]; ui.step = 'place'; KIP.app.commit(); return true; }
    if (act === 'rq-del-row') {       // 표에서 바로 지우기(사용자 요구 2026-12-02): 초안에 담긴 변경 내용을 한 번에 삭제
      var target = changes().requests.filter(function (x) { return x.uid === btn.dataset.uid; })[0];
      if (!target) return true;
      if (target.status === 'confirmed') { deleteConfirmed(target); return true; }
      if (target.status !== 'draft') return true;
      if (!window.confirm('"' + (target.title || '(제목 없음)') + '" 요청의 변경 내용을 모두 삭제할까요?\n\n추가한 설비·배관과 유량 지정이 한 번에 지워지고 되돌릴 수 없습니다. 확정 설계와 인허가 기준은 바뀌지 않습니다.')) return true;
      changes().requests = changes().requests.filter(function (x) { return x !== target; });
      if (ui.open === target.uid) { ui.open = null; ui.temp = null; }
      KIP.app.commit(); return true;
    }
    if (!req || req.status !== 'draft') return false;
    if (act === 'eq-add') req.addEquipment.push(KIP.changes.createEquipment());
    else if (act === 'eq-del') req.addEquipment.splice(Number(btn.dataset.i), 1);
    else if (act === 'pipe-add') req.addPipes.push(KIP.changes.createPipe());
    else if (act === 'pipe-del') req.addPipes.splice(Number(btn.dataset.i), 1);
    // 설비·배관 제거는 만들지 않는다(사용자 결정 2026-12-02): 배관은 (필요시)로만 바꾸고, 설비를 없애는 경우는 엑셀 시트를 새로 올린다. 예전 요청에 남은 제거 항목은 취소만 할 수 있다.
    else if (act === 'rm-eq-undo') req.removeEquipment = req.removeEquipment.filter(function (id) { return id !== btn.dataset.id; });
    else if (act === 'rm-pipe-undo') req.removePipes = req.removePipes.filter(function (k) { return k !== btn.dataset.key; });
    else if (act === 'fix-pipe') {
      var k2 = box.querySelector('#rqPickPipe').value, v = numOrNull(box.querySelector('#rqFixValue').value);
      if (!k2 || v === null) { alert('고정할 배관과 수치를 입력하세요.'); return true; }
      req.fixed[k2] = KIP.redistribute.stored(k2, v);
    }
    else if (act === 'keep-in' || act === 'keep-out') {
      if (!ui.pickNode) return true;
      var kk = req.keep[ui.pickNode] = req.keep[ui.pickNode] || { 'in': false, out: false };
      kk[act === 'keep-in' ? 'in' : 'out'] = true;
    }
    else if (act === 'keep-undo') {
      var k3 = req.keep[btn.dataset.id];
      if (k3) { k3[btn.dataset.side] = false; if (!k3['in'] && !k3.out) delete req.keep[btn.dataset.id]; }
    }
    else if (act === 'rq-delete') {
      if (!window.confirm('이 변경 요청을 삭제할까요? 확정 설계와 인허가 기준은 바뀌지 않습니다.')) return true;
      changes().requests = changes().requests.filter(function (x) { return x.uid !== req.uid; });
      ui.open = null; KIP.app.commit(); return true;
    }
    else if (act === 'rq-confirm') {
      if (req.waitEquipment.length) { alert('배치 대기 중인 설비가 ' + req.waitEquipment.length + '개 있습니다. 시트에 모두 놓거나 대기 목록에서 뺀 뒤 확정해 주세요.'); return true; }
      var b = KIP.redistribute.base(project()), result = KIP.redistribute.compute(b, req);
      if (!result.valid || !(result.rows.length || Object.keys(req.editEquipment || {}).length || Object.keys(req.noBalance || {}).length || (req.memos || []).length)) { alert('검증을 통과하지 못해 확정할 수 없습니다.'); return true; }
      var checks = result.issues.filter(function (x) { return x.level === 'check'; });
      if (!window.confirm('이 변경 요청을 확정할까요?\n\n배관 ' + result.rows.length + '개의 유량과 설비·배관 변경이 확정 설계에 반영됩니다.' +
        (checks.length ? '\n\n확인 항목 ' + checks.length + '개가 남아 있습니다:\n- ' + checks.map(function (x) { return x.text; }).join('\n- ') : '') +
        '\n\n인허가 기준(엑셀 수치)은 바뀌지 않습니다.')) return true;
      if (!KIP.redistribute.confirm(project(), req, result)) { alert('확정하지 못했습니다.'); return true; }
      req.status = 'confirmed'; req.confirmedAt = new Date().toISOString();
      req.summary = {
        rows: result.rows.map(function (r) { return { key: r.key, name: r.name + (r.isNew ? ' (신규)' : r.removed ? ' (폐쇄)' : ''), old: r.old, now: r.now, diff: r.diff, rules: r.rules.concat(r.notes).join(', ') }; }),
        checks: checks.map(function (x) { return x.text; })
      };
      KIP.app.commit(); return true;
    }
    else return false;
    touch(req);
    return true;
  }

  /* ---------- 확정된 요청 삭제 (사용자 요구 2026-12-10) ----------
   * 확정 설계는 확정된 요청들이 차례로 쌓여 만들어진다. 그래서 하나를 지우면 나머지 확정 요청만으로 확정 설계를 처음부터 다시 만든다.
   * 다시 계산한 결과가 남은 요청에 기록된 변경표와 달라지면(= 지우려는 요청에 기대고 있으면) 삭제하지 않는다.
   */
  function sameSummary(req, result) {
    var saved = (req.summary && req.summary.rows) || [], now = {};
    function eq(a, b) { return a === null || a === undefined ? (b === null || b === undefined) : (b !== null && b !== undefined && Math.abs(a - b) < 1e-6); }
    if (saved.length !== result.rows.length) return false;
    result.rows.forEach(function (r) { now[r.key] = r; });
    return saved.every(function (w) { return now[w.key] && eq(w.old, now[w.key].old) && eq(w.now, now[w.key].now); });
  }
  function deleteConfirmed(target) {
    var p = project(), c = changes(), name = '"' + (target.title || '(제목 없음)') + '"';
    if (!window.confirm(name + ' 요청은 이미 확정된 요청입니다. 삭제할까요?\n\n' +
      '이 요청이 추가한 설비·배관과 바꾼 유량이 확정 설계에서 빠지고, 모든 사용자의 화면에 반영됩니다. 되돌릴 수 없습니다.\n' +
      '인허가 기준(엑셀 수치)은 바뀌지 않습니다.')) return;
    var oldDesign = c.design, blocked = null;
    var rest = c.requests.filter(function (r) { return r !== target && r.status === 'confirmed'; })
      .sort(function (a, b) { return String(a.confirmedAt).localeCompare(String(b.confirmedAt)); });
    c.design = KIP.changes.empty().design;
    try {
      rest.forEach(function (r) {
        if (blocked) return;
        var result = KIP.redistribute.compute(KIP.redistribute.base(p), r);
        if (!result.valid || !sameSummary(r, result) || !KIP.redistribute.confirm(p, r, result)) blocked = r;
      });
    } catch (e) { blocked = blocked || { title: '(다시 계산하는 중 오류: ' + e.message + ')' }; }
    if (blocked) {
      c.design = oldDesign;
      alert('삭제할 수 없습니다.\n\n다른 확정 요청 "' + (blocked.title || '(제목 없음)') + '"이(가) 이 요청의 결과에 이어져 있어, 이 요청만 빼면 그 요청의 확정 내용이 달라집니다.\n나중에 확정한 요청부터 차례로 삭제해 주세요.');
      return;
    }
    c.requests = c.requests.filter(function (x) { return x !== target; });
    if (ui.open === target.uid) { ui.open = null; ui.temp = null; }
    KIP.app.commit();
  }

  // 설비 변경 목록에 보이는 요청: 시나리오와 "원본 정정"(정정 SQL 로 넣은 확정 요청)은 뺀다.
  // 원본 정정은 사용자가 만든 변경이 아니라 원본 수치를 바로잡은 기록이라 목록·이력관리에는 보이지 않고, 확정 설계에는 그대로 반영된다(사용자 결정 2026-12-30)
  // 요청의 내용만(번호·제목·상태·시각 같은 겉 정보는 뺀다) 글자로 만든 것. 두 요청의 내용이 같은지 견줄 때 쓴다
  function bodyOf(r) {
    var o = KIP.changes.clone(r);
    ['uid', 'title', 'status', 'scenarioNo', 'sourceUid', 'createdAt', 'updatedAt', 'confirmedAt', 'summary', 'createdBy', 'updatedBy', 'version', 'autoAsked'].forEach(function (k) { delete o[k]; });
    return JSON.stringify(o, function (k, v) { return v === undefined || v === '' ? null : v; });
  }
  function shown(r) { return r.status !== 'scenario' && !KIP.changes.isCorrection(r); }
  function count() { return changes().requests.filter(shown).length; }

  /* ---------- 시나리오 임시저장 · 이력관리 (사용자 요구 2026-12-10) ----------
   * 임시저장 = 작업 중인 요청을 통째로 복사해 "시나리오 N"으로 남긴다(status 'scenario'). 남긴 시나리오는 고치지 않는다.
   * 불러오기 = 시나리오를 복사해 새 작업본(draft)을 만든다. 그래서 저장된 시나리오와 확정 설계는 덮어써지지 않는다.
   */
  function scnBar() {
    return '<div class="rq-row buttons rq-scn"><button data-act="rq-scn-save">시나리오 임시저장</button>' +
      '<em>지금까지의 설비·배관·유량·배치를 시나리오로 저장합니다. 여러 공정·시트에서 고친 내용이 한 시나리오에 함께 담기고, <b>이력관리</b>에서 다시 불러올 수 있습니다.</em></div>';
  }
  function saveScenario(req) {
    if (!hasContent(req)) { alert('저장할 변경 내용이 없습니다. 설비나 배관을 추가하거나 고친 뒤 저장해 주세요.'); return; }
    adopt();
    var no = 1;
    changes().requests.forEach(function (x) { if (x.status === 'scenario' && x.scenarioNo >= no) no = x.scenarioNo + 1; });
    var c = KIP.changes.clone(req), now = new Date().toISOString();
    c.uid = KIP.changes.uid(); c.status = 'scenario'; c.scenarioNo = no; c.sourceUid = req.uid; c.createdAt = c.updatedAt = now; c.confirmedAt = ''; c.summary = null;
    changes().requests.push(c);
    KIP.app.commit();
    alert('시나리오로 저장했습니다. 시나리오 번호는 이력관리(시나리오 목록)에서 확인할 수 있습니다.\n\n이력관리에서 다시 불러올 수 있습니다. 지금 작업은 그대로 이어서 할 수 있습니다.');
  }
  // 변경 유형: 추가 / 수정 / 추가 및 수정
  function kindOf(r) {
    var add = r.addEquipment.length || r.waitEquipment.length || r.addPipes.length;
    var mod = r.removeEquipment.length || Object.keys(r.fixed).length || Object.keys(r.standby).length || Object.keys(r.keep).length ||
      Object.keys(r.editEquipment || {}).length || Object.keys(r.noBalance || {}).length || (r.memos || []).length;
    return add && mod ? '추가 및 수정' : add ? '추가' : mod ? '수정' : '—';
  }
  // 변경 대상 공정(시트)과 설비
  function targetsOf(r, pipeByKey) {
    var idx = KIP.equipEdit.index(r), sheets = {}, ids = {};
    function eq(id) { if (!id) return; ids[id] = true; if (idx[id] && idx[id].sheet) sheets[idx[id].sheet] = true; }
    r.addEquipment.forEach(function (e) { eq(e.id); if (e.place && e.place.sheet) sheets[e.place.sheet] = true; else if (e.sheetName) sheets[e.sheetName] = true; });
    r.addPipes.forEach(function (p) { eq(p.from); eq(p.to); });
    (r.scope || []).forEach(eq);
    r.removeEquipment.forEach(eq);
    Object.keys(r.editEquipment || {}).concat(Object.keys(r.noBalance || {}), Object.keys(r.keep)).forEach(eq);
    Object.keys(r.fixed).concat(Object.keys(r.standby)).forEach(function (k) {
      var i = k.indexOf('!'), pp = pipeByKey && pipeByKey[k];
      if (i > 0) sheets[k.slice(0, i)] = true;
      if (pp) { eq(pp.from); eq(pp.to); }      // 유량을 고친 배관의 양쪽 설비
    });
    return { sheets: Object.keys(sheets).sort(), ids: Object.keys(ids).sort() };
  }
  function authorOf(r) {
    var m = KIP.server && KIP.server.meta && KIP.server.meta[r.uid];
    return m ? (r.status === 'confirmed' ? m.confirmedBy || m.createdBy : m.createdBy) : (KIP.server && KIP.server.me ? KIP.server.me.loginId || '' : '');
  }
  // 저장 일시는 이 PC의 시각으로 보여 준다
  function localTime(v) {
    var d = new Date(v), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return !v || isNaN(d.getTime()) ? String(v || '').slice(0, 16).replace('T', ' ') : d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }
  // 이력 화면의 상태: 검색 조건(날짜·사용자), 댓글을 펼친 줄, 쓰던 댓글
  function hist() { return ui.hist = ui.hist || { from: '', to: '', user: '', open: {}, draft: {} }; }
  function historyHtml() {
    var esc = KIP.util.esc, pipeByKey = {}, h = hist(), me = (KIP.server && KIP.server.me) || {}, cm = (KIP.server && KIP.server.comments) || {};
    KIP.redistribute.base(project()).pipes.forEach(function (x) { pipeByKey[x.key] = x; });
    var all = changes().requests.filter(function (r) { return (r.status === 'scenario' || r.status === 'confirmed') && !KIP.changes.isCorrection(r); })
      .sort(function (a, b) { return String(b.confirmedAt || b.updatedAt).localeCompare(String(a.confirmedAt || a.updatedAt)); });
    var users = {};
    all.forEach(function (r) { var a = authorOf(r); if (a) users[a] = true; });
    var rows = all.filter(function (r) {
      var day = localTime(r.confirmedAt || r.updatedAt).slice(0, 10);
      return !(h.from && day < h.from) && !(h.to && day > h.to) && !(h.user && authorOf(r) !== h.user);
    });
    return '<h2>이력관리 <small>시나리오 목록 · 임시저장한 시나리오와 확정한 변경</small></h2>' +
      '<p class="note">시나리오를 <b>불러오기</b> 하면 그 시점의 내용으로 새 작업본이 만들어져 이어서 고칠 수 있습니다. 저장된 시나리오와 확정 설계는 바뀌지 않습니다. <b>댓글</b>로 다른 사람과 의견을 남길 수 있습니다.</p>' +
      '<div class="rq-row hist-find"><label>저장일 <input type="date" data-hf="from" value="' + esc(h.from) + '"> ~ <input type="date" data-hf="to" value="' + esc(h.to) + '"></label> ' +
      '<label>사용자 <select data-hf="user"><option value="">전체</option>' + Object.keys(users).sort().map(function (u) { return '<option' + (u === h.user ? ' selected' : '') + '>' + esc(u) + '</option>'; }).join('') + '</select></label> ' +
      (h.from || h.to || h.user ? '<button class="small" data-act="rq-hist-reset">조건 지우기</button> ' : '') +
      '<span class="note">전체 ' + all.length + '건 중 <b>' + rows.length + '</b>건</span><span class="spacer"></span>' +
      '<button class="small primary" data-tab-go="scenario">＋ 시나리오 생성</button></div>' +
      '<table class="check"><thead><tr><th>시나리오 번호</th><th>제목</th><th>작성자</th><th>저장 일시</th><th>변경 유형</th><th>변경 대상 공정 · 설비</th><th>진행 상태</th><th></th></tr></thead><tbody>' +
      (rows.length ? rows.map(function (r) {
        var t = targetsOf(r, pipeByKey), ids = t.ids.slice(0, 6).join(', ') + (t.ids.length > 6 ? ' 외 ' + (t.ids.length - 6) + '개' : '');
        var list = cm[r.uid] || [], open = !!h.open[r.uid];
        return '<tr><td>' + (r.status === 'scenario' ? '<b>시나리오 ' + esc(r.scenarioNo === null ? '' : r.scenarioNo) + '</b>' : '—') + '</td>' +
          '<td>' + esc(r.title || '(제목 없음)') + '</td><td>' + esc(authorOf(r)) + '</td>' +
          '<td>' + esc(localTime(r.confirmedAt || r.updatedAt)) + '</td><td>' + kindOf(r) + '</td>' +
          '<td>' + esc(t.sheets.join(', ') || '—') + (ids ? '<br><small>' + esc(ids) + '</small>' : '') + '</td>' +
          '<td>' + (r.status === 'confirmed' ? '<span class="pill ok">확정</span>' : '<span class="pill warn">임시저장</span>') + '</td>' +
          '<td class="hist-btns"><button class="small' + (open ? ' on' : '') + '" data-act="rq-cmt-toggle" data-uid="' + esc(r.uid) + '">댓글 ' + list.length + '</button> ' + (r.status === 'scenario'
            ? '<button class="small primary" data-act="rq-scn-load" data-uid="' + esc(r.uid) + '" title="이 시점의 내용으로 새 작업본을 만들어 이어서 고칩니다">불러오기</button> ' +
              '<button class="small" data-act="rq-scn-xl" data-uid="' + esc(r.uid) + '" title="이 시나리오로 고쳐지는 시트만 든 엑셀 파일을 내려받습니다">엑셀</button> ' +
              '<button class="small danger" data-act="rq-scn-del" data-uid="' + esc(r.uid) + '">삭제</button>'
            : '<button class="small" data-act="rq-scn-view" data-uid="' + esc(r.uid) + '">보기</button>') + '</td></tr>' +
          (open ? '<tr class="rq-cmt"><td colspan="8">' +
            (list.length ? list.map(function (c) {
              return '<div class="rq-cmt-item"><b>' + esc(c.createdBy || '') + '</b> <small>' + esc(localTime(c.createdAt)) + '</small>' +
                (c.createdBy === me.loginId || me.canDelete ? ' <button class="small" data-act="rq-cmt-del" data-uid="' + esc(r.uid) + '" data-id="' + esc(c.commentId) + '">삭제</button>' : '') +
                '<p>' + esc(c.commentText).replace(/\n/g, '<br>') + '</p></div>';
            }).join('') : '<p class="empty">아직 댓글이 없습니다.</p>') +
            '<div class="rq-cmt-new"><textarea data-cmt-text="' + esc(r.uid) + '" rows="2" maxlength="1000" placeholder="의견을 남겨 주세요 (1,000자까지)">' + esc(h.draft[r.uid] || '') + '</textarea>' +
            '<button class="small primary" data-act="rq-cmt-add" data-uid="' + esc(r.uid) + '">댓글 등록</button></div></td></tr>' : '');
      }).join('') : '<tr><td colspan="8" class="empty">' + (all.length ? '조건에 맞는 이력이 없습니다.' : '저장된 시나리오가 없습니다. <b>시나리오 생성</b>이나 설비 변경 화면의 <b>시나리오 임시저장</b>으로 저장합니다.') + '</td></tr>') + '</tbody></table>';
  }
  // 이력 화면의 검색 조건
  function onHistoryChange(e) {
    var t = e.target;
    if (!t.dataset || !t.dataset.hf) return false;
    hist()[t.dataset.hf] = t.value;
    return true;
  }
  // 이력관리 화면의 단추. 다른 화면으로 넘어가야 하면 그 탭 이름('changes' · 'scenario')을 돌려준다
  function onHistoryClick(e) {
    var btn = e.target.closest('[data-act]');
    if (!btn) return '';
    var act = btn.dataset.act, h = hist(), r = changes().requests.filter(function (x) { return x.uid === btn.dataset.uid; })[0];
    if (act === 'rq-hist-reset') { h.from = h.to = h.user = ''; return 'stay'; }
    if (!r) return '';
    if (act === 'rq-cmt-toggle') { if (h.open[r.uid]) delete h.open[r.uid]; else { h.open[r.uid] = true; KIP.server.loadComments(); } return 'stay'; }
    if (act === 'rq-cmt-add') {
      var box = document.querySelector('textarea[data-cmt-text="' + r.uid + '"]'), text = (box ? box.value : h.draft[r.uid] || '').trim();
      if (!text) { alert('댓글 내용을 적어 주세요.'); return 'stay'; }
      h.draft[r.uid] = text;
      KIP.server.addComment(r.uid, text).then(function () { delete h.draft[r.uid]; KIP.app.render(); })
        .catch(function (err) { alert('댓글을 등록하지 못했습니다.\n\n' + err.message); });
      return 'stay';
    }
    if (act === 'rq-cmt-del') {
      if (!window.confirm('이 댓글을 삭제할까요?')) return 'stay';
      KIP.server.deleteComment(btn.dataset.id).catch(function (err) { alert('댓글을 삭제하지 못했습니다.\n\n' + err.message); });
      return 'stay';
    }
    if (act === 'rq-scn-xl') { if (r.status === 'scenario') KIP.xlsxWrite.exportDraft(r); return 'stay'; }
    if (act === 'rq-scn-view') { ui.open = r.uid; ui.temp = null; ui.step = 'place'; ui.trail = []; return 'changes'; }
    if (act === 'rq-scn-del') {
      if (r.status !== 'scenario' || !window.confirm('시나리오 ' + r.scenarioNo + ' "' + (r.title || '(제목 없음)') + '"을(를) 삭제할까요?\n\n이 저장 기록만 지워집니다. 작업 중인 내용과 확정 설계는 바뀌지 않습니다.')) return 'stay';
      changes().requests = changes().requests.filter(function (x) { return x !== r; });
      KIP.app.commit(); return 'stay';
    }
    if (act === 'rq-scn-load') {
      if (r.status !== 'scenario') return '';
      var w = KIP.changes.clone(r), now = new Date().toISOString(), d = project().flowsheets, done = false;
      // 이 시나리오에서 불러와 아직 아무것도 바꾸지 않은 작업본이 있으면 새로 만들지 않고 그것을 다시 연다
      // (불러오기를 누를 때마다 설비 변경 목록이 늘어나지 않게 — 사용자 요구 2026-12-30). 바꾼 작업본은 그대로 두고 새 작업본을 만든다
      var same = changes().requests.filter(function (x) { return x.status === 'draft' && x.sourceUid === r.uid && bodyOf(x) === bodyOf(r); })[0];
      if (same) w = same;
      else {
        w.uid = KIP.changes.uid(); w.status = 'draft'; w.scenarioNo = null; w.sourceUid = r.uid; w.createdAt = w.updatedAt = now;
        w.title = (r.title || '변경') + ' (시나리오 ' + r.scenarioNo + '에서 이어서)';
        changes().requests.push(w);
      }
      ui.temp = null; ui.open = w.uid; ui.step = 'place'; ui.trail = []; ui.extra = {}; ui.depth = 0; ui.scn = null;
      // 이 시나리오가 손댄 첫 시트를 연다
      var place = (w.addEquipment.filter(function (x) { return x.place && x.place.sheet; })[0] || {}).place;
      var idx = KIP.equipEdit.index(w), first = targetsOf(w).ids.filter(function (id) { return idx[id] && idx[id].fi >= 0; })[0];
      if (place && d) d.files.forEach(function (f, fi) { f.sheets.forEach(function (sh, si) { if (!done && sh.name === place.sheet && (!place.file || f.fileName === place.file)) { pickSheet(fi, si); done = true; } }); });
      if (!done && first) pickSheet(idx[first].fi, idx[first].si);
      if (ui.se) ui.se.panel = null;
      ui.open = w.uid; ui.temp = null;
      KIP.app.commit(); return w.scope.length ? 'scenario' : 'changes';       // 설비를 골라 만든 시나리오는 시나리오 생성 화면에서 잇는다
    }
    return '';
  }

  /* ---------- 연결 설비로 이동 · 이전 화면 (사용자 요구 2026-12-10) ----------
   * 유입·유출 설비 상자나 설비 정보 창의 설비 번호로 그 설비가 있는 공정·시트로 간다. 작업 중인 변경안은 그대로 이어진다.
   */
  function goEquipment(id) {
    var cur = current();
    if (cur && cur.status === 'draft' && ui.se && ui.step === 'place') {
      (ui.trail = ui.trail || []).push({ file: ui.se.file, sheet: ui.se.sheet, scroll: (ui.se.scroll || [0, 0]).slice(), panel: ui.se.panel ? ui.se.panel.id : '' });
      if (ui.trail.length > 30) ui.trail.shift();
    }
    showEquipment(id);
  }
  function goBack() {
    var h = (ui.trail || []).pop();
    if (!h || !ui.se) return;
    ui.se.file = h.file; ui.se.sheet = h.sheet; ui.se.scroll = h.scroll; ui.se.panel = h.panel ? { id: h.panel } : null;
    ui.se.form = ui.se.pending = ui.se.modal = null; ui.se.ghost = false; ui.se.focus = ''; ui.step = 'place';
    KIP.app.commit();
  }
  function trailCount() { return (ui.trail || []).length; }

  function afterRender(box) {
    KIP.equipEdit.hook();
    if (ui.mode === 'scenario') { KIP.flowDiagram.afterRender(box, ui.scn || ui); return; }
    KIP.flowDiagram.afterRender(box, ui); KIP.sheetEditor.afterRender(box, ui);
  }
  // 화면 위 탭이 바뀔 때: 시나리오 생성 탭에서는 작업본이 없으면 빈 작업본을 하나 연다(내용이 생겨야 목록에 들어간다)
  function setMode(mode) {
    ui.mode = mode || '';
    if (ui.mode !== 'scenario') return;
    var cur = current();
    if (!cur) { ui.temp = KIP.changes.createRequest(''); ui.temp.sheetHint = '시나리오'; ui.open = ui.temp.uid; ui.scn = null; }
  }

  /* ---------- 왼쪽 시트 목록과 맞물리는 부분 (사용자 요구 2026-12-02) ----------
   * "＋ 새 변경 요청" 단추 대신, 변경 요청 탭에서 왼쪽 시트를 누르면 그 시트의 설비 배치 화면이 바로 열린다.
   * 이때 만든 초안(ui.temp)은 내용(설비·배관 등)이 하나라도 생겨야 요청 목록에 들어간다 — 시트만 눌러 봐도 빈 요청이 쌓이지 않게.
   */
  function hasContent(r) {
    return r.addEquipment.length || r.waitEquipment.length || r.addPipes.length || r.removeEquipment.length || r.removePipes.length ||
      Object.keys(r.fixed).length || Object.keys(r.keep).length || Object.keys(r.standby).length || Object.keys(r.editEquipment || {}).length || Object.keys(r.noBalance || {}).length || (r.memos || []).length;
  }
  function adopt() {
    var t = ui.temp;
    if (!t || !hasContent(t)) return;
    ui.temp = null;
    if (changes().requests.indexOf(t) === -1) {
      if (!t.title) t.title = (t.sheetHint ? t.sheetHint + ' ' : '') + '변경';
      delete t.sheetHint;
      changes().requests.push(t);
      KIP.app.commit();
    }
  }
  function onClick(e) { var r = handleClick(e); adopt(); return r; }
  function onChange(e) { var r = handleChange(e); adopt(); return r; }

  // 탭을 새로 눌렀을 때: 열려 있던 요청을 닫아 빈 화면(요청 목록과 안내)에서 시작한다
  function reset() { ui.open = null; ui.temp = null; ui.trail = []; }
  // 화면 위 "신규" · "수정" 탭: 수정이면 시트의 설비를 한 번만 눌러도 설비 정보가 열린다
  function seState() { if (!ui.se) ui.se = { file: 0, sheet: 0, zoom: 1, pick: true, ghost: false, modal: null, form: null, pending: null, scroll: [0, 0] }; return ui.se; }
  function editMode() { return !!(ui.se && ui.se.pick); }
  function setEditMode(on) { seState().pick = !!on; }

  // 왼쪽 목록에서 시트를 눌렀을 때: 열려 있는 초안이 있으면 그 초안에서, 없으면 새 초안으로 그 시트의 배치 화면을 연다
  function pickSheet(fi, si) {
    var d = project().flowsheets, f = d && d.files[fi];
    if (!f) return;
    var visible = f.sheets.filter(function (x) { return !x.hidden; }), idx = visible.indexOf(f.sheets[si]);
    var cur = current();
    if (!cur || cur.status !== 'draft') {
      ui.temp = KIP.changes.createRequest('');
      ui.temp.sheetHint = f.sheets[si] ? f.sheets[si].name : '';
      ui.open = ui.temp.uid; ui.extra = {}; ui.depth = 0; ui.scroll = [0, 0];
    } else if (ui.temp === cur) ui.temp.sheetHint = f.sheets[si] ? f.sheets[si].name : '';
    ui.step = 'place';
    if (!ui.se) ui.se = { file: 0, sheet: 0, zoom: 1, pick: true, ghost: false, modal: null, form: null, pending: null, scroll: [0, 0] };
    ui.se.file = fi; ui.se.sheet = idx < 0 ? 0 : idx; ui.se.scroll = [0, 0]; ui.se.form = ui.se.pending = ui.se.modal = null; ui.se.ghost = false;
  }

  // 지금 배치 화면에 떠 있는 시트(왼쪽 목록 강조용). 열린 요청이 없으면 null
  // 검색/수정에서 설비를 골랐을 때: 열린 초안이 없으면 새 초안을 만들고, 그 설비 중심의 흐름도를 연다
  function editNode(id, info) {
    var cur = current();
    if (!cur || cur.status !== 'draft') {
      if (info && info.fi >= 0 && info.si >= 0) pickSheet(info.fi, info.si);
      else { ui.temp = KIP.changes.createRequest(''); ui.open = ui.temp.uid; ui.scroll = [0, 0]; }
      if (ui.temp) ui.temp.sheetHint = id + ' 수정 ·';
    }
    ui.pickNode = id; ui.step = 'review'; ui.extra = {}; ui.depth = 0;
    KIP.app.commit();
  }
  // 설비 찾기·수정 모드에서 설비를 골랐을 때: 그 설비가 있는 시트의 배치 화면을 열고 오른쪽에 설비 정보 창을 띄운다(사용자 요구 2026-12-10)
  function showEquipment(id) {
    var cur = current(), draft = cur && cur.status === 'draft' ? cur : null, idx = KIP.equipEdit.index(draft), info = idx[id];
    if (!info && project().flowsheets) {      // "A ~ B" 로 묶어 그린 상자의 뒷번호: 그 상자(첫 번호)로 간다
      var first = KIP.redistribute.graph(project().flowsheets).canon[id];
      if (first && idx[first]) { id = first; info = idx[id]; }
    }
    if (info && info.fi >= 0 && info.si >= 0) pickSheet(info.fi, info.si);
    else if (!draft) { ui.temp = KIP.changes.createRequest(''); ui.open = ui.temp.uid; ui.scroll = [0, 0]; }
    if (!ui.se) ui.se = { file: 0, sheet: 0, zoom: 1, pick: true, ghost: false, modal: null, form: null, pending: null, scroll: [0, 0] };
    ui.step = 'place'; ui.se.panel = { id: id, fresh: true }; ui.se.panelScroll = 0; ui.se.focus = id; ui.se.focusCell = (info && info.cell) || '';
    KIP.app.commit();
  }
  function selected() {
    var cur = current(), d = project().flowsheets;
    if (!cur || cur.status !== 'draft' || !ui.se || !d || !d.files[ui.se.file]) return null;
    var f = d.files[ui.se.file], visible = f.sheets.filter(function (x) { return !x.hidden; });
    return { file: ui.se.file, sheet: f.sheets.indexOf(visible[ui.se.sheet] || visible[0]) };
  }

  function onInput(e) {
    var t = e.target, dl = document.getElementById('rqSug'), esc = KIP.util.esc;
    if (t.dataset && t.dataset.cmtText) { hist().draft[t.dataset.cmtText] = t.value; return; }     // 쓰던 댓글은 화면을 다시 그려도 남긴다
    if (!t.dataset || !t.dataset.sug || !dl) return;
    var q = t.value.trim().toUpperCase(), hit = [];
    if (q) {
      for (var i = 0; i < (ui.nodeOpts || []).length && hit.length < 30; i++) {
        var o = ui.nodeOpts[i];
        if (o[0] !== q && (o[0].toUpperCase().indexOf(q) >= 0 || o[1].toUpperCase().indexOf(q) >= 0)) hit.push(o);
      }
    }
    dl.innerHTML = hit.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>'; }).join('');
  }

  KIP.requestView = { setMode: setMode, onHistoryChange: onHistoryChange, historyHtml: historyHtml, onHistoryClick: onHistoryClick, goEquipment: goEquipment, trailCount: trailCount, currentRequest: current, editNode: editNode, showEquipment: showEquipment, adoptNow: adopt, onInput: onInput, html: html, onChange: onChange, onClick: onClick, afterRender: afterRender, count: count, ui: ui, reset: reset, pickSheet: pickSheet, selected: selected, editMode: editMode, setEditMode: setEditMode };
})(window.KIP = window.KIP || {});
