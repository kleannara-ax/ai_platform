/* =========================================================================
 * 3D 도면 (maps/floor-3d.html) — 건물 안을 사람이 직접 걸어 다닌다.
 *
 * 기본은 "건물 안 1인칭": 지금 층만 보이고 천장이 있다. 벽에 막히고 문으로 지나가며,
 * 계단에 올라서면 한 단씩 실제로 높이가 오르고 다 오르면 위층이 된다.
 *   PC     : W·S·↑·↓ 앞뒤, A·D 옆걸음, ←·→ 몸 돌리기, 마우스로 끌어 둘러보기, Shift 달리기
 *   모바일 : 왼쪽 아래 가상패드로 걷기, 화면을 끌어 둘러보기
 * "위에서 보기" 로 바꾸면 층을 쌓아 내려다본다.
 *
 * 좌표 규칙 (2D 도면·편집기와 같다)
 *   - 소화기 X, Y 는 그 층 평면도 기준 %. 층 m = ((x/100 - 0.5) × 가로m, (y/100 - 0.5) × 세로m).
 *   - 바닥 텍스처 좌표(uv)도 같은 식 → 바닥을 클릭하면 x = u×100, y = (1−v)×100 (2D 와 같은 값).
 * ========================================================================= */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

const G = window.NavGeom;
const $ = (id) => document.getElementById(id);
const qs = new URLSearchParams(location.search);
const num = G.num;

const EYE = 1.6;          // 눈높이(m)
const RADIUS = 0.28;      // 몸 반지름(m) — 벽에 이만큼 가까이 갈 수 있다
const WALK = 1.5;         // 걷기(m/s)
const RUN = 3.2;          // 달리기(m/s)
const STEP_UP = 0.35;     // 한 번에 오를 수 있는 높이(m) — 계단 한 단(약 0.17 m)은 오르고 벽 같은 턱은 못 오른다
const TURN = 1.9;         // ←·→ 돌기(rad/s)
const CUT_H = 1.3;        // 위에서 볼 때 벽을 자르는 높이(m)
const FOV_WALK = 75;      // 넓어 보이게
const FOV_OVER = 50;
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
function inPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}
/** 점이 회전된 직사각형(계단 한 단·참) 안인가 */
function inBox(x, z, b, margin = 0) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const dx = x - b.x, dz = z - b.z;
  const u = dx * c + dz * s, v = -dx * s + dz * c;
  return Math.abs(u) <= b.along / 2 + margin && Math.abs(v) <= b.across / 2 + margin;
}

// ───────────────────────── 상태 ─────────────────────────
const state = {
  canEdit: false,
  buildings: [],
  building: null,
  model: null,
  floors: [],
  stairs: [],
  allExts: [],
  statusOn: new Set(STATUS_ORDER),
  selected: null,
  focusFloorId: null,
  addMode: false,
  mode: 'walk',          // walk(건물 안) | overview(위에서)
  explode: Number($('optGap').value),
  size: Number($('optSize').value),
};
/** 1인칭 */
const FP = { x: 0, z: 0, feet: 0, vy: 0, yaw: 0, pitch: -0.05, keys: new Set(), joy: { x: 0, y: 0 }, cur: null, stair: null, mapTick: 0 };
window.__f3d = { FP, state };   // 확인용 (개발자 도구에서 위치·층 보기)

// ───────────────────────── Three.js 장면 ─────────────────────────
const viewport = $('viewport');
viewport.tabIndex = 0;
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
viewport.appendChild(renderer.domElement);
const labelRenderer = new CSS2DRenderer();
Object.assign(labelRenderer.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
viewport.appendChild(labelRenderer.domElement);

const scene = new THREE.Scene();
const BG_WALK = new THREE.Color(0xdfe7ef), BG_OVER = new THREE.Color(0x0b1424);
scene.background = BG_WALK;
const camera = new THREE.PerspectiveCamera(FOV_WALK, 1, 0.05, 2000);
camera.rotation.order = 'YXZ';
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.maxPolarAngle = Math.PI * 0.495;
controls.screenSpacePanning = true;
controls.enabled = false;

const hemi = new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 1.0);
sun.position.set(20, 50, 30);
scene.add(sun);
const grid = new THREE.GridHelper(300, 150, 0x1e3a5f, 0x13233a);
grid.position.y = -0.3;
grid.visible = false;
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
  if (state.mode === 'walk') { if (state.floors.length) updateWalk(dt); }
  else {
    if (flight) {
      const k = Math.min(1, (performance.now() - flight.t0) / flight.ms), e = ease(k);
      controls.target.lerpVectors(flight.fromT, flight.toT, e);
      camera.position.lerpVectors(flight.fromP, flight.toP, e);
      if (k >= 1) flight = null;
    }
    controls.update();
  }
  if (state.selected?.object) {
    const ring = state.selected.object.userData.ring;
    if (ring) { const s = 1 + 0.35 * (0.5 + 0.5 * Math.sin(t * 5)); ring.scale.set(s, s, s); }
  }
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
  wallExt: new THREE.MeshStandardMaterial({ color: 0xe8ecf1, roughness: 0.92 }),
  wallInt: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.92 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x9fd8f5, roughness: 0.05, transparent: true, opacity: 0.3 }),
  railing: new THREE.MeshStandardMaterial({ color: 0x9aa5b1, roughness: 0.4, metalness: 0.6 }),
  stair: new THREE.MeshStandardMaterial({ color: 0xd4d9df, roughness: 0.85 }),
  stairNose: new THREE.MeshStandardMaterial({ color: 0xf2b134, roughness: 0.6 }),
  slab: new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.95 }),
  // 천장은 조명 방향과 상관없이 밝게 (아래를 향한 면이 하늘빛을 못 받아 어두워지지 않도록)
  ceiling: new THREE.MeshBasicMaterial({ color: 0xf4f6f8, side: THREE.DoubleSide }),
  status: Object.fromEntries(STATUS_ORDER.map((k) => [k, {
    ring: new THREE.MeshBasicMaterial({ color: STATUS[k].color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
    beam: new THREE.MeshBasicMaterial({ color: STATUS[k].color, transparent: true, opacity: 0.45, depthWrite: false }),
    pin: new THREE.MeshBasicMaterial({ color: STATUS[k].color }),
  }])),
};
const SHARED = new Set([...Object.values(GEO), ...Object.values(MAT).filter((m) => m.isMaterial), ...Object.values(MAT.status).flatMap((s) => Object.values(s))]);
const MARKER_BASE = 0.32;

/** 밝은 바닥 타일 (60 cm) */
const tileCanvas = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#e9edf1'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#e2e7ec'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
  g.strokeStyle = '#cfd6dd'; g.lineWidth = 2; g.strokeRect(0, 0, 128, 128); g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 128); g.moveTo(0, 64); g.lineTo(128, 64); g.stroke();
  return c;
})();

