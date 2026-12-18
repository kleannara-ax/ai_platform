/* =========================================================================
 * 실사 3D 모델 도구 (b3d/kit.js)
 *
 * 평면도 그림을 쓰지 않고, 건물을 실제 치수(m)로 코드에서 직접 조립한다.
 *   - 좌표: X = 동쪽 +, Z = 남쪽 +, Y = 위 +. 층 기준 높이는 setLevel(이름, 바닥높이) 로 준다.
 *   - 같은 재질끼리 한 덩어리로 묶어 그린다 (층 × 부분 × 재질). 층·천장 단위로 켜고 끌 수 있다.
 *   - 걷기용 자료(바닥 surfaces, 계단 ramps, 벽 colliders)를 같이 만든다.
 * ========================================================================= */
import * as THREE from 'three';

// ───────────────────────── 무늬(텍스처) ─────────────────────────
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function tex(px, sizeM, draw) {
  const c = document.createElement('canvas'); c.width = c.height = px;
  draw(c.getContext('2d'), px, rng(px * 7 + Math.round(sizeM * 100)));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / sizeM, 1 / sizeM); t.anisotropy = 8;
  return t;
}
const speckle = (g, s, r, n, colors, min = 0.6, max = 2.2) => { for (let i = 0; i < n; i++) { g.fillStyle = colors[(r() * colors.length) | 0]; const d = min + r() * (max - min); g.beginPath(); g.ellipse(r() * s, r() * s, d, d * (0.6 + r() * 0.6), r() * 3, 0, 7); g.fill(); } };
const grid = (g, s, n, color, w = 2) => { g.strokeStyle = color; g.lineWidth = w; for (let i = 0; i <= n; i++) { const p = (s * i) / n; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, s); g.moveTo(0, p); g.lineTo(s, p); g.stroke(); } };

const T = {
  solar: () => tex(256, 1, (g, s) => { g.fillStyle = '#c3c8cc'; g.fillRect(0, 0, s, s); g.fillStyle = '#1b2742'; g.fillRect(5, 5, s - 10, s - 10); g.strokeStyle = 'rgba(150,165,190,.55)'; g.lineWidth = 1.5; for (let i = 1; i < 6; i++) { const p = 5 + ((s - 10) * i) / 6; g.beginPath(); g.moveTo(p, 5); g.lineTo(p, s - 5); g.stroke(); } for (let i = 1; i < 10; i++) { const p = 5 + ((s - 10) * i) / 10; g.beginPath(); g.moveTo(5, p); g.lineTo(s - 5, p); g.stroke(); } }),
  sign: (text, sub) => tex(256, 1, (g, s) => { g.fillStyle = '#4a4f9c'; g.fillRect(0, 0, s, s); g.strokeStyle = '#d9dcf2'; g.lineWidth = 5; g.strokeRect(8, 8, s - 16, s - 16); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.scale(1, 1.9); g.font = `bold ${sub ? 44 : 52}px "Malgun Gothic", sans-serif`; g.fillText(text, s / 2, s / 3.8 + (sub ? 12 : 0), s - 36); if (sub) { g.font = '24px "Malgun Gothic", sans-serif'; g.fillText(sub, s / 2, 34, s - 40); } g.restore(); }),
  /** 태극기 (비율 3:2 — 정사각 그림에 담아 3:2 판에 붙이면 제 비율이 된다). 단위: 깃면 높이 = 2 */
  taegukgi: () => tex(512, 1, (g, s) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, s, s);
    g.save(); g.translate(s / 2, s / 2); g.scale(s / 3, s / 2);
    const d = Math.atan(2 / 3);
    // 태극: 빨강 원 위에 파랑 (기운 각 = 대각선)
    g.save(); g.rotate(d - Math.PI / 2);
    g.fillStyle = '#cd2e3a'; g.beginPath(); g.arc(0, 0, 0.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#0047a0'; g.beginPath(); g.arc(0, 0, 0.5, Math.PI / 2, -Math.PI / 2, false); g.arc(0, -0.25, 0.25, -Math.PI / 2, Math.PI / 2, true); g.arc(0, 0.25, 0.25, -Math.PI / 2, Math.PI / 2, false); g.fill();
    g.restore();
    // 4괘: 건(왼쪽 위) · 감(오른쪽 위) · 리(왼쪽 아래) · 곤(오른쪽 아래). 1 = 이어진 효, 0 = 끊어진 효 (안쪽 → 바깥쪽)
    g.fillStyle = '#000';
    for (const [sx, sy, bars] of [[-1, -1, [1, 1, 1]], [1, -1, [0, 1, 0]], [-1, 1, [1, 0, 1]], [1, 1, [0, 0, 0]]]) {
      g.save(); g.rotate(Math.atan2(sy * 2, sx * 3));
      bars.forEach((on, i) => { const x = 0.75 + i * 0.125; if (on) g.fillRect(x, -0.25, 1 / 12, 0.5); else { g.fillRect(x, -0.25, 1 / 12, 0.25 - 1 / 48); g.fillRect(x, 1 / 48, 1 / 12, 0.25 - 1 / 48); } });
      g.restore();
    }
    g.restore();
  }),
  sandwich: () => tex(256, 2.0, (g, s) => { g.fillStyle = '#e4e0d0'; g.fillRect(0, 0, s, s); g.fillStyle = 'rgba(120,116,100,.55)'; g.fillRect(0, 0, 2, s); g.fillRect(s / 2, 0, 2, s); }),
  terrazzo: () => tex(512, 1.2, (g, s, r) => { g.fillStyle = '#c9c1af'; g.fillRect(0, 0, s, s); speckle(g, s, r, 5200, ['#8d8574', '#e9e4d6', '#a79d88', '#6f6a5e', '#d8cfba', '#b9a98c']); grid(g, s, 2, 'rgba(90,84,72,.55)', 2); }),
  tileWhite: () => tex(256, 0.8, (g, s, r) => { g.fillStyle = '#f1f1ee'; g.fillRect(0, 0, s, s); speckle(g, s, r, 260, ['#e6e6e2', '#f8f8f6'], 2, 7); grid(g, s, 1, 'rgba(150,150,146,.8)', 3); }),
  tileGray: () => tex(256, 0.6, (g, s, r) => { g.fillStyle = '#9b9c9d'; g.fillRect(0, 0, s, s); speckle(g, s, r, 900, ['#8a8b8c', '#aeb0b1', '#7c7d7f'], 0.8, 2.4); grid(g, s, 1, 'rgba(70,70,72,.7)', 3); }),
  tileSmall: () => tex(256, 0.6, (g, s) => { g.fillStyle = '#dfe5e6'; g.fillRect(0, 0, s, s); grid(g, s, 3, 'rgba(120,130,134,.8)', 2); }),
  wood: () => tex(512, 1.6, (g, s, r) => { const rows = 10, h = s / rows; for (let i = 0; i < rows; i++) { let x = -r() * s * 0.5; while (x < s) { const w = s * (0.35 + r() * 0.3); const v = 118 + r() * 34; g.fillStyle = `rgb(${v + 28},${v - 14},${v - 58})`; g.fillRect(x, i * h, w, h); g.fillStyle = 'rgba(60,36,16,.55)'; g.fillRect(x, i * h, 2, h); x += w; } g.fillStyle = 'rgba(60,36,16,.6)'; g.fillRect(0, i * h, s, 2); } }),
  woodLight: () => tex(512, 1.6, (g, s, r) => { const rows = 12, h = s / rows; for (let i = 0; i < rows; i++) { let x = -r() * s * 0.5; while (x < s) { const w = s * (0.3 + r() * 0.3); const v = 176 + r() * 26; g.fillStyle = `rgb(${v + 22},${v - 12},${v - 62})`; g.fillRect(x, i * h, w, h); g.fillStyle = 'rgba(96,66,30,.4)'; g.fillRect(x, i * h, 2, h); x += w; } g.fillStyle = 'rgba(96,66,30,.45)'; g.fillRect(0, i * h, s, 1.5); } }),
  brick: (base, mortar) => tex(512, 1.0, (g, s, r) => { g.fillStyle = mortar; g.fillRect(0, 0, s, s); const rows = 12, h = s / rows, w = s / 4; for (let i = 0; i < rows; i++) for (let j = -1; j < 5; j++) { const [R, G2, B] = base; const d = (r() - 0.5) * 34; g.fillStyle = `rgb(${R + d},${G2 + d * 0.7},${B + d * 0.6})`; g.fillRect(j * w + (i % 2 ? w / 2 : 0) + 3, i * h + 3, w - 6, h - 6); } }),
  ceil: () => tex(256, 1.2, (g, s, r) => { g.fillStyle = '#f3f3f0'; g.fillRect(0, 0, s, s); speckle(g, s, r, 700, ['#e3e3df', '#ebebe7'], 0.5, 1.4); grid(g, s, 2, 'rgba(170,170,166,.9)', 2); }),
  louver: () => tex(128, 0.36, (g, s) => { g.fillStyle = '#17181b'; g.fillRect(0, 0, s, s); for (let i = 0; i < 3; i++) { g.fillStyle = '#3a3d44'; g.fillRect((s * i) / 3 + 6, 0, s / 3 - 20, s); g.fillStyle = '#4d5159'; g.fillRect((s * i) / 3 + 6, 0, 4, s); } }),
  hedge: () => tex(256, 1.0, (g, s, r) => { g.fillStyle = '#2f6b2a'; g.fillRect(0, 0, s, s); speckle(g, s, r, 3200, ['#3f8a36', '#27591f', '#4c9a40', '#1f4a1a', '#5aa84a'], 1.5, 4.5); }),
  carpet: () => tex(256, 1.0, (g, s, r) => { g.fillStyle = '#6f747b'; g.fillRect(0, 0, s, s); speckle(g, s, r, 5000, ['#656a71', '#7a8087', '#5d6268'], 0.5, 1.3); grid(g, s, 2, 'rgba(60,64,70,.5)', 1.5); }),
  paver: () => tex(256, 1.2, (g, s, r) => { g.fillStyle = '#8d8f90'; g.fillRect(0, 0, s, s); const n = 6, w = s / n; for (let i = 0; i < n; i++) for (let j = 0; j < n * 2; j++) { const v = 128 + r() * 30; g.fillStyle = `rgb(${v},${v},${v + 2})`; g.fillRect(i * w + 1.5, (j * w) / 2 + (i % 2 ? w / 4 : 0) + 1.5, w - 3, w / 2 - 3); } }),
  paverRed: () => tex(256, 1.2, (g, s, r) => { g.fillStyle = '#7d5348'; g.fillRect(0, 0, s, s); const n = 6, w = s / n; for (let i = 0; i < n; i++) for (let j = -1; j < n * 2; j++) { const v = r() * 26; g.fillStyle = `rgb(${150 + v},${84 + v * 0.6},${66 + v * 0.5})`; g.fillRect(i * w + 1.5, (j * w) / 2 + (i % 2 ? w / 4 : 0) + 1.5, w - 3, w / 2 - 3); } }),
  asphalt: () => tex(256, 2.0, (g, s, r) => { g.fillStyle = '#5c5e61'; g.fillRect(0, 0, s, s); speckle(g, s, r, 4200, ['#55575a', '#66686b', '#4e5053', '#707275'], 0.5, 1.5); }),
  concrete: () => tex(256, 2.0, (g, s, r) => { g.fillStyle = '#b9b9b5'; g.fillRect(0, 0, s, s); speckle(g, s, r, 2600, ['#b0b0ac', '#c3c3bf', '#a8a8a4'], 0.6, 2.2); }),
  panel: () => tex(256, 1.2, (g, s) => { g.fillStyle = '#6a6d73'; g.fillRect(0, 0, s, s); g.fillStyle = 'rgba(40,42,46,.8)'; g.fillRect(0, 0, 2, s); g.fillRect(s / 2, 0, 2, s); }),
  facade: () => tex(256, 2.2, (g, s) => { g.fillStyle = '#6b7683'; g.fillRect(0, 0, s, s); ['#1d2a42', '#24344f', '#1a2539', '#2a3b58'].forEach((c, i) => { g.fillStyle = c; g.fillRect((i % 2) * s / 2 + 3, ((i / 2) | 0) * s / 2 + 3, s / 2 - 6, s / 2 - 6); }); }),
  soffit: () => tex(128, 0.6, (g, s) => { g.fillStyle = '#d3d7d6'; g.fillRect(0, 0, s, s); g.fillStyle = 'rgba(96,104,106,.75)'; for (let i = 0; i < 4; i++) g.fillRect((s * i) / 4, 0, 2, s); }),
  basket: () => tex(256, 0.8, (g, s, r) => { g.fillStyle = '#5d5a52'; g.fillRect(0, 0, s, s); const h = s / 2, q = s / 4; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let n = 0; n < 2; n++) { const v = r() * 22; g.fillStyle = `rgb(${206 + v},${202 + v},${188 + v})`; if ((i + j) % 2) g.fillRect(i * h + 2, j * h + n * q + 2, h - 4, q - 4); else g.fillRect(i * h + n * q + 2, j * h + 2, q - 4, h - 4); } }),
  slab: () => tex(256, 0.8, (g, s, r) => { g.fillStyle = '#5f6062'; g.fillRect(0, 0, s, s); for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const v = 138 + r() * 22; g.fillStyle = `rgb(${v},${v},${v - 3})`; g.fillRect((i * s) / 2 + 2, (j * s) / 2 + 2, s / 2 - 4, s / 2 - 4); } speckle(g, s, r, 700, ['rgba(90,90,90,.35)', 'rgba(190,190,188,.35)'], 0.5, 1.6); }),
  grating: () => tex(64, 0.16, (g, s) => { g.fillStyle = '#2a2c2f'; g.fillRect(0, 0, s, s); g.fillStyle = '#9aa0a5'; for (let i = 0; i < 4; i++) g.fillRect((i * s) / 4, 0, 5, s); g.fillRect(0, 0, s, 5); }),
  metal: () => tex(256, 4.0, (g, s) => { g.fillStyle = '#b9c0c7'; g.fillRect(0, 0, s, s); for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(126,134,143,.7)'; g.fillRect(0, (i * s) / 8, s, 2); g.fillStyle = 'rgba(216,221,226,.6)'; g.fillRect(0, (i * s) / 8 + 2, s, 3); } g.fillStyle = 'rgba(120,128,137,.8)'; g.fillRect(0, 0, 3, s); }),
  rubber: () => tex(128, 0.5, (g, s) => { g.fillStyle = '#7d858e'; g.fillRect(0, 0, s, s); g.fillStyle = '#89919a'; for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) g.fillRect((i * s) / 6 + 5, (j * s) / 6 + 5, s / 6 - 10, s / 6 - 10); g.fillStyle = 'rgba(55,60,66,.8)'; g.fillRect(0, 0, s, 2); g.fillRect(0, 0, 2, s); }),
  product: () => tex(256, 1.0, (g, s, r) => { g.fillStyle = '#e9e4da'; g.fillRect(0, 0, s, s); const cols = ['#d9534f', '#f0ad4e', '#5bc0de', '#5cb85c', '#ffffff', '#b07cc6', '#f7e26b', '#3a7bd5', '#ef7fa8']; for (let j = 0; j < 4; j++) { g.fillStyle = '#b89a6c'; g.fillRect(0, (j * s) / 4, s, 6); for (let i = 0; i < 9; i++) { g.fillStyle = cols[(r() * cols.length) | 0]; const w = s / 9 - 4, h = s / 4 - 16 - r() * 14; g.fillRect((i * s) / 9 + 2, ((j + 1) * s) / 4 - h, w, h); } } }),
};

