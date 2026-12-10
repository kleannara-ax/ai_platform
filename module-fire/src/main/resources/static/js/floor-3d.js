/* =========================================================================
 * 3D 도면 (maps/floor-3d.html) — 길 안내 모델(편집기에서 그린 벽·문·방·계단)을 실제 크기(m)로 보여 준다.
 *
 * 좌표 규칙 (2D 도면·편집기와 같다)
 *   - 소화기 X, Y 는 그 층 평면도 기준 %. 층 m = ((x/100 - 0.5) × 가로m, (y/100 - 0.5) × 세로m).
 *   - 바닥판의 텍스처 좌표(uv)도 같은 식이라, 바닥을 클릭하면 x = u×100, y = (1−v)×100 → 2D 와 같은 값.
 *   - 층은 바닥 높이(ELEVATION_M)대로 쌓는다. 보기 편하게 층 사이를 더 벌릴 수 있다.
 * 모델이 없는 층은 평면도 바닥판만 보인다 (이미지를 읽어 벽을 만들지 않는다).
 * ========================================================================= */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

const G = window.NavGeom;
const $ = (id) => document.getElementById(id);
const qs = new URLSearchParams(location.search);
const num = G.num;
const EYE = 1.6;              // 1인칭 눈높이(m)
const WALK_SPEED = 1.1;       // 걷는 속도(m/s)
const CUT_H = 1.3;            // 위에서 볼 때 벽을 자르는 높이(m)
const STATUS = {
  bad:  { label: '불량',          color: '#ef4444' },
  due:  { label: '교체기한 경과', color: '#a855f7' },
  need: { label: '점검 필요',     color: '#f59e0b' },
  ok:   { label: '정상',          color: '#22c55e' },
};
const STATUS_ORDER = ['bad', 'due', 'need', 'ok'];

// ───────────────────────── 인증 · API ─────────────────────────
if (!localStorage.getItem('fireweb_user') && !localStorage.getItem('fw_user')) {
  (window.FireWebCsrf?.goLogin || (() => { location.href = '/index.html'; }))();
  throw new Error('로그인 필요');
}
const currentUser = (() => { try { return JSON.parse(localStorage.getItem('fireweb_user') || 'null'); } catch (_) { return null; } })();
const authHeaders = (extra = {}, method = 'GET') => window.FireWebCsrf?.headers({ ...extra }, method) || { ...extra };
async function api(url) {
  const res = await fetch(url, { headers: authHeaders() });
  if (res.status === 401) { (window.FireWebCsrf?.goLogin || (() => { location.href = '/index.html'; }))(); throw new Error('로그인이 만료되었습니다.'); }
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.success === false) throw new Error(json?.message || `요청 실패 (HTTP ${res.status})`);
  return json?.data;
}
async function apiList(url) { const d = await api(url); return Array.isArray(d) ? d : (Array.isArray(d?.content) ? d.content : []); }
async function loadEditPermission() {
  try {
    const rows = await api('/common-api/codes/lookup/FIRE_PERM');
    const me = String(currentUser?.loginId || '').trim().toLowerCase();
    return !!me && Array.isArray(rows) && rows.some((r) => String(r.code || '').trim().toLowerCase() === me);
  } catch (_) { return false; }
}

// ───────────────────────── 도우미 ─────────────────────────
const normalize = (v) => String(v || '').replace(/\s+/g, '').toLowerCase();
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (v) => (v ? String(v).slice(0, 10) : '—');
const hasCoord = (it) => it && it.x != null && it.y != null && Number.isFinite(Number(it.x)) && Number.isFinite(Number(it.y));
function floorOrder(name) {
  const n = normalize(name);
  if (n.includes('지하') || n.includes('b1')) return -1;
  if (n.includes('옥상') || n.includes('rf')) return 100;
  const m = String(name || '').match(/-?\d+/);
  return m ? Number(m[0]) : 999;
}
function buildingOrder(name) {
  const n = normalize(name);
  if (n.includes('관리동')) return 1;
  if (n.includes('복지관')) return 2;
  if (n.includes('옥외')) return 99;
  return 50;
}
/** 2D 도면의 needsInspection 과 같다: 점검 기록이 없거나 1개월이 지났으면 점검 필요 */
function extStatus(it) {
  if (it.lastIsFaulty === true) return 'bad';
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (it.replacementDueDate) { const due = new Date(it.replacementDueDate); if (!Number.isNaN(due.getTime()) && due < today) return 'due'; }
  const last = it.lastInspectionDate || it.lastInspection;
  if (!last) return 'need';
  const d = new Date(last);
  if (Number.isNaN(d.getTime())) return 'need';
  const monthAgo = new Date(); monthAgo.setMonth(monthAgo.getMonth() - 1);
  return d < monthAgo ? 'need' : 'ok';
}
const sameFloor = (it, f, b) =>
  (String(it.buildingId) === String(b.buildingId) && String(it.floorId) === String(f.floorId)) ||
  (normalize(it.buildingName) === normalize(b.buildingName) && normalize(it.floorName) === normalize(f.floorName));

// ───────────────────────── 상태 ─────────────────────────
const state = {
  canEdit: false,
  buildings: [],
  building: null,
  model: null,           // NavModel.Building
  floors: [],            // 화면 층 { floorId, floorName, nav(모델 층), hasModel, group, ... }
  allExts: [],
  statusOn: new Set(STATUS_ORDER),
  selected: null,
  focusFloorId: null,
  addMode: false,
  walk: null,            // 1인칭 걷기 진행 상태
  explode: Number($('optGap').value),
  size: Number($('optSize').value),
};

// ───────────────────────── Three.js 장면 ─────────────────────────
const viewport = $('viewport');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
viewport.appendChild(renderer.domElement);
const labelRenderer = new CSS2DRenderer();
Object.assign(labelRenderer.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
viewport.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1424);
scene.fog = new THREE.Fog(0x0b1424, 120, 400);
const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 2000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.495;
controls.screenSpacePanning = true;

scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.3);
sun.position.set(30, 60, 40);
scene.add(sun);
const grid = new THREE.GridHelper(300, 150, 0x1e3a5f, 0x13233a);
grid.position.y = -0.3;
scene.add(grid);
const buildingRoot = new THREE.Group();
scene.add(buildingRoot);

function resize() {
  const w = viewport.clientWidth || 1, h = viewport.clientHeight || 1;
  renderer.setSize(w, h); labelRenderer.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(viewport);
resize();

let flight = null;
function flyTo(target, position, ms = 750) {
  flight = { t0: performance.now(), ms, fromT: controls.target.clone(), toT: target.clone(), fromP: camera.position.clone(), toP: position.clone() };
}
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  const t = clock.elapsedTime;
  if (state.walk) stepWalk(dt);
  else if (flight) {
    const k = Math.min(1, (performance.now() - flight.t0) / flight.ms), e = ease(k);
    controls.target.lerpVectors(flight.fromT, flight.toT, e);
    camera.position.lerpVectors(flight.fromP, flight.toP, e);
    if (k >= 1) flight = null;
  }
  if (state.selected?.object) {
    const ring = state.selected.object.userData.ring;
    if (ring) { const s = 1 + 0.35 * (0.5 + 0.5 * Math.sin(t * 5)); ring.scale.set(s, s, s); }
  }
  if (!state.walk) controls.update();
  renderer.render(scene, camera);
  labelRenderer.render(scene, camera);
});

// ───────────────────────── 공유 형상·재질 ─────────────────────────
const GEO = {
  body: new THREE.CylinderGeometry(0.42, 0.42, 1.5, 24),
  shoulder: new THREE.SphereGeometry(0.42, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
  band: new THREE.CylinderGeometry(0.425, 0.425, 0.55, 24, 1, true),
  neck: new THREE.CylinderGeometry(0.12, 0.15, 0.28, 12),
  handle: new THREE.BoxGeometry(0.6, 0.08, 0.16),
  hose: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, 2.0, 0), new THREE.Vector3(0.45, 1.85, 0.05), new THREE.Vector3(0.55, 1.2, 0.12), new THREE.Vector3(0.46, 0.55, 0.2),
  ]), 20, 0.05, 8),
  ring: new THREE.RingGeometry(0.62, 0.9, 40).rotateX(-Math.PI / 2),
  beam: new THREE.CylinderGeometry(0.05, 0.05, 5.5, 8, 1, true),
  pin: new THREE.SphereGeometry(0.32, 16, 12),
  hydrant: new THREE.BoxGeometry(1.3, 1.7, 0.45),
  hydrantDoor: new THREE.PlaneGeometry(0.95, 1.2),
  unitBox: new THREE.BoxGeometry(1, 1, 1),
};
const MAT = {
  red: new THREE.MeshStandardMaterial({ color: 0xd61f26, roughness: 0.35, metalness: 0.25 }),
  label: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6, side: THREE.DoubleSide }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5, metalness: 0.4 }),
  black: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 }),
  hydrant: new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45, metalness: 0.2 }),
  hydrantDoor: new THREE.MeshStandardMaterial({ color: 0xfca5a5, roughness: 0.5 }),
  wallExt: new THREE.MeshStandardMaterial({ color: 0xd9dee5, roughness: 0.9 }),
  wallInt: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.1, transparent: true, opacity: 0.35 }),
  railing: new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5, metalness: 0.5 }),
  stair: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.85 }),
  stairNose: new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.6 }),
  slab: new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.95 }),
  status: Object.fromEntries(STATUS_ORDER.map((k) => [k, {
    ring: new THREE.MeshBasicMaterial({ color: STATUS[k].color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    beam: new THREE.MeshBasicMaterial({ color: STATUS[k].color, transparent: true, opacity: 0.45, depthWrite: false }),
    pin: new THREE.MeshBasicMaterial({ color: STATUS[k].color }),
  }])),
};
const SHARED = new Set([...Object.values(GEO), ...Object.values(MAT).filter((m) => m.isMaterial), ...Object.values(MAT.status).flatMap((s) => Object.values(s))]);
/** 소화기 모형(높이 약 2.2 단위)을 m 로: 실제 소화기 약 0.6 m 에 보기 좋게 조금 키운다 */
const MARKER_BASE = 0.32;

function makeExtinguisher(ext, status) {
  const g = new THREE.Group();
  for (const [geo, mat, x, y, z] of [
    [GEO.body, MAT.red, 0, 0.75, 0], [GEO.shoulder, MAT.red, 0, 1.5, 0], [GEO.band, MAT.label, 0, 0.85, 0],
    [GEO.neck, MAT.dark, 0, 1.98, 0], [GEO.handle, MAT.black, 0.12, 2.16, 0], [GEO.hose, MAT.black, 0, 0, 0],
  ]) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); }
  const ring = new THREE.Mesh(GEO.ring, MAT.status[status].ring); ring.position.y = 0.04; g.add(ring);
  const beam = new THREE.Mesh(GEO.beam, MAT.status[status].beam); beam.position.y = 5.15; g.add(beam);
  const pin = new THREE.Mesh(GEO.pin, MAT.status[status].pin); pin.position.y = 8.2; g.add(pin);
  g.userData = { kind: 'ext', ext, status, ring, beam, pin };
  return g;
}
function makeHydrant(h) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(GEO.hydrant, MAT.hydrant); box.position.y = 0.85;
  const door = new THREE.Mesh(GEO.hydrantDoor, MAT.hydrantDoor); door.position.set(0, 0.9, 0.226);
  g.add(box, door);
  g.userData = { kind: 'hydrant', hydrant: h };
  return g;
}

