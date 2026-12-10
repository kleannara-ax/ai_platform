/* =========================================================================
 * 실사 3D 모델 화면 (maps/building-3d.html)
 *
 * 평면도 기반 3D(maps/floor-3d.html)와 따로, 건물을 실제 치수로 직접 모델링해 보여 준다.
 *   걷기      : W·S·↑·↓ 앞뒤, A·D 옆걸음, ←·→ 몸 돌리기, 마우스로 끌어 둘러보기, Shift 달리기 (모바일은 왼쪽 아래 패드)
 *   위에서 보기: 층을 골라 그 층까지만 잘라 내려다본다
 * 소화기는 기존 자료(평면도 % 좌표)를 모델 좌표로 옮겨 그 자리에 세운다.
 * ========================================================================= */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeMaterials, Builder, Walker } from './kit.js?v=20261210m';
import { buildBokji } from './bokji.js?v=20261210m';

const $ = (id) => document.getElementById(id);
const MODELS = { 복지관: buildBokji };

// ───────────────────────── 인증 · API ─────────────────────────
if (!localStorage.getItem('fireweb_user') && !localStorage.getItem('fw_user')) {
  (window.FireWebCsrf?.goLogin || (() => { location.href = '/index.html'; }))();
  throw new Error('로그인 필요');
}
const authHeaders = () => window.FireWebCsrf?.headers({}, 'GET') || {};
async function api(url) {
  const res = await fetch(url, { headers: authHeaders() });
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.success === false) throw new Error(json?.message || `요청 실패 (HTTP ${res.status})`);
  return json?.data;
}
const norm = (v) => String(v || '').replace(/\s+/g, '').toLowerCase();
function floorOrder(name) {
  const s = String(name || '');
  if (/지하|B\s*1|B1/i.test(s)) return -1;
  const m = s.match(/(\d+)/);
  return m ? Number(m[1]) : 1;
}

// ───────────────────────── 장면 ─────────────────────────
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
// 내장 그래픽(Intel 등)은 화면 1배 해상도로, 그 밖은 1.5배까지. 그래도 느리면 frame() 에서 한 단계씩 낮춘다.
const gpuName = (() => { try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : ''); } catch (_) { return ''; } })();
const weakGpu = !gpuName || /Intel|SwiftShader|llvmpipe|Basic Render|Mali|Adreno|PowerVR/i.test(gpuName);
let pixelScale = Math.min(window.devicePixelRatio || 1, weakGpu ? 1 : 1.5);
renderer.setPixelRatio(pixelScale);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xcfe3f2);
scene.add(new THREE.HemisphereLight(0xffffff, 0xe2ded6, 1.2));
const sun = new THREE.DirectionalLight(0xfff4e0, 0.75); sun.position.set(-30, 60, 45); scene.add(sun);
const fill = new THREE.DirectionalLight(0xdfeaff, 0.45); fill.position.set(40, 30, -40); scene.add(fill);

const camera = new THREE.PerspectiveCamera(72, 1, 0.12, 500);
const orbit = new OrbitControls(camera, canvas);
orbit.enabled = false; orbit.enableDamping = true; orbit.maxPolarAngle = Math.PI * 0.49; orbit.minDistance = 8; orbit.maxDistance = 160;

const M = makeMaterials();
const builder = new Builder(M);
const buildingName = new URLSearchParams(location.search).get('buildingName') || '복지관';
const model = (MODELS[buildingName] || buildBokji)(builder);
const groups = builder.build();
for (const g of groups.values()) scene.add(g.body, g.ceil);
const walker = new Walker(builder);
const state = { mode: 'walk', cut: model.levels[model.levels.length - 1].id, labels: [], showLabels: true };

// 방 이름표
function makeLabel(text, color = 'rgba(22,28,38,.82)', onTop = false) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), fs = 44;
  g.font = `600 ${fs}px Pretendard, "Malgun Gothic", sans-serif`;
  const w = Math.ceil(g.measureText(text).width) + 44; c.width = w; c.height = 72;
  g.font = `600 ${fs}px Pretendard, "Malgun Gothic", sans-serif`;
  g.fillStyle = color; g.beginPath(); g.roundRect(0, 0, w, 72, 18); g.fill();
  g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 22, 38);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, depthTest: !onTop, transparent: true }));
  sp.scale.set((w / 72) * 0.3, 0.3, 1);
  return sp;
}
for (const l of builder.labels) {
  const sp = makeLabel(l.text); sp.position.set(l.x, l.y, l.z); sp.userData = l;
  scene.add(sp); state.labels.push(sp);
}

