/* =========================================================================
 * 복지관 실사 3D 모델 (b3d/bokji.js)
 *
 * 평면도는 방 배치를 참고만 하고, 현장 사진을 보고 실제 치수(m)로 직접 조립했다.
 *   X = 동쪽 +, Z = 남쪽 +. 층고 4 m. 코드의 좌표는 1층 평면도 1px ≈ 0.03 m 로 적고,
 *   아래 X() · Z() 로 실측에 맞춰 세운다 — 평면도는 축척이 맞지 않는다(세로로 눌려 있다). 문 폭 · 가구 크기는 그대로 둔다.
 *   실측(지도 거리 재기, 2026-12-17): 본체 길이 33.7 m · 전체 깊이 28.4 m · 남쪽 돌출부 서쪽 벽 ~ 본체 서쪽 끝 13.8 m,
 *   나머지(본체 깊이 약 18 m · 옥탑 · 옥상 창고 · 바깥 계단)는 같은 항공사진에서 같은 축척으로 쟀다.
 *   지하 1층(-4) · 1층(0) · 2층(4) · 3층(8) · 옥상(12)
 *   - 1층 남쪽 출입구 로비는 2층까지 뚫린 높은 공간(유리 커튼월), 2층 복도가 난간 너머로 내려다본다.
 *   - 주 계단실은 남동쪽 (X 32.9~38, Z 15.3~21), 지하~옥상을 U자로 잇는다. 지하 동쪽 바깥 계단은 지상으로 나간다.
 * ========================================================================= */
import * as THREE from 'three';
import { R } from './kit.js?v=20261218f';

const PI = Math.PI;
const pl = (pts) => (v) => { let i = 0; while (i < pts.length - 2 && v > pts[i + 1][0]) i++; const [a, A] = pts[i], [c, C] = pts[i + 1]; return A + ((v - a) / (c - a)) * (C - A); };   // 기준점 사이를 곧게 잇는 변환 (양 끝 밖은 끝 구간 기울기)
// 실측 맞춤: [코드 좌표, 실제 m]. 건물 바깥은 크기를 바꾸지 않고 옮기기만 한다
const X = pl([[-1000, -997.35], [0.45, 3.1], [16.2, 16.9], [32.9, 33.2], [38, 38], [1038, 1038]]);
const Z = pl([[-1000, -1004.65], [0.45, -4.2], [13.5, 13.5], [21, 23.9], [1021, 1023.9]]);
const XE = 35.5;                                // 복도의 동쪽 끝 (1~3층 모두 본체와 계단실 사이로 들어가 있다)
const XM = 36.6;                                // 2·3층 본체의 동쪽 벽. 1층 본체(유리 상자)와 계단실만 38 까지 나온다 (항공사진 · 통로 사진)
const XW = 37.0;                                // 지하 식당 동쪽 창 벽 — 1층이 그 위로 튀어나와 처마가 된다
const PE = 20.2;                                // 지하 바깥 계단 위 끝
const ZO = -3.65, XO = 42.1;                    // 지하 실외 통로 바깥 옹벽 (북쪽 Z · 동쪽 X) — 통로 폭 약 4 m
const WN = [13.65, 15.5], WC = 15.6, WS = [15.7, 17.55];   // 2~3층 바깥 계단(서쪽): 북쪽 줄 · 가운데 벽 · 남쪽 줄 (한 줄 약 2.6 m, 항공사진)
const GY = -0.45;                               // 바깥 땅 높이 — 1층 바닥보다 계단 세 칸 낮다 (입구 사진)
const BR = [13.1, 15.3];                        // 지하 바깥 계단 끝 위를 건너는 구름다리 (1층 동쪽 문 ↔ 동쪽 마당) Z 범위
const SE = 23.9;                                // 1~2층 바깥 계단(남쪽) 바깥 난간벽 — 계단 폭 2.6 m
const ZN = 17.0, ZS = 19.6, ZL = 20.9;          // 계단: 층 참 끝 · 중간 참 시작 · 중간 참 끝
const FA = [32.985, 35.3], FB = [35.6, 37.85];   // 서쪽(오르는 첫 줄) · 동쪽(되돌아 오르는 줄)
const F0 = [[0.45, 1.65], [9.3, 1.65], [9.3, 0.45], [38, 0.45], [38, 21], [32.9, 21], [32.9, 19.2], [24.6, 19.2], [24.6, 21], [2.3, 21], [2.3, 13.5], [0.45, 13.5]];   // 1층 바깥 테두리
const F1 = [[0.45, 1.65], [9.3, 1.65], [9.3, 0.45], [38, 0.45], [38, 13.5], [XE, 13.5], [XE, 15.3], [38, 15.3], [38, 21], [32.9, 21], [32.9, 19.2], [24.6, 19.2], [24.6, 21], [2.3, 21], [2.3, 13.5], [0.45, 13.5]];
const SL = [[32.9, 13.5], [XE, 13.5], [XE, 15.3], [38, 15.3], [38, ZN], [32.9, ZN]];   // 2·3층 계단 앞 (복도 끝 + 계단실 앞)
const NB = [[0.45, 1.65], [9.3, 1.65], [9.3, 0.45], [XM, 0.45], [XM, 13.5], [0.45, 13.5]];   // 북쪽 본체 (2·3층 공통)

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

/** 실외기 (앞면 로컬 +z) */
function outdoorUnit(b, x, z, ry = 0, w = 0.95, h = 1.5, d = 0.42) {
  const p = at(b, x, z, ry);
  p('concrete', 0, 0, 0, w, 0.1, d); p('aircon', 0, 0.1, 0, w, h - 0.1, d);
  const n = h > 1.1 ? 2 : 1, gh = (h - 0.3) / n;
  for (let i = 0; i < n; i++) { p('frameDark', -0.06, 0.18 + gh * i, d / 2, w - 0.24, gh - 0.06, 0.012); for (let j = 1; j < 5; j++) p('aircon', -0.06, 0.18 + gh * i + ((gh - 0.06) * j) / 5, d / 2 + 0.008, w - 0.24, 0.012, 0.01); }
  block(b, x, z, w, d, ry, h);
}
/** 벽돌을 내밀어 쌓은 세로 무늬 (계단실 동쪽 · 본체 서쪽 벽) */
function relief(b, x, out, z, y0, rows, cols = 3) {
  b.near(z, () => { for (let c = 0; c < cols; c++) for (let i = 0; i < rows; i++) { const a = z + (c - (cols - 1) / 2) * 0.42; b.box('brick', x, y0 + i * 0.17, a - 0.12, x + out * 0.05, y0 + i * 0.17 + 0.08, a + 0.12); } });
}
// 가구는 크기를 지키고 자리만 옮긴다. 등 · 태양광 · 난간은 늘어난 범위에 맞춰 다시 나눈다
{
  const keep = (f, az = (a) => a[1]) => (b, ...a) => b.near(az(a), () => f(b, ...a), a[0]);
  sofa = keep(sofa); chair = keep(chair); roundTable = keep(roundTable); table = keep(table); tableSet = keep(tableSet); planter = keep(planter); plant = keep(plant);
  desk = keep(desk); officeChair = keep(officeChair); cubicle = keep(cubicle); fridge = keep(fridge); cabinets = keep(cabinets); rack = keep(rack); pedestal = keep(pedestal); outdoorUnit = keep(outdoorUnit);
  cluster = keep(cluster, (a) => a[1] + 0.58 * Math.max(a[2], a[3])); stalls = keep(stalls, (a) => a[4]); basins = keep(basins, (a) => a[2]); radiator = keep(radiator, (a) => a[2]);
  const area = (f) => (b, x0, z0, x1, z1, ...a) => { const m = [b._x(x0), b._z(z0), b._x(x1), b._z(z1)]; b.raw(() => f(b, ...m, ...a)); };
  downlights = area(downlights); panelLights = area(panelLights);
  const solar = solarArray, rail = latticeRail;
  solarArray = (b, x0, x1, z0, z1, ...a) => { const m = [b._x(x0), b._x(x1), b._z(z0), b._z(z1)]; b.raw(() => solar(b, ...m, ...a)); };
  latticeRail = (b, axis, c, a0, a1) => { const m = axis === 'x' ? [b._z(c), b._x(a0), b._x(a1)] : [b._x(c), b._z(a0), b._z(a1)]; b.raw(() => rail(b, axis, ...m)); };
}

// ───────────────────────── 주 계단 ─────────────────────────
/** 지금 층에서 한 층 위로 오르는 U자 계단 (서쪽 줄로 남쪽을 향해 오르고, 중간 참에서 돌아 동쪽 줄로 북쪽을 향해 오른다) */
/**
 * 안쪽 계단 한 층 치 (층 바닥 → 중간 참 → 위층). 밑면은 흰 칠, 벽 쪽에는 계단을 따라 오르는 검은 걸레받이 (3층 계단 · 옥상 계단 사진).
 * outerWest: 서쪽 벽 남쪽 토막(코드 Z 19.2~21)이 두꺼운 바깥벽인 층(1~3층). 지하는 얇은 벽 한 장이다.
 */
function mainStair(b, outerWest = true) {
  b.flight({ x0: FA[0], x1: FA[1], z0: ZN, z1: ZS, ya: 0, yb: 2, n: 12, rails: [FA[1] + 0.06] });
  b.box('wall', FA[0], 1.76, ZS, 37.85, 1.97, ZL).box('stair', FA[0], 1.97, ZS, 37.85, 2.0, ZL);
  b.floor(null, R(FA[0], ZS, 37.85, ZL), 2.0, { thick: 0.24 });
  b.flight({ x0: FB[0], x1: FB[1], z0: ZS, z1: ZN, ya: 2, yb: 4, n: 12, rails: [FB[0] - 0.06] });
  b.collide(35.45, ZN, 35.45, ZS, 0, 5.0, 0.12);
  b.beam('steel', FA[1] + 0.06, 2.95, ZS, FB[0] - 0.06, 2.95, ZS, 0.05);
  for (const [x, za, zb, ya] of [[FA[1] + 0.06, ZN, ZS, 0], [FB[0] - 0.06, ZS, ZN, 2]]) for (let i = 0; i < 24; i++) { const f = (i + 0.5) / 24, z = za + (zb - za) * f, y = ya + 2 * f; b.box('steel', x - 0.008, y, z - 0.008, x + 0.008, y + 0.94, z + 0.008); }
  b.beam('steel', FA[0] + 0.07, 0.95, ZN, FA[0] + 0.07, 2.95, ZS, 0.04);
  b.beam('steel', FB[1] - 0.07, 2.95, ZS, FB[1] - 0.07, 4.95, ZN, 0.04);
  b.beam('steel', 33.07, 2.95, ZL - 0.07, 37.8, 2.95, ZL - 0.07, 0.04);
  // 걸레받이: 벽 면에 붙여 계단 기울기대로 (실제 좌표 — 벽 두께는 늘어나지 않는다)
  b.raw(() => {
    const xw = X(32.9) + 0.08, xo = outerWest ? X(32.9) + 0.15 : xw, xe = X(38) - 0.15, zn = Z(ZN), zm = Z(ZS), zc = Z(19.2), zs = Z(21) - 0.15, H = 2 / 12 + 0.11;
    const up = (x, za, zb, ya, yb) => b.slopeWall('base', x, za, x, zb, ya - 0.02, ya + H, yb + H, 0.024, yb - 0.02);
    const yc = (2 * (zc - zn)) / (zm - zn);
    up(xw, zn, zc, 0, yc); up(xo, zc, zm, yc, 2);                    // 서쪽 벽 — 오르는 첫 줄
    up(xe, zm, zn, 2, 4);                                            // 동쪽 벽 — 되돌아 오르는 줄
    b.box('base', xo, 2.0, zm, xo + 0.012, 2.1, zs).box('base', xo, 2.0, zs - 0.012, xe, 2.1, zs).box('base', xe - 0.012, 2.0, zm, xe, 2.1, zs);   // 중간 참 둘레
  });
}
/** 계단실 동쪽 벽의 층층이 이어진 세로 창 (중간 참 옆) */
const tower = (sill, top) => ({ a: 19.95, b: 20.75, sill, top, fill: 'glass', cols: 2, bars: [0.45, 1.5, 2.6, 3.1].filter((y) => y > sill + 0.2 && y < top - 0.2), block: true });
/** 계단실 남쪽 벽의 좁고 긴 창 (중간 참 높이) */
const slit = (lower) => [{ a: 35.25, b: 35.65, sill: 2.4, top: 4.0, fill: 'glass', cols: 1, rows: 2 }, ...(lower ? [{ a: 35.25, b: 35.65, sill: 0, top: 1.4, fill: 'glass', cols: 1, rows: 2, block: true }] : [])];