// ───────────────────────── 층 만들기 ─────────────────────────
function loadImage(src) {
  return new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error(`평면도를 불러오지 못했습니다: ${src}`)); img.src = src; });
}

/** 바닥(평면도 텍스처) — 위층으로 올라오는 계단 자리는 구멍 */
function buildSlab(f, holes) {
  const W = num(f.nav.widthM, 20), D = num(f.nav.depthM, 12);
  const shape = new THREE.Shape([new THREE.Vector2(-W / 2, -D / 2), new THREE.Vector2(W / 2, -D / 2), new THREE.Vector2(W / 2, D / 2), new THREE.Vector2(-W / 2, D / 2)]);
  for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p.x, p.z))));
  const top = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);   // (x, z) → (x, 0, z)
  const pos = top.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) { uv[i * 2] = pos.getX(i) / W + 0.5; uv[i * 2 + 1] = 1 - (pos.getZ(i) / D + 0.5); }
  top.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const tex = new THREE.Texture(f.img);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  tex.needsUpdate = true;
  const plane = new THREE.Mesh(top, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, transparent: true }));
  plane.position.y = 0.012;
  plane.userData.floor = f;
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.25, bevelEnabled: false }).rotateX(Math.PI / 2),
    MAT.slab.clone());
  body.material.transparent = true;
  // 눕힌 ExtrudeGeometry 는 0 ~ −0.25 m 로 자리 잡는다 (바닥 윗면이 0)
  return { plane, body };
}

/** 벽 — 문 자리는 끊고 문 위는 상인방(2.1 m 위)만 남긴다 */
function buildWalls(f) {
  const group = new THREE.Group();
  const H = num(f.nav.floorHeightM, 4);
  const doors = (f.nav.doors || []).map((d) => ({ p: G.pctToM(f.nav, d.x, d.y), w: num(d.widthM, 0.9) * (d.doorType === 'DOUBLE' ? 1 : 1) }));
  for (const w of f.nav.walls || []) {
    const a = G.pctToM(f.nav, w.x1, w.y1), b = G.pctToM(f.nav, w.x2, w.y2);
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const ux = dx / len, uz = dz / len;
    const t = num(w.thicknessM, 0.2);
    const wh = w.heightM != null ? num(w.heightM, H) : (w.wallType === 'RAILING' ? 1.1 : H);
    const mat = w.wallType === 'EXTERIOR' ? MAT.wallExt : w.wallType === 'GLASS' ? MAT.glass : w.wallType === 'RAILING' ? MAT.railing : MAT.wallInt;
    // 이 벽에 걸친 문 구간
    const cuts = [];
    for (const d of doors) {
      const s = (d.p.x - a.x) * ux + (d.p.z - a.z) * uz;
      const off = Math.abs((d.p.x - a.x) * -uz + (d.p.z - a.z) * ux);
      if (off < t / 2 + 0.25 && s > -d.w / 2 && s < len + d.w / 2) cuts.push([Math.max(0, s - d.w / 2), Math.min(len, s + d.w / 2)]);
    }
    cuts.sort((p, q) => p[0] - q[0]);
    const pieces = [];
    let cur = 0;
    for (const [s0, s1] of cuts) { if (s0 > cur) pieces.push([cur, s0, 0, wh]); if (wh > 2.1) pieces.push([s0, s1, 2.1, wh]); cur = Math.max(cur, s1); }
    if (cur < len) pieces.push([cur, len, 0, wh]);
    for (const [s0, s1, y0, y1] of pieces) {
      if (s1 - s0 < 0.01) continue;
      const m = new THREE.Mesh(GEO.unitBox, mat);
      const mid = (s0 + s1) / 2;
      m.position.set(a.x + ux * mid, (y0 + y1) / 2, a.z + uz * mid);
      m.scale.set(s1 - s0, y1 - y0, t);
      m.rotation.y = -Math.atan2(uz, ux);
      m.userData.wall = { y0, y1 };
      group.add(m);
    }
  }
  return group;
}

/** 계단 — 한 단씩 쌓고, 참과 양쪽 손잡이 */
function buildStair(stair, lower, upper) {
  const lay = G.stairLayout(stair, lower.nav, upper.nav);
  const g = new THREE.Group();
  for (const st of lay.steps) {
    const m = new THREE.Mesh(GEO.unitBox, MAT.stair);
    m.position.set(st.x, st.top / 2, st.z);
    m.scale.set(st.along, st.top, st.across);
    m.rotation.y = -st.angle;
    g.add(m);
    // 단 끝 미끄럼 방지 띠 (오르는 쪽 모서리)
    const nose = new THREE.Mesh(GEO.unitBox, MAT.stairNose);
    const dirSign = st.flight === 2 ? 1 : -1;
    nose.position.set(st.x + Math.cos(st.angle) * dirSign * (st.along / 2 - 0.02), st.top + 0.004, st.z + Math.sin(st.angle) * dirSign * (st.along / 2 - 0.02));
    nose.scale.set(0.04, 0.008, st.across * 0.96);
    nose.rotation.y = -st.angle;
    g.add(nose);
  }
  if (lay.landing) {
    const l = lay.landing;
    const m = new THREE.Mesh(GEO.unitBox, MAT.stair);
    m.position.set(l.x, l.top / 2, l.z); m.scale.set(l.along, l.top, l.across); m.rotation.y = -l.angle;
    g.add(m);
  }
  // 손잡이: 각 줄의 양쪽 가장자리를 따라 0.9 m 높이
  for (const flight of [1, 2]) {
    const steps = lay.steps.filter((s) => s.flight === flight);
    if (steps.length < 2) continue;
    for (const sideSign of [-1, 1]) {
      const pts = steps.map((s) => new THREE.Vector3(s.x + -Math.sin(s.angle) * sideSign * (s.across / 2 - 0.05), s.top + 0.9, s.z + Math.cos(s.angle) * sideSign * (s.across / 2 - 0.05)));
      const rail = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.025, 6), MAT.railing);
      g.add(rail);
    }
  }
  g.userData = { stair, layout: lay };
  return g;
}

