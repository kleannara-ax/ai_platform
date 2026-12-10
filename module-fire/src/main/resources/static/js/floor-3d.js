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
window.__f3d = { FP, state, loadBuilding: (...a) => loadBuilding(...a) };   // 확인용 (개발자 도구에서 위치·층 보기)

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

// ── 실제 건물처럼 보이게 하는 무늬·재질 (건물이 바뀌어도 같이 쓴다)
function canvasTex(size, repeatM, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / repeatM, 1 / repeatM);
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
/** 천장 — 60 cm 텍스 + 2.4 m 마다 조명 한 칸 */
const ceilTex = canvasTex(256, 2.4, (g, n) => {
  g.fillStyle = '#eceff2'; g.fillRect(0, 0, n, n);
  g.strokeStyle = '#d9dee4'; g.lineWidth = 2;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * n / 4, 0); g.lineTo(i * n / 4, n); g.moveTo(0, i * n / 4); g.lineTo(n, i * n / 4); g.stroke(); }
  g.fillStyle = '#ffffff'; g.fillRect(n / 4 + 6, n / 4 + 6, n / 4 - 12, n / 2 - 12);
  g.strokeStyle = '#c3cad2'; g.strokeRect(n / 4 + 6, n / 4 + 6, n / 4 - 12, n / 2 - 12);
});
/** 방 바닥 — 밝은 나무무늬 장판 */
const woodTex = canvasTex(256, 1.6, (g, n) => {
  const tones = ['#d9c3a3', '#d3bb99', '#dcc8aa', '#cfb692', '#d6bf9d', '#dbc6a6', '#d1b895', '#d8c2a1'];
  for (let i = 0; i < 8; i++) {
    g.fillStyle = tones[i]; g.fillRect(0, i * n / 8, n, n / 8);
    g.strokeStyle = 'rgba(120,90,50,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, i * n / 8); g.lineTo(n, i * n / 8); g.stroke();
    const j = ((i * 37) % 100) / 100 * n; g.beginPath(); g.moveTo(j, i * n / 8); g.lineTo(j, (i + 1) * n / 8); g.stroke();
  }
});
/** 화장실 바닥 — 20 cm 타일 */
const smallTileTex = canvasTex(128, 0.8, (g, n) => {
  g.fillStyle = '#dfe9ee'; g.fillRect(0, 0, n, n);
  g.strokeStyle = '#b9c7cf'; g.lineWidth = 2;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * n / 4, 0); g.lineTo(i * n / 4, n); g.moveTo(0, i * n / 4); g.lineTo(n, i * n / 4); g.stroke(); }
});
MAT.ceiling.map = ceilTex; MAT.ceiling.color.set(0xffffff);
Object.assign(GEO, { unitCyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 20), unitSphere: new THREE.SphereGeometry(0.5, 16, 12) });
Object.assign(MAT, {
  floorRoom: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.7, side: THREE.DoubleSide }),
  floorToilet: new THREE.MeshStandardMaterial({ map: smallTileTex, roughness: 0.4, side: THREE.DoubleSide }),
  floorMachine: new THREE.MeshStandardMaterial({ color: 0xb4bbc4, roughness: 0.95, side: THREE.DoubleSide }),
  baseboard: new THREE.MeshStandardMaterial({ color: 0x8b95a1, roughness: 0.8 }),
  frame: new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.5, metalness: 0.5 }),
  door: new THREE.MeshStandardMaterial({ color: 0xa9825a, roughness: 0.65 }),
  doorSteel: new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.45, metalness: 0.5 }),
  doorGlass: new THREE.MeshStandardMaterial({ color: 0x9fd8f5, roughness: 0.05, transparent: true, opacity: 0.35 }),
  exitSign: new THREE.MeshBasicMaterial({ color: 0x16a34a }),
  stairBody: new THREE.MeshStandardMaterial({ color: 0xcfd5db, roughness: 0.9 }),
  wood: new THREE.MeshStandardMaterial({ color: 0xc8a57a, roughness: 0.6 }),
  woodDark: new THREE.MeshStandardMaterial({ color: 0x7c5a3a, roughness: 0.65 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x8a939e, roughness: 0.4, metalness: 0.7 }),
  fabric: new THREE.MeshStandardMaterial({ color: 0x4f6382, roughness: 0.95 }),
  fabricLight: new THREE.MeshStandardMaterial({ color: 0x9aa7b8, roughness: 0.95 }),
  white: new THREE.MeshStandardMaterial({ color: 0xf1f3f5, roughness: 0.6 }),
  plant: new THREE.MeshStandardMaterial({ color: 0x3f8f4f, roughness: 0.9 }),
  pot: new THREE.MeshStandardMaterial({ color: 0x9c6644, roughness: 0.8 }),
  machine: new THREE.MeshStandardMaterial({ color: 0x66727f, roughness: 0.6, metalness: 0.4 }),
  machineAccent: new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.6 }),
  cardboard: new THREE.MeshStandardMaterial({ color: 0xc9a66b, roughness: 0.9 }),
});
for (const v of [ceilTex, woodTex, smallTileTex, GEO.unitCyl, GEO.unitSphere, ...Object.values(MAT).filter((m) => m.isMaterial)]) SHARED.add(v);
/** 크기·위치를 준 부품 하나 */
function part(geo, mat, x, y, z, sx, sy, sz, ry = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); if (ry) m.rotation.y = ry; return m;
}
const bx = (mat, x, y, z, sx, sy, sz, ry = 0) => part(GEO.unitBox, mat, x, y, z, sx, sy, sz, ry);
/** 두 점 사이 막대 (난간·손잡이) */
function bar(mat, a, b, thick = 0.045) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const m = new THREE.Mesh(GEO.unitBox, mat);
  m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(len, thick, thick);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize());
  return m;
}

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
/**
 * 바닥 범위 — 층마다 크기가 다르다. 편집기에서 '바닥 범위' 방(OUTLINE)을 그렸으면 그 모양이 이 층 바닥이고,
 * 없으면 평면도 이미지 전체(가로 × 세로)를 바닥으로 본다.
 */