function makeExtinguisher(ext, status) {
  const g = new THREE.Group();
  for (const [geo, mat, x, y, z] of [
    [GEO.body, MAT.red, 0, 0.75, 0], [GEO.shoulder, MAT.red, 0, 1.5, 0], [GEO.band, MAT.label, 0, 0.85, 0],
    [GEO.neck, MAT.dark, 0, 1.98, 0], [GEO.handle, MAT.black, 0.12, 2.16, 0], [GEO.hose, MAT.black, 0, 0, 0],
  ]) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); }
  const ring = new THREE.Mesh(GEO.ring, MAT.status[status].ring); ring.position.y = 0.04; g.add(ring);
  const beam = new THREE.Mesh(GEO.beam, MAT.status[status].beam); beam.position.y = 5.15; g.add(beam);
  const pin = new THREE.Mesh(GEO.pin, MAT.status[status].pin); pin.position.y = 8.2; g.add(pin);
  const el = document.createElement('div'); el.className = 'f3d-ext-tag';
  el.innerHTML = `<i style="background:${STATUS[status].color}"></i>${esc(ext.serialNumber || '#' + ext.extinguisherId)}`;
  const tag = new CSS2DObject(el); tag.position.set(0, 3.0, 0); g.add(tag);
  g.userData = { kind: 'ext', ext, status, ring, beam, pin, tag };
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
function floorShape(f, holes) {
  const W = num(f.nav.widthM, 20), D = num(f.nav.depthM, 12);
  const shape = new THREE.Shape([new THREE.Vector2(-W / 2, -D / 2), new THREE.Vector2(W / 2, -D / 2), new THREE.Vector2(W / 2, D / 2), new THREE.Vector2(-W / 2, D / 2)]);
  for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p.x, p.z))));
  return shape;
}
/** 바닥 — 평면도·타일 두 가지 무늬. 위층으로 올라오는 계단 자리는 구멍. */
function buildSlab(f, holes) {
  const W = num(f.nav.widthM, 20), D = num(f.nav.depthM, 12);
  const shape = floorShape(f, holes);
  const top = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
  const pos = top.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) { uv[i * 2] = pos.getX(i) / W + 0.5; uv[i * 2 + 1] = 1 - (pos.getZ(i) / D + 0.5); }
  top.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const planTex = new THREE.Texture(f.img);
  planTex.colorSpace = THREE.SRGBColorSpace; planTex.anisotropy = renderer.capabilities.getMaxAnisotropy(); planTex.needsUpdate = true;
  const tileTex = new THREE.CanvasTexture(tileCanvas);
  tileTex.colorSpace = THREE.SRGBColorSpace; tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping; tileTex.repeat.set(W / 1.2, D / 1.2);
  tileTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const plane = new THREE.Mesh(top, new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.75, side: THREE.DoubleSide, transparent: true }));
  plane.position.y = 0.012;
  plane.userData = { floor: f, planTex, tileTex };
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.25, bevelEnabled: false }).rotateX(Math.PI / 2), MAT.slab.clone());
  body.material.transparent = true;
  return { plane, body };
}
/** 천장 — 이 층에서 위로 오르는 계단 자리는 뚫는다 (계단실이 위로 트여 보인다) */
function buildCeiling(f, holes) {
  const geo = new THREE.ShapeGeometry(floorShape(f, holes)).rotateX(Math.PI / 2);
  const m = new THREE.Mesh(geo, MAT.ceiling);
  m.position.y = num(f.nav.floorHeightM, 3) - 0.01;
  return m;
}
/** 벽 — 문 자리는 끊고 문 위는 상인방(2.1 m 위)만. 바닥에 닿는 조각은 충돌용 선분으로도 둔다. */
function buildWalls(f) {
  const group = new THREE.Group();
  const colliders = [];
  const H = num(f.nav.floorHeightM, 3);
  const doors = (f.nav.doors || []).map((d) => ({ p: G.pctToM(f.nav, d.x, d.y), w: num(d.widthM, 0.9) }));
  for (const w of f.nav.walls || []) {
    const a = G.pctToM(f.nav, w.x1, w.y1), b = G.pctToM(f.nav, w.x2, w.y2);
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const ux = dx / len, uz = dz / len;
    const t = num(w.thicknessM, 0.2);
    const wh = w.heightM != null ? num(w.heightM, H) : (w.wallType === 'RAILING' ? 1.1 : H);
    const mat = w.wallType === 'EXTERIOR' ? MAT.wallExt : w.wallType === 'GLASS' ? MAT.glass : w.wallType === 'RAILING' ? MAT.railing : MAT.wallInt;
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
      if (y0 < 0.3) colliders.push({ ax: a.x + ux * s0, az: a.z + uz * s0, bx: a.x + ux * s1, bz: a.z + uz * s1, half: t / 2 });
    }
  }
  return { group, colliders };
}
/** 계단 — 한 단씩 쌓고, 참과 양쪽 손잡이 */
function buildStair(stair, lower, upper) {
  const lay = G.stairLayout(stair, lower.nav, upper.nav);
  const g = new THREE.Group();
  for (const st of lay.steps) {
    const m = new THREE.Mesh(GEO.unitBox, MAT.stair);
    m.position.set(st.x, st.top / 2, st.z); m.scale.set(st.along, st.top, st.across); m.rotation.y = -st.angle;
    g.add(m);
    const nose = new THREE.Mesh(GEO.unitBox, MAT.stairNose);
    const dirSign = st.flight === 2 ? 1 : -1;
    nose.position.set(st.x + Math.cos(st.angle) * dirSign * (st.along / 2 - 0.02), st.top + 0.004, st.z + Math.sin(st.angle) * dirSign * (st.along / 2 - 0.02));
    nose.scale.set(0.04, 0.008, st.across * 0.96); nose.rotation.y = -st.angle;
    g.add(nose);
  }
  if (lay.landing) {
    const l = lay.landing;
    const m = new THREE.Mesh(GEO.unitBox, MAT.stair);
    m.position.set(l.x, l.top / 2, l.z); m.scale.set(l.along, l.top, l.across); m.rotation.y = -l.angle;
    g.add(m);
  }
  for (const flight of [1, 2]) {
    const steps = lay.steps.filter((s) => s.flight === flight);
    if (steps.length < 2) continue;
    for (const sideSign of [-1, 1]) {
      const pts = steps.map((s) => new THREE.Vector3(s.x + -Math.sin(s.angle) * sideSign * (s.across / 2 - 0.05), s.top + 0.9, s.z + Math.cos(s.angle) * sideSign * (s.across / 2 - 0.05)));
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.025, 6), MAT.railing));
    }
  }
  g.userData = { stair, layout: lay };
  return g;
}

