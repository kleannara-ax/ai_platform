/* =========================================================================
 * 복지관 실사 3D 모델 (b3d/bokji.js)
 *
 * 평면도는 방 배치를 참고만 하고, 현장 사진을 보고 실제 치수(m)로 직접 조립했다.
 *   X = 동쪽 +, Z = 남쪽 +. 1층 평면도 1px ≈ 0.03 m (건물 약 38 × 21 m), 층고 4 m.
 *   지하 1층(-4) · 1층(0) · 2층(4) · 3층(8) · 옥상(12)
 *   - 1층 남쪽 출입구 로비는 2층까지 뚫린 높은 공간(유리 커튼월), 2층 복도가 난간 너머로 내려다본다.
 *   - 주 계단실은 남동쪽 (X 32.9~38, Z 15.3~21), 지하~옥상을 U자로 잇는다. 지하 동쪽 바깥 계단은 지상으로 나간다.
 * ========================================================================= */
import { R } from './kit.js?v=20261214e';

const PI = Math.PI;
const ZO = -3.65, XO = 42.1;                    // 지하 실외 통로 바깥 옹벽 (북쪽 Z · 동쪽 X) — 통로 폭 약 4 m
const WN = [13.65, 17.05], WC = 17.15, WS = [17.25, 20.7];   // 2~3층 바깥 계단(서쪽): 북쪽 줄 · 가운데 벽 · 남쪽 줄 (한 줄 약 3.4 m)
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
  b.floor('concrete', R(9.5, ZO, XO, 0.45), 0).floor('concrete', R(38, 0.45, XO, 21), 0);
  // 건물 바깥 벽 (통로 쪽은 땅 높이까지 콘크리트)
  const outer = { out: 1, outMat: 'concrete', h: 4 };
  b.wallX(0.45, 9.5, 38.15, { ...outer, out: -1, open: [{ a: 11.2, b: 12.2, door: 'steel' }, { a: 17.0, b: 18.8, door: 'wood2' }] });
  b.wallZ(38, 0.45, 15.3, { ...outer, open: [{ a: 12.8, b: 14.6, door: 'wood2' }] });
  b.wallZ(9.5, 0.45, 21).wallX(21, 9.5, 32.9).wallX(21, 32.9, 38, { h: 4 }).wallZ(38, 15.3, 21, { ...outer });
  // 통로 바깥쪽 옹벽
  b.wallX(ZO, 9.42, XO + 0.08, { h: 4, mat: 'concrete', base: false }).wallZ(XO, ZO, 15.3, { h: 4, mat: 'concrete', base: false }).wallZ(9.5, ZO, 0.3, { h: 4, mat: 'concrete', base: false });
  // 주방 · 식당
  b.wallZ(14, 0.6, 21, { open: [{ a: 6.5, b: 13.5, sill: 1.0, top: 2.2, block: true }, { a: 15.6, b: 16.6, door: 'steel', swing: -1 }] });
  b.wallX(17.5, 9.5, 14, { open: [{ a: 11.2, b: 12.1, door: 'wood' }] });
  // 계단실 (실내) — 문은 식당 쪽 하나. 동쪽 줄 밑은 벽으로 막힌 작은 방
  b.wallZ(32.9, 15.3, 21, { h: 4, open: [{ a: 15.55, b: 16.65, door: 'steel', swing: -1 }] });
  b.wallX(15.3, 32.9, 38, { h: 4 });
  b.wallX(ZN, 35.45, 38, { open: [{ a: 36.4, b: 37.2 }] }).wallZ(35.45, ZN, ZS, { t: 0.1 }).wallX(ZS, 35.45, 38, { h: 1.8 });
  mainStair(b);
  // 바깥 계단 (지상으로) — 동쪽 통로 끝에서 남쪽으로 오른다
  b.flight({ x0: 38.2, x1: XO - 0.15, z0: 15.35, z1: 22.05, ya: 0, yb: 4, n: 24, mat: 'concrete', solid: true, rails: [38.3, XO - 0.25] });
  b.wallZ(XO, 15.3, 22.15, { h: 4, mat: 'concrete', base: false }).wallZ(38.1, 21, 22.15, { h: 4, mat: 'concrete', t: 0.2, base: false });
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
  b.floor('asphalt', R(-45, -35, 95, 75), -0.03, { holes: [pit, stairHole], walk: false });
  b.floor(null, R(-45, -35, 95, 75), 0, { holes: [pit, stairHole] });
  b.poly('paverRed', R(14, 21.16, 38, 31), -0.02).poly('paver', R(-6, 21.16, 14, 31), -0.02).poly('paver', R(XO + 0.1, 10, 47, 31), -0.02).poly('paver', R(38.16, 22.06, XO + 0.1, 31), -0.02);
  b.poly('grass', R(-6, 31, 46, 34), -0.02).poly('grass', R(-8, -6, 46, ZO - 0.08), -0.02);
  b.railing('z', XO - 0.02, ZO, 22.05, { glass: false }).railing('x', ZO, 9.5, XO - 0.02, { glass: false }).railing('z', 9.5, ZO, 0.3, { glass: false }).railing('z', 38.12, 21.2, 22.05, { glass: false });

  // 바닥 마감
  b.poly('terrazzo', F1, 0, { holes: [stairHole] });
  b.poly('tileWhite', R(9.85, 0.6, 28.8, 13.42), 0.004).poly('woodLight', R(28.9, 8.7, 37.85, 13.42), 0.004).poly('tileGray', R(29.0, 0.6, 37.85, 8.5), 0.004);
  b.poly('carpet', R(0.6, 1.8, 9.65, 13.4), 0.004).poly('tileSmall', R(2.45, 17.05, 9.37, 20.85), 0.004).poly('tileSmall', R(9.53, 15.55, 16.1, 20.85), 0.004);

  // 바깥 벽 (벽돌)
  b.wallX(0.45, 9.3, 38, { out: -1, h: 4, open: [W(10.6, 15.0), W(16.8, 21.6), W(23.4, 28.0), W(30, 33), W(34, 37)] });
  b.wallX(1.65, 0.45, 9.3, { out: -1, h: 4, open: [W(2, 7.6)] }).wallZ(9.3, 0.45, 1.65, { out: -1, h: 4 });
  b.wallZ(0.45, 1.65, 13.5, { out: -1, h: 4, open: [W(2.6, 4.6), W(6.6, 12.4, { cols: 4 })] });
  b.wallX(13.5, 0.45, 2.3, { out: 1, h: 4 });
  b.wallZ(2.3, 13.5, 21, { out: -1, h: 4, open: [{ a: 13.85, b: 15.15, top: 2.3, door: 'glass2' }, W(17.6, 20.2, { sill: 1.8, top: 2.6 })] });
  b.wallX(21, 2.3, 16.2, { out: 1, h: 4, open: [W(3.6, 8, { sill: 1.8, top: 2.6 }), W(10.6, 15, { sill: 1.8, top: 2.6 })] });
  b.wallX(21, 16.2, 24.6, { out: 1, h: 8, open: [{ a: 18.4, b: 22.8, sill: 4.7, top: 6.9, fill: 'glass', cols: 3, rows: 2 }] });
  b.wallZ(24.6, 19.35, 21, { out: 1, h: 8 });
  b.box('brickWhite', 24.25, 0, 18.85, 24.95, 7.7, 19.55); b.collide(24.6, 19.2, 24.6, 19.2, 0, 7.7, 0.38);
  b.wallZ(32.9, 19.2, 21, { out: -1, h: 4 });
  b.wallX(21, 32.9, 38, { out: 1, h: 4, open: slit(false) });
  b.wallZ(38, 0.45, 21, { out: 1, h: 4, open: [W(2, 7.4, { cols: 4 }), W(9.6, 12.6), W(13.9, 15.0)] });
  // 출입구 — 유리문(자동문) + 위쪽 검은 띠
  b.glassX(19.2, 24.95, 32.9, { h: 2.6, every: 1.33, frame: 'steel', band: [0.95, 0.22], open: [{ a: 26.3, b: 28.2, top: 2.4, door: 'slide' }, { a: 29.7, b: 31.6, top: 2.4, door: 'slide' }] });
  b.box('dark', 24.6, 2.6, 19.04, 32.9, 3.4, 19.36);
  b.box('rug', 26.4, 0.003, 18.2, 28.1, 0.012, 19.0).box('rug', 29.8, 0.003, 18.2, 31.5, 0.012, 19.0);

  // 서쪽 동 (위원장실 · 노동조합 사무실)
  b.wallX(5.4, 0.45, 9.75);
  b.wallZ(9.75, 1.65, 13.5, { open: [{ a: 3.9, b: 4.8, door: 'wood', swing: -1 }, { a: 8.2, b: 9.2, door: 'wood', swing: -1 }] });
  b.wallX(13.5, 2.3, 9.75, { open: [{ a: 3.2, b: 4.1, door: 'wood', swing: -1 }] });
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
  b.wallX(15.45, 9.45, 16.2, { open: [{ a: 10.9, b: 11.8, door: 'wood' }] });
  b.wallZ(9.45, 15.45, 21);
  b.wallX(16.95, 2.3, 9.45, { open: [{ a: 6.6, b: 7.5, door: 'wood' }] });
  b.wallZ(5.4, 13.5, 15.45).wallZ(7.95, 13.5, 15.45).wallX(15.45, 5.4, 7.95, { open: [{ a: 6.2, b: 7.1, door: 'wood', swing: -1 }] });
  for (let i = 0; i < 4; i++) { b.box('white', 9.6 + i * 1.1, 0, 20.0, 9.65 + i * 1.1, 2.0, 20.85); b.box('white', 3.0 + i * 1.1, 0, 20.0, 3.05 + i * 1.1, 2.0, 20.85); }
  b.box('white', 12.5, 0.75, 15.6, 15.8, 0.9, 16.1).box('white', 2.6, 0.75, 17.1, 5.6, 0.9, 17.6);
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
  for (const x of [2.4, 5.0, 7.6]) for (const z of [7.2, 10.2]) desk(b, x, z, 0);
  plant(b, 9.0, 12.8, 1.0);

  b.label('출입구 로비', 28.7, 16.8).label('라운지', 20.5, 11.2).label('깨끗한나라 매장', 34, 12.4).label('E-mart24', 33.5, 7.2).label('회의실', 12.9, 2.5).label('사무실', 19.2, 2.5).label('회의실', 25.7, 2.5)
    .label('위원장실', 5, 4.3).label('노동조합 사무실', 5, 11.8).label('남자화장실', 12.8, 17.5).label('여자화장실', 6, 18.6).label('계단', 35.4, 16.1);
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
  b.wallX(2.9, 0.45, 4.0).wallX(4.4, 0.45, 4.0).wallX(6.4, 0.45, 4.0);
  b.wallX(9.7, 0.45, 17.8, { open: [{ a: 9.2, b: 10.2, door: 'wood', swing: -1 }, { a: 15.6, b: 16.5, door: 'wood', swing: -1 }] });
  b.wallZ(10.7, 9.7, 13.5).wallX(12.0, 10.7, 17.8).wallZ(17.8, 9.7, 13.5, { open: [{ a: 12.4, b: 13.2, door: 'wood' }] });
  b.wallZ(21.9, 0.45, 13.5, { open: [{ a: 2.9, b: 3.8, door: 'wood' }, { a: 5.3, b: 6.2, door: 'wood' }, { a: 7.4, b: 8.3, door: 'wood' }, { a: 9.6, b: 10.5, door: 'wood' }, { a: 11.8, b: 12.7, door: 'wood' }] });
  b.wallX(4.2, 21.9, 28.6).wallX(6.8, 21.9, 28.6).wallZ(24.9, 6.8, 9.1, { open: [{ a: 7.5, b: 8.4, door: 'wood' }] }).wallX(9.1, 21.9, 28.6).wallX(11.2, 21.9, 28.6).wallZ(25.3, 11.2, 13.5);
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
  for (const z of [3.2, 5.6, 8.0]) for (let x = 5.6; x <= 20.4; x += 1.85) desk(b, x, z, (Math.round(x * 10) % 2) ? 0 : PI);
  tableSet(b, 5.6, 11.6, 4.6, 1.3, 0, 5); tableSet(b, 14.2, 10.8, 2.0, 0.9, 0, 2);
  desk(b, 25.2, 2.0, 0); desk(b, 25.2, 5.4, 0); tableSet(b, 23.4, 7.9, 1.4, 0.8, 0, 2); tableSet(b, 26.8, 8.0, 1.6, 0.8, 0, 2); tableSet(b, 25.2, 10.15, 3.6, 1.0, 0, 4);
  b.box('white', 22.1, 0, 11.4, 22.7, 0.9, 13.3).box('steel', 22.1, 0.9, 12.2, 22.6, 0.92, 12.9);
  for (const z of [6.2, 8.6, 11.0]) for (const x of [30.2, 32.1, 34.0, 35.9]) desk(b, x, z, 0);
  desk(b, 33, 2.2, 0); plant(b, 18.3, 10.2, 1.0); plant(b, 21.3, 10.3, 1.1); plant(b, 4.5, 9.2, 1.0); plant(b, 37.3, 13.0, 1.0);
  b.box('wallGray', 0.6, 0, 1.8, 1.2, 2.0, 2.75).box('wallGray', 1.4, 0, 1.8, 2.0, 2.0, 2.75);

  b.label('사무실', 12.5, 6.6).label('서버실', 2.2, 2.3).label('지원담당', 2.2, 3.7).label('미팅룸2', 2.2, 5.4).label('품질센터장', 2.2, 8).label('대회의실', 5.6, 12.6).label('임원실', 14.2, 11.5).label('자료실', 14.2, 12.8)
    .label('공장장', 25.2, 3).label('임원실', 25.2, 6).label('미팅룸3', 23.4, 8.6).label('미팅룸4', 26.8, 8.6).label('중회의실', 25.2, 10.8).label('탕비실', 23.6, 12.6).label('KNE', 33.3, 9).label('복도', 24, 14.7).label('계단', 35.4, 15.2).label('테라스', 9, 19);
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
  for (const x of [9.1, 12.2]) { b.box('brick', x, -4, 21.15, x + 0.45, -0.3, ZE); b.collide(x + 0.22, 21.3, x + 0.22, SE, -4, -0.3, 0.26); }
  b.wallX(SE, 9.1, 15.6, { out: 1, h: 1.0, base: false }).wallZ(9.25, 21.15, ZE, { out: -1, h: 1.0, base: false });
  b.flight({ axis: 'x', x0: 24.4, x1: 15.6, z0: 21.15, z1: SE - 0.15, ya: -4, yb: 0, n: 24, mat: 'granite', solid: true, rails: [21.27] });
  parapet(b, 24.4, SE, 15.6, SE, -4, -3.05, 0.95, 0.3); b.collide(15.6, SE, 24.4, SE, -4, 1.0, 0.16);
  b.collide(15.6, 21.2, 15.6, SE, -4, -0.5, 0.12);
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
  b.wallX(0.45, 9.3, 38, { out: -1, ...P }).wallX(1.65, 0.45, 9.3, { out: -1, ...P }).wallZ(9.3, 0.45, 1.65, { out: -1, ...P }).wallZ(0.45, 1.65, 13.5, { out: -1, ...P });
  b.wallX(13.5, 0.45, 15.4, { out: 1, ...P }).wallZ(15.4, 13.5, 15.9, { out: -1, ...P }).wallX(15.9, 15.4, 16.2, { out: 1, ...P }).wallZ(16.2, 15.9, 21, { out: -1, ...P });
  b.wallX(21, 16.2, 24.6, { out: 1, ...P }).wallZ(24.6, 19.2, 21, { out: 1, ...P }).wallX(19.2, 24.6, 32.9, { out: 1, ...P }).wallZ(38, 0.45, 13.5, { out: 1, ...P });
  // 계단 옥탑
  b.wallZ(32.9, 13.5, 21, { out: -1, h: 3, open: [{ a: 14.0, b: 15.0, door: 'steel', swing: -1 }] }).wallX(13.5, 32.9, 38, { out: -1, h: 3 });
  b.wallZ(38, 13.5, 21, { out: 1, h: 3 }).wallX(21, 32.9, 38, { out: 1, h: 3, open: [{ a: 35.25, b: 35.65, sill: 0, top: 1.4, fill: 'glass', cols: 1, rows: 2, block: true }] });
  b.box('concrete', 32.75, 3.0, 13.35, 38.15, 3.2, 21.15);
  b.railing('x', ZN, 33.0, 35.5, { glass: false });
  panelLights(b, 34, 14, 37, 16.4, 3.0, 3, 2.4);
  // 옥상 설비
  for (const [x, z] of [[6, 5], [6, 8], [14, 4], [22, 4], [22, 9], [29, 5]]) { b.box('far', x, 0.1, z, x + 1.6, 1.3, z + 1.0); b.box('wallGray', x + 0.1, 0.3, z + 1.0, x + 1.5, 1.2, z + 1.02); b.collide(x + 0.5, z + 0.5, x + 1.1, z + 0.5, 0, 1.3, 0.5); }
  b.label('옥상', 20, 7);
}

