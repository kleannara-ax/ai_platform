/*
 * flow-diagram.js — 변경안 흐름도 (변경 요청 화면 안)
 *   추가·변경한 설비를 중심으로 전단·후단 설비와 배관을 유량 방향(왼쪽 → 오른쪽)으로 그린다.
 *   - 왼쪽 끝 = 유입 경계(외부 공급원), 오른쪽 끝 = 배출 경계(외부 배출처). 양 끝에 공정 전체 합계를 적는다.
 *   - 배관 = 가는 화살표(사용자 요구 2026-12-10: 두꺼우면 겹쳐서 구분이 안 된다). 변경안에서 유량이 배정된 배관은 파란색, 배정되지 않은 (필요시) 배관은 회색.
 *     같은 두 설비 사이에 물질이 다른 배관이 여럿이면 화살표 하나로 묶고, 클릭하면 편집창에 배관별로 나온다.
 *   - 화살표를 클릭하면 그 옆에 편집창이 열린다. 적용한 값은 "수동 지정"(req.fixed)으로 남아 자동 조절을 다시 해도 유지된다.
 *   - 설비 상자의 왼쪽 띠 = 총입량, 오른쪽 띠 = 총출량을 확정 설계와 비교한 색(초과 빨강, 미만 파랑).
 *   - 수지 불일치는 계산 엔진과 같은 기준: 기존 설비는 "이번 변경으로 생긴 입량 변화 − 출량 변화", 신규 설비는 입량 − 출량.
 *   흐름도에서 고친 값은 변경안(초안)에만 들어간다. 확정 설계와 인허가 기준은 확정 전까지 그대로다.
 */