/**
 * 계단실 — 실제 계단처럼 둘레를 막는다 (충돌용 선분 + 위층 구멍 둘레 난간).
 *   아래층: 첫 단 입구만 열고 나머지 둘레와 두 줄 사이 틈은 막는다 → 참에서 돌아서야 두 번째 줄로 오른다.
 *   위층  : 계단 구멍 둘레에 난간을 두르고, 다 올라와 나오는 쪽만 연다.
 */
function addStairwell(s, lower, upper, lay) {
  const w = lay.width, f0 = lay.footprint[0];
  const at = (a, c) => ({ x: f0.x + lay.dir.x * a + lay.left.x * (c + w / 2), z: f0.z + lay.dir.z * a + lay.left.z * (c + w / 2) });
  const L = num(s.runLengthM, 3.6), ld = num(s.landingDepthM, 1.2), gap = num(s.gapM, 0.2);
  const seg = (p, q) => ({ ax: p.x, az: p.z, bx: q.x, bz: q.z, half: 0.05 });
  const lowerSegs = [], upperSegs = [];
  if (s.shape === 'STRAIGHT') {
    const sides = [seg(at(0, -w / 2), at(L, -w / 2)), seg(at(0, w / 2), at(L, w / 2))];
    lowerSegs.push(...sides, seg(at(L, -w / 2), at(L, w / 2)));
    upperSegs.push(...sides, seg(at(0, -w / 2), at(0, w / 2)));
  } else {
    const off = w + gap, far = L + ld;
    const sides = [seg(at(0, -w / 2), at(far, -w / 2)), seg(at(far, -w / 2), at(far, off + w / 2)), seg(at(far, off + w / 2), at(0, off + w / 2))];
    lowerSegs.push(...sides, seg(at(0, w / 2), at(0, off + w / 2)), seg(at(0, off / 2), at(L, off / 2)));
    upperSegs.push(...sides, seg(at(0, -w / 2), at(0, off - w / 2)), seg(at(0, off / 2), at(L, off / 2)));
  }
  lower.colliders.push(...lowerSegs);
  upper.colliders.push(...upperSegs);
  // 위층 구멍 둘레 난간 (보이게)
  for (const c of upperSegs) {
    const len = Math.hypot(c.bx - c.ax, c.bz - c.az);
    if (len < 0.05) continue;
    const m = new THREE.Mesh(GEO.unitBox, MAT.railing);
    m.position.set((c.ax + c.bx) / 2, 0.55, (c.az + c.bz) / 2);
    m.scale.set(len, 1.1, 0.05);
    m.rotation.y = -Math.atan2(c.bz - c.az, c.bx - c.ax);
    upper.group.add(m);
  }
}

function disposeBuilding() {
  hideInfo();
  buildingRoot.traverse((o) => {
    if (o.isCSS2DObject) o.element?.remove();
    if (o.geometry && !SHARED.has(o.geometry)) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
    for (const m of mats) if (!SHARED.has(m)) { m.map?.dispose(); m.dispose(); }
    if (o.userData?.planTex) { o.userData.planTex.dispose(); o.userData.tileTex.dispose(); }
  });
  for (const c of [...buildingRoot.children]) buildingRoot.remove(c);
  state.floors = []; state.stairs = [];
}