// ───────────────────────── 설비 (소화기 · 소화전 · 에어컨 · 정수기) ─────────────────────────
// 2D 도면(maps/floor.html)과 같은 자료, 같은 좌표(도면 그림의 가로·세로 %)를 쓴다.
const planToWorld = (order, xp, yp) => { const p = model.plans?.[order], f = model.planPx?.[order]; return p && f ? f((xp / 100) * p.w, (yp / 100) * p.h) : null; };
/** 모델 좌표 → 도면 % (planToWorld 의 역. 구간별 변환이라 촘촘히 훑어 가장 가까운 점을 찾는다) */
function worldToPlan(order, x, z) {
  const p = model.plans?.[order], f = model.planPx?.[order]; if (!p || !f) return null;
  let best = [0, 0], bd = Infinity;
  const scan = (x0, x1, y0, y1, n) => { for (let i = 0; i <= n; i++) for (let k = 0; k <= n; k++) { const px = x0 + ((x1 - x0) * i) / n, py = y0 + ((y1 - y0) * k) / n, w = f(px, py), d = (w[0] - x) ** 2 + (w[1] - z) ** 2; if (d < bd) { bd = d; best = [px, py]; } } };
  scan(0, p.w, 0, p.h, 60);
  for (let k = 0, sx = p.w / 60, sy = p.h / 60; k < 4; k++, sx /= 5, sy /= 5) scan(best[0] - sx, best[0] + sx, best[1] - sy, best[1] + sy, 10);
  return bd > 1 ? null : [(best[0] / p.w) * 100, (best[1] / p.h) * 100];
}
const STATUS = { bad: ['불량', '#ef4444'], due: ['교체기한 경과', '#a855f7'], need: ['점검 필요', '#f59e0b'], ok: ['정상', '#22c55e'] };
function extStatus(it) {
  if (it.lastIsFaulty === true) return 'bad';
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (it.replacementDueDate) { const due = new Date(it.replacementDueDate); if (!Number.isNaN(due.getTime()) && due < today) return 'due'; }
  const last = it.lastInspectionDate || it.lastInspection;
  if (!last) return 'need';
  const d = new Date(last); if (Number.isNaN(d.getTime())) return 'need';
  const monthAgo = new Date(); monthAgo.setMonth(monthAgo.getMonth() - 1);
  return d < monthAgo ? 'need' : 'ok';
}
const KINDS = [
  { key: 'ext', label: '소화기', api: '/fire-api/extinguishers', id: 'extinguisherId', color: '#16a34a' },
  { key: 'hyd', label: '소화전', api: '/fire-api/hydrants', id: 'hydrantId', color: '#dc2626' },
  { key: 'air', label: '에어컨', api: '/facility-api/air-conditioners', id: 'equipmentId', color: '#0284c7' },
  { key: 'water', label: '정수기', api: '/facility-api/water-purifiers', id: 'equipmentId', color: '#0d9488' },
];
const G = { cyl: new THREE.CylinderGeometry(0.085, 0.085, 0.46, 12), neck: new THREE.CylinderGeometry(0.03, 0.03, 0.1, 8), box: new THREE.BoxGeometry(1, 1, 1) };
const part = (g, geo, mat, sx, sy, sz, y, z = 0) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(0, y, z); g.add(m); };
/** 어디에 붙는 설비인가: floor 바닥 · wall 벽면 · ceiling 천장 · back 바닥(가까운 벽에 등을 댐) */
function mountOf(kind, it) {
  if (kind === 'hyd') return 'wall';
  if (kind === 'water') return 'back';
  if (kind === 'air') {
    const t = String(it.equipmentType || '');
    if (/시스템|천장|천정|카세트|4\s*way/i.test(t)) return 'ceiling';
    if (/벽걸이/.test(t)) return 'wall';
    return 'back';
  }
  return 'floor';
}
const DEPTH = { hyd: 0.2, air: 0.22, water: 0.36, airStand: 0.4 };
/** 설비 모양. 앞면은 +Z. ceil = 그 자리 천장 높이(바닥 기준). 돌려주는 값은 이름표를 달 높이 */
function buildProp(g, kind, it, ceil) {
  if (kind === 'ext') { part(g, G.cyl, M.red, 1, 1, 1, 0.23); part(g, G.neck, M.black, 1, 1, 1, 0.51); return 0.95; }
  if (kind === 'hyd') { part(g, G.box, M.red, 0.64, 1.1, 0.2, 0.75); part(g, G.box, M.steel, 0.54, 0.62, 0.02, 0.58, 0.1); part(g, G.box, M.signYellow, 0.4, 0.1, 0.02, 1.16, 0.1); return 1.6; }
  if (kind === 'water') { part(g, G.box, M.aircon, 0.34, 1.05, 0.36, 0.525); part(g, G.box, M.waterBlue, 0.34, 0.14, 0.36, 1.12); part(g, G.box, M.black, 0.2, 0.26, 0.02, 0.8, 0.185); return 1.5; }
  const m = mountOf(kind, it);
  if (m === 'ceiling') { part(g, G.box, M.aircon, 0.86, 0.07, 0.86, ceil - 0.035); part(g, G.box, M.dark, 0.56, 0.02, 0.56, ceil - 0.075); return ceil - 0.4; }
  if (m === 'wall') { part(g, G.box, M.aircon, 0.86, 0.3, 0.22, 2.3); part(g, G.box, M.dark, 0.8, 0.03, 0.2, 2.16); return 1.9; }
  part(g, G.box, M.aircon, 0.56, 1.85, 0.4, 0.925); part(g, G.box, M.dark, 0.5, 0.3, 0.02, 1.6, 0.2); return 2.1;
}
const probe = new Walker(builder); probe.RADIUS = 0.14;
state.equip = []; state.show = { ext: true, hyd: true, air: true, water: true }; state.counts = {};
const spotCount = new Map();   // 같은 좌표에 여러 대가 등록된 자리
async function loadKind(k) {
  const d = await api(`${k.api}?size=3000&page=0`);
  const rows = (Array.isArray(d) ? d : (d?.content || [])).filter((x) => x.active !== false && x.isActive !== false && norm(x.buildingName) === norm(model.name));
  let n = 0, skipped = 0;
  for (const e of rows) {
    const order = floorOrder(e.floorName), level = model.levels.find((l) => l.order === order);
    const w = e.x == null || e.y == null || !level ? null : planToWorld(order, Number(e.x), Number(e.y));
    if (!w) { skipped++; continue; }
    // 같은 좌표에 여러 대면 옆에 나란히 세우고 이름표는 위로 쌓는다
    const spot = `${order}|${w[0].toFixed(2)}|${w[1].toFixed(2)}`, nth = spotCount.get(spot) || 0; spotCount.set(spot, nth + 1);
    const mount = mountOf(k.key, e);
    let x, z, rotY = 0;
    // 벽면 설비는 1.5 m 안 벽에, 없으면 3 m 까지 찾아 붙인다 (허공에 뜨지 않게)
    const wall = mount === 'wall' ? probe.nearestWall(w[0], w[1], 1.5, level.y) || probe.nearestWall(w[0], w[1], 3.0, level.y)
      : mount === 'back' ? probe.nearestWall(w[0], w[1], 0.8, level.y) : null;
    if (wall) {
      // 벽면에 붙인다: 벽 표면에서 설비 두께 절반만큼 앞, 앞면은 방 쪽
      const dep = k.key === 'air' && mount === 'back' ? DEPTH.airStand : DEPTH[k.key] || 0.3;
      const off = wall.r + dep / 2 + 0.01, side = nth * (k.key === 'hyd' ? 0.75 : 0.5);
      x = wall.px + wall.nx * off - wall.nz * side; z = wall.pz + wall.nz * off + wall.nx * side;
      rotY = Math.atan2(wall.nx, wall.nz);
    } else {
      probe.feet = level.y; [x, z] = probe.pushOut(w[0] + nth * 0.2, w[1]);   // 벽 속에 묻히면 벽 밖으로만 살짝 민다
    }
    // 계단 위에 찍힌 점은 그 자리 계단 높이에 세운다
    const hs = probe.heightsAt(x, z).map((h) => h.y).filter((y) => Math.abs(y - level.y) <= 2.2);
    const gy = hs.length ? hs.reduce((p0, c) => (Math.abs(c - level.y) < Math.abs(p0 - level.y) ? c : p0)) : level.y;
    const ceilY = probe.ceilingAt(x, z, gy);
    const ceil = ceilY == null ? 2.9 : Math.min(4.5, ceilY - gy);
    const g = new THREE.Group(), body = new THREE.Group(), labelY = buildProp(body, k.key, e, ceil);
    body.rotation.y = rotY; g.add(body);
    const bad = k.key === 'ext' ? extStatus(e) : (e.lastIsFaulty === true ? 'bad' : null);
    const name = e.serialNumber || e.equipmentCode || `#${e[k.id]}`;
    // 이름표 두 장: 멀리서는 번호만(짧게), 가까이 가면 종류·상태까지
    const col = bad && bad !== 'ok' ? STATUS[bad][1] : k.color;
    const tag = makeLabel(/^[A-Za-z]+-\d+$/.test(name) ? name : `${k.label} ${name}`, col, true);
    const tagFull = makeLabel(`${k.label} ${name}${bad && bad !== 'ok' ? ' · ' + STATUS[bad][0] : ''}`, col, true);
    for (const t of [tag, tagFull]) { t.position.y = labelY; t.scale.multiplyScalar(0.72); t.renderOrder = 20; t.center.set(0.5, 0.5 - nth * 1.12); }
    tagFull.visible = false; g.add(tagFull);
    g.add(tag); g.position.set(x, gy, z);
    g.userData = { kind: k.key, level: level.id, y: level.y, tag, tagFull, tagScale: tag.scale.clone(), tagFullScale: tagFull.scale.clone(), plan: [Number(e.x), Number(e.y)], id: e[k.id], name, item: e, status: bad, mount, rotY, front: wall ? [wall.nx, wall.nz] : null };
    scene.add(g); state.equip.push(g); n++;
  }
  return { n, skipped };
}
async function loadEquipment() {
  for (const g of state.equip) scene.remove(g);   // 다시 읽을 때 전에 세운 것은 치운다
  state.equip.length = 0; spotCount.clear();
  const res = await Promise.allSettled(KINDS.map(loadKind));
  $('extNote').textContent = KINDS.map((k, i) => { const r = res[i]; state.counts[k.key] = r.status === 'fulfilled' ? r.value.n : null; return r.status === 'fulfilled' ? `${k.label} ${r.value.n}${r.value.skipped ? `(좌표 없음 ${r.value.skipped})` : ''}` : `${k.label} 읽기 실패`; }).join(' · ');
  applyVisibility();
}

