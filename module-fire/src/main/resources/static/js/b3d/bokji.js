/* =========================================================================
 * 복지관 실사 3D 모델 (b3d/bokji.js)
 *
 * 평면도는 방 배치를 참고만 하고, 현장 사진을 보고 실제 치수(m)로 직접 조립했다.
 *   X = 동쪽 +, Z = 남쪽 +. 1층 평면도 1px ≈ 0.03 m (건물 약 38 × 21 m), 층고 4 m.
 *   지하 1층(-4) · 1층(0) · 2층(4) · 3층(8) · 옥상(12)
 *   - 1층 남쪽 출입구 로비는 2층까지 뚫린 높은 공간(유리 커튼월), 2층 복도가 난간 너머로 내려다본다.
 *   - 주 계단실은 남동쪽 (X 32.9~38, Z 15.3~21), 지하~옥상을 U자로 잇는다. 지하 동쪽 바깥 계단은 지상으로 나간다.
 * ========================================================================= */
import { R } from './kit.js?v=20261217a';

const PI = Math.PI;
const ZO = -3.65, XO = 42.1;                    // 지하 실외 통로 바깥 옹벽 (북쪽 Z · 동쪽 X) — 통로 폭 약 4 m
const WN = [13.65, 17.05], WC = 17.15, WS = [17.25, 20.7];   // 2~3층 바깥 계단(서쪽): 북쪽 줄 · 가운데 벽 · 남쪽 줄 (한 줄 약 3.4 m)
const GY = -0.45;                               // 바깥 땅 높이 — 1층 바닥보다 계단 세 칸 낮다 (입구 사진)
const BR = [13.5, 15.3];                        // 지하 바깥 계단 끝 위를 건너는 구름다리 (1층 동쪽 문 ↔ 동쪽 마당) Z 범위
const SE = 23.9;                                // 1~2층 바깥 계단(남쪽) 바깥 난간벽 — 계단 폭 2.6 m
const ZN = 16.8, ZS = 19.8, ZL = 20.9;          // 계단: 층 참 끝 · 중간 참 시작 · 중간 참 끝
const FA = [33.05, 35.3], FB = [35.6, 37.85];   // 서쪽(오르는 첫 줄) · 동쪽(되돌아 오르는 줄)
const F1 = [[0.45, 1.65], [9.3, 1.65], [9.3, 0.45], [38, 0.45], [38, 21], [32.9, 21], [32.9, 19.2], [24.6, 19.2], [24.6, 21], [2.3, 21], [2.3, 13.5], [0.45, 13.5]];
const NB = [[0.45, 1.65], [9.3, 1.65], [9.3, 0.45], [38, 0.45], [38, 13.5], [0.45, 13.5]];   // 북쪽 본체 (2·3층 공통)

const W = (a, b, o = {}) => ({ a, b, sill: 0.9, top: 2.7, fill: 'glass', ...o });
const wins = (a0, a1, n, w, o) => Array.from({ length: n }, (_, i) => { const c = a0 + ((a1 - a0) * (i + 0.5)) / n; return W(c - w / 2, c + w / 2, o); });
const at = (b, x, z, ry = 0) => (mat, lx, y0, lz, sx, sy, sz) => { const c = Math.cos(ry), s = Math.sin(ry); b.obox(mat, x + lx * c + lz * s, y0 + sy / 2, z - lx * s + lz * c, sx, sy, sz, ry); };
const block = (b, x, z, w, d, ry, h = 1.0) => {
  const c = Math.cos(ry), s = Math.sin(ry), long = Math.max(w, d), short = Math.min(w, d), half = Math.max(0, (long - short) / 2);
  const [ux, uz] = w >= d ? [c, -s] : [s, c];
  b.collide(x - ux * half, z - uz * half, x + ux * half, z + uz * half, 0, h, Math.max(0.05, short / 2 - 0.08));
};