// ───────────────────────── 지하 1층 ─────────────────────────
function levelB1(b) {
  b.setLevel('B1', -4); b.H = 3.7;
  // 실내(주방 · 식당 · 계단실)는 1층 건물 바로 밑이고, 문을 나서면 실외다.
  // 실외 통로는 건물 북쪽 · 동쪽을 ㄱ 자로 돌아 바깥 계단까지 이어지며 위가 하늘로 뚫려 있다.
  // 식당 동쪽 벽은 1층보다 안쪽이라 1층 유리 상자가 처마처럼 덮고, 문은 벽돌 기둥 옆으로 더 들어가 있다 (식당 외부 사진)
  const PZ = [12.0, 13.1], PX = 37.5;           // 문 옆 벽돌 기둥
  b.floor('tileWhite', [[9.5, 0.45], [XW, 0.45], [XW, PZ[0]], [XE, PZ[0]], [XE, 15.3], [38, 15.3], [38, 21], [9.5, 21]], 0);
  b.floor('slab', [[9.5, ZO], [XO, ZO], [XO, 21], [38, 21], [38, 15.3], [XE, 15.3], [XE, PZ[0]], [XW, PZ[0]], [XW, 0.45], [9.5, 0.45]], 0);
  // 건물 바깥 벽 · 옹벽 (붉은 벽돌). 바깥 땅은 1층 바닥보다 낮다
  const outer = { out: 1, h: 4 }, RW = 4 + GY, ret = { h: RW, mat: 'brick', base: false };
  b.wallX(0.45, 9.5, XW + 0.15, { ...outer, out: -1, open: [{ a: 11.2, b: 12.2, door: 'steel' }, { a: 17.0, b: 18.8, door: 'lite2' }] });
  const bays = [[1.3, 4.3], [5.0, 8.0], [8.7, 11.7]];
  b.wallZ(XW, 0.45, PZ[0], { ...outer, open: bays.map(([p, q]) => ({ a: p, b: q, sill: 0.76, top: 2.95, fill: 'glass', cols: 5, bars: [1.42] })) });
  for (const [p, q] of bays) b.box('blind', XW - 0.1, 1.46, p, XW - 0.08, 2.93, q).box('brick', XW + 0.1, 0, p, 37.35, 0.68, q).box('granite', XW + 0.05, 0.68, p, 37.42, 0.76, q);
  for (const [p, q] of [[0.45, 1.3], [4.3, 5.0], [8.0, 8.7], [11.7, 12.0]]) b.box('brick', XW + 0.1, 0, p, 37.45, 3.3, q);
  b.collide(37.25, 0.6, 37.25, PZ[0], 0, 3.3, 0.2);
  // 벽돌 기둥 — 남쪽 면에 작은 창구멍
  b.box('brick', XE, 0, PZ[0], PX, 3.3, PZ[1]).box('wall', XE - 0.12, 0, PZ[0], XE, 3.3, PZ[1]).box('granite', XE, 0, PZ[0] + 0.05, PX + 0.02, 0.12, PZ[1] + 0.015);
  b.near(PZ[1], () => b.box('dark', 36.15, 1.02, PZ[1] - 0.01, 36.65, 2.35, PZ[1] + 0.008).box('granite', 36.08, 0.93, PZ[1], 36.72, 1.02, PZ[1] + 0.08));
  b.wallX(PZ[0], XE - 0.1, XW, { h: 4 }); b.collide(XE + 0.65, 12.55, PX - 0.75, 12.55, 0, 3.4, 0.75);
  // 식당 출입문 (유리 양문 + 위 고정창)
  b.glassZ(XE, PZ[1], 15.22, { h: 3.3, every: 3, frame: 'steel', open: [{ a: 13.3, b: 15.05, top: 2.25, door: 'glass2', swing: -1 }] });
  b.box('granite', XE - 0.08, 0, PZ[1], XE + 0.12, 0.012, 15.2);
  b.wallZ(9.5, 0.45, 21).wallX(21, 9.5, 32.9).wallX(21, 32.9, 38, { h: 4 }).wallZ(38, 15.3, 21, { ...outer });
  // 통로 바깥쪽 옹벽 (동쪽 통로 북쪽 끝은 콘크리트)
  b.wallX(ZO, 9.42, XO + 0.08, ret).wallZ(XO, ZO, 15.3, ret).wallZ(9.5, ZO, 0.3, ret);
  b.box('concrete', 36.5, 0, ZO + 0.08, XO - 0.08, RW, ZO + 0.12);
  // 주방 · 식당
  b.wallZ(14, 0.6, 21, { open: [{ a: 6.5, b: 13.5, sill: 1.0, top: 2.2, block: true }, { a: 15.6, b: 16.6, door: 'steel', swing: -1 }] });
  b.wallX(17.5, 9.5, 14, { open: [{ a: 11.2, b: 12.1, door: 'wood' }] });
  // 계단실 (실내) — 문은 식당 쪽 하나(왼쪽 고정문 + 유리창 난 오른쪽 문, 위는 막힌 판). 동쪽 줄 밑은 벽으로 막힌 작은 방
  b.wallZ(32.9, 15.3, 21, { h: 4, open: [{ a: 15.9, b: 16.75, door: 'lite', swing: -1, hinge: 'b', frame: 'steel' }] });
  b.raw(() => {
    const d = Z(16.325), n = d - 0.425, L = n - 0.52;
    b.box('doorLite', 32.8, 0.02, L, 33.0, 2.08, n).box('steel', 32.79, 0, L - 0.05, 33.01, 2.75, L).box('steel', 32.79, 0, d + 0.425, 33.01, 2.75, d + 0.475).box('steel', 32.79, 2.08, L, 33.01, 2.14, d + 0.425).box('doorLite', 32.8, 2.14, L, 33.0, 2.7, d + 0.425).box('steel', 32.79, 2.7, L, 33.01, 2.75, d + 0.425);
    b.box('wallDark', 32.79, 0.1, d + 0.48, 32.82, 3.0, Z(20.95)).box('wallDark', 32.79, 0.1, Z(15.3), 32.82, 3.0, L - 0.05);
  }, true);
  b.wallX(15.3, 32.9, XE, { h: 4 }).wallX(15.3, XE, 38, { out: -1, h: 4 });
  b.wallX(ZN, 35.45, 38, { h: 3.72, open: [{ a: 36.4, b: 37.2 }] }).wallX(ZS, 35.45, 38, { h: 1.78 });
  b.slopeWall('wall', 35.45, ZN, 35.45, ZS, 0, 3.78, 1.8, 0.1).box('base', 35.39, 0, ZN, 35.4, 0.1, ZS);   // 두 줄 사이 벽: 동쪽 줄 밑면을 따라 낮아진다
  mainStair(b, false);
  // 계단실 안 — 고무판 바닥 · 분전반 · 배관 (식당 내부 입구 사진)
  b.poly('terrazzo', R(33.0, 15.4, 37.85, 20.9), 0.003).poly('rubber', R(33.0, 15.4, 35.2, 16.75), 0.007);
  b.near(15.3, () => {
    b.box('steel', 35.75, 0.3, 15.3, 36.4, 1.95, 15.47).box('frameDark', 35.75, 1.66, 15.47, 36.4, 1.67, 15.473).box('black', 35.8, 0.95, 15.47, 35.82, 1.1, 15.49);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) b.box('white', 35.96 + i * 0.07, 0.86 + j * 0.08, 15.47, 36.0 + i * 0.07, 0.9 + j * 0.08, 15.485);
    for (const x of [36.65, 36.95]) b.box('steel', x, 0.75, 15.3, x + 0.18, 1.0, 15.465);
    b.pipe('pipe', 33.1, 3.25, 15.75, 36.9, 3.25, 15.75, 0.13).pipe('pipe', 36.9, 3.25, 15.75, 36.9, 2.6, 15.75, 0.13).pipe('pipe', 36.9, 2.6, 15.75, 37.8, 2.6, 15.75, 0.13).pipe('pipe', 33.1, 3.25, 16.1, 37.2, 3.25, 16.1, 0.1).pipe('pipe', 37.2, 3.25, 16.1, 37.2, 2.85, 16.1, 0.1).pipe('pipe', 37.2, 2.85, 16.1, 37.8, 2.85, 16.1, 0.1);
    b.box('steel', 36.2, 3.0, 15.4, 36.26, 3.06, 16.4);
  });
  // 바깥 계단 (지상으로) — 동쪽 통로 끝에서 남쪽으로 오른다
  b.flight({ x0: 38.2, x1: XO - 0.15, z0: 15.35, z1: PE, ya: 0, yb: RW, n: 22, mat: 'granite', solid: true, rails: [38.3, XO - 0.25] });
  b.wallZ(XO, 15.3, 21, ret);
  // 처마 밑 (1층 유리 상자 바닥) · 구름다리 밑
  b.ceiling('soffit', R(XE, 0.45, 38, 15.3), 3.3).ceiling('concrete', R(38, BR[0], XO - 0.08, BR[1]), 3.49);
  for (const z of [2.8, 6.5, 10.2, 14.2]) b.cyl('white', z > 13 ? 36.8 : 37.75, 3.22, z, 0.13, 0.08, 14);
  b.box('glow', 38.15, 2.6, 16.6, 38.22, 2.75, 16.9);
  // 통로 바닥 빗물 덮개 · 실외기 · 배관 (식당 외부 통로 사진)
  b.box('grating', XO - 0.62, 0.001, ZO + 0.3, XO - 0.2, 0.008, 15.2).box('grating', XW + 0.5, 0.001, 8.25, XO - 0.62, 0.008, 8.42).box('frameDark', 38.6, 0.001, 0.6, 38.95, 0.006, 8.25);
  b.near(2.6, () => { for (const z of [1.5, 2.6, 3.7]) outdoorUnit(b, XO - 0.45, z, -PI / 2); });
  b.pipe('steel', XO - 0.18, 0.05, 7.4, XO - 0.18, 4.4, 7.4, 0.09).pipe('steel', XO - 0.18, 4.4, 7.4, 38.2, 4.4, 7.4, 0.09).pipe('steel', 38.2, 4.4, 7.4, 38.2, 8.0, 7.4, 0.09).pipe('steel', 38.2, 8.0, 7.4, XM + 0.1, 8.0, 7.4, 0.09);
  b.box('steel', 38.06, 3.2, 5.6, XO - 0.1, 3.34, 5.7).box('steel', XO - 0.22, 0, 5.6, XO - 0.1, 3.2, 5.7);
  b.pipe('pipe', XE + 0.2, 3.1, 13.5, XO - 0.3, 3.1, 13.5, 0.11).pipe('pipe', XE + 0.2, 3.1, 13.8, 38.7, 3.1, 13.8, 0.11).pipe('pipe', 38.7, 3.1, 13.8, 38.7, 3.1, 11.9, 0.11);
  // 천장 · 등
  b.ceiling('ceil', R(9.5, 0.45, XW, PZ[0]), 3.0).ceiling('ceil', R(9.5, PZ[0], XE, 15.3), 3.0).ceiling('ceil', R(9.5, 15.3, 32.9, 21), 3.0);
  panelLights(b, 14.5, 1, 32.5, 20.5, 3.0, 3.6, 3.2);
  panelLights(b, 33, 1, 36.5, 11.8, 3.0, 3.6, 3.4);
  panelLights(b, 9.8, 1, 13.7, 17, 3.0, 4, 3.2);
  // 식당 — 4인 식탁
  for (let x = 16.2; x <= 31.2; x += 2.5) { for (let z = 3.0; z <= 13; z += 1.9) tableSet(b, x, z, 1.3, 0.75, 0, 2, 'fabBlue', 'white'); for (let z = 14.6; z <= 19.9; z += 1.75) tableSet(b, x, z, 1.3, 0.75, 0, 2, 'fabBlue', 'white'); }
  for (let z = 3.0; z <= 11.4; z += 1.9) tableSet(b, 33.9, z, 1.3, 0.75, 0, 2, 'fabBlue', 'white');
  // 배식대 · 주방
  b.box('steel', 14.1, 0, 6.5, 14.9, 0.9, 13.5).box('steel', 14.1, 0.9, 6.5, 14.2, 1.0, 13.5); b.collide(14.5, 6.8, 14.5, 13.2, 0, 1, 0.35);
  b.box('steel', 9.7, 0, 5, 10.5, 0.9, 16.5).box('steel', 12.6, 0, 6.8, 13.8, 0.9, 13.2).box('steel', 9.7, 0, 16.6, 10.9, 1.9, 17.3);
  b.collide(10.1, 5.3, 10.1, 16.2, 0, 1, 0.35); b.collide(13.2, 7.2, 13.2, 12.8, 0, 1, 0.5);
  b.box('signGreen', 32.75, 2.8, 16.0, 32.8, 3.0, 16.6);
  b.label('식당', 24, 12).label('주방', 11.8, 10).label('계단 (1층)', 34.2, 16).label('바깥 계단', 40, 14.2).label('실외 통로', 40, 6).label('실외 통로', 24, -1.6).label('창고', 11.8, 19.2);
}

