/* =========================================================================
 * 길 안내 모델 편집기 (maps/nav-editor.html)
 *
 * 평면도 위에 벽·문·방·계단·통로를 그려 /fire-api/nav/buildings/{id}/model 로 저장한다.
 * 좌표는 소화기와 같은 "평면도 기준 %". 화면에서는 평면도 이미지 픽셀로 그리고 저장할 때 % 로 바꾼다.
 *
 * 도구
 *   선택 : 눌러서 선택, Shift·Ctrl 로 더하기·빼기, 빈 곳을 끌면 네모 안의 항목을 한꺼번에 선택 (움직이지 않는다)
 *   이동 : 선택한 항목을 끌어 옮긴다. 하나만 선택하면 손잡이를 끌어 늘이고 줄인다. 빈 곳을 끌면 화면 이동
 *   벽·문·방·계단·통로 : 그리기
 * 끌거나 그릴 때 다른 항목과 가로·세로가 맞으면 붙고 분홍 안내선이 보인다 (Shift 를 누르면 끈다).
 * ========================================================================= */
(function () {
  'use strict';
  const G = window.NavGeom;
  const $ = (id) => document.getElementById(id);
  const qs = new URLSearchParams(location.search);
  const SVGNS = 'http://www.w3.org/2000/svg';
  const num = G.num;
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normalize = (v) => String(v || '').replace(/\s+/g, '').toLowerCase();
  const round4 = (v) => Math.round(v * 10000) / 10000;
  const FLOOR_H = 3;     // 기본 층고(m)

  // ───────────── 인증 ─────────────
  if (!localStorage.getItem('fireweb_user') && !localStorage.getItem('fw_user')) {
    (window.FireWebCsrf?.goLogin || (() => { location.href = '/index.html'; }))();
    return;
  }
  const currentUser = (() => { try { return JSON.parse(localStorage.getItem('fireweb_user') || 'null'); } catch (_) { return null; } })();
  const headers = (extra = {}, method = 'GET') => window.FireWebCsrf?.headers({ ...extra }, method) || { ...extra };
  async function api(url, opts = {}) {
    const method = opts.method || 'GET';
    const init = { method, headers: headers(opts.body ? { 'Content-Type': 'application/json' } : {}, method) };
    if (opts.body) init.body = JSON.stringify(opts.body);
    const res = await fetch(url, init);
    if (res.status === 401) { (window.FireWebCsrf?.goLogin || (() => { location.href = '/index.html'; }))(); throw new Error('로그인이 만료되었습니다.'); }
    const json = await res.json().catch(() => null);
    if (res.status === 403) throw new Error('편집 권한이 없습니다. (FIRE_PERM 공통코드에 로그인 ID 등록 필요)');
    if (!res.ok || json?.success === false) {
      const detail = json?.data && typeof json.data === 'object' ? Object.values(json.data).join(' / ') : '';
      throw new Error(detail || json?.message || `요청 실패 (HTTP ${res.status})`);
    }
    return json?.data;
  }
  async function apiList(url) { const d = await api(url); return Array.isArray(d) ? d : (Array.isArray(d?.content) ? d.content : []); }

  // ───────────── 상태 ─────────────
  const state = {
    canEdit: false,
    planBuildings: [],
    building: null,
    model: null,
    floorId: null,
    tool: 'select',
    selection: [],          // [{ kind, item }]
    chain: null,            // 벽 그리기 직전 점 (px)
    roomDraft: [],
    stairStart: null,
    pathLast: null,
    drag: null,             // 이동·손잡이 끌기
    marquee: null,          // 네모 선택 { x0, y0, x1, y1, add }
    guides: [],             // 맞춤 안내선
    hover: null,
    history: [],
    dirty: false,
    exts: [],
    img: { w: 1000, h: 600, href: '' },
    view: { s: 1, tx: 0, ty: 0 },
  };
  let keySeq = 1;
  let tempSeq = -1;
  const nextTemp = () => tempSeq--;

  function floorOrder(name) {
    const n = normalize(name);
    if (n.includes('지하') || n.includes('b1')) return -1;
    if (n.includes('옥상') || n.includes('rf')) return 100;
    const m = String(name || '').match(/-?\d+/);
    return m ? Number(m[0]) : 999;
  }

  // ───────────── 모델 도우미 ─────────────
  const curFloor = () => state.model?.floors.find((f) => String(f.floorId) === String(state.floorId)) || null;
  const floorByFloorId = (id) => state.model?.floors.find((f) => String(f.floorId) === String(id)) || null;
  function keyAll(model) {
    for (const f of model.floors) for (const k of ['walls', 'rooms', 'doors', 'nodes']) { f[k] = f[k] || []; for (const it of f[k]) it._k = keySeq++; }
    model.stairs = model.stairs || [];
    model.edges = model.edges || [];
    for (const s of model.stairs) s._k = keySeq++;
    for (const e of model.edges) e._k = keySeq++;
    return model;
  }
  function pushHistory() {
    state.history.push(JSON.stringify(state.model));
    if (state.history.length > 80) state.history.shift();
    state.dirty = true;
    updateStatus();
  }
  function undo() {
    const snap = state.history.pop();
    if (!snap) return;
    state.model = JSON.parse(snap);
    state.selection = []; state.chain = null; state.roomDraft = []; state.stairStart = null; state.pathLast = null;
    render(); renderProps();
  }
  function updateStatus(text) {
    const el = $('status');
    el.textContent = text || (state.dirty ? '저장하지 않은 변경이 있습니다' : '저장됨');
    el.classList.toggle('dirty', !text && state.dirty);
  }

  const toPct = (px, py) => ({ x: round4((px / state.img.w) * 100), y: round4((py / state.img.h) * 100) });
  const toPx = (x, y) => ({ x: (num(x) / 100) * state.img.w, y: (num(y) / 100) * state.img.h });
  const mPerPx = () => { const f = curFloor(); return { x: num(f?.widthM, 20) / state.img.w, y: num(f?.depthM, 12) / state.img.h }; };

  async function ensureFloor(floorId) {
    let f = floorByFloorId(floorId);
    if (f) return f;
    const pf = state.building.floors.find((x) => String(x.floorId) === String(floorId));
    const data = await api(`/fire-api/maps/floor-data?buildingId=${state.building.buildingId}&floorId=${floorId}`);
    const order = floorOrder(pf?.floorName);
    f = {
      navFloorId: null, floorId: Number(floorId), floorName: pf?.floorName || '', planImagePath: data?.planImagePath || '',
      widthM: 40, depthM: 24, floorHeightM: FLOOR_H, elevationM: order === -1 ? -FLOOR_H : Math.max(0, order - 1) * FLOOR_H,
      siteXM: 0, siteZM: 0, siteRotationDeg: 0, note: null, walls: [], rooms: [], doors: [], nodes: [],
    };
    const img = await loadImage(f.planImagePath).catch(() => null);
    if (img) f.depthM = Math.round((40 * img.naturalHeight / img.naturalWidth) * 10) / 10;
    state.model.floors.push(f);
    return f;
  }
  function loadImage(src) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(src)); i.src = src; });
  }

  // ───────────── 선택 ─────────────
  const isSel = (kind, item) => state.selection.some((s) => s.kind === kind && s.item === item);
  const single = () => (state.selection.length === 1 ? state.selection[0] : null);
  function setSelection(list) { state.selection = list; renderProps(); }
  function toggleSel(hit) {
    const i = state.selection.findIndex((s) => s.kind === hit.kind && s.item === hit.item);
    if (i >= 0) state.selection.splice(i, 1); else state.selection.push({ kind: hit.kind, item: hit.item });
    renderProps();
  }

  // ───────────── 불러오기 ─────────────
  async function loadBuilding(b) {
    if (state.dirty && !confirm('저장하지 않은 변경이 있습니다. 버리고 다른 건물로 갈까요?')) { $('buildingSel').value = String(state.building.buildingId); return; }
    state.building = b;
    updateStatus('불러오는 중…');
    state.model = keyAll(await api(`/fire-api/nav/buildings/${b.buildingId}/model`));
    state.history = []; state.dirty = false; state.selection = [];
    const floors = [...b.floors].sort((x, y) => floorOrder(x.floorName) - floorOrder(y.floorName));
    const want = qs.get('floorName') ? floors.find((f) => normalize(f.floorName) === normalize(qs.get('floorName'))) : null;
    await selectFloor((want || floors.find((f) => floorOrder(f.floorName) === 1) || floors[0]).floorId);
    $('btn3d').href = `/maps/floor-3d.html?${new URLSearchParams({ buildingName: b.buildingName })}`;
    updateStatus();
  }
  async function selectFloor(floorId) {
    state.floorId = Number(floorId);
    const f = await ensureFloor(floorId);
    const img = await loadImage(f.planImagePath);
    state.img = { w: img.naturalWidth, h: img.naturalHeight, href: f.planImagePath, el: img };
    state.selection = []; state.chain = null; state.roomDraft = []; state.stairStart = null; state.pathLast = null;
    renderTabs(); fit(); render(); renderProps();
  }

  // ───────────── 화면 (SVG) ─────────────
  const svg = $('svg');
  function el(tag, attrs, parent) {
    const e = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v !== undefined && v !== null) e.setAttribute(k, v);
    if (parent) parent.appendChild(e);
    return e;
  }
  function fit() {
    const r = svg.getBoundingClientRect();
    const s = Math.min((r.width - 40) / state.img.w, (r.height - 40) / state.img.h);
    state.view = { s, tx: (r.width - state.img.w * s) / 2, ty: (r.height - state.img.h * s) / 2 };
  }

  function render() {
    const f = curFloor();
    svg.innerHTML = '';
    if (!f) return;
    const v = state.view;
    const g = el('g', { transform: `translate(${v.tx},${v.ty}) scale(${v.s})` }, svg);
    if ($('optPlan').checked) el('image', { href: state.img.href, x: 0, y: 0, width: state.img.w, height: state.img.h, opacity: 0.9 }, g);
    else el('rect', { x: 0, y: 0, width: state.img.w, height: state.img.h, fill: '#fff', opacity: 0.08 }, g);
    const mpp = mPerPx();
    const px = (m) => m / ((mpp.x + mpp.y) / 2);
    const lw = 1.5 / v.s;

    for (const r of f.rooms) {
      if (!r.points?.length) continue;
      const pts = r.points.map((p) => { const q = toPx(p.x, p.y); return `${q.x},${q.y}`; }).join(' ');
      el('polygon', { points: pts, class: `room${isSel('room', r) ? ' sel' : ''}`, 'stroke-width': lw }, g);
      const c = r.labelX != null ? toPx(r.labelX, r.labelY) : (() => { const cc = G.centroid(r.points); return toPx(cc.x, cc.y); })();
      el('text', { x: c.x, y: c.y, class: 'room-label', 'font-size': 14 / v.s }, g).textContent = r.roomName;
    }
    for (const w of f.walls) {
      const a = toPx(w.x1, w.y1), b = toPx(w.x2, w.y2);
      el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: `wall ${w.wallType || 'INTERIOR'}${isSel('wall', w) ? ' sel' : ''}`, 'stroke-width': Math.max(px(num(w.thicknessM, 0.2)), 2 / v.s) }, g);
    }
    for (const d of f.doors) {
      const c = toPx(d.x, d.y), half = px(num(d.widthM, 0.9)) / 2, a = (num(d.angleDeg) * Math.PI) / 180;
      el('line', { x1: c.x - Math.cos(a) * half, y1: c.y - Math.sin(a) * half, x2: c.x + Math.cos(a) * half, y2: c.y + Math.sin(a) * half,
        class: `door${d.entrance ? ' entrance' : ''}${isSel('door', d) ? ' sel' : ''}`, 'stroke-width': 6 / v.s }, g);
    }
    for (const s of state.model.stairs) {
      const lower = floorByFloorId(s.lowerFloorId), upper = floorByFloorId(s.upperFloorId);
      if (!lower) continue;
      if (String(s.lowerFloorId) === String(state.floorId)) {
        const lay = G.stairLayout(s, lower, upper);
        const poly = lay.footprint.map((p) => { const q = G.mToPct(lower, p.x, p.z); const r = toPx(q.x, q.y); return `${r.x},${r.y}`; }).join(' ');
        el('polygon', { points: poly, class: `stair${isSel('stair', s) ? ' sel' : ''}`, 'stroke-width': 2 / v.s }, g);
        for (const st of lay.steps) {
          const half = st.across / 2, nx = -Math.sin(st.angle), nz = Math.cos(st.angle);
          const e1 = G.mToPct(lower, st.x - Math.cos(st.angle) * st.along / 2 + nx * half, st.z - Math.sin(st.angle) * st.along / 2 + nz * half);
          const e2 = G.mToPct(lower, st.x - Math.cos(st.angle) * st.along / 2 - nx * half, st.z - Math.sin(st.angle) * st.along / 2 - nz * half);
          const p1 = toPx(e1.x, e1.y), p2 = toPx(e2.x, e2.y);
          el('line', { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, class: 'stair-step', 'stroke-width': 1 / v.s }, g);
        }
        // 오르는 방향 화살표
        const s0 = toPx(s.startX, s.startY), th = (num(s.angleDeg) * Math.PI) / 180;
        const tip = G.mToPct(lower, G.pctToM(lower, s.startX, s.startY).x + Math.cos(th) * num(s.runLengthM) * 0.8, G.pctToM(lower, s.startX, s.startY).z + Math.sin(th) * num(s.runLengthM) * 0.8);
        const tp = toPx(tip.x, tip.y);
        el('line', { x1: s0.x, y1: s0.y, x2: tp.x, y2: tp.y, stroke: '#b45309', 'stroke-width': 2.5 / v.s, 'marker-end': 'url(#arrow)' }, g);
        el('text', { x: s0.x, y: s0.y - 10 / v.s, class: 'room-label', 'font-size': 12 / v.s, style: 'fill:#b45309' }, g).textContent = `${s.stairName || '계단'} ↑ ${upper?.floorName || '?'}`;
      } else if (String(s.upperFloorId) === String(state.floorId) && lower && upper) {
        const lay = G.stairLayout(s, lower, upper);
        const poly = lay.footprint.map((p) => { const q = G.mToPct(upper, p.x, p.z); const r = toPx(q.x, q.y); return `${r.x},${r.y}`; }).join(' ');
        el('polygon', { points: poly, fill: 'rgba(245,158,11,.06)', stroke: '#f59e0b', 'stroke-dasharray': `${6 / v.s} ${4 / v.s}`, 'stroke-width': 1.5 / v.s }, g);
      }
    }
    const nodesById = new Map();
    for (const fl of state.model.floors) for (const n of fl.nodes) nodesById.set(String(n.id), { n, fl });
    for (const e of state.model.edges) {
      const a = nodesById.get(String(e.fromNodeId)), b = nodesById.get(String(e.toNodeId));
      if (!a || !b || String(a.fl.floorId) !== String(state.floorId) || String(b.fl.floorId) !== String(state.floorId)) continue;
      const p = toPx(a.n.x, a.n.y), q = toPx(b.n.x, b.n.y);
      el('line', { x1: p.x, y1: p.y, x2: q.x, y2: q.y, class: `edge ${e.edgeType}`, 'stroke-width': 2.5 / v.s }, g);
    }
    for (const n of f.nodes) {
      const p = toPx(n.x, n.y);
      el('circle', { cx: p.x, cy: p.y, r: (n.nodeType === 'PATH' ? 4.5 : 6) / v.s, class: `node ${n.nodeType}${isSel('node', n) || state.pathLast === n ? ' sel' : ''}`, 'stroke-width': 1.5 / v.s }, g);
      if (n.nodeName) el('text', { x: p.x, y: p.y - 9 / v.s, class: 'room-label', 'font-size': 11 / v.s, style: 'fill:#c2410c' }, g).textContent = n.nodeName;
    }
    if ($('optExt').checked) {
      for (const e of state.exts) {
        if (String(e.buildingId) !== String(state.building.buildingId) || String(e.floorId) !== String(state.floorId) || e.x == null) continue;
        const p = toPx(e.x, e.y);
        el('circle', { cx: p.x, cy: p.y, r: 5 / v.s, class: 'ext', 'stroke-width': 1.5 / v.s }, g);
      }
    }
    // 손잡이 (이동 도구에서 끌 수 있다)
    const one = single();
    if (one) for (const h of handlesOf(one)) {
      const size = 9 / v.s;
      const shape = h.role === 'move' ? 'circle' : 'rect';
      if (shape === 'rect') el('rect', { x: h.x - size / 2, y: h.y - size / 2, width: size, height: size, class: `handle${state.tool === 'move' ? ' live' : ''}`, 'stroke-width': 1.5 / v.s }, g);
      else el('circle', { cx: h.x, cy: h.y, r: size / 2, class: `handle${state.tool === 'move' ? ' live' : ''}`, 'stroke-width': 1.5 / v.s }, g);
    }
    // 맞춤 안내선
    for (const gd of state.guides) {
      if (gd.x != null) el('line', { x1: gd.x, y1: 0, x2: gd.x, y2: state.img.h, class: 'guide', 'stroke-width': 1.2 / v.s }, g);
      if (gd.y != null) el('line', { x1: 0, y1: gd.y, x2: state.img.w, y2: gd.y, class: 'guide', 'stroke-width': 1.2 / v.s }, g);
    }
    // 네모 선택
    if (state.marquee) {
      const m = state.marquee;
      el('rect', { x: Math.min(m.x0, m.x1), y: Math.min(m.y0, m.y1), width: Math.abs(m.x1 - m.x0), height: Math.abs(m.y1 - m.y0), class: 'marquee', 'stroke-width': 1.2 / v.s }, g);
    }
    // 그리는 중인 선
    if (state.hover) {
      const hp = state.hover;
      if (state.tool === 'wall' && state.chain) el('line', { x1: state.chain.x, y1: state.chain.y, x2: hp.x, y2: hp.y, class: 'rubber', 'stroke-width': 2 / v.s }, g);
      if (state.tool === 'room' && state.roomDraft.length) el('polyline', { points: [...state.roomDraft, hp].map((p) => `${p.x},${p.y}`).join(' '), class: 'rubber', 'stroke-width': 2 / v.s }, g);
      if (state.tool === 'stair' && state.stairStart) el('line', { x1: state.stairStart.x, y1: state.stairStart.y, x2: hp.x, y2: hp.y, class: 'rubber', 'stroke-width': 3 / v.s }, g);
      if (state.tool === 'path' && state.pathLast) { const p = toPx(state.pathLast.x, state.pathLast.y); el('line', { x1: p.x, y1: p.y, x2: hp.x, y2: hp.y, class: 'rubber', 'stroke-width': 2 / v.s }, g); }
      if (hp.snapped) el('circle', { cx: hp.x, cy: hp.y, r: 7 / v.s, fill: 'none', stroke: '#f43f5e', 'stroke-width': 2 / v.s }, g);
    }
    const defs = el('defs', {}, svg);
    const mk = el('marker', { id: 'arrow', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, defs);
    el('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#b45309' }, mk);
    renderSummary();
  }

  function renderTabs() {
    const floors = [...state.building.floors].sort((x, y) => floorOrder(x.floorName) - floorOrder(y.floorName));
    $('floorTabs').innerHTML = floors.map((f) => `<button type="button" data-floor="${f.floorId}" class="${String(f.floorId) === String(state.floorId) ? 'on' : ''}">${esc(f.floorName)}</button>`).join('');
    const f = curFloor();
    $('fWidth').value = f.widthM; $('fDepth').value = f.depthM; $('fHeight').value = f.floorHeightM; $('fElev').value = f.elevationM;
  }
  function renderSummary() {
    const f = curFloor();
    if (!f) return;
    const stairs = state.model.stairs.filter((s) => String(s.lowerFloorId) === String(state.floorId) || String(s.upperFloorId) === String(state.floorId));
    $('summary').innerHTML = `벽 ${f.walls.length} · 문 ${f.doors.length} (출입구 ${f.doors.filter((d) => d.entrance).length}) · 방 ${f.rooms.length} · 통로 점 ${f.nodes.length} · 계단 ${stairs.length}`
      + (state.selection.length ? `<br><b>선택 ${state.selection.length}개</b>` : '');
    $('stairList').innerHTML = state.model.stairs.map((s) => {
      const lo = floorByFloorId(s.lowerFloorId), up = floorByFloorId(s.upperFloorId);
      return `<li data-stair="${s._k}" class="${isSel('stair', s) ? 'on' : ''}"><span>${esc(s.stairName || '계단')}</span><span>${esc(lo?.floorName || '?')} → ${esc(up?.floorName || '?')}</span></li>`;
    }).join('') || '<li>아직 없습니다.</li>';
  }

  // ───────────── 속성 창 ─────────────
  function field(label, html) { return `<div class="row"><label>${label}</label>${html}</div>`; }
  function inputNum(key, value, step = '0.01') { return `<input data-prop="${key}" type="number" step="${step}" value="${esc(value ?? '')}">`; }
  function inputText(key, value) { return `<input data-prop="${key}" type="text" value="${esc(value ?? '')}">`; }
  function selectOf(key, value, options) { return `<select data-prop="${key}">${options.map(([v, t]) => `<option value="${v}"${String(v) === String(value) ? ' selected' : ''}>${t}</option>`).join('')}</select>`; }
  function wallLength(w) {
    const a = G.pctToM(curFloor(), w.x1, w.y1), b = G.pctToM(curFloor(), w.x2, w.y2);
    return Math.hypot(b.x - a.x, b.z - a.z);
  }
  function renderProps() {
    const card = $('selCard');
    if (!state.selection.length) { card.hidden = true; renderSummary(); return; }
    card.hidden = false;
    const one = single();
    if (!one) {
      const kinds = {};
      for (const s of state.selection) kinds[s.kind] = (kinds[s.kind] || 0) + 1;
      const names = { wall: '벽', door: '문', room: '방', node: '통로 점', stair: '계단' };
      $('selTitle').textContent = `여러 항목 선택 (${state.selection.length}개)`;
      const walls = state.selection.filter((s) => s.kind === 'wall');
      $('selBody').innerHTML = `<p class="note">${Object.entries(kinds).map(([k, n]) => `${names[k]} ${n}`).join(' · ')}</p>`
        + (walls.length ? field('벽 종류 일괄', selectOf('bulkWallType', '', [['', '바꾸지 않음'], ['EXTERIOR', '외벽'], ['INTERIOR', '내벽'], ['GLASS', '유리'], ['RAILING', '난간']])) + field('벽 두께 일괄(m)', inputNum('bulkThickness', '')) : '')
        + `<p class="note">이동 도구로 끌면 함께 옮겨집니다. Del 로 한꺼번에 지웁니다.</p>`;
      renderSummary();
      return;
    }
    const { kind, item } = one;
    let html = '';
    if (kind === 'wall') {
      $('selTitle').textContent = '벽';
      html = field('종류', selectOf('wallType', item.wallType, [['EXTERIOR', '외벽'], ['INTERIOR', '내벽'], ['GLASS', '유리'], ['RAILING', '난간']]))
        + field('두께(m)', inputNum('thicknessM', item.thicknessM)) + field('높이(m)', inputNum('heightM', item.heightM))
        + `<p class="note">길이 ${wallLength(item).toFixed(2)} m · 이동 도구에서 양 끝 □ 를 끌면 길이, 옆 □ 를 끌면 두께가 바뀝니다. 높이를 비우면 층고.</p>`;
    } else if (kind === 'door') {
      $('selTitle').textContent = '문';
      html = field('종류', selectOf('doorType', item.doorType, [['SINGLE', '외여닫이'], ['DOUBLE', '양여닫이'], ['OPENING', '문 없는 통로'], ['EMERGENCY', '비상구']]))
        + field('폭(m)', inputNum('widthM', item.widthM)) + field('건물 출입구', selectOf('entrance', item.entrance ? '1' : '', [['', '아니오'], ['1', '예 (출발점 목록)']]))
        + field('출입구 이름', inputText('entranceName', item.entranceName))
        + `<p class="note">이동 도구에서 양 끝 □ 를 끌면 폭이 바뀝니다.</p>`;
    } else if (kind === 'room') {
      $('selTitle').textContent = '방';
      html = field('이름', inputText('roomName', item.roomName))
        + field('종류', selectOf('roomType', item.roomType, [['ROOM', '실'], ['CORRIDOR', '복도'], ['TOILET', '화장실'], ['STAIR', '계단실'], ['MACHINE', '기계실'], ['OUTDOOR', '실외 구역']]))
        + field('목적지 검색', selectOf('searchable', item.searchable === false ? '' : '1', [['1', '예'], ['', '아니오']]))
        + `<p class="note">이동 도구에서 꼭짓점 □ 를 끌어 모양을 바꿉니다.</p>`;
    } else if (kind === 'node') {
      $('selTitle').textContent = '통로 점';
      html = field('종류', selectOf('nodeType', item.nodeType, [['PATH', '통로'], ['DOOR', '문'], ['STAIR', '계단 끝'], ['ENTRANCE', '건물 출입구'], ['GATE', '정문·후문']]))
        + field('이름', inputText('nodeName', item.nodeName)) + `<p class="note">출입구·정문은 이름을 넣으면 길 안내 출발점 목록에 나옵니다.</p>`;
    } else if (kind === 'stair') {
      $('selTitle').textContent = '계단';
      const floors = [...state.building.floors].sort((x, y) => floorOrder(x.floorName) - floorOrder(y.floorName));
      const lower = floorByFloorId(item.lowerFloorId), upper = floorByFloorId(item.upperFloorId);
      const lay = lower ? G.stairLayout(item, lower, upper) : null;
      html = field('이름', inputText('stairName', item.stairName))
        + field('위층', selectOf('upperFloorId', item.upperFloorId, floors.filter((f) => String(f.floorId) !== String(item.lowerFloorId)).map((f) => [f.floorId, f.floorName])))
        + field('모양', selectOf('shape', item.shape, [['U_TURN', 'U자 (중간 참)'], ['STRAIGHT', '일자']]))
        + field('오르는 방향(°)', inputNum('angleDeg', item.angleDeg, '1'))
        + field('한 줄 폭(m)', inputNum('flightWidthM', item.flightWidthM)) + field('한 줄 길이(m)', inputNum('runLengthM', item.runLengthM))
        + field('전체 단 수', inputNum('stepCount', item.stepCount, '1'))
        + (item.shape === 'STRAIGHT' ? '' : field('참 깊이(m)', inputNum('landingDepthM', item.landingDepthM)) + field('되돌아 오르는 쪽', selectOf('turnDir', item.turnDir, [['LEFT', '왼쪽'], ['RIGHT', '오른쪽']])) + field('두 줄 사이(m)', inputNum('gapM', item.gapM)))
        + `<div style="display:flex;gap:6px;margin:6px 0"><button type="button" class="btn" data-action="flipStair">오르는 방향 뒤집기</button></div>`
        + (lay ? `<p class="note">단 높이 ${(lay.riser * 100).toFixed(1)} cm · 오르는 높이 ${lay.rise.toFixed(2)} m · 이동 도구에서 시작 □·끝 □(방향·길이)·옆 □(폭)을 끌어 맞춥니다.</p>` : '');
    }
    $('selTitle').textContent = $('selTitle').textContent;
    $('selBody').innerHTML = html;
    renderSummary();
  }
  $('selBody').addEventListener('click', (ev) => {
    if (ev.target.dataset.action === 'flipStair') { const one = single(); if (one?.kind === 'stair') { pushHistory(); flipStair(one.item); render(); renderProps(); } }
  });
  $('selBody').addEventListener('change', (ev) => {
    const key = ev.target.dataset.prop;
    if (!key || !state.selection.length) return;
    pushHistory();
    let v = ev.target.value;
    if (key === 'bulkWallType') { if (v) for (const s of state.selection) if (s.kind === 'wall') s.item.wallType = v; render(); return; }
    if (key === 'bulkThickness') { const t = Number(v); if (t > 0) for (const s of state.selection) if (s.kind === 'wall') s.item.thicknessM = t; render(); return; }
    const one = single(); if (!one) return;
    const item = one.item;
    if (['thicknessM', 'heightM', 'widthM', 'angleDeg', 'flightWidthM', 'runLengthM', 'landingDepthM', 'gapM'].includes(key)) v = v === '' ? null : Number(v);
    if (key === 'stepCount') v = Math.max(2, Math.round(Number(v) || 18));
    if (key === 'entrance' || key === 'searchable') v = v === '1';
    if (key === 'upperFloorId') { v = Number(v); ensureFloor(v).then(() => { syncStairNodes(item); render(); renderProps(); }); }
    item[key] = v;
    if (one.kind === 'stair') syncStairNodes(item);
    if (one.kind === 'door' && (key === 'entrance' || key === 'entranceName')) {
      const node = curFloor().nodes.find((n) => n._door === item._k);
      if (node) { node.nodeType = item.entrance ? 'ENTRANCE' : 'DOOR'; node.nodeName = item.entrance ? (item.entranceName || '출입구') : null; }
    }
    render(); renderProps();
  });

  for (const [id, key] of [['fWidth', 'widthM'], ['fDepth', 'depthM'], ['fHeight', 'floorHeightM'], ['fElev', 'elevationM']]) {
    $(id).addEventListener('change', () => {
      const f = curFloor(); const v = Number($(id).value);
      if (!Number.isFinite(v)) return;
      pushHistory(); f[key] = v;
      for (const s of state.model.stairs) syncStairNodes(s);
      render(); renderProps();
    });
  }

  // ───────────── 계단 ─────────────
  function syncStairNodes(s) {
    const lower = floorByFloorId(s.lowerFloorId), upper = floorByFloorId(s.upperFloorId);
    if (!lower || !upper) return;
    const lay = G.stairLayout(s, lower, upper);
    const placeNode = (floor, end, posM) => {
      let node = null;
      for (const fl of state.model.floors) {
        const found = fl.nodes.find((n) => String(n.stairId) === String(s.id) && n.stairEnd === end);
        if (found) { if (fl !== floor) { fl.nodes.splice(fl.nodes.indexOf(found), 1); floor.nodes.push(found); } node = found; break; }
      }
      const p = G.mToPct(floor, posM.x, posM.z);
      if (!node) { node = { id: nextTemp(), _k: keySeq++, nodeType: 'STAIR', nodeName: null, stairId: s.id, stairEnd: end }; floor.nodes.push(node); }
      node.x = round4(p.x); node.y = round4(p.y);
      return node;
    };
    const b = placeNode(lower, 'BOTTOM', lay.bottom), t = placeNode(upper, 'TOP', lay.top);
    if (!state.model.edges.some((e) => (String(e.fromNodeId) === String(b.id) && String(e.toNodeId) === String(t.id)) || (String(e.fromNodeId) === String(t.id) && String(e.toNodeId) === String(b.id)))) {
      state.model.edges.push({ id: null, _k: keySeq++, fromNodeId: b.id, toNodeId: t.id, edgeType: 'STAIR', oneWay: false });
    }
  }
  /** 오르는 방향 뒤집기 — 계단 자리는 그대로, 첫 단을 반대쪽 끝으로 */
  function flipStair(s) {
    const lower = floorByFloorId(s.lowerFloorId);
    const th = (num(s.angleDeg) * Math.PI) / 180, L = num(s.runLengthM);
    const sm = G.pctToM(lower, s.startX, s.startY);
    const p = G.mToPct(lower, sm.x + Math.cos(th) * L, sm.z + Math.sin(th) * L);
    s.startX = round4(p.x); s.startY = round4(p.y);
    s.angleDeg = ((num(s.angleDeg) + 180 + 540) % 360) - 180;
    s.turnDir = s.turnDir === 'LEFT' ? 'RIGHT' : 'LEFT';
    syncStairNodes(s);
  }

  // ───────────── 손잡이 · 맞춤 ─────────────
  function handlesOf(sel) {
    if (!sel) return [];
    const { kind, item } = sel;
    const mpp = mPerPx(), avg = (mpp.x + mpp.y) / 2;
    if (kind === 'wall') {
      const a = toPx(item.x1, item.y1), b = toPx(item.x2, item.y2);
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const nx = -(b.y - a.y) / len, ny = (b.x - a.x) / len;
      const half = num(item.thicknessM, 0.2) / avg / 2 + 18 / state.view.s;   // 몸통(끌어 옮기기)과 겹치지 않게 바깥쪽
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      return [{ role: 'p1', ...a }, { role: 'p2', ...b }, { role: 'thick', x: mid.x + nx * half, y: mid.y + ny * half }];
    }
    if (kind === 'door') {
      const c = toPx(item.x, item.y), a = (num(item.angleDeg) * Math.PI) / 180, half = num(item.widthM, 0.9) / avg / 2;
      return [{ role: 'e1', x: c.x - Math.cos(a) * half, y: c.y - Math.sin(a) * half }, { role: 'e2', x: c.x + Math.cos(a) * half, y: c.y + Math.sin(a) * half }];
    }
    if (kind === 'room') return (item.points || []).map((q, i) => ({ role: `v${i}`, ...toPx(q.x, q.y) }));
    if (kind === 'stair' && String(item.lowerFloorId) === String(state.floorId)) {
      const lower = curFloor();
      const s0 = G.pctToM(lower, item.startX, item.startY);
      const th = (num(item.angleDeg) * Math.PI) / 180, L = num(item.runLengthM, 3), w = num(item.flightWidthM, 1.2);
      const lay = G.stairLayout(item, lower, floorByFloorId(item.upperFloorId));
      const end = G.mToPct(lower, s0.x + Math.cos(th) * L, s0.z + Math.sin(th) * L);
      const side = G.mToPct(lower, s0.x + Math.cos(th) * L / 2 - lay.left.x * w / 2, s0.z + Math.sin(th) * L / 2 - lay.left.z * w / 2);
      return [{ role: 'start', ...toPx(item.startX, item.startY) }, { role: 'end', ...toPx(end.x, end.y) }, { role: 'width', ...toPx(side.x, side.y) }];
    }
    return [];
  }
  /** 맞춤 기준점 — 끄는 항목들은 뺀다 */
  function anchorPoints(excludeItems) {
    const f = curFloor(), pts = [];
    const ex = new Set(excludeItems);
    for (const w of f.walls) {
      if (ex.has(w)) continue;
      const a = toPx(w.x1, w.y1), b = toPx(w.x2, w.y2);
      pts.push(a, b, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    }
    for (const d of f.doors) if (!ex.has(d)) pts.push(toPx(d.x, d.y));
    for (const n of f.nodes) if (!ex.has(n) && !(n._door && [...ex].some((i) => i._k === n._door))) pts.push(toPx(n.x, n.y));
    for (const r of f.rooms) if (!ex.has(r)) for (const q of r.points || []) pts.push(toPx(q.x, q.y));
    for (const s of state.model.stairs) if (!ex.has(s) && String(s.lowerFloorId) === String(state.floorId)) pts.push(toPx(s.startX, s.startY));
    return pts;
  }
  /** 파워포인트처럼: 다른 항목과 가로·세로가 가까우면 붙이고 안내선. Shift 면 끈다. */
  function smartSnap(p, excludeItems, ev) {
    state.guides = [];
    if (ev?.shiftKey) return { x: p.x, y: p.y };
    const tol = 7 / state.view.s;
    let bx = null, by = null, dxBest = tol, dyBest = tol;
    for (const q of anchorPoints(excludeItems)) {
      const dx = Math.abs(q.x - p.x), dy = Math.abs(q.y - p.y);
      if (dx < dxBest) { dxBest = dx; bx = q.x; }
      if (dy < dyBest) { dyBest = dy; by = q.y; }
    }
    if (bx != null) state.guides.push({ x: bx });
    if (by != null) state.guides.push({ y: by });
    return { x: bx ?? p.x, y: by ?? p.y, snapped: bx != null && by != null };
  }
  /** 그리기용 맞춤: 끝점에 붙이기 → 가로·세로 맞춤(직전 점 기준) → 다른 항목 정렬 */
  function drawSnap(p, from, ev) {
    const tol = 10 / state.view.s;
    const f = curFloor();
    let best = null, bd = tol;
    for (const w of f.walls) for (const q of [toPx(w.x1, w.y1), toPx(w.x2, w.y2)]) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = q; } }
    if (best) { state.guides = []; return { x: best.x, y: best.y, snapped: true }; }
    let q = { x: p.x, y: p.y };
    if (from && !ev.shiftKey) {
      const ang = Math.abs(Math.atan2(p.y - from.y, p.x - from.x) * 180 / Math.PI);
      if (ang < 8 || ang > 172) q.y = from.y; else if (Math.abs(ang - 90) < 8) q.x = from.x;
    }
    const s = smartSnap(q, [], ev);
    if (from && !ev.shiftKey) { if (q.y === from.y) s.y = from.y; if (q.x === from.x) s.x = from.x; }
    return s;
  }

  // ───────────── 히트 테스트 ─────────────
  function distSeg(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
    const q = { x: a.x + t * dx, y: a.y + t * dy };
    return { d: Math.hypot(p.x - q.x, p.y - q.y), t, q };
  }
  function inPoly(p, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }
  function stairPoly(s) {
    const lower = floorByFloorId(s.lowerFloorId), upper = floorByFloorId(s.upperFloorId);
    return G.stairLayout(s, lower, upper).footprint.map((m) => { const q = G.mToPct(lower, m.x, m.z); return toPx(q.x, q.y); });
  }
  function hitTest(p) {
    const tol = 9 / state.view.s;
    const f = curFloor();
    for (const n of f.nodes) { const q = toPx(n.x, n.y); if (Math.hypot(q.x - p.x, q.y - p.y) < tol) return { kind: 'node', item: n }; }
    for (const d of f.doors) { const q = toPx(d.x, d.y); if (Math.hypot(q.x - p.x, q.y - p.y) < tol * 1.4) return { kind: 'door', item: d }; }
    for (const s of state.model.stairs) { if (String(s.lowerFloorId) === String(state.floorId) && Math.hypot(toPx(s.startX, s.startY).x - p.x, toPx(s.startX, s.startY).y - p.y) < tol * 1.4) return { kind: 'stair', item: s }; }
    for (const w of f.walls) { if (distSeg(p, toPx(w.x1, w.y1), toPx(w.x2, w.y2)).d < tol) return { kind: 'wall', item: w }; }
    for (const s of state.model.stairs) { if (String(s.lowerFloorId) === String(state.floorId) && inPoly(p, stairPoly(s))) return { kind: 'stair', item: s }; }
    for (const r of f.rooms) { if (r.points?.length && inPoly(p, r.points.map((q) => toPx(q.x, q.y)))) return { kind: 'room', item: r }; }
    return null;
  }
  function hitHandle(p) {
    const one = single();
    if (!one) return null;
    const tol = 9 / state.view.s;
    for (const h of handlesOf(one)) if (Math.hypot(h.x - p.x, h.y - p.y) < tol) return h.role;
    return null;
  }
  /** 네모 안에 완전히 들어온 항목 */
  function itemsInBox(x0, y0, x1, y1) {
    const inB = (q) => q.x >= Math.min(x0, x1) && q.x <= Math.max(x0, x1) && q.y >= Math.min(y0, y1) && q.y <= Math.max(y0, y1);
    const f = curFloor(), out = [];
    for (const w of f.walls) if (inB(toPx(w.x1, w.y1)) && inB(toPx(w.x2, w.y2))) out.push({ kind: 'wall', item: w });
    for (const d of f.doors) if (inB(toPx(d.x, d.y))) out.push({ kind: 'door', item: d });
    for (const n of f.nodes) if (!n._door && n.nodeType !== 'STAIR' && inB(toPx(n.x, n.y))) out.push({ kind: 'node', item: n });
    for (const r of f.rooms) if (r.points?.length && r.points.every((q) => inB(toPx(q.x, q.y)))) out.push({ kind: 'room', item: r });
    for (const s of state.model.stairs) if (String(s.lowerFloorId) === String(state.floorId) && stairPoly(s).every(inB)) out.push({ kind: 'stair', item: s });
    return out;
  }

  // ───────────── 이동 · 손잡이 끌기 ─────────────
  /** 선택한 항목들을 px 만큼 옮긴다 (원래 값 orig 기준) */
  function applyMove(origs, dx, dy) {
    const sh = (x, y) => { const q = toPx(x, y); return toPct(q.x + dx, q.y + dy); };
    for (const { kind, item, o } of origs) {
      if (kind === 'wall') { const a = sh(o.x1, o.y1), b = sh(o.x2, o.y2); Object.assign(item, { x1: a.x, y1: a.y, x2: b.x, y2: b.y }); }
      else if (kind === 'door' || kind === 'node') {
        const q = sh(o.x, o.y); item.x = q.x; item.y = q.y;
        if (kind === 'door') { const n = curFloor().nodes.find((nn) => nn._door === item._k); if (n) { n.x = q.x; n.y = q.y; } }
      } else if (kind === 'room') {
        item.points = o.points.map((q) => sh(q.x, q.y));
        if (o.labelX != null) { const l = sh(o.labelX, o.labelY); item.labelX = l.x; item.labelY = l.y; }
      } else if (kind === 'stair') { const q = sh(o.startX, o.startY); item.startX = q.x; item.startY = q.y; syncStairNodes(item); }
    }
  }
  /** 옮길 때 맞춤 기준이 될 점 (첫 선택 항목의 대표점) */
  function refPoint(kind, o) {
    if (kind === 'wall') return toPx(o.x1, o.y1);
    if (kind === 'room') return toPx(o.points[0].x, o.points[0].y);
    if (kind === 'stair') return toPx(o.startX, o.startY);
    return toPx(o.x, o.y);
  }
  function dragTo(p, ev) {
    const d = state.drag;
    if (d.mode === 'move') {
      let dx = p.x - d.start.x, dy = p.y - d.start.y;
      const first = d.origs[0];
      const r0 = refPoint(first.kind, first.o);
      const sp = smartSnap({ x: r0.x + dx, y: r0.y + dy }, d.origs.map((x) => x.item), ev);
      dx = sp.x - r0.x; dy = sp.y - r0.y;
      applyMove(d.origs, dx, dy);
      return;
    }
    // 손잡이
    const { kind, item } = d.target, o = d.orig, role = d.role;
    const mpp = mPerPx(), avg = (mpp.x + mpp.y) / 2;
    if (kind === 'wall') {
      if (role === 'p1' || role === 'p2') {
        const other = role === 'p1' ? toPx(o.x2, o.y2) : toPx(o.x1, o.y1);
        let q = { x: p.x, y: p.y };
        if (!ev.shiftKey) { const ang = Math.abs(Math.atan2(q.y - other.y, q.x - other.x) * 180 / Math.PI); if (ang < 8 || ang > 172) q.y = other.y; else if (Math.abs(ang - 90) < 8) q.x = other.x; }
        const s = smartSnap(q, [item], ev);
        if (!ev.shiftKey) { if (q.y === other.y) s.y = other.y; if (q.x === other.x) s.x = other.x; }
        const c = toPct(s.x, s.y);
        if (role === 'p1') { item.x1 = c.x; item.y1 = c.y; } else { item.x2 = c.x; item.y2 = c.y; }
      } else if (role === 'thick') {
        const r = distSeg(p, toPx(o.x1, o.y1), toPx(o.x2, o.y2));
        item.thicknessM = Math.max(0.05, Math.min(1.5, Math.round(r.d * 2 * avg * 100) / 100));
      }
    } else if (kind === 'door') {
      const c = toPx(o.x, o.y), a = (num(o.angleDeg) * Math.PI) / 180;
      const along = Math.abs((p.x - c.x) * Math.cos(a) + (p.y - c.y) * Math.sin(a));
      item.widthM = Math.max(0.5, Math.min(6, Math.round(along * 2 * avg * 100) / 100));
    } else if (kind === 'room' && role.startsWith('v')) {
      const i = Number(role.slice(1));
      const s = smartSnap(p, [item], ev);
      item.points[i] = toPct(s.x, s.y);
    } else if (kind === 'stair') {
      const lower = curFloor();
      if (role === 'start') { const s = smartSnap(p, [item], ev); const c = toPct(s.x, s.y); item.startX = c.x; item.startY = c.y; }
      else if (role === 'end') {
        const s0 = G.pctToM(lower, o.startX, o.startY), pc = toPct(p.x, p.y), pm = G.pctToM(lower, pc.x, pc.y);
        let ang = Math.atan2(pm.z - s0.z, pm.x - s0.x) * 180 / Math.PI;
        if (!ev.shiftKey) ang = Math.round(ang / 15) * 15;   // 15° 단위로 붙는다
        item.angleDeg = Math.round(ang * 10) / 10;
        item.runLengthM = Math.max(0.8, Math.round(Math.hypot(pm.x - s0.x, pm.z - s0.z) * 100) / 100);
      } else if (role === 'width') {
        const s0 = G.pctToM(lower, o.startX, o.startY), pc = toPct(p.x, p.y), pm = G.pctToM(lower, pc.x, pc.y);
        const th = (num(o.angleDeg) * Math.PI) / 180;
        const off = Math.abs(-(pm.x - s0.x) * Math.sin(th) + (pm.z - s0.z) * Math.cos(th));
        item.flightWidthM = Math.max(0.6, Math.min(4, Math.round(off * 2 * 100) / 100));
      }
      syncStairNodes(item);
    }
  }

  // ───────────── 마우스 ─────────────
  function worldPoint(ev) {
    const r = svg.getBoundingClientRect();
    return { x: (ev.clientX - r.left - state.view.tx) / state.view.s, y: (ev.clientY - r.top - state.view.ty) / state.view.s };
  }
  let panning = null;
  let spaceDown = false;
  svg.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const r = svg.getBoundingClientRect();
    const mx = ev.clientX - r.left, my = ev.clientY - r.top;
    const s = Math.min(20, Math.max(0.1, state.view.s * Math.exp(-ev.deltaY * 0.0015)));
    state.view.tx = mx - (mx - state.view.tx) * (s / state.view.s);
    state.view.ty = my - (my - state.view.ty) * (s / state.view.s);
    state.view.s = s;
    render();
  }, { passive: false });
  svg.addEventListener('contextmenu', (ev) => { ev.preventDefault(); finishChains(); });

  svg.addEventListener('pointerdown', (ev) => {
    svg.setPointerCapture(ev.pointerId);
    const p = worldPoint(ev);
    if (ev.button === 1 || ev.button === 2 || (ev.button === 0 && (ev.altKey || spaceDown))) { panning = { x: ev.clientX, y: ev.clientY, tx: state.view.tx, ty: state.view.ty }; return; }
    const tool = state.tool;
    if (tool === 'select') {
      const hit = hitTest(p);
      const add = ev.shiftKey || ev.ctrlKey || ev.metaKey;
      if (hit) { if (add) toggleSel(hit); else setSelection([{ kind: hit.kind, item: hit.item }]); state.downHit = true; }
      else { if (!add) setSelection([]); state.marquee = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, add }; }
      render();
      return;
    }
    if (tool === 'move') {
      if (!state.canEdit) return alert('편집 권한이 없습니다.');
      const role = hitHandle(p);
      if (role) {
        const t = single();
        state.drag = { mode: 'handle', role, target: t, orig: JSON.parse(JSON.stringify(t.item, (k, v) => (k.startsWith('_') ? undefined : v))), start: p, snapshot: JSON.stringify(state.model), moved: false };
        return;
      }
      const hit = hitTest(p);
      if (hit) {
        if (!isSel(hit.kind, hit.item)) setSelection([{ kind: hit.kind, item: hit.item }]);
        const origs = state.selection.map((s) => ({ kind: s.kind, item: s.item, o: JSON.parse(JSON.stringify(s.item, (k, v) => (k.startsWith('_') ? undefined : v))) }));
        // 문에 딸린 통로 점은 문과 함께 움직이므로 따로 옮기지 않는다
        const doorKeys = new Set(origs.filter((x) => x.kind === 'door').map((x) => x.item._k));
        state.drag = { mode: 'move', origs: origs.filter((x) => !(x.kind === 'node' && doorKeys.has(x.item._door))), start: p, snapshot: JSON.stringify(state.model), moved: false };
        render();
      } else panning = { x: ev.clientX, y: ev.clientY, tx: state.view.tx, ty: state.view.ty };
      return;
    }
    if (!state.canEdit) return alert('편집 권한이 없습니다.');
    if (tool === 'wall') {
      const sp = drawSnap(p, state.chain, ev);
      if (state.chain) {
        if (Math.hypot(sp.x - state.chain.x, sp.y - state.chain.y) > 2) {
          pushHistory();
          const a = toPct(state.chain.x, state.chain.y), b = toPct(sp.x, sp.y);
          curFloor().walls.push({ id: null, _k: keySeq++, x1: a.x, y1: a.y, x2: b.x, y2: b.y, thicknessM: 0.2, heightM: null, wallType: 'INTERIOR' });
        }
        if (ev.detail >= 2) { state.chain = null; render(); return; }
      }
      state.chain = { x: sp.x, y: sp.y };
      render();
      return;
    }
    if (tool === 'door') {
      const f = curFloor();
      let best = null;
      for (const w of f.walls) { const r = distSeg(p, toPx(w.x1, w.y1), toPx(w.x2, w.y2)); if (!best || r.d < best.d) best = { ...r, w }; }
      if (!best || best.d > 15 / state.view.s) return alert('문은 벽 위에 놓습니다. 벽 가까이를 클릭하세요.');
      pushHistory();
      const a = toPx(best.w.x1, best.w.y1), b = toPx(best.w.x2, best.w.y2);
      addDoor(f, toPct(best.q.x, best.q.y), Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI, 0.9);
      setSelection([{ kind: 'door', item: f.doors[f.doors.length - 1] }]);
      render();
      return;
    }
    if (tool === 'room') {
      const first = state.roomDraft[0];
      if (first && state.roomDraft.length >= 3 && Math.hypot(first.x - p.x, first.y - p.y) < 10 / state.view.s) return closeRoom();
      state.roomDraft.push(drawSnap(p, state.roomDraft[state.roomDraft.length - 1], ev));
      if (ev.detail >= 2 && state.roomDraft.length >= 3) return closeRoom();
      render();
      return;
    }
    if (tool === 'stair') {
      if (!state.stairStart) { state.stairStart = smartSnap(p, [], ev); render(); return; }
      createStair(state.stairStart, p, ev);
      state.stairStart = null;
      return;
    }
    if (tool === 'path') {
      const f = curFloor();
      const tol = 10 / state.view.s;
      let node = f.nodes.find((n) => { const q = toPx(n.x, n.y); return Math.hypot(q.x - p.x, q.y - p.y) < tol; });
      pushHistory();
      if (!node) {
        const sp = drawSnap(p, state.pathLast ? toPx(state.pathLast.x, state.pathLast.y) : null, ev);
        const c = toPct(sp.x, sp.y);
        node = { id: nextTemp(), _k: keySeq++, x: c.x, y: c.y, nodeType: 'PATH', nodeName: null, stairId: null, stairEnd: null };
        f.nodes.push(node);
      }
      if (state.pathLast && state.pathLast !== node) {
        const exists = state.model.edges.some((e) => (String(e.fromNodeId) === String(state.pathLast.id) && String(e.toNodeId) === String(node.id)) || (String(e.fromNodeId) === String(node.id) && String(e.toNodeId) === String(state.pathLast.id)));
        if (!exists) state.model.edges.push({ id: null, _k: keySeq++, fromNodeId: state.pathLast.id, toNodeId: node.id, edgeType: 'WALK', oneWay: false });
      }
      state.pathLast = node;
      render();
    }
  });

  svg.addEventListener('pointermove', (ev) => {
    const p = worldPoint(ev);
    const pct = toPct(p.x, p.y);
    const m = G.pctToM(curFloor() || { widthM: 1, depthM: 1 }, pct.x, pct.y);
    $('coord').textContent = `x ${pct.x.toFixed(2)}% · y ${pct.y.toFixed(2)}%   (${m.x.toFixed(2)} m, ${m.z.toFixed(2)} m)`;
    if (panning) { state.view.tx = panning.tx + (ev.clientX - panning.x); state.view.ty = panning.ty + (ev.clientY - panning.y); render(); return; }
    if (state.marquee) { state.marquee.x1 = p.x; state.marquee.y1 = p.y; render(); return; }
    if (state.drag) {
      const d = state.drag;
      if (!d.moved && Math.hypot(p.x - d.start.x, p.y - d.start.y) * state.view.s < 3) return;
      if (!d.moved) { state.history.push(d.snapshot); state.dirty = true; updateStatus(); d.moved = true; }
      dragTo(p, ev);
      render();
      return;
    }
    if (state.tool === 'move') {
      svg.style.cursor = hitHandle(p) ? 'crosshair' : (hitTest(p) ? 'move' : 'grab');
      return;
    }
    if (['wall', 'room', 'stair', 'path'].includes(state.tool)) {
      state.hover = state.tool === 'wall' ? drawSnap(p, state.chain, ev)
        : state.tool === 'room' ? drawSnap(p, state.roomDraft[state.roomDraft.length - 1], ev) : p;
      render();
    }
  });

  svg.addEventListener('pointerup', () => {
    panning = null;
    if (state.marquee) {
      const mq = state.marquee;
      state.marquee = null;
      if (Math.hypot(mq.x1 - mq.x0, mq.y1 - mq.y0) * state.view.s > 4) {
        const found = itemsInBox(mq.x0, mq.y0, mq.x1, mq.y1);
        if (mq.add) { for (const h of found) if (!isSel(h.kind, h.item)) state.selection.push(h); renderProps(); }
        else setSelection(found);
      }
      render();
      return;
    }
    if (state.drag) { state.drag = null; state.guides = []; render(); renderProps(); }
  });

  function addDoor(f, c, angleDeg, widthM) {
    const door = { id: null, _k: keySeq++, x: c.x, y: c.y, widthM: Math.round(widthM * 100) / 100, angleDeg: Math.round(angleDeg * 100) / 100, doorType: widthM >= 1.4 ? 'DOUBLE' : 'SINGLE', entrance: false, entranceName: null };
    f.doors.push(door);
    f.nodes.push({ id: nextTemp(), _k: keySeq++, _door: door._k, x: c.x, y: c.y, nodeType: 'DOOR', nodeName: null, stairId: null, stairEnd: null });
    return door;
  }
  function closeRoom() {
    const pts = state.roomDraft.map((q) => toPct(q.x, q.y));
    state.roomDraft = [];
    const name = prompt('방 이름을 입력하세요 (길 안내 목적지 검색어가 됩니다)', '');
    if (!name) { render(); return; }
    pushHistory();
    const c = G.centroid(pts);
    const room = { id: null, _k: keySeq++, roomName: name.trim(), roomType: /화장실/.test(name) ? 'TOILET' : /복도/.test(name) ? 'CORRIDOR' : /계단/.test(name) ? 'STAIR' : 'ROOM', labelX: round4(c.x), labelY: round4(c.y), searchable: true, points: pts };
    curFloor().rooms.push(room);
    setSelection([{ kind: 'room', item: room }]);
    render();
  }
  async function createStair(a, b, ev) {
    const lower = curFloor();
    const floors = [...state.building.floors].sort((x, y) => floorOrder(x.floorName) - floorOrder(y.floorName));
    const idx = floors.findIndex((f) => String(f.floorId) === String(lower.floorId));
    const up = floors[idx + 1];
    if (!up) return alert('이 층 위에 층이 없습니다. 계단은 아래층에서 위층으로 그립니다.');
    const upper = await ensureFloor(up.floorId);
    const mpp = mPerPx();
    const dxm = (b.x - a.x) * mpp.x, dzm = (b.y - a.y) * mpp.y;
    const run = Math.hypot(dxm, dzm);
    if (run < 0.8) return alert('계단 길이가 너무 짧습니다. 첫 단에서 오르는 방향으로 한 줄 끝을 클릭하세요.');
    pushHistory();
    const start = toPct(a.x, a.y);
    const rise = num(upper.elevationM) - num(lower.elevationM) > 0.3 ? num(upper.elevationM) - num(lower.elevationM) : num(lower.floorHeightM, FLOOR_H);
    let steps = Math.round(rise / 0.167); if (steps % 2) steps += 1;
    let ang = Math.atan2(dzm, dxm) * 180 / Math.PI;
    if (!ev?.shiftKey) ang = Math.round(ang / 15) * 15;
    const s = { id: nextTemp(), _k: keySeq++, stairName: `계단 ${state.model.stairs.length + 1}`, lowerFloorId: lower.floorId, upperFloorId: upper.floorId,
      shape: 'U_TURN', startX: start.x, startY: start.y, angleDeg: ang, flightWidthM: 1.2, runLengthM: Math.round(run * 100) / 100, stepCount: steps, landingDepthM: 1.2, turnDir: 'LEFT', gapM: 0.2 };
    state.model.stairs.push(s);
    syncStairNodes(s);
    setSelection([{ kind: 'stair', item: s }]);
    render();
  }
  function finishChains() {
    state.chain = null; state.stairStart = null; state.pathLast = null; state.guides = [];
    if (state.tool === 'room' && state.roomDraft.length >= 3) closeRoom(); else state.roomDraft = [];
    render();
  }
  function deleteSelected() {
    if (!state.selection.length || !state.canEdit) return;
    pushHistory();
    const f = curFloor();
    const removeNode = (n, fl) => {
      const i = fl.nodes.indexOf(n); if (i >= 0) fl.nodes.splice(i, 1);
      state.model.edges = state.model.edges.filter((e) => String(e.fromNodeId) !== String(n.id) && String(e.toNodeId) !== String(n.id));
    };
    for (const { kind, item } of state.selection) {
      if (kind === 'wall') { const i = f.walls.indexOf(item); if (i >= 0) f.walls.splice(i, 1); }
      if (kind === 'room') { const i = f.rooms.indexOf(item); if (i >= 0) f.rooms.splice(i, 1); }
      if (kind === 'door') { const i = f.doors.indexOf(item); if (i >= 0) f.doors.splice(i, 1); const n = f.nodes.find((nn) => nn._door === item._k); if (n) removeNode(n, f); }
      if (kind === 'node') removeNode(item, f);
      if (kind === 'stair') {
        const i = state.model.stairs.indexOf(item); if (i >= 0) state.model.stairs.splice(i, 1);
        for (const fl of state.model.floors) for (const n of [...fl.nodes]) if (String(n.stairId) === String(item.id)) removeNode(n, fl);
      }
    }
    setSelection([]);
    render();
  }

  // ───────────── 벽 초안 ─────────────
  /**
   * 평면도에서 벽 읽기 — 회색·검은 직선 중 가로·세로로 길게 이어진 것만 벽으로 본다.
   *   1) 무채색이고 어두운 점만 남긴다 (파란 문 호·글자색 제외).
   *   2) 가로로 minRun 이상 이어진 점만 모아 덩어리(연결 요소)를 만들면 덩어리 하나가 가로벽 하나. 세로도 같다.
   *   3) 두께가 너무 두꺼운 덩어리(채운 면)와 계단 자리 안의 선(계단 줄무늬)은 버린다.
   * 끝은 맞닿은 벽의 바깥 면에 닿아 있으므로 cleanupWalls 가 중심선으로 맞춘다.
   */
  function draftWalls() {
    const img = state.img.el;
    const W = img.naturalWidth, H = img.naturalHeight;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, W, H).data;
    const ink = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) {
      const r = px[i * 4], g = px[i * 4 + 1], b = px[i * 4 + 2];
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      if (mx - mn < 45 && 0.299 * r + 0.587 * g + 0.114 * b < 175) ink[i] = 1;
    }
    // 계단 자리 (이 층에서 오르거나 이 층으로 올라오는 계단) — 안의 선은 벽이 아니다
    const f = curFloor();
    const stairPolys = [];
    for (const s of state.model.stairs) {
      const lower = floorByFloorId(s.lowerFloorId), upper = floorByFloorId(s.upperFloorId);
      if (!lower || !upper) continue;
      if (String(s.lowerFloorId) !== String(f.floorId) && String(s.upperFloorId) !== String(f.floorId)) continue;
      const lay = G.stairLayout(s, lower, upper);
      stairPolys.push(lay.footprint.map((m) => { const q = G.mToPct(f, m.x, m.z); return toPx(q.x, q.y); }));
    }
    const inStair = (x, y) => stairPolys.some((p) => inPoly({ x, y }, p));
    const minRun = Math.round(Math.max(W, H) * 0.03);
    const maxThick = Math.max(6, Math.round(Math.max(W, H) * 0.02));
    const minThick = Math.max(4, Math.round(Math.max(W, H) * 0.003));
    const found = [];
    for (const horizontal of [true, false]) {
      const A = horizontal ? H : W, B = horizontal ? W : H;
      const idx = (a, b) => (horizontal ? a * W + b : b * W + a);
      const keep = new Uint8Array(W * H);
      for (let a = 0; a < A; a++) {
        let s = -1;
        for (let b = 0; b <= B; b++) {
          const on = b < B && ink[idx(a, b)];
          if (on && s < 0) s = b;
          if (!on && s >= 0) { if (b - s >= minRun) for (let k = s; k < b; k++) keep[idx(a, k)] = 1; s = -1; }
        }
      }
      // 연결 요소
      const seen = new Uint8Array(W * H);
      const stack = [];
      for (let i = 0; i < W * H; i++) {
        if (!keep[i] || seen[i]) continue;
        let x0 = W, x1 = -1, y0 = H, y1 = -1, n = 0, lumSum = 0;
        stack.push(i); seen[i] = 1;
        while (stack.length) {
          const j = stack.pop(), x = j % W, y = (j - x) / W;
          n++; lumSum += px[j * 4];
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
          for (const k of [j - 1, j + 1, j - W, j + W]) {
            if (k < 0 || k >= W * H || seen[k] || !keep[k]) continue;
            if ((k === j - 1 && x === 0) || (k === j + 1 && x === W - 1)) continue;
            seen[k] = 1; stack.push(k);
          }
        }
        const len = horizontal ? x1 - x0 + 1 : y1 - y0 + 1, thick = horizontal ? y1 - y0 + 1 : x1 - x0 + 1;
        if (len < minRun || thick > maxThick || thick < minThick || n < len * 0.8) continue;   // 얇은 선(계단 줄무늬·화살표)은 벽이 아니다
        const cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2;
        if (inStair(cx, cy)) continue;
        const lum = lumSum / n;
        found.push(horizontal ? { a: { x: x0, y: cy }, b: { x: x1 + 1, y: cy }, thick, lum, len } : { a: { x: cx, y: y0 }, b: { x: cx, y: y1 + 1 }, thick, lum, len });
      }
    }
    // 벽이 회색으로 그려진 평면도에서 새까만 선은 계단 그림 테두리다 → 버린다
    const total = found.reduce((t, g) => t + g.len, 0) || 1;
    const grayShare = found.filter((g) => g.lum > 80).reduce((t, g) => t + g.len, 0) / total;
    if (grayShare > 0.6) for (let i = found.length - 1; i >= 0; i--) if (found[i].lum < 50) found.splice(i, 1);
    const mpp = mPerPx();
    for (const g of found) {
      const a = toPct(g.a.x, g.a.y), b = toPct(g.b.x, g.b.y);
      const horiz = g.a.y === g.b.y;
      const t = Math.max(0.1, Math.min(0.4, g.thick * (horiz ? mpp.y : mpp.x)));
      f.walls.push({ id: null, _k: keySeq++, x1: a.x, y1: a.y, x2: b.x, y2: b.y, thicknessM: Math.round(t * 100) / 100, heightM: null, wallType: 'INTERIOR' });
    }
    return found.length;
  }
  /**
   * 평면도의 파란 문 기호(문짝·호)를 읽어, 바로 옆 벽에 그 폭만큼 문을 낸다.
   * 벽이 문 자리까지 끊기지 않고 그려진 평면도도 있어서 틈만으로는 문을 다 찾지 못한다.
   */
  function detectDoorSymbols() {
    const img = state.img.el;
    const W = img.naturalWidth, H = img.naturalHeight;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, W, H).data;
    const blue = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) { const r = px[i * 4], b = px[i * 4 + 2]; if (b - r > 35 && b > 110) blue[i] = 1; }
    const seen = new Uint8Array(W * H), stack = [], boxes = [];
    for (let i = 0; i < W * H; i++) {
      if (!blue[i] || seen[i]) continue;
      let x0 = W, x1 = -1, y0 = H, y1 = -1, n = 0;
      stack.push(i); seen[i] = 1;
      while (stack.length) {
        const j = stack.pop(), x = j % W, y = (j - x) / W; n++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {   // 끊긴 호도 한 덩어리로
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const k = yy * W + xx; if (!seen[k] && blue[k]) { seen[k] = 1; stack.push(k); }
        }
      }
      if (n >= 20 && Math.max(x1 - x0, y1 - y0) >= 15) boxes.push({ x0, x1, y0, y1 });   // 문짝은 2 px 굵기의 긴 선일 수도 있다
    }
    // 맞닿은 문짝(양여닫이)은 하나로
    for (let merged = true; merged;) {
      merged = false;
      for (let i = 0; i < boxes.length && !merged; i++) for (let j = i + 1; j < boxes.length && !merged; j++) {
        const a = boxes[i], b = boxes[j];
        if (a.x0 <= b.x1 + 6 && b.x0 <= a.x1 + 6 && a.y0 <= b.y1 + 6 && b.y0 <= a.y1 + 6) {
          boxes[i] = { x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) };
          boxes.splice(j, 1); merged = true;
        }
      }
    }
    const f = curFloor(), mpp = mPerPx();
    let made = 0;
    for (const bx of boxes) {
      let best = null;
      for (const w of f.walls) {
        const a = toPx(w.x1, w.y1), b = toPx(w.x2, w.y2);
        const horiz = Math.abs(a.y - b.y) < 0.5, vert = Math.abs(a.x - b.x) < 0.5;
        if (!horiz && !vert) continue;
        let d, lo, hi;
        if (horiz) { const Y = a.y; d = Y >= bx.y0 && Y <= bx.y1 ? 0 : Math.min(Math.abs(Y - bx.y0), Math.abs(Y - bx.y1)); lo = Math.max(bx.x0, Math.min(a.x, b.x)); hi = Math.min(bx.x1, Math.max(a.x, b.x)); }
        else { const X = a.x; d = X >= bx.x0 && X <= bx.x1 ? 0 : Math.min(Math.abs(X - bx.x0), Math.abs(X - bx.x1)); lo = Math.max(bx.y0, Math.min(a.y, b.y)); hi = Math.min(bx.y1, Math.max(a.y, b.y)); }
        if (hi - lo < 8 || d > 14) continue;
        // 벽과 나란한 쪽 폭: 가로벽이면 기호의 가로 폭
        const span = horiz ? bx.x1 - bx.x0 : bx.y1 - bx.y0;
        if (!best || d < best.d) best = { d, horiz, c: horiz ? { x: (bx.x0 + bx.x1) / 2, y: a.y } : { x: a.x, y: (bx.y0 + bx.y1) / 2 }, span };
      }
      if (!best) continue;
      const widthM = Math.max(0.7, Math.min(2.4, best.span * (best.horiz ? mpp.x : mpp.y)));
      // 같은 벽 줄에서 이미 있는 문(틈에서 찾은 문 포함)과 겹치면 건너뛴다
      const halfNew = widthM / (best.horiz ? mpp.x : mpp.y) / 2;
      if (f.doors.some((d) => {
        const q = toPx(d.x, d.y), halfOld = num(d.widthM, 0.9) / (best.horiz ? mpp.x : mpp.y) / 2;
        const off = best.horiz ? Math.abs(q.y - best.c.y) : Math.abs(q.x - best.c.x);
        const along = best.horiz ? Math.abs(q.x - best.c.x) : Math.abs(q.y - best.c.y);
        return off < 6 && along < halfOld + halfNew;
      })) continue;
      addDoor(f, toPct(best.c.x, best.c.y), best.horiz ? 0 : 90, widthM);
      made++;
    }
    return made;
  }

  /**
   * 벽에 붙은 지그재그 문 기호(복지관 평면도처럼 검은 선으로 벽 위에 그린 문)를 찾는다.
   * 벽을 따라가며 벽 바로 바깥(반 두께 + 3~14 px)에 잉크가 튀어나온 구간을 모은다.
   * 28 px 넘게 이어지면 다른 벽과 만나는 자리이므로 빼고, 12~70 px 길이만 문으로 본다.
   */
  function detectDoorBumps() {
    const img = state.img.el;
    const W = img.naturalWidth, H = img.naturalHeight;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, W, H).data;
    const ink = (x, y) => {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= W || y >= H) return false;
      const i = (y * W + x) * 4, r = px[i], g = px[i + 1], b = px[i + 2];
      return Math.max(r, g, b) - Math.min(r, g, b) < 45 && 0.299 * r + 0.587 * g + 0.114 * b < 175;
    };
    const f = curFloor(), mpp = mPerPx();
    let made = 0;
    for (const w of [...f.walls]) {
      const a = toPx(w.x1, w.y1), b = toPx(w.x2, w.y2);
      const horiz = Math.abs(a.y - b.y) < 0.5, vert = Math.abs(a.x - b.x) < 0.5;
      if (!horiz && !vert) continue;
      const half = num(w.thicknessM, 0.2) / (horiz ? mpp.y : mpp.x) / 2;
      const s0 = horiz ? Math.min(a.x, b.x) : Math.min(a.y, b.y), s1 = horiz ? Math.max(a.x, b.x) : Math.max(a.y, b.y);
      const line = horiz ? a.y : a.x;
      const at = (s, off) => (horiz ? ink(s, line + off) : ink(line + off, s));
      for (const side of [-1, 1]) {
        let runStart = -1, lastHit = -99;
        const flush = (end) => {
          if (runStart < 0) return;
          const len = end - runStart;
          runStart = -1;
          if (len < 12 || len > 70) return;
          const c = (runStart0 + end) / 2;
          const center = horiz ? { x: c, y: line } : { x: line, y: c };
          const widthM = Math.max(0.8, Math.min(2.0, len * (horiz ? mpp.x : mpp.y)));
          const halfNew = len / 2;
          if (f.doors.some((d) => {
            const q = toPx(d.x, d.y), halfOld = num(d.widthM, 0.9) / (horiz ? mpp.x : mpp.y) / 2;
            const off = horiz ? Math.abs(q.y - line) : Math.abs(q.x - line);
            const along = horiz ? Math.abs(q.x - c) : Math.abs(q.y - c);
            return off < 6 && along < halfOld + halfNew;
          })) return;
          addDoor(f, toPct(center.x, center.y), horiz ? 0 : 90, widthM);
          made++;
        };
        let runStart0 = -1;
        for (let s = Math.ceil(s0) + 4; s <= s1 - 4; s++) {
          let near = false;
          for (let d = Math.ceil(half) + 3; d <= half + 14 && !near; d++) near = at(s, side * d);
          const far = at(s, side * (half + 28)) && at(s, side * (half + 20));
          const hit = near && !far;
          if (hit) { if (runStart < 0) { runStart = s; runStart0 = s; } lastHit = s; }
          else if (runStart >= 0 && s - lastHit > 3) flush(lastHit);
        }
        flush(lastHit);
      }
    }
    return made;
  }

  /** 이 층의 벽·문(문에 딸린 통로 점 포함)을 모두 지운다 — 평면도에서 다시 그리기 전에 */
  function clearWallsAndDoors() {
    const f = curFloor();
    const doorNodes = f.nodes.filter((n) => n._door || n.nodeType === 'DOOR');
    const ids = new Set(doorNodes.map((n) => String(n.id)));
    f.nodes = f.nodes.filter((n) => !doorNodes.includes(n));
    state.model.edges = state.model.edges.filter((e) => !ids.has(String(e.fromNodeId)) && !ids.has(String(e.toNodeId)));
    f.walls = []; f.doors = [];
  }
  /** 가장 바깥 벽은 외벽으로 */
  function markExterior() {
    const f = curFloor();
    if (!f.walls.length) return;
    const xs = f.walls.flatMap((w) => [w.x1, w.x2]), ys = f.walls.flatMap((w) => [w.y1, w.y2]);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const near = (v, t) => Math.abs(v - t) < 1.2;
    for (const w of f.walls) {
      const horiz = Math.abs(w.y1 - w.y2) < 0.01, vert = Math.abs(w.x1 - w.x2) < 0.01;
      if ((horiz && (near(w.y1, minY) || near(w.y1, maxY))) || (vert && (near(w.x1, minX) || near(w.x1, maxX)))) w.wallType = 'EXTERIOR';
    }
  }

  // ───────────── 벽 정리 (끊긴 선 잇기 · 모서리 맞추기 · 문 자리 → 문) ─────────────
  /**
   * 1) 거의 가로·세로인 벽은 똑바로 편다.
   * 2) 한 줄 위에서 조금 끊긴 벽은 잇는다. 문 폭(0.6~2.2 m)만큼 빈 곳은 이어 붙이고 그 자리에 문을 만든다.
   * 3) 끝이 다른 벽 바로 앞에서 끊긴 곳(T·ㄱ자 모서리)은 그 벽 중심선까지 늘인다.
   * 4) 너무 짧은 조각은 지운다.
   */
  function cleanupWalls() {
    const f = curFloor();
    const mpp = mPerPx(), avg = (mpp.x + mpp.y) / 2;
    const tol = Math.max(6, Math.max(state.img.w, state.img.h) * 0.012);   // px
    let walls = f.walls.map((w) => ({ w, a: toPx(w.x1, w.y1), b: toPx(w.x2, w.y2) }));
    // 1) 똑바로
    for (const s of walls) {
      const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
      if (Math.abs(dy) <= Math.abs(dx) * 0.06) { const y = (s.a.y + s.b.y) / 2; s.a.y = s.b.y = y; s.dir = 'H'; }
      else if (Math.abs(dx) <= Math.abs(dy) * 0.06) { const x = (s.a.x + s.b.x) / 2; s.a.x = s.b.x = x; s.dir = 'V'; }
      else s.dir = 'D';
      if (s.dir === 'H' && s.a.x > s.b.x) [s.a, s.b] = [s.b, s.a];
      if (s.dir === 'V' && s.a.y > s.b.y) [s.a, s.b] = [s.b, s.a];
    }
    let doorsMade = 0;
    // 2) 같은 줄 잇기
    const mergeLines = () => {
      for (const dir of ['H', 'V']) {
        const key = dir === 'H' ? 'y' : 'x', along = dir === 'H' ? 'x' : 'y';
        const list = walls.filter((s) => s.dir === dir).sort((p, q) => p.a[key] - q.a[key] || p.a[along] - q.a[along]);
        const used = new Set();
        for (let i = 0; i < list.length; i++) {
          if (used.has(list[i])) continue;
          const group = [list[i]];
          for (let j = i + 1; j < list.length; j++) if (!used.has(list[j]) && Math.abs(list[j].a[key] - list[i].a[key]) <= tol * 0.5) group.push(list[j]);
          group.sort((p, q) => p.a[along] - q.a[along]);
          let cur = group[0];
          for (let k = 1; k < group.length; k++) {
            const nx = group[k];
            const gapPx = nx.a[along] - cur.b[along];
            const gapM = gapPx * (dir === 'H' ? mpp.x : mpp.y);
            if (gapPx <= tol || (gapM >= 0.5 && gapM <= 2.2)) {
              if (gapPx > tol) {
                const c = dir === 'H' ? { x: cur.b.x + gapPx / 2, y: cur.a.y } : { x: cur.a.x, y: cur.b.y + gapPx / 2 };
                const cp = toPct(c.x, c.y);
                if (!f.doors.some((d) => Math.hypot(toPx(d.x, d.y).x - c.x, toPx(d.x, d.y).y - c.y) < tol)) { addDoor(f, cp, dir === 'H' ? 0 : 90, gapM); doorsMade++; }
              }
              cur.b[along] = Math.max(cur.b[along], nx.b[along]);
              cur.w.thicknessM = Math.max(num(cur.w.thicknessM, 0.2), num(nx.w.thicknessM, 0.2));
              used.add(nx); nx.dead = true;
            } else cur = nx;
          }
        }
      }
      walls = walls.filter((s) => !s.dead);
    };
    mergeLines();
    // 3) 모서리 맞추기
    const extend = () => {
      for (const s of walls) {
        if (s.dir === 'D') continue;
        const other = s.dir === 'H' ? 'V' : 'H';
        for (const endName of ['a', 'b']) {
          const e = s[endName];
          let best = null, bd = tol * 1.6;
          for (const t of walls) {
            if (t === s || t.dir !== other) continue;
            if (s.dir === 'H') {
              if (e.y < t.a.y - tol || e.y > t.b.y + tol) continue;
              const d = Math.abs(t.a.x - e.x); if (d < bd) { bd = d; best = { x: t.a.x }; }
            } else {
              if (e.x < t.a.x - tol || e.x > t.b.x + tol) continue;
              const d = Math.abs(t.a.y - e.y); if (d < bd) { bd = d; best = { y: t.a.y }; }
            }
          }
          if (best) Object.assign(e, best);
        }
      }
    };
    extend();
    mergeLines();
    // 4) 짧은 조각 지우기
    const before = f.walls.length;
    walls = walls.filter((s) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) >= tol * 0.8);
    f.walls = walls.map((s) => { const a = toPct(s.a.x, s.a.y), b = toPct(s.b.x, s.b.y); return Object.assign(s.w, { x1: a.x, y1: a.y, x2: b.x, y2: b.y }); });
    return { before, after: f.walls.length, doorsMade };
  }

  // ───────────── 저장 ─────────────
  async function save() {
    if (!state.canEdit) return alert('편집 권한이 없습니다.');
    const strip = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k.startsWith('_') ? undefined : v)));
    const body = strip({ buildingId: state.building.buildingId, buildingName: state.building.buildingName, floors: state.model.floors, stairs: state.model.stairs, edges: state.model.edges });
    $('btnSave').disabled = true;
    updateStatus('저장 중…');
    try {
      const saved = await api(`/fire-api/nav/buildings/${state.building.buildingId}/model`, { method: 'PUT', body });
      state.model = keyAll(saved);
      state.history = []; state.dirty = false; state.selection = [];
      render(); renderProps(); renderTabs();
      updateStatus(`저장했습니다 (${new Date().toLocaleTimeString('ko-KR')})`);
    } catch (e) {
      updateStatus('저장 실패');
      alert(e.message);
    } finally {
      $('btnSave').disabled = false;
    }
  }

  // ───────────── 버튼 · 키 ─────────────
  const hints = {
    select: '누르면 선택 · Shift/Ctrl 로 더하기·빼기 · 빈 곳을 끌면 네모 안의 항목을 한꺼번에 선택 (움직이지 않습니다). 휠 확대, Space·Alt+끌기 화면 이동.',
    move: '선택한 항목을 끌어 옮깁니다(다른 항목과 줄이 맞으면 붙음, Shift 면 끔). 하나만 선택하면 □ 손잡이로 길이·두께·폭을 바꿉니다. 빈 곳을 끌면 화면 이동.',
    wall: '클릭으로 벽을 잇습니다. 끝점·가로세로·다른 항목 줄에 붙습니다(Shift 해제). 더블클릭·오른쪽 클릭·Esc 로 끝.',
    door: '벽 위를 클릭하면 그 자리에 문이 생기고 통로 점도 함께 생깁니다. 출입구는 오른쪽에서 "건물 출입구"를 예로.',
    room: '방 모서리를 차례로 클릭하고 첫 점을 다시 누르거나 더블클릭하면 닫힙니다. 이름이 목적지 검색어가 됩니다.',
    stair: '첫 단 가운데를 클릭하고, 오르는 방향으로 한 줄 끝(중간 참 앞)을 클릭하세요. 방향은 15° 단위로 붙습니다.',
    path: '복도 가운데를 따라 클릭해 통로를 잇습니다. 기존 점(문·계단 끝)을 누르면 거기에 연결됩니다. Esc 로 끊기.',
  };
  function setTool(t) {
    finishChains();
    state.tool = t;
    document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === t));
    $('hint').textContent = hints[t];
    svg.style.cursor = t === 'select' ? 'default' : t === 'move' ? 'grab' : 'crosshair';
    render();
  }
  document.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
  $('floorTabs').addEventListener('click', (ev) => { const id = ev.target.closest('[data-floor]')?.dataset.floor; if (id) selectFloor(id); });
  $('buildingSel').addEventListener('change', () => { const b = state.planBuildings.find((x) => String(x.buildingId) === $('buildingSel').value); if (b) loadBuilding(b); });
  $('stairList').addEventListener('click', async (ev) => {
    const k = ev.target.closest('[data-stair]')?.dataset.stair;
    const s = state.model.stairs.find((x) => String(x._k) === k);
    if (!s) return;
    if (String(s.lowerFloorId) !== String(state.floorId)) await selectFloor(s.lowerFloorId);
    setSelection([{ kind: 'stair', item: s }]);
    render();
  });
  $('btnUndo').addEventListener('click', undo);
  $('btnSave').addEventListener('click', save);
  $('btnDelete').addEventListener('click', deleteSelected);
  /** 평면도에서 벽 다시 그리기: 지우기 → 읽기 → 정리(잇기·모서리·문) → 외벽 표시 */
  function redrawFromPlan() {
    clearWallsAndDoors();
    const n = draftWalls();
    const r = cleanupWalls();
    const symbols = detectDoorSymbols();
    const bumps = detectDoorBumps();
    markExterior();
    return { lines: n, walls: r.after, doors: r.doorsMade + symbols + bumps, gapDoors: r.doorsMade, symbolDoors: symbols, bumpDoors: bumps };
  }
  $('btnDraft').addEventListener('click', () => {
    if (!state.canEdit) return alert('편집 권한이 없습니다.');
    const f = curFloor();
    if ((f.walls.length || f.doors.length) && !confirm(`이 층의 벽 ${f.walls.length}개·문 ${f.doors.length}개를 지우고 평면도에서 다시 읽을까요? (방·계단·통로는 그대로, [되돌리기] 가능)`)) return;
    pushHistory();
    const r = redrawFromPlan();
    if (!r.lines) { undo(); return alert('평면도에서 벽으로 볼 만한 선을 찾지 못했습니다.'); }
    setSelection([]);
    render();
    alert(`평면도에서 선 ${r.lines}개를 읽어 벽 ${r.walls}개, 문 ${r.doors}개로 정리했습니다. 틀린 곳은 선택·이동 도구로 고치세요.`);
  });
  $('btnCleanup').addEventListener('click', () => {
    if (!state.canEdit) return alert('편집 권한이 없습니다.');
    pushHistory();
    const r = cleanupWalls();
    setSelection([]);
    render();
    alert(`벽 정리: ${r.before}개 → ${r.after}개, 문 자리 ${r.doorsMade}곳을 문으로 바꿨습니다. 마음에 들지 않으면 [되돌리기].`);
  });
  $('btnFit').addEventListener('click', () => { fit(); render(); });
  $('optPlan').addEventListener('change', render);
  $('optExt').addEventListener('change', render);
  window.addEventListener('keydown', (ev) => {
    if (ev.target.matches('input, select, textarea')) return;
    if (ev.code === 'Space') { spaceDown = true; ev.preventDefault(); return; }
    if (ev.key === 'Escape') { finishChains(); setSelection([]); render(); }
    else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); deleteSelected(); }
    else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); undo(); }
    else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') { ev.preventDefault(); save(); }
    else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'a') { ev.preventDefault(); setSelection(itemsInBox(-1e6, -1e6, 1e6, 1e6)); render(); }
    else if (ev.key === 'Enter' && state.tool === 'room' && state.roomDraft.length >= 3) closeRoom();
    else if (!ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      const map = { v: 'select', m: 'move', w: 'wall', d: 'door', r: 'room', s: 'stair', p: 'path' };
      if (map[ev.key.toLowerCase()]) setTool(map[ev.key.toLowerCase()]);
    }
  });
  window.addEventListener('keyup', (ev) => { if (ev.code === 'Space') spaceDown = false; });
  window.addEventListener('beforeunload', (ev) => { if (state.dirty) { ev.preventDefault(); ev.returnValue = ''; } });
  new ResizeObserver(() => { if (state.model) render(); }).observe(svg);

  // 자동 점검용
  window.__navEditor = { state, cleanupWalls, draftWalls, redrawFromPlan, save, selectFloor };

  // ───────────── 시작 ─────────────
  (async function init() {
    try {
      const [perm, bf, exts] = await Promise.all([
        api('/common-api/codes/lookup/FIRE_PERM').catch(() => []),
        api('/fire-api/maps/building-floors'),
        apiList('/fire-api/extinguishers?size=3000&page=0').catch(() => []),
      ]);
      const me = String(currentUser?.loginId || '').trim().toLowerCase();
      state.canEdit = Array.isArray(perm) && perm.some((r) => String(r.code || '').trim().toLowerCase() === me);
      state.exts = exts.filter((x) => x.active !== false);
      state.planBuildings = (bf || []).filter((b) => b.floors?.length && !normalize(b.buildingName).includes('옥외'));
      $('buildingSel').innerHTML = state.planBuildings.map((b) => `<option value="${b.buildingId}">${esc(b.buildingName)}</option>`).join('');
      if (!state.canEdit) { $('btnSave').disabled = true; $('btnSave').title = '편집 권한(FIRE_PERM)이 없습니다'; }
      setTool('select');
      const want = state.planBuildings.find((b) => normalize(b.buildingName) === normalize(qs.get('buildingName')))
        || state.planBuildings.find((b) => normalize(b.buildingName) === '복지관') || state.planBuildings[0];
      $('buildingSel').value = String(want.buildingId);
      await loadBuilding(want);
    } catch (e) {
      console.error(e);
      updateStatus('불러오지 못했습니다');
      alert(e.message);
    }
  })();
})();