// ───────────────────────── 집기 ─────────────────────────
function sofa(b, x, z, w, ry = 0, mat = 'sofa', d = 0.9) {
  const p = at(b, x, z, ry);
  p(mat, 0, 0.1, 0, w, 0.3, d);
  p(mat, 0, 0.4, 0.06, w - 0.4, 0.1, d - 0.3);
  p(mat, 0, 0.4, -d / 2 + 0.11, w, 0.42, 0.22);
  p(mat, -w / 2 + 0.1, 0.4, 0.05, 0.2, 0.2, d - 0.1); p(mat, w / 2 - 0.1, 0.4, 0.05, 0.2, 0.2, d - 0.1);
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p('chairWood', i * (w / 2 - 0.1), 0, j * (d / 2 - 0.1), 0.05, 0.1, 0.05);
  block(b, x, z, w, d, ry, 0.8);
}
function chair(b, x, z, ry = 0, mat = 'fabYellow', leg = 'steel') {
  const p = at(b, x, z, ry);
  p(mat, 0, 0.42, 0, 0.46, 0.06, 0.46);
  p(mat, 0, 0.48, -0.21, 0.46, 0.4, 0.05);
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p(leg, i * 0.2, 0, j * 0.2, 0.03, 0.42, 0.03);
}
function roundTable(b, x, z, r = 0.45, top = 'white', h = 0.72) {
  b.cyl(top, x, h - 0.04, z, r, 0.04, 20); b.cyl('steel', x, 0.02, z, 0.04, h - 0.06, 8); b.cyl('steel', x, 0, z, r * 0.55, 0.02, 16);
  b.collide(x, z, x, z, 0, h, r * 0.7);
}
function table(b, x, z, w, d, ry = 0, top = 'deskTop', h = 0.72) {
  const p = at(b, x, z, ry);
  p(top, 0, h - 0.04, 0, w, 0.04, d);
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) p('steel', i * (w / 2 - 0.07), 0, j * (d / 2 - 0.07), 0.04, h - 0.04, 0.04);
  block(b, x, z, w, d, ry, h);
}
/** 식탁·회의 탁자 + 둘러앉는 의자 */
function tableSet(b, x, z, w, d, ry = 0, perSide = 2, cm = 'sofaDark', top = 'deskTop') {
  table(b, x, z, w, d, ry, top);
  const c = Math.cos(ry), s = Math.sin(ry);
  for (let i = 0; i < perSide; i++) {
    const lx = -w / 2 + (w * (i + 0.5)) / perSide;
    for (const side of [-1, 1]) { const lz = side * (d / 2 + 0.3); chair(b, x + lx * c + lz * s, z - lx * s + lz * c, ry + (side > 0 ? PI : 0), cm, 'black'); }
  }
}
function planter(b, x, z, w, ry = 0, d = 0.45, h = 0.7) {
  const p = at(b, x, z, ry);
  p('white', 0, 0, 0, w, h, d); p('hedge', 0, h, 0, w - 0.06, 0.36, d - 0.06);
  block(b, x, z, w, d, ry, 1.0);
}
function plant(b, x, z, s = 1, pot = 'white') {
  b.cyl(pot, x, 0, z, 0.19 * s, 0.45 * s, 12, 0.26 * s); b.cyl('trunk', x, 0.45 * s, z, 0.025, 0.5 * s, 6);
  b.ball('plant', x, 1.15 * s, z, 0.42 * s, 1.25); b.ball('plant', x + 0.16 * s, 0.9 * s, z + 0.1 * s, 0.3 * s);
  b.collide(x, z, x, z, 0, 1.2, 0.15);
}
function desk(b, x, z, ry = 0) {
  const p = at(b, x, z, ry), c = Math.cos(ry), s = Math.sin(ry);
  p('deskTop', 0, 0.7, 0, 1.5, 0.04, 0.7); p('white', -0.72, 0, 0, 0.04, 0.7, 0.66); p('white', 0.72, 0, 0, 0.04, 0.7, 0.66); p('white', 0, 0.3, -0.33, 1.4, 0.4, 0.03);
  p('black', 0, 0.84, -0.18, 0.55, 0.34, 0.03); p('black', 0, 0.74, -0.18, 0.08, 0.1, 0.08); p('screen', 0, 0.86, -0.162, 0.5, 0.3, 0.004);
  p('wallGray', 0, 0.74, -0.345, 1.5, 0.42, 0.03);
  chair(b, x + 0.62 * s, z + 0.62 * c, ry + PI, 'sofaDark', 'black');
  block(b, x, z, 1.5, 0.7, ry, 0.75);
}
function officeChair(b, x, z, ry = 0, mat = 'black', big = false) {
  const p = at(b, x, z, ry), w = big ? 0.6 : 0.48;
  p(mat, 0, 0.42, 0, w, big ? 0.14 : 0.07, w); p(mat, 0, 0.58, -w / 2 + 0.02, w - 0.04, big ? 0.72 : 0.5, big ? 0.14 : 0.06);
  for (const s of [-1, 1]) { p(mat, s * (w / 2 + 0.02), 0.64, 0, 0.05, 0.04, w * 0.6); p('steel', s * (w / 2 + 0.02), 0.44, 0.02, 0.03, 0.2, 0.03); }
  p('steel', 0, 0.08, 0, 0.05, 0.34, 0.05); p('steel', 0, 0.05, 0, w, 0.04, 0.05); p('steel', 0, 0.05, 0, 0.05, 0.04, w);
}
/** 칸막이 책상 한 자리. 사람은 로컬 +z 쪽에 앉아 -z(앞 칸막이)를 본다 */
function cubicle(b, x, z, ry = 0, w = 1.2) {
  const p = at(b, x, z, ry), s = Math.sin(ry), c = Math.cos(ry);
  p('deskTop', 0, 0.7, 0, w, 0.04, 0.7); p('white', w / 2 - 0.24, 0, 0.02, 0.4, 0.62, 0.56);
  p('partition', 0, 0.02, -0.365, w + 0.06, 1.16, 0.04); p('frameDark', 0, 1.18, -0.365, w + 0.06, 0.025, 0.045);
  for (const k of [-1, 1]) { p('partition', k * (w / 2 + 0.015), 0.02, 0, 0.03, 1.16, 0.7); p('frameDark', k * (w / 2 + 0.015), 1.18, 0, 0.032, 0.025, 0.7); }
  p('black', 0, 0.74, -0.2, 0.2, 0.02, 0.16); p('black', 0, 0.75, -0.22, 0.05, 0.12, 0.04); p('black', 0, 0.86, -0.2, 0.55, 0.32, 0.03); p('screen', 0, 0.88, -0.183, 0.51, 0.28, 0.004);
  p('black', -0.03, 0.74, 0.08, 0.42, 0.02, 0.14);
  officeChair(b, x + 0.6 * s, z + 0.6 * c, ry + PI);
  block(b, x, z, w, 0.74, ry, 1.18);
}
/** 칸막이 책상 묶음: 가운데 칸막이를 두고 서쪽 줄 · 동쪽 줄이 마주 본다. nW·nE = 줄별 자리 수, 적은 줄은 남쪽에 맞춘다 */
function cluster(b, cx, z0, nW, nE, w = 1.1) {
  const step = w + 0.06, n = Math.max(nW, nE);
  for (let i = 0; i < nW; i++) cubicle(b, cx - 0.39, z0 + step * (n - nW + i + 0.5), -PI / 2, w);
  for (let i = 0; i < nE; i++) cubicle(b, cx + 0.39, z0 + step * (n - nE + i + 0.5), PI / 2, w);
}
/** 냉장고 (앞면 로컬 +z) */
function fridge(b, x, z, ry = 0, w = 0.7, h = 1.75) {
  const p = at(b, x, z, ry);
  p('white', 0, 0.04, 0, w, h - 0.04, 0.66); p('black', 0, 0, 0, w - 0.06, 0.04, 0.6);
  p('frameDark', 0, h * 0.68, 0.331, w, 0.012, 0.004); p('steel', w / 2 - 0.07, h * 0.36, 0.35, 0.03, h * 0.28, 0.03); p('steel', w / 2 - 0.07, h * 0.72, 0.35, 0.03, h * 0.16, 0.03);
  block(b, x, z, w, 0.66, ry, h);
}
/** 키 큰 양문 수납장 줄 (앞면 로컬 +z) */
function cabinets(b, x, z, ry, n, w = 0.8, h = 2.1, mat = 'white') {
  const p = at(b, x, z, ry), W0 = n * w;
  p(mat, 0, 0, 0, W0, h, 0.5);
  for (let i = 0; i < n; i++) {
    const c0 = -W0 / 2 + w * (i + 0.5);
    p('frameDark', c0, 0.06, 0.251, 0.008, h - 0.08, 0.004); if (i) p('frameDark', c0 - w / 2, 0.02, 0.251, 0.012, h - 0.04, 0.004);
    for (const s of [-1, 1]) p('steel', c0 + s * 0.05, 0.95, 0.27, 0.02, 0.2, 0.03);
  }
  block(b, x, z, W0, 0.5, ry, h);
}
/** 옷걸이 행거 (가로대 방향 = 로컬 x) */
function rack(b, x, z, ry, w, cols) {
  const p = at(b, x, z, ry);
  for (const s of [-1, 1]) { p('white', (s * w) / 2, 0.05, 0, 0.035, 1.6, 0.035); p('white', (s * w) / 2, 0, 0, 0.05, 0.05, 0.45); }
  p('white', 0, 1.62, 0, w + 0.12, 0.035, 0.035); p('white', 0, 0.18, 0, w, 0.03, 0.03);
  const n = Math.floor((w - 0.12) / 0.085);
  for (let i = 0; i < n; i++) { const m = cols[(i * 7 + 3) % cols.length], lx = -w / 2 + 0.1 + i * 0.085, len = 0.72 + ((i * 5) % 4) * 0.07; p('steel', lx, 1.56, 0, 0.012, 0.07, 0.012); p(m, lx, 1.56 - len, 0, 0.06, len, 0.4 + ((i * 3) % 3) * 0.03); }
  block(b, x, z, w, 0.4, ry, 1.6);
}
/** 화장실 칸 (앞 = 북쪽 z zf, 뒤 = 남쪽 벽). 문은 안으로 열려 있다 */
function stalls(b, x0, w, n, zf, zb) {
  for (let i = 0; i <= n; i++) { const x = x0 + w * i; b.box('partition', x - 0.015, 0.12, zf, x + 0.015, 2.0, zb); b.collide(x, zf, x, zb, 0, 2, 0.03); }
  for (let i = 0; i < n; i++) {
    const a = x0 + w * i, g = (w - 0.62) / 2, cx = a + w / 2;
    b.box('partition', a, 0.12, zf - 0.015, a + g, 2.0, zf + 0.015).box('partition', a + w - g, 0.12, zf - 0.015, a + w, 2.0, zf + 0.015);
    b.obox('cabinetGray', a + g + 0.1, 1.04, zf + 0.3, 0.6, 1.8, 0.025, -1.25);
    b.box('white', cx - 0.2, 0.4, zb - 0.2, cx + 0.2, 0.78, zb - 0.02); b.cyl('white', cx, 0, zb - 0.42, 0.13, 0.38, 14, 0.2); b.cyl('white', cx, 0.38, zb - 0.42, 0.21, 0.04, 16);
  }
}
/** 세면대 줄 + 거울. z = 벽면, 방은 남쪽 */
function basins(b, x0, x1, z, n) {
  b.box('granite', x0, 0.78, z, x1, 0.84, z + 0.5).box('cabinetGray', x0 + 0.03, 0.55, z + 0.02, x1 - 0.03, 0.78, z + 0.46).box('steel', x0, 1.1, z, x1, 1.9, z + 0.02);
  for (let i = 0; i < n; i++) { const x = x0 + ((x1 - x0) * (i + 0.5)) / n; b.cyl('white', x, 0.83, z + 0.27, 0.17, 0.035, 18, 0.2); b.box('steel', x - 0.015, 0.84, z + 0.06, x + 0.015, 1.02, z + 0.09).box('steel', x - 0.012, 1.0, z + 0.06, x + 0.012, 1.02, z + 0.2); }
  b.collide(x0 + 0.2, z + 0.25, x1 - 0.2, z + 0.25, 0, 0.9, 0.22);
}
/** 낮은 턱 + X 자 살 철제 난간 (옥상 가장자리) */
function latticeRail(b, axis, c, a0, a1) {
  const q = (s, y) => (axis === 'x' ? [s, y, c] : [c, y, s]), n = Math.max(1, Math.round((a1 - a0) / 1.5)), d = (a1 - a0) / n;
  b._slab(axis, c, a0, a1, 0, 0.3, 0.3, 'concrete');
  for (const [y, w] of [[1.2, 0.05], [0.4, 0.035]]) b.beam('steel', ...q(a0, y), ...q(a1, y), w);
  for (let i = 0; i <= n; i++) { const s = a0 + d * i; b._slab(axis, c, s - 0.02, s + 0.02, 0.3, 1.2, 0.04, 'steel'); if (i < n) { b.beam('steel', ...q(s, 0.4), ...q(s + d, 1.2), 0.02); b.beam('steel', ...q(s, 1.2), ...q(s + d, 0.4), 0.02); } }
  if (axis === 'x') b.collide(a0, c, a1, c, 0, 1.2, 0.15); else b.collide(c, a0, c, a1, 0, 1.2, 0.15);
}
/** 태양광 — 철골 다리 위에 남쪽으로 기운 판. 북쪽이 높다 (옥상 사진) */
function solarArray(b, x0, x1, z0, z1, yHi = 3.1, yLo = 1.2) {
  const rows = Math.max(1, Math.round((z1 - z0) / 1.75)), cols = Math.round((x1 - x0) / 1.08), dz = (z1 - z0) / rows, dx = (x1 - x0) / cols;
  const Y = (z) => yHi + ((yLo - yHi) * (z - z0)) / (z1 - z0);
  for (let r = 0; r < rows; r++) {
    const za = z0 + dz * r, zb = za + dz;
    for (let i = 0; i < cols; i++) b.beam('solar', x0 + dx * (i + 0.5), Y(za), za, x0 + dx * (i + 0.5), Y(zb), zb, dx - 0.02, 0.04);
    for (const f of [0.22, 0.78]) { const z = za + dz * f; b.beam('steel', x0, Y(z) - 0.07, z, x1, Y(z) - 0.07, z, 0.06); }
  }
  const n = Math.max(1, Math.round((x1 - x0 - 1) / 3)), zs = [z0 + 0.6, (z0 + z1) / 2, z1 - 0.6], xs = Array.from({ length: n + 1 }, (_, i) => x0 + 0.5 + ((x1 - x0 - 1) * i) / n);
  xs.forEach((x, i) => {
    b.beam('steel', x, Y(z0) - 0.16, z0 + 0.1, x, Y(z1) - 0.16, z1 - 0.1, 0.08, 0.12);
    for (const z of zs) { b.box('steel', x - 0.05, 0, z - 0.05, x + 0.05, Y(z) - 0.16, z + 0.05).box('steel', x - 0.14, 0, z - 0.14, x + 0.14, 0.03, z + 0.14); b.collide(x, z, x, z, 0, 3, 0.08); }
    if (i % 2 === 0 && i < n) { const z = zs[0], h = Y(z) - 0.5; b.beam('steel', x, 0.5, z, xs[i + 1], h, z, 0.05); b.beam('steel', x, h, z, xs[i + 1], 0.5, z, 0.05); }
  });
  const zm = z0 + ((yHi - 2.0) / (yHi - yLo)) * (z1 - z0), r = (z1 - zm) / 2;   // 판이 사람 키보다 낮은 남쪽 부분은 막는다
  b.collide(x0 + r, zm + r, x1 - r, zm + r, 0, 2.0, r);
}
function pedestal(b, x, z) {
  b.box('glowWarm', x - 0.37, 0, z - 0.27, x + 0.37, 0.05, z + 0.27); b.box('white', x - 0.35, 0.05, z - 0.25, x + 0.35, 0.9, z + 0.25);
  b.box('glass', x - 0.3, 0.9, z - 0.2, x + 0.3, 1.35, z + 0.2); b.box('paintA', x - 0.12, 0.9, z - 0.08, x + 0.02, 1.12, z + 0.08); b.box('paintB', x + 0.06, 0.9, z - 0.06, x + 0.2, 1.05, z + 0.06);
  b.collide(x - 0.1, z, x + 0.1, z, 0, 1.3, 0.25);
}
/** 천장 매입등 (동그란 것) */
function downlights(b, x0, z0, x1, z1, y, step = 2.4) {
  const part = b.part; b.setPart('ceil');
  const nx = Math.max(1, Math.round((x1 - x0) / step)), nz = Math.max(1, Math.round((z1 - z0) / step));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) b.cyl('glow', x0 + ((x1 - x0) * (i + 0.5)) / nx, y - 0.014, z0 + ((z1 - z0) * (j + 0.5)) / nz, 0.09, 0.012, 10);
  b.setPart(part);
}
/** 천장 긴 등 */
function panelLights(b, x0, z0, x1, z1, y, stepX = 3, stepZ = 3, alongX = true) {
  const part = b.part; b.setPart('ceil');
  const nx = Math.max(1, Math.round((x1 - x0) / stepX)), nz = Math.max(1, Math.round((z1 - z0) / stepZ));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / nx, z = z0 + ((z1 - z0) * (j + 0.5)) / nz;
    if (alongX) b.box('glow', x - 0.6, y - 0.02, z - 0.15, x + 0.6, y - 0.004, z + 0.15); else b.box('glow', x - 0.15, y - 0.02, z - 0.6, x + 0.15, y - 0.004, z + 0.6);
  }
  b.setPart(part);
}
function radiator(b, x0, x1, z, side = -1) {
  b.box('white', x0, 0.15, z + side * 0.06, x1, 0.75, z + side * 0.2);
  for (let x = x0 + 0.06; x < x1; x += 0.12) b.box('wallGray', x, 0.18, z + side * 0.2, x + 0.02, 0.72, z + side * 0.215);
}

/** 기준점 [도면 px, 모델 m] 사이를 곧게 잇는 변환 (양 끝 밖은 끝 구간 기울기로 이어 간다) */
const pl = (pts) => (v) => { let i = 0; while (i < pts.length - 2 && v > pts[i + 1][0]) i++; const [a, A] = pts[i], [c, C] = pts[i + 1]; return A + ((v - a) / (c - a)) * (C - A); };

// ───────────────────────── 주 계단 ─────────────────────────
/** 지금 층에서 한 층 위로 오르는 U자 계단 (서쪽 줄로 남쪽을 향해 오르고, 중간 참에서 돌아 동쪽 줄로 북쪽을 향해 오른다) */
function mainStair(b) {
  b.flight({ x0: FA[0], x1: FA[1], z0: ZN, z1: ZS, ya: 0, yb: 2, n: 12, rails: [FA[1] + 0.06] });
  b.box('stair', 33.0, 1.8, ZS, 37.85, 2.0, ZL);
  b.floor(null, R(33.0, ZS, 37.85, ZL), 2.0, { thick: 0.2 });
  b.flight({ x0: FB[0], x1: FB[1], z0: ZS, z1: ZN, ya: 2, yb: 4, n: 12, rails: [FB[0] - 0.06] });
  b.collide(35.45, ZN, 35.45, ZS, 0, 5.0, 0.12);
  b.beam('steel', FA[1] + 0.06, 2.95, ZS, FB[0] - 0.06, 2.95, ZS, 0.05);
  for (const [x, za, zb, ya] of [[FA[1] + 0.06, ZN, ZS, 0], [FB[0] - 0.06, ZS, ZN, 2]]) for (let i = 0; i < 24; i++) { const f = (i + 0.5) / 24, z = za + (zb - za) * f, y = ya + 2 * f; b.box('steel', x - 0.008, y, z - 0.008, x + 0.008, y + 0.94, z + 0.008); }
  b.beam('steel', FA[0] + 0.07, 0.95, ZN, FA[0] + 0.07, 2.95, ZS, 0.04);
  b.beam('steel', FB[1] - 0.07, 2.95, ZS, FB[1] - 0.07, 4.95, ZN, 0.04);
  b.beam('steel', 33.07, 2.95, ZL - 0.07, 37.8, 2.95, ZL - 0.07, 0.04);
}
/** 계단실 남쪽 벽의 좁고 긴 창 (중간 참 높이) */
const slit = (lower) => [{ a: 35.25, b: 35.65, sill: 2.4, top: 4.0, fill: 'glass', cols: 1, rows: 2 }, ...(lower ? [{ a: 35.25, b: 35.65, sill: 0, top: 1.4, fill: 'glass', cols: 1, rows: 2, block: true }] : [])];

