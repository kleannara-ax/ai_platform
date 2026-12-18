/* =========================================================================
 * 실사 3D 모델 화면 (maps/building-3d.html)
 *
 * 건물을 실제 치수로 직접 모델링해 보여 준다. 설비는 2D 도면(maps/floor.html)과 같은 자료·같은 좌표.
 *   걷기      : W·S·↑·↓ 앞뒤, A·D 옆걸음, ←·→ 몸 돌리기, 마우스로 끌어 둘러보기, Shift 달리기 (모바일은 왼쪽 아래 패드)
 *   위에서 보기: 층을 골라 그 층까지만 잘라 내려다본다
 * 소화기는 기존 자료(평면도 % 좌표)를 모델 좌표로 옮겨 그 자리에 세운다.
 * ========================================================================= */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeMaterials, Builder, Walker } from './kit.js?v=20261218f';
import { buildBokji } from './bokji.js?v=20261218f';
import { STATUS, makeProp, mountOf, depthOf } from './props.js?v=20261218f';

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
// 설비 이름표(HTML) 층 — 캔버스 위에 겹친다.
// three 의 CSS2DRenderer 는 매 장면 전체(1,500개 물체)를 훑고 모든 이름표의 위치·겹침 순서를 다시 쓰므로,
// 설비 이름표만 골라 바뀐 것만 고쳐 쓰는 가벼운 층을 쓴다.
const tagLayer = document.createElement('div');
Object.assign(tagLayer.style, { position: 'absolute', inset: '0', zIndex: '0', pointerEvents: 'none', overflow: 'hidden' });   // zIndex 0: 이름표끼리의 순서가 층 단추·정보 카드 위로 올라오지 않게
canvas.after(tagLayer);
const tagView = { w: 0, h: 0, vp: new THREE.Matrix4(), v: new THREE.Vector3(), tick: 0 };
function renderTags() {
  const { w, h, vp, v } = tagView, hw = w / 2, hh = h / 2;
  vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const sortNow = tagView.tick++ % 10 === 0, shown = sortNow ? [] : null;
  for (const g of state.equip) {
    const u = g.userData;
    let on = g.visible && u.tag.visible;
    if (on) { v.setFromMatrixPosition(u.tag.matrixWorld).applyMatrix4(vp); on = v.z > -1 && v.z < 1 && Math.abs(v.x) < 1.3 && Math.abs(v.y) < 1.3; }
    if (on !== u.tagOn) { u.tagOn = on; u.tagWrap.style.display = on ? '' : 'none'; }
    if (!on) continue;
    const x = Math.round((v.x * hw + hw) * 2) / 2, y = Math.round((-v.y * hh + hh) * 2) / 2;
    if (x !== u.tagX || y !== u.tagY) { u.tagX = x; u.tagY = y; u.tagWrap.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px)`; }
    if (shown) shown.push([v.z, u]);
  }
  if (shown) { shown.sort((a, b) => a[0] - b[0]); shown.forEach(([, u], i) => { const z = shown.length - i; if (u.tagZ !== z) { u.tagZ = z; u.tagWrap.style.zIndex = z; } }); }
}
const orbit = new OrbitControls(camera, canvas);
orbit.enabled = false; orbit.enableDamping = true; orbit.screenSpacePanning = false;   // 끌어 옮기기는 바닥과 나란히 orbit.maxPolarAngle = Math.PI * 0.49; orbit.minDistance = 8; orbit.maxDistance = 160;

const M = makeMaterials();
const builder = new Builder(M);
const buildingName = new URLSearchParams(location.search).get('buildingName') || '복지관';
const model = (MODELS[buildingName] || buildBokji)(builder);
const groups = builder.build();
for (const g of groups.values()) scene.add(g.body, g.ceil, g.inner);
const walker = new Walker(builder);
const state = { mode: 'walk', cut: model.levels[model.levels.length - 1].id, labels: [], showLabels: true, floorCull: true };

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
/** 2D 도면 화면과 같은 규칙: 소화기는 위, 에어컨은 점검 요청 여부, 나머지는 한 달 안 점검 여부 */
function statusOf(kind, it) {
  if (kind === 'ext') return extStatus(it);
  if (it.lastIsFaulty === true) return 'bad';
  if (kind === 'air') return it.inspectionRequested === true ? 'need' : 'ok';
  const last = it.lastInspectionDate || it.lastInspection;
  const d = last ? new Date(last) : null;
  if (!d || Number.isNaN(d.getTime())) return 'need';
  const monthAgo = new Date(); monthAgo.setMonth(monthAgo.getMonth() - 1);
  return d < monthAgo ? 'need' : 'ok';
}
const statusText = (kind, st) => (kind === 'air' && st === 'need' ? '점검 요청됨' : STATUS[st]?.label || '-');
const KINDS = [
  { key: 'ext', label: '소화기', api: '/fire-api/extinguishers', id: 'extinguisherId', color: '#16a34a' },
  { key: 'hyd', label: '소화전', api: '/fire-api/hydrants', id: 'hydrantId', color: '#dc2626' },
  { key: 'air', label: '에어컨', api: '/facility-api/air-conditioners', id: 'equipmentId', color: '#0284c7' },
  { key: 'water', label: '정수기', api: '/facility-api/water-purifiers', id: 'equipmentId', color: '#0d9488' },
];
const probe = new Walker(builder); probe.RADIUS = 0.14;
state.equip = []; state.show = { ext: true, hyd: true, air: true, water: true }; state.counts = {};
const spotCount = new Map();   // 같은 좌표에 여러 대가 등록된 자리
// 설비 목록은 이 건물 것만 받는다(전체 764 KB → 복지관 59 KB). 건물 번호를 못 찾으면 예전처럼 전부 받아 거른다.
let buildingIdP = null;
const buildingId = () => (buildingIdP ||= api('/fire-api/maps/building-floors')
  .then((rows) => (Array.isArray(rows) ? rows : []).find((b) => norm(b.buildingName) === norm(model.name))?.buildingId ?? null)
  .catch(() => null));
async function loadKind(k) {
  const bid = await buildingId();
  const d = await api(`${k.api}?${bid != null ? `buildingId=${encodeURIComponent(bid)}&` : ''}size=3000&page=0`);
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
      const dep = depthOf(k.key, mount);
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
    const st = statusOf(k.key, e), name = e.serialNumber || e.equipmentCode || `#${e[k.id]}`;
    const g = new THREE.Group(), prop = makeProp(k.key, e, mount, ceil, st);
    prop.body.rotation.y = rotY; g.add(prop.body, prop.ring, prop.beam, prop.pin);
    // 이름표(HTML): 상태 점 + 번호. 가까이 가거나 고르면 상태 글자도. 누르면 정보 카드
    const el = document.createElement('div'); Object.assign(el.style, { position: 'absolute', left: '0', top: '0', display: 'none' });
    const tagEl = document.createElement('div'); tagEl.className = 'b3d-tag'; tagEl.style.top = `${-nth * 24}px`;
    tagEl.innerHTML = `<i style="background:${STATUS[st].color}"></i>${esc(name)}<span class="st"> · ${esc(statusText(k.key, st))}</span>`;
    tagEl.title = `${k.label} ${name}`;
    el.appendChild(tagEl);
    const tag = new THREE.Object3D(); tag.position.y = prop.labelY; g.add(tag); tagLayer.appendChild(el);
    tagEl.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    tagEl.addEventListener('click', (ev) => { ev.stopPropagation(); showCard(g); });
    g.position.set(x, gy, z);
    g.userData = { kind: k.key, level: level.id, y: level.y, tag, tagEl, tagWrap: el, tagOn: false, ring: prop.ring, beam: prop.beam, pin: prop.pin, beamOn: prop.beam.visible, plan: [Number(e.x), Number(e.y)], id: e[k.id], name, item: e, status: st, mount, rotY, front: wall ? [wall.nx, wall.nz] : null };
    scene.add(g); state.equip.push(g); n++;
  }
  return { n, skipped };
}
async function loadEquipment() {
  for (const g of state.equip) { scene.remove(g); g.userData.tagWrap.remove(); }   // 다시 읽을 때 전에 세운 것은 치운다
  state.equip.length = 0; spotCount.clear();
  const res = await Promise.allSettled(KINDS.map(loadKind));
  $('extNote').textContent = KINDS.map((k, i) => { const r = res[i]; state.counts[k.key] = r.status === 'fulfilled' ? r.value.n : null; return r.status === 'fulfilled' ? `${k.label} ${r.value.n}${r.value.skipped ? `(좌표 없음 ${r.value.skipped})` : ''}` : `${k.label} 읽기 실패`; }).join(' · ');
  applyVisibility();
  warmTextures();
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
const MOUNT_TEXT = { floor: '바닥', wall: '벽면', ceiling: '천장', back: '바닥(벽 앞)' };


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
  rows.push(['상태', statusText(u.kind, u.status)]);
  if (it.lastIsFaulty === true) rows.push(['고장사유', it.lastFaultReason]);
  if (it.note) rows.push(['메모', it.note]);
  rows.push(['층 · 붙은 곳', `${it.floorName || ''} · ${MOUNT_TEXT[u.mount] || ''}`], ['도면 좌표', `${Number(it.x).toFixed(2)}%, ${Number(it.y).toFixed(2)}%`]);
  $('eqTitle').textContent = `${k.label} ${u.name}`;
  $('eqDot').style.background = STATUS[u.status]?.color || k.color;
  $('eqKv').innerHTML = rows.filter((r) => r[1] !== undefined && r[1] !== null && r[1] !== '').map(([a, b]) => `<div class="k">${esc(a)}</div><div class="v">${esc(b)}</div>`).join('');
  $('eqInspect').hidden = !canInspect(u.kind);
  $('eqGo').hidden = state.mode === 'walk' && Math.hypot(g.position.x - walker.x, g.position.z - walker.z) < 2.5;
  $('eqCard').hidden = false;
  for (const x of state.equip) if (x !== g) x.userData.ring.scale.set(1, 1, 1);
  applyVisibility();
}
function hideCard() { state.selected?.userData.ring.scale.set(1, 1, 1); state.selected = null; $('eqCard').hidden = true; applyVisibility(); }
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
  const far = (a, c) => Math.hypot(pos[a * 3] - pos[c * 3], pos[a * 3 + 2] - pos[c * 3 + 2]) > 3.0;   // 구간 경계에서 늘어진 칸은 뺀다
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
  renderer.setSize(w, h, false); tagView.w = w; tagView.h = h; camera.aspect = w / h; camera.updateProjectionMatrix();
}
const INNER_R = 14;   // 다른 층 집기를 그리는 거리(m)
function applyVisibility() {
  const walk = state.mode === 'walk';
  const cutLv = model.levels.find((l) => l.id === state.cut), cutOrder = cutLv?.order ?? 99, cutIdx = model.levels.indexOf(cutLv);
  // 걷기: 실내(머리 위에 천장)에서는 지금 층에서 두 층 넘게 떨어진 층은 그리지 않는다(지하 1층 ↔ 3층·옥상).
  // 바로 위·아래 층까지만 두면 로비 트인 곳·지하 바깥 창으로 보이던 벽이 빠져서 두 층까지 둔다.
  // 밖(천장 없음: 마당·테라스·바깥 계단)에서는 건물 전체를 그린다.
  const here = walk ? model.levels.indexOf(currentLevel()) : -1;
  const above = walk ? walker.ceilingAt(walker.x, walker.z, walker.feet) : null;
  const indoors = walk && state.floorCull && above !== null;
  const open = above === null || above > walker.feet + 4.3;   // 머리 위가 트였다: 바깥 · 계단실
  for (const [id, g] of groups) {
    const lv = model.levels.find((l) => l.id === id);
    if (!lv) { g.body.visible = true; g.ceil.visible = true; g.inner.visible = true; continue; }
    const idx = model.levels.indexOf(lv), near = !indoors || Math.abs(idx - here) <= 2;
    g.body.visible = walk ? near : lv.order <= cutOrder;
    g.ceil.visible = walk ? near : lv.order < cutOrder;
    // 집기(inner): 지금 층은 전부. 바로 위·아래 층은 머리 위가 트인 곳(계단실·바깥)에 있을 때만 가까운 칸을 그린다. 그보다 먼 층은 그리지 않는다.
    // 위에서 보기: 자른 층과 그 바로 아래 층만 (더 아래는 바닥에 가려 안 보인다)
    const gap = walk ? Math.abs(idx - here) : cutIdx - idx;
    g.inner.visible = g.body.visible && (gap === 0 || (gap === 1 && (!walk || open)));
    const part = walk && gap === 1;
    if (g.inner.visible && (part || g.innerPart)) {
      for (const o of g.inner.children) {
        if (!part) { o.visible = true; continue; }
        const bx = o.userData.box, dx = Math.max(bx[0] - walker.x, 0, walker.x - bx[2]), dz = Math.max(bx[1] - walker.z, 0, walker.z - bx[3]);
        o.visible = dx * dx + dz * dz < INNER_R * INNER_R;
      }
      g.innerPart = part;
    }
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
    g.visible = state.show[u.kind] && (walk ? Math.abs(u.y - feet) < 2.2 && dist < 30 : u.level === state.cut);   // 걷기: 같은 층 30 m 안만
    u.tag.visible = g.visible && (!walk || dist < 20);   // 이름표는 벽 너머로도 보인다(같은 층, 20 m 안)
    const full = state.selected === g || (walk && dist < 5);
    if (u.full !== full) { u.full = full; u.tagEl.classList.toggle('full', full); }
    u.beam.visible = u.beamOn && !walk; u.pin.visible = !walk;   // 빛기둥·공은 위에서 볼 때만
    u.ring.visible = !walk || dist < 14 || state.selected === g;   // 바닥 고리는 가까이서만 (멀면 점으로도 안 보인다)
  }
  for (const [order, mesh] of state.overlays) if (mesh) mesh.visible = state.showPlan && !walk && model.levels.find((l) => l.id === state.cut)?.order === Number(order);
  if (state.showPlan && !walk) { const o = model.levels.find((l) => l.id === state.cut)?.order; if (o != null) planOverlay(o); }
}
function setMode(mode) {
  state.mode = mode;
  $('btnWalk').classList.toggle('active', mode === 'walk'); $('btnOver').classList.toggle('active', mode === 'over');
  $('pad').hidden = !matchMedia('(pointer: coarse)').matches; $('btnJump').hidden = $('pad').hidden || mode !== 'walk'; $('btnRun').hidden = $('btnJump').hidden;   // 패드는 위에서 보기에서도 시점 옮기기에 쓴다
  $('help').textContent = HELP[(matchMedia('(pointer: coarse)').matches ? 't' : 'k') + mode];
  $('fsMode').textContent = mode === 'walk' ? '위에서 보기' : '건물 안 걷기';
  orbit.enabled = mode === 'over';
  if (mode === 'over') {
    const lv = model.levels.find((l) => l.id === state.cut);
    orbit.target.set(model.center[0], lv.y, model.center[2]);
    camera.fov = 50; camera.near = 1; camera.position.set(model.center[0] - 6, lv.y + 46, model.center[2] + 38); camera.updateProjectionMatrix();
  } else { camera.fov = 72; camera.near = 0.12; camera.updateProjectionMatrix(); }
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
const HELP = {
  kwalk: 'W·S·↑·↓ 걷기 · A·D 옆걸음 · ←·→ 돌기 · 마우스로 끌어 둘러보기 · 설비를 누르면 정보·점검 · Shift 달리기 · Space 점프 · 속도 단추로 ×1·×1.5·×2 · 계단은 직접 걸어서 오르내립니다',
  kover: 'W·S·A·D(↑·↓) 시점 옮기기 · ←·→ 돌기 · Shift 빠르게 · 마우스 왼쪽 끌기 돌려 보기 · 오른쪽 끌기 옮기기 · 휠 확대·축소 · 설비를 누르면 정보·점검',
  twalk: '왼쪽 원으로 걷기 · 화면을 끌어 둘러보기 · 설비나 이름표를 누르면 정보·점검 · 오른쪽 층 단추로 층 이동 · 달리기 단추를 켜면 빨라집니다',
  tover: '왼쪽 원으로 시점 옮기기 · 한 손가락 끌기 돌려 보기 · 두 손가락 끌기 옮기기 · 벌리기·오므리기 확대·축소',
};
// 위에서 보기: 키보드·패드로 보는 곳을 바닥과 나란히 옮긴다(멀리서 볼수록 빠르게)
const ovF = new THREE.Vector3(), ovM = new THREE.Vector3();
function moveOverview(dt) {
  const k = walker.keys, j = walker.joy;
  const f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - j.y;
  const r = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + j.x;
  const turn = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
  if (!f && !r && !turn) return;
  ovF.subVectors(orbit.target, camera.position); ovF.y = 0; if (ovF.lengthSq() < 1e-6) ovF.set(0, 0, -1); ovF.normalize();
  const dist = camera.position.distanceTo(orbit.target), sp = Math.max(4, dist * 0.35) * walker.speedMul * (k.has('ShiftLeft') || k.has('ShiftRight') ? 2.2 : 1) * dt;
  ovM.set(ovF.x * f - ovF.z * r, 0, ovF.z * f + ovF.x * r).multiplyScalar(sp);
  const c = model.center, lim = 70;   // 건물에서 너무 멀리 나가지 않게
  ovM.x = Math.max(c[0] - lim, Math.min(c[0] + lim, orbit.target.x + ovM.x)) - orbit.target.x;
  ovM.z = Math.max(c[2] - lim, Math.min(c[2] + lim, orbit.target.z + ovM.z)) - orbit.target.z;
  orbit.target.add(ovM); camera.position.add(ovM);
  if (turn) { const a = -turn * 1.5 * dt; ovM.subVectors(camera.position, orbit.target).applyAxisAngle(THREE.Object3D.DEFAULT_UP, a); camera.position.copy(orbit.target).add(ovM); }
}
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
// 속도: ×1 → ×1.5 → ×2 (브라우저에 기억). 달리기(Shift · 휴대폰 '달리기' 단추)는 고른 속도에서 또 빨라진다
const SPEEDS = [1, 1.5, 2];
function setSpeed(v) {
  walker.speedMul = SPEEDS.includes(v) ? v : 1;
  for (const id of ['btnSpeed', 'fsSpeed']) $(id).textContent = `속도 ×${walker.speedMul}`;
  try { localStorage.setItem('b3d_speed', String(walker.speedMul)); } catch (_) { /* 저장 못 해도 이번엔 적용 */ }
}
const nextSpeed = () => setSpeed(SPEEDS[(SPEEDS.indexOf(walker.speedMul) + 1) % SPEEDS.length]);
$('btnSpeed').addEventListener('click', nextSpeed); $('fsSpeed').addEventListener('click', nextSpeed);
setSpeed(Number(localStorage.getItem('b3d_speed')) || 1);
$('btnRun').addEventListener('click', () => { walker.running = !walker.running; $('btnRun').classList.toggle('on', walker.running); $('btnRun').setAttribute('aria-pressed', String(walker.running)); });
$('optLabels').addEventListener('change', (e) => { state.showLabels = e.target.checked; });
$('title').textContent = `${model.name} 3D 모델`;
// ───────────────────────── 전체 화면 · 휴대폰 ─────────────────────────
// 플랫폼 화면 안(iframe)에서는 전체 화면이 막혀 있어(플랫폼 쪽 설정은 건드리지 않는다) 새 창으로 연다.
const inFrame = (() => { try { return window.top !== window; } catch (_) { return true; } })();
const fsEl = document.documentElement;
const fsOk = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled) && !!(fsEl.requestFullscreen || fsEl.webkitRequestFullscreen);
const fsNow = () => document.fullscreenElement || document.webkitFullscreenElement;
function setImmersive(on) { document.body.classList.toggle('immersive', on); document.body.classList.remove('menu-open'); resize(); }
async function enterFull() {
  if (inFrame && !fsOk) {   // 플랫폼 화면 안 → 같은 화면을 새 창으로(로그인은 그대로 이어진다)
    const u = new URL(location.href); u.searchParams.set('full', '1'); window.open(u.href, '_blank'); return;
  }
  setImmersive(true);
  if (fsOk && !fsNow()) { try { await (fsEl.requestFullscreen ? fsEl.requestFullscreen({ navigationUI: 'hide' }) : fsEl.webkitRequestFullscreen()); } catch (_) { /* 아이폰 등: 화면 가득 채우기만 */ } }
}
function exitFull() { if (fsNow()) (document.exitFullscreen || document.webkitExitFullscreen).call(document).catch?.(() => {}); setImmersive(false); }
const onFsChange = () => { if (!fsNow() && document.body.classList.contains('immersive') && fsWasOn) setImmersive(false); fsWasOn = !!fsNow(); resize(); };
let fsWasOn = false;
document.addEventListener('fullscreenchange', onFsChange); document.addEventListener('webkitfullscreenchange', onFsChange);
$('btnFull').addEventListener('click', enterFull);
$('fsExit').addEventListener('click', exitFull);
$('btnMenu').addEventListener('click', () => document.body.classList.toggle('menu-open'));
$('fsMenu').addEventListener('click', () => document.body.classList.toggle('menu-open'));
$('fsMode').addEventListener('click', () => { if (state.mode === 'walk') { state.cut = currentLevel().id; setMode('over'); } else setMode('walk'); });
$('view').addEventListener('pointerdown', () => document.body.classList.remove('menu-open'));
// ?full=1 (새 창으로 열림): 바로 화면 가득. 진짜 전체 화면은 브라우저 규칙상 한 번 누른 뒤에 켠다
if (new URLSearchParams(location.search).get('full') === '1') {
  setImmersive(true);
  if (fsOk) window.addEventListener('pointerup', () => { if (!fsNow()) fsEl.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}); }, { once: true });
}
$('btn2d').href = `/maps/floor.html?${new URLSearchParams({ buildingName: model.name })}`;
window.addEventListener('resize', resize);
new ResizeObserver(resize).observe(canvas.parentElement);