// ───────────────────────── 서쪽 바깥 (노동조합 쪽) ─────────────────────────
/** 서쪽 철문 앞 단과 비탈길 · 차양 · 배관 · 실외기 (노동조합측 외부통로 사진) */
function westYard(b) {
  b.box('concrete', 0.85, GY, 13.65, 2.15, -0.002, 15.7); b.floor('concrete', R(0.85, 13.65, 2.35, 15.7), 0, { thick: 0.2 });
  b.ramp('concrete', 0.85, 2.15, 15.7, 20.95, 0, GY + 0.04, GY);
  b.box('white', 1.05, 2.5, 13.75, 2.2, 2.64, 15.45).box('steel', 2.12, 2.3, 13.75, 2.15, 2.5, 15.45);
  // 낮은 벽돌 화단
  b.box('white', -0.95, GY, 13.62, 0.8, GY + 0.12, 15.2).box('brick', -0.92, GY + 0.12, 13.65, 0.8, 0.02, 15.17).box('soil', -0.8, 0.02, 13.75, 0.7, 0.03, 15.07); b.collide(-0.4, 14.4, 0.3, 14.4, GY, 0.05, 0.6);
  // 흰 배관 — 벽을 따라 모서리로 내려온다
  b.pipe('white', 2.05, 4.1, 18.6, 2.05, 3.3, 13.8, 0.06).pipe('white', 2.05, 3.3, 13.8, 0.6, 3.3, 13.78, 0.06).pipe('white', 0.6, 3.3, 13.78, 0.6, GY, 13.78, 0.06).pipe('white', 2.05, 2.45, 13.8, 0.7, 2.45, 13.78, 0.05);
  b.pipe('steel', 0.2, GY, 13.4, 0.2, 12.2, 13.4, 0.07);
  // 실외기 · 저장 탱크 (지붕 밑) · 노란 보호대
  b.near(11.2, () => { outdoorUnit(b, -0.15, 12.55, -PI / 2, 0.75, 0.75, 0.35); outdoorUnit(b, -0.25, 11.4, -PI / 2, 1.2, 1.7, 0.75); });
  b.near(8.6, () => {
    b.box('frameDark', -1.5, 2.0, 7.2, 0.3, 2.06, 10.2);
    for (const z of [7.35, 10.05]) b.box('poleGreen', -1.43, GY, z - 0.04, -1.35, 2.0, z + 0.04).box('trunk', -0.1, GY, z - 0.04, -0.02, 2.0, z + 0.04);
    b.cyl('white', -0.7, GY + 0.15, 8.6, 0.5, 1.25, 18).ball('white', -0.7, GY + 1.4, 8.6, 0.5, 0.45).box('steel', -1.1, GY, 8.2, -0.3, GY + 0.15, 9.0).box('wallGray', -1.3, 0.3, 8.75, -1.15, 0.8, 9.2);
    b.collide(-0.75, 7.7, -0.75, 9.7, GY, 2.0, 0.6);
    for (const z of [5.6, 7.4]) b.box('yellow', -2.06, GY, z - 0.05, -1.96, 0.05, z + 0.05); b.box('yellow', -2.06, 0.05, 5.5, -1.96, 0.15, 7.5); b.collide(-2.0, 5.6, -2.0, 7.4, GY, 0.15, 0.06);
  });
}