// ───────────────────────── 재질 ─────────────────────────
export function makeMaterials(envMap) {
  // 내장 그래픽에서도 부드럽게 돌도록 가벼운 재질(Lambert)만 쓴다. roughness 등 PBR 값은 버린다.
  const S = ({ roughness, metalness, envMapIntensity, ...o }) => new THREE.MeshLambertMaterial(o);
  const B = (o) => new THREE.MeshBasicMaterial(o);
  const M = {
    // 바닥
    terrazzo: S({ map: T.terrazzo(), roughness: 0.32, envMapIntensity: 0.55 }),
    tileWhite: S({ map: T.tileWhite(), roughness: 0.12, envMapIntensity: 0.9 }),
    tileGray: S({ map: T.tileGray(), roughness: 0.3, envMapIntensity: 0.5 }),
    tileSmall: S({ map: T.tileSmall(), roughness: 0.25, envMapIntensity: 0.5 }),
    wood: S({ map: T.wood(), roughness: 0.5, envMapIntensity: 0.4 }),
    woodLight: S({ map: T.woodLight(), roughness: 0.4, envMapIntensity: 0.45 }),
    carpet: S({ map: T.carpet(), roughness: 1, envMapIntensity: 0.1 }),
    rug: S({ color: 0x4a4d53, roughness: 1, envMapIntensity: 0.05 }),
    concrete: S({ map: T.concrete(), roughness: 0.9 }),
    paver: S({ map: T.paver(), roughness: 0.95 }),
    paverRed: S({ map: T.paverRed(), roughness: 0.95 }),
    asphalt: S({ map: T.asphalt(), roughness: 1 }),
    grass: S({ map: T.hedge(), color: 0x9fbf8f, roughness: 1 }),
    // 벽 · 천장
    wall: S({ color: 0xf1f1ee, roughness: 0.92 }),
    wallCream: S({ color: 0xeee3b6, roughness: 0.92 }),
    wallGray: S({ map: T.panel(), roughness: 0.7 }),
    brick: S({ map: T.brick([156, 78, 60], '#b9afa3'), roughness: 0.95 }),
    brickWhite: S({ map: T.brick([232, 230, 224], '#c9c7c1'), roughness: 0.9 }),
    louver: B({ map: T.louver(), color: 0xb8b8b8 }),
    dark: S({ color: 0x1d1f23, roughness: 0.6 }),
    ceil: B({ map: T.ceil(), color: 0xe9e9e6 }),
    ceilPlain: B({ color: 0xececea }),
    roof: S({ map: T.concrete(), color: 0xb4b4b0, roughness: 1 }),
    base: S({ color: 0x1b1c1f, roughness: 0.6 }),
    // 유리 · 틀
    glass: B({ color: 0xcfe8f0, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }),
    frost: B({ color: 0xeef2f3, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }),
    frameDark: S({ color: 0x1c1e22, roughness: 0.45, metalness: 0.4 }),
    steel: S({ color: 0xc9cdd1, roughness: 0.25, metalness: 0.9, envMapIntensity: 1.0 }),
    // 문 · 가구
    doorBrown: S({ color: 0x6b2f1f, roughness: 0.55 }),
    doorWood: S({ map: T.woodLight(), roughness: 0.55 }),
    doorSteel: S({ color: 0x8f969c, roughness: 0.5, metalness: 0.5 }),
    sofa: S({ color: 0x6f7378, roughness: 1 }),
    sofaDark: S({ color: 0x4b4f55, roughness: 1 }),
    fabGreen: S({ color: 0x4f7a63, roughness: 1 }),
    fabYellow: S({ color: 0xe5b93c, roughness: 0.8 }),
    fabBlue: S({ color: 0x3f5f8a, roughness: 1 }),
    chairWood: S({ color: 0xc89a5c, roughness: 0.6 }),
    white: S({ color: 0xf5f5f3, roughness: 0.4, envMapIntensity: 0.5 }),
    black: S({ color: 0x18191b, roughness: 0.5 }),
    deskTop: S({ color: 0xe8e4da, roughness: 0.5 }),
    plant: S({ map: T.hedge(), roughness: 1 }),
    hedge: S({ map: T.hedge(), roughness: 1 }),
    soil: S({ color: 0x3b2f24, roughness: 1 }),
    greenWall: S({ color: 0x8fa77c, roughness: 0.9 }),
    product: S({ map: T.product(), roughness: 0.7 }),
    stair: S({ map: T.terrazzo(), roughness: 0.4, envMapIntensity: 0.4 }),
    nosing: S({ color: 0x3a3a3c, roughness: 0.6 }),
    red: S({ color: 0xd3261f, roughness: 0.4 }),
    chairRed: S({ color: 0x6d2a31 }),
    curtain: S({ color: 0x7c1f2c }),
    tableCream: S({ color: 0xe9dfc8 }),
    granite: S({ map: T.concrete(), color: 0xc9c9c6 }),
    aircon: S({ color: 0xf3f5f6 }),
    waterBlue: S({ color: 0x2f7fd0 }),
    paintA: S({ color: 0x3b6ea8, roughness: 0.8 }),
    paintB: S({ color: 0xb5532f, roughness: 0.8 }),
    trunk: S({ color: 0x5b4634, roughness: 1 }),
    far: S({ color: 0xcfd3d6, roughness: 1 }),
    facade: S({ map: T.facade() }),
    lawn: S({ map: T.hedge(), color: 0xe0c79a }),
    redPanel: S({ color: 0x8e2b25 }),
    tint: B({ color: 0x2b3c58, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }),
    soffit: B({ map: T.soffit() }),
    basket: S({ map: T.basket() }),
    slab: S({ map: T.slab() }),
    grating: S({ map: T.grating() }),
    metal: S({ map: T.metal() }),
    rubber: S({ map: T.rubber() }),
    pipe: S({ color: 0x7c868e }),
    blind: B({ color: 0xe4e6dc }),
    doorLite: S({ color: 0xdfe1e1 }),
    wallDark: S({ color: 0x77797b }),
    yellow: S({ color: 0xe2b21f }),
    poleGreen: S({ color: 0x6cc24a }),
    farRoof: S({ color: 0x2f67a8 }),
    solar: S({ map: T.solar() }),
    sandwich: S({ map: T.sandwich() }),
    signDining: B({ map: T.sign('구내식당', '복지관') }),
    taegukgi: B({ map: T.taegukgi() }),
    signHall: B({ map: T.sign('복지관') }),
    truss: S({ color: 0x9a6a52 }),
    trussLight: S({ color: 0xe2d7c4 }),
    cabinetGray: S({ color: 0x8e9196 }),
    partition: S({ color: 0x9aa1a9 }),
    navy: S({ color: 0x232a3d }),
    bottle: S({ color: 0x7fb4e6, transparent: true, opacity: 0.75 }),
    farBlue: S({ color: 0x4f86c6, roughness: 1 }),
    // 빛나는 것
    glow: B({ color: 0xfffbf0 }),
    glowWarm: B({ color: 0xffe9b8 }),
    signGreen: B({ color: 0x1faa59 }),
    signYellow: B({ color: 0xf6b21b }),
    screen: B({ color: 0x20324a }),
  };
  for (const [k, m] of Object.entries(M)) m.name = k;
  return M;
}