// ───────────────────────── 둘레 (배경) ─────────────────────────
function site(b) {
  b.setLevel('site', 0);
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
      { name: '1층 출입구 밖', x: 27.3, z: 25, y: 0, yaw: 0 },
      { name: '1층 라운지', x: 17, z: 11.5, y: 0, yaw: -0.9 },
      { name: '1층 매장', x: 31.5, z: 12.6, y: 0, yaw: -0.5 },
      { name: '1층 계단 앞', x: 31.5, z: 16.1, y: 0, yaw: -PI / 2 },
      { name: '2층 복도 (로비 위)', x: 30.5, z: 14.7, y: 4, yaw: PI / 2 },
      { name: '2층 사무실', x: 19.7, z: 11.5, y: 4, yaw: 0.6 },
      { name: '3층 홀', x: 31, z: 15.5, y: 8, yaw: 1.2 },
      { name: '3층 강당', x: 30, z: 10, y: 8, yaw: 1.3 },
      { name: '지하 식당', x: 31, z: 14, y: -4, yaw: 1.0 },
      { name: '옥상', x: 30, z: 14.5, y: 12, yaw: 0.8 },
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
        return [pl([[12, 0.45], [100, 4.0], [283, 10.7], [475, 17.8], [587, 21.9], [675, 25.3], [763, 28.6], [955, 38]])(px), pl([[15, 0.45], [85, 4.2], [150, 6.8], [215, 9.1], [275, 11.2], [325, 13.5]])(py)];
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