function disposeBuilding() {
  stopWalk();
  hideInfo();
  buildingRoot.traverse((o) => {
    if (o.isCSS2DObject) o.element?.remove();
    if (o.geometry && !SHARED.has(o.geometry)) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of mats) if (!SHARED.has(m)) { m.map?.dispose(); m.dispose(); }
  });
  for (const c of [...buildingRoot.children]) buildingRoot.remove(c);
  state.floors = [];
}

async function loadBuilding(b) {
  $('loading').hidden = false;
  $('loading').textContent = '3D 도면을 만드는 중…';
  disposeBuilding();
  state.building = b;
  state.focusFloorId = null;
  $('titleBuilding').textContent = b.buildingName;
  $('btnEditor').href = `/maps/nav-editor.html?${new URLSearchParams({ buildingName: b.buildingName })}`;
  try {
    state.model = await api(`/fire-api/nav/buildings/${b.buildingId}/model`).catch(() => null);
    const navByFloor = new Map((state.model?.floors || []).map((f) => [String(f.floorId), f]));
    const ordered = [...b.floors].sort((x, y) => floorOrder(x.floorName) - floorOrder(y.floorName));
    const built = [];
    for (const [i, fi] of ordered.entries()) {
      const data = await api(`/fire-api/maps/floor-data?buildingId=${b.buildingId}&floorId=${fi.floorId}`).catch(() => null);
      const nav = navByFloor.get(String(fi.floorId));
      const planImagePath = nav?.planImagePath || data?.planImagePath || '';
      if (!planImagePath) continue;
      const img = await loadImage(planImagePath).catch(() => null);
      if (!img) continue;
      const order = floorOrder(fi.floorName);
      built.push({
        floorId: fi.floorId, floorName: fi.floorName, img, hasModel: !!nav,
        nav: nav || { widthM: 30, depthM: Math.round(30 * img.naturalHeight / img.naturalWidth * 10) / 10, floorHeightM: 4, elevationM: order === -1 ? -4 : Math.max(0, i - (ordered.some((o) => floorOrder(o.floorName) === -1) ? 1 : 0)) * 4, walls: [], doors: [], rooms: [], nodes: [] },
        hydrantData: Array.isArray(data?.hydrants) ? data.hydrants : [],
        markers: [], hydrants: [], visible: true,
      });
    }
    state.floors = built;
    if (!built.length) { $('loading').textContent = '이 건물에는 3D 로 만들 평면도가 없습니다.'; renderSide(); return; }
    const byFloorId = new Map(built.map((f) => [String(f.floorId), f]));
    for (const f of built) {
      f.group = new THREE.Group();
      f.group.userData.floor = f;
      const holes = (state.model?.stairs || [])
        .filter((s) => String(s.upperFloorId) === String(f.floorId) && byFloorId.get(String(s.lowerFloorId)))
        .map((s) => G.stairLayout(s, byFloorId.get(String(s.lowerFloorId)).nav, f.nav).footprint);
      const slab = buildSlab(f, holes);
      f.plane = slab.plane; f.slab = slab.body;
      f.walls = buildWalls(f);
      f.group.add(slab.plane, slab.body, f.walls);
      // 방 이름
      f.roomTags = [];
      for (const r of f.nav.rooms || []) {
        const c = r.labelX != null ? { x: r.labelX, y: r.labelY } : G.centroid(r.points || []);
        const m = G.pctToM(f.nav, c.x, c.y);
        const el = document.createElement('div'); el.className = 'f3d-room-tag'; el.textContent = r.roomName;
        const tag = new CSS2DObject(el); tag.position.set(m.x, 0.3, m.z);
        f.group.add(tag); f.roomTags.push(tag);
      }
      const tagEl = document.createElement('div'); tagEl.className = 'f3d-floor-tag';
      f.tagEl = tagEl; f.tag = new CSS2DObject(tagEl);
      f.tag.position.set(-num(f.nav.widthM) / 2 - 0.5, 0.6, -num(f.nav.depthM) / 2);
      f.group.add(f.tag);
      buildingRoot.add(f.group);
    }
    // 계단은 아래층 그룹에 붙인다 (위층까지 올라간다)
    state.stairs = [];
    for (const s of state.model?.stairs || []) {
      const lower = byFloorId.get(String(s.lowerFloorId)), upper = byFloorId.get(String(s.upperFloorId));
      if (!lower || !upper) continue;
      const mesh = buildStair(s, lower, upper);
      lower.group.add(mesh);
      state.stairs.push({ stair: s, lower, upper, mesh });
    }
    placeMarkers();
    layoutFloors();
    renderSide();
    resetView(false);
    $('loading').hidden = true;
    const noModel = built.filter((f) => !f.hasModel).length;
    $('modelNote').hidden = !noModel;
    $('modelNote').textContent = noModel === built.length
      ? '이 건물은 아직 길 안내 모델이 없어 평면도 바닥만 보입니다. "모델 편집"에서 벽·계단을 그리면 3D 로 세워집니다.'
      : `모델이 없는 층 ${noModel}개는 평면도 바닥만 보입니다.`;
  } catch (e) {
    console.error(e);
    $('loading').textContent = `3D 도면을 만들지 못했습니다. ${e.message || ''}`;
  }
}