// ───────────────────────── 설비 누르기 → 정보 · 점검 (2D 도면 화면과 같은 점검 창) ─────────────────────────
const perm = { fire: false, other: false };
(async () => {
  let user = null; try { user = JSON.parse(localStorage.getItem('fireweb_user') || localStorage.getItem('fw_user') || 'null'); } catch (_) { /* 무시 */ }
  const me = String(user?.loginId || '').trim().toLowerCase();
  if (!me) return;
  const has = async (code) => { try { const rows = await api(`/common-api/codes/lookup/${code}`); return Array.isArray(rows) && rows.some((r) => String(r.code || '').trim().toLowerCase() === me); } catch (_) { return false; } };
  [perm.fire, perm.other] = await Promise.all([has('FIRE_PERM'), has('OTHER_PERM')]);
  if (state.selected) showCard(state.selected);
})();
const canInspect = (kind) => (kind === 'air' || kind === 'water' ? perm.other : perm.fire);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ymd = (v) => (v ? String(v).slice(0, 10) : '');
const lastText = (it) => (it.lastInspectionDate ? `${ymd(it.lastInspectionDate)}${it.lastInspectorName ? ` (${it.lastInspectorName})` : ''}` : '점검 이력 없음');
const faultText = (it) => (it.lastIsFaulty === true ? '불량' : it.lastIsFaulty === false ? '정상' : '-');
const MOUNT_TEXT = { floor: '바닥', wall: '벽면', ceiling: '천장', back: '바닥(벽 앞)' };

const selRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 40), new THREE.MeshBasicMaterial({ color: 0x1f4fd8, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
selRing.rotation.x = -Math.PI / 2; selRing.renderOrder = 19; selRing.visible = false; scene.add(selRing);

function showCard(g) {
  state.selected = g;
  const u = g.userData, it = u.item, k = KINDS.find((x) => x.key === u.kind);
  const rows = [];
  if (u.kind === 'ext') {
    rows.push(['번호', u.name], ['종류', it.extinguisherType], ['제조일', ymd(it.manufactureDate).slice(0, 7)], ['교체 기한', ymd(it.replacementDueDate)], ['수량', `${it.quantity || 1}개`]);
  } else if (u.kind === 'hyd') {
    rows.push(['번호', u.name], ['구분', String(it.hydrantType || '').toLowerCase() === 'outdoor' ? '옥외' : '옥내'], ['작동방식', it.operationType === 'Auto' ? '자동' : it.operationType === 'Manual' ? '수동' : it.operationType], ['위치', it.locationDescription]);
  } else {
    rows.push(['번호', it.serialNumber || it.equipmentCode || `#${u.id}`], ['구분', it.equipmentType], ['위치', it.locationDescription]);
  }
  rows.push(['최종 점검', lastText(it)]);
  if (u.kind === 'ext') rows.push(['상태', u.status ? STATUS[u.status][0] : '-']);
  else rows.push(['상태', it.lastInspectionStatus || faultText(it)]);
  if (it.lastIsFaulty === true) rows.push(['고장사유', it.lastFaultReason]);
  if (it.note) rows.push(['메모', it.note]);
  rows.push(['층 · 붙은 곳', `${it.floorName || ''} · ${MOUNT_TEXT[u.mount] || ''}`], ['도면 좌표', `${Number(it.x).toFixed(2)}%, ${Number(it.y).toFixed(2)}%`]);
  $('eqTitle').textContent = `${k.label} ${u.name}`;
  $('eqDot').style.background = u.status && u.status !== 'ok' ? STATUS[u.status][1] : k.color;
  $('eqKv').innerHTML = rows.filter((r) => r[1] !== undefined && r[1] !== null && r[1] !== '').map(([a, b]) => `<div class="k">${esc(a)}</div><div class="v">${esc(b)}</div>`).join('');
  $('eqInspect').hidden = !canInspect(u.kind);
  $('eqGo').hidden = state.mode === 'walk' && Math.hypot(g.position.x - walker.x, g.position.z - walker.z) < 2.5;
  $('eqCard').hidden = false;
  selRing.position.set(g.position.x, g.position.y + 0.03, g.position.z); selRing.visible = true;
}
function hideCard() { state.selected = null; $('eqCard').hidden = true; selRing.visible = false; }
async function reloadAndReselect(kind, id) {
  await loadEquipment();
  const g = state.equip.find((x) => x.userData.kind === kind && String(x.userData.id) === String(id));
  if (g) showCard(g); else hideCard();
}
let frameJob = null;
function closeFrame(saved) {
  $('eqFrameHost').hidden = true; $('eqFrame').src = 'about:blank';
  const job = frameJob; frameJob = null;
  if (saved && job) reloadAndReselect(job.kind, job.id);
}
window.addEventListener('message', (ev) => {
  if (!frameJob || ev.source !== $('eqFrame').contentWindow) return;
  const msg = typeof ev.data === 'string' ? ev.data : String(ev.data?.type || '');
  if (msg.startsWith('fireweb:') && (msg.includes('close') || msg.includes('saved'))) closeFrame(msg.includes('saved'));
});
$('eqFrameHost').addEventListener('click', (e) => { if (e.target === $('eqFrameHost')) closeFrame(false); });
function openAction(action) {
  const g = state.selected; if (!g) return;
  const u = g.userData;
  if (action === 'inspect' && !canInspect(u.kind)) { alert('권한이 필요합니다.'); return; }
  walker.keys.clear();
  const done = async ({ mode, reason } = {}) => { if (reason !== 'dismiss' && mode !== 'details') await reloadAndReselect(u.kind, u.id); };
  if (u.kind === 'ext') { window.FireWebExtinguisherModal?.open({ mode: action, id: u.id, onClose: done }); return; }
  if (u.kind === 'hyd') { window.FireWebHydrantModal?.open({ mode: action, id: u.id, onClose: done }); return; }
  const page = u.kind === 'air' ? '/facility/air-conditioners.html' : '/facility/water-purifiers.html';
  const q = new URLSearchParams({ returnTo: 'floor' });
  if (action === 'inspect') { q.set('inspect', String(u.id)); q.set('embedInspect', '1'); } else { q.set('details', String(u.id)); q.set('embedDetails', '1'); }
  frameJob = { kind: u.kind, id: u.id };
  $('eqFrame').src = `${page}?${q}`; $('eqFrameHost').hidden = false;
}
/** 설비 앞 1.3 m 에 서서 설비를 바라본다 */
function goTo(g) {
  const u = g.userData, p = g.position;
  let dx, dz;
  if (u.front) [dx, dz] = u.front;
  else { dx = (state.mode === 'walk' ? walker.x : camera.position.x) - p.x; dz = (state.mode === 'walk' ? walker.z : camera.position.z) - p.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
  probe.feet = p.y; probe.RADIUS = 0.28;
  const [x, z] = probe.pushOut(p.x + dx * 1.3, p.z + dz * 1.3);
  probe.RADIUS = 0.14;
  setMode('walk');
  walker.place(x, z, p.y, Math.atan2(-(p.x - x), -(p.z - z)));
  if (u.mount === 'ceiling') walker.pitch = 0.55;
  showCard(g);
}
$('eqClose').addEventListener('click', hideCard);
$('eqDetail').addEventListener('click', () => openAction('details'));
$('eqInspect').addEventListener('click', () => openAction('inspect'));
$('eqGo').addEventListener('click', () => { if (state.selected) goTo(state.selected); });

// 누르기: 끌지 않고 짧게 누른 경우만 (끌기는 둘러보기)
const raycaster = new THREE.Raycaster(); let press = null;
const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
canvas.addEventListener('pointerdown', (e) => { press = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; });
canvas.addEventListener('pointerup', (e) => {
  const p = press; press = null;
  if (!p || p.id !== e.pointerId || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 6 || performance.now() - p.t > 700) return;
  const r = canvas.getBoundingClientRect();
  raycaster.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
  // 이름표는 늘 맨 위에 그려지므로 이름표를 눌렀으면 그것을, 아니면 가장 가까운 설비를 고른다
  const hits = raycaster.intersectObjects(state.equip.filter(shown), true).filter((h) => shown(h.object));
  const hit = hits.find((h) => h.object.isSprite) || hits[0];
  if (!hit) return;
  let g = hit.object; while (g.parent && !state.equip.includes(g)) g = g.parent;
  showCard(g);
});

// ───────────────────────── 도면 겹쳐 보기 (좌표가 맞는지 눈으로 확인) ─────────────────────────
state.overlays = new Map(); state.showPlan = false;
function planOverlay(order) {
  if (state.overlays.has(order)) return state.overlays.get(order);
  const p = model.plans?.[order], f = model.planPx?.[order], lv = model.levels.find((l) => l.order === Number(order));
  if (!p || !f || !lv) { state.overlays.set(order, null); return null; }
  const nx = 128, ny = 80, pos = [], uv = [], idx = [];
  for (let k = 0; k <= ny; k++) for (let i = 0; i <= nx; i++) { const u = i / nx, v = k / ny, w = f(u * p.w, v * p.h); pos.push(w[0], lv.y + 0.08, w[1]); uv.push(u, 1 - v); }
  const far = (a, c) => Math.hypot(pos[a * 3] - pos[c * 3], pos[a * 3 + 2] - pos[c * 3 + 2]) > 2.2;   // 구간 경계에서 늘어진 칸은 뺀다
  for (let k = 0; k < ny; k++) for (let i = 0; i < nx; i++) { const a = k * (nx + 1) + i, c = a + 1, d = a + nx + 1, e = d + 1; if (far(a, c) || far(a, d) || far(c, e) || far(d, e)) continue; idx.push(a, d, c, c, d, e); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide })); mesh.renderOrder = 10; mesh.visible = false; scene.add(mesh);
  state.overlays.set(order, mesh);
  const img = new Image();
  img.onload = () => {   // 도면의 선(검정·회색)만 남겨 분홍색으로 칠한다
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
    for (let q = 0; q < a.length; q += 4) { const dark = a[q] + a[q + 1] + a[q + 2] < 600; a[q] = 255; a[q + 1] = 0; a[q + 2] = 190; a[q + 3] = dark ? 235 : 0; }
    g.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; mesh.material.map = t; mesh.material.needsUpdate = true;
  };
  img.src = p.img;
  return mesh;
}

// ───────────────────────── 보기 ─────────────────────────
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
function applyVisibility() {
  const walk = state.mode === 'walk';
  const cutOrder = model.levels.find((l) => l.id === state.cut)?.order ?? 99;
  for (const [id, g] of groups) {
    const lv = model.levels.find((l) => l.id === id);
    if (!lv) { g.body.visible = true; g.ceil.visible = true; continue; }
    g.body.visible = walk || lv.order <= cutOrder;
    g.ceil.visible = walk || lv.order < cutOrder;
  }
  const feet = walker.feet;
  for (const sp of state.labels) {
    const lv = model.levels.find((l) => l.id === sp.userData.level);
    if (!state.showLabels) { sp.visible = false; continue; }
    const dl = Math.hypot(sp.userData.x - walker.x, sp.userData.z - walker.z);
    if (walk) sp.visible = Math.abs(sp.userData.y - 2.35 - feet) < 1.9 && dl < 22 && dl > 1.6;
    else sp.visible = !!lv && lv.id === state.cut;
    const k = walk ? 1 : 3.2; sp.scale.set((sp.material.map.image.width / 72) * 0.3 * k, 0.3 * k, 1);
  }
  for (const g of state.equip) {
    const u = g.userData, dist = Math.hypot(g.position.x - walker.x, g.position.z - walker.z);
    g.visible = state.show[u.kind] && (walk ? Math.abs(u.y - feet) < 2.2 : u.level === state.cut);
    const near = walk && dist < 5;
    u.tag.visible = walk ? dist < 20 && !near : true;   // 이름표는 벽 너머로도 보인다(같은 층, 20 m 안)
    u.tagFull.visible = near;
    u.tag.scale.copy(u.tagScale).multiplyScalar(walk ? Math.max(1, Math.min(2.2, dist / 6)) : 2.6);
    u.tagFull.scale.copy(u.tagFullScale);
  }
  selRing.visible = !!state.selected && state.selected.visible;
  for (const [order, mesh] of state.overlays) if (mesh) mesh.visible = state.showPlan && !walk && model.levels.find((l) => l.id === state.cut)?.order === Number(order);
  if (state.showPlan && !walk) { const o = model.levels.find((l) => l.id === state.cut)?.order; if (o != null) planOverlay(o); }
}
function setMode(mode) {
  state.mode = mode;
  $('btnWalk').classList.toggle('active', mode === 'walk'); $('btnOver').classList.toggle('active', mode === 'over');
  $('pad').hidden = mode !== 'walk' || !matchMedia('(pointer: coarse)').matches; $('btnJump').hidden = $('pad').hidden;
  orbit.enabled = mode === 'over';
  if (mode === 'over') {
    const lv = model.levels.find((l) => l.id === state.cut);
    orbit.target.set(model.center[0], lv.y, model.center[2]);
    camera.fov = 50; camera.position.set(model.center[0] - 6, lv.y + 46, model.center[2] + 38); camera.updateProjectionMatrix();
  } else { camera.fov = 72; camera.updateProjectionMatrix(); }
  renderFloors(); applyVisibility();
}
function currentLevel() {
  let best = model.levels[0];
  for (const l of model.levels) if (l.y <= walker.feet + 1.0) best = l;
  return best;
}
function renderFloors() {
  const cur = state.mode === 'walk' ? currentLevel().id : state.cut;
  $('floors').innerHTML = [...model.levels].reverse().map((l) => `<button type="button" class="b3d-floor${l.id === cur ? ' active' : ''}" data-level="${l.id}">${l.name}</button>`).join('');
}
function goSpot(s) { walker.place(s.x, s.z, s.y, s.yaw); if (state.mode !== 'walk') setMode('walk'); renderFloors(); }

// ───────────────────────── 조작 ─────────────────────────
const KEYS = new Set(['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
window.addEventListener('keydown', (e) => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName || '')) return; if (KEYS.has(e.code)) { if (e.code === 'Space') { if (!e.repeat) walker.jump = true; } else walker.keys.add(e.code); e.preventDefault(); } });
window.addEventListener('keyup', (e) => walker.keys.delete(e.code));
window.addEventListener('blur', () => walker.keys.clear());
let drag = null;
canvas.addEventListener('pointerdown', (e) => { if (state.mode !== 'walk') return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  walker.yaw -= (e.clientX - drag.x) * 0.0042; walker.pitch = Math.max(-1.25, Math.min(1.25, walker.pitch - (e.clientY - drag.y) * 0.0036));
  drag.x = e.clientX; drag.y = e.clientY;
});
const endDrag = (e) => { if (drag && drag.id === e.pointerId) drag = null; };
canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
// 가상 패드
(() => {
  const pad = $('pad'), knob = $('knob'); let id = null;
  const move = (e) => {
    const r = pad.getBoundingClientRect(), R = r.width / 2;
    let dx = (e.clientX - r.left - R) / R, dy = (e.clientY - r.top - R) / R; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    walker.joy.x = dx; walker.joy.y = dy; knob.style.transform = `translate(calc(-50% + ${dx * R * 0.6}px), calc(-50% + ${dy * R * 0.6}px))`;
  };
  const end = (e) => { if (e.pointerId !== id) return; id = null; walker.joy.x = 0; walker.joy.y = 0; knob.style.transform = 'translate(-50%, -50%)'; };
  pad.addEventListener('pointerdown', (e) => { id = e.pointerId; pad.setPointerCapture(id); move(e); });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e); });
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
})();