(function (KIP) {
  'use strict';

  var SAME = 0.0051, NW = 150, NH = 46, PW = 124, PH = 24, COL = 224, ROW = 100, TOP = 98, LEFT = 16, MAXN = 140;
  var last = null, hooked = false, tipEl = null;

  function val(x) { return x === null || x === undefined ? 0 : x; }
  function round(v) { return Math.round(v * 1e6) / 1e6; }
  function fmt(v) { return KIP.changes.fmt(v); }
  function signed(v) { return (v > 0 ? '+' : '−') + fmt(Math.abs(round(v))); }
  function esc(s) { return KIP.util.esc(s); }
  function fit(text, px) {
    var w = 0, out = '';
    text = String(text || '');
    for (var i = 0; i < text.length; i++) {
      w += text.charCodeAt(i) < 128 ? 6.3 : 11;
      if (w > px) return out + '…';
      out += text[i];
    }
    return out;
  }

  /* ---------- 흐름도에 넣을 설비·배관과 배치 계산 ---------- */

  function model(result, ui) {
    var info = result.nodeInfo, pipes = result.all, up = {}, down = {}, tot = {};
    function T(id) { return tot[id] = tot[id] || { inOld: 0, inNow: 0, outOld: 0, outNow: 0, over: 0 }; }
    function ends(s) { return { f: s.p.from && info[s.p.from] ? s.p.from : null, t: s.p.to && info[s.p.to] ? s.p.to : null }; }
    pipes.forEach(function (s) {
      var e = ends(s);
      var cnt = s.gas ? 0 : 1;      // 기체(공기) 유량은 설비 입출량 합계에 넣지 않는다
      if (e.f) { T(e.f).outOld += cnt * val(s.old); T(e.f).outNow += cnt * val(s.now); if (s.over > 0) T(e.f).over++; }
      if (e.t) { T(e.t).inOld += cnt * val(s.old); T(e.t).inNow += cnt * val(s.now); if (s.over > 0) T(e.t).over++; }
      // 확정 설계와 달라진 배관(신규·제거·유량 변경·수동 지정·필요시 표기 변경)과 그 양 끝 설비 → 검토 화면에서 노란색으로 강조
      s.changed = s.isNew || s.removed || s.fixed || Math.abs(val(s.now) - val(s.old)) > SAME || (s.now === null) !== (s.old === null) || s.standbyNow !== s.standbyOld;
      if (s.changed) { if (e.f) T(e.f).changed = true; if (e.t) T(e.t).changed = true; }
      if (e.f && e.t && e.f !== e.t) { (down[e.f] = down[e.f] || {})[e.t] = true; (up[e.t] = up[e.t] || {})[e.f] = true; }
    });

    // 보여 줄 설비(사용자 요구 2026-12-02): 변경·추가 설비와 그 앞뒤로 달라진 배관이 닿는 설비만.
    // 더 보고 싶으면 '넓게'(depth 단계)나 설비 옆 펼침 단추로 연다.
    // 시나리오 생성(ui.scope, 사용자 요구 2026-12-11): 고른 설비만 그린다. ui.near 가 켜져 있으면 그 전단·후단 설비와 이번 변경으로 달라진 설비까지 그린다.
    var V = {}, scoped = Array.isArray(ui.scope), seeds = scoped ? ui.scope.slice() : result.nodes.map(function (n) { return n.id; }), picked = [];
    if (scoped && ui.near) {
      ui.scope.forEach(function (id) { Object.keys(up[id] || {}).concat(Object.keys(down[id] || {})).forEach(function (m) { if (seeds.indexOf(m) === -1) seeds.push(m); }); });
      result.nodes.forEach(function (n) { if (seeds.indexOf(n.id) === -1) seeds.push(n.id); });
    }
    if (!scoped || ui.near) Object.keys(info).forEach(function (id) { if ((info[id].isNew || info[id].removed || (tot[id] && tot[id].changed)) && seeds.indexOf(id) === -1) seeds.push(id); });
    if (!scoped && ui.pickNode && info[ui.pickNode]) seeds.push(ui.pickNode);
    // 검색/수정으로 고른 설비는 직접 연결된 1차 전단·후단 설비까지 처음부터 보여 준다(사용자 요구 2026-12-02)
    if (!scoped && ui.pickNode && info[ui.pickNode]) Object.keys(up[ui.pickNode] || {}).concat(Object.keys(down[ui.pickNode] || {})).forEach(function (m) { if (seeds.indexOf(m) === -1) seeds.push(m); });
    seeds.forEach(function (id) { if (info[id] && !V[id]) { V[id] = true; picked.push(id); } });
    var frontier = picked.slice();
    for (var d = 0; d < (ui.depth === undefined ? 1 : ui.depth); d++) {
      var next = [];
      frontier.forEach(function (id) {
        Object.keys(up[id] || {}).concat(Object.keys(down[id] || {})).forEach(function (m) { if (!V[m]) { V[m] = true; next.push(m); picked.push(m); } });
      });
      frontier = next;
    }
    Object.keys(ui.extra || {}).forEach(function (id) { if (info[id] && !V[id]) { V[id] = true; picked.push(id); } });
    var truncated = picked.length > MAXN ? picked.length : 0;
    if (truncated) { V = {}; picked.slice(0, MAXN).forEach(function (id) { V[id] = true; }); }
    var ids = Object.keys(V).sort();

    var nodes = {}, edges = {}, edgeList = [];
    ids.forEach(function (id) {
      var t = T(id), n = info[id];
      ['inOld', 'inNow', 'outOld', 'outNow'].forEach(function (f) { t[f] = round(t[f]); });
      var gap = n.isNew ? round(t.inNow - t.outNow) : round((t.inNow - t.inOld) - (t.outNow - t.outOld));
      nodes[id] = {
        id: id, type: 'eq', name: n.name || '', isNew: !!n.isNew, removed: !!n.removed, loop: !!result.loop[id], exempt: !!(result.exempt && result.exempt[id]), t: t, gap: gap,
        changed: !!t.changed || !!n.isNew || !!n.removed, unbalanced: !n.removed && !(result.exempt && result.exempt[id]) && Math.abs(gap) > SAME && !(result.loop[id] && !n.isNew),
        loopGap: !n.removed && !(result.exempt && result.exempt[id]) && !n.isNew && !!result.loop[id] && Math.abs(gap) > SAME,   // 순환 구간 기존 설비의 입출량 차이는 허용(회의 결정 2026-12-02)
        baseGap: n.isNew ? 0 : round(t.inOld - t.outOld),
        hiddenUp: Object.keys(up[id] || {}).filter(function (m) { return !V[m]; }),
        hiddenDown: Object.keys(down[id] || {}).filter(function (m) { return !V[m]; }), w: NW, h: NH
      };
    });
    function pseudo(id, type, of) { return nodes[id] = nodes[id] || { id: id, type: type, of: of, labels: [], w: PW, h: PH }; }
    function edge(from, to, s) {
      var id = from + '>' + to, e = edges[id];
      if (!e) { e = edges[id] = { i: edgeList.length, from: from, to: to, pipes: [] }; edgeList.push(e); }
      e.pipes.push(s);
    }
    pipes.forEach(function (s) {
      var e = ends(s), p = s.p, n;
      if (e.f && e.t) { if (V[e.f] && V[e.t] && e.f !== e.t) edge(e.f, e.t, s); return; }
      if (!e.f && e.t) {
        if (!V[e.t]) return;
        n = pseudo('src:' + e.t, 'src', e.t);
        var fl = p.fromLabel || (p.from ? p.from : '외부');
        if (n.labels.indexOf(fl) === -1) n.labels.push(fl);
        edge(n.id, e.t, s);
        return;
      }
      if (e.f && !e.t) {
        if (!V[e.f]) return;
        if (p.to || p.toIds.length) {      // 도착 설비를 하나로 정할 수 없는 배관
          n = pseudo('multi:' + s.key, 'multi', e.f);
          n.labels = [p.to || p.toIds[0] + ' 등 ' + p.toIds.length + '개'];
        } else {
          n = pseudo('sink:' + e.f, 'sink', e.f);
          var tl = p.toLabel || '외부';
          if (n.labels.indexOf(tl) === -1) n.labels.push(tl);
        }
        edge(e.f, n.id, s);
      }
    });

    // 왼쪽 → 오른쪽 순서: 깊이 우선 탐색의 역후위 순서. 되돌아오는 배관(순환)은 아래로 휘어 그린다.
    var adj = {}, indeg = {};
    ids.forEach(function (id) { adj[id] = []; indeg[id] = 0; });
    edgeList.forEach(function (e) { if (adj[e.from] && adj[e.to]) { adj[e.from].push(e.to); indeg[e.to]++; } });
    ids.forEach(function (id) { adj[id].sort(); });
    var seen = {}, post = [];
    function dfs(start) {
      if (seen[start]) return;
      seen[start] = true;
      var work = [{ n: start, i: 0 }];
      while (work.length) {
        var top = work[work.length - 1];
        if (top.i < adj[top.n].length) {
          var m = adj[top.n][top.i++];
          if (!seen[m]) { seen[m] = true; work.push({ n: m, i: 0 }); }
        } else { post.push(top.n); work.pop(); }
      }
    }
    ids.filter(function (id) { return !indeg[id]; }).forEach(dfs);
    ids.forEach(dfs);
    var order = post.reverse(), rpo = {}, layer = {}, maxL = 1;
    order.forEach(function (id, i) { rpo[id] = i; });
    order.forEach(function (id) {
      layer[id] = layer[id] || 1;
      adj[id].forEach(function (m) { if (rpo[m] > rpo[id]) layer[m] = Math.max(layer[m] || 1, layer[id] + 1); });
    });
    var layers = {};
    function put(l, id) { nodes[id].layer = l; (layers[l] = layers[l] || []).push(id); if (l > maxL) maxL = l; }
    order.forEach(function (id) { put(layer[id], id); });
    Object.keys(nodes).forEach(function (id) { if (nodes[id].type === 'multi') put(layer[nodes[id].of] + 1, id); });
    var sinkL = maxL + 1;
    Object.keys(nodes).forEach(function (id) {
      var n = nodes[id];
      if (n.type === 'src') { n.layer = 0; (layers[0] = layers[0] || []).push(id); }
      if (n.type === 'sink') { n.layer = sinkL; (layers[sinkL] = layers[sinkL] || []).push(id); }
    });
    var maxCount = 1, l;
    for (l = 0; l <= sinkL; l++) maxCount = Math.max(maxCount, (layers[l] || []).length);
    // 상자 높이: 닿는 화살표가 많은 설비는 세로로 키워 화살표를 7px 간격으로 벌린다(사용자 결정 2026-12-10: 상자 크기가 같을 필요 없음).
    // 행 높이도 상자에 맞춰 달라지므로 열마다 위에서부터 차례로 쌓는다.
    var PORT = 7, ROWGAP = ROW - NH, inN = {}, outN = {}, colH = {}, maxH = 0;
    edgeList.forEach(function (e) { outN[e.from] = (outN[e.from] || 0) + 1; inN[e.to] = (inN[e.to] || 0) + 1; });
    Object.keys(nodes).forEach(function (id) { var n = nodes[id]; n.h = Math.max(n.h, 12 + PORT * Math.max(inN[id] || 0, outN[id] || 0)); });
    for (l = 0; l <= sinkL; l++) {
      colH[l] = (layers[l] || []).reduce(function (a, id) { return a + Math.max(nodes[id].h, NH) + ROWGAP; }, 0);
      maxH = Math.max(maxH, colH[l]);
    }
    function midY(id) { return nodes[id].y + nodes[id].h / 2; }
    var preds = {}, succs = {};
    edgeList.forEach(function (e) { (preds[e.to] = preds[e.to] || []).push(e.from); (succs[e.from] = succs[e.from] || []).push(e.to); });
    function place(l, keyOf) {
      var arr = layers[l] || [];
      arr.forEach(function (id, i) { nodes[id].sortKey = keyOf(id, i); });
      arr.sort(function (a, b) { return nodes[a].sortKey - nodes[b].sortKey || (a < b ? -1 : 1); });
      var y = TOP + (maxH - colH[l]) / 2;
      arr.forEach(function (id) {
        var n = nodes[id], slot = Math.max(n.h, NH);
        n.x = LEFT + l * COL + (NW - n.w) / 2;
        n.y = Math.round(y + (slot - n.h) / 2);
        y += slot + ROWGAP;
      });
    }
    for (l = 1; l <= maxL; l++) {
      place(l, function (id, i) {
        var ps = (preds[id] || []).filter(function (m) { return nodes[m].layer > 0 && nodes[m].layer < l && nodes[m].y !== undefined; });
        if (!ps.length) return 1e6 + (rpo[id] === undefined ? i : rpo[id]);
        return ps.reduce(function (a, m) { return a + midY(m); }, 0) / ps.length;
      });
    }
    place(0, function (id) { return midY(nodes[id].of); });
    place(sinkL, function (id) { return midY(nodes[id].of); });

    // 화살표 경로: 곡선 없이 직선과 직각으로만 잇는다(사용자 요구 2026-12-10).
    //   모든 화살표는 설비 오른쪽에서 나가 다음 설비 왼쪽으로 들어간다.
    //   세로 구간은 열과 열 사이 빈 틈에서만 긋고 화살표마다 자리를 따로 주어 서로 겹치지 않게 한다.
    //   열을 건너뛰거나 앞 열로 돌아가는 화살표의 가로 구간은 그 사이 설비 상자와 다른 가로 구간을 피한 높이로 지난다.
    var outF = {}, inF = {};
    edgeList.forEach(function (e) {
      e.forward = nodes[e.to].layer > nodes[e.from].layer;
      (outF[e.from] = outF[e.from] || []).push(e); (inF[e.to] = inF[e.to] || []).push(e);
      e.removed = e.pipes.every(function (s) { return s.removed; });
      e.assigned = e.pipes.some(function (s) { return !s.removed && val(s.now) > 1e-9; });
      e.fixed = e.pipes.some(function (s) { return s.fixed; });
      e.changed = e.pipes.some(function (s) { return s.changed; });
      // 선 색(사용자 요구 2026-12-10): 신규 배관은 노란색, 수치가 바뀐 기존 배관은 초록색. 굵게 강조하지 않는다
      e.isNew = e.pipes.some(function (s) { return s.isNew; });
    });
    function spread(map, other, field) {
      Object.keys(map).forEach(function (id) {
        var arr = map[id].sort(function (x, y) { return midY(x[other]) - midY(y[other]); }), n = nodes[id];
        var step = Math.min(9, (n.h - 10) / arr.length);
        arr.forEach(function (e, i) { e[field] = Math.round(n.y + n.h / 2 + (i - (arr.length - 1) / 2) * step); });
      });
    }
    spread(outF, 'to', 'y1'); spread(inF, 'from', 'y2');
    // 1) 가로로 길게 지나는 높이(lane) 정하기. 틈 번호 g 는 g 열과 g+1 열 사이.
    var lanes = [];
    function laneFree(y, g1, g2, own) {
      for (var L = g1 + 1; L <= g2; L++) {
        if ((layers[L] || []).some(function (id) { var n = nodes[id]; return y >= n.y - 6 && y <= n.y + n.h + 6; })) return false;
      }
      return !lanes.some(function (u) { return u.own !== own && Math.abs(u.y - y) < 6 && u.g1 <= g2 && u.g2 >= g1; });
    }
    // 상자에 붙는 짧은 가로선(나가는 쪽·들어오는 쪽)도 피할 대상으로 먼저 적어 둔다
    edgeList.forEach(function (e) {
      e.gA = nodes[e.from].layer; e.gC = nodes[e.to].layer - 1;
      lanes.push({ y: e.y1, g1: e.gA, g2: e.gA, own: e }); lanes.push({ y: e.y2, g1: e.gC, g2: e.gC, own: e });
    });
    edgeList.forEach(function (e) {
      if (e.gA === e.gC) { e.lane = null; return; }
      var g1 = Math.min(e.gA, e.gC), g2 = Math.max(e.gA, e.gC), y = null, k;
      for (k = 0; k < 200 && y === null; k++) {
        var cand = e.y2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 6;
        if (cand > 70 && laneFree(cand, g1, g2, e)) y = cand;
      }
      e.lane = y === null ? e.y2 : y;
      lanes.push({ y: e.lane, g1: g1, g2: g2, own: e });
    });
    // 2) 틈마다 세로 구간에 자리 나누기
    var chan = {};
    function vert(g, e, field, ya, yb) { if (Math.abs(ya - yb) > 0.5) (chan[g] = chan[g] || []).push({ e: e, field: field, top: Math.min(ya, yb), bot: Math.max(ya, yb) }); }
    edgeList.forEach(function (e) {
      if (e.lane === null) vert(e.gA, e, 'xA', e.y1, e.y2);
      else { vert(e.gA, e, 'xA', e.y1, e.lane); vert(e.gC, e, 'xC', e.lane, e.y2); }
    });
    //    세로 구간이 많은 틈은 그만큼 넓힌다(6px 간격). 그 뒤 열들은 오른쪽으로 밀린다.
    var GAP = COL - NW, gapW = [], colX = [LEFT], gi;
    for (gi = 0; gi < sinkL; gi++) { gapW[gi] = Math.max(GAP, 28 + 6 * ((chan[gi] || []).length - 1)); colX[gi + 1] = colX[gi] + NW + gapW[gi]; }
    Object.keys(nodes).forEach(function (id) { var n = nodes[id]; if (colX[n.layer] !== undefined) n.x += colX[n.layer] - (LEFT + n.layer * COL); });
    function gapX(g) { return colX[g] !== undefined ? colX[g] + NW : LEFT + g * COL + NW; }
    function gapWidth(g) { return gapW[g] !== undefined ? gapW[g] : GAP; }
    Object.keys(chan).forEach(function (g) {
      var arr = chan[g].sort(function (p, q) { return p.top - q.top || p.bot - q.bot; });
      var x0 = gapX(Number(g)), room = gapWidth(Number(g)) - 28, step = arr.length > 1 ? Math.min(8, room / (arr.length - 1)) : 0;
      var start = x0 + 12 + (room - step * (arr.length - 1)) / 2;
      arr.forEach(function (v, i) { v.e[v.field] = Math.round(start + i * step); });
    });
    // 3) 경로 만들기
    edgeList.forEach(function (e) {
      var a = nodes[e.from], c = nodes[e.to], x1 = a.x + a.w, x2 = c.x - 3, pts = [[x1, e.y1]];
      function add(x, y) { var p = pts[pts.length - 1]; if (Math.abs(p[0] - x) > 0.5 || Math.abs(p[1] - y) > 0.5) pts.push([x, y]); }
      if (e.lane === null) { if (e.xA !== undefined) { add(e.xA, e.y1); add(e.xA, e.y2); } }
      else {
        var xa = e.xA !== undefined ? e.xA : gapX(e.gA) + gapWidth(e.gA) / 2, xc = e.xC !== undefined ? e.xC : gapX(e.gC) + gapWidth(e.gC) / 2;
        add(xa, e.y1); add(xa, e.lane); add(xc, e.lane); add(xc, e.y2);
      }
      add(x2, e.y2);
      e.d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ' ' + p[1]; }).join(' ');
      // 수동 지정 표시(동그라미)는 가장 긴 구간의 가운데에 둔다
      var best = 0, len = -1;
      pts.forEach(function (p, i) { if (!i) return; var d = Math.abs(p[0] - pts[i - 1][0]) + Math.abs(p[1] - pts[i - 1][1]); if (d > len) { len = d; best = i; } });
      e.mid = [(pts[best][0] + pts[best - 1][0]) / 2, (pts[best][1] + pts[best - 1][1]) / 2];
    });

    // 표시 범위의 유입·유출: 화면에 보이는 설비와 화면 밖 설비·외부 공급·배출처를 잇는 배관만 더한다.
    // 보이는 설비끼리 잇는 배관은 빼므로, 전단·후단을 펼치거나 접으면 경계가 바뀌어 합계도 다시 계산된다(배관 유량 자체는 그대로).
    var range = { inn: { old: 0, now: 0 }, out: { old: 0, now: 0 } };
    pipes.forEach(function (s) {
      var e = ends(s), fIn = !!(e.f && V[e.f]), tIn = !!(e.t && V[e.t]);
      if (tIn && !fIn) { range.inn.old += val(s.old); range.inn.now += val(s.now); }
      if (fIn && !tIn) { range.out.old += val(s.old); range.out.now += val(s.now); }
    });
    ['inn', 'out'].forEach(function (k) { range[k].old = round(range[k].old); range[k].now = round(range[k].now); });

    return {
      range: range,
      nodes: nodes, ids: ids, edges: edgeList, sinkL: sinkL, truncated: truncated,
      sinkX: colX[sinkL], w: LEFT + colX[sinkL] + NW, h: Math.max(250, TOP + maxH + 14)
    };
  }

  /* ---------- 그리기 ---------- */

  function label(m, id) {
    var n = m.nodes[id];
    if (!n) return id;
    if (n.type === 'eq') return KIP.redistribute.idText(id) + (n.name ? ' ' + n.name : '');
    return (n.type === 'src' ? '외부 공급원: ' : n.type === 'sink' ? '외부 배출처: ' : '') + n.labels.join(', ');
  }

  function nodeTip(n) {
    var t = n.t, lines = [n.id + (n.name ? ' ' + n.name : '')];
    function side(word, old, now) {
      var d = round(now - old);
      return word + ' ' + (Math.abs(d) <= SAME ? '변화 없음' : signed(d) + ' (' + fmt(old) + ' → ' + fmt(now) + ')');
    }
    if (n.exempt) lines.push('물질수지 미계산 시설 — 입출량 차이를 검사하지 않습니다');
    if (n.removed) lines.push('이 변경 요청에서 폐쇄하는 설비 — 연결된 배관 유량이 모두 0이 됩니다');
    else if (n.isNew) lines.push('신규 설비 · 입량 ' + fmt(t.inNow) + ' / 출량 ' + fmt(t.outNow) + ' / 수지 차이 ' + (Math.abs(n.gap) <= SAME ? '0' : signed(n.gap)));
    else lines.push(side('입량', t.inOld, t.inNow) + ' / ' + side('출량', t.outOld, t.outNow));
    if (n.unbalanced) lines.push('수지 불일치: ' + gapText(n));
    if (n.loopGap) lines.push('순환 구간이라 입출량 차이 허용: ' + gapText(n));
    if (t.over) lines.push('인허가 기준을 넘는 순환 배관 ' + t.over + '개가 이 설비에 연결돼 있습니다(허용)');
    if (n.loop) lines.push('순환 구간에 속한 설비');
    if (Math.abs(n.baseGap) > SAME) lines.push('참고: 확정 설계에서 이미 입량 − 출량 = ' + signed(n.baseGap) + ' (원본 데이터 정리 대기, 이번 변경과 무관)');
    return lines.join('\n');
  }
  function gapText(n) { return (n.gap > 0 ? '입량이 출량보다 ' : '출량이 입량보다 ') + fmt(Math.abs(n.gap)) + ' 많음'; }
  // 기존(확정 설계) 대비 증가량을 설비 위에 빨간 글씨로 적는다. 흰 바탕을 깔아 화살표와 겹쳐도 읽힌다.
  function incText(n) {
    if (n.isNew || n.removed) return '';
    var t = n.t, parts = [];
    if (t.inNow - t.inOld > SAME) parts.push('입량 +' + fmt(round(t.inNow - t.inOld)));
    if (t.outNow - t.outOld > SAME) parts.push('출량 +' + fmt(round(t.outNow - t.outOld)));
    if (!parts.length) return '';
    return '<text class="inc" x="' + (n.x + n.w / 2) + '" y="' + (n.y - (n.unbalanced || n.loopGap ? 20 : 6)) + '">▲ ' + parts.join(' · ') + (t.over ? ' · 기준 초과' : '') + '</text>';
  }
  function sideClass(old, now) { return now - old > SAME ? 'more' : old - now > SAME ? 'less' : 'same'; }

  function svg(m, totals) {
    var s = '<svg class="fd" width="' + m.w + '" height="' + m.h + '" viewBox="0 0 ' + m.w + ' ' + m.h + '" xmlns="http://www.w3.org/2000/svg">' +
      '<defs>' + ['on', 'off', 'gone', 'new', 'chg'].map(function (c) {
        return '<marker id="fdHead-' + c + '" class="fd-head ' + c + '" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" refX="6" refY="4.5" orient="auto"><path d="M0 0 L9 4.5 L0 9 Z"/></marker>';
      }).join('') + '</defs>';
    function band(x, title, t) {
      var d = round(t.now - t.old);
      return '<rect class="fd-band" x="' + (x - 8) + '" y="6" width="' + (NW + 16) + '" height="' + (m.h - 12) + '" rx="8"/>' +
        '<text class="fd-band-title" x="' + (x + NW / 2) + '" y="27">' + title + '</text>' +
        '<text class="fd-band-total" x="' + (x + NW / 2) + '" y="46">' + fmt(t.now) + ' 톤/일</text>' +
        '<text class="fd-band-diff' + (Math.abs(d) > SAME ? ' changed' : '') + '" x="' + (x + NW / 2) + '" y="62">' + (Math.abs(d) > SAME ? '기존 대비 ' + signed(d) : '기존과 같음') + '</text>';
    }
    s += band(LEFT, '표시 범위 유입', m.range.inn) + band(m.sinkX, '표시 범위 유출', m.range.out);
    // 그리는 순서: 미배정 → 배정 → 수치 변경 → 신규 (나중 것이 위에 온다)
    function edgeClass(e) { return e.removed ? 'gone' : e.isNew ? 'new' : e.changed ? 'chg' : e.assigned ? 'on' : 'off'; }
    ['off', 'gone', 'on', 'chg', 'new'].forEach(function (want) {
      m.edges.forEach(function (e) {
        var c = edgeClass(e);
        if (c !== want) return;
        s += '<path class="fd-edge ' + c + '" d="' + e.d + '" marker-end="url(#fdHead-' + c + ')"/>';
        if (e.fixed) s += '<circle class="fd-fixed" cx="' + e.mid[0] + '" cy="' + e.mid[1] + '" r="5"/>';
      });
    });
    m.edges.forEach(function (e) {
      var names = e.pipes.map(function (x) { return x.p.material; }).filter(function (x, i, a) { return a.indexOf(x) === i; });
      s += '<path class="fd-hit" d="' + e.d + '" data-edge="' + e.i + '" data-tip="' + esc(label(m, e.from) + ' → ' + label(m, e.to) + '\n' + names.join(', ') +
        (e.removed ? '\n폐쇄로 유량이 0이 되는 배관' : e.assigned ? '' : '\n유량이 배정되지 않은 (필요시) 배관') + (e.fixed ? '\n수동 지정값 있음' : '') + '\n클릭하면 유량을 고칠 수 있습니다') + '"/>';
    });
    Object.keys(m.nodes).forEach(function (id) {
      var n = m.nodes[id];
      if (n.type !== 'eq') {
        var text = n.labels[0] + (n.labels.length > 1 ? ' 외 ' + (n.labels.length - 1) : '');
        s += '<g class="fd-pill ' + n.type + '" data-tip="' + esc(label(m, id)) + '"><rect x="' + n.x + '" y="' + n.y + '" width="' + n.w + '" height="' + n.h + '" rx="12"/>' +
          '<text x="' + (n.x + n.w / 2) + '" y="' + (n.y + n.h / 2 + 4) + '">' + esc(fit(text, n.w - 14)) + '</text></g>';
        return;
      }
      var t = n.t, cls = 'fd-node' + (n.isNew ? ' new' : '') + (n.removed ? ' removed' : '') + (n.exempt ? ' exempt' : '') + (n.unbalanced ? ' unbalanced' : '');
      s += '<g class="' + cls + '" data-act="fd-eq" data-id="' + esc(id) + '" data-tip="' + esc(nodeTip(n) + '\n클릭하면 설비 정보를 고칩니다') + '">' +
        (n.changed ? '<rect class="halo" x="' + (n.x - 5) + '" y="' + (n.y - 5) + '" width="' + (n.w + 10) + '" height="' + (n.h + 10) + '" rx="9"/>' : '') +
        '<rect class="box" x="' + n.x + '" y="' + n.y + '" width="' + n.w + '" height="' + n.h + '" rx="6"/>' +
        '<path class="side ' + (n.isNew ? 'same' : sideClass(t.inOld, t.inNow)) + '" d="M' + (n.x + 9) + ' ' + n.y + ' h-3 a6 6 0 0 0 -6 6 v' + (n.h - 12) + ' a6 6 0 0 0 6 6 h3 z"/>' +
        '<path class="side ' + (n.isNew ? 'same' : sideClass(t.outOld, t.outNow)) + '" d="M' + (n.x + n.w - 9) + ' ' + n.y + ' h3 a6 6 0 0 1 6 6 v' + (n.h - 12) + ' a6 6 0 0 1 -6 6 h-3 z"/>' +
        '<text class="id" x="' + (n.x + n.w / 2) + '" y="' + (n.y + n.h / 2 - 4) + '">' + esc(n.id) + (n.isNew ? ' · 신규' : n.removed ? ' · 폐쇄' : '') + '</text>' +
        (n.removed ? '<path class="strike" d="M' + (n.x + 6) + ' ' + (n.y + n.h / 2) + 'H' + (n.x + n.w - 6) + '"/>' : '') +
        (n.exempt && !n.removed ? '<text class="exempt" x="' + (n.x + n.w / 2) + '" y="' + (n.y - 6) + '">물질수지 미계산</text>' : '') +
        '<text class="name" x="' + (n.x + n.w / 2) + '" y="' + (n.y + n.h / 2 + 12) + '">' + esc(fit(n.name, n.w - 26)) + '</text>' +
        (n.unbalanced ? '<text class="warn" x="' + (n.x + n.w / 2) + '" y="' + (n.y - 6) + '">수지 불일치 · ' + (n.gap > 0 ? '입량 ' : '출량 ') + fmt(Math.abs(n.gap)) + ' 많음</text>' : '') +
        (n.loopGap ? '<text class="loopok" x="' + (n.x + n.w / 2) + '" y="' + (n.y - 6) + '">순환 구간 · ' + (n.gap > 0 ? '입량 ' : '출량 ') + fmt(Math.abs(n.gap)) + ' 많음(허용)</text>' : '') +
        incText(n) + '</g>';
      if (n.hiddenUp.length) s += '<g class="fd-more" data-act="fd-expand" data-id="' + esc(id) + '" data-side="up" data-tip="전단 설비 ' + n.hiddenUp.length + '개 더 펼치기"><rect x="' + n.x + '" y="' + (n.y + n.h + 3) + '" width="68" height="15" rx="7"/><text x="' + (n.x + 34) + '" y="' + (n.y + n.h + 14) + '" text-anchor="middle" textLength="58" lengthAdjust="spacingAndGlyphs">◂ 전단 보기 ' + n.hiddenUp.length + '</text></g>';
      if (n.hiddenDown.length) s += '<g class="fd-more" data-act="fd-expand" data-id="' + esc(id) + '" data-side="down" data-tip="후단 설비 ' + n.hiddenDown.length + '개 더 펼치기"><rect x="' + (n.x + n.w - 68) + '" y="' + (n.y + n.h + 3) + '" width="68" height="15" rx="7"/><text x="' + (n.x + n.w - 34) + '" y="' + (n.y + n.h + 14) + '" text-anchor="middle" textLength="58" lengthAdjust="spacingAndGlyphs">후단 보기 ' + n.hiddenDown.length + ' ▸</text></g>';
    });
    return s + '</svg>';
  }

  function html(req, result, ui) {
    var m = model(result, ui);
    last = { m: m, req: req, ui: ui };
    var t = result.totals, diffNow = round(t.extIn.now - t.extOut.now), diffOld = round(t.extIn.old - t.extOut.old);
    var state = Math.abs(diffNow) <= SAME ? '<span class="pill ok">균형</span>'
      : Math.abs(diffNow - diffOld) <= SAME ? '<span class="pill warn">기존과 같은 차이 · 이번 변경으로 생긴 차이 없음</span>'
      : '<span class="pill error">불균형 · 이번 변경으로 차이 ' + signed(diffNow - diffOld) + '</span>';
    var bad = m.ids.filter(function (id) { return m.nodes[id].unbalanced; });
    var allBad = result.nodes.filter(function (n) { return !n.removed && !n.exempt && Math.abs(n.gap) > SAME && !(n.loop && !n.isNew); });
    var out = '<section class="block request"><h3>' + (ui.title || '변경안 흐름도') + ' <small>설비 ' + m.ids.length + '개 · 화살표 ' + m.edges.length + '개 · 달라진 배관 ' + result.all.filter(function (x) { return x.changed; }).length + '개</small> ' +
      (allBad.length ? '<span class="pill error">수지 불일치 설비 ' + allBad.length + '</span>' : m.ids.length ? '<span class="pill ok">설비 수지 맞음</span>' : '') + '</h3><div class="rq-body">';
    if (!m.ids.length) {
      return out + '<p class="empty">설비나 배관을 추가하거나, 설비 정보 창의 "이 설비 중심 흐름도" 단추로 설비를 고르면 그 설비를 중심으로 흐름도가 나옵니다. 아래 ③의 설비 번호 칸에 번호를 넣어도 그 설비의 흐름도를 볼 수 있습니다.</p></div></section>';
    }
    out += '<div class="rq-row fd-bar"><label class="chk fd-auto" title="켜면 이 변경으로 영향을 받는 전단·후단의 모든 설비에서 조정 가능한 기존 배관 유량을 확정 설계 비율대로 자동 계산합니다. 기본은 꺼짐(손으로 조절)입니다."><input type="checkbox" data-rf="autoRatio"' + (req.autoRatio ? ' checked' : '') + '> 연결 배관 비율별 분배</label> <span>공정 전체(순환수 제외) 유입 <b>' + fmt(t.extIn.now) + '</b> · 배출 <b>' + fmt(t.extOut.now) + '</b> · 차이 <b>' + (Math.abs(diffNow) <= SAME ? '0' : signed(diffNow)) + '</b> 톤/일</span> ' + state +
      ' <button class="small primary" data-act="ee-pipe" title="기존 설비 사이에 새 배관을 놓습니다">＋ 배관설치</button>' +
      ' <span>하천 유입 <b>' + fmt(t.riverIn.now) + '</b> · 하천 방류 <b>' + fmt(t.riverOut.now) + '</b></span> ' +
      (Math.abs(t.riverIn.now - t.riverIn.old - t.riverNew) > SAME || Math.abs(t.riverOut.now - t.riverOut.old) > SAME ? '<span class="pill error">하천 유입·방류량이 바뀜 · 확정 불가</span>' : t.riverNew > SAME ? '<span class="pill warn">신규 설비 하천수 +' + fmt(t.riverNew) + ' · 유입량 인허가 변경 확인</span>' : '<span class="pill ok">하천 유입·방류 변동 없음</span>') +
      '<span class="spacer"></span><span>표시 범위 <button class="small" data-act="fd-depth" data-d="-1"' + (ui.depth > 0 ? '' : ' disabled') + '>− 좁게</button> ' +
      '<b>' + (ui.depth ? '주변 ' + ui.depth + '단계까지' : ui.scope ? (ui.near ? '선택 설비와 전·후단 설비' : '선택 설비만') : '변경 설비와 앞뒤 설비만') + '</b> <button class="small" data-act="fd-depth" data-d="1"' + (ui.depth < 4 ? '' : ' disabled') + '>＋ 넓게</button>' +
      (Object.keys(ui.extra).length ? ' <button class="small" data-act="fd-reset">펼친 설비 접기</button>' : '') + '</span></div>' +
      '<div class="rq-row fd-legend"><span><i class="ln on"></i>유량이 배정된 배관</span><span><i class="ln off"></i>(필요시) · 미배정 배관</span><span><i class="dot"></i>수동 지정값</span><span><i class="ln new"></i>신규 배관</span><span><i class="ln chg"></i>수치가 바뀐 배관</span><span><i class="hl"></i>확정 설계와 달라진 설비</span>' +
      '<span><i class="sd more"></i>기존보다 많음(설비 위 빨간 글씨 = 증가량)</span><span><i class="sd less"></i>기존보다 적음</span><span><i class="ex"></i>물질수지 미계산 시설</span><span>설비 왼쪽 띠 = 입량, 오른쪽 띠 = 출량</span>' +
      '<em>화살표를 클릭하면 유량을 고칩니다. 설비에 커서를 올리면 증감이 나옵니다.</em></div>' +
      (m.truncated ? '<p class="msg warn">확인: 설비가 ' + m.truncated + '개라 ' + MAXN + '개까지만 그렸습니다. 표시 범위를 좁혀 주세요.</p>' : '') +
      rangeHtml(m) + KIP.equipEdit.pendingHtml(req) +
      '<div class="fd-wrap"><div class="fd-inner" style="width:' + m.w + 'px;height:' + m.h + 'px">' + svg(m, t) + '</div></div>';
    if (allBad.length) {
      out += '<p class="msg error">수지 불일치 설비가 남아 있어 확정할 수 없습니다: ' + allBad.map(function (n) {
        return esc(n.id + (n.name ? ' ' + n.name : '')) + ' (' + (n.gap > 0 ? '입량이 출량보다 ' : '출량이 입량보다 ') + fmt(Math.abs(n.gap)) + ' 많음' + (bad.indexOf(n.id) === -1 ? ', 흐름도 밖' : '') + ')';
      }).join(' · ') + '</p>';
    }
    return out + '</div></section>';
  }

  // 표시 범위(지금 화면에 보이는 설비 묶음)의 유입·유출·수지 차이
  function rangeHtml(m) {
    var r = m.range, diffNow = round(r.inn.now - r.out.now), diffOld = round(r.inn.old - r.out.old), d = round(diffNow - diffOld);
    return '<div class="rq-row fd-range"><span>표시 범위(설비 ' + m.ids.length + '개) 유입 <b>' + fmt(r.inn.now) + '</b>' + (Math.abs(r.inn.now - r.inn.old) > SAME ? ' <small>기존 ' + fmt(r.inn.old) + '</small>' : '') +
      ' · 유출 <b>' + fmt(r.out.now) + '</b>' + (Math.abs(r.out.now - r.out.old) > SAME ? ' <small>기존 ' + fmt(r.out.old) + '</small>' : '') +
      ' · 수지 차이 <b>' + (Math.abs(diffNow) <= SAME ? '0' : signed(diffNow)) + '</b> 톤/일</span> ' +
      (Math.abs(d) <= SAME ? '<span class="pill ok">이번 변경으로 생긴 차이 없음</span>' : '<span class="pill warn">이번 변경으로 차이 ' + signed(d) + '</span>') +
      '<em>화면 밖 설비·외부 공급·배출처와 이어진 배관만 더한 값입니다. 전단·후단을 펼치거나 접으면 다시 계산됩니다.</em></div>';
  }

  /* ---------- 편집창 ---------- */

  function closePop() { var p = document.querySelector('.fd-pop'); if (p) p.parentNode.removeChild(p); }

  function openPop(e, edgeEl) {
    var m = last.m, ed = m.edges[Number(edgeEl.dataset.edge)], inner = edgeEl.closest('.fd-inner');
    if (!ed || !inner) return;
    closePop();
    var a = m.nodes[ed.from], c = m.nodes[ed.to];
    var rows = ed.pipes.map(function (s) {
      var p = s.p, where = a.type === 'src' ? ' ← ' + (p.fromLabel || '외부') : c.type === 'sink' ? ' → ' + (p.toLabel || '외부') : '';
      var tags = (s.isNew ? '<span class="pill new">신규</span> ' : '') + (s.standbyOld ? '<span class="tag gray">원래 (필요시) 배관</span> ' : '') +
        (s.standbyNow && !s.standbyOld ? '<span class="tag gray">(필요시) 표기로 전환</span> ' : '') +
        (s.riverOk ? '<span class="pill warn">신규 설비 하천수 · 유입량 인허가 변경 확인</span> ' : s.river ? '<span class="pill error">하천 ' + (a.type === 'src' ? '유입' : '방류') + ' · 변동 불가</span> ' : '') +
        (s.over > 0 ? '<span class="pill warn">인허가 기준 초과 +' + fmt(s.over) + ' (순환 배관, 허용)</span> ' : '') +
        (s.fixed ? '<span class="pill auto">수동 지정</span> <button class="small" data-act="fd-unfix" data-key="' + esc(s.key) + '">자동으로 되돌리기</button>' : '');
      return '<tr><td><b>' + esc(p.material || '(물질명 없음)') + '</b>' + esc(where) + '<br><small>기존 확정 ' + (s.old === null ? (s.isNew ? '—' : '(필요시)') : fmt(s.old)) +
        ' · 인허가 상한 ' + (p.permit === null || p.permit === undefined ? '없음' : fmt(p.permit)) + '</small></td>' +
        '<td class="num">' + (s.removed ? '<span class="pill error">폐쇄 · 0</span>' :
          '<input data-fdk="' + esc(s.key) + '" data-now="' + (s.now === null ? '' : s.now) + '" value="' + (s.now === null ? '' : s.now) + '" placeholder="미배정" size="10"' + (s.river && !s.riverOk && !s.fixed ? ' disabled' : '') + '> 톤/일') +
        (s.isNew || s.removed || s.river ? '' : '<br><label class="chk fd-sb" title="체크하고 적용하면 이 배관을 수치 없는 (필요시) 배관으로 표기합니다. 유량도 0이 됩니다. 체크를 풀고 적용하면 원래대로 돌아갑니다."><input type="checkbox" data-fds="' + esc(s.key) + '" data-was="' + (s.standbyNow ? 1 : 0) + '" data-orig="' + (s.standbyOld ? 1 : 0) + '"' + (s.standbyNow ? ' checked' : '') + '> (필요시) 배관으로 변경 <small>· 유량 0</small></label>') + '</td>' +
        '<td>' + tags + '</td></tr>';
    }).join('');
    var pop = document.createElement('div');
    pop.className = 'fd-pop';
    pop.innerHTML = '<div class="fd-pop-head"><span>출발 <b>' + esc(label(m, ed.from)) + '</b><br>도착 <b>' + esc(label(m, ed.to)) + '</b></span><button class="small" data-act="fd-close">✕</button></div>' +
      '<table><tbody>' + rows + '</tbody></table>' +
      '<div class="fd-pop-foot"><em>적용한 값은 수동 지정값으로 남고, 자동 조절은 나머지 배관만 계산합니다. 변경안에만 반영됩니다.</em><button class="primary" data-act="fd-apply">적용</button></div>';
    var box = inner.getBoundingClientRect();
    inner.appendChild(pop);
    var x = e.clientX - box.left + 12, y = e.clientY - box.top + 12;
    x = Math.max(4, Math.min(x, Math.max(4, inner.offsetWidth - pop.offsetWidth - 4)));
    pop.style.left = x + 'px'; pop.style.top = y + 'px';
    var first = pop.querySelector('input');
    if (first) { first.focus(); first.select(); }
  }

  function apply(req) {
    var pop = document.querySelector('.fd-pop');
    if (!pop) return;
    var changed = false, bad = false;
    Array.prototype.forEach.call(pop.querySelectorAll('input[data-fdk]'), function (inp) {
      var raw = inp.value.trim().replace(/,/g, '');
      var sbBox = pop.querySelector('input[data-fds="' + inp.dataset.fdk + '"]');
      if (sbBox && sbBox.checked && sbBox.dataset.was !== '1') return;     // 이번에 (필요시)로 바꾸는 배관은 아래에서 0으로 정한다
      if (raw === inp.dataset.now) return;
      if (raw === '') return;                      // 비우면 그대로 둔다(되돌리려면 "자동으로 되돌리기")
      var v = Number(raw);
      if (!isFinite(v) || v < 0) { bad = true; return; }
      var key = inp.dataset.fdk;
      if (key.indexOf('new:') === 0) {
        var np = req.addPipes.filter(function (x) { return 'new:' + x.uid === key; })[0];
        if (np) { np.amount = v; delete req.fixed[key]; }
      } else req.fixed[key] = KIP.redistribute.stored(key, v);
      changed = true;
    });
    if (bad) { alert('유량은 0 이상의 숫자로 입력하세요.'); return; }
    // (필요시) 배관으로 변경 체크박스: 원래 표기와 같아지면 지정을 지우고, 달라지면 변경안에 남긴다
    Array.prototype.forEach.call(pop.querySelectorAll('input[data-fds]'), function (cb) {
      if (cb.checked === (cb.dataset.was === '1')) return;
      req.standby = req.standby || {};
      if (cb.checked === (cb.dataset.orig === '1')) delete req.standby[cb.dataset.fds]; else req.standby[cb.dataset.fds] = cb.checked;
      // (필요시)로 바꾸면 유량도 0으로 한다(사용자 결정 2026-12-02). 체크를 풀면 0으로 묶어 둔 것을 풀어 자동 계산으로 되돌린다.
      if (cb.checked && cb.dataset.orig !== '1') req.fixed[cb.dataset.fds] = KIP.redistribute.stored(cb.dataset.fds, 0);
      else if (req.fixed[cb.dataset.fds] === KIP.redistribute.stored(cb.dataset.fds, 0)) delete req.fixed[cb.dataset.fds];
      changed = true;
    });
    closePop();
    if (changed) { req.updatedAt = new Date().toISOString(); KIP.app.commit(); }
  }

  function onClick(e, req, ui) {
    var btn = e.target.closest('[data-act^="fd-"]');
    if (btn) {
      var act = btn.dataset.act;
      if (act === 'fd-close') closePop();
      else if (act === 'fd-apply') apply(req);
      else if (act === 'fd-eq') { closePop(); KIP.equipEdit.openEdit(btn.dataset.id); }
      else if (act === 'fd-unfix') { delete req.fixed[btn.dataset.key]; req.updatedAt = new Date().toISOString(); KIP.app.commit(); }
      else if (act === 'fd-depth') { ui.depth = Math.max(0, Math.min(4, ui.depth + Number(btn.dataset.d))); KIP.app.commit(); }
      else if (act === 'fd-reset') { ui.extra = {}; KIP.app.commit(); }
      else if (act === 'fd-expand') {
        var n = last && last.m.nodes[btn.dataset.id];
        if (n) (btn.dataset.side === 'up' ? n.hiddenUp : n.hiddenDown).forEach(function (id) { ui.extra[id] = true; });
        KIP.app.commit();
      }
      return true;
    }
    var edgeEl = e.target.closest('[data-edge]');
    if (edgeEl && last) { openPop(e, edgeEl); return true; }
    return !!e.target.closest('.fd-pop');
  }

  // 그린 뒤: 흐름도 스크롤 위치를 되살리고, 커서 설명과 Enter 적용을 한 번만 연결한다
  function afterRender(box, ui) {
    var wrap = box.querySelector('.fd-wrap');
    if (wrap) {
      wrap.scrollLeft = ui.scroll[0]; wrap.scrollTop = ui.scroll[1];
      wrap.addEventListener('scroll', function () { ui.scroll = [wrap.scrollLeft, wrap.scrollTop]; });
    }
    hideTip();
    if (hooked) return;
    hooked = true;
    box.addEventListener('mousemove', function (e) {
      var el = e.target.closest ? e.target.closest('.fd [data-tip]') : null;
      if (!el) { hideTip(); return; }
      if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'fd-tip'; document.body.appendChild(tipEl); }
      if (tipEl.textContent !== el.dataset.tip) tipEl.textContent = el.dataset.tip;
      tipEl.style.display = 'block';
      var x = e.clientX + 14, y = e.clientY + 16;
      if (x + tipEl.offsetWidth > window.innerWidth - 8) x = e.clientX - tipEl.offsetWidth - 10;
      if (y + tipEl.offsetHeight > window.innerHeight - 8) y = e.clientY - tipEl.offsetHeight - 10;
      tipEl.style.left = Math.max(4, x) + 'px'; tipEl.style.top = Math.max(4, y) + 'px';
    });
    box.addEventListener('mouseleave', hideTip);
    box.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.dataset && e.target.dataset.fdk !== undefined && last) { e.preventDefault(); apply(last.req); }
      if (e.key === 'Escape') closePop();
    });
  }
  function hideTip() { if (tipEl) tipEl.style.display = 'none'; }

  KIP.flowDiagram = { html: html, onClick: onClick, afterRender: afterRender, model: model };
})(window.KIP = window.KIP || {});