// ───────────────────────── 지하 1층 ─────────────────────────
function levelB1(b) {
  b.setLevel('B1', -4); b.H = 3.7;
  // 실내(주방 · 식당 · 계단실)는 1층 건물 바로 밑이고, 문을 나서면 실외다.
  // 실외 통로는 건물 북쪽 · 동쪽을 ㄱ 자로 돌아 바깥 계단까지 이어지며 위가 하늘로 뚫려 있다.
  b.floor('tileGray', R(9.5, 0.45, 38, 21), 0);
  b.floor('paver', R(9.5, ZO, XO, 0.45), 0).floor('paver', R(38, 0.45, XO, 21), 0);
  // 건물 바깥 벽 · 옹벽 (붉은 벽돌). 바깥 땅은 1층 바닥보다 낮다
  const outer = { out: 1, h: 4 }, RW = 4 + GY, ret = { h: RW, mat: 'brick', base: false };
  b.wallX(0.45, 9.5, 38.15, { ...outer, out: -1, open: [{ a: 11.2, b: 12.2, door: 'steel' }, { a: 17.0, b: 18.8, door: 'wood2' }] });
  b.wallZ(38, 0.45, 15.3, { ...outer, open: [{ a: 12.8, b: 14.6, door: 'wood2' }] });
  b.wallZ(9.5, 0.45, 21).wallX(21, 9.5, 32.9).wallX(21, 32.9, 38, { h: 4 }).wallZ(38, 15.3, 21, { ...outer });
  // 통로 바깥쪽 옹벽
  b.wallX(ZO, 9.42, XO + 0.08, ret).wallZ(XO, ZO, 15.3, ret).wallZ(9.5, ZO, 0.3, ret);
  // 주방 · 식당
  b.wallZ(14, 0.6, 21, { open: [{ a: 6.5, b: 13.5, sill: 1.0, top: 2.2, block: true }, { a: 15.6, b: 16.6, door: 'steel', swing: -1 }] });
  b.wallX(17.5, 9.5, 14, { open: [{ a: 11.2, b: 12.1, door: 'wood' }] });
  // 계단실 (실내) — 문은 식당 쪽 하나. 동쪽 줄 밑은 벽으로 막힌 작은 방
  b.wallZ(32.9, 15.3, 21, { h: 4, open: [{ a: 15.55, b: 16.65, door: 'steel', swing: -1 }] });
  b.wallX(15.3, 32.9, 38, { h: 4 });
  b.wallX(ZN, 35.45, 38, { open: [{ a: 36.4, b: 37.2 }] }).wallZ(35.45, ZN, ZS, { t: 0.1 }).wallX(ZS, 35.45, 38, { h: 1.8 });
  mainStair(b);
  // 바깥 계단 (지상으로) — 동쪽 통로 끝에서 남쪽으로 오른다
  b.flight({ x0: 38.2, x1: XO - 0.15, z0: 15.35, z1: 22.05, ya: 0, yb: RW, n: 22, mat: 'granite', solid: true, rails: [38.3, XO - 0.25] });
  b.wallZ(XO, 15.3, 22.15, ret).wallZ(38.1, 21, 22.15, { ...ret, t: 0.2 });
  b.ceiling('concrete', R(38.15, BR[0], XO - 0.08, BR[1]), 3.49);   // 구름다리 밑
  b.box('frameDark', 38.2, 0.002, 12.9, XO - 0.1, 0.008, 13.15).box('glow', 38.15, 2.6, 16.6, 38.22, 2.75, 16.9);
  // 천장 · 등
  b.ceiling('ceil', R(9.5, 0.45, 38, 15.3), 3.0).ceiling('ceil', R(9.5, 15.3, 32.9, 21), 3.0);
  panelLights(b, 14.5, 1, 32.5, 20.5, 3.0, 3.6, 3.2);
  panelLights(b, 33, 1, 37.5, 14.6, 3.0, 3.6, 3.4);
  panelLights(b, 9.8, 1, 13.7, 17, 3.0, 4, 3.2);
  // 식당 — 4인 식탁
  for (let x = 16.2; x <= 31.2; x += 2.5) for (let z = 4.0; z <= 19.6; z += 2.2) tableSet(b, x, z, 1.3, 0.75, 0, 2, 'fabBlue', 'white');
  for (let z = 4.0; z <= 12.8; z += 2.2) tableSet(b, 33.9, z, 1.3, 0.75, 0, 2, 'fabBlue', 'white');
  // 배식대 · 주방
  b.box('steel', 14.1, 0, 6.5, 14.9, 0.9, 13.5).box('steel', 14.1, 0.9, 6.5, 14.2, 1.0, 13.5); b.collide(14.5, 6.8, 14.5, 13.2, 0, 1, 0.35);
  b.box('steel', 9.7, 0, 5, 10.5, 0.9, 16.5).box('steel', 12.6, 0, 6.8, 13.8, 0.9, 13.2).box('steel', 9.7, 0, 16.6, 10.9, 1.9, 17.3);
  b.collide(10.1, 5.3, 10.1, 16.2, 0, 1, 0.35); b.collide(13.2, 7.2, 13.2, 12.8, 0, 1, 0.5);
  b.box('signGreen', 32.75, 2.3, 15.7, 32.8, 2.5, 16.5);
  b.label('식당', 24, 12).label('주방', 11.8, 10).label('계단 (1층)', 34.2, 16).label('바깥 계단', 40, 14.2).label('실외 통로', 40, 6).label('실외 통로', 24, -1.6).label('창고', 11.8, 19.2);
}