// ───────────────────────── 조립기 ─────────────────────────
const R = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
export { R };

const WAIST = 0.2;   // 계단 밑 경사 판 두께(수직)
export class Builder {
  constructor(M) {
    this.M = M;
    this.batches = new Map();     // `${level}|${part}|${mat}` → { pos, nor, uv }
    this.colliders = [];          // { ax, az, bx, bz, r, y0, y1 }
    this.surfaces = [];           // { pts, holes, y, thick }
    this.ceilings = [];           // { pts, holes, y }  천장 높이 (설비를 천장에 달 때)
    this.ramps = [];              // { x0, x1, z0, z1, axis, a, b, ya, yb }
    this.labels = [];             // { text, x, y, z, level }
    this.level = 'site'; this.part = 'body'; this.Y = 0; this.H = 3.7;
    this.struct = 0;              // 벽·바닥·난간·계단을 만드는 동안 > 0 (그 밖은 '집기' 로 모은다)
    this.levelY = { site: 0 };    // 층 바닥 높이
    this._cap = 0;                // 상자 윗면을 이만큼 낮춰 만든다 (벽 윗면이 위층 바닥과 겹쳐 깜빡이지 않게)
    this.zf = null; this.xf = null; this._loc = false;
  }
  /**
   * 실측에 맞추기. 코드에 적은 X·Z 를 실제 X·Z 로 옮기는 함수를 걸어 두면 벽·바닥·천장은 그만큼 늘거나 줄고,
   * 문은 폭을, near() 안에서 만든 가구는 크기를 그대로 지킨다(자리만 옮긴다).
   */
  setPlanMap(fx, fz) { this.xf = fx; this.zf = fz; return this; }
  _x(x) { return this.xf ? this.xf(x) : x; }
  _z(z) { return this.zf ? this.zf(z) : z; }
  _pts(pts) { return this.zf || this.xf ? pts.map(([x, z]) => [this._x(x), this._z(z)]) : pts; }
  /** fn 안에서는 실제 좌표를 그대로 쓴다 (keepX: X 는 계속 옮긴다) */
  raw(fn, keepX = false) { const f = this.zf, g = this.xf; this.zf = null; if (!keepX) this.xf = null; try { fn(); } finally { this.zf = f; this.xf = g; } return this; }
  /** fn 안에서는 크기를 지킨 채 기준 자리가 옮겨 간 만큼만 함께 옮긴다 (벽에 붙는 것은 벽 자리를 준다. x 를 안 주면 처음 놓는 것의 자리) */
  near(z, fn, x = null) {
    if ((!this.zf && !this.xf) || this._loc) { fn(); return this; }
    const f = this.zf, g = this.xf, s = f ? f(z) - z : 0; let d = g && x !== null ? g(x) - x : null;
    this.zf = (v) => v + s; this.xf = g ? (v) => { if (d === null) d = g(v) - v; return v + d; } : null; this._loc = true;
    try { fn(); } finally { this.zf = f; this.xf = g; this._loc = false; }
    return this;
  }
  setLevel(level, y = 0, part = 'body') { this.level = level; this.Y = y; this.part = part; this.levelY[level] = y; return this; }
  setPart(part) { this.part = part; return this; }
  /** fn 안에서 만든 것은 집기가 아니라 뼈대로 둔다 (다른 층에서도 보여야 하는 것) */
  shell(fn) { this.struct++; try { fn(); } finally { this.struct--; } return this; }
  _b(mat) {
    const k = `${this.level}|${this.part === 'body' && !this.struct ? 'obj' : this.part}|${mat}`;
    let b = this.batches.get(k);
    if (!b) { if (!this.M[mat]) throw new Error(`재질 없음: ${mat}`); b = { pos: [], nor: [], uv: [] }; this.batches.set(k, b); }
    return b;
  }