async function loadBuilding(b) {
  $('loading').hidden = false;
  $('loading').textContent = '3D 건물을 만드는 중…';
  disposeBuilding();
  state.building = b;
  state.focusFloorId = null;
  $('titleBuilding').textContent = b.buildingName;
  $('btnEditor').href = `/maps/nav-editor.html?${new URLSearchParams({ buildingName: b.buildingName })}`;
  try {
    state.model = await api(`/fire-api/nav/buildings/${b.buildingId}/model`).catch(() => null);
    const navByFloor = new Map((state.model?.floors || []).map((f) => [String(f.floorId), f]));
    const ordered = [...b.floors].sort((x, y) => floorOrder(x.floorName) - floorOrder(y.floorName));
    const hasBasement = ordered.some((o) => floorOrder(o.floorName) === -1);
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
        nav: nav || { widthM: 30, depthM: Math.round(30 * img.naturalHeight / img.naturalWidth * 10) / 10, floorHeightM: 3, elevationM: order === -1 ? -3 : Math.max(0, i - (hasBasement ? 1 : 0)) * 3, walls: [], doors: [], rooms: [], nodes: [] },
        hydrantData: Array.isArray(data?.hydrants) ? data.hydrants : [],
        markers: [], hydrants: [], visible: true,
      });
    }
    state.floors = built;
    if (!built.length) { $('loading').textContent = '이 건물에는 3D 로 만들 평면도가 없습니다.'; renderSide(); return; }
    const byFloorId = new Map(built.map((f) => [String(f.floorId), f]));
    const stairsOf = (pred) => (state.model?.stairs || []).filter(pred)
      .filter((s) => byFloorId.get(String(s.lowerFloorId)) && byFloorId.get(String(s.upperFloorId)))
      .map((s) => G.stairLayout(s, byFloorId.get(String(s.lowerFloorId)).nav, byFloorId.get(String(s.upperFloorId)).nav).footprint);
    for (const f of built) {
      f.group = new THREE.Group();
      f.group.userData.floor = f;
      f.holes = stairsOf((s) => String(s.upperFloorId) === String(f.floorId));
      const slab = buildSlab(f, f.holes);
      f.plane = slab.plane; f.slab = slab.body;
      const walls = buildWalls(f);
      f.walls = walls.group; f.colliders = walls.colliders;
      f.ceiling = buildCeiling(f, stairsOf((s) => String(s.lowerFloorId) === String(f.floorId)));
      f.group.add(slab.plane, slab.body, f.walls, f.ceiling);
      f.roomTags = [];
      for (const r of f.nav.rooms || []) {
        const c = r.labelX != null ? { x: r.labelX, y: r.labelY } : G.centroid(r.points || []);
        const m = G.pctToM(f.nav, c.x, c.y);
        const el = document.createElement('div'); el.className = 'f3d-room-tag'; el.textContent = r.roomName;
        const tag = new CSS2DObject(el); tag.position.set(m.x, 2.4, m.z);
        f.group.add(tag); f.roomTags.push(tag);
      }
      const tagEl = document.createElement('div'); tagEl.className = 'f3d-floor-tag';
      f.tagEl = tagEl; f.tag = new CSS2DObject(tagEl);
      f.tag.position.set(-num(f.nav.widthM) / 2 - 0.5, 0.6, -num(f.nav.depthM) / 2);
      f.group.add(f.tag);
      buildingRoot.add(f.group);
    }
    for (const s of state.model?.stairs || []) {
      const lower = byFloorId.get(String(s.lowerFloorId)), upper = byFloorId.get(String(s.upperFloorId));
      if (!lower || !upper) continue;
      const mesh = buildStair(s, lower, upper);
      lower.group.add(mesh);
      const lay = mesh.userData.layout;
      state.stairs.push({ stair: s, lower, upper, mesh, lay, boxes: [...lay.steps, ...(lay.landing ? [lay.landing] : [])] });
      addStairwell(s, lower, upper, lay);
    }
    placeMarkers();
    renderSide();
    spawn();
    setMode(state.mode, false);
    $('loading').hidden = true;
    const noModel = built.filter((f) => !f.hasModel).length;
    $('modelNote').hidden = !noModel;
    $('modelNote').textContent = noModel === built.length
      ? '이 건물은 아직 길 안내 모델이 없어 벽이 없습니다. "모델 편집"에서 벽·계단을 그리면 걸어 다닐 수 있습니다.'
      : `모델이 없는 층 ${noModel}개는 벽이 없습니다.`;
  } catch (e) {
    console.error(e);
    $('loading').textContent = `3D 건물을 만들지 못했습니다. ${e.message || ''}`;
  }
}