function placeMarkers() {
  const b = state.building;
  for (const f of state.floors) {
    for (const m of [...f.markers, ...f.hydrants]) f.group.remove(m);
    f.markers = []; f.hydrants = [];
    f.exts = state.allExts.filter((it) => sameFloor(it, f, b));
    for (const ext of f.exts) {
      if (!hasCoord(ext)) continue;
      const m = makeExtinguisher(ext, extStatus(ext));
      const p = G.pctToM(f.nav, ext.x, ext.y);
      m.position.set(p.x, 0.02, p.z);
      m.scale.setScalar(state.size * MARKER_BASE);
      f.group.add(m); f.markers.push(m);
    }
    for (const h of f.hydrantData) {
      if (!hasCoord(h)) continue;
      const g = makeHydrant(h);
      const p = G.pctToM(f.nav, h.x, h.y);
      g.position.set(p.x, 0.02, p.z);
      g.scale.setScalar(state.size * MARKER_BASE);
      f.group.add(g); f.hydrants.push(g);
    }
  }
  applyVisibility();
}

/** 실제 바닥 높이 + 보기용으로 층 사이를 더 벌린 만큼 */
function layoutFloors() {
  state.floors.forEach((f, i) => { f.group.position.y = num(f.nav.elevationM) + i * state.explode; });
}

// ───────────────────────── 보이기 · 초점 ─────────────────────────
function applyVisibility() {
  const focus = state.focusFloorId;
  const walking = !!state.walk;
  const showWalls = $('optWalls').checked, showHyd = $('optHydrants').checked, showLabels = $('optLabels').checked, fullWalls = $('optFullWalls').checked || walking;
  for (const f of state.floors) {
    const dim = focus != null && String(f.floorId) !== String(focus);
    const hiddenByWalk = walking && !state.walk.floors.has(f);
    f.group.visible = f.visible && !hiddenByWalk;
    f.plane.material.opacity = dim ? 0.12 : 1;
    f.slab.material.opacity = dim ? 0.08 : 0.95;
    f.walls.visible = showWalls && !dim;
    for (const m of f.walls.children) {
      const { y0, y1 } = m.userData.wall;
      const top = fullWalls ? y1 : Math.min(y1, CUT_H);
      const vis = top > y0 + 0.01;
      m.visible = vis;
      if (vis) { m.scale.y = top - y0; m.position.y = (y0 + top) / 2; }
    }
    for (const m of f.markers) {
      m.visible = !dim && state.statusOn.has(m.userData.status);
      m.userData.beam.visible = !walking; m.userData.pin.visible = !walking;
    }
    for (const h of f.hydrants) h.visible = !dim && showHyd;
    for (const t of f.roomTags) t.visible = showLabels && !dim && !walking;
    f.tagEl.textContent = `${f.floorName} · 소화기 ${f.markers.length}${f.hasModel ? '' : ' · 모델 없음'}`;
    f.tag.visible = showLabels && !dim && !walking;
  }
}

function resetView(animate = true) {
  state.focusFloorId = null;
  applyVisibility(); renderFloorList();
  if (!state.floors.length) return;
  const box = new THREE.Box3();
  for (const f of state.floors) if (f.visible) box.expandByObject(f.plane);
  const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const r = Math.max(size.x, size.z, size.y, 15);
  const pos = center.clone().add(new THREE.Vector3(r * 0.8, r * 0.8 + size.y * 0.3, r * 1.0));
  if (animate) flyTo(center, pos); else { controls.target.copy(center); camera.position.copy(pos); }
}
function focusFloor(floorId) {
  const f = state.floors.find((x) => String(x.floorId) === String(floorId));
  if (!f) return;
  f.visible = true; state.focusFloorId = f.floorId;
  applyVisibility(); renderFloorList();
  const c = new THREE.Box3().setFromObject(f.plane).getCenter(new THREE.Vector3());
  const r = Math.max(num(f.nav.widthM), num(f.nav.depthM));
  flyTo(c, c.clone().add(new THREE.Vector3(r * 0.1, r * 0.95, r * 0.6)));
}
function focusExtinguisher(extId) {
  for (const f of state.floors) {
    const m = f.markers.find((x) => String(x.userData.ext.extinguisherId) === String(extId));
    if (!m) continue;
    state.statusOn.add(m.userData.status);
    focusFloor(f.floorId); select(m, f);
    const p = m.getWorldPosition(new THREE.Vector3());
    flyTo(p, p.clone().add(new THREE.Vector3(3.5, 5.5, 4.5)));
    renderChips();
    return true;
  }
  return false;
}