  /** 축에 나란한 상자 (층 기준 높이) */
  box(mat, x0, y0, z0, x1, y1, z1) {
    x0 = this._x(x0); x1 = this._x(x1); z0 = this._z(z0); z1 = this._z(z1);
    return this._obox(mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), 0);
  }
  /** 중심·크기·Y축 회전 상자. 로컬 X 축이 (cos ry, 0, -sin ry) 를 향한다 */
  obox(mat, cx, cy, cz, sx, sy, sz, ry = 0) { return this._obox(mat, this._x(cx), cy, this._z(cz), sx, sy, sz, ry); }
  _obox(mat, cx, cy, cz, sx, sy, sz, ry = 0) {
    if (sx <= 0 || sy <= 0 || sz <= 0) return this;
    const b = this._b(mat), c = Math.cos(ry), s = Math.sin(ry), Y = this.Y;
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const P = (x, y, z) => [cx + x * c + z * s, Y + cy + y, cz - x * s + z * c];
    const N = (x, y, z) => [x * c + z * s, y, -x * s + z * c];
    const face = (o, u, v, n, uvKind) => {
      const p0 = P(...o), p1 = P(o[0] + u[0], o[1] + u[1], o[2] + u[2]), p2 = P(o[0] + u[0] + v[0], o[1] + u[1] + v[1], o[2] + u[2] + v[2]), p3 = P(o[0] + v[0], o[1] + v[1], o[2] + v[2]);
      const nn = N(...n);
      const uvOf = (p) => (uvKind === 'y' ? [p[0], p[2]] : (Math.abs(nn[0]) > Math.abs(nn[2]) ? [p[2], p[1]] : [p[0], p[1]]));
      for (const p of [p0, p1, p2, p0, p2, p3]) { b.pos.push(p[0], p[1], p[2]); b.nor.push(nn[0], nn[1], nn[2]); const t = uvOf(p); b.uv.push(t[0], t[1]); }
    };
    const bar = sx <= 0.055 && sz <= 0.055 && sy >= 0.3;   // 가는 세로 막대: 마구리는 늘 다른 것에 가려진다
    if (!bar) face([-hx, hy - this._cap, -hz], [0, 0, sz], [sx, 0, 0], [0, 1, 0], 'y');
    if (!bar && Math.abs(cy - hy) > 0.004) face([-hx, -hy, -hz], [sx, 0, 0], [0, 0, sz], [0, -1, 0], 'y');   // 바닥에 놓인 것의 밑면은 보이지 않으니 만들지 않는다
    face([hx, -hy, hz], [0, 0, -sz], [0, sy, 0], [1, 0, 0]);
    face([-hx, -hy, -hz], [0, 0, sz], [0, sy, 0], [-1, 0, 0]);
    face([-hx, -hy, hz], [sx, 0, 0], [0, sy, 0], [0, 0, 1]);
    face([hx, -hy, -hz], [-sx, 0, 0], [0, sy, 0], [0, 0, -1]);
    return this;
  }
  /** 아무 지오메트리나 행렬을 적용해 묶음에 넣는다 */
  geo(mat, geometry, matrix, uvScale = [1, 1]) {
    const b = this._b(mat), g = geometry.index ? geometry.toNonIndexed() : geometry;
    const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
    const nm = new THREE.Matrix3().getNormalMatrix(matrix), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix); b.pos.push(v.x, v.y + this.Y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); b.nor.push(v.x, v.y, v.z);
      b.uv.push(uv ? uv.getX(i) * uvScale[0] : 0, uv ? uv.getY(i) * uvScale[1] : 0);
    }
    return this;
  }
  cyl(mat, cx, y0, cz, r, h, seg = 16, rTop = r) {
    return this.geo(mat, new THREE.CylinderGeometry(rTop, r, h, seg), new THREE.Matrix4().makeTranslation(this._x(cx), y0 + h / 2, this._z(cz)), [2 * Math.PI * r, h]);
  }
  ball(mat, cx, cy, cz, r, sy = 1) {
    return this.geo(mat, new THREE.SphereGeometry(r, 12, 8), new THREE.Matrix4().makeTranslation(this._x(cx), cy, this._z(cz)).multiply(new THREE.Matrix4().makeScale(1, sy, 1)), [4, 2]);
  }
  /** 두 점을 잇는 막대 (난간·손잡이) */
  beam(mat, ax, ay, az, bx, by, bz, w = 0.05, h = w) {
    const a = new THREE.Vector3(this._x(ax), ay, this._z(az)), b = new THREE.Vector3(this._x(bx), by, this._z(bz)), d = b.clone().sub(a), len = d.length();
    if (len < 1e-4) return this;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
    const m = new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    return this.geo(mat, new THREE.BoxGeometry(w, h, len), m);
  }
  /** 두 점을 잇는 둥근 관 */
  pipe(mat, ax, ay, az, bx, by, bz, r = 0.08, seg = 10) {
    const a = new THREE.Vector3(this._x(ax), ay, this._z(az)), b = new THREE.Vector3(this._x(bx), by, this._z(bz)), d = b.clone().sub(a), len = d.length();
    if (len < 1e-4) return this;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return this.geo(mat, new THREE.CylinderGeometry(r, r, len + r, seg), new THREE.Matrix4().compose(a.add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  }
  /** 평평한 다각형 (up: 위를 보는 바닥 / 아래를 보는 천장) */
  poly(mat, pts, y, { holes = [], up = true } = {}) {
    const b = this._b(mat);
    pts = this._pts(pts); holes = holes.map((h) => this._pts(h));
    let contour = pts.map(([x, z]) => new THREE.Vector2(x, z));
    if (!THREE.ShapeUtils.isClockWise(contour)) contour = contour.reverse();
    const hs = holes.map((h) => { let c = h.map(([x, z]) => new THREE.Vector2(x, z)); if (THREE.ShapeUtils.isClockWise(c)) c = c.reverse(); return c; });
    const faces = THREE.ShapeUtils.triangulateShape(contour, hs);
    const all = contour.concat(...hs);
    for (const f of faces) {
      const [p, q, r] = f.map((i) => all[i]);
      const cross = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);   // (x,z) 평면에서 +면 법선은 -Y
      const order = (cross > 0) === up ? [p, r, q] : [p, q, r];
      for (const v of order) { b.pos.push(v.x, this.Y + y, v.y); b.nor.push(0, up ? 1 : -1, 0); b.uv.push(v.x, v.y); }
    }
    return this;
  }
  /** 걸을 수 있는 바닥 */
  floor(mat, pts, y = 0, { holes = [], walk = true, thick = 0.3 } = {}) {
    if (mat) this.poly(mat, pts, y, { holes, up: true });
    if (walk) this.surfaces.push({ pts: this._pts(pts), holes: holes.map((h) => this._pts(h)), y: this.Y + y, thick });
    return this;
  }
  ceiling(mat, pts, y, { holes = [] } = {}) {
    const part = this.part; this.part = 'ceil';
    this.ceilings.push({ pts: this._pts(pts), holes: holes.map((h) => this._pts(h)), y: this.Y + y, level: this.level });
    this.poly(mat, pts, y, { holes, up: false });
    this.part = part; return this;
  }
  /** a→b 로 선 세로 벽. 아랫변 y0, 윗변은 a 에서 ya · b 에서 yb (경사 가능). 계단 옆 난간벽용 */
  slopeWall(mat, ax, az, bx, bz, y0, ya, yb, t = 0.25, y0b = y0, bottom = false) {
    ax = this._x(ax); bx = this._x(bx); az = this._z(az); bz = this._z(bz);
    const b = this._b(mat), Y = this.Y, dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L, h = t / 2;
    const P = (s, y, side) => [s ? bx + nx * h * side : ax + nx * h * side, Y + y, s ? bz + nz * h * side : az + nz * h * side];
    const quad = (p, q, r2, s2, n, uv) => { for (const [v, k] of [[p, 0], [r2, 2], [q, 1], [p, 0], [s2, 3], [r2, 2]]) { b.pos.push(...v); b.nor.push(...n); b.uv.push(...uv[k]); } };
    const sl = Math.hypot(L, yb - ya) || 1;
    for (const side of [1, -1]) {
      const A = P(0, y0, side), B = P(1, y0b, side), C = P(1, yb, side), D = P(0, ya, side), uv = [[0, y0], [L, y0b], [L, yb], [0, ya]];
      if (side > 0) quad(A, D, C, B, [nx, 0, nz], [uv[0], uv[3], uv[2], uv[1]]); else quad(A, B, C, D, [-nx, 0, -nz], uv);
    }
    quad(P(0, ya, 1), P(0, ya, -1), P(1, yb, -1), P(1, yb, 1), [-(yb - ya) / sl * (dx / L), L / sl, -(yb - ya) / sl * (dz / L)], [[0, 0], [t, 0], [t, L], [0, L]]);
    quad(P(0, y0, -1), P(0, ya, -1), P(0, ya, 1), P(0, y0, 1), [-dx / L, 0, -dz / L], [[0, y0], [0, ya], [t, ya], [t, y0]]);
    quad(P(1, y0b, 1), P(1, yb, 1), P(1, yb, -1), P(1, y0b, -1), [dx / L, 0, dz / L], [[0, y0b], [0, yb], [t, yb], [t, y0b]]);
    if (bottom) { const bl = Math.hypot(L, y0b - y0) || 1; quad(P(0, y0, -1), P(0, y0, 1), P(1, y0b, 1), P(1, y0b, -1), [(y0b - y0) / bl * (dx / L), -L / bl, (y0b - y0) / bl * (dz / L)], [[0, 0], [t, 0], [t, bl], [0, bl]]); }
    return this;
  }
  collide(ax, az, bx, bz, y0, y1, r = 0.1) { this.colliders.push({ ax: this._x(ax), az: this._z(az), bx: this._x(bx), bz: this._z(bz), r, y0: this.Y + y0, y1: this.Y + y1 }); return this; }
  label(text, x, z, y = 2.35) { this.labels.push({ text, x: this._x(x), y: this.Y + y, z: this._z(z), level: this.level }); return this; }

  // ── 벽 ──
  /**
   * 축에 나란한 벽. axis 'x' = X 방향으로 뻗음(z 고정), 'z' = Z 방향(x 고정).
   * o: { h, y0, t, mat, out(±1: 그쪽이 바깥 → 벽돌), outMat, base(걸레받이), open: [{ a, b, top, sill, fill, door, swing, hinge }] }
   *   open.a/b 는 벽이 뻗는 축의 실제 좌표. sill 0 이면 지나다닐 수 있다.
   *   fill: 'glass' | 'frost' (창)   door: 'wood' | 'brown' | 'brown2' | 'steel' | 'glass' | 'glass2' | 'slide'
   */
  wall(axis, c, a0, a1, o = {}) {
    if (!this.zf) return this._wall(axis, c, a0, a1, o);
    const m = this._span(axis, c, a0, a1, o);
    return this.raw(() => this._wall(axis, ...m));
  }
  /** 벽의 자리·열린 곳을 실제 Z 로 옮긴다. 문은 가운데만 옮기고 폭은 지킨다 */
  _span(axis, c, a0, a1, o) {
    const along = (v) => (axis === 'x' ? this._x(v) : this._z(v)), across = axis === 'x' ? this._z(c) : this._x(c);
    const open = (o.open || []).map((p) => { if (p.door || (!p.fill && p.b - p.a < 2.2)) { const m = along((p.a + p.b) / 2), h = (p.b - p.a) / 2; return { ...p, a: m - h, b: m + h }; } return { ...p, a: along(p.a), b: along(p.b) }; });
    return [across, along(a0), along(a1), { ...o, open }];
  }
  _wall(axis, c, a0, a1, o = {}) {
    if (a1 < a0) [a0, a1] = [a1, a0];
    const y0 = o.y0 ?? 0, h = o.h ?? this.H, y1 = y0 + h, t = o.t ?? (o.out ? 0.3 : 0.16);
    const yu = o.under ? y0 - 0.006 : y0;   // under: 밑이 뚫린 곳(계단 구멍) 위의 벽 — 밑면도 만든다
    const mat = o.mat ?? 'wall';
    const opens = (o.open || []).map((p) => ({ sill: 0, top: 2.1, ...p })).filter((p) => p.b > a0 && p.a < a1).sort((p, q) => p.a - q.a);
    const solid = (s0, s1, ya, yb) => {
      if (s1 - s0 < 0.01 || yb - ya < 0.01) return;
      this._cap = 0.004;
      if (o.out) {
        const ot = 0.12, it = t - ot;
        this._slab(axis, c - o.out * ot / 2, s0, s1, ya, yb, it, mat);
        this._slab(axis, c + o.out * it / 2, s0, s1, ya, yb, ot, o.outMat ?? 'brick');
      } else this._slab(axis, c, s0, s1, ya, yb, t, mat);
      this._cap = 0;
    };
    let cur = a0;
    const spans = [];
    for (const op of opens) {
      solid(cur, op.a, yu, y1); spans.push([cur, op.a]);
      if (op.sill > y0) solid(op.a, op.b, yu, op.sill);
      if (op.top < y1) solid(op.a, op.b, op.top, y1);
      if (op.sill > 0.3 || op.block) spans.push([op.a, op.b]);
      this._opening(axis, c, op, t, o);
      cur = op.b;
    }
    solid(cur, a1, yu, y1); spans.push([cur, a1]);
    for (const [s0, s1] of spans) {
      if (s1 - s0 < 0.01) continue;
      if (axis === 'x') this.collide(s0, c, s1, c, y0, y1, t / 2); else this.collide(c, s0, c, s1, y0, y1, t / 2);
      if ((o.base === 1 || o.base === -1) && y0 === 0 && !o.out) this._slab(axis, c + o.base * (t / 4 + 0.005), s0, s1, 0, 0.1, t / 2 + 0.01, 'base');   // base: ±1 = 그쪽 면에만
      else if (o.base !== false && y0 === 0 && !o.out) this._slab(axis, c, s0, s1, 0, 0.1, t + 0.02, 'base');
      else if (o.base !== false && y0 === 0 && o.out) this._slab(axis, c - o.out * (0.06 + 0.005), s0, s1, 0, 0.1, t - 0.12 + 0.01, 'base');
    }
    return this;
  }
  wallX(z, x0, x1, o) { return this.wall('x', z, x0, x1, o); }
  wallZ(x, z0, z1, o) { return this.wall('z', x, z0, z1, o); }
  _slab(axis, c, s0, s1, ya, yb, t, mat) {
    if (axis === 'x') this.box(mat, s0, ya, c - t / 2, s1, yb, c + t / 2); else this.box(mat, c - t / 2, ya, s0, c + t / 2, yb, s1);
  }
  /** 벽 좌표계 점 → 세계 좌표 (s: 벽 방향, n: 벽에 수직) */
  _pt(axis, c, s, n) { return axis === 'x' ? [s, c + n] : [c + n, s]; }
  _opening(axis, c, op, t, o) {
    const w = op.b - op.a, mid = (op.a + op.b) / 2, fr = op.frame ?? (op.door && op.door.startsWith('glass') ? 'steel' : 'frameDark');
    if (op.fill) {
      // 창: 유리 + 틀 + 살
      this._slab(axis, c, op.a, op.b, op.sill, op.top, 0.02, op.fill);
      const ft = 0.07, fw = 0.05;
      this._slab(axis, c, op.a, op.b, op.sill, op.sill + fw, ft, fr); this._slab(axis, c, op.a, op.b, op.top - fw, op.top, ft, fr);
      const cols = op.cols ?? Math.max(1, Math.round(w / 1.3));
      for (let i = 0; i <= cols; i++) { const s = op.a + (w * i) / cols; this._slab(axis, c, s - fw / 2, s + fw / 2, op.sill, op.top, ft, fr); }
      const rows = op.rows ?? 1;
      for (let j = 1; j < rows; j++) { const y = op.sill + ((op.top - op.sill) * j) / rows; this._slab(axis, c, op.a, op.b, y - fw / 2, y + fw / 2, ft, fr); }
      for (const y of op.bars || []) this._slab(axis, c, op.a, op.b, y - fw / 2, y + fw / 2, ft, fr);
      if (op.trim) this._slab(axis, c, op.a - 0.08, op.b + 0.08, op.top - 0.004, op.top + 0.12, t + 0.1, 'white');
      if (op.sill > 0.2) this._slab(axis, c, op.a - 0.03, op.b + 0.03, op.sill - 0.04, op.sill, t + 0.08, 'white');
      return;
    }
    if (!op.door) return;
    // 문틀
    const ft = t + 0.04;
    this._slab(axis, c, op.a, op.a + 0.05, op.sill, op.top, ft, fr); this._slab(axis, c, op.b - 0.05, op.b, op.sill, op.top, ft, fr);
    this._slab(axis, c, op.a, op.b, op.top - 0.05, op.top, ft, fr);
    if (op.door === 'slide') return;   // 자동문: 열려 있는 모습 (틀만)
    const two = op.door.endsWith('2'), kind = two ? op.door.slice(0, -1) : op.door;
    const leafMat = { wood: 'doorWood', brown: 'doorBrown', steel: 'doorSteel', glass: 'glass' }[kind] || 'doorWood';
    const swing = op.swing ?? 1, th = (82 * Math.PI) / 180;
    const leaf = (hingeS, dirS, L) => {
      // 경첩에서 벽 방향 dirS 로 cos, 수직 방향 swing 으로 sin 만큼 열린 문짝
      const ds = dirS * Math.cos(th), dn = swing * Math.sin(th);
      const [hx, hz] = this._pt(axis, c, hingeS, swing * t / 2);
      const [ex, ez] = axis === 'x' ? [ds, dn] : [dn, ds];
      const ry = Math.atan2(-ez, ex), cx = hx + ex * L / 2, cz = hz + ez * L / 2, H2 = op.top - 0.06;
      if (kind === 'glass') {
        this.obox('glass', cx, H2 / 2, cz, L, H2, 0.02, ry);
        this.obox('steel', cx, 0.06, cz, L, 0.12, 0.04, ry); this.obox('steel', cx, H2 - 0.04, cz, L, 0.08, 0.04, ry);
        this.obox('steel', hx + ex * 0.02, H2 / 2, hz + ez * 0.02, 0.04, H2, 0.04, ry); this.obox('steel', hx + ex * (L - 0.02), H2 / 2, hz + ez * (L - 0.02), 0.04, H2, 0.04, ry);
        this.obox('steel', hx + ex * (L - 0.1), 1.05, hz + ez * (L - 0.1), 0.04, 0.5, 0.09, ry);
      } else if (kind === 'lite') {   // 세로로 긴 유리창이 난 철문
        for (const [f0, f1, ya, yb, m, tk] of [[0, 0.3, 0, H2, 'doorLite', 0.045], [0.72, 1, 0, H2, 'doorLite', 0.045], [0.3, 0.72, 0, 0.35, 'doorLite', 0.045], [0.3, 0.72, 1.85, H2, 'doorLite', 0.045], [0.3, 0.72, 0.35, 1.85, 'tint', 0.01]]) { const f = ((f0 + f1) / 2) * L; this.obox(m, hx + ex * f, (ya + yb) / 2, hz + ez * f, (f1 - f0) * L, yb - ya, tk, ry); }
        this.obox('steel', hx + ex * (L - 0.09), 1.0, hz + ez * (L - 0.09), 0.13, 0.03, 0.1, ry);
      } else {
        this.obox(leafMat, cx, H2 / 2, cz, L, H2, 0.045, ry);
        this.obox('steel', hx + ex * (L - 0.09), 1.0, hz + ez * (L - 0.09), 0.13, 0.03, 0.1, ry);
      }
    };
    if (two) { leaf(op.a + 0.05, 1, w / 2 - 0.06); leaf(op.b - 0.05, -1, w / 2 - 0.06); }
    else if ((op.hinge ?? 'a') === 'a') leaf(op.a + 0.05, 1, w - 0.1); else leaf(op.b - 0.05, -1, w - 0.1);
    void mid;
  }

  /**
   * 유리벽 (틀 + 유리). o: { y0, h, every(세로 살 간격), rows:[가로 살 높이…], frame, band:[y, h](불투명 띠), open:[{a,b,top,door}] , ft }
   */
  glassWall(axis, c, a0, a1, o = {}) {
    if (this.zf) { const m = this._span(axis, c, a0, a1, o); return this.raw(() => this.glassWall(axis, ...m)); }
    if (a1 < a0) [a0, a1] = [a1, a0];
    const y0 = o.y0 ?? 0, h = o.h ?? this.H, y1 = y0 + h, fr = o.frame ?? 'frameDark', ft = o.ft ?? 0.08, fw = o.fw ?? 0.05;
    const opens = (o.open || []).map((p) => ({ top: 2.3, ...p })).sort((p, q) => p.a - q.a);
    const pane = (s0, s1, ya, yb) => {
      if (s1 - s0 < 0.01 || yb - ya < 0.01) return;
      this._slab(axis, c, s0, s1, ya, yb, 0.02, o.mat ?? 'glass');
      if (o.band) { const b0 = Math.max(ya, y0 + o.band[0]), b1 = Math.min(yb, y0 + o.band[0] + o.band[1]); if (b1 > b0) this._slab(axis, c, s0, s1, b0, b1, 0.026, 'frost'); }
      this._slab(axis, c, s0, s1, ya, ya + fw, ft, fr); this._slab(axis, c, s0, s1, yb - fw, yb, ft, fr);
      for (const r of o.rows || []) if (y0 + r > ya + 0.05 && y0 + r < yb - 0.05) this._slab(axis, c, s0, s1, y0 + r - fw / 2, y0 + r + fw / 2, ft, fr);
      const n = Math.max(1, Math.round((s1 - s0) / (o.every ?? 1.5)));
      for (let i = 0; i <= n; i++) { const s = s0 + ((s1 - s0) * i) / n; this._slab(axis, c, s - fw / 2, s + fw / 2, ya, yb, ft, fr); }
    };
    let cur = a0;
    const spans = [];
    for (const op of opens) {
      pane(cur, op.a, y0, y1); spans.push([cur, op.a]);
      if (y0 + op.top < y1) pane(op.a, op.b, y0 + op.top, y1);
      if (op.door) this._opening(axis, c, { sill: y0, ...op, top: y0 + op.top }, ft, o);
      cur = op.b;
    }
    pane(cur, a1, y0, y1); spans.push([cur, a1]);
    for (const [s0, s1] of spans) if (s1 - s0 > 0.01) { if (axis === 'x') this.collide(s0, c, s1, c, y0, y1, 0.06); else this.collide(c, s0, c, s1, y0, y1, 0.06); }
    return this;
  }
  glassX(z, x0, x1, o) { return this.glassWall('x', z, x0, x1, o); }
  glassZ(x, z0, z1, o) { return this.glassWall('z', x, z0, z1, o); }

  /** 유리 난간 (스테인리스 손잡이 두 줄 + 유리 + 검은 턱) */
  railing(axis, c, a0, a1, { h = 1.1, glass = true, y0 = 0 } = {}) {
    if (this.zf) { const m = this._span(axis, c, a0, a1, {}); return this.raw(() => this.railing(axis, m[0], m[1], m[2], { h, glass, y0 })); }
    if (a1 < a0) [a0, a1] = [a1, a0];
    this._slab(axis, c, a0, a1, y0, y0 + 0.12, 0.12, 'base');
    this._slab(axis, c, a0, a1, y0 + h - 0.05, y0 + h, 0.07, 'steel');
    this._slab(axis, c, a0, a1, y0 + h - 0.22, y0 + h - 0.18, 0.05, 'steel');
    if (glass) this._slab(axis, c, a0, a1, y0 + 0.12, y0 + h - 0.24, 0.015, 'glass');
    const n = Math.max(1, Math.round((a1 - a0) / 1.3));
    for (let i = 0; i <= n; i++) { const s = a0 + ((a1 - a0) * i) / n; this._slab(axis, c, s - 0.025, s + 0.025, y0, y0 + h, 0.05, 'steel'); }
    if (!glass) for (let i = 0; i < n * 5; i++) { const s = a0 + ((a1 - a0) * (i + 0.5)) / (n * 5); this._slab(axis, c, s - 0.008, s + 0.008, y0 + 0.12, y0 + h - 0.2, 0.016, 'steel'); }
    if (axis === 'x') this.collide(a0, c, a1, c, y0, y0 + h, 0.06); else this.collide(c, a0, c, a1, y0, y0 + h, 0.06);
    return this;
  }

  /**
   * 계단 한 줄 (Z 방향). z0 에서 z1 쪽으로 가며 ya → yb 로 오른다 (절대 높이가 아니라 층 기준).
   * rail: { x, side } 난간을 세울 변
   */
  flight({ x0, x1, z0, z1, ya, yb, n, mat = 'stair', rails = [], solid = false, axis = 'z' }) {
    if (this.zf) { const o = { x0: this._x(x0), x1: this._x(x1), z0: this._z(z0), z1: this._z(z1), ya, yb, n, mat, rails: rails.map((v) => (axis === 'x' ? this._z(v) : this._x(v))), solid, axis }; return this.raw(() => this.flight(o)); }
    if (axis === 'x') {
      // X 방향: x0 에서 x1 쪽으로 가며 ya → yb 로 오른다. z0~z1 이 폭. rails 는 손잡이를 세울 z 값
      const dx = (x1 - x0) / n, r = (yb - ya) / n, sgn = Math.sign(dx), zl = Math.min(z0, z1), zh = Math.max(z0, z1);
      for (let i = 0; i < n; i++) {
        const xa = x0 + dx * i, xb = xa + dx, top = ya + r * (i + 1);
        this.box(mat, xa, solid ? ya : top - r, zl, xb, top, zh);
        this.box('nosing', xa, top, zl, xa + sgn * 0.04, top + 0.006, zh);
      }
      if (!solid) this.slopeWall(mat === 'stair' ? 'wall' : mat, x0, (zl + zh) / 2, x1, (zl + zh) / 2, ya - WAIST, ya, yb, zh - zl - 0.02, yb - WAIST, true);
      this.ramps.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: zl, z1: zh, axis: 'x', a: x0, b: x1, ya: this.Y + ya, yb: this.Y + yb });
      for (const z of rails) {
        this.beam('steel', x0, ya + 0.95, z, x1, yb + 0.95, z, 0.05);
        const k = Math.max(2, Math.round(n / 3));
        for (let i = 0; i <= k; i++) { const f = i / k; this.box('steel', x0 + (x1 - x0) * f - 0.02, ya + (yb - ya) * f, z - 0.02, x0 + (x1 - x0) * f + 0.02, ya + (yb - ya) * f + 0.95, z + 0.02); }
      }
      return this;
    }
    const dz = (z1 - z0) / n, r = (yb - ya) / n, sgn = Math.sign(dz);
    for (let i = 0; i < n; i++) {
      const za = z0 + dz * i, zb = za + dz, top = ya + r * (i + 1);
      this.box(mat, x0, solid ? ya : top - r, Math.min(za, zb), x1, top, Math.max(za, zb));
      this.box('nosing', x0, top, za, x1, top + 0.006, za + sgn * 0.04);
    }
    if (!solid) this.slopeWall(mat === 'stair' ? 'wall' : mat, (x0 + x1) / 2, z0, (x0 + x1) / 2, z1, ya - WAIST, ya, yb, Math.abs(x1 - x0) - 0.02, yb - WAIST, true);   // 밑면: 톱니가 아니라 매끈한 칠한 면
    this.ramps.push({ x0, x1, z0: Math.min(z0, z1), z1: Math.max(z0, z1), a: z0, b: z1, ya: this.Y + ya, yb: this.Y + yb });
    for (const x of rails) {
      // 기울어진 손잡이 두 줄 + 기둥
      this.beam('steel', x, ya + 0.95, z0, x, yb + 0.95, z1, 0.05);
      this.beam('steel', x, ya + 0.55, z0, x, yb + 0.55, z1, 0.03);
      const k = Math.max(2, Math.round(n / 2));
      for (let i = 0; i <= k; i++) { const f = i / k; this.box('steel', x - 0.02, ya + (yb - ya) * f, z0 + (z1 - z0) * f - 0.02, x + 0.02, ya + (yb - ya) * f + 0.95, z0 + (z1 - z0) * f + 0.02); }
    }
    return this;
  }

  /** 비탈길 (Z 방향). z0 에서 ya, z1 에서 yb 높이. 옆면은 yBase 까지 */
  ramp(mat, x0, x1, z0, z1, ya, yb, yBase) {
    this.slopeWall(mat, (x0 + x1) / 2, z0, (x0 + x1) / 2, z1, yBase, ya, yb, this._x(x1) - this._x(x0));
    const a = this._z(z0), b = this._z(z1);
    this.ramps.push({ x0: this._x(x0), x1: this._x(x1), z0: Math.min(a, b), z1: Math.max(a, b), a, b, ya: this.Y + ya, yb: this.Y + yb });
    return this;
  }

  /**
   * 모은 조각을 실제 메시로 만든다 → { groups: Map(level → { body, ceil }) }
   * 큰 묶음은 바닥 평면에서 cell m 칸으로 나눈다 — 층 하나가 통째로 한 덩어리면 카메라 뒤쪽까지 늘 그리게 되므로,
   * 칸으로 나눠 두면 three 가 시야 밖 칸을 알아서 건너뛴다(보이는 화면은 똑같다).
   */
  /**
   * 묶음을 메시로. 층마다 body(구조: 벽·바닥·난간·계단·바깥 것) · ceil(천장) · inner(집기: 천장 밑 실내에 놓인 것) 세 무리.
   * inner 는 그 층에 있을 때만 다 그리고 다른 층에서는 가까운 칸만 그리므로(main.js) 칸으로 잘게 나눠 둔다.
   * 네모 면은 꼭짓점 4개 + 색인으로 담는다 (꼭짓점 1/3 줄임).
   * 무늬 없는 단색 재질(강철·검정·흰색 … 40여 가지)은 꼭짓점 색을 입혀 한 메시로 모은다 → 그리기 호출이 재질 수만큼 줄어든다.
   */
  build({ cell = 18, minSplit = 3000, cellIn = 12, minSplitIn = 500 } = {}) {
    const groups = new Map();
    const grp = (level) => { let g = groups.get(level); if (!g) { g = { body: new THREE.Group(), ceil: new THREE.Group(), inner: new THREE.Group() }; for (const x of Object.values(g)) x.matrixAutoUpdate = false; groups.set(level, g); } return g; };
    const same = (b, i, j) => b.pos[i * 3] === b.pos[j * 3] && b.pos[i * 3 + 1] === b.pos[j * 3 + 1] && b.pos[i * 3 + 2] === b.pos[j * 3 + 2]
      && b.nor[i * 3] === b.nor[j * 3] && b.nor[i * 3 + 1] === b.nor[j * 3 + 1] && b.nor[i * 3 + 2] === b.nor[j * 3 + 2] && b.uv[i * 2] === b.uv[j * 2] && b.uv[i * 2 + 1] === b.uv[j * 2 + 1];
    const chunks = new Map();   // `${level}|${part}|${mat}|${칸}` → { pos, nor, uv, idx, n, col }
    // 단색 재질 → 같은 성질끼리 한 재질(꼭짓점 색)
    const plain = (m) => !(m.map || m.alphaMap || m.emissiveMap || m.envMap || m.lightMap || m.aoMap || m.specularMap || m.transparent || m.opacity !== 1 || m.alphaTest || !m.depthWrite || !m.depthTest
      || m.polygonOffset || m.wireframe || m.vertexColors || (m.emissive && m.emissive.getHex())) && (m.type === 'MeshLambertMaterial' || m.type === 'MeshBasicMaterial');
    const shared = new Map(), tint = {};   // 성질 → 모은 재질 / 재질 이름 → { key, r, g, b }
    for (const [name, m] of Object.entries(this.M)) {
      if (!plain(m)) continue;
      const sig = `#${m.type}|${m.side}|${m.toneMapped}|${m.flatShading ? 1 : 0}|${m.fog}`;
      if (!shared.has(sig)) shared.set(sig, new THREE[m.type]({ vertexColors: true, side: m.side, toneMapped: m.toneMapped, flatShading: m.flatShading, fog: m.fog }));
      tint[name] = { key: sig, r: Math.round(m.color.r * 65535), g: Math.round(m.color.g * 65535), b: Math.round(m.color.b * 65535) };
    }
    this.shared = shared;
    const QUAD = [0, 1, 2, 5], TRI = [0, 1, 2];
    const put = (key, b, v0, quad, t) => {
      let c = chunks.get(key); if (!c) { c = { pos: [], nor: [], uv: [], idx: [], n: 0, col: t ? [] : null }; chunks.set(key, c); }
      if (t) for (let i = quad ? 4 : 3; i > 0; i--) c.col.push(t.r, t.g, t.b);
      for (const s of quad ? QUAD : TRI) { const v = v0 + s; c.pos.push(b.pos[v * 3], b.pos[v * 3 + 1], b.pos[v * 3 + 2]); c.nor.push(b.nor[v * 3], b.nor[v * 3 + 1], b.nor[v * 3 + 2]); c.uv.push(b.uv[v * 2], b.uv[v * 2 + 1]); }
      if (quad) { c.idx.push(c.n, c.n + 1, c.n + 2, c.n, c.n + 2, c.n + 3); c.n += 4; } else { c.idx.push(c.n, c.n + 1, c.n + 2); c.n += 3; }
    };
    const ceilBy = {}; for (const c of this.ceilings) (ceilBy[c.level] ||= []).push(c);
    const jobs = [], total = new Map();   // 나누기는 (층 · 갈래 · 재질) 합계로 정한다
    for (const [key, b] of this.batches) {
      if (!b.pos.length) continue;
      const [level, part0, mat] = key.split('|');
      const cs = part0 === 'obj' ? ceilBy[level] : null, y0 = (this.levelY[level] ?? 0) + 0.001, nv = b.pos.length / 3, t = tint[mat] || null;
      // 조각(네모 = 삼각형 2장, 아니면 1장)마다 가운데 점과 갈래(body · ceil · in)
      const prim = [];
      for (let v = 0; v < nv;) {
        const quad = v + 5 < nv && same(b, v + 3, v) && same(b, v + 4, v + 2);
        let cx, cy, cz;
        if (quad) { cx = (b.pos[v * 3] + b.pos[v * 3 + 6]) / 2; cy = (b.pos[v * 3 + 1] + b.pos[v * 3 + 7]) / 2; cz = (b.pos[v * 3 + 2] + b.pos[v * 3 + 8]) / 2; }
        else { cx = (b.pos[v * 3] + b.pos[v * 3 + 3] + b.pos[v * 3 + 6]) / 3; cy = (b.pos[v * 3 + 1] + b.pos[v * 3 + 4] + b.pos[v * 3 + 7]) / 3; cz = (b.pos[v * 3 + 2] + b.pos[v * 3 + 5] + b.pos[v * 3 + 8]) / 3; }
        let part = part0 === 'obj' ? 'body' : part0;
        if (cs && cy > y0) for (const c of cs) if (cy < c.y + 0.02 && inPoly(cx, cz, c.pts) && !c.holes.some((h) => inPoly(cx, cz, h))) { part = 'in'; break; }
        prim.push(v, quad, part, cx, cz);
        const tk = `${level}|${part}|${t ? t.key : mat}`; total.set(tk, (total.get(tk) || 0) + (quad ? 2 : 1));
        v += quad ? 6 : 3;
      }
      jobs.push({ level, mat: t ? t.key : mat, b, prim, t });
    }
    for (const { level, mat, b, prim, t } of jobs) {
      for (let i = 0; i < prim.length; i += 5) {
        const part = prim[i + 2], inner = part === 'in', size = inner ? cellIn : cell, base = `${level}|${part}|${mat}`;
        const cut = total.get(base) >= (inner ? minSplitIn : minSplit) ? `${Math.floor(prim[i + 3] / size)},${Math.floor(prim[i + 4] / size)}` : '';
        put(`${base}|${cut}`, b, prim[i], prim[i + 1], t);
      }
    }
    // 칸으로 나눴더니 너무 작은 조각(삼각형 240장 아래)은 그리기 호출만 늘리므로 재질별로 다시 한데 모은다
    for (const [key, c] of [...chunks]) {
      const at = key.lastIndexOf('|');
      if (at === key.length - 1 || c.idx.length >= 720) continue;
      const rk = key.slice(0, at) + '|~';
      let r = chunks.get(rk); if (!r) { r = { pos: [], nor: [], uv: [], idx: [], n: 0, col: c.col ? [] : null }; chunks.set(rk, r); }
      for (const v of c.pos) r.pos.push(v); for (const v of c.nor) r.nor.push(v); for (const v of c.uv) r.uv.push(v); for (const v of c.idx) r.idx.push(v + r.n);
      if (c.col) for (const v of c.col) r.col.push(v);
      r.n += c.n; chunks.delete(key);
    }
    for (const [key, c] of chunks) {
      const [level, part] = key.split('|'), mat = key.slice(level.length + part.length + 2, key.lastIndexOf('|'));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(c.pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(c.nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(c.uv, 2));
      g.setIndex(c.n > 65535 ? new THREE.Uint32BufferAttribute(c.idx, 1) : new THREE.Uint16BufferAttribute(c.idx, 1));
      if (c.col) g.setAttribute('color', new THREE.Uint16BufferAttribute(c.col, 3, true));
      const material = shared.get(mat) || this.M[mat];
      const mesh = new THREE.Mesh(g, material);
      mesh.matrixAutoUpdate = false;   // 움직이지 않는다
      if (material.transparent) mesh.renderOrder = 2;
      if (part === 'in') { g.computeBoundingBox(); const bb = g.boundingBox; mesh.userData.box = [bb.min.x, bb.min.z, bb.max.x, bb.max.z]; }
      grp(level)[part === 'ceil' ? 'ceil' : part === 'in' ? 'inner' : 'body'].add(mesh);
    }
    return groups;
  }
}
// 구조를 만드는 함수들: 이 안에서 만든 것은 '집기' 로 빠지지 않고 늘 그 층의 뼈대(body)에 남는다
for (const m of ['wall', 'poly', 'slopeWall', 'glassWall', 'railing', 'flight', 'ramp']) {
  const f = Builder.prototype[m];
  Builder.prototype[m] = function (...a) { this.struct++; try { return f.apply(this, a); } finally { this.struct--; } };
}