function placeMarkers() {
  const b = state.building;
  for (const f of state.floors) {
    for (const m of [...f.markers, ...f.hydrants]) { m.traverse((o) => { if (o.isCSS2DObject) o.element?.remove(); }); f.group.remove(m); }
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

function layoutFloors() {
  const extra = state.mode === 'overview' ? state.explode : 0;
  state.floors.forEach((f, i) => { f.group.position.y = num(f.nav.elevationM) + i * extra; });
}

// ───────────────────────── 보기 모드 ─────────────────────────
function setMode(mode, animate = true) {
  state.mode = mode;
  const walk = mode === 'walk';
  $('btnWalk').classList.toggle('active', walk);
  $('btnOverview').classList.toggle('active', !walk);
  $('walkHud').hidden = !walk;
  $('joy').hidden = !walk || !isTouch();
  controls.enabled = !walk;
  camera.fov = walk ? FOV_WALK : FOV_OVER;
  camera.near = walk ? 0.05 : 0.5;
  camera.updateProjectionMatrix();
  scene.background = walk ? BG_WALK : BG_OVER;
  hemi.intensity = walk ? 1.6 : 1.1;
  grid.visible = !walk;
  layoutFloors();
  if (walk) { FP.cur = null; applyVisibility(); viewport.focus(); }
  else { applyVisibility(); resetView(animate); }
}
const isTouch = () => window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

function applyVisibility() {
  const walk = state.mode === 'walk';
  const showHyd = $('optHydrants').checked, showLabels = $('optLabels').checked, planFloor = $('optPlanFloor').checked || !walk;
  const focus = state.focusFloorId;
  for (const f of state.floors) {
    let full, dim = false;
    if (walk) {
      full = f === FP.cur || (FP.stair && (f === FP.stair.lower || f === FP.stair.upper));
    } else {
      dim = focus != null && String(f.floorId) !== String(focus);
      full = f.visible;
    }
    f.group.visible = full;
    const mat = f.plane.material;
    const want = planFloor ? f.plane.userData.planTex : f.plane.userData.tileTex;
    if (mat.map !== want) { mat.map = want; mat.needsUpdate = true; }
    mat.opacity = dim ? 0.12 : 1;
    f.slab.material.opacity = dim ? 0.08 : 0.95;
    f.slab.visible = !walk || f !== FP.cur || !!FP.stair;
    f.ceiling.visible = walk;
    f.walls.visible = $('optWalls').checked && !dim;
    for (const m of f.walls.children) {
      const { y0, y1 } = m.userData.wall;
      const top = (walk || $('optFullWalls').checked) ? y1 : Math.min(y1, CUT_H);
      const vis = top > y0 + 0.01;
      m.visible = vis;
      if (vis) { m.scale.y = top - y0; m.position.y = (y0 + top) / 2; }
    }
    for (const m of f.markers) {
      m.visible = !dim && state.statusOn.has(m.userData.status);
      m.userData.beam.visible = !walk; m.userData.pin.visible = !walk;
      m.userData.tag.visible = walk && m.visible;
    }
    for (const h of f.hydrants) h.visible = !dim && showHyd;
    for (const t of f.roomTags) t.visible = showLabels && !dim;
    f.tagEl.textContent = `${f.floorName} · 소화기 ${f.markers.length}${f.hasModel ? '' : ' · 모델 없음'}`;
    f.tag.visible = showLabels && !dim && !walk;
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

// ───────────────────────── 1인칭 걷기 ─────────────────────────
/** 처음 들어설 자리: 건물 출입구 → 1층 계단 앞 → 1층 가운데 */
function spawn() {
  const f1 = state.floors.find((f) => floorOrder(f.floorName) === 1) || state.floors[0];
  const door = (f1.nav.doors || []).find((d) => d.entrance);
  if (door) {
    const p = G.pctToM(f1.nav, door.x, door.y);
    return placePlayer(f1, p.x, p.z, 0);
  }
  const st = state.stairs.find((s) => s.lower === f1);
  if (st) {
    const back = { x: st.lay.bottom.x - st.lay.dir.x * 1.6, z: st.lay.bottom.z - st.lay.dir.z * 1.6 };
    return placePlayer(f1, back.x, back.z, Math.atan2(-st.lay.dir.x, -st.lay.dir.z));
  }
  placePlayer(f1, 0, 0, 0);
}
function placePlayer(f, x, z, yaw) {
  FP.x = x; FP.z = z; FP.feet = num(f.nav.elevationM); FP.vy = 0;
  if (yaw != null) FP.yaw = yaw;
  FP.cur = null;
}
/** 지금 발 높이에서 서 있는 층 */
function floorAtFeet() {
  let best = null;
  for (const f of state.floors) if (num(f.nav.elevationM) <= FP.feet + 0.6 && (!best || num(f.nav.elevationM) > num(best.nav.elevationM))) best = f;
  return best || state.floors[0];
}
function stairAt(x, z) {
  return state.stairs.find((s) => inPoly(x, z, s.lay.footprint)) || null;
}
/** 발밑 높이: 바닥(계단 구멍 제외)과 계단 단·참 윗면 중, 지금 발보다 STEP_UP 이상 높지 않은 가장 높은 곳 */
function groundAt(x, z) {
  let best = -Infinity;
  for (const f of state.floors) {
    const e = num(f.nav.elevationM);
    if (e > FP.feet + STEP_UP) continue;
    const W = num(f.nav.widthM), D = num(f.nav.depthM);
    if (Math.abs(x) > W / 2 || Math.abs(z) > D / 2) continue;
    if (f.holes.some((h) => inPoly(x, z, h))) continue;
    best = Math.max(best, e);
  }
  for (const s of state.stairs) {
    const base = num(s.lower.nav.elevationM);
    for (const b of s.boxes) {
      const h = base + b.top;
      if (h <= FP.feet + STEP_UP && inBox(x, z, b)) best = Math.max(best, h);
    }
  }
  return best;
}
/** 계단 옆면처럼 높은 턱 — 오를 수 없으면 막는다 */
function blockedByStair(x, z) {
  for (const s of state.stairs) {
    const base = num(s.lower.nav.elevationM);
    for (const b of s.boxes) {
      const h = base + b.top;
      if (h > FP.feet + STEP_UP && base < FP.feet + 1.7 && inBox(x, z, b, RADIUS * 0.6)) return true;
    }
  }
  return false;
}
function pushOutWalls(x, z) {
  const active = state.floors.filter((f) => { const e = num(f.nav.elevationM); return e <= FP.feet + 1.0 && e + num(f.nav.floorHeightM, 3) > FP.feet + 0.3; });
  for (let iter = 0; iter < 3; iter++) {
    for (const f of active) {
      for (const c of f.colliders) {
        const dx = c.bx - c.ax, dz = c.bz - c.az, L2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - c.ax) * dx + (z - c.az) * dz) / L2));
        const px = c.ax + dx * t, pz = c.az + dz * t;
        let ox = x - px, oz = z - pz;
        let d = Math.hypot(ox, oz);
        const need = RADIUS + c.half;
        if (d >= need) continue;
        if (d < 1e-6) { const L = Math.sqrt(L2); ox = -dz / L; oz = dx / L; d = 1e-6; } else { ox /= d; oz /= d; }
        x = px + ox * need; z = pz + oz * need;
      }
    }
  }
  return { x, z };
}
function tryMove(dx, dz) {
  let nx = FP.x + dx, nz = FP.z + dz;
  if (blockedByStair(nx, nz)) {
    if (!blockedByStair(FP.x + dx, FP.z)) nz = FP.z;
    else if (!blockedByStair(FP.x, FP.z + dz)) nx = FP.x;
    else return;
  }
  const p = pushOutWalls(nx, nz);
  if (blockedByStair(p.x, p.z)) return;
  FP.x = p.x; FP.z = p.z;
}
function updateWalk(dt) {
  const k = FP.keys;
  let fwd = ((k.has('KeyW') || k.has('ArrowUp')) ? 1 : 0) - ((k.has('KeyS') || k.has('ArrowDown')) ? 1 : 0) + FP.joy.y;
  let str = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + FP.joy.x;
  FP.yaw += (((k.has('ArrowLeft') || k.has('KeyQ')) ? 1 : 0) - ((k.has('ArrowRight') || k.has('KeyE')) ? 1 : 0)) * TURN * dt;
  const len = Math.hypot(fwd, str);
  if (len > 1) { fwd /= len; str /= len; }
  const speed = (k.has('ShiftLeft') || k.has('ShiftRight')) ? RUN : WALK;
  const fx = -Math.sin(FP.yaw), fz = -Math.cos(FP.yaw), rx = Math.cos(FP.yaw), rz = -Math.sin(FP.yaw);
  const mx = (fx * fwd + rx * str) * speed * dt, mz = (fz * fwd + rz * str) * speed * dt;
  const n = Math.max(1, Math.ceil(Math.hypot(mx, mz) / 0.08));
  for (let i = 0; i < n; i++) tryMove(mx / n, mz / n);

  // 높이: 오를 수 있으면 부드럽게 오르고, 발밑이 비면 떨어진다
  const g = groundAt(FP.x, FP.z);
  if (g > -Infinity) {
    if (g >= FP.feet) { FP.feet += (g - FP.feet) * Math.min(1, dt * 14); FP.vy = 0; }
    else { FP.vy -= 9.8 * dt; FP.feet = Math.max(g, FP.feet + FP.vy * dt); if (FP.feet === g) FP.vy = 0; }
  }
  camera.position.set(FP.x, FP.feet + EYE, FP.z);
  camera.rotation.set(FP.pitch, FP.yaw, 0);

  // 지금 층·계단이 바뀌면 보이는 층을 다시 정한다
  const cur = floorAtFeet(), st = stairAt(FP.x, FP.z);
  if (cur !== FP.cur || st !== FP.stair) {
    FP.cur = cur; FP.stair = st;
    applyVisibility(); renderFloorList();
    $('hudFloor').textContent = `${state.building.buildingName} ${cur.floorName}${st ? ' · 계단' : ''}`;
  }
  FP.mapTick += dt;
  if (FP.mapTick > 0.08) { FP.mapTick = 0; drawMinimap(); }
}