// ───────────────────────── 1층 ─────────────────────────
function level1(b) {
  b.setLevel('1F', 0); b.H = 3.7;
  const stairHole = R(32.95, ZN, 37.9, 20.95), pit = [[9.58, ZO + 0.08], [XO - 0.08, ZO + 0.08], [XO - 0.08, PE], [38.1, PE], [38.1, 0.35], [9.58, 0.35]];   // pit = 지하 실외 통로 + 바깥 계단 (위가 뚫린 곳)
  // 땅 (건물 밖도 걸을 수 있다)
  const gy = GY - 0.02, rail = { glass: false, y0: GY };
  b.floor('asphalt', R(-120, -60, 130, 100), GY - 0.03, { holes: [pit, F0], walk: false });
  b.floor(null, R(-120, -60, 130, 100), GY, { holes: [pit, F0] });
  b.floor(null, F1, 0, { holes: [stairHole] });
  b.poly('paverRed', R(14, 21.16, 38.16, 31), gy).poly('paver', R(-6, 21.16, 14, 31), gy).poly('paver', R(XO + 0.1, PE + 0.01, 47, 31), gy).poly('paver', R(38.16, PE + 0.01, XO + 0.1, 31), gy).poly('paver', R(XO + 0.1, 12.4, 45.5, 15.7), gy);
  b.poly('grass', R(-6, 31, 46, 34), gy).poly('grass', R(-8, -6, 46, ZO - 0.08), gy);
  b.railing('z', XO - 0.02, ZO, BR[0] - 0.15, rail).railing('z', XO - 0.02, BR[1] + 0.15, PE, rail).railing('x', ZO, 9.5, XO - 0.02, rail).railing('z', 9.5, ZO, 0.3, rail);
  // 건물 아랫도리 (화강석 기단)
  for (const [x0, z0, x1, z1] of [[0.26, 1.46, 0.6, 13.69], [0.26, 1.46, 9.3, 1.8], [9.11, 0.26, 9.45, 1.8], [0.26, 13.35, 2.3, 13.69], [2.11, 13.5, 2.45, 21.19], [2.11, 20.85, 24.79, 21.19], [24.45, 19.2, 24.79, 21.19], [32.71, 19.2, 32.97, 21.19], [38.0, 15.2, 38.19, 21.19], [32.71, 21.0, 38.19, 21.19]]) b.box('granite', x0, GY, z0, x1, -0.002, z1);
  b.box('granite', 32.72, 0, 21.0, 38.18, 0.55, 21.18).box('granite', 32.72, 0, 19.36, 32.9, 0.55, 21.0);
  // 남쪽 입구 — 화강석 단 + 계단 세 칸 (2층 가는 바깥 계단도 이 단에서 오른다) + 차양 + 게시판
  const step = (x0, z0, x1, z1, y) => { b.box('granite', x0, GY, z0, x1, y, z1); b.floor(null, R(x0, z0, x1, z1), y, { thick: 0.2 }); };
  step(24.4, 19.36, 32.72, 21.0, 0); step(24.4, 21.0, 33.5, SE, 0); step(24.4, SE, 33.5, SE + 0.36, -0.15); step(24.4, SE + 0.36, 33.5, SE + 0.72, -0.3);
  b.floor(null, R(24.6, 19.1, 32.9, 19.4), 0);
  step(33.5, 21.19, 33.86, SE + 0.36, -0.15); step(33.86, 21.19, 34.22, SE + 0.72, -0.3); step(33.5, SE + 0.36, 33.86, SE + 0.72, -0.3);
  b.box('wallGray', 24.76, 2.8, 19.36, 32.74, 3.4, 21.3).box('dark', 24.76, 2.74, 19.36, 32.74, 2.8, 21.3);
  downlights(b, 25, 19.5, 32.6, 21.2, 2.74, 2.4);
  b.box('steel', 24.76, 0.85, 19.62, 24.8, 2.0, 20.92).box('hedge', 24.8, 0.9, 19.67, 24.81, 1.95, 20.06).box('white', 24.8, 0.9, 20.1, 24.81, 1.95, 20.47).box('white', 24.8, 0.9, 20.51, 24.81, 1.95, 20.87);
  b.beam('signHall', 33.75, 1.75, 21.16, 33.75, 1.75, 21.22, 0.9, 0.55);
  westYard(b);
  // 지하 바깥 계단 둘레 — 구내식당 간판 · 빗물 덮개 · 벽돌 화단
  b.beam('signDining', 37.45, 1.5, 21.16, 37.45, 1.5, 21.22, 1.1, 0.58);
  b.box('grating', 38.2, gy, PE + 0.05, XO + 0.1, GY + 0.004, PE + 0.4);
  b.box('brick', XO + 0.08, GY, 15.75, XO + 1.7, 0.35, PE - 0.1).box('granite', XO + 0.04, 0.35, 15.71, XO + 1.74, 0.43, PE - 0.06).box('soil', XO + 0.25, 0.43, 15.9, XO + 1.5, 0.44, PE - 0.25);
  b.collide(XO + 0.88, 16.55, XO + 0.88, PE - 0.75, GY, 0.43, 0.8);
  for (let i = 0; i < 5; i++) b.ball(i % 2 ? 'plant' : 'hedge', XO + 0.88, 0.8, 16.3 + i * 1.0, 0.62, 0.85);
  // 구름다리 (1층 복도 동쪽 문 ↔ 동쪽 마당)
  // 문은 본체와 계단실 사이로 쑥 들어가 있다 (도면). 그 앞부터 다리까지 크림색 보도블록
  b.box('concrete', XE, -0.5, 13.5, 38.15, 0, 15.3).box('concrete', 38.15, -0.5, BR[0], XO + 0.1, 0, BR[1]);
  b.floor('basket', R(XE + 0.1, 13.5, 38.2, 15.3), 0.002, { thick: 0.5 }).floor('basket', R(38.1, BR[0], XO + 0.1, BR[1]), 0.002, { thick: 0.5 });
  b.box('wallGray', XE + 0.16, 2.8, 13.66, 38.6, 3.35, 15.14).box('glow', XE + 0.5, 2.78, 14.3, 37.6, 2.798, 14.45);
  for (const z of [BR[0] - 0.02, BR[1] + 0.02]) { b.box('brick', 38.15, -0.32, z - 0.12, XO + 0.1, 1.0, z + 0.12).box('concrete', 38.15, -0.502, z - 0.13, XO + 0.1, -0.32, z + 0.13).box('granite', 38.15, 1.0, z - 0.16, XO + 0.14, 1.07, z + 0.16); b.collide(38.15, z, XO + 0.1, z, -0.5, 1.07, 0.12); }
  step(XO + 0.1, BR[0], XO + 0.46, BR[1], -0.15); step(XO + 0.46, BR[0], XO + 0.82, BR[1], -0.3);
  b.box('paverRed', XO + 0.0, 0.002, BR[0] + 0.1, XO + 0.1, 0.006, BR[1] - 0.1);
  for (const z of [BR[0] - 0.02, BR[1] + 0.02]) for (const [x0, x1, h] of [[XO + 0.1, XO + 0.62, 0.55], [XO + 0.62, XO + 1.14, 0.1]]) b.box('brick', x0, GY, z - 0.12, x1, h, z + 0.12).box('granite', x0, h, z - 0.16, x1 + 0.04, h + 0.07, z + 0.16).collide(x0, z, x1, z, GY, h, 0.12);

  // 바닥 마감
  b.poly('terrazzo', F1, 0, { holes: [stairHole] });
  b.poly('tileWhite', R(9.85, 0.6, 28.8, 13.42), 0.004).poly('woodLight', R(28.9, 8.7, 37.85, 13.42), 0.004).poly('tileGray', R(29.0, 0.6, 37.85, 8.5), 0.004);
  b.poly('carpet', R(0.6, 1.8, 9.65, 13.4), 0.004)
    .poly('tileSmall', [[2.45, 15.53], [6.97, 15.53], [6.97, 16.88], [9.22, 16.88], [9.22, 20.85], [2.45, 20.85]], 0.004).poly('tileSmall', [[11.68, 15.53], [16.12, 15.53], [16.12, 20.85], [9.38, 20.85], [9.38, 16.88], [11.68, 16.88]], 0.004);

  // 바깥 벽 (벽돌)
  b.wallX(0.45, 9.3, XE, { out: -1, h: 4, open: [W(10.6, 15.0), W(16.8, 21.6), W(23.4, 28.0), W(30, 34.4)] }).wallX(0.45, XE, 38, { out: -1, h: 4, outMat: 'facade' });
  b.wallX(1.65, 0.45, 9.3, { out: -1, h: 4, open: [W(2, 7.6)] }).wallZ(9.3, 0.45, 1.65, { out: -1, h: 4 });
  b.wallZ(0.45, 1.65, 13.5, { out: -1, h: 4, open: [W(2.6, 4.6), W(6.6, 12.4, { cols: 4 })] });
  b.wallX(13.5, 0.45, 2.3, { out: 1, h: 4 });
  b.box('white', 0.25, 0.76, 2.0, 0.31, 0.9, 13.0).box('white', 0.25, 2.7, 2.0, 0.31, 2.84, 13.0).box('white', 0.27, 0.9, 4.65, 0.31, 2.7, 6.55);
  b.wallZ(2.3, 13.5, 21, { out: -1, h: 4, open: [{ a: 13.95, b: 15.25, top: 2.2, door: 'steel2' }] });
  b.wallX(21, 2.3, 16.2, { out: 1, h: 4, open: [W(3.6, 8, { sill: 1.8, top: 2.6 }), W(10.6, 15, { sill: 1.8, top: 2.6 })] });
  b.wallX(21, 16.2, 24.6, { out: 1, h: 8, open: [{ a: 18.4, b: 22.8, sill: 4.7, top: 6.9, fill: 'glass', cols: 3, rows: 2 }] });
  b.wallZ(24.6, 19.35, 21, { out: 1, h: 8 });
  b.box('brickWhite', 24.25, 0, 18.85, 24.95, 7.7, 19.55); b.collide(24.6, 19.2, 24.6, 19.2, 0, 7.7, 0.38);
  b.wallZ(32.9, 19.2, 21, { out: -1, h: 4, base: false, under: true });
  b.wallX(21, 32.9, 38, { out: 1, h: 4, base: false, under: true, open: slit(false) });
  // 동쪽: 매장 쪽은 통로 위로 튀어나온 짙은 유리 상자, 복도 끝 문은 안쪽, 계단실은 벽돌 + 세로 창
  b.wallZ(38, 0.45, 13.5, { out: 1, h: 4, outMat: 'facade', open: [W(1.4, 7.6, { cols: 6, sill: 0.95, top: 2.85, fill: 'tint' })] });
  b.box('facade', 37.92, -0.71, 0.3, 38.06, -0.004, 13.5).box('facade', XW + 0.1, -0.71, 0.3, 38, -0.004, 0.39).box('wallGray', 37.8, 4.0, 0.3, 38.08, 4.115, 13.5);
  b.wallX(13.5, XE, 38, { out: 1, h: 4 }).wallZ(XE, 13.5, 15.3, { out: 1, h: 4, open: [{ a: 13.75, b: 15.1, top: 2.3, door: 'glass2', swing: -1 }] });
  b.wallZ(38, 15.3, ZN, { out: 1, h: 4 }).wallZ(38, ZN, 21, { out: 1, h: 4, base: false, open: [tower(1.1, 4)] });
  relief(b, 38.15, 1, 17.4, 0.3, 18);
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
  b.wallX(3.0, 9.75, 28.9, { y0: 3.21, h: 0.49, base: false });
  b.wallZ(15.9, 0.45, 3.0).wallZ(22.5, 0.45, 3.0);
  // E-mart24 · 매장
  b.wallZ(28.9, 0.45, 8.6, { open: [{ a: 5.4, b: 7.8, top: 2.4 }] });
  b.box('signYellow', 28.76, 2.45, 5.0, 28.82, 2.95, 8.2);
  b.wallX(8.6, 28.9, 38);
  // 라운지 둘레 — 서쪽·남쪽은 유리 (로고 띠)
  b.glassZ(11.85, 3.0, 13.5, { h: 3.2, every: 1.5, band: [0.95, 0.25] });
  b.wallZ(11.85, 3.0, 13.5, { y0: 3.21, h: 0.49, base: false });
  b.box('wallGray', 11.55, 0, 7.5, 12.15, 3.2, 8.5).box('wallGray', 11.55, 0, 2.9, 12.15, 3.2, 3.4);
  b.glassX(13.5, 11.85, 25.0, { h: 3.2, every: 1.5, band: [0.95, 0.25], open: [{ a: 13.7, b: 14.8, top: 2.3, door: 'glass' }] });
  b.wallX(13.5, 11.85, 27.5, { y0: 3.21, h: 0.49, base: false });
  b.box('wallGray', 24.9, 0, 13.3, 25.2, 3.2, 13.7).box('wallGray', 27.3, 0, 13.3, 27.6, 3.2, 13.7);
  b.wallX(13.5, 27.5, XE, { mat: 'wallGray' });
  // 화장실 · 서쪽 출입 홀
  b.wallZ(16.2, 15.45, 21, { h: 4 });
  // 도면: 서쪽 출입문 → 작은 홀 → 조합 사무실. 옆 작은 방은 조합 사무실에서만 들어간다
  b.wallZ(5.4, 13.5, 15.45).wallZ(7.95, 13.5, 15.45).wallX(15.45, 2.3, 8.03);
  // 복도에서 움푹 들어간 화장실 앞 — 서쪽 문 = 여자, 동쪽 문 = 남자
  b.wallX(15.45, 10.6, 16.2).wallX(16.8, 6.97, 11.68).wallZ(9.3, 16.8, 21);
  b.wallZ(7.05, 15.45, 16.8, { open: [{ a: 15.62, b: 16.5, door: 'wood', swing: -1 }] }).wallZ(11.6, 15.45, 16.8, { open: [{ a: 15.62, b: 16.5, door: 'wood' }] });
  b.wallX(16.55, 2.3, 4.83).wallZ(4.75, 15.45, 16.55, { open: [{ a: 15.62, b: 16.36 }] });
  stalls(b, 2.5, 0.96, 6, 19.35, 20.85); stalls(b, 12.06, 0.88, 4, 19.35, 20.85);
  basins(b, 2.6, 4.5, 16.64, 2); basins(b, 12.7, 15.3, 15.54, 3);
  for (let i = 0; i < 4; i++) { const z = 17.5 + i * 0.85; b.box('white', 9.39, 0.35, z - 0.18, 9.68, 1.15, z + 0.18).box('wallGray', 9.5, 0.55, z - 0.11, 9.69, 0.85, z + 0.11).box('partition', 9.39, 0.5, z + 0.41, 9.8, 1.4, z + 0.44); }
  b.collide(9.5, 17.4, 9.5, 20.2, 0, 1.2, 0.15);
  // 계단실
  b.wallX(15.3, 32.9, XE, { h: 4 }).wallX(15.3, XE, 38, { out: -1, h: 4 });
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
  b.ceiling('ceil', R(16.2, 13.5, 32.9, 15.9), 3.2).ceiling('ceil', R(32.9, 13.5, XE, 15.3), 3.2);
  downlights(b, 12.5, 3.4, 28.6, 13.2, 3.2, 2.3);
  downlights(b, 29.4, 9, 37.6, 13.2, 3.2, 2.0); downlights(b, 29.4, 1, 37.6, 8.2, 3.2, 2.2);
  downlights(b, 10.2, 0.9, 28.6, 2.6, 3.2, 2.2); downlights(b, 16.6, 14.1, 32.6, 15.5, 3.2, 2.3); downlights(b, 33.2, 13.8, 35.3, 15.0, 3.2, 2.0);
  panelLights(b, 1, 2.2, 9.3, 13, 3.2, 3, 2.8); panelLights(b, 2.8, 14, 15.8, 20.6, 3.2, 3.3, 3.3); downlights(b, 10.2, 3.6, 11.5, 15.2, 3.2, 2.3);

  // 라운지 집기
  b.cyl('rug', 20.6, 0.005, 8.9, 3.9, 0.012, 40);
  b.near(7.5, () => { sofa(b, 20.6, 8.25, 3.6, 0); planter(b, 20.6, 7.5, 3.6); sofa(b, 20.6, 6.75, 3.6, PI); });
  sofa(b, 23.2, 9.7, 2.4, -PI / 2);
  b.near(10.1, () => { roundTable(b, 20.4, 10.1, 0.5); chair(b, 19.5, 10.9, PI * 0.75, 'fabGreen'); chair(b, 21.2, 11.0, -PI * 0.8, 'fabGreen'); });
  b.near(5.3, () => { roundTable(b, 20.4, 5.3, 0.45); chair(b, 19.6, 4.6, PI * 0.2, 'fabYellow'); chair(b, 21.2, 4.6, -PI * 0.2, 'fabYellow'); });
  for (const z of [5.3, 10.6]) b.near(z, () => { sofa(b, 12.75, z, 2.6, PI / 2, 'sofaDark'); roundTable(b, 14.2, z, 0.4, 'sofaDark', 0.5); chair(b, 15.2, z - 0.5, -PI / 2 + 0.3, 'chairWood', 'black'); chair(b, 15.2, z + 0.5, -PI / 2 - 0.3, 'chairWood', 'black'); });
  b.near(5.95, () => { sofa(b, 26.2, 5.2, 3.0, PI); planter(b, 26.2, 5.95, 3.0); sofa(b, 26.2, 6.7, 3.0, 0); roundTable(b, 26.2, 8.0, 0.45);
    chair(b, 25.4, 8.8, PI * 0.85, 'fabGreen'); chair(b, 27.0, 8.8, -PI * 0.85, 'fabGreen'); });
  for (const x of [16.6, 18.2]) b.near(12.1, () => { roundTable(b, x, 12.1, 0.4); chair(b, x - 0.6, 12.5, PI * 0.7, 'fabYellow'); chair(b, x + 0.6, 12.5, -PI * 0.7, 'fabYellow'); });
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
  desk(b, 2.2, 3.4, -PI / 2); b.near(2.2, () => { sofa(b, 6.5, 2.4, 2.2, 0, 'sofaDark'); roundTable(b, 6.5, 3.6, 0.4, 'sofaDark', 0.45); });
  // 노동조합 사무실 — 칸막이 책상 3 (북쪽 벽 2 · 동쪽 벽 1), 긴 책상 세로(서쪽) · 가로(가운데), 냉장고(남서쪽 구석)
  b.near(5.4, () => { cubicle(b, 5.5, 5.92, 0); cubicle(b, 6.78, 5.92, 0); }); cubicle(b, 9.26, 7.1, -PI / 2, 1.1);
  table(b, 1.3, 8.9, 2.8, 0.8, PI / 2); b.near(8.9, () => { for (const z of [8.0, 8.9, 9.8]) officeChair(b, 2.05, z, -PI / 2); });
  tableSet(b, 6.3, 11.0, 2.8, 0.9, 0, 3);
  b.near(13.5, () => fridge(b, 0.98, 12.98, PI / 2));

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
  b.box('wall', 32.9, -0.3, 13.5, XE, -0.004, 15.3).box('wall', 32.9, -0.3, 15.3, 38, -0.004, ZN); b.floor('terrazzo', SL, 0.003);
  b.floor('roof', R(XM, 0.3, 38.06, 13.5), 0.12);   // 1층 유리 상자의 지붕
  b.poly('tileWhite', R(17.9, 9.8, 21.8, 13.42), 0.004);
  // 1층 지붕 (화장실 위 옥상)
  b.floor('basket', R(2.3, 13.5, 15.4, 21), 0).floor('basket', R(15.4, 15.9, 16.2, 21), 0);
  b.wallZ(2.3, 13.5, 21, { out: -1, h: 1.0, base: false }).wallX(21, 2.3, 9.1, { out: 1, h: 1.0, base: false }).wallX(21, 15.6, 16.2, { out: 1, h: 1.0, base: false });
  b.beam('steel', 2.3, 1.45, 17.8, 2.3, 1.45, 21, 0.05).beam('steel', 2.3, 1.45, 21, 9.1, 1.45, 21, 0.05);
  b.raw(() => { for (let z = Z(17.8); z <= Z(21); z += 1.05) b.box('steel', 2.28, 1.0, z - 0.02, 2.32, 1.45, z + 0.02); for (let x = 2.4; x < 9.1; x += 1.3) b.box('steel', x - 0.02, 1.0, Z(21) - 0.02, x + 0.02, 1.45, Z(21) + 0.02); }, true);
  westStair(b); southStair(b);

  // 바깥 벽
  b.wallX(0.45, 9.3, XM, { out: -1, h: 4, open: [...wins(10, 21.5, 5, 1.7), ...wins(22.3, 28.3, 2, 1.8), ...wins(29, 36.3, 2, 2.4)] }).wallX(13.5, XE, XM, { out: 1, h: 4 });
  b.wallX(1.65, 0.45, 9.3, { out: -1, h: 4, open: wins(0.8, 9, 3, 1.6) }).wallZ(9.3, 0.45, 1.65, { out: -1, h: 4 });
  b.wallZ(0.45, 1.65, 13.5, { out: -1, h: 4, open: [W(1.9, 2.7), W(3.1, 4.2), W(4.8, 6.0), W(7, 9), W(10.4, 12.8)] });
  b.box('white', 0.25, 0.76, 1.8, 0.31, 0.9, 13.0).box('white', 0.25, 2.7, 1.8, 0.31, 2.84, 13.0);
  b.wallX(13.5, 0.45, 15.4, { out: 1, h: 4, open: [...wins(1, 10.4, 3, 2), W(11.6, 14.6, { sill: 1.6 })] });
  b.wallZ(15.4, 13.5, 15.9, { out: -1, h: 4, mat: 'brick', open: [{ a: 14.2, b: 15.3, door: 'steel' }] });
  b.wallX(15.9, 15.4, 16.2, { out: 1, h: 4, mat: 'brick' });
  b.wallZ(16.2, 15.9, 21, { out: -1, h: 4, mat: 'louver', base: false });
  b.wallZ(XM, 0.45, 13.5, { out: 1, h: 4, open: [W(1.2, 3.4, { sill: 1.6, top: 2.6, trim: true }), W(5.2, 8.0, { sill: 1.6, top: 2.6, trim: true }), W(9.4, 12.4, { sill: 1.6, top: 2.6, trim: true })] });
  b.wallZ(XE, 13.5, 15.3, { out: 1, h: 4, open: [W(13.7, 15.1, { sill: 0.9, top: 2.9, cols: 4, bars: [1.35, 2.4] })] }).wallX(15.3, XE, 38, { out: -1, h: 4 }).wallZ(38, 15.3, ZN, { out: 1, h: 4 }).wallZ(38, ZN, 21, { out: 1, h: 4, base: false, open: [tower(0, 4)] });
  relief(b, 38.15, 1, 17.4, 0.4, 18);
  b.wallX(21, 32.9, 38, { out: 1, h: 4, base: false, open: slit(true) });
  b.wallZ(32.9, 19.2, 21, { out: -1, h: 4, base: false }).wallZ(32.9, 15.9, 19.2, { h: 4, base: false });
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
  b.glassZ(21.9, 6.5, 8.43, { h: 3.0, every: 1.0, frame: 'white', band: [0.1, 2.5], open: [{ a: 7.5, b: 8.27, top: 2.2, door: 'glass' }] }).wallZ(21.9, 6.5, 9.25, { y0: 3.01, h: 0.69, base: false });
  b.wallZ(21.9, 9.17, 13.5, { open: [{ a: 9.6, b: 10.5, door: 'wood' }, { a: 11.8, b: 12.7, door: 'wood' }] });
  b.wallX(4.2, 21.9, 28.6).wallX(6.5, 21.9, 28.6).wallZ(24.9, 6.5, 8.35).wallX(8.35, 21.9, 24.98).wallX(9.25, 21.9, 28.6).wallX(11.2, 21.9, 28.6).wallZ(25.3, 11.2, 13.5);
  b.wallZ(28.6, 0.45, 13.5, { open: [{ a: 12.15, b: 13.2, top: 2.2 }] }).wallX(4.2, 28.6, XM, { open: [{ a: 29.3, b: 30.2, door: 'wood' }] });
  // 복도 쪽 벽 — 사무실 유리문 (스테인리스 틀)
  b.wallX(13.5, 15.4, XE, { mat: 'wallGray', open: [{ a: 18.5, b: 20.9, top: 2.6, door: 'glass2', swing: -1 }, { a: 29.5, b: 30.6, top: 2.3, door: 'glass', swing: -1 }] });
  b.box('rug', 19.0, 0.004, 13.7, 20.4, 0.014, 14.5).box('rug', 29.5, 0.004, 13.7, 30.6, 0.014, 14.4);
  b.box('signGreen', 33.0, 2.45, 14.3, 33.05, 2.65, 15.0);

  // 계단실 · 계단
  mainStair(b);
  b.railing('x', ZN, 35.45, 35.5, { glass: false });

  // 천장 · 등
  b.ceiling('ceil', NB, 3.0).ceiling('ceil', R(15.4, 13.5, 32.9, 15.9), 3.0).ceiling('ceilPlain', SL, 3.68);
  panelLights(b, 4.4, 1, 21.6, 9.5, 3.0, 2.9, 2.8); panelLights(b, 0.8, 10, 10.4, 13.2, 3.0, 3.2, 3); panelLights(b, 22.3, 0.9, 28.3, 13.2, 3.0, 3, 2.5); panelLights(b, 29, 0.9, 36.3, 13.2, 3.0, 2.9, 3.1);
  panelLights(b, 0.8, 2, 3.7, 9.4, 3.0, 3, 2.4); panelLights(b, 11, 10, 17.5, 13.3, 3.0, 3.2, 1.7); downlights(b, 15.8, 14.1, 32.6, 15.5, 3.0, 2.3); downlights(b, 18.2, 10.2, 21.5, 13.2, 3.0, 1.8);

  // 집기
  // 사무실 칸막이 책상 — 안쪽(북쪽) 줄 5·5·5·5, 입구 쪽 줄 3·4·4·4
  [6.5, 10.8, 15.1, 19.2].forEach((x, i) => { cluster(b, x, 1.95, 2, 3); cluster(b, x, 6.35, i ? 2 : 1, 2); });
  tableSet(b, 2.2, 7.05, 3.6, 1.1, PI / 2, 5);
  tableSet(b, 5.6, 11.6, 4.6, 1.3, 0, 5); tableSet(b, 14.2, 10.8, 2.0, 0.9, 0, 2);
  desk(b, 25.2, 2.0, 0); desk(b, 25.2, 5.4, 0); tableSet(b, 25.4, 10.22, 3.6, 0.8, 0, 4);
  // 미팅룸3 — 나무 사물함 + 옷걸이 2 (옷방)
  b.near(6.5, () => { b.box('doorWood', 22.05, 0, 6.6, 22.6, 1.95, 7.05).box('steel', 22.52, 0.95, 7.05, 22.55, 1.05, 7.08); b.collide(22.3, 6.82, 22.35, 6.82, 0, 1.95, 0.24); });
  b.near(6.5, () => rack(b, 23.35, 6.88, 0, 1.2, ['navy', 'navy', 'sofaDark', 'black', 'tableCream', 'navy'])); rack(b, 24.52, 7.5, PI / 2, 1.2, ['navy', 'tableCream', 'navy', 'black', 'navy']);
  // 미팅룸4 — 키 큰 수납장 + 의자
  cabinets(b, 25.24, 7.45, PI / 2, 2, 0.84); officeChair(b, 27.2, 7.0, 0.5); officeChair(b, 27.0, 7.75, -0.25, 'black', true);
  // 탕비실 — 남쪽 벽 싱크대 · 위 찬장, 북쪽 벽 냉장고, 문 옆 정수기
  b.near(13.5, () => {
  b.box('cabinetGray', 23.0, 0.08, 12.87, 25.2, 0.84, 13.42).box('black', 23.0, 0, 12.93, 25.2, 0.08, 13.42).box('white', 22.98, 0.84, 12.83, 25.2, 0.88, 13.42);
  b.box('white', 23.0, 1.45, 13.07, 25.2, 2.2, 13.42).box('steel', 23.95, 0.88, 12.93, 24.6, 0.886, 13.3).box('frameDark', 24.0, 0.886, 12.97, 24.55, 0.888, 13.26).box('steel', 24.26, 0.88, 13.32, 24.3, 1.16, 13.36).box('steel', 24.265, 1.13, 13.12, 24.295, 1.16, 13.36);
  for (let i = 0; i <= 5; i++) { const x = 23.0 + i * 0.44; b.box('frameDark', x - 0.004, 0.1, 12.866, x + 0.004, 0.82, 12.87).box('frameDark', x - 0.004, 1.46, 13.066, x + 0.004, 2.19, 13.07); if (i < 5) { const h = x + (i % 2 ? 0.07 : 0.37); b.box('steel', h - 0.01, 0.58, 12.84, h + 0.01, 0.74, 12.86).box('steel', h - 0.01, 1.52, 13.04, h + 0.01, 1.68, 13.06); } }
  b.box('steel', 23.9, 1.2, 13.15, 24.7, 1.22, 13.4); b.collide(23.25, 13.14, 24.95, 13.14, 0, 0.9, 0.26);
  });
  b.near(11.2, () => fridge(b, 23.95, 11.63, 0));
  b.near(13.5, () => {
  b.box('white', 22.2, 0, 13.03, 22.55, 1.0, 13.4).box('wallGray', 22.24, 0.62, 13.02, 22.51, 0.85, 13.03).cyl('bottle', 22.375, 1.0, 13.215, 0.14, 0.4, 16); b.collide(22.375, 13.22, 22.375, 13.22, 0, 1.3, 0.18);
  b.box('doorWood', 22.6, 0, 12.95, 22.92, 0.82, 13.4);
  });
  for (const z of [5.9, 7.9, 9.9, 11.6]) for (const x of [30.6, 32.5, 34.4]) desk(b, x, z, 0);
  desk(b, 33, 2.2, 0); plant(b, 18.3, 10.2, 1.0); plant(b, 21.3, 10.3, 1.1); plant(b, 4.5, 9.2, 1.0); plant(b, 35.0, 13.1, 1.0);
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
  const [N0, N1] = WN, [S0, S1] = WS, XL = 2.45, XR = 7.1, ZP = S1 + 0.13;
  b.flight({ axis: 'x', x0: XR, x1: XL, z0: S0, z1: S1, ya: 0, yb: 2, n: 12, mat: 'granite', solid: true, rails: [S1 - 0.1] });
  b.box('brick', XL, 0, N0, XR, 2.0, N1);
  b.flight({ axis: 'x', x0: XL, x1: XR, z0: N0, z1: N1, ya: 2, yb: 4, n: 12, mat: 'granite', solid: true, rails: [N0 + 0.1] });
  b.box('brick', XR - 0.2, 0, N0, XR, 3.75, N1); b.collide(XR, N0, XR, N1, 0, 3.6, 0.12);
  parapet(b, XL, WC, XR, WC, 0, 2.95, 4.95, 0.2); b.collide(XL, WC, XR, WC, 0, 5, 0.1);
  parapet(b, XR, ZP, XL, ZP, 0, 0.95, 2.95); b.collide(XL, ZP, XR, ZP, 0, 3, 0.12);
  // 중간 참은 서쪽 출입문 위로 튀어나와 처마가 된다 (외부통로 사진 · 항공사진)
  b.box('white', 0.38, 1.72, 13.65, XL, 1.96, S1 + 0.28).box('granite', 0.5, 1.96, 13.65, XL, 2.0, S1); b.floor(null, R(0.5, N0, XL, S1), 2.0, { thick: 0.3 });
  b.box('brick', 2.2, 0, 13.5, XL, 1.75, ZP + 0.1); b.collide(2.4, 13.6, 2.4, ZP, 0, 1.7, 0.12);
  parapet(b, XL, ZP, 0.38, ZP, 1.96, 2.95, 2.95); b.collide(0.5, ZP, XL, ZP, 1.75, 3, 0.12);
  parapet(b, 0.52, ZP + 0.1, 0.52, 13.5, 1.96, 2.95, 2.95, 0.28); b.collide(0.52, 13.6, 0.52, ZP, 1.75, 3, 0.14);
  b.beam('steel', 0.52, 3.4, 13.7, 0.52, 3.4, ZP, 0.05).beam('steel', 0.52, 3.4, ZP, XL, 3.4, ZP, 0.05).beam('steel', XL, 3.4, ZP, XR, 1.4, ZP, 0.05);
  for (const [x, z] of [[0.52, 13.8], [0.52, 15.1], [0.52, 16.4], [0.52, ZP], [XL, ZP]]) b.beam('steel', x, 3.0, z, x, 3.4, z, 0.04);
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
  b.box('wall', 32.9, -0.3, 13.5, XE, -0.004, 15.3).box('wall', 32.9, -0.3, 15.3, 38, -0.004, ZN); b.floor('terrazzo', SL, 0.003);
  // 서쪽 발코니 (복도 끝 바깥문)
  b.box('concrete', 7.1, -0.25, 13.5, 15.4, 0, 15.95);
  b.floor('basket', R(7.1, 13.5, 15.4, 15.95), 0.002);
  b.wallX(15.85, 7.1, 15.4, { out: 1, h: 1.0, base: false });
  b.box('steel', 7.1, 1.05, 15.83, 15.4, 1.1, 15.87);

  // 바깥 벽
  b.wallX(0.45, 9.3, XM, { out: -1, h: 4, mat: 'wallCream', open: wins(10, 36, 8, 2.1, { top: 2.9 }) }).wallX(13.5, XE, XM, { out: 1, h: 4 });
  b.wallX(1.65, 0.45, 9.3, { out: -1, h: 4, mat: 'wallCream', open: wins(0.8, 9, 2, 1.6) }).wallZ(9.3, 0.45, 1.65, { out: -1, h: 4, mat: 'wallCream' });
  b.wallZ(0.45, 1.65, 13.5, { out: -1, h: 4, mat: 'wallCream' });
  for (const z of [4.6, 8.2]) relief(b, 0.3, -1, z, 0.5, 17);
  b.wallX(13.5, 0.45, 15.4, { out: 1, h: 4, mat: 'wallCream', open: wins(6.5, 15, 4, 1.5, { top: 2.9 }) });
  b.wallZ(15.4, 13.5, 15.9, { out: -1, h: 4, mat: 'wallCream', open: [{ a: 14.15, b: 15.25, top: 2.3, door: 'glass' }] });
  b.wallX(15.9, 15.4, 16.2, { out: 1, h: 4, mat: 'wallCream' });
  b.wallZ(16.2, 15.9, 21, { out: -1, h: 4, open: [W(16.5, 17.3, { sill: 1.6, top: 2.5 }), W(19.7, 20.5, { sill: 1.6, top: 2.5 })] }).wallX(21, 16.2, 24.6, { out: 1, h: 4, open: [W(17.2, 19.4, { sill: 1.8, top: 2.6 }), W(21.4, 23.6, { sill: 1.8, top: 2.6 })] });
  b.wallZ(24.6, 19.2, 21, { out: 1, h: 4 });
  b.wallX(19.2, 24.6, 32.9, { out: 1, h: 4, mat: 'wallCream', open: [{ a: 25.3, b: 32.3, sill: 0.9, top: 2.9, fill: 'glass', cols: 9, rows: 2 }] });
  b.wallZ(32.9, 19.2, 21, { out: -1, h: 4, base: false }).wallZ(32.9, 15.9, 19.2, { h: 4, mat: 'wallCream', base: -1 });
  b.wallX(21, 32.9, 38, { out: 1, h: 4, base: false, open: slit(true) });
  b.wallZ(XM, 0.45, 13.5, { out: 1, h: 4, mat: 'wallCream', open: [W(1.2, 4.4, { trim: true, top: 2.9 }), W(5.4, 8.6, { trim: true, top: 2.9 }), W(9.6, 12.8, { trim: true, top: 2.9 })] });
  b.wallZ(XE, 13.5, 15.3, { out: 1, h: 4, open: [W(13.7, 15.1, { sill: 0.9, top: 2.9, cols: 4, bars: [1.35, 2.4] })] }).wallX(15.3, XE, 38, { out: -1, h: 4 }).wallZ(38, 15.3, ZN, { out: 1, h: 4 }).wallZ(38, ZN, 21, { out: 1, h: 4, base: false, open: [tower(0, 3.6)] });
  relief(b, 38.15, 1, 17.4, 0.4, 18);

  // 강당 · 홀
  b.wallX(13.5, 15.4, XE, { mat: 'wallCream', open: [{ a: 18.4, b: 20.2, top: 2.3, door: 'brown2', swing: -1 }, { a: 27.4, b: 29.2, top: 2.3, door: 'brown2', swing: -1 }] });
  b.wallX(3.2, 0.45, 5.0, { mat: 'wallCream' }).wallZ(5.0, 1.65, 3.2, { mat: 'wallCream', open: [{ a: 2.1, b: 2.9, door: 'brown' }] });
  b.wallX(11.0, 0.45, 5.0, { mat: 'wallCream' }).wallZ(5.0, 11.0, 13.5, { mat: 'wallCream', open: [{ a: 11.7, b: 12.5, door: 'brown' }] });
  b.box('wood', 0.6, 0, 3.3, 4.6, 0.4, 10.9); b.floor(null, R(0.6, 3.3, 4.6, 10.9), 0.4, { thick: 0.4 });
  b.box('doorBrown', 3.2, 0.4, 6.6, 3.8, 1.5, 7.4); b.box('wood', 0.62, 0.4, 3.4, 0.7, 3.5, 10.8);
  b.near(7.1, () => b.beam('taegukgi', 0.72, 2.75, 7.1, 0.75, 2.75, 7.1, 1.35, 0.9));   // 무대 뒷벽 태극기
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
  b.ceiling('ceil', NB, 3.7).ceiling('ceil', R(15.4, 13.5, 32.9, 15.9), 3.0).ceiling('ceil', R(24.6, 15.9, 32.9, 19.2), 3.0).ceiling('ceil', R(16.2, 15.9, 24.6, 21), 3.0).ceiling('ceilPlain', SL, 3.68);
  panelLights(b, 1, 2, 34.6, 13.2, 3.7, 3.4, 2.8); panelLights(b, 16, 14, 32.6, 15.6, 3.0, 3.3, 2); panelLights(b, 25, 16.4, 32.6, 18.8, 3.0, 3.8, 2.4); panelLights(b, 16.6, 16.4, 24.2, 20.6, 3.0, 3.8, 2.2);

  // 강당 의자
  for (let x = 8.2; x <= 33.4; x += 2.1) for (const zc of [1.9, 3.5, 5.1, 8.7, 10.3, 11.9]) b.near(zc, () => {
    const z = zc;
    table(b, x, z, 1.8, 0.5, PI / 2, 'tableCream'); b.box('tableCream', x - 0.24, 0.25, z - 0.88, x - 0.22, 0.68, z + 0.88);
    chair(b, x + 0.5, z - 0.45, -PI / 2, 'chairRed'); chair(b, x + 0.5, z + 0.45, -PI / 2, 'chairRed');
  });
  for (let x = 9.6; x < 34.4; x += 3.1) b.box('curtain', x, 0.02, 0.62, x + 2.7, 3.0, 0.72);
  for (let x = 5.4; x < 15; x += 3.2) b.box('curtain', x, 0.02, 13.28, x + 2.8, 3.0, 13.38);
  for (const [a, c] of [[0.8, 4.6], [5.1, 8.8], [9.3, 13.2]]) b.box('curtain', XM - 0.3, 0.02, a, XM - 0.2, 3.0, c);

  b.label('강당', 20, 7.2).label('홀', 28.8, 17).label('남자화장실', 19, 17.4).label('여자화장실', 19.5, 20.1).label('계단', 35.4, 15.2).label('복도', 20, 14.7);
}

