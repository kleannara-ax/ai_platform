/* =========================================================================
 * 길 안내 모델 편집기 (maps/nav-editor.html)
 *
 * 평면도 위에 벽·문·방·계단·통로를 그려 /fire-api/nav/buildings/{id}/model 로 저장한다.
 * 좌표는 소화기와 같은 "평면도 기준 %". 화면에서는 평면도 이미지 픽셀로 그리고 저장할 때 % 로 바꾼다.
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
    planBuildings: [],       // /fire-api/maps/building-floors
    building: null,          // { buildingId, buildingName, floors:[{floorId, floorName}] }
    model: null,             // NavModel.Building (편집 중)
    floorId: null,           // 지금 그리는 층 (층 마스터 ID)
    tool: 'select',
    sel: null,               // { kind, item }
    chain: null,             // 벽 그리기 직전 점 (px)
    roomDraft: [],
    stairStart: null,
    pathLast: null,          // 통로 도구 직전 점 node
    drag: null,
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
    for (const f of model.floors) {
      for (const k of ['walls', 'rooms', 'doors', 'nodes']) { f[k] = f[k] || []; for (const it of f[k]) it._k = keySeq++; }
    }
    model.stairs = model.stairs || [];
    model.edges = model.edges || [];
    for (const s of model.stairs) s._k = keySeq++;
    for (const e of model.edges) e._k = keySeq++;
    return model;
  }
  function pushHistory() {
    state.history.push(JSON.stringify(state.model));
    if (state.history.length > 60) state.history.shift();
    state.dirty = true;
    updateStatus();
  }
  function undo() {
    const snap = state.history.pop();
    if (!snap) return;
    state.model = JSON.parse(snap);
    state.sel = null; state.chain = null; state.roomDraft = []; state.stairStart = null; state.pathLast = null;
    render(); renderProps();
  }
  function updateStatus(text) {
    const el = $('status');
    el.textContent = text || (state.dirty ? '저장하지 않은 변경이 있습니다' : '저장됨');
    el.classList.toggle('dirty', !text && state.dirty);
  }

  // px ↔ %
  const toPct = (px, py) => ({ x: round4((px / state.img.w) * 100), y: round4((py / state.img.h) * 100) });
  const toPx = (x, y) => ({ x: (num(x) / 100) * state.img.w, y: (num(y) / 100) * state.img.h });
  const mPerPx = () => { const f = curFloor(); return { x: num(f?.widthM, 20) / state.img.w, y: num(f?.depthM, 12) / state.img.h }; };

  /** 층 모델이 없으면 기본값으로 만든다 (평면도 경로는 floor-data 로 채운다) */
  async function ensureFloor(floorId) {
    let f = floorByFloorId(floorId);
    if (f) return f;
    const pf = state.building.floors.find((x) => String(x.floorId) === String(floorId));
    const data = await api(`/fire-api/maps/floor-data?buildingId=${state.building.buildingId}&floorId=${floorId}`);
    const order = floorOrder(pf?.floorName);
    f = {
      navFloorId: null, floorId: Number(floorId), floorName: pf?.floorName || '', planImagePath: data?.planImagePath || '',
      widthM: 20, depthM: 12, floorHeightM: 4, elevationM: order === -1 ? -4 : Math.max(0, order - 1) * 4,
      siteXM: 0, siteZM: 0, siteRotationDeg: 0, note: null, walls: [], rooms: [], doors: [], nodes: [],
    };
    // 세로 기본값은 평면도 비율로
    const img = await loadImage(f.planImagePath).catch(() => null);
    if (img) f.depthM = Math.round((20 * img.naturalHeight / img.naturalWidth) * 10) / 10;
    state.model.floors.push(f);
    return f;
  }
  function loadImage(src) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(src)); i.src = src; });
  }

  // ───────────── 불러오기 ─────────────
  async function loadBuilding(b) {
    if (state.dirty && !confirm('저장하지 않은 변경이 있습니다. 버리고 다른 건물로 갈까요?')) { $('buildingSel').value = String(state.building.buildingId); return; }
    state.building = b;
    updateStatus('불러오는 중…');
    state.model = keyAll(await api(`/fire-api/nav/buildings/${b.buildingId}/model`));
    state.history = []; state.dirty = false; state.sel = null;
    const floors = [...b.floors].sort((x, y) => floorOrder(x.floorName) - floorOrder(y.floorName));
    const want = qs.get('floorName') ? floors.find((f) => normalize(f.floorName) === normalize(qs.get('floorName'))) : null;
    await selectFloor((want || floors.find((f) => floorOrder(f.floorName) === 1) || floors[0]).floorId);
    $('btn3d').href = `/maps/floor-3d.html?${new URLSearchParams({ buildingName: b.buildingName })}`;
    updateStatus();
  }

  async function selectFloor(floorId) {
    state.floorId = Number(floorId);
    const hadModel = !!floorByFloorId(floorId);
    const f = await ensureFloor(floorId);
    if (!hadModel) state.dirty = state.dirty || false;
    const img = await loadImage(f.planImagePath);
    state.img = { w: img.naturalWidth, h: img.naturalHeight, href: f.planImagePath, el: img };
    state.sel = null; state.chain = null; state.roomDraft = []; state.stairStart = null; state.pathLast = null;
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
  const isSel = (kind, item) => state.sel && state.sel.kind === kind && state.sel.item === item;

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
      const t = el('text', { x: c.x, y: c.y, class: 'room-label', 'font-size': 14 / v.s }, g);
      t.textContent = r.roomName;
    }
    for (const w of f.walls) {
      const a = toPx(w.x1, w.y1), b = toPx(w.x2, w.y2);
      el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: `wall ${w.wallType || 'INTERIOR'}${isSel('wall', w) ? ' sel' : ''}`, 'stroke-width': Math.max(px(num(w.thicknessM, 0.2)), 2 / v.s) }, g);
    }
    for (const d of f.doors) {
      const c = toPx(d.x, d.y);
      const half = px(num(d.widthM, 0.9)) / 2;
      const a = (num(d.angleDeg) * Math.PI) / 180;
      el('line', { x1: c.x - Math.cos(a) * half, y1: c.y - Math.sin(a) * half, x2: c.x + Math.cos(a) * half, y2: c.y + Math.sin(a) * half,
        class: `door${d.entrance ? ' entrance' : ''}${isSel('door', d) ? ' sel' : ''}`, 'stroke-width': 6 / v.s }, g);
    }
    // 계단 (아래층이 이 층인 계단은 모양, 위층이 이 층인 계단은 도착 표시)
    for (const s of state.model.stairs) {
      const lower = floorByFloorId(s.lowerFloorId), upper = floorByFloorId(s.upperFloorId);
      if (!lower) continue;
      if (String(s.lowerFloorId) === String(state.floorId)) {
        const lay = G.stairLayout(s, lower, upper);
        const poly = lay.footprint.map((p) => { const q = G.mToPct(lower, p.x, p.z); const r = toPx(q.x, q.y); return `${r.x},${r.y}`; }).join(' ');
        el('polygon', { points: poly, class: `stair${isSel('stair', s) ? ' sel' : ''}`, 'stroke-width': 2 / v.s }, g);
        for (const st of lay.steps) {
          const half = st.across / 2;
          const nx = -Math.sin(st.angle), nz = Math.cos(st.angle);
          const e1 = G.mToPct(lower, st.x - Math.cos(st.angle) * st.along / 2 + nx * half, st.z - Math.sin(st.angle) * st.along / 2 + nz * half);
          const e2 = G.mToPct(lower, st.x - Math.cos(st.angle) * st.along / 2 - nx * half, st.z - Math.sin(st.angle) * st.along / 2 - nz * half);
          const p1 = toPx(e1.x, e1.y), p2 = toPx(e2.x, e2.y);
          el('line', { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, class: 'stair-step', 'stroke-width': 1 / v.s }, g);
        }
        const st0 = toPx(s.startX, s.startY);
        el('circle', { cx: st0.x, cy: st0.y, r: 6 / v.s, fill: '#f59e0b', stroke: '#fff', 'stroke-width': 1.5 / v.s }, g);
        const t = el('text', { x: st0.x, y: st0.y - 10 / v.s, class: 'room-label', 'font-size': 12 / v.s, style: 'fill:#b45309' }, g);
        t.textContent = `${s.stairName || '계단'} ↑ ${upper?.floorName || '?'}`;
      } else if (String(s.upperFloorId) === String(state.floorId) && lower && upper) {
        const lay = G.stairLayout(s, lower, upper);
        const poly = lay.footprint.map((p) => { const q = G.mToPct(upper, p.x, p.z); const r = toPx(q.x, q.y); return `${r.x},${r.y}`; }).join(' ');
        el('polygon', { points: poly, fill: 'rgba(245,158,11,.06)', stroke: '#f59e0b', 'stroke-dasharray': `${6 / v.s} ${4 / v.s}`, 'stroke-width': 1.5 / v.s }, g);
      }
    }
    // 통로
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
      if (n.nodeName) { const t = el('text', { x: p.x, y: p.y - 9 / v.s, class: 'room-label', 'font-size': 11 / v.s, style: 'fill:#c2410c' }, g); t.textContent = n.nodeName; }
    }
    if ($('optExt').checked) {
      for (const e of state.exts) {
        if (String(e.buildingId) !== String(state.building.buildingId) || String(e.floorId) !== String(state.floorId) || e.x == null) continue;
        const p = toPx(e.x, e.y);
        el('circle', { cx: p.x, cy: p.y, r: 5 / v.s, class: 'ext', 'stroke-width': 1.5 / v.s }, g);
      }
    }
    // 그리는 중인 선
    if (state.hover) {
      const hp = state.hover;
      if (state.tool === 'wall' && state.chain) el('line', { x1: state.chain.x, y1: state.chain.y, x2: hp.x, y2: hp.y, class: 'rubber', 'stroke-width': 2 / v.s }, g);
      if (state.tool === 'room' && state.roomDraft.length) {
        const pts = [...state.roomDraft, hp].map((p) => `${p.x},${p.y}`).join(' ');
        el('polyline', { points: pts, class: 'rubber', 'stroke-width': 2 / v.s }, g);
      }
      if (state.tool === 'stair' && state.stairStart) el('line', { x1: state.stairStart.x, y1: state.stairStart.y, x2: hp.x, y2: hp.y, class: 'rubber', 'stroke-width': 3 / v.s }, g);
      if (state.tool === 'path' && state.pathLast) { const p = toPx(state.pathLast.x, state.pathLast.y); el('line', { x1: p.x, y1: p.y, x2: hp.x, y2: hp.y, class: 'rubber', 'stroke-width': 2 / v.s }, g); }
      if (hp.snapped) el('circle', { cx: hp.x, cy: hp.y, r: 7 / v.s, fill: 'none', stroke: '#f43f5e', 'stroke-width': 2 / v.s }, g);
    }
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
    $('summary').innerHTML = `벽 ${f.walls.length} · 문 ${f.doors.length} (출입구 ${f.doors.filter((d) => d.entrance).length}) · 방 ${f.rooms.length} · 통로 점 ${f.nodes.length} · 계단 ${stairs.length}`;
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

  function renderProps() {
    const card = $('selCard');
    if (!state.sel) { card.hidden = true; return; }
    card.hidden = false;
    const { kind, item } = state.sel;
    let html = '';
    if (kind === 'wall') {
      $('selTitle').textContent = '벽';
      html = field('종류', selectOf('wallType', item.wallType, [['EXTERIOR', '외벽'], ['INTERIOR', '내벽'], ['GLASS', '유리'], ['RAILING', '난간']]))
        + field('두께(m)', inputNum('thicknessM', item.thicknessM)) + field('높이(m)', inputNum('heightM', item.heightM))
        + `<p class="note">높이를 비우면 층고를 씁니다. 길이 ${wallLength(item).toFixed(2)} m</p>`;
    } else if (kind === 'door') {
      $('selTitle').textContent = '문';
      html = field('종류', selectOf('doorType', item.doorType, [['SINGLE', '외여닫이'], ['DOUBLE', '양여닫이'], ['OPENING', '문 없는 통로'], ['EMERGENCY', '비상구']]))
        + field('폭(m)', inputNum('widthM', item.widthM)) + field('건물 출입구', selectOf('entrance', item.entrance ? '1' : '', [['', '아니오'], ['1', '예 (출발점 목록)']]))
        + field('출입구 이름', inputText('entranceName', item.entranceName));
    } else if (kind === 'room') {
      $('selTitle').textContent = '방';
      html = field('이름', inputText('roomName', item.roomName))
        + field('종류', selectOf('roomType', item.roomType, [['ROOM', '실'], ['CORRIDOR', '복도'], ['TOILET', '화장실'], ['STAIR', '계단실'], ['MACHINE', '기계실'], ['OUTDOOR', '실외 구역']]))
        + field('목적지 검색', selectOf('searchable', item.searchable === false ? '' : '1', [['1', '예'], ['', '아니오']]));
    } else if (kind === 'node') {
      $('selTitle').textContent = '통로 점';
      html = field('종류', selectOf('nodeType', item.nodeType, [['PATH', '통로'], ['DOOR', '문'], ['STAIR', '계단 끝'], ['ENTRANCE', '건물 출입구'], ['GATE', '정문·후문']]))
        + field('이름', inputText('nodeName', item.nodeName))
        + `<p class="note">출입구·정문은 이름을 넣으면 길 안내 출발점 목록에 나옵니다.</p>`;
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
        + (lay ? `<p class="note">단 높이 ${(lay.riser * 100).toFixed(1)} cm · 단 너비 ${((num(item.runLengthM) / (item.shape === 'STRAIGHT' ? item.stepCount : Math.ceil(item.stepCount / 2))) * 100).toFixed(1)} cm · 오르는 높이 ${lay.rise.toFixed(2)} m</p>` : '')
        + `<p class="note"><a href="/maps/floor-3d.html?${new URLSearchParams({ buildingName: state.building.buildingName, stair: String(item.id) })}">3D 에서 이 계단 올라가 보기</a> (저장 후)</p>`;
    }
    $('selBody').innerHTML = html;
  }

  $('selBody').addEventListener('change', (ev) => {
    const key = ev.target.dataset.prop;
    if (!key || !state.sel) return;
    pushHistory();
    const item = state.sel.item;
    let v = ev.target.value;
    if (['thicknessM', 'heightM', 'widthM', 'angleDeg', 'flightWidthM', 'runLengthM', 'landingDepthM', 'gapM'].includes(key)) v = v === '' ? null : Number(v);
    if (key === 'stepCount') v = Math.max(2, Math.round(Number(v) || 24));
    if (key === 'entrance' || key === 'searchable') v = v === '1';
    if (key === 'upperFloorId') { v = Number(v); ensureFloor(v).then(() => { syncStairNodes(item); render(); renderProps(); }); }
    item[key] = v;
    if (state.sel.kind === 'stair') syncStairNodes(item);
    if (state.sel.kind === 'door' && key === 'entrance') {
      const node = curFloor().nodes.find((n) => n._door === item._k);
      if (node) { node.nodeType = v ? 'ENTRANCE' : 'DOOR'; node.nodeName = v ? (item.entranceName || '출입구') : null; }
    }
    if (state.sel.kind === 'door' && key === 'entranceName') {
      const node = curFloor().nodes.find((n) => n._door === item._k);
      if (node && item.entrance) node.nodeName = v;
    }
    render(); renderProps();
  });

  function wallLength(w) {
    const a = G.pctToM(curFloor(), w.x1, w.y1), b = G.pctToM(curFloor(), w.x2, w.y2);
    return Math.hypot(b.x - a.x, b.z - a.z);
  }

  // 층 설정
  for (const [id, key] of [['fWidth', 'widthM'], ['fDepth', 'depthM'], ['fHeight', 'floorHeightM'], ['fElev', 'elevationM']]) {
    $(id).addEventListener('change', () => {
      const f = curFloor();
      const v = Number($(id).value);
      if (!Number.isFinite(v)) return;
      pushHistory();
      f[key] = v;
      for (const s of state.model.stairs) syncStairNodes(s);
      render(); renderProps();
    });
  }

  // ───────────── 계단 끝 통로 점 ─────────────
  /** 계단 아래·위 끝 통로 점을 계단 모양에 맞춰 옮기고, 둘을 계단 선으로 잇는다 */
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
    const b = placeNode(lower, 'BOTTOM', lay.bottom);
    const t = placeNode(upper, 'TOP', lay.top);
    if (!state.model.edges.some((e) => (String(e.fromNodeId) === String(b.id) && String(e.toNodeId) === String(t.id)) || (String(e.fromNodeId) === String(t.id) && String(e.toNodeId) === String(b.id)))) {
      state.model.edges.push({ id: null, _k: keySeq++, fromNodeId: b.id, toNodeId: t.id, edgeType: 'STAIR', oneWay: false });
    }
  }

  // ───────────── 마우스 ─────────────
  function worldPoint(ev) {
    const r = svg.getBoundingClientRect();
    return { x: (ev.clientX - r.left - state.view.tx) / state.view.s, y: (ev.clientY - r.top - state.view.ty) / state.view.s };
  }
  /** 끝점에 붙이기 + 가로·세로 맞춤 (Shift 를 누르면 끈다) */
  function snap(p, from, ev) {
    const tol = 10 / state.view.s;
    const f = curFloor();
    let best = null, bd = tol;
    for (const w of f.walls) for (const q of [toPx(w.x1, w.y1), toPx(w.x2, w.y2)]) {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < bd) { bd = d; best = q; }
    }
    if (best) return { x: best.x, y: best.y, snapped: true };
    if (from && !ev.shiftKey) {
      const dx = p.x - from.x, dy = p.y - from.y;
      const ang = Math.abs(Math.atan2(dy, dx) * 180 / Math.PI);
      if (ang < 8 || ang > 172) return { x: p.x, y: from.y };
      if (Math.abs(ang - 90) < 8) return { x: from.x, y: p.y };
    }
    return p;
  }
  function distSeg(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
    const q = { x: a.x + t * dx, y: a.y + t * dy };
    return { d: Math.hypot(p.x - q.x, p.y - q.y), t, q };
  }
  function hitTest(p) {
    const tol = 9 / state.view.s;
    const f = curFloor();
    for (const n of f.nodes) { const q = toPx(n.x, n.y); if (Math.hypot(q.x - p.x, q.y - p.y) < tol) return { kind: 'node', item: n }; }
    for (const d of f.doors) { const q = toPx(d.x, d.y); if (Math.hypot(q.x - p.x, q.y - p.y) < tol * 1.4) return { kind: 'door', item: d }; }
    for (const s of state.model.stairs) {
      if (String(s.lowerFloorId) !== String(state.floorId)) continue;
      const q = toPx(s.startX, s.startY);
      if (Math.hypot(q.x - p.x, q.y - p.y) < tol * 1.4) return { kind: 'stair', item: s };
    }
    for (const w of f.walls) {
      const a = toPx(w.x1, w.y1), b = toPx(w.x2, w.y2);
      if (Math.hypot(a.x - p.x, a.y - p.y) < tol) return { kind: 'wall', item: w, end: 1 };
      if (Math.hypot(b.x - p.x, b.y - p.y) < tol) return { kind: 'wall', item: w, end: 2 };
    }
    for (const w of f.walls) { if (distSeg(p, toPx(w.x1, w.y1), toPx(w.x2, w.y2)).d < tol) return { kind: 'wall', item: w }; }
    for (const s of state.model.stairs) {
      if (String(s.lowerFloorId) !== String(state.floorId)) continue;
      const lower = floorByFloorId(s.lowerFloorId), upper = floorByFloorId(s.upperFloorId);
      const poly = G.stairLayout(s, lower, upper).footprint.map((m) => { const q = G.mToPct(lower, m.x, m.z); return toPx(q.x, q.y); });
      if (inPoly(p, poly)) return { kind: 'stair', item: s };
    }
    for (const r of f.rooms) { if (r.points?.length && inPoly(p, r.points.map((q) => toPx(q.x, q.y)))) return { kind: 'room', item: r }; }
    return null;
  }
  function inPoly(p, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }

  let panning = null;
  svg.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const r = svg.getBoundingClientRect();
    const mx = ev.clientX - r.left, my = ev.clientY - r.top;
    const k = Math.exp(-ev.deltaY * 0.0015);
    const s = Math.min(20, Math.max(0.1, state.view.s * k));
    state.view.tx = mx - (mx - state.view.tx) * (s / state.view.s);
    state.view.ty = my - (my - state.view.ty) * (s / state.view.s);
    state.view.s = s;
    render();
  }, { passive: false });

  svg.addEventListener('contextmenu', (ev) => { ev.preventDefault(); finishChains(); });
  svg.addEventListener('pointerdown', (ev) => {
    svg.setPointerCapture(ev.pointerId);
    const p = worldPoint(ev);
    if (ev.button === 1 || ev.button === 2 || (ev.button === 0 && ev.altKey)) { panning = { x: ev.clientX, y: ev.clientY, tx: state.view.tx, ty: state.view.ty }; return; }
    if (!state.canEdit && state.tool !== 'select') return alert('편집 권한이 없습니다.');
    const tool = state.tool;
    if (tool === 'select') {
      const hit = hitTest(p);
      state.sel = hit ? { kind: hit.kind, item: hit.item } : null;
      if (hit && state.canEdit) state.drag = { hit, start: p, snapshot: JSON.stringify(state.model), moved: false, orig: JSON.parse(JSON.stringify(hit.item)) };
      else if (!hit) panning = { x: ev.clientX, y: ev.clientY, tx: state.view.tx, ty: state.view.ty };
      render(); renderProps();
      return;
    }
    if (tool === 'wall') {
      const sp = snap(p, state.chain, ev);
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
      for (const w of f.walls) {
        const r = distSeg(p, toPx(w.x1, w.y1), toPx(w.x2, w.y2));
        if (!best || r.d < best.d) best = { ...r, w };
      }
      if (!best || best.d > 15 / state.view.s) return alert('문은 벽 위에 놓습니다. 벽 가까이를 클릭하세요.');
      pushHistory();
      const a = toPx(best.w.x1, best.w.y1), b = toPx(best.w.x2, best.w.y2);
      const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      const c = toPct(best.q.x, best.q.y);
      const door = { id: null, _k: keySeq++, x: c.x, y: c.y, widthM: 0.9, angleDeg: Math.round(ang * 100) / 100, doorType: 'SINGLE', entrance: false, entranceName: null };
      f.doors.push(door);
      f.nodes.push({ id: nextTemp(), _k: keySeq++, _door: door._k, x: c.x, y: c.y, nodeType: 'DOOR', nodeName: null, stairId: null, stairEnd: null });
      state.sel = { kind: 'door', item: door };
      render(); renderProps();
      return;
    }
    if (tool === 'room') {
      const first = state.roomDraft[0];
      if (first && state.roomDraft.length >= 3 && Math.hypot(first.x - p.x, first.y - p.y) < 10 / state.view.s) return closeRoom();
      state.roomDraft.push(snap(p, state.roomDraft[state.roomDraft.length - 1], ev));
      if (ev.detail >= 2 && state.roomDraft.length >= 3) return closeRoom();
      render();
      return;
    }
    if (tool === 'stair') {
      if (!state.stairStart) { state.stairStart = p; render(); return; }
      createStair(state.stairStart, p);
      state.stairStart = null;
      return;
    }
    if (tool === 'path') {
      const f = curFloor();
      const tol = 10 / state.view.s;
      let node = f.nodes.find((n) => { const q = toPx(n.x, n.y); return Math.hypot(q.x - p.x, q.y - p.y) < tol; });
      pushHistory();
      if (!node) {
        const sp = state.pathLast ? snap(p, toPx(state.pathLast.x, state.pathLast.y), ev) : p;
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
    if (panning) {
      state.view.tx = panning.tx + (ev.clientX - panning.x);
      state.view.ty = panning.ty + (ev.clientY - panning.y);
      render();
      return;
    }
    if (state.drag) {
      const d = state.drag;
      const dx = p.x - d.start.x, dy = p.y - d.start.y;
      if (!d.moved && Math.hypot(dx, dy) * state.view.s < 3) return;
      if (!d.moved) { state.history.push(d.snapshot); state.dirty = true; updateStatus(); d.moved = true; }
      const it = d.hit.item, o = d.orig;
      const shift = (x, y) => { const q = toPx(x, y); return toPct(q.x + dx, q.y + dy); };
      if (d.hit.kind === 'node' || d.hit.kind === 'door') { const q = shift(o.x, o.y); it.x = q.x; it.y = q.y; if (d.hit.kind === 'door') { const n = curFloor().nodes.find((nn) => nn._door === it._k); if (n) { n.x = q.x; n.y = q.y; } } }
      else if (d.hit.kind === 'stair') { const q = shift(o.startX, o.startY); it.startX = q.x; it.startY = q.y; syncStairNodes(it); }
      else if (d.hit.kind === 'wall') {
        if (d.hit.end === 1) { const sp = snap(worldPoint(ev), toPx(o.x2, o.y2), ev); const q = toPct(sp.x, sp.y); it.x1 = q.x; it.y1 = q.y; }
        else if (d.hit.end === 2) { const sp = snap(worldPoint(ev), toPx(o.x1, o.y1), ev); const q = toPct(sp.x, sp.y); it.x2 = q.x; it.y2 = q.y; }
        else { const a = shift(o.x1, o.y1), b = shift(o.x2, o.y2); it.x1 = a.x; it.y1 = a.y; it.x2 = b.x; it.y2 = b.y; }
      }
      render();
      return;
    }
    state.hover = (state.tool === 'wall' || state.tool === 'room') ? snap(p, state.tool === 'wall' ? state.chain : state.roomDraft[state.roomDraft.length - 1], ev) : p;
    if (state.tool !== 'select') render();
  });
  svg.addEventListener('pointerup', () => { panning = null; if (state.drag) { state.drag = null; renderProps(); } });

  function closeRoom() {
    const pts = state.roomDraft.map((q) => toPct(q.x, q.y));
    state.roomDraft = [];
    const name = prompt('방 이름을 입력하세요 (길 안내 목적지 검색어가 됩니다)', '');
    if (!name) { render(); return; }
    pushHistory();
    const c = G.centroid(pts);
    const room = { id: null, _k: keySeq++, roomName: name.trim(), roomType: /화장실/.test(name) ? 'TOILET' : /복도/.test(name) ? 'CORRIDOR' : /계단/.test(name) ? 'STAIR' : 'ROOM', labelX: round4(c.x), labelY: round4(c.y), searchable: true, points: pts };
    curFloor().rooms.push(room);
    state.sel = { kind: 'room', item: room };
    render(); renderProps();
  }

  async function createStair(a, b) {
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
    const rise = num(upper.elevationM) - num(lower.elevationM) > 0.3 ? num(upper.elevationM) - num(lower.elevationM) : num(lower.floorHeightM, 4);
    let steps = Math.round(rise / 0.17);
    if (steps % 2) steps += 1;
    const s = {
      id: nextTemp(), _k: keySeq++, stairName: `계단 ${state.model.stairs.length + 1}`, lowerFloorId: lower.floorId, upperFloorId: upper.floorId,
      shape: 'U_TURN', startX: start.x, startY: start.y, angleDeg: Math.round(Math.atan2(dzm, dxm) * 180 / Math.PI * 10) / 10,
      flightWidthM: 1.2, runLengthM: Math.round(run * 100) / 100, stepCount: steps, landingDepthM: 1.2, turnDir: 'LEFT', gapM: 0.2,
    };
    state.model.stairs.push(s);
    syncStairNodes(s);
    state.sel = { kind: 'stair', item: s };
    render(); renderProps();
  }

  function finishChains() {
    state.chain = null; state.stairStart = null; state.pathLast = null;
    if (state.tool === 'room' && state.roomDraft.length >= 3) closeRoom(); else state.roomDraft = [];
    render();
  }

  function deleteSelected() {
    if (!state.sel || !state.canEdit) return;
    pushHistory();
    const { kind, item } = state.sel;
    const f = curFloor();
    const removeNode = (n, fl) => {
      fl.nodes.splice(fl.nodes.indexOf(n), 1);
      state.model.edges = state.model.edges.filter((e) => String(e.fromNodeId) !== String(n.id) && String(e.toNodeId) !== String(n.id));
    };
    if (kind === 'wall') f.walls.splice(f.walls.indexOf(item), 1);
    if (kind === 'room') f.rooms.splice(f.rooms.indexOf(item), 1);
    if (kind === 'door') { f.doors.splice(f.doors.indexOf(item), 1); const n = f.nodes.find((nn) => nn._door === item._k); if (n) removeNode(n, f); }
    if (kind === 'node') removeNode(item, f);
    if (kind === 'stair') {
      state.model.stairs.splice(state.model.stairs.indexOf(item), 1);
      for (const fl of state.model.floors) for (const n of [...fl.nodes]) if (String(n.stairId) === String(item.id)) removeNode(n, fl);
    }
    state.sel = null;
    render(); renderProps();
  }

  // ───────────── 벽 초안 (평면도 굵은 선 → 벽 선분) ─────────────
  function draftWalls() {
    const img = state.img.el;
    const W = img.naturalWidth, H = img.naturalHeight;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, W, H).data;
    const dark = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) { const lum = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]; if (lum < 150) dark[i] = 1; }
    const minRun = Math.round(Math.max(W, H) * 0.04);
    const segs = [];
    // 가로 선: 행마다 길게 이어진 검은 구간 → 위아래로 붙은 구간을 하나로
    const scan = (horizontal) => {
      const A = horizontal ? H : W, B = horizontal ? W : H;
      const at = (a, b) => (horizontal ? dark[a * W + b] : dark[b * W + a]);
      let open = [];
      for (let a = 0; a <= A; a++) {
        const runs = [];
        if (a < A) {
          let s = -1;
          for (let b = 0; b <= B; b++) {
            const on = b < B && at(a, b);
            if (on && s < 0) s = b;
            if (!on && s >= 0) { if (b - s >= minRun) runs.push([s, b]); s = -1; }
          }
        }
        const next = [];
        for (const r of runs) {
          const o = open.find((g) => Math.abs(g.s - r[0]) < minRun * 0.3 && Math.abs(g.e - r[1]) < minRun * 0.3 && g.last === a - 1);
          if (o) { o.last = a; o.s = Math.min(o.s, r[0]); o.e = Math.max(o.e, r[1]); o.n++; next.push(o); } else next.push({ a0: a, last: a, s: r[0], e: r[1], n: 1 });
        }
        for (const g of open) if (!next.includes(g) && g.n >= 2 && g.n <= Math.max(W, H) * 0.03) segs.push({ ...g, horizontal });
        open = next;
      }
    };
    scan(true); scan(false);
    if (!segs.length) return alert('평면도에서 벽으로 볼 만한 굵은 선을 찾지 못했습니다.');
    const mpp = mPerPx();
    pushHistory();
    const f = curFloor();
    for (const g of segs) {
      const mid = (g.a0 + g.last) / 2 + 0.5;
      const thickPx = g.last - g.a0 + 1;
      let a, b;
      if (g.horizontal) { a = toPct(g.s, mid); b = toPct(g.e, mid); } else { a = toPct(mid, g.s); b = toPct(mid, g.e); }
      const t = Math.max(0.1, Math.min(0.5, thickPx * (g.horizontal ? mpp.y : mpp.x)));
      f.walls.push({ id: null, _k: keySeq++, x1: a.x, y1: a.y, x2: b.x, y2: b.y, thicknessM: Math.round(t * 100) / 100, heightM: null, wallType: 'INTERIOR' });
    }
    render();
    alert(`벽 초안 ${segs.length}개를 깔았습니다. 틀린 곳은 선택해서 지우거나 끝점을 옮기세요. 바깥 벽은 종류를 '외벽'으로 바꾸면 3D 에서 두껍게 보입니다.`);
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
      state.history = []; state.dirty = false; state.sel = null;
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
    select: '항목을 눌러 선택·끌어서 이동. 벽 끝점을 끌면 길이가 바뀝니다. 빈 곳을 끌면 화면 이동, 휠로 확대.',
    wall: '클릭으로 벽을 잇습니다. 끝점·가로세로에 붙습니다(Shift 누르면 해제). 더블클릭·오른쪽 클릭·Esc 로 끝.',
    door: '벽 위를 클릭하면 그 자리에 문이 생기고 통로 점도 함께 생깁니다. 출입구는 오른쪽에서 "건물 출입구"를 예로.',
    room: '방 모서리를 차례로 클릭하고 첫 점을 다시 누르거나 더블클릭하면 닫힙니다. 이름이 목적지 검색어가 됩니다.',
    stair: '첫 단 가운데를 클릭하고, 오르는 방향으로 한 줄 끝(중간 참 앞)을 클릭하세요. 위층과 자동으로 이어집니다.',
    path: '복도 가운데를 따라 클릭해 통로를 잇습니다. 기존 점(문·계단 끝)을 누르면 거기에 연결됩니다. Esc 로 끊기.',
  };
  function setTool(t) {
    finishChains();
    state.tool = t;
    document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === t));
    $('hint').textContent = hints[t];
    svg.style.cursor = t === 'select' ? 'default' : 'crosshair';
  }
  document.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
  $('floorTabs').addEventListener('click', (ev) => { const id = ev.target.closest('[data-floor]')?.dataset.floor; if (id) selectFloor(id); });
  $('buildingSel').addEventListener('change', () => { const b = state.planBuildings.find((x) => String(x.buildingId) === $('buildingSel').value); if (b) loadBuilding(b); });
  $('stairList').addEventListener('click', async (ev) => {
    const k = ev.target.closest('[data-stair]')?.dataset.stair;
    const s = state.model.stairs.find((x) => String(x._k) === k);
    if (!s) return;
    if (String(s.lowerFloorId) !== String(state.floorId)) await selectFloor(s.lowerFloorId);
    setTool('select');
    state.sel = { kind: 'stair', item: s };
    render(); renderProps();
  });
  $('btnUndo').addEventListener('click', undo);
  $('btnSave').addEventListener('click', save);
  $('btnDelete').addEventListener('click', deleteSelected);
  $('btnDraft').addEventListener('click', () => { if (!state.canEdit) return alert('편집 권한이 없습니다.'); if (curFloor().walls.length && !confirm('이미 벽이 있습니다. 초안을 더 깔까요?')) return; draftWalls(); });
  $('btnFit').addEventListener('click', () => { fit(); render(); });
  $('optPlan').addEventListener('change', render);
  $('optExt').addEventListener('change', render);
  window.addEventListener('keydown', (ev) => {
    if (ev.target.matches('input, select, textarea')) return;
    if (ev.key === 'Escape') finishChains();
    else if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); deleteSelected(); }
    else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); undo(); }
    else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') { ev.preventDefault(); save(); }
    else if (ev.key === 'Enter' && state.tool === 'room' && state.roomDraft.length >= 3) closeRoom();
  });
  window.addEventListener('beforeunload', (ev) => { if (state.dirty) { ev.preventDefault(); ev.returnValue = ''; } });
  new ResizeObserver(() => { if (state.model) render(); }).observe(svg);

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