function floorOutlines(f) {
  const outs = (f.nav.rooms || []).filter((r) => r.roomType === 'OUTLINE' && (r.points || []).length >= 3)
    .map((r) => r.points.map((p) => G.pctToM(f.nav, p.x, p.y)));
  if (outs.length) return outs;
  const W = num(f.nav.widthM, 20), D = num(f.nav.depthM, 12), ox = num(f.nav.offsetXM), oz = num(f.nav.offsetZM);
  return [[{ x: ox - W / 2, z: oz - D / 2 }, { x: ox + W / 2, z: oz - D / 2 }, { x: ox + W / 2, z: oz + D / 2 }, { x: ox - W / 2, z: oz + D / 2 }]];
}
const polyCenter = (poly) => ({ x: poly.reduce((a, p) => a + p.x, 0) / poly.length, z: poly.reduce((a, p) => a + p.z, 0) / poly.length });
function polyShape(poly, holes) {
  const shape = new THREE.Shape(poly.map((p) => new THREE.Vector2(p.x, p.z)));
  for (const h of holes) { const c = polyCenter(h); if (inPoly(c.x, c.z, poly)) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p.x, p.z)))); }
  return shape;
}
function floorShape(f, holes) {
  return f.outlines.map((poly) => polyShape(poly, holes));
}
/** 바닥 — 평면도·타일 두 가지 무늬. 위층으로 올라오는 계단 자리는 구멍. */
function buildSlab(f, holes) {
  const W = num(f.nav.widthM, 20), D = num(f.nav.depthM, 12);
  const shape = floorShape(f, holes);
  const top = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
  const pos = top.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const ox = num(f.nav.offsetXM), oz = num(f.nav.offsetZM);
  for (let i = 0; i < pos.count; i++) { uv[i * 2] = (pos.getX(i) - ox) / W + 0.5; uv[i * 2 + 1] = 1 - ((pos.getZ(i) - oz) / D + 0.5); }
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
  m.position.y = num(f.nav.floorHeightM, 3) - 0.27;   // 위층 바닥판(두께 0.25 m) 바로 밑
  return m;
}
/**
 * 벽 — 문 자리는 끊고 문 위는 상인방(2.1 m 위)만. 바닥에 닿는 조각은 충돌용 선분으로도 둔다.
 * 유리벽은 얇은 유리 + 틀, 일반 벽은 걸레받이, 문은 문틀과 열린 문짝까지 만든다 (details — 건물 안에서만 보인다).
 */