// ───────────────────────── 1층 ─────────────────────────
function level1(b) {
  b.setLevel('1F', 0); b.H = 3.7;
  const stairHole = R(33.0, ZN, 37.9, 20.95), pit = [[9.58, ZO + 0.08], [XO - 0.08, ZO + 0.08], [XO - 0.08, 22.05], [38.1, 22.05], [38.1, 0.35], [9.58, 0.35]];   // pit = 지하 실외 통로 + 바깥 계단 (위가 뚫린 곳)
  // 땅 (건물 밖도 걸을 수 있다)
  const gy = GY - 0.02, rail = { glass: false, y0: GY };
  b.floor('asphalt', R(-45, -35, 95, 75), GY - 0.03, { holes: [pit, F1], walk: false });
  b.floor(null, R(-45, -35, 95, 75), GY, { holes: [pit, F1] });
  b.floor(null, F1, 0, { holes: [stairHole] });
  b.poly('paverRed', R(14, 21.16, 38, 31), gy).poly('paver', R(-6, 21.16, 14, 31), gy).poly('paver', R(XO + 0.1, 10, 47, 31), gy).poly('paver', R(38.16, 22.06, XO + 0.1, 31), gy);
  b.poly('grass', R(-6, 31, 46, 34), gy).poly('grass', R(-8, -6, 46, ZO - 0.08), gy);
  b.railing('z', XO - 0.02, ZO, BR[0] - 0.15, rail).railing('z', XO - 0.02, BR[1] + 0.15, 22.05, rail).railing('x', ZO, 9.5, XO - 0.02, rail).railing('z', 9.5, ZO, 0.3, rail).railing('z', 38.12, 21.2, 22.05, rail);
  // 건물 아랫도리 (화강석 기단)
  for (const [x0, z0, x1, z1] of [[0.26, 1.46, 0.6, 13.69], [0.26, 1.46, 9.3, 1.8], [9.11, 0.26, 9.45, 1.8], [0.26, 13.35, 2.3, 13.69], [2.11, 13.5, 2.45, 21.19], [2.11, 20.85, 24.79, 21.19], [24.45, 19.2, 24.79, 21.19], [32.71, 19.2, 33.05, 21.19], [32.71, 20.85, 38.19, 21.19]]) b.box('granite', x0, GY, z0, x1, -0.002, z1);
  b.box('granite', 32.72, 0, 21.0, 38.18, 0.55, 21.18).box('granite', 32.72, 0, 19.36, 32.9, 0.55, 21.0);
  // 남쪽 입구 — 화강석 단 + 계단 세 칸 (2층 가는 바깥 계단도 이 단에서 오른다) + 차양 + 게시판
  const step = (x0, z0, x1, z1, y) => { b.box('granite', x0, GY, z0, x1, y, z1); b.floor(null, R(x0, z0, x1, z1), y, { thick: 0.2 }); };
  step(24.4, 19.36, 33.5, SE, 0); step(24.4, SE, 33.5, SE + 0.36, -0.15); step(24.4, SE + 0.36, 33.5, SE + 0.72, -0.3);
  b.floor(null, R(24.6, 19.1, 32.9, 19.4), 0);
  step(33.5, 21.19, 33.86, SE + 0.36, -0.15); step(33.86, 21.19, 34.22, SE + 0.72, -0.3); step(33.5, SE + 0.36, 33.86, SE + 0.72, -0.3);
  b.box('wallGray', 24.76, 2.8, 19.36, 32.74, 3.4, 21.3).box('dark', 24.76, 2.74, 19.36, 32.74, 2.8, 21.3);
  downlights(b, 25, 19.5, 32.6, 21.2, 2.74, 2.4);
  b.box('steel', 24.76, 0.85, 19.62, 24.8, 2.0, 20.92).box('hedge', 24.8, 0.9, 19.67, 24.81, 1.95, 20.06).box('white', 24.8, 0.9, 20.1, 24.81, 1.95, 20.47).box('white', 24.8, 0.9, 20.51, 24.81, 1.95, 20.87);
  b.beam('signHall', 33.75, 1.75, 21.16, 33.75, 1.75, 21.22, 0.9, 0.55);
  // 서쪽 출입문 앞 단
  step(0.98, 13.69, 2.3, 15.7, 0); step(0.62, 13.69, 0.98, 15.7, -0.15); step(0.26, 13.69, 0.62, 15.7, -0.3);
  // 지하 바깥 계단 둘레 — 구내식당 간판 · 빗물 덮개 · 벽돌 화단
  b.beam('signDining', 37.45, 1.5, 21.16, 37.45, 1.5, 21.22, 1.1, 0.58);
  b.box('frameDark', 38.0, gy, 22.2, XO + 0.1, GY + 0.004, 22.5);
  b.box('brick', XO + 0.08, GY, 15.75, XO + 1.7, 0.35, 22.4).box('granite', XO + 0.04, 0.35, 15.71, XO + 1.74, 0.43, 22.44).box('soil', XO + 0.25, 0.43, 15.9, XO + 1.5, 0.44, 22.2);
  b.collide(XO + 0.88, 16.55, XO + 0.88, 21.6, GY, 0.43, 0.8);
  for (let i = 0; i < 5; i++) b.ball(i % 2 ? 'plant' : 'hedge', XO + 0.88, 0.8, 16.5 + i * 1.27, 0.62, 0.85);
  // 구름다리 (1층 복도 동쪽 문 ↔ 동쪽 마당)
  b.box('concrete', 38.15, -0.5, BR[0], XO + 0.1, 0, BR[1]); b.floor('paver', R(38, BR[0], XO + 0.1, BR[1]), 0.002, { thick: 0.5 });
  for (const z of [BR[0] - 0.02, BR[1] + 0.02]) { b.box('brick', 38.15, -0.32, z - 0.12, XO + 0.1, 1.0, z + 0.12).box('concrete', 38.15, -0.502, z - 0.13, XO + 0.1, -0.32, z + 0.13).box('granite', 38.15, 1.0, z - 0.16, XO + 0.14, 1.07, z + 0.16); b.collide(38.15, z, XO + 0.1, z, -0.5, 1.07, 0.12); }
  step(XO + 0.1, BR[0], XO + 0.46, BR[1], -0.15); step(XO + 0.46, BR[0], XO + 0.82, BR[1], -0.3);

  // 바닥 마감
  b.poly('terrazzo', F1, 0, { holes: [stairHole] });
  b.poly('tileWhite', R(9.85, 0.6, 28.8, 13.42), 0.004).poly('woodLight', R(28.9, 8.7, 37.85, 13.42), 0.004).poly('tileGray', R(29.0, 0.6, 37.85, 8.5), 0.004);
  b.poly('carpet', R(0.6, 1.8, 9.65, 13.4), 0.004)
    .poly('tileSmall', [[2.45, 15.53], [6.97, 15.53], [6.97, 16.88], [9.22, 16.88], [9.22, 20.85], [2.45, 20.85]], 0.004).poly('tileSmall', [[11.68, 15.53], [16.12, 15.53], [16.12, 20.85], [9.38, 20.85], [9.38, 16.88], [11.68, 16.88]], 0.004);

  // 바깥 벽 (벽돌)
  b.wallX(0.45, 9.3, 38, { out: -1, h: 4, open: [W(10.6, 15.0), W(16.8, 21.6), W(23.4, 28.0), W(30, 33), W(34, 37)] });
  b.wallX(1.65, 0.45, 9.3, { out: -1, h: 4, open: [W(2, 7.6)] }).wallZ(9.3, 0.45, 1.65, { out: -1, h: 4 });
  b.wallZ(0.45, 1.65, 13.5, { out: -1, h: 4, open: [W(2.6, 4.6), W(6.6, 12.4, { cols: 4 })] });
  b.wallX(13.5, 0.45, 2.3, { out: 1, h: 4 });
  b.wallZ(2.3, 13.5, 21, { out: -1, h: 4, open: [{ a: 14.0, b: 15.2, top: 2.3, door: 'glass2' }, W(17.6, 20.2, { sill: 1.8, top: 2.6 })] });
  b.wallX(21, 2.3, 16.2, { out: 1, h: 4, open: [W(3.6, 8, { sill: 1.8, top: 2.6 }), W(10.6, 15, { sill: 1.8, top: 2.6 })] });
  b.wallX(21, 16.2, 24.6, { out: 1, h: 8, open: [{ a: 18.4, b: 22.8, sill: 4.7, top: 6.9, fill: 'glass', cols: 3, rows: 2 }] });
  b.wallZ(24.6, 19.35, 21, { out: 1, h: 8 });
  b.box('brickWhite', 24.25, 0, 18.85, 24.95, 7.7, 19.55); b.collide(24.6, 19.2, 24.6, 19.2, 0, 7.7, 0.38);
  b.wallZ(32.9, 19.2, 21, { out: -1, h: 4 });
  b.wallX(21, 32.9, 38, { out: 1, h: 4, open: slit(false) });
  b.wallZ(38, 0.45, 21, { out: 1, h: 4, open: [W(2, 7.4, { cols: 4 }), W(9.6, 12.6), { a: 13.8, b: 15.05, top: 2.3, door: 'glass2', swing: -1 }] });
  // 출입구 — 유리문(자동문) + 위쪽 검은 띠
  b.glassX(19.2, 24.95, 32.9, { h: 2.6, every: 1.33, frame: 'steel', band: [0.95, 0.22], open: [{ a: 26.3, b: 28.2, top: 2.4, door: 'slide' }, { a: 29.7, b: 31.6, top: 2.4, door: 'slide' }] });
  b.box('dark', 24.6, 2.6, 19.04, 32.9, 3.4, 19.36);
  b.box('rug', 26.4, 0.003, 18.2, 28.1, 0.012, 19.0).box('rug', 29.8, 0.003, 18.2, 31.5, 0.012, 19.0);

  // 서쪽 동 (위원장실 · 노동조합 사무실)
  b.wallX(5.4, 0.45, 9.75, { open: [{ a: 8.4, b: 9.25, door: 'wood', swing: -1, hinge: 'b' }] });
  b.wallZ(9.75, 1.65, 13.5, { open: [{ a: 3.9, b: 4.8, door: 'wood', swing: -1 }, { a: 8.0, b: 9.25, door: 'wood2', swing: -1 }] });
  b.wallX(13.5, 2.3, 9.75, { open: [{ a: 3.45, b: 4.3, door: 'wood' }, { a: 6.6, b: 7.45, door: 'wood', hinge: 'b' }] });
  // 북쪽 회의실 · 사무실 (불투명 유리 앞면)
  b.glassX(3.0, 9.75, 28.9, { h: 3.2, every: 1.2, band: [0.0, 2.3], open: [{ a: 14.2, b: 15.2, top: 2.2, door: 'glass' }, { a: 20.7, b: 21.7, top: 2.2, door: 'glass' }, { a: 23.2, b: 24.2, top: 2.2, door: 'glass' }] });
  b.wallX(3.0, 9.75, 28.9, { y0: 3.2, h: 0.5, base: false });
  b.wallZ(15.9, 0.45, 3.0).wallZ(22.5, 0.45, 3.0);
  // E-mart24 · 매장
  b.wallZ(28.9, 0.45, 8.6, { open: [{ a: 5.4, b: 7.8, top: 2.4 }] });
  b.box('signYellow', 28.76, 2.45, 5.0, 28.82, 2.95, 8.2);
  b.wallX(8.6, 28.9, 38);
  // 라운지 둘레 — 서쪽·남쪽은 유리 (로고 띠)
  b.glassZ(11.85, 3.0, 13.5, { h: 3.2, every: 1.5, band: [0.95, 0.25] });
  b.wallZ(11.85, 3.0, 13.5, { y0: 3.2, h: 0.5, base: false });
  b.box('wallGray', 11.55, 0, 7.5, 12.15, 3.2, 8.5).box('wallGray', 11.55, 0, 2.9, 12.15, 3.2, 3.4);
  b.glassX(13.5, 11.85, 25.0, { h: 3.2, every: 1.5, band: [0.95, 0.25], open: [{ a: 13.7, b: 14.8, top: 2.3, door: 'glass' }] });
  b.wallX(13.5, 11.85, 27.5, { y0: 3.2, h: 0.5, base: false });
  b.box('wallGray', 24.9, 0, 13.3, 25.2, 3.2, 13.7).box('wallGray', 27.3, 0, 13.3, 27.6, 3.2, 13.7);
  b.wallX(13.5, 27.5, 38, { mat: 'wallGray', open: [{ a: 35.2, b: 36.3, top: 2.3, door: 'glass' }] });
  // 화장실 · 서쪽 출입 홀
  b.wallZ(16.2, 15.45, 21, { h: 4 });
  // 도면: 서쪽 출입문 → 작은 홀 → 조합 사무실. 옆 작은 방은 조합 사무실에서만 들어간다
  b.wallZ(5.4, 13.5, 15.45).wallZ(7.95, 13.5, 15.45).wallX(15.45, 2.3, 8.03);
  // 복도에서 움푹 들어간 화장실 앞 — 서쪽 문 = 여자, 동쪽 문 = 남자
  b.wallX(15.45, 10.6, 16.2).wallX(16.8, 6.97, 11.68).wallZ(9.3, 16.8, 21);
  b.wallZ(7.05, 15.45, 16.8, { open: [{ a: 15.62, b: 16.5, door: 'wood', swing: -1 }] }).wallZ(11.6, 15.45, 16.8, { open: [{ a: 15.62, b: 16.5, door: 'wood' }] });
  b.wallX(16.55, 2.3, 4.83).wallZ(4.75, 15.45, 16.55, { open: [{ a: 15.62, b: 16.36 }] });
  stalls(b, 2.47, 1.12, 6, 19.35, 20.85); stalls(b, 12.06, 1.01, 4, 19.35, 20.85);
  basins(b, 2.6, 4.7, 16.64, 2); basins(b, 12.9, 15.9, 15.54, 3);
  for (let i = 0; i < 4; i++) { const z = 17.5 + i * 0.85; b.box('white', 9.39, 0.35, z - 0.18, 9.68, 1.15, z + 0.18).box('wallGray', 9.5, 0.55, z - 0.11, 9.69, 0.85, z + 0.11).box('partition', 9.39, 0.5, z + 0.41, 9.8, 1.4, z + 0.44); }
  b.collide(9.5, 17.4, 9.5, 20.2, 0, 1.2, 0.15);
  // 계단실
  b.wallX(15.3, 32.9, 38, { h: 4 });
  b.box('wall', 32.9, -0.3, 15.3, 38, -0.035, ZN);
  b.wallZ(32.9, 15.3, 19.2, { h: 4, open: [{ a: 15.5, b: 16.7, top: 2.3 }] });
  b.box('signGreen', 32.76, 2.4, 15.75, 32.81, 2.6, 16.45);
  mainStair(b);
  b.railing('x', ZN, 35.45, 35.5, { glass: false });

  // 로비 벽 장식 — 서쪽 벽 전시판 + 위쪽 검은 루버
  b.box('louver', 16.28, 2.45, 15.5, 16.33, 4.0, 21.0);
  for (let i = 0; i < 4; i++) { const z = 16.0 + i * 1.25; b.box('white', 16.29, 0.85, z, 16.34, 2.25, z + 1.1); b.box('paintA', 16.34, 1.95, z + 0.06, 16.345, 2.19, z + 1.04); b.box('wallGray', 16.34, 0.95, z + 0.06, 16.345, 1.85, z + 0.5); b.box('greenWall', 16.34, 0.95, z + 0.58, 16.345, 1.85, z + 1.04); }

  // 천장 (3.2 m) · 등
  b.ceiling('ceilPlain', R(9.75, 0.45, 38, 13.5), 3.2).ceiling('ceil', R(0.45, 1.65, 9.75, 13.5), 3.2).ceiling('ceil', R(2.3, 13.5, 16.2, 21), 3.2);
  b.ceiling('ceil', R(16.2, 13.5, 32.9, 15.9), 3.2).ceiling('ceil', R(32.9, 13.5, 38, 15.3), 3.2);
  downlights(b, 12.5, 3.4, 28.6, 13.2, 3.2, 2.3);
  downlights(b, 29.4, 9, 37.6, 13.2, 3.2, 2.0); downlights(b, 29.4, 1, 37.6, 8.2, 3.2, 2.2);
  downlights(b, 10.2, 0.9, 28.6, 2.6, 3.2, 2.2); downlights(b, 16.6, 14.1, 32.6, 15.5, 3.2, 2.3); downlights(b, 33.4, 13.9, 37.6, 15.0, 3.2, 2.0);
  panelLights(b, 1, 2.2, 9.3, 13, 3.2, 3, 2.8); panelLights(b, 2.8, 14, 15.8, 20.6, 3.2, 3.3, 3.3); downlights(b, 10.2, 3.6, 11.5, 15.2, 3.2, 2.3);

  // 라운지 집기
  b.cyl('rug', 20.6, 0.005, 8.9, 3.9, 0.012, 40);
  sofa(b, 20.6, 8.25, 3.6, 0); planter(b, 20.6, 7.5, 3.6); sofa(b, 20.6, 6.75, 3.6, PI);
  sofa(b, 23.2, 9.7, 2.4, -PI / 2);
  roundTable(b, 20.4, 10.1, 0.5); chair(b, 19.5, 10.9, PI * 0.75, 'fabGreen'); chair(b, 21.2, 11.0, -PI * 0.8, 'fabGreen');
  roundTable(b, 20.4, 5.3, 0.45); chair(b, 19.6, 4.6, PI * 0.2, 'fabYellow'); chair(b, 21.2, 4.6, -PI * 0.2, 'fabYellow');
  for (const z of [5.3, 10.6]) { sofa(b, 12.75, z, 2.6, PI / 2, 'sofaDark'); roundTable(b, 14.2, z, 0.4, 'sofaDark', 0.5); chair(b, 15.2, z - 0.5, -PI / 2 + 0.3, 'chairWood', 'black'); chair(b, 15.2, z + 0.5, -PI / 2 - 0.3, 'chairWood', 'black'); }
  sofa(b, 26.2, 5.2, 3.0, PI); planter(b, 26.2, 5.95, 3.0); sofa(b, 26.2, 6.7, 3.0, 0); roundTable(b, 26.2, 8.0, 0.45);
  chair(b, 25.4, 8.8, PI * 0.85, 'fabGreen'); chair(b, 27.0, 8.8, -PI * 0.85, 'fabGreen');
  for (const x of [16.6, 18.2]) { roundTable(b, x, 12.1, 0.4); chair(b, x - 0.6, 12.5, PI * 0.7, 'fabYellow'); chair(b, x + 0.6, 12.5, -PI * 0.7, 'fabYellow'); }
  plant(b, 12.4, 12.9, 1.3, 'black'); plant(b, 12.4, 3.9, 1.1); plant(b, 28.3, 3.6, 1.2); plant(b, 24.4, 12.9, 1.0);
  // 매장 (깨끗한나라 전시) — 초록 원형 벽 + 진열장
  b.cyl('hedge', 30.4, 0, 10.0, 1.45, 2.9, 30); b.collide(30.4, 10.0, 30.4, 10.0, 0, 2.9, 1.4);
  b.obox('glow', 30.4 - 1.05, 1.9, 10.0 + 1.05, 1.5, 0.24, 0.05, -PI / 4);
  plant(b, 29.3, 12.0, 0.9); plant(b, 29.9, 12.6, 1.0); plant(b, 30.8, 12.8, 0.85);
  b.box('doorWood', 32.4, 0, 8.68, 37.6, 2.7, 9.08).box('product', 32.5, 0.35, 9.08, 37.5, 2.5, 9.1); b.collide(32.4, 8.9, 37.6, 8.9, 0, 2.7, 0.2);
  pedestal(b, 32.8, 10.7); pedestal(b, 34.5, 10.7); pedestal(b, 33.6, 12.1); pedestal(b, 35.8, 11.9);
  b.box('greenWall', 37.78, 0.1, 9.3, 37.84, 3.2, 13.3).box('doorWood', 37.5, 1.2, 10.2, 37.78, 1.26, 12.4).box('doorWood', 37.5, 1.8, 10.2, 37.78, 1.86, 12.4);
  // E-mart24 진열대 · 계산대
  for (const x of [31.4, 33.6, 35.8]) { b.box('white', x - 0.3, 0, 1.4, x + 0.3, 1.6, 6.4); b.box('product', x - 0.32, 0.2, 1.45, x - 0.3, 1.55, 6.35).box('product', x + 0.3, 0.2, 1.45, x + 0.32, 1.55, 6.35); b.collide(x, 1.6, x, 6.2, 0, 1.6, 0.3); }
  b.box('product', 29.1, 0.2, 0.62, 37.8, 2.2, 0.66).box('white', 29.6, 0, 7.5, 31.6, 0.95, 8.2); b.collide(29.9, 7.85, 31.3, 7.85, 0, 1, 0.3);
  // 회의실 · 사무실 · 서쪽 동
  tableSet(b, 12.9, 1.75, 2.6, 0.9, 0, 3); tableSet(b, 19.2, 1.75, 2.6, 0.9, 0, 3); tableSet(b, 25.7, 1.75, 2.6, 0.9, 0, 3);
  desk(b, 2.2, 3.4, -PI / 2); sofa(b, 6.5, 2.4, 2.2, 0, 'sofaDark'); roundTable(b, 6.5, 3.6, 0.4, 'sofaDark', 0.45);
  // 노동조합 사무실 — 칸막이 책상 3 (북쪽 벽 2 · 동쪽 벽 1), 긴 책상 세로(서쪽) · 가로(가운데), 냉장고(남서쪽 구석)
  cubicle(b, 5.5, 5.92, 0); cubicle(b, 6.78, 5.92, 0); cubicle(b, 9.26, 7.1, -PI / 2, 1.1);
  table(b, 1.3, 8.9, 2.8, 0.8, PI / 2); for (const z of [8.0, 8.9, 9.8]) officeChair(b, 2.05, z, -PI / 2);
  tableSet(b, 6.3, 11.0, 2.8, 0.9, 0, 3);
  fridge(b, 0.98, 12.98, PI / 2);

  b.label('출입구 로비', 28.7, 16.8).label('라운지', 20.5, 11.2).label('깨끗한나라 매장', 34, 12.4).label('E-mart24', 33.5, 7.2).label('회의실', 12.9, 2.5).label('사무실', 19.2, 2.5).label('회의실', 25.7, 2.5)
    .label('위원장실', 5, 4.3).label('노동조합 사무실', 4.2, 9.6).label('남자화장실', 12.8, 18).label('여자화장실', 6, 18.2).label('구름다리', 40, 14.4).label('계단', 35.4, 16.1);
}

