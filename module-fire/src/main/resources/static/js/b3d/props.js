/* =========================================================================
 * 실사 3D 설비 모양 (소화기 · 소화전 · 에어컨 · 정수기)
 *
 * 실제 크기(미터)로 만든다. 앞면은 +Z, 바닥은 y = 0.
 * 형상·재질·무늬는 한 번만 만들어 모든 설비가 같이 쓴다(그리기 부담을 줄이려고).
 * 상태 표시: 바닥 고리(상태 색) · 위에서 볼 때만 빛기둥과 공.
 * ========================================================================= */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const STATUS = {
  bad: { label: '불량', color: '#ef4444' },
  due: { label: '교체기한 경과', color: '#a855f7' },
  need: { label: '점검 필요', color: '#f59e0b' },
  ok: { label: '정상', color: '#22c55e' },
};

const L = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, ...extra });
const B = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, ...extra });
function tex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const FONT = 'Pretendard, "Malgun Gothic", sans-serif';
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

// ── 무늬 ──
/** 소화전함 문: 빨간 철문 + 위쪽 표시등·발신기 칸 + '소화전' 글씨 */
const hydDoor = tex(256, 512, (g, w, h) => {
  g.fillStyle = '#c8161d'; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
  // 위쪽 칸 (발신기 · 경종)
  g.fillStyle = '#a10f15'; rr(g, 24, 24, w - 48, 120, 10); g.fill();
  g.fillStyle = '#f4f4f4'; g.beginPath(); g.arc(80, 84, 30, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#d61f26'; g.beginPath(); g.arc(80, 84, 18, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#e8c33a'; g.beginPath(); g.arc(176, 84, 34, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#9b7a12'; g.beginPath(); g.arc(176, 84, 8, 0, Math.PI * 2); g.fill();
  // 글씨
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `800 64px ${FONT}`; g.fillText('소화전', w / 2, 250);
  g.font = `700 26px ${FONT}`; g.fillText('HYDRANT', w / 2, 305);
  // 손잡이 홈
  g.fillStyle = '#7d0b10'; rr(g, w - 60, 330, 22, 90, 8); g.fill();
  g.fillStyle = '#d9d9d9'; rr(g, w - 56, 340, 14, 70, 6); g.fill();
  // 사용법 띠
  g.fillStyle = '#fff'; rr(g, 30, 440, w - 60, 40, 6); g.fill();
  g.fillStyle = '#c8161d'; g.font = `700 20px ${FONT}`; g.fillText('사용방법', w / 2, 461);
});
/** 소화기 몸통 표시 띠 */
const extLabel = tex(256, 128, (g, w, h) => {
  g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#c8161d'; g.fillRect(0, 0, w, 16); g.fillRect(0, h - 16, w, 16);
  g.fillStyle = '#222'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `800 34px ${FONT}`; g.fillText('소화기', w / 4, h / 2); g.fillText('소화기', (w * 3) / 4, h / 2);
});
/** 시스템(천장형) 에어컨 아래판: 가운데 흡입 그릴 + 네 방향 토출구 */
const cassette = tex(256, 256, (g, w) => {
  g.fillStyle = '#f5f6f6'; g.fillRect(0, 0, w, w);
  g.strokeStyle = '#d8dadb'; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, w - 8);
  g.fillStyle = '#5d6469';
  for (const [x, y, ww, hh] of [[56, 22, 144, 18], [56, w - 40, 144, 18], [22, 56, 18, 144], [w - 40, 56, 18, 144]]) { rr(g, x, y, ww, hh, 6); g.fill(); }
  g.fillStyle = '#eceeee'; g.fillRect(64, 64, 128, 128);
  g.strokeStyle = '#c9cdcf'; g.lineWidth = 2;
  for (let i = 0; i <= 16; i++) { const p = 64 + i * 8; g.beginPath(); g.moveTo(64, p); g.lineTo(192, p); g.stroke(); }
  g.strokeStyle = '#b7bcbf'; g.strokeRect(64, 64, 128, 128);
});
/** 스탠드 에어컨 앞판 */
const standFront = tex(128, 448, (g, w, h) => {
  g.fillStyle = '#f6f7f7'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e4e7e8'; rr(g, 10, 14, w - 20, 120, 10); g.fill();
  g.strokeStyle = '#9aa1a5'; g.lineWidth = 3;
  for (let i = 0; i < 9; i++) { const y = 26 + i * 12; g.beginPath(); g.moveTo(18, y); g.lineTo(w - 18, y); g.stroke(); }
  g.fillStyle = '#1d2326'; rr(g, 34, 150, w - 68, 34, 6); g.fill();
  g.fillStyle = '#4fd1ff'; g.font = `700 20px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('24°', w / 2, 168);
  g.strokeStyle = '#dfe2e3'; g.lineWidth = 2; g.strokeRect(10, 200, w - 20, h - 214);
  g.fillStyle = '#c2c7ca'; for (let i = 0; i < 4; i++) g.fillRect(16, h - 70 + i * 12, w - 32, 4);
});
/** 벽걸이 에어컨 앞판 */
const wallFront = tex(256, 96, (g, w, h) => {
  g.fillStyle = '#f6f7f7'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#e3e6e7'; g.fillRect(0, h - 26, w, 26);
  g.fillStyle = '#5d6469'; g.fillRect(16, h - 18, w - 32, 10);
  g.fillStyle = '#1d2326'; rr(g, w - 64, 18, 40, 18, 4); g.fill();
  g.fillStyle = '#4fd1ff'; g.fillRect(w - 58, 24, 12, 6);
});
/** 정수기 앞판: 위 파란 띠·버튼, 가운데 물 받는 곳 */
const waterFront = tex(128, 384, (g, w, h) => {
  g.fillStyle = '#f7f8f8'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#2f80c9'; rr(g, 8, 10, w - 16, 70, 10); g.fill();
  g.fillStyle = '#fff';
  for (const [x, c] of [[28, '#e04848'], [64, '#ffffff'], [100, '#4aa3ff']]) { g.fillStyle = c; g.beginPath(); g.arc(x, 46, 11, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#2a3136'; rr(g, 14, 96, w - 28, 120, 10); g.fill();
  g.fillStyle = '#3a434a'; rr(g, 20, 102, w - 40, 108, 8); g.fill();
  g.strokeStyle = '#dde1e3'; g.lineWidth = 2; g.strokeRect(10, 232, w - 20, h - 244);
});

// ── 재질 ──
const M = {
  red: L(0xd31f26), redDark: L(0x9d1117), black: L(0x1b1e22), steel: L(0xb8bec4), white: L(0xf3f4f4),
  grey: L(0x8c949a), lamp: B(0xff3b30), chrome: L(0xd9dde0),
  hydDoor: L(0xffffff, { map: hydDoor }), extLabel: L(0xffffff, { map: extLabel }),
  cassette: B(0xffffff, { map: cassette }), standFront: L(0xffffff, { map: standFront }),
  wallFront: L(0xffffff, { map: wallFront }), waterFront: L(0xffffff, { map: waterFront }),
  tapRed: L(0xd84040), tapBlue: L(0x3a86d6), tray: L(0x3a434a),
  tint: L(0xffffff, { vertexColors: true }),   // 단색 조각을 한 메시로 모을 때 (색은 꼭짓점에)
};
const STATUS_MAT = Object.fromEntries(Object.entries(STATUS).map(([k, s]) => [k, {
  ring: B(s.color, { transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
  beam: B(s.color, { transparent: true, opacity: 0.4, depthWrite: false }),
  pin: B(s.color),
}]));

// ── 형상 ── (둥근 면은 눈에 띄지 않는 만큼만 잘게. 설비 94대 × 조각 10개라 여기서 삼각형 수가 크게 갈린다)
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  plane: new THREE.PlaneGeometry(1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14),
  cylOpen: new THREE.CylinderGeometry(0.5, 0.5, 1, 16, 1, true),
  dome: new THREE.SphereGeometry(0.5, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2),
  sphere: new THREE.SphereGeometry(0.5, 12, 8),
  hose: new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.025, 0.46, 0.0), new THREE.Vector3(0.08, 0.43, 0.02), new THREE.Vector3(0.09, 0.3, 0.035), new THREE.Vector3(0.075, 0.16, 0.04),
  ]), 10, 0.008, 5),
  ring: new THREE.RingGeometry(0.2, 0.27, 28).rotateX(-Math.PI / 2),
  beam: new THREE.CylinderGeometry(0.018, 0.018, 1, 8, 1, true),
};
G.extLabel = new THREE.CylinderGeometry(0.5, 0.5, 1, 16, 1, true);

const part = (g, geo, mat, sx, sy, sz, x, y, z, rx = 0, ry = 0) => {
  const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z);
  if (rx) m.rotation.x = rx; if (ry) m.rotation.y = ry; g.add(m); return m;
};
const face = (g, mat, w, h, x, y, z, rx = 0) => part(g, G.plane, mat, w, h, 1, x, y, z, rx);

/** 소화기 3.3 kg — 높이 약 0.5 m */
function extinguisher(g) {
  part(g, G.cyl, M.black, 0.136, 0.02, 0.136, 0, 0.01, 0);
  part(g, G.cyl, M.red, 0.13, 0.34, 0.13, 0, 0.19, 0);
  part(g, G.extLabel, M.extLabel, 0.132, 0.13, 0.132, 0, 0.2, 0);
  part(g, G.dome, M.red, 0.13, 0.08, 0.13, 0, 0.36, 0);
  part(g, G.cyl, M.black, 0.04, 0.05, 0.04, 0, 0.42, 0);
  part(g, G.box, M.steel, 0.05, 0.035, 0.05, 0, 0.46, 0);
  part(g, G.box, M.black, 0.13, 0.012, 0.03, 0.03, 0.495, 0, 0, 0).rotation.z = 0.12;
  part(g, G.box, M.black, 0.1, 0.01, 0.028, 0.02, 0.475, 0);
  part(g, G.cyl, M.white, 0.03, 0.012, 0.03, 0, 0.46, 0.03, Math.PI / 2);
  part(g, G.cyl, M.steel, 0.012, 0.03, 0.012, 0, 0.495, -0.01).rotation.x = 0.4;
  g.add(new THREE.Mesh(G.hose, M.black));
  part(g, G.cyl, M.black, 0.022, 0.05, 0.022, 0.075, 0.14, 0.04);
  return { label: 0.75, top: 0.52 };
}
/** 옥내 소화전함 — 폭 0.65 · 높이 1.25 · 깊이 0.18, 위에 표시등 */
function hydrant(g) {
  part(g, G.box, M.red, 0.65, 1.25, 0.18, 0, 0.775, 0);
  part(g, G.box, M.redDark, 0.67, 0.03, 0.19, 0, 1.415, 0);
  face(g, M.hydDoor, 0.6, 1.2, 0, 0.775, 0.091);
  part(g, G.dome, M.lamp, 0.1, 0.07, 0.1, 0, 1.43, 0.03);
  part(g, G.box, M.chrome, 0.02, 0.12, 0.02, 0.26, 0.72, 0.1);
  return { label: 1.75, top: 1.5 };
}
/** 천장형(시스템) 에어컨 — 아래판 0.95 m 각, ceil 은 바닥에서 천장까지 높이 */
function aircCeiling(g, ceil) {
  part(g, G.box, M.white, 0.95, 0.04, 0.95, 0, ceil - 0.02, 0);
  face(g, M.cassette, 0.93, 0.93, 0, ceil - 0.041, 0, Math.PI / 2);
  return { label: ceil - 0.45, top: ceil };
}
/** 벽걸이 에어컨 — 폭 0.9 · 높이 0.3, 바닥에서 2.1 m */
function aircWall(g) {
  part(g, G.box, M.white, 0.9, 0.3, 0.22, 0, 2.25, 0);
  face(g, M.wallFront, 0.9, 0.3, 0, 2.25, 0.111);
  part(g, G.box, M.grey, 0.8, 0.02, 0.16, 0, 2.105, 0.02);
  return { label: 1.85, top: 2.4 };
}
/** 스탠드 에어컨 — 폭 0.5 · 높이 1.85 · 깊이 0.38 */
function aircStand(g) {
  part(g, G.box, M.white, 0.5, 1.82, 0.38, 0, 0.93, 0);
  part(g, G.box, M.grey, 0.46, 0.03, 0.34, 0, 0.015, 0);
  face(g, M.standFront, 0.46, 1.6, 0, 1.0, 0.191);
  return { label: 2.15, top: 1.85 };
}
/** 냉온정수기 — 폭 0.33 · 높이 1.15 · 깊이 0.4 */
function water(g) {
  part(g, G.box, M.white, 0.33, 1.12, 0.4, 0, 0.56, 0);
  part(g, G.box, M.grey, 0.33, 0.03, 0.4, 0, 1.135, 0);
  face(g, M.waterFront, 0.31, 0.93, 0, 0.66, 0.201);
  part(g, G.box, M.tapRed, 0.03, 0.05, 0.04, -0.06, 0.82, 0.215);
  part(g, G.box, M.tapBlue, 0.03, 0.05, 0.04, 0.06, 0.82, 0.215);
  part(g, G.box, M.tray, 0.24, 0.02, 0.1, 0, 0.64, 0.24);
  return { label: 1.5, top: 1.15 };
}

/** 어디에 붙는가: floor 바닥 · wall 벽면 · ceiling 천장 · back 바닥(가까운 벽에 등을 댐) */
export function mountOf(kind, it) {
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
/** 몸체 깊이 (벽에 붙일 때 벽에서 띄우는 거리 계산용) */
export function depthOf(kind, mount) {
  if (kind === 'hyd') return 0.18;
  if (kind === 'water') return 0.4;
  if (kind === 'air') return mount === 'wall' ? 0.22 : 0.38;
  return 0.14;
}

/**
 * 설비 한 대. body 는 벽 방향으로 돌릴 수 있게 따로 둔다.
 * 돌려주는 값: { body, ring, beam, pin, labelY }
 */
/**
 * 조각 여러 개(소화기는 15개)를 재질별로 한 덩어리씩 합친다 — 조각 하나가 그리기 한 번이라
 * 설비가 많은 층에서 그리기 횟수가 크게 준다. 같은 모양(종류·붙는 곳·천장 높이)은 합친 형상을 함께 쓴다.
 */
const SHAPES = new Map();
function shapeOf(kind, mount, ceil) {
  const key = `${kind}|${mount}|${kind === 'air' && mount === 'ceiling' ? ceil.toFixed(2) : ''}`;
  let s = SHAPES.get(key);
  if (s) return s;
  const g = new THREE.Group();
  let r;
  if (kind === 'ext') r = extinguisher(g);
  else if (kind === 'hyd') r = hydrant(g);
  else if (kind === 'water') r = water(g);
  else r = mount === 'ceiling' ? aircCeiling(g, ceil) : mount === 'wall' ? aircWall(g) : aircStand(g);
  // 무늬 없는 단색 조각(빨강 몸통 · 검정 손잡이 · 흰 상자 …)은 꼭짓점 색을 입혀 한 메시로 — 설비 한 대가 메시 5~6개에서 2~3개로 준다
  const byMat = new Map();
  for (const m of g.children) {
    m.updateMatrix();
    const geo = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix);
    for (const a of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(a)) geo.deleteAttribute(a);
    if (m.material.isMeshLambertMaterial && !m.material.map && !m.material.transparent) {
      const n = geo.attributes.position.count, col = new Float32Array(n * 3), c = m.material.color;
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (!byMat.has(M.tint)) byMat.set(M.tint, []);
      byMat.get(M.tint).push(geo); continue;
    }
    if (!byMat.has(m.material)) byMat.set(m.material, []);
    byMat.get(m.material).push(geo);
  }
  s = { r, parts: [...byMat].map(([mat, geos]) => [mat, geos.length === 1 ? geos[0] : mergeGeometries(geos)]) };
  SHAPES.set(key, s);
  return s;
}

export function makeProp(kind, it, mount, ceil, status) {
  const body = new THREE.Group();
  const { r, parts } = shapeOf(kind, mount, ceil);
  for (const [mat, geo] of parts) body.add(new THREE.Mesh(geo, mat));
  const sm = STATUS_MAT[status] || STATUS_MAT.ok;
  const ring = new THREE.Mesh(G.ring, sm.ring); ring.position.y = 0.015; ring.renderOrder = 2;
  // 위에서 볼 때 찾기 쉽게: 빛기둥 + 공 (천장 설비는 천장 바로 아래에 공만)
  const pinY = mount === 'ceiling' ? ceil - 0.25 : Math.max(2.3, r.top + 0.5);
  const beam = new THREE.Mesh(G.beam, sm.beam); beam.scale.y = Math.max(0.1, pinY - r.top - 0.1); beam.position.y = r.top + beam.scale.y / 2;
  beam.visible = mount !== 'ceiling';
  const pin = new THREE.Mesh(G.sphere, sm.pin); pin.scale.setScalar(0.2); pin.position.y = pinY;
  return { body, ring, beam, pin, labelY: r.label };
}