function buildWalls(f) {
  const group = new THREE.Group(), details = new THREE.Group();
  const colliders = [];
  const H = num(f.nav.floorHeightM, 3);
  const doors = (f.nav.doors || []).map((d) => ({ d, p: G.pctToM(f.nav, d.x, d.y), w: num(d.widthM, 0.9), drawn: false }));
  for (const w of f.nav.walls || []) {
    const a = G.pctToM(f.nav, w.x1, w.y1), b = G.pctToM(f.nav, w.x2, w.y2);
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    const ux = dx / len, uz = dz / len, ry = -Math.atan2(uz, ux);
    const t = num(w.thicknessM, 0.2);
    const glass = w.wallType === 'GLASS', railing = w.wallType === 'RAILING';
    const wh = w.heightM != null ? num(w.heightM, H) : (railing ? 1.1 : H);
    const mat = w.wallType === 'EXTERIOR' ? MAT.wallExt : glass ? MAT.glass : railing ? MAT.railing : MAT.wallInt;
    const cuts = [];
    for (const d of doors) {
      const s = (d.p.x - a.x) * ux + (d.p.z - a.z) * uz;
      const off = Math.abs((d.p.x - a.x) * -uz + (d.p.z - a.z) * ux);
      if (off < t / 2 + 0.25 && s > -d.w / 2 && s < len + d.w / 2) {
        cuts.push([Math.max(0, s - d.w / 2), Math.min(len, s + d.w / 2)]);
        if (!d.drawn && s > 0 && s < len) { d.drawn = true; addDoor(details, d.d, { x: a.x + ux * s, z: a.z + uz * s }, { x: ux, z: uz }, d.w, Math.max(t, 0.1), Math.min(2.1, wh)); }
      }
    }
    cuts.sort((p, q) => p[0] - q[0]);
    const pieces = [];
    let cur = 0;
    for (const [s0, s1] of cuts) { if (s0 > cur) pieces.push([cur, s0, 0, wh]); if (wh > 2.1) pieces.push([s0, s1, 2.1, wh]); cur = Math.max(cur, s1); }
    if (cur < len) pieces.push([cur, len, 0, wh]);
    for (const [s0, s1, y0, y1] of pieces) {
      if (s1 - s0 < 0.01) continue;
      const mid = (s0 + s1) / 2, L = s1 - s0, cx = a.x + ux * mid, cz = a.z + uz * mid;
      const m = bx(mat, cx, (y0 + y1) / 2, cz, L, y1 - y0, glass ? 0.03 : t, ry);
      m.userData.wall = { y0, y1 };
      group.add(m);
      if (y0 < 0.3) colliders.push({ ax: a.x + ux * s0, az: a.z + uz * s0, bx: a.x + ux * s1, bz: a.z + uz * s1, half: t / 2 });
      if (glass) {
        // 유리 틀: 아래·위 가로대 + 1.5 m 안쪽 간격 세로대
        const ft = Math.min(Math.max(t, 0.06), 0.1);
        details.add(bx(MAT.frame, cx, y0 + 0.04, cz, L, 0.08, ft, ry), bx(MAT.frame, cx, y1 - 0.03, cz, L, 0.06, ft, ry));
        const n = Math.max(1, Math.ceil(L / 1.5));
        for (let i = 0; i <= n; i++) { const s = s0 + (L * i) / n; details.add(bx(MAT.frame, a.x + ux * s, (y0 + y1) / 2, a.z + uz * s, 0.05, y1 - y0, ft, ry)); }
      } else if (!railing && y0 === 0) {
        details.add(bx(MAT.baseboard, cx, 0.05, cz, L, 0.1, t + 0.02, ry));
      }
    }
  }
  return { group, details, colliders };
}
/** 문 — 문틀 + 80° 열린 문짝 (지나다닐 수 있게 열어 둔 모습). OPENING 은 뚫린 통로라 아무것도 없다 */
function addDoor(group, door, c, u, w, t, h) {
  const type = door.doorType || 'SINGLE';
  if (type === 'OPENING') return;
  const ry = -Math.atan2(u.z, u.x), n = { x: -u.z, z: u.x };
  for (const sgn of [-1, 1]) group.add(bx(MAT.frame, c.x + u.x * sgn * (w / 2 - 0.025), h / 2, c.z + u.z * sgn * (w / 2 - 0.025), 0.05, h, t + 0.04, ry));
  group.add(bx(MAT.frame, c.x, h - 0.025, c.z, w, 0.05, t + 0.04, ry));
  const th = (80 * Math.PI) / 180, mat = type === 'EMERGENCY' ? MAT.doorSteel : MAT.door;
  const leaf = (sgn, L) => {
    // 경첩은 문틀 안쪽 끝, 벽 한쪽 면에 붙는다
    const hx = c.x + u.x * sgn * (w / 2 - 0.05) + n.x * (t / 2), hz = c.z + u.z * sgn * (w / 2 - 0.05) + n.z * (t / 2);
    const e = { x: -sgn * u.x * Math.cos(th) + n.x * Math.sin(th), z: -sgn * u.z * Math.cos(th) + n.z * Math.sin(th) };
    const lry = -Math.atan2(e.z, e.x);
    group.add(bx(mat, hx + e.x * L / 2, (h - 0.06) / 2 + 0.01, hz + e.z * L / 2, L, h - 0.06, 0.04, lry));
    group.add(bx(MAT.metal, hx + e.x * (L - 0.08), 1.0, hz + e.z * (L - 0.08), 0.12, 0.03, 0.09, lry));
    if (type === 'DOUBLE') group.add(bx(MAT.doorGlass, hx + e.x * L / 2, 1.45, hz + e.z * L / 2, L * 0.55, 0.7, 0.045, lry));
  };
  if (type === 'DOUBLE') { leaf(-1, w / 2 - 0.05); leaf(1, w / 2 - 0.05); } else leaf(-1, w - 0.1);
  if (type === 'EMERGENCY') group.add(bx(MAT.exitSign, c.x, h + 0.22, c.z, 0.5, 0.18, t + 0.06, ry));
}
/** 방 바닥 — 방 종류에 따라 다른 바닥재 (방은 나무무늬, 화장실은 작은 타일, 기계실은 콘크리트) */
function buildRoomFloors(f) {
  const g = new THREE.Group();
  const matOf = { ROOM: MAT.floorRoom, TOILET: MAT.floorToilet, MACHINE: MAT.floorMachine };
  for (const r of f.nav.rooms || []) {
    const mat = matOf[r.roomType];
    if (!mat || (r.points || []).length < 3) continue;
    const poly = r.points.map((p) => G.pctToM(f.nav, p.x, p.y));
    const m = new THREE.Mesh(new THREE.ShapeGeometry(polyShape(poly, f.holes)).rotateX(Math.PI / 2), mat);
    m.position.y = 0.018;
    g.add(m);
  }
  return g;
}
/** 집기 — 종류마다 단순한 모양을 조립한다. 높이 0.35 m 이상이면 지나갈 수 없다 */
function buildFurniture(f) {
  const g = new THREE.Group(), colliders = [];
  for (const it of f.nav.furniture || []) {
    g.add(makeFurniture(f, it));
    if (num(it.heightM, 0.7) < 0.35) continue;
    const c = G.furnitureCorners(f.nav, it);
    for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4]; colliders.push({ ax: p.x, az: p.z, bx: q.x, bz: q.z, half: 0.02 }); }
  }
  return { group: g, colliders };
}
function makeFurniture(f, it) {
  const type = G.FURNITURE[it.furnitureType] ? it.furnitureType : 'BOX', def = G.FURNITURE[type];
  const W = num(it.widthM, def[1]), D = num(it.depthM, def[2]), H = num(it.heightM, def[3]);
  const c = G.pctToM(f.nav, it.x, it.y);
  const g = new THREE.Group();
  g.position.set(c.x, 0, c.z); g.rotation.y = -(num(it.angleDeg) * Math.PI) / 180;
  const cyl = (mat, x, y, z, sx, sy, sz) => part(GEO.unitCyl, mat, x, y, z, sx, sy, sz);
  const legs = (mat, h, inset = 0.06, t = 0.05) => { for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.add(bx(mat, i * (W / 2 - inset), h / 2, j * (D / 2 - inset), t, h, t)); };
  switch (type) {
    case 'TABLE':
      g.add(bx(MAT.wood, 0, H - 0.02, 0, W, 0.04, D)); legs(MAT.metal, H - 0.04); break;
    case 'DESK':
      g.add(bx(MAT.wood, 0, H - 0.02, 0, W, 0.04, D)); legs(MAT.metal, H - 0.04);
      g.add(bx(MAT.woodDark, 0, H * 0.62, -D / 2 + 0.03, W - 0.14, H * 0.5, 0.02));
      g.add(bx(MAT.white, W / 2 - 0.26, H - 0.04 - 0.26, 0.02, 0.4, 0.52, D - 0.14)); break;
    case 'ROUND_TABLE':
      g.add(cyl(MAT.wood, 0, H - 0.02, 0, W, 0.04, D), cyl(MAT.metal, 0, (H - 0.04) / 2, 0, 0.09, H - 0.04, 0.09), cyl(MAT.metal, 0, 0.015, 0, W * 0.55, 0.03, D * 0.55)); break;
    case 'CHAIR': {
      const sh = Math.min(0.46, H * 0.55);
      g.add(bx(MAT.fabric, 0, sh, 0, W, 0.06, D)); legs(MAT.metal, sh - 0.03, 0.04, 0.035);
      g.add(bx(MAT.fabric, 0, (sh + H) / 2 + 0.03, -D / 2 + 0.03, W, H - sh - 0.06, 0.05)); break;
    }
    case 'SOFA': {
      const sh = Math.min(0.42, H * 0.55), arm = Math.min(0.18, W * 0.12), back = Math.min(0.22, D * 0.28);
      g.add(bx(MAT.fabric, 0, sh / 2, 0, W, sh, D), bx(MAT.fabric, 0, H / 2, -D / 2 + back / 2, W, H, back));
      for (const i of [-1, 1]) g.add(bx(MAT.fabric, i * (W / 2 - arm / 2), (sh + 0.2) / 2, 0, arm, sh + 0.2, D));
      g.add(bx(MAT.fabricLight, 0, sh + 0.04, back / 2, W - arm * 2 - 0.04, 0.08, D - back - 0.04)); break;
    }
    case 'CABINET':
      g.add(bx(MAT.white, 0, H / 2, 0, W, H, D), bx(MAT.metal, 0, H / 2, D / 2 + 0.003, 0.012, H - 0.06, 0.006));
      for (const i of [-1, 1]) g.add(bx(MAT.metal, i * 0.05, H * 0.55, D / 2 + 0.012, 0.015, 0.14, 0.02)); break;
    case 'SHELF': {
      for (const i of [-1, 1]) g.add(bx(MAT.wood, i * (W / 2 - 0.015), H / 2, 0, 0.03, H, D));
      g.add(bx(MAT.woodDark, 0, H / 2, -D / 2 + 0.008, W - 0.06, H, 0.015));
      const n = Math.max(2, Math.round(H / 0.38));
      for (let i = 0; i <= n; i++) g.add(bx(MAT.wood, 0, 0.04 + ((H - 0.06) * i) / n, 0, W - 0.06, 0.025, D)); break;
    }
    case 'PARTITION':
      g.add(bx(MAT.fabricLight, 0, H / 2 + 0.03, 0, W, H - 0.06, Math.max(0.03, D)), bx(MAT.frame, 0, H - 0.015, 0, W, 0.03, Math.max(0.04, D + 0.01)));
      for (const i of [-1, 1]) g.add(bx(MAT.frame, i * (W / 2 - 0.05), 0.015, 0, 0.08, 0.03, 0.4)); break;
    case 'COUNTER':
      g.add(bx(MAT.woodDark, 0, (H - 0.04) / 2, 0, W - 0.04, H - 0.04, D - 0.06), bx(MAT.white, 0, H - 0.02, 0, W, 0.04, D)); break;
    case 'BED':
      g.add(bx(MAT.woodDark, 0, H * 0.3, 0, W, H * 0.6, D), bx(MAT.white, 0, H * 0.8, 0, W - 0.06, H * 0.4, D - 0.06));
      g.add(bx(MAT.woodDark, -W / 2 + 0.03, H * 0.9, 0, 0.06, H * 1.8, D), bx(MAT.fabricLight, -W / 2 + 0.35, H + 0.06, 0, 0.4, 0.12, D * 0.6)); break;
    case 'PLANT':
      g.add(cyl(MAT.pot, 0, H * 0.16, 0, W * 0.6, H * 0.32, D * 0.6), cyl(MAT.woodDark, 0, H * 0.45, 0, 0.04, H * 0.3, 0.04));
      g.add(part(GEO.unitSphere, MAT.plant, 0, H * 0.7, 0, W, H * 0.6, D)); break;
    case 'MACHINE':
      g.add(bx(MAT.machine, 0, H / 2, 0, W, H, D), bx(MAT.machineAccent, 0, 0.06, 0, W + 0.01, 0.1, D + 0.01));
      g.add(bx(MAT.dark, 0, H * 0.7, D / 2 + 0.006, Math.min(0.5, W * 0.5), Math.min(0.35, H * 0.25), 0.012)); break;
    default:
      g.add(bx(MAT.cardboard, 0, H / 2, 0, W, H, D));
  }
  g.userData.furniture = it;
  return g;
}
/**
 * 계단 — 실제 콘크리트 계단처럼: 한 줄(flight)마다 옆모습(디딤·챌판 톱니 + 아래쪽 비탈)을 밀어낸 몸통,
 * 참은 슬래브, 단 끝마다 미끄럼막이, 양옆 난간(난간동자 + 손잡이). 나선은 가운데 기둥 + 얇은 디딤판 + 바깥 난간.
 */
