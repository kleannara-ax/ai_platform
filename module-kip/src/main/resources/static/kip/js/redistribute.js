/*
 * redistribute.js — 유량 조정 계산: 설비·배관을 추가하거나 제거할 때 전·후단 배관 유량을 다시 계산한다
 *
 * 세 가지 값을 구분한다.
 *   인허가 기준 최대량 : 통합공정도 엑셀에 적힌 수치. 프로그램이 바꾸지 않는다(상한으로 쓴다).
 *   확정 설계 유량     : 확정된 변경 요청이 반영된 현재 값. 처음에는 인허가 기준과 같다(changes.design 에 차이만 저장).
 *   변경안 유량        : 지금 작성 중인 변경 요청의 계산 결과. 확정하기 전에는 어디에도 반영하지 않는다.
 *
 * 배관 = "출발 설비 → 도착 설비(또는 외부)" 하나, 유량도 하나. 엑셀에는 출발 시트의 유출 문구와 도착 시트의
 * 유입 문구 두 곳에 적히지만 한 배관으로 묶어 양쪽 설비 수지에 같은 값을 쓴다.
 *
 * 조정 규칙 (사용자 요구 2026-12-01)
 *   A. 대체 이전   : 신규 배관이 기존 배관의 유량을 넘겨받으면 그만큼 기존 배관에서 빼고 신규 배관에 더한다.
 *   B. 비율 재배분 : "비율 자동 조절"이 켜져 있으면 설비의 목표 총량에서 신규·고정·이전 배관을 먼저 빼고,
 *                    남은 양을 조정 가능한 기존 배관에 "확정 설계 유량" 비율대로 나눈다.
 *                    예) 총 유출 200, 기존 100/50/50, 신규 50 → 75/37.5/37.5
 *   C. 제거        : 제거한 배관은 0. 설비를 제거하면 연결된 배관 전부 제거. 상대 설비 수지를 다시 계산한다.
 *   전·후단 전달   : 설비의 목표 총유출 = 확정 설계 총유출 + 유입 변화량 (총유출 유지로 지정한 설비는 설계 총유출 그대로).
 *                    조정된 배관의 도착 설비로 같은 절차를 이어 간다. 한 설비로 들어오는 변화는 모두 더한 뒤 한 번 계산한다.
 *   순환 구간      : 영향이 순환 구간(서로 되돌아오는 설비 묶음)에 닿으면 그 설비에서 전달을 멈추고 확인 지점으로 표시한다.
 *   자동으로 하지 않는 것: 인허가 기준 변경, 수치 없는 (필요시) 배관 열기, 외부 취수·방류 임의 변경.
 *
 * 사용자 피드백 2026-12-02
 *   - 설비 사이를 도는 배관(공정 안·공정 사이 순환)은 인허가 기준보다 커져도 된다(오류 아님). 대신 흐름도에서
 *     설비에 기존 대비 증가량을 빨간색으로 보여 준다. 공정 밖으로 나가거나 밖에서 들어오는 배관은 여전히 상한을 넘을 수 없다.
 *   - 하천 방류량과 하천 유입량은 어떤 경우에도 바뀔 수 없다(자동 조정 대상에서 빼고, 직접 바꿔도 오류).
 *   - 기존 경로와 신규 경로를 함께 쓰는 것은 막지 않는다. 대체 여부는 배관마다 사용자가 지정한다.
 *
 * 배분은 같은 물질의 배관끼리만 한다(사용자 결정 2026-11-25). 유입 물질과 같은 물질의 유출 배관이 없으면
 * 임의로 다른 물질에 나누지 않고 확인 항목으로 남긴다.
 * 계산은 언제나 확정 설계에서 새로 시작한다(미리보기 결과를 다음 계산의 기준으로 쓰지 않는다).
 */