// 키보드
const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
window.addEventListener('keydown', (ev) => {
  if (ev.target.matches?.('input, select, textarea')) return;
  if (ev.key === 'Escape') { if (state.addMode) setAddMode(false); else hideInfo(); return; }
  if (state.mode === 'walk' && MOVE_KEYS.has(ev.code)) { FP.keys.add(ev.code); ev.preventDefault(); }
});
window.addEventListener('keyup', (ev) => FP.keys.delete(ev.code));
window.addEventListener('blur', () => FP.keys.clear());

// 마우스·터치로 둘러보기 (끌기) — 끌지 않고 누르면 소화기 선택·추가
let look = null, downAt = null, hoverRaf = 0;
renderer.domElement.addEventListener('pointerdown', (ev) => {
  viewport.focus();
  downAt = { x: ev.clientX, y: ev.clientY };
  if (state.mode === 'walk') { look = { id: ev.pointerId, x: ev.clientX, y: ev.clientY }; renderer.domElement.setPointerCapture(ev.pointerId); }
});
renderer.domElement.addEventListener('pointermove', (ev) => {
  if (look && ev.pointerId === look.id) {
    const sens = ev.pointerType === 'touch' ? 0.006 : 0.004;
    FP.yaw -= (ev.clientX - look.x) * sens;
    FP.pitch = Math.max(-1.2, Math.min(1.2, FP.pitch - (ev.clientY - look.y) * sens));
    look.x = ev.clientX; look.y = ev.clientY;
    return;
  }
  if (hoverRaf) return;
  hoverRaf = requestAnimationFrame(() => {
    hoverRaf = 0; setPointer(ev);
    const marker = pickMarker();
    renderer.domElement.style.cursor = marker ? 'pointer' : (state.addMode ? 'crosshair' : (state.mode === 'walk' ? 'grab' : ''));
    const p = pickFloorPoint();
    const box = $('hoverInfo');
    if (marker) { const e = marker.object.userData.ext; box.textContent = `${e.serialNumber || '#' + e.extinguisherId} · ${STATUS[marker.object.userData.status].label} · x ${Number(e.x).toFixed(2)}%, y ${Number(e.y).toFixed(2)}%`; box.hidden = false; }
    else if (p) { box.textContent = `${p.floor.floorName} · x ${p.x.toFixed(2)}%, y ${p.y.toFixed(2)}%`; box.hidden = false; }
    else box.hidden = true;
  });
});
renderer.domElement.addEventListener('pointerup', (ev) => {
  if (look && ev.pointerId === look.id) look = null;
  if (!downAt || Math.hypot(ev.clientX - downAt.x, ev.clientY - downAt.y) > 5) { downAt = null; return; }
  downAt = null; setPointer(ev);
  if (state.addMode) { const p = pickFloorPoint(); if (p) openAddAt(p.floor, p.x, p.y); return; }
  const marker = pickMarker();
  if (marker) { select(marker.object, marker.floor); return; }
  hideInfo();
});

// 모바일 가상패드
(function joystick() {
  const pad = $('joy'), knob = $('joyKnob');
  let id = null, cx = 0, cy = 0;
  const R = 46;
  pad.addEventListener('pointerdown', (ev) => {
    id = ev.pointerId; pad.setPointerCapture(id);
    const r = pad.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
    move(ev); ev.preventDefault();
  });
  pad.addEventListener('pointermove', (ev) => { if (ev.pointerId === id) move(ev); });
  const end = (ev) => { if (ev.pointerId !== id) return; id = null; FP.joy.x = 0; FP.joy.y = 0; knob.style.transform = 'translate(-50%, -50%)'; };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  function move(ev) {
    let dx = ev.clientX - cx, dy = ev.clientY - cy;
    const d = Math.hypot(dx, dy);
    if (d > R) { dx = dx / d * R; dy = dy / d * R; }
    knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
    FP.joy.x = dx / R; FP.joy.y = -dy / R;
  }
})();