// ───────────────────────── 2층 ─────────────────────────
function level2(b) {
  b.setLevel('2F', 4); b.H = 3.7;
  // 바닥
  b.floor('carpet', NB, 0);
  b.box('wall', 15.4, -0.3, 13.5, 32.9, -0.004, 15.9).box('dark', 16.2, -0.5, 15.86, 32.9, 0.0, 15.96);
  b.floor('terrazzo', R(15.4, 13.5, 32.9, 15.9), 0.003);
  b.box('wall', 32.9, -0.3, 13.5, 38, -0.004, ZN); b.floor('terrazzo', R(32.9, 13.5, 38, ZN), 0.003);
  b.poly('tileWhite', R(17.9, 9.8, 21.8, 13.42), 0.004);
  // 1층 지붕 (화장실 위 옥상)
  b.floor('paver', R(2.3, 13.5, 15.4, 21), 0).floor('paver', R(15.4, 15.9, 16.2, 21), 0);
  b.wallZ(2.3, 13.5, 21, { out: -1, h: 1.0, base: false }).wallX(21, 2.3, 9.1, { out: 1, h: 1.0, base: false }).wallX(21, 15.6, 16.2, { out: 1, h: 1.0, base: false });
  westStair(b); southStair(b);

  // 바깥 벽
  b.wallX(0.45, 9.3, 38, { out: -1, h: 4, open: [...wins(10, 21.5, 5, 1.7), ...wins(22.3, 28.3, 2, 1.8), ...wins(29, 37.6, 3, 2)] });
  b.wallX(1.65, 0.45, 9.3, { out: -1, h: 4, open: wins(0.8, 9, 3, 1.6) }).wallZ(9.3, 0.45, 1.65, { out: -1, h: 4 });
  b.wallZ(0.45, 1.65, 13.5, { out: -1, h: 4, open: [W(1.9, 2.7), W(3.1, 4.2), W(4.8, 6.0), W(7, 9), W(10.4, 12.8)] });
  b.wallX(13.5, 0.45, 15.4, { out: 1, h: 4, open: [...wins(1, 10.4, 3, 2), W(11.6, 14.6, { sill: 1.6 })] });
  b.wallZ(15.4, 13.5, 15.9, { out: -1, h: 4, mat: 'brick', open: [{ a: 14.2, b: 15.3, door: 'steel' }] });
  b.wallX(15.9, 15.4, 16.2, { out: 1, h: 4, mat: 'brick' });
  b.wallZ(16.2, 15.9, 21, { out: -1, h: 4, mat: 'louver', base: false });
  b.wallZ(38, 0.45, 21, { out: 1, h: 4, open: [W(1.2, 3.6), W(5.4, 8.4), W(9.6, 12.4), W(14.0, 16.0, { sill: 0.9, top: 2.9, cols: 2, rows: 2 })] });
  b.wallX(21, 32.9, 38, { out: 1, h: 4, open: slit(true) });
  b.wallZ(32.9, 19.2, 21, { out: -1, h: 4 }).wallZ(32.9, 15.9, 19.2, { h: 4, base: false });
  // 로비 위쪽 큰 창 (격자) + 뚫린 공간 천장(검은 루버)
  b.glassX(19.2, 24.95, 32.9, { y0: -0.6, h: 4.3, every: 1.33, rows: [1.08, 2.15, 3.22], ft: 0.1 });
  b.ceiling('louver', R(16.2, 15.9, 32.9, 19.2), 3.7).ceiling('louver', R(16.2, 19.2, 24.6, 21), 3.7);
  // 복도 난간 (유리 + 스테인리스 손잡이)
  b.railing('x', 15.9, 16.25, 32.82);

  // 사무실 구역
  b.wallZ(4.0, 1.65, 9.7, { open: [{ a: 1.9, b: 2.7, door: 'wood' }, { a: 3.2, b: 4.1, door: 'wood' }, { a: 5.2, b: 6.1, door: 'wood' }, { a: 8.3, b: 9.2, door: 'wood' }] });
  b.wallX(2.9, 0.45, 4.0).wallX(4.4, 0.45, 4.0);   // 미팅룸2 = 옛 품질센터장실까지 튼 한 방
  b.wallX(9.7, 0.45, 17.8, { open: [{ a: 9.2, b: 10.2, door: 'wood', swing: -1 }, { a: 15.6, b: 16.5, door: 'wood', swing: -1 }] });
  b.wallZ(10.7, 9.7, 13.5).wallX(12.0, 10.7, 17.8).wallZ(17.8, 9.7, 13.5, { open: [{ a: 12.4, b: 13.2, door: 'wood' }] });
  b.wallZ(21.9, 0.45, 6.5, { open: [{ a: 2.9, b: 3.8, door: 'wood' }, { a: 5.3, b: 6.2, door: 'wood' }] });
  // 미팅룸3 앞은 불투명 유리, 그 남쪽 좁은 길로 들어가면 ㄱ 자 미팅룸4 (도면)
  b.glassZ(21.9, 6.5, 8.43, { h: 3.0, every: 1.0, frame: 'white', band: [0.1, 2.5], open: [{ a: 7.5, b: 8.27, top: 2.2, door: 'glass' }] }).wallZ(21.9, 6.5, 9.25, { y0: 3.0, h: 0.7, base: false });
  b.wallZ(21.9, 9.17, 13.5, { open: [{ a: 9.6, b: 10.5, door: 'wood' }, { a: 11.8, b: 12.7, door: 'wood' }] });
  b.wallX(4.2, 21.9, 28.6).wallX(6.5, 21.9, 28.6).wallZ(24.9, 6.5, 8.35).wallX(8.35, 21.9, 24.98).wallX(9.25, 21.9, 28.6).wallX(11.2, 21.9, 28.6).wallZ(25.3, 11.2, 13.5);
  b.wallZ(28.6, 0.45, 13.5, { open: [{ a: 12.15, b: 13.2, top: 2.2 }] }).wallX(4.2, 28.6, 38, { open: [{ a: 29.3, b: 30.2, door: 'wood' }] });
  // 복도 쪽 벽 — 사무실 유리문 (스테인리스 틀)
  b.wallX(13.5, 15.4, 38, { mat: 'wallGray', open: [{ a: 18.5, b: 20.9, top: 2.6, door: 'glass2', swing: -1 }, { a: 29.5, b: 30.6, top: 2.3, door: 'glass', swing: -1 }] });
  b.box('rug', 19.0, 0.004, 13.7, 20.4, 0.014, 14.5).box('rug', 29.5, 0.004, 13.7, 30.6, 0.014, 14.4);
  b.box('signGreen', 33.0, 2.45, 14.3, 33.05, 2.65, 15.0);

  // 계단실 · 계단
  mainStair(b);
  b.railing('x', ZN, 35.45, 35.5, { glass: false });

  // 천장 · 등
  b.ceiling('ceil', NB, 3.0).ceiling('ceil', R(15.4, 13.5, 32.9, 15.9), 3.0).ceiling('ceilPlain', R(32.9, 13.5, 38, ZN), 3.7);
  panelLights(b, 4.4, 1, 21.6, 9.5, 3.0, 2.9, 2.8); panelLights(b, 0.8, 10, 10.4, 13.2, 3.0, 3.2, 3); panelLights(b, 22.3, 0.9, 28.3, 13.2, 3.0, 3, 2.5); panelLights(b, 29, 0.9, 37.6, 13.2, 3.0, 2.9, 3.1);
  panelLights(b, 0.8, 2, 3.7, 9.4, 3.0, 3, 2.4); panelLights(b, 11, 10, 17.5, 13.3, 3.0, 3.2, 1.7); downlights(b, 15.8, 14.1, 32.6, 15.5, 3.0, 2.3); downlights(b, 18.2, 10.2, 21.5, 13.2, 3.0, 1.8);

  // 집기
  // 사무실 칸막이 책상 — 안쪽(북쪽) 줄 5·5·5·5, 입구 쪽 줄 3·4·4·4
  [6.5, 10.8, 15.1, 19.2].forEach((x, i) => { cluster(b, x, 1.95, 2, 3); cluster(b, x, 6.35, i ? 2 : 1, 2); });
  tableSet(b, 2.2, 7.05, 3.0, 1.1, PI / 2, 4);
  tableSet(b, 5.6, 11.6, 4.6, 1.3, 0, 5); tableSet(b, 14.2, 10.8, 2.0, 0.9, 0, 2);
  desk(b, 25.2, 2.0, 0); desk(b, 25.2, 5.4, 0); tableSet(b, 25.4, 10.22, 3.6, 0.8, 0, 4);
  // 미팅룸3 — 나무 사물함 + 옷걸이 2 (옷방)
  b.box('doorWood', 22.05, 0, 6.6, 22.6, 1.95, 7.05).box('steel', 22.52, 0.95, 7.05, 22.55, 1.05, 7.08); b.collide(22.3, 6.82, 22.35, 6.82, 0, 1.95, 0.24);
  rack(b, 23.35, 6.88, 0, 1.2, ['navy', 'navy', 'sofaDark', 'black', 'tableCream', 'navy']); rack(b, 24.52, 7.5, PI / 2, 1.2, ['navy', 'tableCream', 'navy', 'black', 'navy']);
  // 미팅룸4 — 키 큰 수납장 + 의자
  cabinets(b, 25.24, 7.45, PI / 2, 2, 0.84); officeChair(b, 27.2, 7.0, 0.5); officeChair(b, 27.0, 7.75, -0.25, 'black', true);
  // 탕비실 — 남쪽 벽 싱크대 · 위 찬장, 북쪽 벽 냉장고, 문 옆 정수기
  b.box('cabinetGray', 23.0, 0.08, 12.87, 25.2, 0.84, 13.42).box('black', 23.0, 0, 12.93, 25.2, 0.08, 13.42).box('white', 22.98, 0.84, 12.83, 25.2, 0.88, 13.42);
  b.box('white', 23.0, 1.45, 13.07, 25.2, 2.2, 13.42).box('steel', 23.95, 0.88, 12.93, 24.6, 0.886, 13.3).box('frameDark', 24.0, 0.886, 12.97, 24.55, 0.888, 13.26).box('steel', 24.26, 0.88, 13.32, 24.3, 1.16, 13.36).box('steel', 24.265, 1.13, 13.12, 24.295, 1.16, 13.36);
  for (let i = 0; i <= 5; i++) { const x = 23.0 + i * 0.44; b.box('frameDark', x - 0.004, 0.1, 12.866, x + 0.004, 0.82, 12.87).box('frameDark', x - 0.004, 1.46, 13.066, x + 0.004, 2.19, 13.07); if (i < 5) { const h = x + (i % 2 ? 0.07 : 0.37); b.box('steel', h - 0.01, 0.58, 12.84, h + 0.01, 0.74, 12.86).box('steel', h - 0.01, 1.52, 13.04, h + 0.01, 1.68, 13.06); } }
  b.box('steel', 23.9, 1.2, 13.15, 24.7, 1.22, 13.4); b.collide(23.25, 13.14, 24.95, 13.14, 0, 0.9, 0.26);
  fridge(b, 23.95, 11.63, 0);
  b.box('white', 22.2, 0, 13.03, 22.55, 1.0, 13.4).box('wallGray', 22.24, 0.62, 13.02, 22.51, 0.85, 13.03).cyl('bottle', 22.375, 1.0, 13.215, 0.14, 0.4, 16); b.collide(22.375, 13.22, 22.375, 13.22, 0, 1.3, 0.18);
  b.box('doorWood', 22.6, 0, 12.95, 22.92, 0.82, 13.4);
  for (const z of [6.2, 8.6, 11.0]) for (const x of [30.2, 32.1, 34.0, 35.9]) desk(b, x, z, 0);
  desk(b, 33, 2.2, 0); plant(b, 18.3, 10.2, 1.0); plant(b, 21.3, 10.3, 1.1); plant(b, 4.5, 9.2, 1.0); plant(b, 37.3, 13.0, 1.0);
  b.box('wallGray', 0.6, 0, 1.8, 1.2, 2.0, 2.75).box('wallGray', 1.4, 0, 1.8, 2.0, 2.0, 2.75);

  b.label('사무실', 12.5, 6.6).label('서버실', 2.2, 2.3).label('지원담당', 2.2, 3.7).label('미팅룸2', 2.2, 7).label('대회의실', 5.6, 12.6).label('임원실', 14.2, 11.5).label('자료실', 14.2, 12.8)
    .label('공장장', 25.2, 3).label('임원실', 25.2, 5.8).label('미팅룸3', 23.4, 7.6).label('미팅룸4', 26.9, 8.4).label('중회의실', 25.2, 10.8).label('탕비실', 23.6, 12.6).label('KNE', 33.3, 9).label('복도', 24, 14.7).label('계단', 35.4, 15.2).label('테라스', 9, 19);
}