(function (KIP) {
  'use strict';

  var TOL = 1e-6, SAME = 0.0051;
  var cache = { data: null, graph: null };

  function norm(s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); }
  function isTon(u) { u = String(u || '').toLowerCase(); return u === '톤/일' || u === 'ton/일'; }
  function round(v) { return Math.round(v * 1e6) / 1e6; }

  /* ---------- 1. 공정도에서 배관 목록 만들기 (인허가 기준) ---------- */

  function build(data) {
    if (cache.data === data) return cache.graph;
    var canon = {}, names = {}, pipes = [], outSide = {}, inSide = {};

    data.files.forEach(function (f) {
      f.sheets.forEach(function (s) {
        if (s.hidden) return;
        s.blocks.forEach(function (b) {
          (b.ids && b.ids.length ? b.ids : [b.id]).forEach(function (id) { if (!canon[id]) canon[id] = b.id; });
          if (!names[b.id]) names[b.id] = b.lines[1] || '';
        });
      });
    });
    function c(id) { return canon[id] || id; }

    function addPipe(from, toIds, labels, fl, text, flags) {
      var uniq = toIds.filter(function (id, i) { return toIds.indexOf(id) === i; });
      var p = {
        key: text.sheet + '!' + text.cell, from: from, to: uniq.length === 1 ? uniq[0] : null, toIds: uniq,
        fromLabel: labels.from || '', toLabel: labels.to || '',
        mat: norm(fl.material), material: fl.material, orig: fl.amount, standby: fl.amount === null, texts: [text]
      };
      if (flags) Object.keys(flags).forEach(function (k) { p[k] = flags[k]; });
      pipes.push(p);
      return p;
    }

    data.files.forEach(function (f, fi) {
      f.sheets.forEach(function (s, si) {
        if (s.hidden) return;
        s.flows.forEach(function (fl) {
          if (fl.strike || fl.closed || fl.duplicate || !fl.owner) return;
          if (fl.amount !== null && !isTon(fl.unit)) return;
          var ids = fl.other && fl.other.ids ? fl.other.ids.map(c) : [];
          var text = { key: fi + ':' + si + ':' + fl.cell, fi: fi, si: si, sheet: s.name, cell: fl.cell, text: fl.text, amount: fl.amount };
          var owner = c(fl.owner), p;
          if (fl.dir === 'out' || fl.dir === 'treat') {
            p = addPipe(owner, ids, { to: fl.other ? fl.other.label : '' }, fl, text);
            if (p.to && fl.amount !== null) (outSide[owner + '>' + p.to] = outSide[owner + '>' + p.to] || []).push(p);
          } else if (fl.dir === 'internal') {
            if (ids.length) addPipe(ids[0], [owner], {}, fl, text);
          } else if (fl.dir === 'in') {
            var one = ids.length && ids.every(function (id) { return id === ids[0]; }) && canon[ids[0]] && ids[0] !== owner;
            if (one && fl.amount !== null) {
              // 도착 쪽 문구: 출발 시트의 유출 문구와 한 배관으로 묶는다(아래)
              var k = ids[0] + '>' + owner;
              (inSide[k] = inSide[k] || []).push({ mat: norm(fl.material), fl: fl, text: text });
            } else if (one) {
              addPipe(ids[0], [owner], {}, fl, text, { inOnly: true });
            } else if (!ids.length || !ids.some(function (id) { return canon[id]; })) {
              // 공정도에 없는 곳에서 들어오는 유입 = 외부 유입(하천수, 약품, 외기 등)
              addPipe(null, [owner], { from: (fl.other && (fl.other.label || fl.other.name)) || ids.join(', ') || '외부' }, fl, text);
            } else {
              // 여러 설비에서 함께 들어오는 유입: 출발 설비를 하나로 정할 수 없다
              addPipe(null, [owner], { from: ids[0] + ' 등 ' + ids.length + '개' }, fl, text, { fromIds: ids });
            }
          }
        });
      });
    });

    // 출발 쪽 문구와 도착 쪽 문구를 한 배관으로 묶는다
    Object.keys(inSide).forEach(function (k) {
      var outs = (outSide[k] || []).slice(), ins = inSide[k].slice();
      function attach(p, i, flag) {
        p.texts.push(i.text);
        if (Math.abs(p.orig - i.fl.amount) > SAME) p.mismatch = true;   // 원본에서 두 시트의 수치가 다름
        if (flag) p.materialDiffers = true;
      }
      [function (p, i) { return p.mat === i.mat && Math.abs(p.orig - i.fl.amount) <= SAME; },
       function (p, i) { return p.mat === i.mat; }].forEach(function (test) {
        outs = outs.filter(function (p) {
          var j = -1;
          ins.some(function (i, n) { if (test(p, i)) { j = n; return true; } return false; });
          if (j < 0) return true;
          attach(p, ins.splice(j, 1)[0]);
          return false;
        });
      });
      if (outs.length === 1 && ins.length === 1) { attach(outs[0], ins[0], true); ins = []; }
      var parts = k.split('>');
      ins.forEach(function (i) { addPipe(parts[0], [parts[1]], {}, i.fl, i.text, { inOnly: true }); });
    });

    // 같은 키가 겹치면(한 셀 문구가 두 번 쓰이는 일은 없지만 안전하게) 뒤에 번호를 붙인다
    var seen = {};
    pipes.forEach(function (p) { if (seen[p.key]) p.key += '#' + (++seen[p.key]); else seen[p.key] = 1; });

    cache.data = data;
    cache.graph = { canon: canon, names: names, pipes: pipes };
    return cache.graph;
  }

  /* ---------- 2. 확정 설계 = 인허가 기준 + 확정된 변경 ---------- */

  // 계산의 출발점. { nodes: { 번호: { name, isNew } }, pipes: [{ key, from, to, toIds, fromLabel, toLabel, material, mat,
  //   permit(인허가 기준, 신규 배관은 null), amount(확정 설계, 수치 없는 필요시는 null), standby, isNew, texts }] }
  function base(project) {
    var d = (project.changes && project.changes.design) || {};
    var amounts = d.amounts || {}, removed = d.removedPipes || {}, standby = d.standby || {}, goneEq = d.removedEquipment || {};
    var nodes = {}, pipes = [];
    if (project.flowsheets) {
      var g = build(project.flowsheets);
      Object.keys(g.canon).forEach(function (id) {
        var cid = g.canon[id];
        if (!goneEq[cid] && !nodes[cid]) nodes[cid] = { name: g.names[cid] || '', isNew: false };
      });
      g.pipes.forEach(function (p) {
        if (removed[p.key] || (p.from && goneEq[p.from]) || (p.to && goneEq[p.to])) return;
        pipes.push({
          key: p.key, from: p.from, to: p.to, toIds: p.toIds, fromLabel: p.fromLabel, toLabel: p.toLabel,
          material: p.material, mat: p.mat, permit: p.orig,
          amount: amounts[p.key] !== undefined ? amounts[p.key] : p.orig,
          standby: standby[p.key] !== undefined ? standby[p.key] : p.standby,
          isNew: false, mismatch: !!p.mismatch, multiFrom: !!p.fromIds, texts: p.texts
        });
      });
    }
    (d.equipment || []).forEach(function (e) { if (!goneEq[e.id]) nodes[e.id] = { name: e.name || '', isNew: true }; });
    // 확정된 설비 정보 수정(설비명)은 번호는 그대로 두고 이름만 바꾼다 — 배관 연결은 설비 번호 기준이라 그대로 유지된다
    Object.keys(d.equipmentEdits || {}).forEach(function (id) { var ed = d.equipmentEdits[id]; if (nodes[id] && ed && ed.name !== undefined) nodes[id].name = ed.name; });
    (d.pipes || []).forEach(function (p) {
      if (removed[p.key] || (p.from && goneEq[p.from]) || (p.to && goneEq[p.to])) return;
      pipes.push({
        key: p.key, from: p.from || null, to: p.to || null, toIds: p.to ? [p.to] : [], fromLabel: p.fromLabel || '', toLabel: p.toLabel || '',
        material: p.material, mat: norm(p.material), permit: null,
        amount: amounts[p.key] !== undefined ? amounts[p.key] : p.amount,
        standby: !!standby[p.key], isNew: true, texts: []
      });
    });
    // 물질수지 미계산 시설(확정된 지정): 가스처럼 입출량을 맞출 수 없는 설비. 수지 검사와 자동 전달에서 뺀다
    var noBalance = {};
    Object.keys(d.noBalance || {}).forEach(function (id) { if (d.noBalance[id]) noBalance[id] = true; });
    return { nodes: nodes, pipes: pipes, noBalance: noBalance };
  }

  // 공정 밖과 이어진 배관인가: 'in'(밖에서 들어옴) | 'out'(밖으로 나감) | null(설비 사이 배관)
  function externalSide(p) {
    if (p.from && !p.to && !(p.toIds && p.toIds.length)) return 'out';
    if (!p.from && p.to && !p.multiFrom) return 'in';
    return null;
  }
  // 하천 방류·하천 유입 배관인가. 방류는 처리처 이름, 유입은 출처 이름이나 물질명에 "하천"이 들어 있는 외부 배관.
  function isRiver(p) {
    var side = externalSide(p);
    if (side === 'out') return /하천/.test(p.toLabel || '');
    if (side === 'in') return /하천/.test((p.fromLabel || '') + ' ' + (p.material || ''));
    return false;
  }

  /* ---------- 3. 순환 구간 찾기 (Tarjan, 반복문 구현) ---------- */

  // 반환: { comp: { 설비: 묶음 번호 }, loop: { 설비: true(순환 구간에 속함) }, order: [위상 순서의 설비 목록] }
  function components(nodeIds, edges) {
    var adj = {}, index = {}, low = {}, onStack = {}, stack = [], comp = {}, comps = [], counter = 0;
    nodeIds.forEach(function (n) { adj[n] = []; });
    var selfLoop = {};
    edges.forEach(function (e) { if (adj[e[0]] && adj[e[1]]) { adj[e[0]].push(e[1]); if (e[0] === e[1]) selfLoop[e[0]] = true; } });
    nodeIds.forEach(function (start) {
      if (index[start] !== undefined) return;
      var work = [{ n: start, i: 0 }];
      index[start] = low[start] = counter++; stack.push(start); onStack[start] = true;
      while (work.length) {
        var top = work[work.length - 1], n = top.n;
        if (top.i < adj[n].length) {
          var m = adj[n][top.i++];
          if (index[m] === undefined) {
            index[m] = low[m] = counter++; stack.push(m); onStack[m] = true;
            work.push({ n: m, i: 0 });
          } else if (onStack[m]) low[n] = Math.min(low[n], index[m]);
        } else {
          work.pop();
          if (work.length) { var parent = work[work.length - 1].n; low[parent] = Math.min(low[parent], low[n]); }
          if (low[n] === index[n]) {
            var members = [], x;
            do { x = stack.pop(); onStack[x] = false; comp[x] = comps.length; members.push(x); } while (x !== n);
            comps.push(members);
          }
        }
      }
    });
    var loop = {};
    comps.forEach(function (members) { if (members.length > 1 || selfLoop[members[0]]) members.forEach(function (n) { loop[n] = true; }); });
    // Tarjan 은 묶음을 "뒤에서부터"(하류 먼저) 내놓는다 → 뒤집으면 상류에서 하류 순서
    var order = [];
    for (var i = comps.length - 1; i >= 0; i--) comps[i].slice().sort().forEach(function (n) { order.push(n); });
    return { comp: comp, loop: loop, order: order };
  }

  /* ---------- 4. 변경 요청 계산 ---------- */

  /*
   * b   : base(project) 결과(확정 설계)
   * req : 변경 요청 (changes.js 의 request 구조)
   * 반환 {
   *   rows:   [{ key, pipe, old, now, diff, rules[], fixed, removed, isNew, standbyOld, standbyNow, notes[] }]  변경표(바뀌거나 지정된 배관)
   *   nodes:  [{ id, name, isNew, removed, inOld, inNow, outOld, outNow, gap }]   영향을 받은 설비. gap = 유입 변화 − 유출 변화
   *   issues: [{ level: 'error'|'check'|'info', node, pipe, amount, text }]      error 가 있으면 확정할 수 없다
   *   totals: { extIn: {old, now}, extOut: {old, now} }                          공정 전체 외부 유입·배출(순환수 제외)
   *   amountOf: { 배관 키: 변경안 유량 }, valid
   * }
   */
  // 순환하면 안 되는 배출 물질: 물질명으로 가린다
  var EMISSION = /폐수|폐기물|소음|진동|대기/;
  function compute(b, req) {
    var fmt = KIP.changes.fmt;
    var res = { rows: [], nodes: [], issues: [], totals: null, amountOf: {}, valid: false };
    function issue(level, text, extra) {
      var x = { level: level, text: text, node: null, pipe: null, amount: null };
      if (extra) Object.keys(extra).forEach(function (k) { x[k] = extra[k]; });
      res.issues.push(x);
    }
    var nodes = {};
    Object.keys(b.nodes).forEach(function (id) { nodes[id] = { name: b.nodes[id].name, isNew: b.nodes[id].isNew, removed: false }; });
// 이 요청의 설비 정보 수정: 이름은 화면 표시에 바로 쓴다. 배관·유량 계산에는 영향이 없다.
    Object.keys(req.editEquipment || {}).forEach(function (id) { var ed = req.editEquipment[id]; if (nodes[id] && ed && ed.name !== undefined) nodes[id].name = ed.name; });
    function label(id) { return id + (nodes[id] && nodes[id].name ? ' ' + nodes[id].name : ''); }
    // 물질수지 미계산 시설: 확정된 지정에 이 요청의 지정(true)·해제(false)를 덮는다
    var exempt = {};
    Object.keys(b.noBalance || {}).forEach(function (id) { if (b.noBalance[id]) exempt[id] = true; });
    Object.keys(req.noBalance || {}).forEach(function (id) { if (req.noBalance[id]) exempt[id] = true; else delete exempt[id]; });

    // 배관 상태. old/now 가 null 이면 수치 없는 (필요시) 배관
    var st = {}, list = [];
    function addState(p, old) {
      var s = { p: p, key: p.key, old: old, now: old, locked: false, fixed: false, removed: false, isNew: false, rules: [], notes: [], standbyNow: !!p.standby, river: isRiver(p), over: 0 };
      st[p.key] = s; list.push(s);
      return s;
    }
    b.pipes.forEach(function (p) { addState(p, p.amount); });
    function val(x) { return x === null || x === undefined ? 0 : x; }

    /* 4-1. 요청 내용을 직접 반영 */
    (req.addEquipment || []).forEach(function (e) {
      var id = String(e.id || '').trim();
      if (!id) { issue('error', '신규 설비의 관리번호가 비어 있습니다.'); return; }
      if (nodes[id]) { issue('error', '신규 설비 번호 ' + id + ' 는 이미 있는 설비입니다.', { node: id }); return; }
      nodes[id] = { name: e.name || '', isNew: true, removed: false, limit: e.limit === undefined ? null : e.limit };
    });
    (req.removeEquipment || []).forEach(function (id) {
      if (!nodes[id]) { issue('error', '폐쇄할 설비 ' + id + ' 를 찾을 수 없습니다.', { node: id }); return; }
      nodes[id].removed = true;
      list.forEach(function (s) {
        if (s.p.from !== id && s.p.to !== id && s.p.toIds.indexOf(id) === -1) return;
        if (s.removed) return;
        s.now = 0; s.removed = true; s.locked = true; s.rules.push('C 폐쇄(설비 ' + id + ' 폐쇄)');
      });
    });
    (req.removePipes || []).forEach(function (key) {
      var s = st[key];
      if (!s) { issue('error', '제거할 배관 ' + key + ' 를 찾을 수 없습니다.', { pipe: key }); return; }
      if (s.removed) return;
      s.now = 0; s.removed = true; s.locked = true; s.rules.push('C 제거');
    });
    (req.addPipes || []).forEach(function (np, i) {
      var name = '신규 배관 ' + (i + 1);
      var from = String(np.from || '').trim() || null, to = String(np.to || '').trim() || null;
      var p = {
        key: 'new:' + np.uid, from: from, to: to, toIds: to ? [to] : [], fromLabel: np.fromLabel || '', toLabel: np.toLabel || '',
        material: np.material || '', mat: norm(np.material), permit: null, amount: null, standby: false, isNew: true, texts: []
      };
      var s = addState(p, null);
      s.isNew = true; s.locked = true; s.rules.push('신규');
      s.now = np.amount === null || np.amount === undefined ? null : np.amount;
      if (!from && !to) issue('error', name + ': 출발 설비와 도착 설비가 모두 비어 있습니다.', { pipe: p.key });
      if (from && (!nodes[from] || nodes[from].removed)) issue('error', name + ': 출발 설비 ' + from + (nodes[from] ? ' 는 이 요청에서 폐쇄하는 설비입니다.' : ' 를 찾을 수 없습니다(연결 누락).'), { pipe: p.key });
      if (to && (!nodes[to] || nodes[to].removed)) issue('error', name + ': 도착 설비 ' + to + (nodes[to] ? ' 는 이 요청에서 폐쇄하는 설비입니다.' : ' 를 찾을 수 없습니다(연결 누락).'), { pipe: p.key });
      if (from && to && from === to) issue('error', name + ': 출발 설비와 도착 설비가 같습니다.', { pipe: p.key });
      if (!p.mat) issue('error', name + ': 물질명이 비어 있습니다.', { pipe: p.key });
      if (s.now === null) issue('error', name + ': 유량이 비어 있습니다.', { pipe: p.key });
      else if (s.now < 0) issue('error', name + ': 유량은 0 이상이어야 합니다.', { pipe: p.key });
      // A. 기존 배관의 유량을 넘겨받는다
      (np.replaces || []).forEach(function (r) {
        var o = st[r.pipe];
        if (!o || o.isNew) { issue('error', name + ': 대체 대상 배관 ' + r.pipe + ' 를 찾을 수 없습니다.', { pipe: p.key }); return; }
        if (o.removed) { issue('error', name + ': 대체 대상 배관은 이 요청에서 제거하는 배관입니다. 제거와 이전을 함께 지정할 수 없습니다.', { pipe: o.key }); return; }
        var moved = r.amount === null || r.amount === undefined ? val(o.old) : r.amount;
        if (moved < 0) { issue('error', name + ': 이전량은 0 이상이어야 합니다.', { pipe: o.key }); return; }
        if (moved - val(o.now) > TOL) issue('error', name + ': 이전량 ' + fmt(moved) + ' 이 대체 대상 배관의 유량 ' + fmt(val(o.now)) + ' 보다 큽니다.', { pipe: o.key, amount: moved - val(o.now) });
        o.now = round(val(o.now) - moved); o.locked = true;
        o.rules.push('A 이전(' + fmt(moved) + ' → ' + name + ')');
        s.notes.push('기존 배관 ' + o.key + ' 에서 ' + fmt(moved) + ' 넘겨받음');
        if (r.toStandby) { o.standbyNow = true; o.notes.push('(필요시) 표기로 전환'); }
        if (Math.abs(o.now) <= TOL) o.notes.push('전량 이전');
        else {
          o.notes.push('일부 이전, 잔여 ' + fmt(o.now));
          issue('info', '기존 경로(' + pipeName(o) + ', 잔여 ' + fmt(o.now) + ')와 신규 경로를 함께 씁니다. 전·후단 유량은 수치를 직접 지정하거나 비율 자동 조절로 맞춥니다.', { pipe: o.key });
        }
        if (o.p.mat !== p.mat) issue('check', name + ': 대체 대상 배관의 물질("' + o.p.material + '")과 신규 배관의 물질("' + p.material + '")이 다릅니다.', { pipe: p.key });
      });
    });
    function pipeName(s) {
      var p = s.p;
      return (p.from ? label(p.from) : (p.fromLabel || '외부')) + ' → ' + (p.to ? label(p.to) : p.toIds.length ? p.toIds[0] + ' 등 ' + p.toIds.length + '개' : (p.toLabel || '외부')) + ' "' + p.material + '"';
    }
    // 수동 고정 / (필요시) 배관에 유량 배정
    Object.keys(req.fixed || {}).forEach(function (key) {
      var s = st[key], v = req.fixed[key];
      if (!s) { issue('error', '고정할 배관 ' + key + ' 를 찾을 수 없습니다.', { pipe: key }); return; }
      if (s.removed) { issue('error', '제거하는 배관은 고정할 수 없습니다: ' + pipeName(s), { pipe: key }); return; }
      if (v === null || v === undefined || !(v >= 0)) { issue('error', '고정값은 0 이상의 수치여야 합니다: ' + pipeName(s), { pipe: key }); return; }
      if (s.rules.length && !s.isNew) s.notes.push('이전·조정보다 수동 고정값을 우선함');
      s.now = v; s.locked = true; s.fixed = true; s.rules.push(s.old === null ? '(필요시) 배관에 유량 배정' : '수동 고정');
    });
    Object.keys(req.standby || {}).forEach(function (key) {
      var s = st[key];
      if (s) { s.standbyNow = !!req.standby[key]; if (s.standbyNow !== !!s.p.standby) s.notes.push(s.standbyNow ? '(필요시) 표기로 전환' : '(필요시) 표기 해제'); }
    });

    /* 4-2. 설비별 배관 목록, 순환 구간, 처리 순서 */
    var ins = {}, outs = {};
    list.forEach(function (s) {
      if (s.p.from && nodes[s.p.from]) (outs[s.p.from] = outs[s.p.from] || []).push(s);
      if (s.p.to && nodes[s.p.to]) (ins[s.p.to] = ins[s.p.to] || []).push(s);
    });
    var ids = Object.keys(nodes).sort();
    var cc = components(ids, list.filter(function (s) { return s.p.from && s.p.to && !s.removed; }).map(function (s) { return [s.p.from, s.p.to]; }));
    var keep = req.keep || {};

    function sum(arr, mat, field) {
      var t = 0;
      (arr || []).forEach(function (s) { if (s.p.mat === mat) t += val(s[field]); });
      return t;
    }
    function mats(id) {
      var m = {};
      (ins[id] || []).concat(outs[id] || []).forEach(function (s) { m[s.p.mat] = s.p.material; });
      return m;
    }

    var dirty = {}, done = {}, stopped = {};
    list.forEach(function (s) {
      if (!s.locked && !s.isNew) return;
      if (s.p.from && nodes[s.p.from]) dirty[s.p.from] = true;
      if (s.p.to && nodes[s.p.to]) dirty[s.p.to] = true;
    });
    Object.keys(keep).forEach(function (id) { if (nodes[id]) dirty[id] = true; });
    var origin = {};
    Object.keys(dirty).forEach(function (id) { origin[id] = true; });

    // 남은 양을 조정 가능한 배관에 확정 설계 유량 비율대로 나눈다. 반환: 바뀐 배관 목록
    function distribute(id, side, mat, material, target, pipes) {
      var word = side === 'out' ? '유출' : '유입';
      var current = sum(pipes, mat, 'now');
      if (Math.abs(current - target) <= TOL) return [];
      var mine = pipes.filter(function (s) { return s.p.mat === mat; });
      // 수치 없는 (필요시) 배관은 자동으로 열지 않고, 외부에서 들어오는 양(취수 등)은 자동으로 바꾸지 않는다
      // 하천 방류·하천 유입 배관은 바뀔 수 없으므로 조정 대상에서 뺀다
      var adjustable = mine.filter(function (s) { return !s.locked && !s.removed && !s.river && s.old !== null && s.old > TOL && !(side === 'in' && !s.p.from); });
      var gap = round(target - current);
      // 순환 구간의 기존 설비는 입출량이 맞지 않아도 되므로(회의 결정 2026-12-02) 배분하지 못한 양도 오류가 아니라 참고로 알린다
      function soft(nid) { return cc.loop[nid] && !nodes[nid].isNew ? 'info' : 'error'; }
      var who = label(id) + ' "' + material + '" ' + word;
      if (!req.autoRatio) {
        issue(soft(id), who + ': 미배분 ' + (gap > 0 ? '+' : '') + fmt(gap) + ' 톤/일. 연결 배관 비율별 분배를 쓰지 않으므로 흐름도에서 배관 유량을 직접 지정해야 합니다(목표 ' + fmt(round(target)) + ', 현재 ' + fmt(round(current)) + ').', { node: id, amount: gap });
        return [];
      }
      var lockedSum = 0, baseSum = 0;
      mine.forEach(function (s) { if (adjustable.indexOf(s) === -1) lockedSum += val(s.now); else baseSum += s.old; });
      var remaining = round(target - lockedSum);
      if (remaining < -TOL) {
        issue(soft(id), who + ': 신규·고정 배관의 합(' + fmt(round(lockedSum)) + ')이 목표 총량(' + fmt(round(target)) + ')보다 ' + fmt(-remaining) + ' 많습니다. 배분할 잔여량이 음수입니다.', { node: id, amount: remaining });
        return [];
      }
      if (!adjustable.length || baseSum <= TOL) {
        if (remaining > TOL || Math.abs(gap) > TOL) {
          issue(soft(id), who + ': ' + (gap > 0 ? '부족' : '초과') + ' ' + fmt(Math.abs(gap)) + ' 톤/일. 조정 가능한 기존 배관이 없습니다(공급원·배출 경로를 정해야 합니다).', { node: id, amount: gap });
        }
        return [];
      }
      var changed = [];
      adjustable.forEach(function (s) {
        var v = round(remaining * s.old / baseSum);
        if (Math.abs(v - s.now) <= TOL) return;
        s.now = v;
        if (s.rules.indexOf('B 비율 재배분') === -1) s.rules.push('B 비율 재배분');
        changed.push(s);
      });
      return changed;
    }

    function processNode(id) {
      done[id] = true;
      var n = nodes[id];
      if (n.removed) return [];
      if (exempt[id]) return [];      // 미계산 시설은 유입 변화를 유출로 넘기지 않는다(입출량이 원래 맞지 않는 설비)
      var k = keep[id] || {}, m = mats(id), touched = [];
      Object.keys(m).sort().forEach(function (mat) {
        var inOld = sum(ins[id], mat, 'old'), outOld = sum(outs[id], mat, 'old');
        // 총유입 유지: 다른 유입 배관을 비율대로 조정한다(상류 설비로 영향이 간다)
        if (k['in']) {
          distribute(id, 'in', mat, m[mat], inOld, ins[id] || []).forEach(function (s) { s.locked = true; touched.push({ s: s, node: s.p.from, up: true }); });
        }
        var dIn = sum(ins[id], mat, 'now') - inOld;
        var hasOut = (outs[id] || []).some(function (s) { return s.p.mat === mat; });
        if (!hasOut) return;     // 이 물질의 유출 배관이 없으면 아래 수지 점검에서 알린다
        var target = k.out ? outOld : outOld + dIn;
        if (k.out && Math.abs(dIn) > TOL) {
          issue('error', label(id) + ': 총유출 ' + fmt(round(outOld)) + ' 을 유지하려면 "' + m[mat] + '" 유입이 ' + fmt(Math.abs(round(dIn))) + ' 톤/일 ' + (dIn < 0 ? '부족' : '초과') + '합니다. 공급 경로를 지정하거나 총유출 유지를 푸세요.', { node: id, amount: round(dIn) });
        }
        distribute(id, 'out', mat, m[mat], target, outs[id] || []).forEach(function (s) { touched.push({ s: s, node: s.p.to, up: false }); });
      });
      return touched;
    }

    // 상류에서 하류 순서로 한 번씩. 총유입 유지로 상류가 바뀌면 그 설비만 다음 바퀴에 다시 계산한다(최대 3바퀴).
    for (var sweep = 0; sweep < 3 && Object.keys(dirty).length; sweep++) {
      var next = {};
      cc.order.forEach(function (id) {
        if (!dirty[id]) return;
        delete dirty[id];
        processNode(id).forEach(function (t) {
          var d = t.node;
          if (!d || !nodes[d]) {
            if (!t.up && t.s.p.toIds.length > 1) issue('check', '여러 설비로 가는 배관이 조정됐습니다. 그 뒤 설비들은 계산하지 않았습니다: ' + pipeName(t.s), { pipe: t.s.key });
            return;
          }
          if (t.up) { next[d] = true; return; }
          // 순환 구간에 닿으면 멈춘다(변경을 직접 지정한 설비는 한 번 계산한다)
          if (cc.loop[d] && (done[d] || !origin[d])) { (stopped[d] = stopped[d] || []).push(t.s); return; }
          if (done[d]) next[d] = true; else dirty[d] = true;
        });
      });
      Object.keys(next).forEach(function (id) { if (!(cc.loop[id] && done[id] && !origin[id])) dirty[id] = true; });
    }

    /* 4-3. 검증 */
    var affected = {};
    list.forEach(function (s) {
      var changed = s.isNew || s.removed || s.fixed || s.locked || Math.abs(val(s.now) - val(s.old)) > TOL || (s.now === null) !== (s.old === null) || s.standbyNow !== !!s.p.standby;
      if (!changed) return;
      if (s.p.from && nodes[s.p.from]) affected[s.p.from] = true;
      if (s.p.to && nodes[s.p.to]) affected[s.p.to] = true;
      if (val(s.now) < -TOL) issue('error', '음수 유량: ' + pipeName(s) + ' ' + fmt(round(s.now)), { pipe: s.key, amount: round(s.now) });
      if (!s.isNew && s.p.permit !== null && s.p.permit !== undefined && val(s.now) - s.p.permit > SAME) {
        var ext = externalSide(s.p);
        s.over = round(s.now - s.p.permit);
        // 설비 사이를 도는 배관은 인허가 기준을 넘어도 된다(흐름도에서 증가량을 빨간색으로 보여 준다). 공정 밖과 이어진 배관만 막는다.
        if (ext) issue('error', '상한 초과: ' + pipeName(s) + ' 인허가 기준 ' + fmt(s.p.permit) + ', 변경안 ' + fmt(round(s.now)) + ', 초과 ' + fmt(s.over) + (ext === 'out' ? ' (공정 밖으로 나가는 배관)' : ' (공정 밖에서 들어오는 배관)'), { pipe: s.key, amount: s.over });
        else issue('info', '순환 배관이 인허가 기준을 넘습니다(허용): ' + pipeName(s) + ' 인허가 기준 ' + fmt(s.p.permit) + ', 변경안 ' + fmt(round(s.now)) + ', 초과 ' + fmt(s.over), { pipe: s.key, amount: s.over });
      }
      if (s.river && (s.removed || Math.abs(val(s.now) - val(s.old)) > TOL)) {
        issue('error', '하천 ' + (externalSide(s.p) === 'out' ? '방류량' : '유입량') + '은 바꿀 수 없습니다: ' + pipeName(s) + ' ' + (s.old === null ? '없음' : fmt(val(s.old))) + ' → ' + (s.removed ? '제거' : fmt(round(val(s.now)))), { pipe: s.key, amount: round(val(s.now) - val(s.old)) });
      }
      if (!s.isNew && s.p.permit === null && s.fixed) issue('info', '수치 없는 (필요시) 배관에 유량 ' + fmt(s.now) + ' 을 배정했습니다. 인허가 기준에 수치가 없어 상한은 비교하지 않았습니다: ' + pipeName(s), { pipe: s.key });
      if (!s.isNew && !s.fixed && !s.removed && !s.river && !s.p.to && !s.p.toIds.length && Math.abs(val(s.now) - val(s.old)) > TOL) {
        issue('check', '공정 밖으로 나가는 양이 자동 조정으로 바뀝니다: ' + pipeName(s) + ' ' + fmt(val(s.old)) + ' → ' + fmt(round(s.now)), { pipe: s.key });
      }
      if (s.p.mismatch) issue('info', '원본에서 두 시트의 수치가 서로 다른 배관입니다(출발 쪽 수치 기준): ' + pipeName(s), { pipe: s.key });
      res.rows.push({
        key: s.key, pipe: s.p, name: pipeName(s), old: s.old, now: s.now === null ? null : round(s.now),
        diff: round(val(s.now) - val(s.old)), rules: s.rules, fixed: s.fixed, removed: s.removed, isNew: s.isNew,
        standbyOld: !!s.p.standby, standbyNow: s.standbyNow, notes: s.notes
      });
    });
    Object.keys(origin).forEach(function (id) { affected[id] = true; });
    Object.keys(req.noBalance || {}).forEach(function (id) { if (nodes[id]) affected[id] = true; });
    Object.keys(affected).sort().forEach(function (id) {
      var n = nodes[id];
      var row = { id: id, name: n.name, isNew: n.isNew, removed: n.removed, inOld: 0, inNow: 0, outOld: 0, outNow: 0, gap: 0, loop: !!cc.loop[id], exempt: !!exempt[id] };
      (ins[id] || []).forEach(function (s) { row.inOld += val(s.old); row.inNow += val(s.now); });
      (outs[id] || []).forEach(function (s) { row.outOld += val(s.old); row.outNow += val(s.now); });
      ['inOld', 'inNow', 'outOld', 'outNow'].forEach(function (f) { row[f] = round(row[f]); });
      // 수지 차이는 "변화량"으로 본다(원본 자체가 안 맞는 설비가 있어도 이번 변경으로 생긴 차이만 잡는다)
      row.gap = round((row.inNow - row.inOld) - (row.outNow - row.outOld));
      res.nodes.push(row);
      if (n.removed) return;
      // 순환 구간(공정 안에서 도는 것과 공정 사이를 도는 것 모두)에 속한 기존 설비는 이번 변경으로 입출량이 달라져도 된다
      // (회의 결정 2026-12-02, 규칙 3·5·6). 오류가 아니라 참고로만 알린다. 신규 설비 자체의 입량 = 출량은 그대로 검사한다.
      row.loopOk = !row.exempt && !!cc.loop[id] && !n.isNew && Math.abs(row.gap) > SAME;
      if (row.exempt) {
        if (Math.abs(row.gap) > SAME) issue('info', '물질수지 미계산 시설(허용): ' + label(id) + ' — 입출량 차이 ' + fmt(Math.abs(row.gap)) + ' 톤/일은 검사하지 않습니다.', { node: id, amount: row.gap });
      } else if (row.loopOk) {
        issue('info', '순환 구간 수지 차이(허용): ' + label(id) + ' — 이번 변경으로 ' + (row.gap > 0 ? '입량이 출량보다 ' : '출량이 입량보다 ') + fmt(Math.abs(row.gap)) + ' 톤/일 많아졌습니다. 순환 구간이라 확정할 수 있습니다.', { node: id, amount: row.gap, loop: true });
      } else if (Math.abs(row.gap) > SAME) {
        var why = '';
        if (stopped[id]) why = ' 순환 구간이라 자동 계산을 여기서 멈췄습니다. 이 설비의 유출 배관을 직접 고정하거나 확인이 필요합니다.';
        else {
          var m = mats(id), lone = Object.keys(m).filter(function (mat) {
            return Math.abs(sum(ins[id], mat, 'now') - sum(ins[id], mat, 'old')) > TOL && !(outs[id] || []).some(function (s) { return s.p.mat === mat; });
          });
          if (lone.length) why = ' 유입이 달라진 물질("' + lone.map(function (x) { return m[x]; }).join('", "') + '")과 같은 물질의 유출 배관이 없어 자동으로 나누지 않았습니다.';
          if (n.isNew) why = ' 신규 설비는 전단 공급량 합계와 후단 수취량 합계(별도 유입·배출·손실 포함)가 같아야 합니다.';
        }
        issue('error', (cc.loop[id] ? '수지 불일치: ' : '비순환 물질수지 불일치: ') + label(id) + ' 유입 ' + fmt(row.inNow) + ' / 유출 ' + fmt(row.outNow) + ' — 이번 변경으로 유입이 ' + fmt(Math.abs(row.gap)) + ' 톤/일 ' + (row.gap > 0 ? '남습니다(배출 경로 필요).' : '부족합니다(공급 경로 필요).') + why,
          { node: id, amount: row.gap, loop: !!stopped[id] });
      }
      // 배출 물질(폐수·폐기물·소음진동 등)은 순환하면 안 되는 비순환 물질수지다(사용자 결정 2026-12-10).
      // 순환 구간에 속한 설비라도 이번 변경으로 그 물질의 유입·유출이 달라졌으면 달라진 양이 서로 같아야 확정할 수 있다.
      // 그 물질이 들어오기만 하거나 나가기만 하는 설비(발생원·처리시설)는 비교할 짝이 없어 검사하지 않는다.
      if (!row.exempt) {
        var emIn = 0, emOut = 0, hasEmIn = false, hasEmOut = false;
        (ins[id] || []).forEach(function (s) { if (EMISSION.test(s.p.material || '')) { hasEmIn = true; emIn += val(s.now) - val(s.old); } });
        (outs[id] || []).forEach(function (s) { if (EMISSION.test(s.p.material || '')) { hasEmOut = true; emOut += val(s.now) - val(s.old); } });
        row.emGap = hasEmIn && hasEmOut ? round(emIn - emOut) : 0;
        if (Math.abs(row.emGap) > SAME && (row.loopOk || Math.abs(row.gap) <= SAME)) {
          issue('error', '비순환 물질수지 불일치(폐수·폐기물 등 배출 물질): ' + label(id) + ' — 이번 변경으로 배출 물질 유입이 ' + fmt(round(emIn)) + ', 유출이 ' + fmt(round(emOut)) + ' 톤/일 달라져 ' + fmt(Math.abs(row.emGap)) + ' 톤/일이 맞지 않습니다. 배출 물질은 순환 구간이어도 유입·유출 변화가 같아야 합니다.',
            { node: id, amount: row.emGap, emission: true });
        }
      }
      if (n.isNew && n.limit !== null && n.limit !== undefined && row.inNow - n.limit > SAME) {
        issue('error', '용량 초과: ' + label(id) + ' 유입 ' + fmt(row.inNow) + ' 이 유입 한도 ' + fmt(n.limit) + ' 를 ' + fmt(round(row.inNow - n.limit)) + ' 넘습니다.', { node: id, amount: round(row.inNow - n.limit) });
      }
      if (n.isNew && !(ins[id] || []).length && !(outs[id] || []).length) issue('error', '연결 누락: 신규 설비 ' + label(id) + ' 에 연결된 배관이 없습니다.', { node: id });
    });
    Object.keys(stopped).forEach(function (id) {
      issue('check', '순환 구간 확인 지점: ' + label(id) + ' — 영향이 순환 구간에 닿아 이 설비부터는 반복 계산하지 않았습니다. 들어오는 배관: ' +
        stopped[id].map(function (s) { return pipeName(s) + ' ' + fmt(val(s.old)) + ' → ' + fmt(round(val(s.now))); }).join(' / '), { node: id, loop: true });
    });

    // 공정 전체의 외부 유입·배출 (설비 사이를 도는 순환수는 넣지 않는다)
    var t = { extIn: { old: 0, now: 0 }, extOut: { old: 0, now: 0 }, riverIn: { old: 0, now: 0 }, riverOut: { old: 0, now: 0 } };
    list.forEach(function (s) {
      var external = s.p.from && !s.p.to && !s.p.toIds.length ? 'extOut' : !s.p.from && s.p.to ? 'extIn' : null;
      if (!external) return;
      t[external].old += val(s.old); t[external].now += val(s.now);
      if (s.river) { var rk = external === 'extOut' ? 'riverOut' : 'riverIn'; t[rk].old += val(s.old); t[rk].now += val(s.now); }
    });
    ['extIn', 'extOut', 'riverIn', 'riverOut'].forEach(function (k2) { t[k2].old = round(t[k2].old); t[k2].now = round(t[k2].now); });
    res.totals = t;

    list.forEach(function (s) { res.amountOf[s.key] = s.now === null ? null : round(s.now); });
    // 흐름도용: 모든 배관의 상태와 설비 정보
    res.all = list.map(function (s) {
      return { key: s.key, p: s.p, old: s.old, now: s.now === null ? null : round(s.now), removed: s.removed, isNew: s.isNew, fixed: s.fixed, standbyOld: !!s.p.standby, standbyNow: s.standbyNow, river: s.river, over: s.over };
    });
    res.nodeInfo = nodes;
    res.loop = cc.loop;
    res.exempt = exempt;
    res.rows.sort(function (x, y) { return (y.isNew - x.isNew) || (y.removed - x.removed) || x.name.localeCompare(y.name, 'ko'); });
    res.valid = !res.issues.some(function (x) { return x.level === 'error'; });
    return res;
  }

  /* ---------- 5. 확정: 변경안을 확정 설계에 반영 ---------- */

  // 검증을 통과한 결과만 반영한다. 인허가 기준(엑셀에서 읽은 값)은 건드리지 않는다. 반환: 반영 여부
  function confirm(project, req, result) {
    if (!result || !result.valid) return false;
    var d = project.changes.design;
    result.rows.forEach(function (r) {
      if (r.isNew) {
        var np = req.addPipes.filter(function (x) { return 'new:' + x.uid === r.key; })[0];
        d.pipes.push({
          key: 'd:' + np.uid, from: r.pipe.from, to: r.pipe.to, fromLabel: r.pipe.fromLabel, toLabel: r.pipe.toLabel,
          material: r.pipe.material, amount: r.now, request: req.uid, box: np.box || null, via: np.via || ''
        });
        return;
      }
      if (r.removed) { d.removedPipes[r.key] = true; delete d.amounts[r.key]; return; }
      if (r.now !== r.old) d.amounts[r.key] = r.now;
      if (r.standbyNow !== r.standbyOld) d.standby[r.key] = r.standbyNow;
    });
    (req.addEquipment || []).forEach(function (e) {
      d.equipment.push({ id: e.id, name: e.name, permitName: e.permitName || '', itemNo: e.itemNo || '????', capacity: e.capacity || '', count: e.count || '', limit: e.limit, sheetName: e.sheetName || '', request: req.uid, place: e.place || null, color: e.color || '', extras: (e.extras || []).slice(), codes: JSON.parse(JSON.stringify(e.codes || {})), ww: e.ww !== false });
    });
d.equipmentEdits = d.equipmentEdits || {};
    Object.keys(req.editEquipment || {}).forEach(function (id) {
      var ed = req.editEquipment[id], own = d.equipment.filter(function (e) { return e.id === id; })[0];
      if (own) { Object.keys(ed).forEach(function (f) { own[f] = ed[f]; }); return; }     // 앞서 확정된 신규 설비는 그 기록을 직접 고친다
      var t = d.equipmentEdits[id] = d.equipmentEdits[id] || {};
      Object.keys(ed).forEach(function (f) { t[f] = ed[f]; });
    });
    d.noBalance = d.noBalance || {};
    Object.keys(req.noBalance || {}).forEach(function (id) { if (req.noBalance[id]) d.noBalance[id] = true; else delete d.noBalance[id]; });
    (req.removeEquipment || []).forEach(function (id) {
      d.removedEquipment[id] = true;
      d.equipment = d.equipment.filter(function (e) { return e.id !== id; });
    });
    return true;
  }

  KIP.redistribute = { graph: build, base: base, compute: compute, confirm: confirm, components: components, isTon: isTon };
})(window.KIP = window.KIP || {});