$('btnWalk').addEventListener('click', () => setMode('walk'));
$('btnOver').addEventListener('click', () => { state.cut = currentLevel().id; setMode('over'); });
$('floors').addEventListener('click', (e) => {
  const id = e.target.closest('[data-level]')?.dataset.level; if (!id) return;
  if (state.mode === 'over') { state.cut = id; setMode('over'); return; }
  const s = model.spots.find((p) => p.y === model.levels.find((l) => l.id === id).y); if (s) goSpot(s);
});
$('spots').innerHTML = model.spots.map((s, i) => `<option value="${i}">${s.name}</option>`).join('');
$('spots').addEventListener('change', (e) => { goSpot(model.spots[Number(e.target.value)]); e.target.blur(); });
for (const k of KINDS) $(`opt_${k.key}`).addEventListener('change', (e) => { state.show[k.key] = e.target.checked; applyVisibility(); });
$('optPlan').addEventListener('change', (e) => { state.showPlan = e.target.checked; if (e.target.checked && state.mode !== 'over') { state.cut = currentLevel().id; setMode('over'); } applyVisibility(); });
$('btnJump').addEventListener('pointerdown', (e) => { e.preventDefault(); walker.jump = true; });
$('optLabels').addEventListener('change', (e) => { state.showLabels = e.target.checked; });
$('title').textContent = `${model.name} 3D 모델`;
$('btnPlan').href = `/maps/floor-3d.html?${new URLSearchParams({ buildingName: model.name })}`;
window.addEventListener('resize', resize);
new ResizeObserver(resize).observe(canvas.parentElement);