// ───────────────────────── 옥상 ─────────────────────────
function levelRoof(b) {
  b.setLevel('RF', 12); b.H = 3.0;
  for (const p of [NB, R(15.4, 13.5, 32.9, 15.9), R(16.2, 15.9, 24.6, 21), R(24.6, 15.9, 32.9, 19.2)]) b.floor('roof', p, 0);
  b.floor('roof', R(32.9, 13.5, XE, 15.3), 0); b.box('wall', 32.9, -0.3, 13.5, XE, -0.004, 15.3).box('wall', 32.9, -0.3, 15.3, 38, -0.004, ZN); b.floor('concrete', R(32.9, 15.3, 38, ZN), 0.003);
  const P = { h: 1.0, base: false };
  latticeRail(b, 'x', 0.45, 9.3, XM); latticeRail(b, 'x', 1.65, 0.45, 9.3); latticeRail(b, 'z', 9.3, 0.45, 1.65); latticeRail(b, 'z', 0.45, 1.65, 13.5); latticeRail(b, 'z', XM, 0.45, 13.4); latticeRail(b, 'x', 13.4, XE, XM); latticeRail(b, 'z', XE, 13.4, 15.15);
  b.wallX(13.5, 0.45, 15.4, { out: 1, ...P }).wallZ(15.4, 13.5, 15.9, { out: -1, ...P }).wallX(15.9, 15.4, 16.2, { out: 1, ...P }).wallZ(16.2, 15.9, 21, { out: -1, ...P });
  b.wallX(21, 16.2, 24.6, { out: 1, ...P }).wallZ(24.6, 19.2, 21, { out: 1, ...P }).wallX(19.2, 24.6, 32.9, { out: 1, ...P });
  // 계단 옥탑
  b.wallZ(32.9, 15.3, ZN, { out: -1, h: 3 }).wallZ(32.9, ZN, 21, { out: -1, h: 3, base: false, under: true }).wallX(15.3, 32.9, 38, { out: -1, h: 3, open: [{ a: 34.3, b: 35.2, door: 'brown', swing: -1 }] });
  b.wallZ(38, 15.3, ZN, { out: 1, h: 3 }).wallZ(38, ZN, 21, { out: 1, h: 3, base: false }).wallX(21, 32.9, 38, { out: 1, h: 3, base: false, open: [{ a: 35.25, b: 35.65, sill: 0, top: 1.4, fill: 'glass', cols: 1, rows: 2, block: true }] });
  b.box('concrete', 32.75, 3.0, 15.15, 38.15, 3.2, 21.15); b.poly('ceilPlain', R(32.9, 15.3, 38, 21), 2.99, { up: false });
  b.railing('x', ZN, 33.0, 35.5, { glass: false });
  panelLights(b, 34, 15.5, 37, 16.7, 3.0, 3, 2.4);
  // 옥탑 위 — X 자 철골을 두른 상자 + 덮개 + 사다리 + 통신 안테나 (옥상3 사진)
  b.box('trussLight', 33.1, 3.2, 15.5, 37.8, 4.9, 20.8).box('concrete', 32.6, 4.9, 15.0, 38.3, 5.2, 21.3);
  for (const [ax, c, a0, a1, n] of [['x', 15.42, 33.02, 37.88, 4], ['x', 20.88, 33.02, 37.88, 4], ['z', 33.02, 15.42, 20.88, 5], ['z', 37.88, 15.42, 20.88, 5]]) {
    const q = (s, y) => (ax === 'x' ? [s, y, c] : [c, y, s]), d = (a1 - a0) / n;
    for (let i = 0; i <= n; i++) b.beam('truss', ...q(a0 + d * i, 3.2), ...q(a0 + d * i, 4.9), 0.1);
    for (let i = 0; i < n; i++) { b.beam('truss', ...q(a0 + d * i, 3.25), ...q(a0 + d * (i + 1), 4.85), 0.08); b.beam('truss', ...q(a0 + d * i, 4.85), ...q(a0 + d * (i + 1), 3.25), 0.08); }
  }
  for (const x of [33.35, 33.8]) { b.box('truss', x - 0.02, 0, 14.88, x + 0.02, 6.1, 14.92); b.beam('truss', x, 6.1, 14.9, x, 6.1, 15.4, 0.04); b.beam('truss', x, 6.1, 15.4, x, 5.2, 15.4, 0.04); }
  for (let y = 0.3; y < 5.3; y += 0.3) b.box('truss', 33.35, y, 14.89, 33.8, y + 0.025, 14.915);
  for (const [dx, dz] of [[-0.15, -0.1], [0.15, -0.1], [0, 0.17]]) b.box('steel', 35.4 + dx - 0.025, 5.2, 18 + dz - 0.025, 35.4 + dx + 0.025, 9.2, 18 + dz + 0.025);
  for (let y = 5.5; y < 9.1; y += 0.4) { b.beam('steel', 35.25, y, 17.9, 35.55, y + 0.2, 17.9, 0.02); b.beam('steel', 35.55, y, 17.9, 35.4, y + 0.2, 18.17, 0.02); b.beam('steel', 35.4, y, 18.17, 35.25, y + 0.2, 17.9, 0.02); }
  b.cyl('steel', 35.4, 9.2, 18, 0.02, 1.4, 6);
  for (let i = 0; i < 6; i++) { const t = (i * PI) / 3; b.beam('white', 35.4 + 0.42 * Math.cos(t), 8.0, 18 + 0.42 * Math.sin(t), 35.4 + 0.62 * Math.cos(t), 9.5, 18 + 0.62 * Math.sin(t), 0.22, 0.1); }
  for (const [x, z] of [[33.4, 16], [37.6, 16], [35.4, 20.6]]) b.beam('steel', 35.4, 7.4, 18, x, 5.2, z, 0.015);
  // 조립식 판넬 창고 둘 — 옥탑 서쪽에 붙은 것(서쪽 문) · 남쪽으로 튀어나온 자리의 큰 것(북쪽 양문 + 창). 닫힌 모습
  b.box('sandwich', 26.5, 0, 15.85, 32.72, 2.55, 18.85).box('wallGray', 26.35, 2.55, 15.72, 32.74, 2.66, 18.95);
  b.near(16.9, () => b.box('white', 26.46, 0.05, 16.6, 26.5, 2.05, 17.5).box('steel', 26.43, 1.0, 16.68, 26.46, 1.04, 16.82)); b.box('white', 26.42, 0, 15.78, 26.5, 2.55, 15.85);
  b.collide(26.6, 15.95, 32.6, 15.95, 0, 2.6, 0.1); b.collide(26.6, 15.95, 26.6, 18.75, 0, 2.6, 0.1); b.collide(26.6, 18.75, 32.6, 18.75, 0, 2.6, 0.1);
  const H0 = [17.2, 24.1, 17.0, 20.35];
  b.slopeWall('sandwich', H0[0], H0[2], H0[1], H0[2], 0, 3.5, 2.6, 0.1).slopeWall('sandwich', H0[0], H0[3], H0[1], H0[3], 0, 3.5, 2.6, 0.1);
  b.box('sandwich', H0[0] - 0.05, 0, H0[2], H0[0] + 0.05, 3.5, H0[3]).box('sandwich', H0[1] - 0.05, 0, H0[2], H0[1] + 0.05, 2.6, H0[3]);
  b.beam('wallGray', H0[0] - 0.35, 3.6, (H0[2] + H0[3]) / 2, H0[1] + 0.35, 2.61, (H0[2] + H0[3]) / 2, 5.2, 0.12);
  b.near(H0[2], () => {
  b.box('doorSteel', 20.1, 0.04, 16.9, 22.05, 2.1, 16.95).box('frameDark', 21.07, 0.04, 16.89, 21.085, 2.1, 16.9).box('steel', 20.98, 0.95, 16.87, 21.01, 1.2, 16.9);
  b.box('white', 22.65, 0.95, 16.9, 23.7, 1.8, 16.95).box('dark', 22.72, 1.02, 16.89, 23.16, 1.73, 16.9).box('dark', 23.2, 1.02, 16.89, 23.63, 1.73, 16.9);
  });
  b.collide(H0[0], H0[2], H0[1], H0[2], 0, 2.6, 0.08); b.collide(H0[0], H0[3], H0[1], H0[3], 0, 2.6, 0.08); b.collide(H0[0], H0[2], H0[0], H0[3], 0, 2.6, 0.08); b.collide(H0[1], H0[2], H0[1], H0[3], 0, 2.6, 0.08);
  // 태양광
  solarArray(b, 2, 13, 3.4, 8.8); solarArray(b, 15.6, 26.6, 1.7, 7.1); solarArray(b, 28.4, 35.4, 1.7, 7.1);
  b.label('옥상', 24, 11).label('태양광', 21, 8.2).label('계단', 35.4, 15.2).label('창고', 20.8, 15.2);
}