// ───────────────────────── 돌리기 ─────────────────────────
walker.place(model.spawn.x, model.spawn.z, model.spawn.y, model.spawn.yaw);
let last = performance.now(), lastLevel = null, hudText = '', planText = '', tick = 0, slowSum = 0, slowN = 0;
// HUD 의 도면 좌표는 계산이 1 ms 쯤 걸려, 5 cm 넘게 움직였을 때만 화면이 쉬는 틈에 다시 구한다
const whenIdle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 400 }) : (f) => setTimeout(f, 60);
let planAt = null, planBusy = false;
function updatePlanText() {
  const o = currentLevel().order, x = walker.x, z = walker.z;
  if (planBusy || (planAt && planAt[2] === o && Math.hypot(x - planAt[0], z - planAt[1]) < 0.05)) return;
  planBusy = true;
  whenIdle(() => { const pc = worldToPlan(o, x, z); planText = pc ? ` · 도면 ${pc[0].toFixed(1)}%, ${pc[1].toFixed(1)}%` : ''; planAt = [x, z, o]; planBusy = false; });
}
// 처음 보이는 순간 무늬(텍스처)를 GPU 로 올리느라 한 장이 10~20 ms 끊기던 것 → 미리 올린다
const warmed = new WeakSet();
function warmTextures() {
  scene.traverse((o) => { for (const m of [].concat(o.material || [])) for (const t of [m.map, m.alphaMap, m.emissiveMap]) if (t && !warmed.has(t)) { warmed.add(t); renderer.initTexture(t); } });
}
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
    updatePlanText();
    setHud(`${currentLevel().name} · 높이 ${walker.feet.toFixed(1)} m${planText}`);
  } else { moveOverview(dt); orbit.update(); setHud(`${model.levels.find((l) => l.id === state.cut).name} 까지 보기`); }
  if (tick++ % 6 === 0) applyVisibility();
  // 고른 설비는 바닥 고리가 숨 쉬듯 커졌다 작아진다
  const sel = state.selected?.userData.ring;
  if (sel) { const k = 1 + 0.35 * (0.5 + 0.5 * Math.sin(now / 200)); sel.scale.set(k, 1, k); }
  renderer.render(scene, camera);
  renderTags();
  requestAnimationFrame(frame);
}
resize(); setMode('walk');
// 셰이더·무늬·도형을 '만드는 중' 화면 뒤에서 미리 올려 두고 시작한다 (첫 장면 0.2초 멈춤 없앰)
try { await renderer.compileAsync(scene, camera); } catch (_) { /* 옛 브라우저는 첫 장면에서 만든다 */ }
warmTextures(); camera.position.set(walker.x, walker.feet + walker.EYE, walker.z); renderer.render(scene, camera);
requestAnimationFrame(frame);
$('loading').hidden = true;
// 2D 도면의 '3D 보기'에서 넘어온 층·설비로 바로 간다 (?floorName= · ?focusType=&focusId=)
loadEquipment().then(() => {
  const q = new URLSearchParams(location.search), kind = { aircon: 'air' }[q.get('focusType')] || q.get('focusType'), id = q.get('focusId');
  const g = kind && id ? state.equip.find((x) => x.userData.kind === kind && String(x.userData.id) === String(id)) : null;
  if (g) { goTo(g); showCard(g); return; }
  const lv = q.get('floorName') ? model.levels.find((l) => l.order === floorOrder(q.get('floorName'))) : null;
  const s = lv && model.spots.find((p) => p.y === lv.y);
  if (s) goSpot(s);
});
window.__b3d = { planToWorld, worldToPlan, loadEquipment, orbit, walker, builder, model, state, groups, camera, scene, setMode, goSpot, renderer, get pixelScale() { return pixelScale; } };