function buildStair(stair, lower, upper) {
  const lay = G.stairLayout(stair, lower.nav, upper.nav);
  const g = new THREE.Group();
  const r = lay.riser, WAIST = 0.2, RAIL = 0.9;
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (const st of lay.steps) {
    // 단 앞 끝(내려다볼 때 보이는 모서리) 미끄럼막이 — angle 은 그 단에서 오르는 방향
    g.add(bx(MAT.stairNose, st.x - Math.cos(st.angle) * (st.along / 2 - 0.025), st.top + 0.004, st.z - Math.sin(st.angle) * (st.along / 2 - 0.025), 0.05, 0.008, st.across * 0.96, -st.angle));
  }
  if (lay.center) {
    // 나선: 얇은 디딤판 + 가운데 기둥 + 바깥쪽 난간
    const outer = [];
    for (const st of lay.steps) {
      g.add(bx(MAT.stairBody, st.x, st.top - 0.03, st.z, st.along, 0.06, st.across, -st.angle));
      const side = [-1, 1].map((sg) => ({ x: st.x - Math.sin(st.angle) * sg * (st.across / 2 - 0.04), z: st.z + Math.cos(st.angle) * sg * (st.across / 2 - 0.04) }))
        .sort((p, q) => Math.hypot(q.x - lay.center.x, q.z - lay.center.z) - Math.hypot(p.x - lay.center.x, p.z - lay.center.z))[0];
      outer.push(V(side.x, st.top + RAIL, side.z));
      g.add(bar(MAT.railing, V(side.x, st.top, side.z), V(side.x, st.top + RAIL, side.z), 0.025));
    }
    if (outer.length > 1) g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outer), outer.length * 3, 0.025, 6), MAT.railing));
    g.add(part(GEO.unitCyl, MAT.railing, lay.center.x, (lay.rise + 1.1) / 2, lay.center.z, G.SPIRAL_POST * 2, lay.rise + 1.1, G.SPIRAL_POST * 2));
  } else {
    const flights = new Map();
    for (const st of lay.steps) { if (!flights.has(st.flight)) flights.set(st.flight, []); flights.get(st.flight).push(st); }
    for (const steps of flights.values()) {
      const s0 = steps[0], n = steps.length, tread = s0.along, w = s0.across, a = s0.angle;
      const ux = Math.cos(a), uz = Math.sin(a), vx = -uz, vz = ux;
      const y0 = s0.top - r, Lh = n * tread, Rv = n * r, slope = Rv / Lh;
      const A = { x: s0.x - ux * tread / 2, z: s0.z - uz * tread / 2 };
      // 옆모습: 위는 톱니, 아래는 비탈 (바닥 아래로는 내려가지 않게 자른다)
      const prof = [new THREE.Vector2(0, y0)];
      for (let i = 0; i < n; i++) prof.push(new THREE.Vector2(i * tread, y0 + (i + 1) * r), new THREE.Vector2((i + 1) * tread, y0 + (i + 1) * r));
      prof.push(new THREE.Vector2(Lh, Math.max(0, y0 + Rv - r - WAIST)));
      if (y0 - WAIST >= 0) prof.push(new THREE.Vector2(0, y0 - WAIST));
      else { const sx = Math.min(Lh, ((WAIST - y0) * Lh) / Rv); prof.push(new THREE.Vector2(sx, 0), new THREE.Vector2(0, 0)); }
      const geo = new THREE.ExtrudeGeometry(new THREE.Shape(prof), { depth: w, bevelEnabled: false });
      geo.applyMatrix4(new THREE.Matrix4().makeBasis(V(ux, 0, uz), V(0, 1, 0), V(vx, 0, vz)).setPosition(A.x - vx * w / 2, 0, A.z - vz * w / 2));
      g.add(new THREE.Mesh(geo, MAT.stairBody));
      // 난간: 양옆 손잡이(단 끝 선에서 0.9 m 위) + 두 단마다 난간동자
      for (const sg of [-1, 1]) {
        const off = sg * (w / 2 - 0.05);
        const at = (s, y) => V(A.x + ux * s + vx * off, y, A.z + uz * s + vz * off);
        const topY = y0 + Rv + RAIL, railY = (s) => Math.min(topY, y0 + r + RAIL + s * slope);
        g.add(bar(MAT.railing, at(0, railY(0)), at(Lh - tread, topY), 0.05), bar(MAT.railing, at(Lh - tread, topY), at(Lh, topY), 0.05));
        g.add(bar(MAT.railing, at(0, y0), at(0, railY(0)), 0.04), bar(MAT.railing, at(Lh, y0 + Rv), at(Lh, topY), 0.04));
        for (let i = 1; i < n; i += 2) { const s = (i + 0.5) * tread; g.add(bar(MAT.railing, at(s, y0 + (i + 1) * r), at(s, railY(s)), 0.025)); }
      }
    }
    if (lay.landing) {
      const l = lay.landing, th = Math.min(l.top, WAIST);
      g.add(bx(MAT.stairBody, l.x, l.top - th / 2, l.z, l.along, th, l.across, -l.angle));
      for (const [p, q] of lay.landingRails || []) {
        g.add(bar(MAT.railing, V(p.x, l.top + RAIL, p.z), V(q.x, l.top + RAIL, q.z), 0.05), bar(MAT.railing, V(p.x, l.top + 0.45, p.z), V(q.x, l.top + 0.45, q.z), 0.025));
        for (const e of [p, q]) g.add(bar(MAT.railing, V(e.x, l.top, e.z), V(e.x, l.top + RAIL, e.z), 0.04));
      }
    }
  }
  g.userData = { stair, layout: lay };
  return g;
}