// ───────────────────────── 돌리기 ─────────────────────────
walker.place(model.spawn.x, model.spawn.z, model.spawn.y, model.spawn.yaw);
let last = performance.now(), lastLevel = null, hudText = '', planText = '', tick = 0, slowSum = 0, slowN = 0;
function setHud(t) { if (t !== hudText) { hudText = t; $('hud').textContent = t; } }
function frame(now) {
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
  // 느린 기기: 0.75초쯤 평균이 초당 36장 아래면 해상도를 한 단계 낮춘다(창이 가려져 멈춘 동안은 세지 않는다)
  if (raw < 0.25) { slowSum += raw; slowN++; }
  if (slowN >= 45) {
    if (slowSum / slowN > 0.028 && pixelScale > 0.62) { pixelScale = Math.max(0.6, pixelScale * 0.8); renderer.setPixelRatio(pixelScale); resize(); }
    slowSum = 0; slowN = 0;
  }
  if (state.mode === 'walk') {
    walker.update(dt);
    camera.position.set(walker.x, walker.feet + walker.EYE, walker.z);
    camera.rotation.set(walker.pitch, walker.yaw, 0, 'YXZ');
    const lv = currentLevel().id;
    if (lv !== lastLevel) { lastLevel = lv; renderFloors(); }
    if (tick % 20 === 0) { const pc = worldToPlan(currentLevel().order, walker.x, walker.z); planText = pc ? ` · 도면 ${pc[0].toFixed(1)}%, ${pc[1].toFixed(1)}%` : ''; }
    setHud(`${currentLevel().name} · 높이 ${walker.feet.toFixed(1)} m${planText}`);
  } else { orbit.update(); setHud(`${model.levels.find((l) => l.id === state.cut).name} 까지 보기`); }
  if (tick++ % 6 === 0) applyVisibility();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
resize(); setMode('walk'); requestAnimationFrame(frame);
$('loading').hidden = true;
loadEquipment();
window.__b3d = { planToWorld, worldToPlan, loadEquipment, orbit, walker, builder, model, state, groups, camera, scene, setMode, goSpot, renderer, get pixelScale() { return pixelScale; } };