// ───────────────────────── 둘레 (배경) — 여기는 늘리기 전 좌표가 아니라 실제 좌표다 ─────────────────────────
function bareTree(b, x, z, s = 1) {
  b.cyl('trunk', x, 0, z, 0.09 * s, 1.3 * s, 7, 0.07 * s);
  for (let i = 0; i < 7; i++) {
    const t = i * 2.4, r = (0.7 + (i % 3) * 0.25) * s, y = (1.0 + i * 0.09) * s, hx = x + Math.cos(t) * r, hz = z + Math.sin(t) * r, hy = y + (1.5 + (i % 2) * 0.5) * s;
    b.beam('trunk', x, y, z, hx, hy, hz, 0.05 * s);
    for (const k of [-0.5, 0.5]) b.beam('trunk', (x + hx) / 2, (y + hy) / 2, (z + hz) / 2, hx + Math.cos(t + k) * 0.6 * s, hy + 0.7 * s, hz + Math.sin(t + k) * 0.6 * s, 0.025 * s);
  }
  b.collide(x, z, x, z, 0, 1.5, 0.12);
}
function shrub(b, x, z, r = 0.6) { b.ball('hedge', x, r * 0.72, z, r, 0.8); b.collide(x, z, x, z, 0, r * 1.3, r * 0.7); }
function site(b) {
  b.setLevel('site', GY);
  b.raw(() => {
    // 동쪽 이웃 건물 (붉은 벽돌 2층) — 흰 창틀 · 붉은 모서리 판 · 배관
    const X0 = 45.5, ZS1 = 9.4, H = 7.6;
    b.box('brick', X0, 0, -16, 76, H, ZS1).box('granite', X0 - 0.1, H, -16.1, 76.1, H + 0.18, ZS1 + 0.1); b.collide(X0 + 0.3, ZS1 - 0.3, 76, ZS1 - 0.3, 0, H, 0.3); b.collide(X0 + 0.3, -16, X0 + 0.3, ZS1 - 0.3, 0, H, 0.3);
    for (const [y0, y1] of [[0.75, 2.0], [4.3, 5.9]]) {
      for (let x = X0 + 2.4; x < 75; x += 3.4) { b.box('dark', x, y0, ZS1, x + 2.1, y1, ZS1 + 0.03).box('blind', x + 0.08, y0 + 0.08, ZS1 + 0.03, x + 1.0, y1 - 0.08, ZS1 + 0.04).box('blind', x + 1.1, y0 + 0.08, ZS1 + 0.03, x + 2.02, y1 - 0.08, ZS1 + 0.04).box('white', x - 0.1, y1, ZS1, x + 2.2, y1 + 0.16, ZS1 + 0.1).box('white', x - 0.1, y0 - 0.12, ZS1, x + 2.2, y0, ZS1 + 0.1); }
      for (const z of [-11, -5, 1, 5.6]) b.box('dark', X0 - 0.03, y0, z, X0, y1, z + 1.8).box('blind', X0 - 0.04, y0 + 0.08, z + 0.08, X0 - 0.03, y1 - 0.08, z + 1.72).box('white', X0 - 0.1, y1, z - 0.1, X0, y1 + 0.14, z + 1.9);
    }
    b.box('redPanel', X0 - 0.04, 0, ZS1 - 0.9, X0, H, ZS1 + 0.04).box('redPanel', X0 - 0.04, 0, ZS1, X0 + 0.9, H, ZS1 + 0.04);
    b.pipe('white', X0 + 0.45, 0, ZS1 + 0.12, X0 + 0.45, H - 0.8, ZS1 + 0.12, 0.06).pipe('black', X0 - 0.12, 0, ZS1 - 0.5, X0 - 0.12, H + 0.3, ZS1 - 0.5, 0.09).pipe('steel', X0 - 0.15, 2.6, 4.6, X0 - 0.15, H + 0.4, 4.6, 0.11);
    outdoorUnit(b, 44.9, 6.4, -PI / 2, 1.3, 1.7, 0.8);
    // 구름다리 앞 화단 — 잔디 · 둥근 관목 · 겨울나무, 국기 게양대
    b.poly('lawn', R(46.4, 9.6, 72, 21.4), 0.012).poly('lawn', R(43.9, 17.0, 46.4, 21.4), 0.012).poly('paverRed', R(44.9, 11.2, 46.4, 17.0), 0.014).poly('paverRed', R(46.4, 11.2, 72, 12.5), 0.016);
    b.box('dark', 43.9, 0, 21.4, 72, 0.14, 21.6).box('dark', 72, 0, 9.6, 72.2, 0.14, 21.6);
    for (let i = 0; i < 12; i++) shrub(b, 47.4 + i * 1.75, 10.5 + (i % 2) * 0.25, 0.58 + (i % 3) * 0.08);
    for (const [x, z, r] of [[48.2, 14.1, 0.6], [50.1, 15.2, 0.5], [45.2, 18.3, 0.7], [47.0, 20.0, 0.75], [49.6, 20.4, 0.6], [53.5, 19.6, 0.8], [58.5, 20.0, 0.7], [62.5, 18.5, 0.65], [66.5, 20.1, 0.75], [56.0, 14.0, 0.55], [60.5, 14.5, 0.6], [65.0, 14.0, 0.6]]) shrub(b, x, z, r);
    bareTree(b, 52.2, 16.8, 1.25); bareTree(b, 57.2, 17.2, 1.0); bareTree(b, 63.4, 16.4, 1.1); bareTree(b, 69.5, 17.5, 0.95);
    b.box('granite', 48.5, 0, 22.3, 53.2, 0.5, 23.5); b.collide(49.1, 22.9, 52.6, 22.9, 0, 0.5, 0.6);
    for (let i = 0; i < 4; i++) b.cyl('steel', 49.2 + i * 1.1, 0.5, 22.9, 0.1, 1.5, 12).cyl('steel', 49.2 + i * 1.1, 2.0, 22.9, 0.06, 7.5, 12, 0.035);
    // 주차장 노란 선 · 흰 선
    b.box('yellow', 47.5, -0.019, 24.6, 82, -0.016, 24.75).box('yellow', 47.5, -0.019, 37.0, 82, -0.016, 37.15);
    for (let x = 50; x < 80; x += 2.6) b.box('white', x, -0.019, 24.75, x + 0.1, -0.017, 29.4);
    // 북쪽 큰 공장 (가로 골 철판) — 통로와 서쪽 마당에서 올려다보인다
    b.box('metal', -15, 0, -44, 40, 14, -13).box('wallGray', -15.1, 14, -44.1, 40.1, 14.25, -12.9);
    for (const [x, y] of [[-11, 3.2], [-11, 10.4], [4, 3.2], [4, 10.4], [20, 10.4], [32, 10.4]]) b.box('frameDark', x, y, -13, x + 3.4, y + 0.8, -12.97);
    for (const z of [-38, -28, -19]) b.box('frameDark', -15.03, 3.2, z, -15, 4.0, z + 3.4).box('frameDark', -15.03, 10.4, z, -15, 11.2, z + 3.4);
    // 서쪽 — 파란 박공지붕 공장 둘 + 굴뚝 있는 플랜트
    for (const z0 of [12, 32]) {
      const z1 = z0 + 19, zm = (z0 + z1) / 2;
      b.box('far', -66, 0, z0, -36, 7, z1).slopeWall('far', -36.1, z0, -36.1, zm, 7, 7, 10, 0.2).slopeWall('far', -36.1, zm, -36.1, z1, 7, 10, 7, 0.2);
      b.beam('farRoof', -51, 7.05, z0 - 0.4, -51, 10.15, zm, 31, 0.2).beam('farRoof', -51, 10.15, zm, -51, 7.05, z1 + 0.4, 31, 0.2);
      b.box('farBlue', -36, 0, z0 + 3, -35.9, 3, z0 + 6); for (const y of [3.6, 5.4]) b.box('frameDark', -36, y, z0 + 1, -35.95, y + 0.7, z1 - 1);
    }
    b.box('far', -104, 0, -6, -82, 12, 8).box('metal', -98, 0, 9, -84, 18, 20);
    for (const [x, z, h, r] of [[-80, 2, 27, 1.5], [-88, 22, 24, 1.9], [-93, 4, 22, 1.2]]) b.cyl('granite', x, 0, z, r, h, 16, r * 0.9).cyl('truss', x, h - 1.4, z, r * 0.96, 0.5, 16);
    for (let i = 0; i < 4; i++) b.box('truss', -82, 6 + i * 5, 10, -81.6, 6.3 + i * 5, 24).box('truss', -82, 0, 10 + i * 4.6, -81.7, 23, 10.3 + i * 4.6);
    // 남쪽 — 둥근 지붕 창고와 긴 공장, 동쪽 — 흰 공장
    b.box('far', -26, 0, 50, 10, 5, 66).box('farBlue', 2, 0, 49.9, 5, 3.4, 50); b.geo('metal', new THREE.CylinderGeometry(8.6, 8.6, 36.4, 28, 1, false, -0.95, 1.9), new THREE.Matrix4().makeRotationZ(PI / 2).premultiply(new THREE.Matrix4().makeTranslation(-8, -0.1, 58)));
    b.box('far', 16, 0, 52, 62, 8, 74).box('farBlue', 32, 0, 51.9, 36, 6, 52);
    b.box('far', 100, 0, -40, 126, 12, 34).box('metal', 92, 0, -46, 108, 17, -20);
    for (const y of [4.2, 8.6]) for (let z = -18; z < 32; z += 5) b.box('farBlue', 99.95, y, z, 100, y + 1.1, z + 3.2);
    for (const [x, z] of [[18, 34.5], [26, 34.5], [34, 34.5], [8, 34.5], [42, 34.5]]) { b.cyl('trunk', x, 0, z, 0.16, 2.4, 8); b.ball('plant', x, 3.6, z, 1.7, 1.1); b.collide(x, z, x, z, 0, 2.4, 0.2); }
    b.box('white', 19.5, -0.019, 38, 20, -0.018, 41).box('white', 23.5, -0.019, 38, 24, -0.018, 41).box('white', 27.5, -0.019, 38, 28, -0.018, 41);
  });
}