/**
 * 계단실 — 실제 계단처럼 둘레를 막는다 (충돌용 선분 + 위층 구멍 둘레 난간).
 * 막는 선은 모양마다 NavGeom.stairLayout 이 준다 (아래층은 첫 단 입구만, 위층은 다 오른 출구만 열린다).
 */
function addStairwell(s, lower, upper, lay) {
  const seg = ([p, q]) => ({ ax: p.x, az: p.z, bx: q.x, bz: q.z, half: 0.05 });
  const offAt = num(lower.nav.elevationM) + lay.rise - 0.9;
  const lowerSegs = lay.guards.lower.map((g) => ({ ...seg(g), maxFeet: offAt })), upperSegs = lay.guards.upper.map(seg);
  lower.colliders.push(...lowerSegs);
  upper.colliders.push(...upperSegs);
  // 위층 구멍 둘레 난간 (보이게)
  for (const c of upperSegs) {
    const len = Math.hypot(c.bx - c.ax, c.bz - c.az);
    if (len < 0.05) continue;
    const ry = -Math.atan2(c.bz - c.az, c.bx - c.ax), mx = (c.ax + c.bx) / 2, mz = (c.az + c.bz) / 2;
    upper.group.add(bx(MAT.railing, mx, 1.08, mz, len, 0.05, 0.06, ry), bx(MAT.railing, mx, 0.06, mz, len, 0.05, 0.04, ry), bx(MAT.doorGlass, mx, 0.57, mz, len, 0.95, 0.015, ry));
    for (const [ex, ez] of [[c.ax, c.az], [c.bx, c.bz]]) upper.group.add(bx(MAT.railing, ex, 0.55, ez, 0.05, 1.1, 0.05, ry));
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
    // 아래층이 위층보다 높게 저장된 계단(위에서 아래로 그린 옛 자료)은 편집기에서 열어 저장하면 바로잡힌다 — 그 전에는 만들지 않는다
    const okStair = (s) => { const lo = byFloorId.get(String(s.lowerFloorId)), up = byFloorId.get(String(s.upperFloorId)); return lo && up && num(up.nav.elevationM) > num(lo.nav.elevationM) + 0.3; };
    const stairsOf = (pred) => (state.model?.stairs || []).filter(pred).filter(okStair)
      .map((s) => G.stairLayout(s, byFloorId.get(String(s.lowerFloorId)).nav, byFloorId.get(String(s.upperFloorId)).nav).footprint);
    for (const f of built) {
      f.group = new THREE.Group();
      f.group.userData.floor = f;
      f.holes = stairsOf((s) => String(s.upperFloorId) === String(f.floorId));
      f.outlines = floorOutlines(f);
      const slab = buildSlab(f, f.holes);
      f.plane = slab.plane; f.slab = slab.body;
      const walls = buildWalls(f);
      f.walls = walls.group; f.details = walls.details; f.colliders = walls.colliders;
      f.ceiling = buildCeiling(f, stairsOf((s) => String(s.lowerFloorId) === String(f.floorId)));
      f.roomFloors = buildRoomFloors(f);
      const furn = buildFurniture(f);
      f.furniture = furn.group; f.colliders.push(...furn.colliders);
      f.group.add(slab.plane, slab.body, f.walls, f.details, f.ceiling, f.roomFloors, f.furniture);
      f.roomTags = [];
      for (const r of f.nav.rooms || []) {
        if (r.roomType === 'OUTLINE') continue;
        const c = r.labelX != null ? { x: r.labelX, y: r.labelY } : G.centroid(r.points || []);
        const m = G.pctToM(f.nav, c.x, c.y);
        const el = document.createElement('div'); el.className = 'f3d-room-tag'; el.textContent = r.roomName;
        const tag = new CSS2DObject(el); tag.position.set(m.x, 2.4, m.z);
        f.group.add(tag); f.roomTags.push(tag);
      }
      const tagEl = document.createElement('div'); tagEl.className = 'f3d-floor-tag';
      f.tagEl = tagEl; f.tag = new CSS2DObject(tagEl);
      f.tag.position.set(num(f.nav.offsetXM) - num(f.nav.widthM) / 2 - 0.5, 0.6, num(f.nav.offsetZM) - num(f.nav.depthM) / 2);
      f.group.add(f.tag);
      buildingRoot.add(f.group);
    }
    for (const s of state.model?.stairs || []) {
      const lower = byFloorId.get(String(s.lowerFloorId)), upper = byFloorId.get(String(s.upperFloorId));
      if (!okStair(s)) continue;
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
  const showHyd = $('optHydrants').checked, showLabels = $('optLabels').checked, planOpt = $('optPlanFloor').checked;
  const focus = state.focusFloorId;
  for (const f of state.floors) {
    let full, dim = false;
    if (walk) {
      full = f === FP.cur || (!!FP.stair && (f === FP.stair.lower || f === FP.stair.upper));
    } else {
      dim = focus != null && String(f.floorId) !== String(focus);
      full = f.visible;
    }
    f.group.visible = !!full;
    const mat = f.plane.material;
    // 평면도는 참고용: 모델이 있는 층은 다시 만든 바닥을 보이고, 모델이 없는 층만 평면도를 깐다
    const planFloor = planOpt || !f.hasModel;
    const want = planFloor ? f.plane.userData.planTex : f.plane.userData.tileTex;
    if (mat.map !== want) { mat.map = want; mat.needsUpdate = true; }
    mat.opacity = dim ? 0.12 : 1;
    f.slab.material.opacity = dim ? 0.08 : 0.95;
    f.slab.visible = !walk || f !== FP.cur || !!FP.stair;
    f.ceiling.visible = walk;
    f.walls.visible = $('optWalls').checked && !dim;
    f.details.visible = f.walls.visible && (walk || $('optFullWalls').checked);
    f.roomFloors.visible = !planFloor && !dim;
    f.furniture.visible = !dim;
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
    return standAtStairBottom(st, 1.6);
  }
  const c = G.pctToM(f1.nav, 50, 50);
  placePlayer(f1, c.x, c.z, 0);
}
/** 계단 앞(아래층)에 서서 계단 쪽을 본다 */
function standAtStairBottom(st, back = 1.0) {
  const d = st.lay.entryDir;
  placePlayer(st.lower, st.lay.bottom.x - d.x * back, st.lay.bottom.z - d.z * back, Math.atan2(-d.x, -d.z));
}
/** 계단을 다 올라 위층에 서서 나가는 쪽을 본다 */
function standAtStairTop(st) {
  const d = st.lay.exitDir;
  placePlayer(st.upper, st.lay.top.x + d.x * 0.4, st.lay.top.z + d.z * 0.4, Math.atan2(-d.x, -d.z));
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
    if (!f.outlines.some((o) => inPoly(x, z, o))) continue;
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
        if (c.maxFeet != null && FP.feet > c.maxFeet) continue;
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
  const ox = num(f.nav.offsetXM), oz = num(f.nav.offsetZM);
  const toPx = (x, z) => [((x - ox) / W + 0.5) * cw, ((z - oz) / D + 0.5) * ch];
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
  const x = num(f.nav.offsetXM) + ((ev.clientX - r.left) / r.width - 0.5) * num(f.nav.widthM);
  const z = num(f.nav.offsetZM) + ((ev.clientY - r.top) / r.height - 0.5) * num(f.nav.depthM);
  placePlayer(f, x, z, null);
});
function goFloor(f) {
  if (!f) return;
  if (state.mode !== 'walk') setMode('walk');
  // 그 층 계단 끝 → 없으면 같은 자리
  const st = state.stairs.find((s) => s.upper === f) || state.stairs.find((s) => s.lower === f);
  if (st) { if (st.upper === f) standAtStairTop(st); else standAtStairBottom(st); }
  else placePlayer(f, FP.x, FP.z, null);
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
  standAtStairBottom(s, 1.6);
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
