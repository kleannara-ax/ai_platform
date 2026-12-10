/* =========================================================================
 * 길 안내 모델 공용 계산 (편집기·3D 화면이 같이 쓴다) — window.NavGeom
 *
 * 좌표계
 *   - 평면도 %:  x(0~100, 오른쪽 +), y(0~100, 아래쪽 +)   ← 소화기 좌표와 같다
 *   - 층 m:      X = (x/100 - 0.5) * 가로(m),  Z = (y/100 - 0.5) * 세로(m)   (층 중심이 원점, Z 는 평면도 아래쪽 +)
 *   - 높이 Y:    바닥 높이(m) 기준 위쪽 +
 *   - 계단 방향: ANGLE_DEG 0 = 평면도 오른쪽(+X), 시계 방향 + (90 = 아래쪽 +Z)
 * ========================================================================= */
(function () {
  const num = (v, d = 0) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? d : Number(v));

  function pctToM(floor, x, y) {
    return { x: (num(x) / 100 - 0.5) * num(floor.widthM, 20), z: (num(y) / 100 - 0.5) * num(floor.depthM, 12) };
  }
  function mToPct(floor, X, Z) {
    return { x: (X / num(floor.widthM, 20) + 0.5) * 100, y: (Z / num(floor.depthM, 12) + 0.5) * 100 };
  }

  /**
   * 계단 배치 (아래층 m 좌표). steps[i].top 은 아래층 바닥 기준 그 단 윗면 높이.
   * path 는 사람이 걷는 중심선 (접근 → 오르기 → 참 → 오르기 → 위층 도착).
   */
  function stairLayout(stair, lower, upper) {
    const N = Math.max(2, Math.round(num(stair.stepCount, 24)));
    let H = num(upper?.elevationM, NaN) - num(lower?.elevationM, 0);
    if (!Number.isFinite(H) || H <= 0.3) H = num(lower?.floorHeightM, 4);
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
    const steps = [];
    const path = [];
    let footprint;
    let bottom, top, landing = null;

    if (stair.shape === 'STRAIGHT') {
      const tread = L / N;
      for (let i = 0; i < N; i++) {
        const p = at(tread * (i + 0.5), 0);
        steps.push({ x: p.x, z: p.z, top: h * (i + 1), along: tread, across: w, angle, flight: 1 });
      }
      path.push({ ...at(-1.2, 0), y: 0 }, { ...at(0, 0), y: 0 }, { ...at(L, 0), y: H }, { ...at(L + 1.2, 0), y: H });
      footprint = [at(0, -w / 2), at(L, -w / 2), at(L, w / 2), at(0, w / 2)];
      bottom = at(-0.6, 0);
      top = at(L + 0.6, 0);
    } else {
      const n1 = Math.ceil(N / 2), n2 = N - n1;
      const t1 = L / n1, t2 = L / n2;
      const off = w + gap;
      for (let i = 0; i < n1; i++) {
        const p = at(t1 * (i + 0.5), 0);
        steps.push({ x: p.x, z: p.z, top: h * (i + 1), along: t1, across: w, angle, flight: 1 });
      }
      const lc = at(L + ld / 2, off / 2);
      landing = { x: lc.x, z: lc.z, top: h * n1, along: ld, across: 2 * w + gap, angle };
      for (let j = 0; j < n2; j++) {
        const p = at(L - t2 * (j + 0.5), off);
        steps.push({ x: p.x, z: p.z, top: h * (n1 + j + 1), along: t2, across: w, angle, flight: 2 });
      }
      path.push(
        { ...at(-1.2, 0), y: 0 }, { ...at(0, 0), y: 0 }, { ...at(L, 0), y: h * n1 },
        { ...at(L + ld / 2, 0), y: h * n1 }, { ...at(L + ld / 2, off), y: h * n1 }, { ...at(L, off), y: h * n1 },
        { ...at(0, off), y: H }, { ...at(-1.2, off), y: H },
      );
      footprint = [at(0, -w / 2), at(L + ld, -w / 2), at(L + ld, off + w / 2), at(0, off + w / 2)];
      bottom = at(-0.6, 0);
      top = at(-0.6, off);
    }
    return { steps, landing, path, footprint, bottom, top, rise: H, riser: h, width: w, dir, left: { x: left.x * side, z: left.z * side } };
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

  window.NavGeom = { num, pctToM, mToPct, stairLayout, centroid };
})();