// ───────────────────────── 바깥 계단 (2층 테라스) ─────────────────────────
/** 벽돌 난간벽 + 화강석 덮개 (윗변 경사 가능) */
function parapet(b, ax, az, bx, bz, y0, ya, yb, t = 0.25) {
  b.slopeWall('brick', ax, az, bx, bz, y0, ya, yb, t).slopeWall('granite', ax, az, bx, bz, ya, ya + 0.07, yb + 0.07, t + 0.08, yb);
}
/** 3층 복도 끝 ↔ 2층 테라스. 테라스에서 남쪽 줄로 서쪽을 향해 오르고, 중간 참에서 돌아 북쪽 줄로 동쪽을 향해 3층에 닿는다 (사진·3층 도면) */
function westStair(b) {
  const [N0, N1] = WN, [S0, S1] = WS, XL = 4.6, XR = 8.8, ZP = S1 + 0.13;
  b.flight({ axis: 'x', x0: XR, x1: XL, z0: S0, z1: S1, ya: 0, yb: 2, n: 12, mat: 'granite', solid: true, rails: [S1 - 0.1] });
  b.box('granite', 2.45, 0, N0, XL, 2.0, S1); b.floor(null, R(2.45, N0, XL, S1), 2.0, { thick: 0.3 });
  b.box('brick', XL, 0, N0, XR, 2.0, N1);
  b.flight({ axis: 'x', x0: XL, x1: XR, z0: N0, z1: N1, ya: 2, yb: 4, n: 12, mat: 'granite', solid: true, rails: [N0 + 0.1] });
  b.box('brick', XR - 0.2, 0, N0, XR, 3.75, N1); b.collide(XR, N0, XR, N1, 0, 3.6, 0.12);
  parapet(b, XL, WC, XR, WC, 0, 2.95, 4.95, 0.2); b.collide(XL, WC, XR, WC, 0, 5, 0.1);
  parapet(b, XR, ZP, XL, ZP, 0, 0.95, 2.95); parapet(b, XL, ZP, 2.3, ZP, 0, 2.95, 2.95); b.collide(2.4, ZP, XR, ZP, 0, 3, 0.12);
  parapet(b, 2.38, ZP + 0.12, 2.38, 13.5, 0, 2.95, 2.95, 0.3); b.collide(2.4, 13.6, 2.4, ZP, 0, 3, 0.12);
}
/** 2층 테라스 ↔ 1층 땅. 테라스 남쪽 통로에서 건물 남쪽 벽을 따라 동쪽으로 내려가 출입구 서쪽 옆에 닿는다 (2·3층 도면) */
function southStair(b) {
  const ZE = SE + 0.15;
  b.box('concrete', 9.1, -0.3, 21.15, 15.6, 0, ZE); b.floor('paver', R(9.1, 20.85, 15.6, ZE), 0.002);
  for (const x of [9.1, 12.2]) { b.box('brick', x, -4 + GY, 21.15, x + 0.45, -0.3, ZE); b.collide(x + 0.22, 21.3, x + 0.22, SE, -4 + GY, -0.3, 0.26); }
  b.box('granite', 15.6, -4 + GY, 21.19, 24.4, -4, SE);
  b.wallX(SE, 9.1, 15.6, { out: 1, h: 1.0, base: false }).wallZ(9.25, 21.15, ZE, { out: -1, h: 1.0, base: false });
  b.flight({ axis: 'x', x0: 24.4, x1: 15.6, z0: 21.15, z1: SE - 0.15, ya: -4, yb: 0, n: 24, mat: 'granite', solid: true, rails: [21.27] });
  parapet(b, 24.4, SE, 15.6, SE, -4 + GY, -3.05, 0.95, 0.3); b.collide(15.6, SE, 24.4, SE, -4 + GY, 1.0, 0.16);
  b.collide(15.6, 21.2, 15.6, SE, -4 + GY, -0.5, 0.12);
}

