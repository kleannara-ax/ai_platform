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
import { makeMaterials, Builder, Walker } from './kit.js?v=20261210e';
import { buildBokji } from './bokji.js?v=20261210e';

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
const state = { mode: 'walk', cut: model.levels[model.levels.length - 1].id, labels: [], exts: [], showExt: true, showLabels: true };

// 방 이름표
function makeLabel(text, color = 'rgba(22,28,38,.82)') {
  const c = document.createElement('canvas'), g = c.getContext('2d'), fs = 44;
  g.font = `600 ${fs}px Pretendard, "Malgun Gothic", sans-serif`;
  const w = Math.ceil(g.measureText(text).width) + 44; c.width = w; c.height = 72;
  g.font = `600 ${fs}px Pretendard, "Malgun Gothic", sans-serif`;
  g.fillStyle = color; g.beginPath(); g.roundRect(0, 0, w, 72, 18); g.fill();
  g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 22, 38);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, transparent: true }));
  sp.scale.set((w / 72) * 0.3, 0.3, 1);
  return sp;
}
for (const l of builder.labels) {
  const sp = makeLabel(l.text); sp.position.set(l.x, l.y, l.z); sp.userData = l;
  scene.add(sp); state.labels.push(sp);
}

// ───────────────────────── 소화기 ─────────────────────────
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
async function loadExtinguishers() {
  try {
    const d = await api('/fire-api/extinguishers?size=3000&page=0');
    const rows = (Array.isArray(d) ? d : (d?.content || [])).filter((x) => x.active !== false && norm(x.buildingName) === norm(model.name));
    const body = new THREE.CylinderGeometry(0.085, 0.085, 0.46, 12), neck = new THREE.CylinderGeometry(0.03, 0.03, 0.1, 8);
    let n = 0;
    for (const e of rows) {
      if (e.x == null || e.y == null) continue;
      const order = floorOrder(e.floorName), level = model.levels.find((l) => l.order === order), map = model.planToWorld[order];
      if (!level || !map) continue;
      const [x, z] = map(Number(e.x), Number(e.y)), st = extStatus(e);
      const g = new THREE.Group();
      const b1 = new THREE.Mesh(body, M.red); b1.position.y = 0.23;
      const b2 = new THREE.Mesh(neck, M.black); b2.position.y = 0.51;
      const tag = makeLabel(`소화기 ${e.serialNumber || '#' + e.extinguisherId} · ${STATUS[st][0]}`, STATUS[st][1]); tag.position.y = 1.0; tag.scale.multiplyScalar(0.7);
      g.add(b1, b2, tag); g.position.set(x, level.y, z); g.userData = { level: level.id, y: level.y };
      scene.add(g); state.exts.push(g); n++;
    }
    $('extNote').textContent = n ? `소화기 ${n}개 표시 (평면도 좌표를 옮긴 어림 위치)` : '표시할 소화기 좌표가 없습니다.';
  } catch (e) { $('extNote').textContent = `소화기 자료를 읽지 못했습니다. ${e.message || ''}`; }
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
  for (const g of state.exts) {
    const lv = model.levels.find((l) => l.id === g.userData.level);
    g.visible = state.showExt && (walk ? Math.abs(g.userData.y - feet) < 2.2 : lv.order <= cutOrder && lv.id === state.cut);
  }
}
function setMode(mode) {
  state.mode = mode;
  $('btnWalk').classList.toggle('active', mode === 'walk'); $('btnOver').classList.toggle('active', mode === 'over');
  $('pad').hidden = mode !== 'walk' || !matchMedia('(pointer: coarse)').matches;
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
const KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
window.addEventListener('keydown', (e) => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName || '')) return; if (KEYS.has(e.code)) { walker.keys.add(e.code); e.preventDefault(); } });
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
$('optExt').addEventListener('change', (e) => { state.showExt = e.target.checked; });
$('optLabels').addEventListener('change', (e) => { state.showLabels = e.target.checked; });
$('title').textContent = `${model.name} 3D 모델`;
$('btnPlan').href = `/maps/floor-3d.html?${new URLSearchParams({ buildingName: model.name })}`;
window.addEventListener('resize', resize);
new ResizeObserver(resize).observe(canvas.parentElement);

// ───────────────────────── 돌리기 ─────────────────────────
walker.place(model.spawn.x, model.spawn.z, model.spawn.y, model.spawn.yaw);
let last = performance.now(), lastLevel = null, hudText = '', tick = 0, slowSum = 0, slowN = 0;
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
    setHud(`${currentLevel().name} · 높이 ${walker.feet.toFixed(1)} m`);
  } else { orbit.update(); setHud(`${model.levels.find((l) => l.id === state.cut).name} 까지 보기`); }
  if (tick++ % 6 === 0) applyVisibility();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
resize(); setMode('walk'); requestAnimationFrame(frame);
$('loading').hidden = true;
loadExtinguishers();
window.__b3d = { walker, builder, model, state, groups, camera, scene, setMode, goSpot, renderer, get pixelScale() { return pixelScale; } };
