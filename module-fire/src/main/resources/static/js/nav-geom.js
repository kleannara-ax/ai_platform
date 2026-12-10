/* =========================================================================
 * 길 안내 모델 공용 계산 (편집기·3D 화면이 같이 쓴다) — window.NavGeom
 *
 * 좌표계
 *   - 평면도 %:  x(0~100, 오른쪽 +), y(0~100, 아래쪽 +)   ← 소화기 좌표와 같다
 *   - 층 m:      X = 위치X + (x/100 - 0.5) * 가로(m),  Z = 위치Z + (y/100 - 0.5) * 세로(m)
 *                (위치 = 건물 기준 이 층 평면도 중심. 층마다 평면도가 담은 범위가 달라 위아래 층을 맞출 때 쓴다. Z 는 평면도 아래쪽 +)
 *   - 높이 Y:    바닥 높이(m) 기준 위쪽 +
 *   - 계단 방향: ANGLE_DEG 0 = 평면도 오른쪽(+X), 시계 방향 + (90 = 아래쪽 +Z)
 * ========================================================================= */
(function () {
  const num = (v, d = 0) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? d : Number(v));

  function pctToM(floor, x, y) {
    return {
      x: num(floor.offsetXM) + (num(x) / 100 - 0.5) * num(floor.widthM, 20),
      z: num(floor.offsetZM) + (num(y) / 100 - 0.5) * num(floor.depthM, 12),
    };
  }
  function mToPct(floor, X, Z) {
    return {
      x: ((X - num(floor.offsetXM)) / num(floor.widthM, 20) + 0.5) * 100,
      y: ((Z - num(floor.offsetZM)) / num(floor.depthM, 12) + 0.5) * 100,
    };
  }

  /** 계단 모양 (편집기 선택 목록과 같은 순서) */
  const STAIR_SHAPES = [
    ['U_TURN', 'U자 (중간 참에서 되돌아 오름)'],
    ['L_TURN', 'ㄱ자 (참에서 90° 꺾음)'],
    ['STRAIGHT_LANDING', '일자 + 중간 참'],
    ['STRAIGHT', '일자'],
    ['SPIRAL', '나선 (원형)'],
  ];
  const SPIRAL_POST = 0.25;   // 나선 계단 가운데 기둥 반지름(m)

  /**
   * 계단 배치 (아래층 m 좌표). steps[i].top 은 아래층 바닥 기준 그 단 윗면 높이, angle 은 그 단에서 오르는 방향.
   * path   : 사람이 걷는 중심선 (접근 → 오르기 → 참 → … → 위층 도착)
   * guards : 계단실 둘레 막는 선 { lower: 아래층에서, upper: 위층에서 } — 입구·출구만 열어 둔다
   * bottom/top : 계단 앞(아래층)·계단 끝을 지나 위층에 선 자리, entryDir/exitDir : 그때 바라보는 방향
   */
  function stairLayout(stair, lower, upper) {
    const N = Math.max(2, Math.round(num(stair.stepCount, 18)));
    let H = num(upper?.elevationM, NaN) - num(lower?.elevationM, 0);
    if (!Number.isFinite(H) || H <= 0.3) H = num(lower?.floorHeightM, 3);
    const h = H / N;
    const w = num(stair.flightWidthM, 1.2);
    const L = num(stair.runLengthM, 3.6);
    const ld = num(stair.landingDepthM, 1.2);
    const gap = num(stair.gapM, 0.2);
    const th = (num(stair.angleDeg) * Math.PI) / 180;
    const dir = { x: Math.cos(th), z: Math.sin(th) };
    const left = { x: dir.z, z: -dir.x };
    const side = stair.turnDir === 'RIGHT' ? -1 : 1;
    const s0 = pctToM(lower, stair.startX, stair.startY);
    const at = (a, c) => ({ x: s0.x + dir.x * a + left.x * side * c, z: s0.z + dir.z * a + left.z * side * c });
    const angle = Math.atan2(dir.z, dir.x);
    const sideDir = { x: left.x * side, z: left.z * side };
    const sideAngle = Math.atan2(sideDir.z, sideDir.x);
    const steps = [];
    const path = [];
    const guards = { lower: [], upper: [] };
    let landingRails = [];   // 참 둘레에서 난간을 세울 변
    const seg = (p, q) => [p, q];
    let footprint, bottom, top, landing = null;
    let entryDir = dir, exitDir = dir;
    const shape = stair.shape || 'U_TURN';
    const n1 = Math.ceil(N / 2), n2 = N - n1;

    if (shape === 'STRAIGHT') {
      const tread = L / N;
      for (let i = 0; i < N; i++) { const p = at(tread * (i + 0.5), 0); steps.push({ x: p.x, z: p.z, top: h * (i + 1), along: tread, across: w, angle, flight: 1 }); }
      path.push({ ...at(-1.2, 0), y: 0 }, { ...at(0, 0), y: 0 }, { ...at(L, 0), y: H }, { ...at(L + 1.2, 0), y: H });
      footprint = [at(0, -w / 2), at(L, -w / 2), at(L, w / 2), at(0, w / 2)];
      const sides = [seg(at(0, -w / 2), at(L, -w / 2)), seg(at(0, w / 2), at(L, w / 2))];
      guards.lower.push(...sides, seg(at(L, -w / 2), at(L, w / 2)));
      guards.upper.push(...sides, seg(at(0, -w / 2), at(0, w / 2)));
      bottom = at(-0.6, 0); top = at(L + 0.6, 0);
    } else if (shape === 'STRAIGHT_LANDING') {
      const t1 = L / n1, t2 = L / n2, T = 2 * L + ld;
      for (let i = 0; i < n1; i++) { const p = at(t1 * (i + 0.5), 0); steps.push({ x: p.x, z: p.z, top: h * (i + 1), along: t1, across: w, angle, flight: 1 }); }
      const lc = at(L + ld / 2, 0);
      landing = { x: lc.x, z: lc.z, top: h * n1, along: ld, across: w, angle };
      for (let j = 0; j < n2; j++) { const p = at(L + ld + t2 * (j + 0.5), 0); steps.push({ x: p.x, z: p.z, top: h * (n1 + j + 1), along: t2, across: w, angle, flight: 2 }); }
      path.push({ ...at(-1.2, 0), y: 0 }, { ...at(0, 0), y: 0 }, { ...at(L, 0), y: h * n1 }, { ...at(L + ld, 0), y: h * n1 }, { ...at(T, 0), y: H }, { ...at(T + 1.2, 0), y: H });
      footprint = [at(0, -w / 2), at(T, -w / 2), at(T, w / 2), at(0, w / 2)];
      const sides = [seg(at(0, -w / 2), at(T, -w / 2)), seg(at(0, w / 2), at(T, w / 2))];
      guards.lower.push(...sides, seg(at(T, -w / 2), at(T, w / 2)));
      guards.upper.push(...sides, seg(at(0, -w / 2), at(0, w / 2)));
      landingRails = [seg(at(L, -w / 2), at(L + ld, -w / 2)), seg(at(L, w / 2), at(L + ld, w / 2))];
      bottom = at(-0.6, 0); top = at(T + 0.6, 0);
    } else if (shape === 'L_TURN') {
      const t1 = L / n1, t2 = L / n2;
      for (let i = 0; i < n1; i++) { const p = at(t1 * (i + 0.5), 0); steps.push({ x: p.x, z: p.z, top: h * (i + 1), along: t1, across: w, angle, flight: 1 }); }
      const lc = at(L + w / 2, 0);
      landing = { x: lc.x, z: lc.z, top: h * n1, along: w, across: w, angle };
      for (let j = 0; j < n2; j++) { const p = at(L + w / 2, w / 2 + t2 * (j + 0.5)); steps.push({ x: p.x, z: p.z, top: h * (n1 + j + 1), along: t2, across: w, angle: sideAngle, flight: 2 }); }
      path.push({ ...at(-1.2, 0), y: 0 }, { ...at(0, 0), y: 0 }, { ...at(L, 0), y: h * n1 }, { ...at(L + w / 2, 0), y: h * n1 },
        { ...at(L + w / 2, w / 2), y: h * n1 }, { ...at(L + w / 2, w / 2 + L), y: H }, { ...at(L + w / 2, w / 2 + L + 1.2), y: H });
      footprint = [at(0, -w / 2), at(L + w, -w / 2), at(L + w, w / 2 + L), at(L, w / 2 + L), at(L, w / 2), at(0, w / 2)];
      const e = footprint.map((p, i) => seg(p, footprint[(i + 1) % footprint.length]));
      guards.lower.push(e[0], e[1], e[2], e[3], e[4]);       // 첫 단 쪽(e[5])만 연다
      guards.upper.push(e[0], e[1], e[3], e[4], e[5]);       // 다 오른 쪽(e[2])만 연다
      landingRails = [seg(at(L, -w / 2), at(L + w, -w / 2)), seg(at(L + w, -w / 2), at(L + w, w / 2))];
      bottom = at(-0.6, 0); top = at(L + w / 2, w / 2 + L + 0.6);
      exitDir = sideDir;
    } else if (shape === 'SPIRAL') {
      // 시작점 = 기둥 중심, 방향 = 중심에서 첫 단 쪽. RIGHT 면 평면도에서 시계 방향으로 돈다.
      const rot = stair.turnDir === 'RIGHT' ? 1 : -1;
      const R = SPIRAL_POST + w, rm = SPIRAL_POST + w / 2, D = (2 * Math.PI) / N;
      const c = s0, rad = (phi, r) => ({ x: c.x + Math.cos(phi) * r, z: c.z + Math.sin(phi) * r });
      for (let i = 0; i < N; i++) {
        const phi = th + rot * (i + 0.5) * D, p = rad(phi, rm);
        steps.push({ x: p.x, z: p.z, top: h * (i + 1), along: 2 * R * Math.sin(D / 2) + 0.02, across: w, angle: phi + rot * Math.PI / 2, flight: 1 });
      }
      const phiFirst = th + rot * D / 2, phiLast = th + rot * (N - 0.5) * D;
      path.push({ ...rad(phiFirst, R + 1.2), y: 0 }, { ...rad(phiFirst, rm), y: 0 });
      for (let i = 0; i < N; i++) path.push({ ...rad(th + rot * (i + 0.5) * D, rm), y: h * (i + 1) });
      path.push({ ...rad(phiLast, R + 1.2), y: H });
      const K = 24;
      footprint = Array.from({ length: K }, (_, k) => rad(th + (k / K) * 2 * Math.PI, R + 0.02));
      const rel = (phi) => { let a = (rot * (phi - th)) % (2 * Math.PI); return a < 0 ? a + 2 * Math.PI : a; };
      const deg = Math.PI / 180;
      for (let k = 0; k < K; k++) {
        const p = footprint[k], q = footprint[(k + 1) % K], mid = th + ((k + 0.5) / K) * 2 * Math.PI, a = rel(mid);
        if (!(a > 0 && a < 40 * deg)) guards.lower.push(seg(p, q));            // 첫 단 바깥쪽만 연다
        if (!(a > 320 * deg && a < 360 * deg)) guards.upper.push(seg(p, q));   // 마지막 단 바깥쪽만 연다
      }
      const post = Array.from({ length: 8 }, (_, k) => rad((k / 8) * 2 * Math.PI, SPIRAL_POST));
      for (let k = 0; k < 8; k++) { guards.lower.push(seg(post[k], post[(k + 1) % 8])); guards.upper.push(seg(post[k], post[(k + 1) % 8])); }
      guards.upper.push(seg(rad(th, SPIRAL_POST), rad(th, R)));                // 마지막 단과 첫 단 사이 (위층에서 떨어지지 않게)
      bottom = rad(phiFirst, R + 0.6); top = rad(phiLast, R + 0.6);
      entryDir = { x: -Math.cos(phiFirst), z: -Math.sin(phiFirst) };
      exitDir = { x: Math.cos(phiLast), z: Math.sin(phiLast) };
      return { steps, landing, path, footprint, guards, landingRails, bottom, top, entryDir, exitDir, rise: H, riser: h, width: w, dir: entryDir, left: sideDir, center: c, radius: R };
    } else {   // U_TURN
      const t1 = L / n1, t2 = L / n2;
      const off = w + gap, far = L + ld;
      for (let i = 0; i < n1; i++) { const p = at(t1 * (i + 0.5), 0); steps.push({ x: p.x, z: p.z, top: h * (i + 1), along: t1, across: w, angle, flight: 1 }); }
      const lc = at(L + ld / 2, off / 2);
      landing = { x: lc.x, z: lc.z, top: h * n1, along: ld, across: 2 * w + gap, angle };
      for (let j = 0; j < n2; j++) { const p = at(L - t2 * (j + 0.5), off); steps.push({ x: p.x, z: p.z, top: h * (n1 + j + 1), along: t2, across: w, angle: angle + Math.PI, flight: 2 }); }
      path.push(
        { ...at(-1.2, 0), y: 0 }, { ...at(0, 0), y: 0 }, { ...at(L, 0), y: h * n1 },
        { ...at(L + ld / 2, 0), y: h * n1 }, { ...at(L + ld / 2, off), y: h * n1 }, { ...at(L, off), y: h * n1 },
        { ...at(0, off), y: H }, { ...at(-1.2, off), y: H },
      );
      footprint = [at(0, -w / 2), at(far, -w / 2), at(far, off + w / 2), at(0, off + w / 2)];
      const sides = [seg(at(0, -w / 2), at(far, -w / 2)), seg(at(far, -w / 2), at(far, off + w / 2)), seg(at(far, off + w / 2), at(0, off + w / 2))];
      const divider = seg(at(0, off / 2), at(L, off / 2));
      guards.lower.push(...sides, seg(at(0, w / 2), at(0, off + w / 2)), divider);
      guards.upper.push(...sides, seg(at(0, -w / 2), at(0, off - w / 2)), divider);
      landingRails = [seg(at(L, -w / 2), at(far, -w / 2)), seg(at(far, -w / 2), at(far, off + w / 2)), seg(at(far, off + w / 2), at(L, off + w / 2))];
      bottom = at(-0.6, 0); top = at(-0.6, off);
      exitDir = { x: -dir.x, z: -dir.z };
    }
    return { steps, landing, path, footprint, guards, landingRails, bottom, top, entryDir, exitDir, rise: H, riser: h, width: w, dir, left: sideDir };
  }

  // ───────────── 계단 층간 연동 ─────────────
  // 층마다 평면도가 담은 범위·크기가 달라, 같은 계단이 아래층·위층 평면도에서 다른 자리에 있다.
  // 계단 첫 단 위치를 아래층 좌표(startX/Y)와 위층 좌표(upperX/Y) 두 가지로 갖고, 둘이 같은 실제 위치가 되게 층을 옮긴다.
  const isLinked = (s) => s.upperX != null && s.upperY != null && s.upperX !== '' && s.upperY !== '';
  /** 기준층 — 바닥 높이가 0 에 가장 가까운 층 (지상 1층). 이 층은 움직이지 않는다 */
  function baseFloor(floors) {
    return floors.slice().sort((a, b) => Math.abs(num(a.elevationM)) - Math.abs(num(b.elevationM)) || num(a.elevationM) - num(b.elevationM))[0] || null;
  }
  /** 연동 계단 하나의 어긋남(m) */
  function linkGap(s, lower, upper) {
    if (!isLinked(s) || !lower || !upper) return null;
    const a = pctToM(lower, s.startX, s.startY), b = pctToM(upper, s.upperX, s.upperY);
    return Math.hypot(a.x - b.x, a.z - b.z);
  }
  /**
   * 기준층에서 시작해, 연동 계단으로 이어진 층의 위치(offsetXM/offsetZM)를 차례로 맞춘다.
   * fitScale 에 층 번호를 주면 그 층은 연동 계단이 2개 이상일 때 크기(가로·세로 같은 배율)도 맞춘다.
   * 돌려주는 값: { moved: 바뀐 층 번호들, scaled: 배율(없으면 null) }
   */
  function alignFloors(floors, stairs, opt = {}) {
    const byId = new Map(floors.map((f) => [String(f.floorId), f]));
    const linked = (stairs || []).filter((s) => isLinked(s) && byId.has(String(s.lowerFloorId)) && byId.has(String(s.upperFloorId)));
    const out = { moved: [], scaled: null };
    const base = baseFloor(floors);
    if (!linked.length || !base) return out;
    const r2 = (v) => Math.round(v * 100) / 100;
    const placed = new Set([String(base.floorId)]);
    for (let guard = 0; guard < floors.length + 2; guard++) {
      const want = new Map();
      for (const s of linked) {
        const lo = String(s.lowerFloorId), up = String(s.upperFloorId);
        if (placed.has(lo) === placed.has(up)) continue;
        const loPlaced = placed.has(lo), qId = loPlaced ? up : lo, P = byId.get(loPlaced ? lo : up);
        const pPct = loPlaced ? [s.startX, s.startY] : [s.upperX, s.upperY], qPct = loPlaced ? [s.upperX, s.upperY] : [s.startX, s.startY];
        if (!want.has(qId)) want.set(qId, []);
        want.get(qId).push({ t: pctToM(P, pPct[0], pPct[1]), q: qPct });
      }
      if (!want.size) break;
      const [qId, list] = want.entries().next().value;
      const Q = byId.get(qId);
      const rel = (q) => ({ x: (num(q[0]) / 100 - 0.5) * num(Q.widthM, 20), z: (num(q[1]) / 100 - 0.5) * num(Q.depthM, 12) });
      const mean = (arr, k) => arr.reduce((a, v) => a + v[k], 0) / arr.length;
      if (opt.fitScale != null && String(opt.fitScale) === qId && list.length >= 2) {
        const rs = list.map((c) => rel(c.q)), ts = list.map((c) => c.t);
        const rm = { x: mean(rs, 'x'), z: mean(rs, 'z') }, tm = { x: mean(ts, 'x'), z: mean(ts, 'z') };
        let up = 0, dn = 0;
        rs.forEach((r, i) => { up += (r.x - rm.x) * (ts[i].x - tm.x) + (r.z - rm.z) * (ts[i].z - tm.z); dn += (r.x - rm.x) ** 2 + (r.z - rm.z) ** 2; });
        const k = dn > 1e-6 ? up / dn : 1;
        if (k > 0.05 && k < 20) { Q.widthM = r2(num(Q.widthM, 20) * k); Q.depthM = r2(num(Q.depthM, 12) * k); out.scaled = k; }
      }
      const rs = list.map((c) => rel(c.q));
      const ox = r2(list.reduce((a, c, i) => a + c.t.x - rs[i].x, 0) / list.length), oz = r2(list.reduce((a, c, i) => a + c.t.z - rs[i].z, 0) / list.length);
      if (ox !== num(Q.offsetXM) || oz !== num(Q.offsetZM) || out.scaled) out.moved.push(qId);
      Q.offsetXM = ox; Q.offsetZM = oz;
      placed.add(qId);
    }
    return out;
  }

  /** 집기 종류 — [이름, 기본 가로, 세로, 높이(m)] (편집기 목록·3D 모양이 같이 쓴다) */
  const FURNITURE = {
    TABLE: ['테이블', 1.6, 0.8, 0.72], ROUND_TABLE: ['원형 테이블', 1.0, 1.0, 0.72], DESK: ['책상', 1.4, 0.7, 0.72],
    CHAIR: ['의자', 0.5, 0.5, 0.85], SOFA: ['소파', 1.8, 0.85, 0.8], CABINET: ['캐비닛', 0.9, 0.45, 1.8],
    SHELF: ['선반', 1.2, 0.4, 1.8], PARTITION: ['칸막이', 1.5, 0.06, 1.5], COUNTER: ['카운터', 2.0, 0.6, 1.05],
    BED: ['침대', 2.0, 1.0, 0.5], PLANT: ['화분', 0.5, 0.5, 1.2], MACHINE: ['설비', 1.5, 1.0, 1.5], BOX: ['상자', 0.6, 0.6, 0.6],
  };
  /** 집기 네 모서리 (층 m). 회전은 평면도에서 시계 방향, 가로(width)가 회전 0 일 때 평면도 가로와 나란하다 */
  function furnitureCorners(floor, it) {
    const c = pctToM(floor, it.x, it.y), a = (num(it.angleDeg) * Math.PI) / 180;
    const ux = { x: Math.cos(a), z: Math.sin(a) }, uz = { x: -Math.sin(a), z: Math.cos(a) };
    const hw = num(it.widthM, 1) / 2, hd = num(it.depthM, 1) / 2;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: c.x + ux.x * hw * i + uz.x * hd * j, z: c.z + ux.z * hw * i + uz.z * hd * j }));
  }

  /** 다각형 넓이 중심 (라벨 위치) */
  function centroid(points) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < points.length; i++) {
      const p = points[i], q = points[(i + 1) % points.length];
      const f = num(p.x) * num(q.y) - num(q.x) * num(p.y);
      a += f; cx += (num(p.x) + num(q.x)) * f; cy += (num(p.y) + num(q.y)) * f;
    }
    if (Math.abs(a) < 1e-9) {
      const n = points.length || 1;
      return { x: points.reduce((s, p) => s + num(p.x), 0) / n, y: points.reduce((s, p) => s + num(p.y), 0) / n };
    }
    return { x: cx / (3 * a), y: cy / (3 * a) };
  }

  window.NavGeom = { num, pctToM, mToPct, stairLayout, centroid, STAIR_SHAPES, SPIRAL_POST, FURNITURE, furnitureCorners, isLinked, baseFloor, linkGap, alignFloors };
})();