// ───────────────────────── 걷기 ─────────────────────────
function inPoly(x, z, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

export class Walker {
  constructor(world) {
    this.w = world;
    this.x = 0; this.z = 0; this.feet = 0; this.yaw = 0; this.pitch = 0; this.vy = 0;
    this.keys = new Set(); this.joy = { x: 0, y: 0 };
    this.EYE = 1.62; this.RADIUS = 0.28; this.STEP = 0.42; this.WALK = 2.0; this.RUN = 4.6; this.TURN = 1.9; this.JUMP = 4.8; this.jump = false;
    this.speedMul = 1; this.running = false;   // 속도 배수(×1·×1.5·×2) · 달리기(휴대폰 단추). 달리기는 배수 위에 또 빨라진다
    // JUMP 4.8 m/s → 약 1.2 m (예전 3.6 → 0.66 m). 머리가 천장에 닿으면 거기서 멈춘다
  }
  place(x, z, y, yaw = 0) { this.x = x; this.z = z; this.feet = y; this.yaw = yaw; this.pitch = 0; this.vy = 0; }
  /** 그 자리의 바닥·계단 높이들 */
  heightsAt(x, z) {
    const out = [];
    for (const s of this.w.surfaces) if (inPoly(x, z, s.pts) && !s.holes.some((h) => inPoly(x, z, h))) out.push({ y: s.y, thick: s.thick });
    for (const r of this.w.ramps) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) out.push({ y: r.ya + (((r.axis === 'x' ? x : z) - r.a) / (r.b - r.a)) * (r.yb - r.ya), thick: 0.3 });
    return out;
  }
  /** 그 자리 머리 위 가장 낮은 천장 높이 (없으면 null) */
  ceilingAt(x, z, feet = this.feet) {
    let best = null;
    for (const c of this.w.ceilings || []) {
      if (c.y < feet + 1.9 || (best !== null && c.y >= best)) continue;
      if (inPoly(x, z, c.pts) && !c.holes.some((h) => inPoly(x, z, h))) best = c.y;
    }
    return best;
  }
  /** 가장 가까운 벽(사람 키보다 높은 것만 — 난간·가구 제외). { px, pz: 벽 중심선 위 점, nx, nz: 벽에서 점 쪽 방향, r: 벽 두께 절반, d } */
  nearestWall(x, z, maxD = 1.5, feet = this.feet) {
    let best = null;
    for (const c of this.w.colliders) {
      if (c.y0 > feet + 0.5 || c.y1 < feet + 2.0) continue;
      const dx = c.bx - c.ax, dz = c.bz - c.az, L2 = dx * dx + dz * dz || 1;
      const tt = ((x - c.ax) * dx + (z - c.az) * dz) / L2;
      if (tt < -0.02 || tt > 1.02) continue;   // 벽 끝 바깥이면 모서리에 붙이지 않는다
      const t = Math.max(0, Math.min(1, tt));
      const px = c.ax + dx * t, pz = c.az + dz * t, d = Math.hypot(x - px, z - pz) - c.r;
      if (d > maxD || (best && d >= best.d)) continue;
      const L = Math.sqrt(L2); let nx = -dz / L, nz = dx / L;
      if ((x - px) * nx + (z - pz) * nz < 0) { nx = -nx; nz = -nz; }
      best = { px, pz, nx, nz, r: c.r, d };
    }
    return best;
  }
  groundAt(x, z, feet = this.feet) {
    let best = -Infinity;
    for (const h of this.heightsAt(x, z)) if (h.y <= feet + this.STEP && h.y > best) best = h.y;
    return best;
  }
  /** 머리 위가 낮거나(계단 밑) 턱이 높으면 못 간다 */
  blocked(x, z) {
    for (const h of this.heightsAt(x, z)) if (h.y > this.feet + this.STEP && h.y - h.thick < this.feet + 1.75) return true;
    return false;
  }
  pushOut(x, z) {
    const R = this.RADIUS;
    for (let pass = 0; pass < 3; pass++) {
      for (const c of this.w.colliders) {
        if (c.y1 < this.feet + 0.45 || c.y0 > this.feet + 1.6) continue;   // 점프해서 발이 충분히 올라가면 난간(1.1 m)도 넘는다
        const dx = c.bx - c.ax, dz = c.bz - c.az, L2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((x - c.ax) * dx + (z - c.az) * dz) / L2));
        const px = c.ax + dx * t, pz = c.az + dz * t;
        let ox = x - px, oz = z - pz;
        const d = Math.hypot(ox, oz), min = R + c.r;
        if (d >= min) continue;
        if (d < 1e-5) { ox = -dz; oz = dx; const l = Math.hypot(ox, oz) || 1; ox /= l; oz /= l; x = px + ox * min; z = pz + oz * min; } else { x = px + (ox / d) * min; z = pz + (oz / d) * min; }
      }
    }
    return [x, z];
  }
  tryMove(dx, dz) {
    const step = (mx, mz) => {
      const [nx, nz] = this.pushOut(this.x + mx, this.z + mz);
      if (this.blocked(nx, nz)) return false;
      if (this.groundAt(nx, nz) === -Infinity) return false;
      this.x = nx; this.z = nz; return true;
    };
    if (!step(dx, dz)) { if (!step(dx, 0)) step(0, dz); }
  }
  update(dt) {
    const k = this.keys;
    if (k.has('ArrowLeft')) this.yaw += this.TURN * dt;
    if (k.has('ArrowRight')) this.yaw -= this.TURN * dt;
    let fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - this.joy.y;
    let str = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0) + this.joy.x;
    const len = Math.hypot(fwd, str);
    if (len > 1) { fwd /= len; str /= len; }
    if (len > 0.01) {
      const speed = ((k.has('ShiftLeft') || k.has('ShiftRight') || this.running) ? this.RUN : this.WALK) * this.speedMul;
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const total = speed * dt, n = Math.max(1, Math.ceil(total / 0.12));
      for (let i = 0; i < n; i++) this.tryMove(((fx * fwd + rx * str) * total) / n, ((fz * fwd + rz * str) * total) / n);
    }
    const g = this.groundAt(this.x, this.z);
    if (g === -Infinity) return;
    // 점프: 땅에 서 있을 때만. 오르는 동안 머리 위가 막히면 멈춘다
    if (this.jump) { this.jump = false; if (this.vy === 0 && Math.abs(this.feet - g) < 0.05) this.vy = this.JUMP; }
    if (this.vy > 0) {
      this.vy -= 9.8 * dt; const next = this.feet + this.vy * dt;
      const bump = this.heightsAt(this.x, this.z).some((h) => h.y > next + this.STEP && h.y - h.thick < next + 1.75);
      if (bump) this.vy = 0; else this.feet = next;
      if (this.vy === 0) this.vy = -0.01;
    }
    else if (g >= this.feet - 0.02) { this.feet += (g - this.feet) * Math.min(1, dt * 14); this.vy = 0; }
    else { this.vy -= 9.8 * dt; this.feet = Math.max(g, this.feet + this.vy * dt); if (this.feet === g) this.vy = 0; }
  }
}