// ───────────────────────── 3층 ─────────────────────────
function level3(b) {
  b.setLevel('3F', 8); b.H = 3.7;
  b.floor('tileGray', NB, 0);
  b.floor('terrazzo', R(15.4, 13.5, 32.9, 15.9), 0.003).floor('terrazzo', R(24.6, 15.9, 32.9, 19.2), 0.003).floor('tileSmall', R(16.2, 15.9, 24.6, 21), 0.003);
  b.box('wall', 32.9, -0.3, 13.5, 38, -0.004, ZN); b.floor('terrazzo', R(32.9, 13.5, 38, ZN), 0.003);
  b.poly('carpet', R(35.1, 0.6, 37.85, 13.42), 0.004);
  // 서쪽 발코니 (복도 끝 바깥문)
  b.box('concrete', 8.8, -0.25, 13.5, 15.4, 0, 15.9).box('concrete', 8.8, -0.25, 15.9, 16.05, 0, WC + 0.15);
  b.floor('paver', R(8.8, 13.5, 15.4, 15.9), 0.002).floor('paver', R(8.8, 15.9, 16.05, WC + 0.15), 0.002);
  b.wallX(WC, 8.8, 16.05, { out: 1, h: 1.0, base: false });
  b.box('steel', 8.8, 1.05, WC - 0.03, 16.05, 1.1, WC + 0.03);

  // 바깥 벽
  b.wallX(0.45, 9.3, 38, { out: -1, h: 4, mat: 'wallCream', open: [...wins(10, 34.6, 8, 2.1, { top: 2.9 }), W(35.6, 37.4)] });
  b.wallX(1.65, 0.45, 9.3, { out: -1, h: 4, mat: 'wallCream', open: wins(0.8, 9, 2, 1.6) }).wallZ(9.3, 0.45, 1.65, { out: -1, h: 4, mat: 'wallCream' });
  b.wallZ(0.45, 1.65, 13.5, { out: -1, h: 4, mat: 'wallCream' });
  b.wallX(13.5, 0.45, 15.4, { out: 1, h: 4, mat: 'wallCream', open: wins(6.5, 15, 4, 1.5, { top: 2.9 }) });
  b.wallZ(15.4, 13.5, 15.9, { out: -1, h: 4, mat: 'wallCream', open: [{ a: 14.15, b: 15.25, top: 2.3, door: 'glass' }] });
  b.wallX(15.9, 15.4, 16.2, { out: 1, h: 4, mat: 'wallCream' });
  b.wallZ(16.2, 15.9, 21, { out: -1, h: 4, open: [W(16.5, 17.3, { sill: 1.6, top: 2.5 }), W(19.7, 20.5, { sill: 1.6, top: 2.5 })] }).wallX(21, 16.2, 24.6, { out: 1, h: 4, open: [W(17.2, 19.4, { sill: 1.8, top: 2.6 }), W(21.4, 23.6, { sill: 1.8, top: 2.6 })] });
  b.wallZ(24.6, 19.2, 21, { out: 1, h: 4 });
  b.wallX(19.2, 24.6, 32.9, { out: 1, h: 4, mat: 'wallCream', open: [{ a: 25.3, b: 32.3, sill: 0.9, top: 2.9, fill: 'glass', cols: 9, rows: 2 }] });
  b.wallZ(32.9, 19.2, 21, { out: -1, h: 4 }).wallZ(32.9, 15.9, 19.2, { h: 4, mat: 'wallCream' });
  b.wallX(21, 32.9, 38, { out: 1, h: 4, open: slit(true) });
  b.wallZ(38, 0.45, 21, { out: 1, h: 4, open: [W(3, 6), W(8, 11), W(13.9, 16.2, { sill: 0.9, top: 2.9, cols: 3, rows: 2 })] });

  // 강당 · 홀
  b.wallX(13.5, 15.4, 38, { mat: 'wallCream', open: [{ a: 18.4, b: 20.2, top: 2.3, door: 'brown2', swing: -1 }, { a: 27.4, b: 29.2, top: 2.3, door: 'brown2', swing: -1 }, { a: 35.7, b: 36.6, door: 'brown', swing: -1 }] });
  b.wallZ(35.0, 0.45, 13.5, { mat: 'wallCream', open: [{ a: 11.6, b: 12.5, door: 'brown' }] });
  b.wallX(3.2, 0.45, 5.0, { mat: 'wallCream' }).wallZ(5.0, 1.65, 3.2, { mat: 'wallCream', open: [{ a: 2.1, b: 2.9, door: 'brown' }] });
  b.wallX(11.0, 0.45, 5.0, { mat: 'wallCream' }).wallZ(5.0, 11.0, 13.5, { mat: 'wallCream', open: [{ a: 11.7, b: 12.5, door: 'brown' }] });
  b.box('wood', 0.6, 0, 3.3, 4.6, 0.4, 10.9); b.floor(null, R(0.6, 3.3, 4.6, 10.9), 0.4, { thick: 0.4 });
  b.box('doorBrown', 3.2, 0.4, 6.6, 3.8, 1.5, 7.4); b.box('wood', 0.62, 0.4, 3.4, 0.7, 3.5, 10.8).box('white', 0.7, 2.3, 6.7, 0.72, 2.9, 7.5).box('red', 0.72, 2.5, 7.0, 0.73, 2.7, 7.2);
  b.cyl('wallCream', 30.6, 0, 13.75, 0.45, 3.2, 20); b.collide(30.6, 13.75, 30.6, 13.75, 0, 3.2, 0.4);
  // 화장실
  // 도면: 홀 쪽(동쪽)에서 작은 전실로 들어가 북쪽 문 = 남자, 남쪽 문 = 여자, 전실 옆 작은 방 = 청소도구실
  b.wallX(15.9, 16.2, 24.6, { mat: 'wallCream' });
  b.wallZ(24.6, 15.9, 19.2, { mat: 'wallCream', open: [{ a: 18.2, b: 19.1, top: 2.3 }] });
  b.wallX(18.1, 21.3, 24.6, { open: [{ a: 21.7, b: 22.5, door: 'brown', swing: -1 }, { a: 23.4, b: 24.2, door: 'brown', swing: -1 }] });
  b.wallZ(21.3, 18.1, 19.2).wallX(19.2, 16.2, 24.6, { open: [{ a: 21.6, b: 22.4, door: 'brown' }] });
  b.wallZ(22.9, 17.0, 18.1).wallX(17.0, 22.9, 24.6);
  for (let i = 0; i < 3; i++) { b.box('white', 16.3, 0, 16.9 + i * 1.0, 17.7, 2.0, 16.95 + i * 1.0); b.box('white', 18.7 + i * 0.9, 0.5, 16.0, 19.1 + i * 0.9, 1.2, 16.25); }
  b.box('white', 19.4, 0.75, 18.7, 21.1, 0.85, 19.1);
  for (let i = 0; i < 5; i++) b.box('white', 16.6 + i * 1.0, 0, 20.0, 16.65 + i * 1.0, 2.0, 20.85);
  b.box('white', 22.9, 0.75, 20.4, 24.4, 0.85, 20.8);
  // 홀 — 그림 · 방열기
  b.box('black', 24.7, 1.25, 16.1, 24.74, 2.05, 16.95).box('paintA', 24.74, 1.3, 16.15, 24.745, 2.0, 16.9).box('black', 24.7, 1.25, 17.15, 24.74, 2.05, 18.0).box('paintB', 24.74, 1.3, 17.2, 24.745, 2.0, 17.95);
  radiator(b, 25.6, 27.6, 19.2, -1); radiator(b, 29.6, 31.6, 19.2, -1);
  b.box('signGreen', 33.0, 2.45, 14.3, 33.05, 2.65, 15.0);

  // 계단
  mainStair(b);
  b.railing('x', ZN, 35.45, 35.5, { glass: false });

  // 천장 · 등
  b.ceiling('ceil', NB, 3.7).ceiling('ceil', R(15.4, 13.5, 32.9, 15.9), 3.0).ceiling('ceil', R(24.6, 15.9, 32.9, 19.2), 3.0).ceiling('ceil', R(16.2, 15.9, 24.6, 21), 3.0).ceiling('ceilPlain', R(32.9, 13.5, 38, ZN), 3.7);
  panelLights(b, 1, 2, 34.6, 13.2, 3.7, 3.4, 2.8); panelLights(b, 16, 14, 32.6, 15.6, 3.0, 3.3, 2); panelLights(b, 25, 16.4, 32.6, 18.8, 3.0, 3.8, 2.4); panelLights(b, 16.6, 16.4, 24.2, 20.6, 3.0, 3.8, 2.2);
  panelLights(b, 35.3, 1, 37.7, 13, 3.7, 3, 3, false);

  // 강당 의자
  for (let x = 8.2; x <= 32.8; x += 1.75) for (const z of [2.2, 4.8, 8.6, 11.2]) {
    table(b, x, z, 1.8, 0.5, PI / 2, 'tableCream'); b.box('tableCream', x - 0.24, 0.25, z - 0.88, x - 0.22, 0.68, z + 0.88);
    chair(b, x + 0.5, z - 0.45, -PI / 2, 'chairRed'); chair(b, x + 0.5, z + 0.45, -PI / 2, 'chairRed');
  }
  for (let x = 9.6; x < 34.4; x += 3.1) b.box('curtain', x, 0.02, 0.62, x + 2.7, 3.0, 0.72);
  for (let x = 5.4; x < 15; x += 3.2) b.box('curtain', x, 0.02, 13.28, x + 2.8, 3.0, 13.38);
  b.box('curtain', 34.82, 0.02, 0.8, 34.9, 3.0, 11.3);

  b.label('강당', 20, 7.2).label('홀', 28.8, 17).label('남자화장실', 19, 17.4).label('여자화장실', 19.5, 20.1).label('준비실', 36.5, 7).label('계단', 35.4, 15.2).label('복도', 20, 14.7);
}