// ───────────────────────── 계단 1인칭으로 올라가 보기 ─────────────────────────
/** 계단 경로(접근 → 오르기 → 참 → 오르기 → 위층)를 사람 눈높이로 따라간다 */
function startWalk(entry) {
  if (!entry) return;
  hideInfo(); setAddMode(false);
  const base = entry.lower.group.position;
  const pts = entry.mesh.userData.layout.path.map((p) => new THREE.Vector3(p.x + base.x, base.y + p.y + EYE, p.z + base.z));
  // 구간 길이 누적
  const acc = [0];
  for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + pts[i].distanceTo(pts[i - 1]));
  state.walk = { pts, acc, total: acc[acc.length - 1], d: 0, paused: false, floors: new Set([entry.lower, entry.upper]), entry,
    saved: { pos: camera.position.clone(), target: controls.target.clone(), fogNear: scene.fog.near, fogFar: scene.fog.far } };
  scene.fog.near = 15;   // 실내에서는 가까운 곳만 또렷하게 (시작 거리가 끝 거리보다 작아야 한다)
  scene.fog.far = 70;
  controls.enabled = false;
  $('walkPanel').hidden = false;
  $('walkTitle').textContent = `${entry.stair.stairName || '계단'} · ${entry.lower.floorName} → ${entry.upper.floorName}`;
  $('walkPause').textContent = '멈춤';
  applyVisibility();
}
function pointAt(w, d) {
  d = Math.max(0, Math.min(w.total, d));
  let i = 1;
  while (i < w.acc.length - 1 && w.acc[i] < d) i++;
  const seg = w.acc[i] - w.acc[i - 1] || 1;
  return w.pts[i - 1].clone().lerp(w.pts[i], (d - w.acc[i - 1]) / seg);
}
function stepWalk(dt) {
  const w = state.walk;
  if (!w.paused) w.d = Math.min(w.total, w.d + WALK_SPEED * dt);
  const p = pointAt(w, w.d);
  const ahead = pointAt(w, w.d + 1.4);
  if (ahead.distanceTo(p) < 0.2) ahead.copy(p).add(w.lastDir || new THREE.Vector3(1, 0, 0));
  else w.lastDir = ahead.clone().sub(p).normalize();
  ahead.y -= 0.25;   // 발밑 계단이 보이도록 살짝 내려다본다
  camera.position.copy(p);
  camera.lookAt(ahead);
  $('walkProgress').style.width = `${(w.d / w.total) * 100}%`;
  if (w.d >= w.total && !w.done) { w.done = true; $('walkPause').textContent = '다시 보기'; }
}
function stopWalk() {
  const w = state.walk;
  if (!w) return;
  state.walk = null;
  camera.position.copy(w.saved.pos);
  controls.target.copy(w.saved.target);
  scene.fog.near = w.saved.fogNear;
  scene.fog.far = w.saved.fogFar;
  controls.enabled = true;
  $('walkPanel').hidden = true;
  applyVisibility();
}
$('walkPause').addEventListener('click', () => {
  const w = state.walk; if (!w) return;
  if (w.done) { w.d = 0; w.done = false; w.paused = false; $('walkPause').textContent = '멈춤'; return; }
  w.paused = !w.paused; $('walkPause').textContent = w.paused ? '계속' : '멈춤';
});
$('walkBack').addEventListener('click', () => { const w = state.walk; if (w) { w.d = Math.max(0, w.d - 2); w.done = false; } });
$('walkExit').addEventListener('click', stopWalk);

// ───────────────────────── 선택 · 정보 창 ─────────────────────────
let selectTag = null;
function select(object, floor) {
  if (state.selected?.object?.userData.ring) state.selected.object.userData.ring.scale.set(1, 1, 1);
  if (selectTag) { selectTag.parent?.remove(selectTag); selectTag = null; }
  state.selected = { object, floor, ext: object.userData.ext };
  const el = document.createElement('div'); el.className = 'f3d-ext-tag';
  el.textContent = object.userData.ext.serialNumber || `#${object.userData.ext.extinguisherId}`;
  selectTag = new CSS2DObject(el); selectTag.position.set(0, 9.4, 0);
  object.add(selectTag);
  showInfo();
}
function showInfo() {
  const sel = state.selected; if (!sel) return hideInfo();
  const { ext, floor } = sel;
  const st = STATUS[extStatus(ext)];
  $('infoStatus').textContent = st.label; $('infoStatus').style.background = st.color;
  $('infoSerial').textContent = ext.serialNumber || `#${ext.extinguisherId}`;
  $('infoPlace').textContent = `${state.building.buildingName} ${floor.floorName}`;
  $('infoCoord').textContent = `x ${Number(ext.x).toFixed(2)}%, y ${Number(ext.y).toFixed(2)}%`;
  $('infoType').textContent = ext.extinguisherType || '—';
  $('infoInspect').textContent = ext.lastInspectionDate ? `${fmtDate(ext.lastInspectionDate)}${ext.lastInspectorName ? ` (${ext.lastInspectorName})` : ''}${ext.lastIsFaulty ? ' · 불량' : ''}` : '기록 없음';
  $('infoDue').textContent = fmtDate(ext.replacementDueDate);
  $('infoInspectBtn').hidden = !state.canEdit; $('infoEdit').hidden = !state.canEdit;
  $('info2d').href = `/maps/floor.html?${new URLSearchParams({ buildingName: state.building.buildingName, floorName: floor.floorName, focusType: 'ext', focusId: String(ext.extinguisherId) })}`;
  $('infoCard').hidden = false;
}
function hideInfo() {
  if (state.selected?.object?.userData.ring) state.selected.object.userData.ring.scale.set(1, 1, 1);
  if (selectTag) { selectTag.parent?.remove(selectTag); selectTag = null; }
  state.selected = null;
  $('infoCard').hidden = true;
}
function openExtModal(mode) {
  const sel = state.selected;
  if (!sel || !window.FireWebExtinguisherModal) return;
  window.FireWebExtinguisherModal.open({ mode, id: sel.ext.extinguisherId,
    onClose: async ({ reason }) => { if (reason !== 'dismiss' && mode !== 'details') await reloadExtinguishers(sel.ext.extinguisherId); } });
}
async function reloadExtinguishers(keepId) {
  state.allExts = (await apiList('/fire-api/extinguishers?size=3000&page=0')).filter((x) => x.active !== false);
  placeMarkers(); renderSide();
  if (keepId != null) for (const f of state.floors) { const m = f.markers.find((x) => String(x.userData.ext.extinguisherId) === String(keepId)); if (m) { select(m, f); break; } }
}