// 작은 지도 — 지금 층 평면도, 내 위치·방향, 소화기. 누르면 그 자리로 이동.
const mini = $('minimap');
function drawMinimap() {
  const f = FP.cur;
  if (!f || $('minimapWrap').hidden) return;
  const W = num(f.nav.widthM), D = num(f.nav.depthM);
  const cw = mini.width = 220, ch = mini.height = Math.round(220 * D / W);
  const g = mini.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch);
  g.globalAlpha = 0.85; g.drawImage(f.img, 0, 0, cw, ch); g.globalAlpha = 1;
  const toPx = (x, z) => [(x / W + 0.5) * cw, (z / D + 0.5) * ch];
  for (const m of f.markers) {
    const [px, py] = toPx(m.position.x, m.position.z);
    g.fillStyle = STATUS[m.userData.status].color; g.beginPath(); g.arc(px, py, 4, 0, Math.PI * 2); g.fill();
  }
  for (const s of state.stairs) {
    if (s.lower !== f && s.upper !== f) continue;
    g.strokeStyle = '#f59e0b'; g.lineWidth = 2; g.beginPath();
    s.lay.footprint.forEach((p, i) => { const [px, py] = toPx(p.x, p.z); if (i) g.lineTo(px, py); else g.moveTo(px, py); });
    g.closePath(); g.stroke();
  }
  const [px, py] = toPx(FP.x, FP.z);
  const fx = -Math.sin(FP.yaw), fz = -Math.cos(FP.yaw);
  g.fillStyle = 'rgba(37,99,235,.25)'; g.beginPath(); g.moveTo(px, py);
  const a0 = Math.atan2(fz * ch / D, fx * cw / W);
  g.arc(px, py, 26, a0 - 0.6, a0 + 0.6); g.closePath(); g.fill();
  g.fillStyle = '#2563eb'; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(px, py, 5, 0, Math.PI * 2); g.fill(); g.stroke();
}
mini.addEventListener('click', (ev) => {
  const f = FP.cur; if (!f) return;
  const r = mini.getBoundingClientRect();
  const x = ((ev.clientX - r.left) / r.width - 0.5) * num(f.nav.widthM), z = ((ev.clientY - r.top) / r.height - 0.5) * num(f.nav.depthM);
  placePlayer(f, x, z, null);
});
function goFloor(f) {
  if (!f) return;
  if (state.mode !== 'walk') setMode('walk');
  // 그 층 계단 끝 → 없으면 같은 자리
  const st = state.stairs.find((s) => s.upper === f) || state.stairs.find((s) => s.lower === f);
  if (st) {
    const p = st.upper === f ? st.lay.top : st.lay.bottom;
    const back = st.upper === f ? { x: p.x - st.lay.dir.x * 0.8, z: p.z - st.lay.dir.z * 0.8 } : { x: p.x - st.lay.dir.x * 1.2, z: p.z - st.lay.dir.z * 1.2 };
    placePlayer(f, back.x, back.z, null);
  } else placePlayer(f, FP.x, FP.z, null);
}

// ───────────────────────── 선택 · 정보 창 ─────────────────────────
function select(object, floor) {
  if (state.selected?.object?.userData.ring) state.selected.object.userData.ring.scale.set(1, 1, 1);
  state.selected = { object, floor, ext: object.userData.ext };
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
  state.selected = null;
  $('infoCard').hidden = true;
}
function openExtModal(mode) {
  const sel = state.selected;
  if (!sel || !window.FireWebExtinguisherModal) return;
  FP.keys.clear();
  window.FireWebExtinguisherModal.open({ mode, id: sel.ext.extinguisherId,
    onClose: async ({ reason }) => { if (reason !== 'dismiss' && mode !== 'details') await reloadExtinguishers(sel.ext.extinguisherId); } });
}
async function reloadExtinguishers(keepId) {
  state.allExts = (await apiList('/fire-api/extinguishers?size=3000&page=0')).filter((x) => x.active !== false);
  placeMarkers(); renderSide();
  if (keepId != null) for (const f of state.floors) { const m = f.markers.find((x) => String(x.userData.ext.extinguisherId) === String(keepId)); if (m) { select(m, f); break; } }
}
/** 소화기 앞으로 가서 그쪽을 바라본다 */
function goToExtinguisher(extId) {
  for (const f of state.floors) {
    const m = f.markers.find((x) => String(x.userData.ext.extinguisherId) === String(extId));
    if (!m) continue;
    state.statusOn.add(m.userData.status);
    if (state.mode !== 'walk') setMode('walk');
    // 소화기에서 1.8 m 떨어진 빈 자리를 찾는다 (벽에 밀려나는 방향은 피한다)
    let best = null;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const x = m.position.x + Math.cos(a) * 1.8, z = m.position.z + Math.sin(a) * 1.8;
      const before = { feet: FP.feet };
      FP.feet = num(f.nav.elevationM);
      const p = pushOutWalls(x, z);
      FP.feet = before.feet;
      const moved = Math.hypot(p.x - x, p.z - z);
      if (!best || moved < best.moved) best = { x: p.x, z: p.z, moved };
    }
    placePlayer(f, best.x, best.z, Math.atan2(-(m.position.x - best.x), -(m.position.z - best.z)));
    FP.pitch = -0.25;
    select(m, f);
    renderChips();
    return true;
  }
  return false;
}

// ───────────────────────── 레이캐스트 ─────────────────────────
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
function openAddAt(floor, x, y) {
  if (!state.canEdit) return alert('권한이 필요합니다.');
  const b = state.building;
  setAddMode(false);
  FP.keys.clear();
  window.FireWebExtinguisherModal?.open({ mode: 'edit', add: true, buildingId: b.buildingId, floorId: floor.floorId, buildingName: b.buildingName, floorName: floor.floorName,
    x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), onClose: async ({ reason }) => { if (reason !== 'dismiss') await reloadExtinguishers(); } });
}
function setAddMode(on) {
  state.addMode = on;
  $('btnAdd').classList.toggle('active', on);
  $('modeBanner').hidden = !on;
  $('modeBanner').textContent = '소화기를 놓을 위치를 바닥에서 클릭하세요. 2D 도면과 같은 좌표로 등록됩니다.  [Esc] 취소';
  if (on) hideInfo();
}