// ───────────────────────── 옥상 ─────────────────────────
function levelRoof(b) {
  b.setLevel('RF', 12); b.H = 3.0;
  for (const p of [NB, R(15.4, 13.5, 32.9, 15.9), R(16.2, 15.9, 24.6, 21), R(24.6, 15.9, 32.9, 19.2)]) b.floor('roof', p, 0);
  b.box('wall', 32.9, -0.3, 13.5, 38, -0.004, ZN); b.floor('concrete', R(32.9, 13.5, 38, ZN), 0.003);
  const P = { h: 1.0, base: false };
  latticeRail(b, 'x', 0.45, 9.3, 38); latticeRail(b, 'x', 1.65, 0.45, 9.3); latticeRail(b, 'z', 9.3, 0.45, 1.65); latticeRail(b, 'z', 0.45, 1.65, 13.5); latticeRail(b, 'z', 38, 0.45, 13.35);
  b.wallX(13.5, 0.45, 15.4, { out: 1, ...P }).wallZ(15.4, 13.5, 15.9, { out: -1, ...P }).wallX(15.9, 15.4, 16.2, { out: 1, ...P }).wallZ(16.2, 15.9, 21, { out: -1, ...P });
  b.wallX(21, 16.2, 24.6, { out: 1, ...P }).wallZ(24.6, 19.2, 21, { out: 1, ...P }).wallX(19.2, 24.6, 32.9, { out: 1, ...P });
  // 계단 옥탑
  b.wallZ(32.9, 13.5, 21, { out: -1, h: 3 }).wallX(13.5, 32.9, 38, { out: -1, h: 3, open: [{ a: 35.9, b: 36.9, door: 'brown', swing: -1 }] });
  b.wallZ(38, 13.5, 21, { out: 1, h: 3 }).wallX(21, 32.9, 38, { out: 1, h: 3, open: [{ a: 35.25, b: 35.65, sill: 0, top: 1.4, fill: 'glass', cols: 1, rows: 2, block: true }] });
  b.box('concrete', 32.75, 3.0, 13.35, 38.15, 3.2, 21.15);
  b.railing('x', ZN, 33.0, 35.5, { glass: false });
  panelLights(b, 34, 14, 37, 16.4, 3.0, 3, 2.4);
  // 옥탑 위 — X 자 철골을 두른 상자 + 덮개 + 사다리 + 통신 안테나 (옥상3 사진)
  b.box('trussLight', 33.1, 3.2, 13.7, 37.8, 4.9, 20.8).box('concrete', 32.6, 4.9, 13.2, 38.3, 5.2, 21.3);
  for (const [ax, c, a0, a1, n] of [['x', 13.62, 33.02, 37.88, 4], ['x', 20.88, 33.02, 37.88, 4], ['z', 33.02, 13.62, 20.88, 6], ['z', 37.88, 13.62, 20.88, 6]]) {
    const q = (s, y) => (ax === 'x' ? [s, y, c] : [c, y, s]), d = (a1 - a0) / n;
    for (let i = 0; i <= n; i++) b.beam('truss', ...q(a0 + d * i, 3.2), ...q(a0 + d * i, 4.9), 0.1);
    for (let i = 0; i < n; i++) { b.beam('truss', ...q(a0 + d * i, 3.25), ...q(a0 + d * (i + 1), 4.85), 0.08); b.beam('truss', ...q(a0 + d * i, 4.85), ...q(a0 + d * (i + 1), 3.25), 0.08); }
  }
  for (const x of [33.35, 33.8]) { b.box('truss', x - 0.02, 0, 13.1, x + 0.02, 6.1, 13.14); b.beam('truss', x, 6.1, 13.12, x, 6.1, 13.7, 0.04); b.beam('truss', x, 6.1, 13.7, x, 5.2, 13.7, 0.04); }
  for (let y = 0.3; y < 5.3; y += 0.3) b.box('truss', 33.35, y, 13.11, 33.8, y + 0.025, 13.135);
  for (const [dx, dz] of [[-0.15, -0.1], [0.15, -0.1], [0, 0.17]]) b.box('steel', 35.4 + dx - 0.025, 5.2, 18 + dz - 0.025, 35.4 + dx + 0.025, 9.2, 18 + dz + 0.025);
  for (let y = 5.5; y < 9.1; y += 0.4) { b.beam('steel', 35.25, y, 17.9, 35.55, y + 0.2, 17.9, 0.02); b.beam('steel', 35.55, y, 17.9, 35.4, y + 0.2, 18.17, 0.02); b.beam('steel', 35.4, y, 18.17, 35.25, y + 0.2, 17.9, 0.02); }
  b.cyl('steel', 35.4, 9.2, 18, 0.02, 1.4, 6);
  for (let i = 0; i < 6; i++) { const t = (i * PI) / 3; b.beam('white', 35.4 + 0.42 * Math.cos(t), 8.0, 18 + 0.42 * Math.sin(t), 35.4 + 0.62 * Math.cos(t), 9.5, 18 + 0.62 * Math.sin(t), 0.22, 0.1); }
  for (const [x, z] of [[33.4, 16], [37.6, 16], [35.4, 20.6]]) b.beam('steel', 35.4, 7.4, 18, x, 5.2, z, 0.015);
  // 조립식 판넬 창고 둘 — 옥탑 서쪽에 붙은 것(서쪽 문) · 남쪽으로 튀어나온 자리의 큰 것(북쪽 양문 + 창). 닫힌 모습
  b.box('sandwich', 28.6, 0, 14.3, 32.72, 2.55, 18.9).box('wallGray', 28.45, 2.55, 14.15, 32.74, 2.66, 19.05).box('white', 28.56, 0.05, 16.6, 28.6, 2.05, 17.5).box('steel', 28.53, 1.0, 16.68, 28.56, 1.04, 16.82).box('white', 28.52, 0, 14.22, 28.6, 2.55, 14.3);
  b.collide(28.7, 14.4, 32.6, 14.4, 0, 2.6, 0.1); b.collide(28.7, 14.4, 28.7, 18.8, 0, 2.6, 0.1); b.collide(28.7, 18.8, 32.6, 18.8, 0, 2.6, 0.1);
  const H0 = [17.1, 24.0, 16.1, 20.3];
  b.slopeWall('sandwich', H0[0], H0[2], H0[1], H0[2], 0, 3.5, 2.6, 0.1).slopeWall('sandwich', H0[0], H0[3], H0[1], H0[3], 0, 3.5, 2.6, 0.1);
  b.box('sandwich', H0[0] - 0.05, 0, H0[2], H0[0] + 0.05, 3.5, H0[3]).box('sandwich', H0[1] - 0.05, 0, H0[2], H0[1] + 0.05, 2.6, H0[3]);
  b.beam('wallGray', H0[0] - 0.35, 3.6, 18.2, H0[1] + 0.35, 2.61, 18.2, 4.8, 0.12);
  b.box('doorSteel', 20.1, 0.04, 16.0, 22.05, 2.1, 16.05).box('frameDark', 21.07, 0.04, 15.99, 21.085, 2.1, 16.0).box('steel', 20.98, 0.95, 15.97, 21.01, 1.2, 16.0);
  b.box('white', 22.65, 0.95, 16.0, 23.7, 1.8, 16.05).box('dark', 22.72, 1.02, 15.99, 23.16, 1.73, 16.0).box('dark', 23.2, 1.02, 15.99, 23.63, 1.73, 16.0);
  b.collide(H0[0], H0[2], H0[1], H0[2], 0, 2.6, 0.08); b.collide(H0[0], H0[3], H0[1], H0[3], 0, 2.6, 0.08); b.collide(H0[0], H0[2], H0[0], H0[3], 0, 2.6, 0.08); b.collide(H0[1], H0[2], H0[1], H0[3], 0, 2.6, 0.08);
  // 태양광
  solarArray(b, 2, 13, 3.4, 8.8); solarArray(b, 15.6, 26.6, 1.7, 7.1); solarArray(b, 29.2, 36.8, 1.7, 7.1);
  b.label('옥상', 24, 11).label('태양광', 21, 8.2).label('계단', 35.4, 15.2).label('창고', 20.8, 15.2);
}

// ───────────────────────── 둘레 (배경) ─────────────────────────
function site(b) {
  b.setLevel('site', GY);
  // 멀리 공장 건물 · 나무 (사진의 창밖 풍경)
  b.box('far', -30, 0, 42, 8, 10, 62).box('farBlue', -8, 0, 41.9, -5, 7, 42).box('far', 14, 0, 44, 60, 8, 66).box('farBlue', 30, 0, 43.9, 34, 6, 44);
  b.box('brick', 47, 0, -10, 73, 9, 20).box('far', -34, 0, -20, -12, 7, 26).box('far', 0, 0, -32, 50, 8, -14);
  for (const [x, z] of [[18, 33], [26, 33], [34, 33], [8, 33], [42, 33], [-3, 25], [-3, 17]]) { b.cyl('trunk', x, 0, z, 0.16, 2.4, 8); b.ball('plant', x, 3.6, z, 1.7, 1.1); b.collide(x, z, x, z, 0, 2.4, 0.2); }
  b.box('white', 19.5, -0.019, 36.5, 20, -0.018, 39.5).box('white', 23.5, -0.019, 36.5, 24, -0.018, 39.5).box('white', 27.5, -0.019, 36.5, 28, -0.018, 39.5);
}

export function buildBokji(b) {
  site(b); levelB1(b); level1(b); level2(b); level3(b); levelRoof(b);
  return {
    name: '복지관',
    levels: [
      { id: 'B1', name: '지하 1층', y: -4, order: -1 },
      { id: '1F', name: '1층', y: 0, order: 1 },
      { id: '2F', name: '2층', y: 4, order: 2 },
      { id: '3F', name: '3층', y: 8, order: 3 },
      { id: 'RF', name: '옥상', y: 12, order: 4 },
    ],
    center: [19, 0, 11],
    spawn: { x: 28.7, z: 17.6, y: 0, yaw: 0.35 },
    spots: [
      { name: '1층 출입구 로비', x: 28.7, z: 17.6, y: 0, yaw: 0.35 },
      { name: '1층 출입구 밖', x: 35.5, z: 28.5, y: GY, yaw: 0.75 },
      { name: '1층 라운지', x: 17, z: 11.5, y: 0, yaw: -0.9 },
      { name: '1층 매장', x: 31.5, z: 12.6, y: 0, yaw: -0.5 },
      { name: '1층 계단 앞', x: 31.5, z: 16.1, y: 0, yaw: -PI / 2 },
      { name: '2층 복도 (로비 위)', x: 30.5, z: 14.7, y: 4, yaw: PI / 2 },
      { name: '2층 사무실', x: 19.7, z: 11.5, y: 4, yaw: 0.6 },
      { name: '3층 홀', x: 31, z: 15.5, y: 8, yaw: 1.2 },
      { name: '3층 강당', x: 30, z: 10, y: 8, yaw: 1.3 },
      { name: '지하 식당', x: 31, z: 14, y: -4, yaw: 1.0 },
      { name: '옥상', x: 26.5, z: 10.5, y: 12, yaw: -2.5 },
      { name: '지하 바깥 계단 위', x: 40, z: 25, y: GY, yaw: 0 },
    ],
    /**
     * 2D 도면(maps/floor.html)과 같은 좌표를 쓴다: 도면 그림의 가로·세로 % (x, y).
     * 도면 그림은 실제 비율이 아니어서, 도면의 벽 위치(px)를 모델의 같은 벽(m)에 묶어 구간별로 곧게 옮긴다.
     * → 도면에서 어느 방 어느 벽 옆에 찍은 점은 모델에서도 같은 방 같은 벽 옆에 온다.
     */
    plans: {
      '-1': { img: '/images/bokji_B1.png', w: 901, h: 574 },
      1: { img: '/images/bokji_1F.png', w: 1280, h: 720 },
      2: { img: '/images/bokji_2F.png', w: 1024, h: 576 },
      3: { img: '/images/bokji_3F.png', w: 1136, h: 737 },
    },
    planPx: {
      '-1': (px, py) => [
        py < 380 ? pl([[5, 9.5], [127, 14], [648, 32.9], [740, 38], [895, XO]])(px) : pl([[5, 9.5], [127, 14], [648, 32.9], [830, 38], [895, XO]])(px),
        pl([[5, ZO], [82, 0.45], [380, 15.3], [462, 17.5], [565, 21]])(py),
      ],
      1: (px, py) => [px * 0.03, py * 0.03],
      2: (px, py) => {
        if (py > 325) return [pl([[60, 2.3], [410, 15.4], [870, 32.9], [1005, 38]])(px), pl([[325, 13.5], [395, 15.9], [520, 21], [565, SE]])(py)];
        if (px < 100 && py < 232) return [pl([[12, 0.45], [100, 4.0]])(px), pl([[15, 1.65], [50, 2.9], [90, 4.4], [145, 6.4], [232, 9.7]])(py)];
        return [pl([[12, 0.45], [100, 4.0], [283, 10.7], [475, 17.8], [587, 21.9], [675, 25.3], [763, 28.6], [955, 38]])(px), pl([[15, 0.45], [85, 4.2], [150, 6.5], [202, 8.35], [219, 9.25], [275, 11.2], [325, 13.5]])(py)];
      },
      3: (px, py) => {
        if (py <= 365) return [pl([[10, 0.45], [185, 5.0], [525, 18.4], [580, 20.2], [815, 27.4], [870, 29.2], [1028, 35.0]])(px), pl([[12, 0.45], [88, 3.2], [290, 11.0], [365, 13.5]])(py)];
        if (px >= 965) return [pl([[965, 32.9], [1130, 38]])(px), pl([[437, 13.5], [500, 16.8], [635, 19.8], [683, 21]])(py)];
        if (px < 375) return [pl([[10, 2.45], [80, 4.6], [245, 8.8], [375, 15.4]])(px), pl([[365, 13.5], [455, WN[1]], [460, WS[0]], [540, WS[1]], [633, 21], [727, SE]])(py)];
        const z = pl([[365, 13.5], [455, 15.9], [555, 18.1], [605, 19.2], [678, 21], [727, SE]])(py);
        if (py >= 455) return [pl([[375, 16.2], [565, 21.3], [625, 22.9], [690, 24.6], [965, 32.9]])(px), z];
        // 복도: 북쪽 벽(강당 문)과 남쪽 벽(화장실) 기준이 달라 깊이에 따라 섞는다
        const t = (py - 365) / 90;
        return [pl([[375, 15.4], [525, 18.4], [580, 20.2], [815, 27.4], [870, 29.2], [965, 32.9]])(px) * (1 - t) + pl([[375, 15.4], [690, 24.6], [965, 32.9]])(px) * t, z];
      },
    },
  };
}