// ───────────────────────── 마우스 ─────────────────────────
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
function setPointer(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  pointer.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
}
function pickMarker() {
  const targets = [];
  for (const f of state.floors) if (f.group.visible) for (const m of f.markers) if (m.visible) targets.push(m);
  const hit = raycaster.intersectObjects(targets, true)[0];
  if (!hit) return null;
  let o = hit.object;
  while (o && !o.userData?.ext) o = o.parent;
  return o ? { object: o, floor: o.parent?.userData.floor } : null;
}
function pickFloorPoint() {
  const planes = state.floors.filter((f) => f.group.visible && (state.focusFloorId == null || String(f.floorId) === String(state.focusFloorId))).map((f) => f.plane);
  const hit = raycaster.intersectObjects(planes, false)[0];
  if (!hit?.uv) return null;
  return { floor: hit.object.userData.floor, x: hit.uv.x * 100, y: (1 - hit.uv.y) * 100 };
}
let downAt = null, hoverRaf = 0;
renderer.domElement.addEventListener('pointerdown', (ev) => { downAt = { x: ev.clientX, y: ev.clientY }; });
renderer.domElement.addEventListener('pointermove', (ev) => {
  if (hoverRaf || state.walk) return;
  hoverRaf = requestAnimationFrame(() => {
    hoverRaf = 0; setPointer(ev);
    const marker = pickMarker();
    renderer.domElement.style.cursor = marker ? 'pointer' : (state.addMode ? 'crosshair' : '');
    const p = pickFloorPoint();
    const box = $('hoverInfo');
    if (marker) { const e = marker.object.userData.ext; box.textContent = `${e.serialNumber || '#' + e.extinguisherId} · ${STATUS[marker.object.userData.status].label} · x ${Number(e.x).toFixed(2)}%, y ${Number(e.y).toFixed(2)}%`; box.hidden = false; }
    else if (p) { box.textContent = `${p.floor.floorName} · x ${p.x.toFixed(2)}%, y ${p.y.toFixed(2)}%`; box.hidden = false; }
    else box.hidden = true;
  });
});
renderer.domElement.addEventListener('pointerup', (ev) => {
  if (state.walk) return;
  if (!downAt || Math.hypot(ev.clientX - downAt.x, ev.clientY - downAt.y) > 5) { downAt = null; return; }
  downAt = null; setPointer(ev);
  if (state.addMode) { const p = pickFloorPoint(); if (p) openAddAt(p.floor, p.x, p.y); return; }
  const marker = pickMarker();
  if (marker) { select(marker.object, marker.floor); return; }
  hideInfo();
});
function openAddAt(floor, x, y) {
  if (!state.canEdit) return alert('권한이 필요합니다.');
  const b = state.building;
  setAddMode(false);
  window.FireWebExtinguisherModal?.open({ mode: 'edit', add: true, buildingId: b.buildingId, floorId: floor.floorId, buildingName: b.buildingName, floorName: floor.floorName,
    x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), onClose: async ({ reason }) => { if (reason !== 'dismiss') await reloadExtinguishers(); } });
}
function setAddMode(on) {
  state.addMode = on;
  $('btnAdd').classList.toggle('active', on);
  $('modeBanner').hidden = !on;
  $('modeBanner').textContent = '소화기를 놓을 위치를 바닥(평면도)에서 클릭하세요. 2D 도면과 같은 좌표로 등록됩니다.  [Esc] 취소';
  if (on) hideInfo();
}

// ───────────────────────── 왼쪽 패널 ─────────────────────────
function renderSide() { renderBuildingSelect(); renderFloorList(); renderChips(); renderSearchList(); renderStairs(); }
function renderBuildingSelect() {
  $('buildingSelect').innerHTML = state.buildings.map((b) => `<option value="${esc(b.buildingId)}">${esc(b.buildingName)}${b.hasModel ? ' ●' : ''}</option>`).join('');
  if (state.building) $('buildingSelect').value = String(state.building.buildingId);
}
function renderFloorList() {
  $('floorList').innerHTML = [...state.floors].reverse().map((f) => {
    const noCoord = (f.exts || []).filter((e) => !hasCoord(e)).length;
    return `<li class="${String(f.floorId) === String(state.focusFloorId) ? 'focused' : ''}">
      <label><input type="checkbox" data-floor-visible="${esc(f.floorId)}" ${f.visible ? 'checked' : ''}> ${esc(f.floorName)}
        <span class="count">${f.markers.length}${noCoord ? ` (+좌표없음 ${noCoord})` : ''}</span></label>
      <button type="button" data-floor-focus="${esc(f.floorId)}">이 층</button></li>`;
  }).join('') || '<li class="f3d-muted">평면도가 있는 층이 없습니다.</li>';
}
function renderChips() {
  const counts = Object.fromEntries(STATUS_ORDER.map((k) => [k, 0]));
  let total = 0, noCoord = 0;
  for (const f of state.floors) { for (const m of f.markers) { counts[m.userData.status]++; total++; } noCoord += (f.exts || []).filter((e) => !hasCoord(e)).length; }
  $('extTotal').textContent = `${total}개`;
  $('statusChips').innerHTML = STATUS_ORDER.map((k) => `<button type="button" class="f3d-chip ${state.statusOn.has(k) ? '' : 'off'}" data-status="${k}"><i style="background:${STATUS[k].color}"></i>${STATUS[k].label} ${counts[k]}</button>`).join('');
  $('noCoordNote').hidden = !noCoord;
  $('noCoordNote').textContent = noCoord ? `좌표가 없는 소화기 ${noCoord}개는 3D 에 표시하지 않았습니다. 2D 도면에서 위치를 지정하면 여기에도 나타납니다.` : '';
}
function renderSearchList() {
  $('searchList').innerHTML = state.allExts.filter((e) => e.serialNumber && hasCoord(e)).slice(0, 3000)
    .map((e) => `<option value="${esc(e.serialNumber)}">${esc(e.buildingName || '')} ${esc(e.floorName || '')}</option>`).join('');
}
function renderStairs() {
  const list = state.stairs || [];
  $('stairCard').hidden = !list.length;
  $('stairButtons').innerHTML = list.map((s, i) => `<button type="button" class="f3d-btn" data-walk="${i}">${esc(s.stair.stairName || '계단')} · ${esc(s.lower.floorName)} → ${esc(s.upper.floorName)}</button>`).join('');
}
async function searchSerial() {
  const q = normalize($('searchInput').value);
  if (!q) return;
  const hit = state.allExts.find((e) => normalize(e.serialNumber) === q) || state.allExts.find((e) => normalize(e.serialNumber).includes(q));
  if (!hit) return alert('그 일련번호의 소화기를 찾지 못했습니다.');
  if (!hasCoord(hit)) return alert('이 소화기는 도면 좌표가 없습니다. 2D 도면에서 위치를 먼저 지정하세요.');
  if (String(hit.buildingId) !== String(state.building?.buildingId)) {
    const b = state.buildings.find((x) => String(x.buildingId) === String(hit.buildingId) || normalize(x.buildingName) === normalize(hit.buildingName));
    if (!b) return alert('이 소화기가 있는 건물의 평면도가 없습니다.');
    await loadBuilding(b);
  }
  if (!focusExtinguisher(hit.extinguisherId)) alert('이 소화기가 있는 층의 평면도가 없습니다.');
}