// ───────────────────────── 왼쪽 패널 ─────────────────────────
function renderSide() { renderBuildingSelect(); renderFloorList(); renderChips(); renderSearchList(); renderStairs(); }
function renderBuildingSelect() {
  $('buildingSelect').innerHTML = state.buildings.map((b) => `<option value="${esc(b.buildingId)}">${esc(b.buildingName)}${b.hasModel ? ' ●' : ''}</option>`).join('');
  if (state.building) $('buildingSelect').value = String(state.building.buildingId);
}
function renderFloorList() {
  const walk = state.mode === 'walk';
  $('floorList').innerHTML = [...state.floors].reverse().map((f) => {
    const noCoord = (f.exts || []).filter((e) => !hasCoord(e)).length;
    const here = walk ? f === FP.cur : String(f.floorId) === String(state.focusFloorId);
    return `<li class="${here ? 'focused' : ''}">
      <label>${walk ? '' : `<input type="checkbox" data-floor-visible="${esc(f.floorId)}" ${f.visible ? 'checked' : ''}>`} ${esc(f.floorName)}
        <span class="count">${f.markers.length}${noCoord ? ` (+좌표없음 ${noCoord})` : ''}</span></label>
      <button type="button" data-floor-focus="${esc(f.floorId)}">${walk ? '이 층으로' : '이 층'}</button></li>`;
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
  $('stairCard').hidden = !state.stairs.length;
  $('stairButtons').innerHTML = state.stairs.map((s, i) => `<button type="button" class="f3d-btn" data-stair-go="${i}">${esc(s.stair.stairName || '계단')} · ${esc(s.lower.floorName)} → ${esc(s.upper.floorName)}</button>`).join('');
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
  if (!goToExtinguisher(hit.extinguisherId)) alert('이 소화기가 있는 층의 평면도가 없습니다.');
}

// ───────────────────────── 이벤트 ─────────────────────────
$('buildingSelect').addEventListener('change', () => { const b = state.buildings.find((x) => String(x.buildingId) === $('buildingSelect').value); if (b) loadBuilding(b); });
$('floorList').addEventListener('change', (ev) => { const id = ev.target.dataset?.floorVisible; if (id == null) return; const f = state.floors.find((x) => String(x.floorId) === id); if (f) { f.visible = ev.target.checked; applyVisibility(); } });
$('floorList').addEventListener('click', (ev) => {
  const id = ev.target.closest('[data-floor-focus]')?.dataset.floorFocus; if (id == null) return;
  const f = state.floors.find((x) => String(x.floorId) === String(id));
  if (state.mode === 'walk') goFloor(f);
  else { f.visible = true; state.focusFloorId = f.floorId; applyVisibility(); renderFloorList();
    const c = new THREE.Box3().setFromObject(f.plane).getCenter(new THREE.Vector3()); const r = Math.max(num(f.nav.widthM), num(f.nav.depthM));
    flyTo(c, c.clone().add(new THREE.Vector3(r * 0.1, r * 0.95, r * 0.6))); }
});
$('btnShowAll').addEventListener('click', () => { for (const f of state.floors) f.visible = true; if (state.mode === 'overview') resetView(); });
$('statusChips').addEventListener('click', (ev) => { const k = ev.target.closest('[data-status]')?.dataset.status; if (!k) return; if (state.statusOn.has(k)) state.statusOn.delete(k); else state.statusOn.add(k); applyVisibility(); renderChips(); });
$('btnSearch').addEventListener('click', searchSerial);
$('searchInput').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') searchSerial(); });
for (const id of ['optWalls', 'optHydrants', 'optLabels', 'optFullWalls', 'optPlanFloor']) $(id).addEventListener('change', applyVisibility);
$('optGap').addEventListener('input', () => { state.explode = Number($('optGap').value); layoutFloors(); });
$('optSize').addEventListener('input', () => { state.size = Number($('optSize').value); for (const f of state.floors) for (const m of [...f.markers, ...f.hydrants]) m.scale.setScalar(state.size * MARKER_BASE); });
$('btnWalk').addEventListener('click', () => setMode('walk'));
$('btnOverview').addEventListener('click', () => setMode('overview'));
$('btnResetView').addEventListener('click', () => { if (state.mode === 'walk') { spawn(); } else { for (const f of state.floors) f.visible = true; resetView(); } });
$('btnAdd').addEventListener('click', () => setAddMode(!state.addMode));
$('stairButtons').addEventListener('click', (ev) => {
  const i = ev.target.closest('[data-stair-go]')?.dataset.stairGo; if (i == null) return;
  const s = state.stairs[Number(i)];
  if (state.mode !== 'walk') setMode('walk');
  const back = { x: s.lay.bottom.x - s.lay.dir.x * 1.6, z: s.lay.bottom.z - s.lay.dir.z * 1.6 };
  placePlayer(s.lower, back.x, back.z, Math.atan2(-s.lay.dir.x, -s.lay.dir.z));
  FP.pitch = -0.1;
  viewport.focus();
});
$('btnFloorUp').addEventListener('click', () => { const i = state.floors.indexOf(FP.cur); goFloor(state.floors[i + 1]); });
$('btnFloorDown').addEventListener('click', () => { const i = state.floors.indexOf(FP.cur); goFloor(state.floors[i - 1]); });
$('btnMiniToggle').addEventListener('click', () => { $('minimapWrap').hidden = !$('minimapWrap').hidden; });
$('infoClose').addEventListener('click', hideInfo);
$('infoDetails').addEventListener('click', () => openExtModal('details'));
$('infoInspectBtn').addEventListener('click', () => openExtModal('inspect'));
$('infoEdit').addEventListener('click', () => openExtModal('edit'));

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
    if (qs.get('view') === 'overview') state.mode = 'overview';
    const qName = normalize(qs.get('buildingName')), qId = qs.get('buildingId');
    const focusId = qs.get('focusType') === 'ext' ? qs.get('focusId') : null;
    const focusExt = focusId ? state.allExts.find((e) => String(e.extinguisherId) === String(focusId)) : null;
    const b = (focusExt && state.buildings.find((x) => String(x.buildingId) === String(focusExt.buildingId)))
      || state.buildings.find((x) => (qId && String(x.buildingId) === qId) || (qName && normalize(x.buildingName) === qName))
      || state.buildings[0];
    await loadBuilding(b);
    $('btn2d').href = `/maps/floor.html?${new URLSearchParams({ buildingName: b.buildingName, floorName: qs.get('floorName') || state.floors[0]?.floorName || '' })}`;
    if (focusExt) goToExtinguisher(focusExt.extinguisherId);
    else if (qs.get('floorName')) goFloor(state.floors.find((x) => normalize(x.floorName) === normalize(qs.get('floorName'))));
  } catch (e) {
    console.error(e);
    $('loading').hidden = false;
    $('loading').textContent = `3D 건물을 불러오지 못했습니다. ${e.message || ''}`;
  }
})();