export function buildBokji(b) {
  b.setPlanMap(X, Z);
  site(b); levelB1(b); level1(b); level2(b); level3(b); levelRoof(b);
  const model = {
    name: '복지관',
    levels: [
      { id: 'B1', name: '지하 1층', y: -4, order: -1 },
      { id: '1F', name: '1층', y: 0, order: 1 },
      { id: '2F', name: '2층', y: 4, order: 2 },
      { id: '3F', name: '3층', y: 8, order: 3 },
      { id: 'RF', name: '옥상', y: 12, order: 4 },
    ],
    center: [X(19), 0, Z(9.8)],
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
      { name: '옥상', x: 26.5, z: 10.5, y: 12, yaw: -2.1 },
      { name: '지하 바깥 계단 위', x: 40, z: 25, y: GY, yaw: 0 },
      { name: '지하 식당 앞 통로', x: 40.6, z: 14.6, y: -4, yaw: 0.35 },
      { name: '1층 구름다리', x: 38.6, z: 14.4, y: 0, yaw: -PI / 2 },
      { name: '1층 노동조합 쪽 바깥', x: -6.5, z: 24, y: GY, yaw: -0.75 },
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
        py < 380 ? pl([[5, 9.5], [127, 14], [648, 32.9], [740, XW], [895, XO]])(px) : pl([[5, 9.5], [127, 14], [648, 32.9], [830, 38], [895, XO]])(px),
        pl([[5, ZO], [82, 0.45], [380, 15.3], [462, 17.5], [565, 21]])(py),
      ],
      1: (px, py) => [px * 0.03, py * 0.03],
      2: (px, py) => {
        if (py > 325) return [pl([[60, 2.3], [410, 15.4], [870, 32.9], [1005, 38]])(px), pl([[325, 13.5], [395, 15.9], [520, 21], [565, SE]])(py)];
        if (px < 100 && py < 232) return [pl([[12, 0.45], [100, 4.0]])(px), pl([[15, 1.65], [50, 2.9], [90, 4.4], [145, 6.4], [232, 9.7]])(py)];
        return [pl([[12, 0.45], [100, 4.0], [283, 10.7], [475, 17.8], [587, 21.9], [675, 25.3], [763, 28.6], [955, XM]])(px), pl([[15, 0.45], [85, 4.2], [150, 6.5], [202, 8.35], [219, 9.25], [275, 11.2], [325, 13.5]])(py)];
      },
      3: (px, py) => {
        if (py <= 365) return [pl([[10, 0.45], [185, 5.0], [525, 18.4], [580, 20.2], [815, 27.4], [870, 29.2], [1028, XM]])(px), pl([[12, 0.45], [88, 3.2], [290, 11.0], [365, 13.5]])(py)];
        if (px >= 965) return [pl([[965, 32.9], [1130, 38]])(px), pl([[437, 13.5], [500, ZN], [635, ZS], [683, 21]])(py)];
        if (px < 375) return [pl([[10, 2.45], [80, 4.6], [245, 8.8], [375, 15.4]])(px), pl([[365, 13.5], [455, WN[1]], [460, WS[0]], [540, WS[1]], [633, 21], [727, SE]])(py)];
        const z = pl([[365, 13.5], [455, 15.9], [555, 18.1], [605, 19.2], [678, 21], [727, SE]])(py);
        if (py >= 455) return [pl([[375, 16.2], [565, 21.3], [625, 22.9], [690, 24.6], [965, 32.9]])(px), z];
        // 복도: 북쪽 벽(강당 문)과 남쪽 벽(화장실) 기준이 달라 깊이에 따라 섞는다
        const t = (py - 365) / 90;
        return [pl([[375, 15.4], [525, 18.4], [580, 20.2], [815, 27.4], [870, 29.2], [965, 32.9]])(px) * (1 - t) + pl([[375, 15.4], [690, 24.6], [965, 32.9]])(px) * t, z];
      },
    },
  };
  // 도면 좌표와 장소도 건물과 같은 변환을 태운다 → 설비가 같은 방 같은 벽 옆에 남는다
  for (const [k, f] of Object.entries(model.planPx)) model.planPx[k] = (px, py) => { const [x, z] = f(px, py); return [X(x), Z(z)]; };
  for (const p of [model.spawn, ...model.spots]) { p.x = X(p.x); p.z = Z(p.z); }
  return model;
}