// ───────────────────────── 이벤트 ─────────────────────────
$('buildingSelect').addEventListener('change', () => { const b = state.buildings.find((x) => String(x.buildingId) === $('buildingSelect').value); if (b) loadBuilding(b); });
$('floorList').addEventListener('change', (ev) => { const id = ev.target.dataset?.floorVisible; if (id == null) return; const f = state.floors.find((x) => String(x.floorId) === id); if (f) { f.visible = ev.target.checked; applyVisibility(); } });
$('floorList').addEventListener('click', (ev) => { const id = ev.target.closest('[data-floor-focus]')?.dataset.floorFocus; if (id != null) focusFloor(id); });
$('btnShowAll').addEventListener('click', () => { for (const f of state.floors) f.visible = true; resetView(); });
$('statusChips').addEventListener('click', (ev) => { const k = ev.target.closest('[data-status]')?.dataset.status; if (!k) return; if (state.statusOn.has(k)) state.statusOn.delete(k); else state.statusOn.add(k); applyVisibility(); renderChips(); });
$('btnSearch').addEventListener('click', searchSerial);
$('searchInput').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') searchSerial(); });
for (const id of ['optWalls', 'optHydrants', 'optLabels', 'optFullWalls']) $(id).addEventListener('change', applyVisibility);
$('optGap').addEventListener('input', () => { state.explode = Number($('optGap').value); layoutFloors(); });
$('optSize').addEventListener('input', () => { state.size = Number($('optSize').value); for (const f of state.floors) for (const m of [...f.markers, ...f.hydrants]) m.scale.setScalar(state.size * MARKER_BASE); });
$('btnResetView').addEventListener('click', () => { stopWalk(); for (const f of state.floors) f.visible = true; resetView(); });
$('btnAdd').addEventListener('click', () => setAddMode(!state.addMode));
$('stairButtons').addEventListener('click', (ev) => { const i = ev.target.closest('[data-walk]')?.dataset.walk; if (i != null) startWalk(state.stairs[Number(i)]); });
$('infoClose').addEventListener('click', hideInfo);
$('infoDetails').addEventListener('click', () => openExtModal('details'));
$('infoInspectBtn').addEventListener('click', () => openExtModal('inspect'));
$('infoEdit').addEventListener('click', () => openExtModal('edit'));
window.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape') return;
  if (state.walk) stopWalk(); else if (state.addMode) setAddMode(false); else hideInfo();
});

// ───────────────────────── 시작 ─────────────────────────
(async function init() {
  try {
    const [canEdit, bf, exts, navBuildings] = await Promise.all([
      loadEditPermission(), api('/fire-api/maps/building-floors'), apiList('/fire-api/extinguishers?size=3000&page=0'), api('/fire-api/nav/buildings').catch(() => []),
    ]);
    state.canEdit = canEdit;
    $('btnAdd').hidden = !canEdit;
    state.allExts = exts.filter((x) => x.active !== false);
    const modeled = new Set((navBuildings || []).map((b) => String(b.buildingId)));
    state.buildings = (Array.isArray(bf) ? bf : [])
      .filter((b) => Array.isArray(b.floors) && b.floors.length)
      .map((b) => ({ ...b, hasModel: modeled.has(String(b.buildingId)) }))
      .sort((a, b) => (b.hasModel - a.hasModel) || buildingOrder(a.buildingName) - buildingOrder(b.buildingName) || String(a.buildingName).localeCompare(String(b.buildingName), 'ko'));
    if (!state.buildings.length) { $('loading').textContent = '평면도가 등록된 건물이 없습니다.'; return; }
    const qName = normalize(qs.get('buildingName')), qId = qs.get('buildingId');
    const focusId = qs.get('focusType') === 'ext' ? qs.get('focusId') : null;
    const focusExt = focusId ? state.allExts.find((e) => String(e.extinguisherId) === String(focusId)) : null;
    const b = (focusExt && state.buildings.find((x) => String(x.buildingId) === String(focusExt.buildingId)))
      || state.buildings.find((x) => (qId && String(x.buildingId) === qId) || (qName && normalize(x.buildingName) === qName))
      || state.buildings[0];
    await loadBuilding(b);
    $('btn2d').href = `/maps/floor.html?${new URLSearchParams({ buildingName: b.buildingName, floorName: qs.get('floorName') || state.floors[0]?.floorName || '' })}`;
    if (focusExt) focusExtinguisher(focusExt.extinguisherId);
    else if (qs.get('stair')) startWalk(state.stairs.find((s) => String(s.stair.id) === qs.get('stair')));
    else if (qs.get('floorName')) { const f = state.floors.find((x) => normalize(x.floorName) === normalize(qs.get('floorName'))); if (f) focusFloor(f.floorId); }
  } catch (e) {
    console.error(e);
    $('loading').hidden = false;
    $('loading').textContent = `3D 도면을 불러오지 못했습니다. ${e.message || ''}`;
  }
})();
