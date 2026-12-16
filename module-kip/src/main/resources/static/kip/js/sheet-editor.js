/*
 * sheet-editor.js — 설비 배치 화면 (변경 요청의 첫 단계)
 *   환경부 제출용 엑셀 시트를 원본 배치(칸 크기·테두리·채우기·글자·연결선)대로 그리고,
 *   그 위에 신규 설비를 끌어다 놓아 넣고 유입원·유출처 상자를 배치한다.
 *
 *   배치 방식: 엑셀에서 "행 삽입"을 하는 것과 같다. 위 설비 A의 상자 바로 아래에 (간격 g행 + 신규 상자 K행)을 끼워 넣고
 *   그 아래의 모든 칸과 연결선을 그만큼 내린다. 삽입 위치를 가로지르는 연결선은 양 끝이 원래 칸에 붙어 있으므로 저절로 늘어난다.
 *     - A→B 화살표: "경유"면 A→신규, 신규→B 두 화살표로 나누고, "기존 경로 유지"면 신규 상자 옆으로 돌아가게 꺾는다.
 *     - 유입원·유출처 상자: 신규 상자 옆(띠 안)에 놓으면 곧은 화살표, 다른 행에 놓으면 설비 밖으로 빼서 L자로 잇는다.
 *       L자 배관은 나가는 높이와 세로 구간의 위치를 배관마다 달리해 서로 겹치지 않게 한다.
 *   여기서 정하는 것은 배치와 연결뿐이다. 유량은 다음 단계(유량 조정)에서 정하고, 확정 전에는 확정 설계를 바꾸지 않는다.
 *   저장: 설비의 place { file, sheet, after(위 설비 블록 셀), zone }, 배관의 box { eq, side, row(null = 신규 상자 옆) }, via(경유한 기존 배관 키).
 */
(function (KIP) {
  'use strict';

  var cur = null, drag = null, hooked = false, floatEl = null, lastUi = null;
  var refIdx = {};      // 설비 번호 → 설비 정보(시트·인허가 번호·설비 목적). 유입원·유출처 상자에 적을 글자를 찾는 데 쓴다

  var MIN_K = 6;
  // 원본 엑셀의 유입원·유출처 상자 규격(사용자 제공 2026-12-04): 열 너비 6 · 0.54(공백) · 15, 행 높이 12. 글자 크기는 시트의 기존 상자를 따르고 못 읽으면 7.
  // " ~ "가 든 칸은 두 줄이 되어 그 행 높이가 12+12 가 된다. 우하단(설비 목적)만 "셀에 맞춤"으로 글자를 줄인다.
  var REF_FONT = 9, REF_ROW = 16, REF_COLS = [6, 0.54, 15];      // 행 높이 12pt = 16px
  function tilde(s) { return /~/.test(String(s || '')); }


  function esc(s) { return KIP.util.esc(s); }
  function fmt(v) { return KIP.changes.fmt(v); }
  function project() { return KIP.app.state.project; }
  function colIndex(s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64); return n - 1; }
  function parseCell(ref) { var m = /^([A-Z]+)(\d+)/.exec(ref); return { c: colIndex(m[1]), r: Number(m[2]) }; }
  /* 시트 글자를 칸에 맞추는 방식 — 되돌릴 때는 이 한 줄만 바꾼다.
   *   'excel' : 엑셀 셀 서식의 "셀에 맞춤"이 켜진 칸만, 그 칸 폭에 맞게 글자를 줄인다(2026-12-02 사용자 요구, 현재 값)
   *   'auto'  : 서식과 상관없이 상자·옆 글자를 넘으면 줄이고 두 줄로 나눈다(바로 전 방식)
   *   'none'  : 아무것도 하지 않고 엑셀 글자 크기 그대로 그린다(처음 방식)
   */
  var TEXT_FIT = 'excel';
  var measureCtx = null;
  function realW(str, z, bold) {       // 화면 글꼴로 잰 실제 글자 폭(px)
    if (measureCtx === null) { try { measureCtx = document.createElement('canvas').getContext('2d'); } catch (e) { measureCtx = false; } }
    if (!measureCtx) return str.length * z * 0.8;
    measureCtx.font = (bold ? '700 ' : '') + z + 'px "Malgun Gothic", sans-serif';
    return measureCtx.measureText(str).width;
  }
  function fit(text, px, z) {
    var w = 0, out = '', k = (z || 11) / 11;
    text = String(text || '');
    for (var i = 0; i < text.length; i++) {
      w += (text.charCodeAt(i) < 128 ? 6.2 : 10.5) * k;
      if (w > px) return out + '…';
      out += text[i];
    }
    return out;
  }

  /* ---------- 원본 시트의 칸·테두리 조회 ---------- */

  function G(L) {
    if (L._g) return L._g;
    var X = [0];
    L.cw.forEach(function (w) { X.push(X[X.length - 1] + w); });
    var g = { X: X, W: X[X.length - 1], boxes: {}, textRows: {} };
    g.style = function (r, c) {
      var runs = L.rows[r];
      if (!runs) return null;
      for (var i = 0; i < runs.length; i++) if (c >= runs[i][0] && c <= runs[i][1]) return L.st[runs[i][2]];
      return null;
    };
    function bit(r, c, b) { var s = g.style(r, c); return !!(s && (s.b & b)); }
    g.left = function (r, c) { return bit(r, c, 1) || bit(r, c - 1, 4); };
    g.right = function (r, c) { return g.left(r, c + 1); };
    g.bottom = function (r, c) { return bit(r, c, 8) || bit(r + 1, c, 2); };
    g.top = function (r, c) { return g.bottom(r - 1, c); };
    L.tx.forEach(function (t) { (g.textRows[t[0]] = g.textRows[t[0]] || []).push(t[1]); });
    Object.defineProperty(L, '_g', { value: g, enumerable: false });
    return g;
  }

  // 설비 블록의 상자 범위: 관리번호 칸에서 테두리를 따라 찾는다. { top, bottom, left, main(본체 오른쪽 끝 열), outer(발생물질 칸 포함 끝 열) }
  function blockBox(L, hdr, blk) {
    var g = G(L);
    if (g.boxes[blk.cell]) return g.boxes[blk.cell];
    var p = parseCell(blk.cell), r0 = p.r, c0 = p.c, i, rr = r0 + 1;
    var zoneEnd = blk.zone === 'emit' ? hdr.prevent : hdr.final;
    var left = null;
    for (i = c0; i >= Math.max(0, c0 - 6) && left === null; i--) if (g.left(rr, i) || g.left(r0, i)) left = i;
    if (left === null) left = c0;
    var bottom = null;
    for (i = r0 + 1; i <= r0 + 900 && bottom === null; i++) if (g.bottom(i, left) && !g.left(i + 1, left)) bottom = i;
    if (bottom === null) for (i = r0 + 1; i <= r0 + 900 && bottom === null; i++) if (g.bottom(i, left)) bottom = i;
    var main = null;
    for (i = Math.max(c0, left); i < zoneEnd && main === null; i++) if (g.right(rr, i)) main = i;
    var strip = null;
    for (i = Math.max(c0, left); i < zoneEnd && strip === null; i++) if (g.right(r0, i)) strip = i;
    var ok = bottom !== null && (main !== null || strip !== null);
    if (main === null) main = strip !== null ? strip : zoneEnd - 4;
    var outer = Math.max(main, strip === null ? main : strip);
    // 본체 오른쪽에 붙은 발생물질 칸
    if (outer === main) for (i = main + 1; i < zoneEnd; i++) { if (g.right(rr, i)) { if (g.top(r0, i) || g.top(rr, i) || g.style(rr, i)) outer = i; break; } }
    if (bottom === null) bottom = r0 + 5;
    return g.boxes[blk.cell] = { top: r0, bottom: bottom, left: left, main: main, outer: outer, ok: ok, hasStrip: g.bottom(r0, Math.max(c0, left)) };
  }

  // 유입원(왼쪽)·유출처(최종처리) 상자의 형식: 같은 시트의 기존 상자에서 왼쪽·오른쪽 끝 열, 높이(행), 위아래 간격(행)을 읽는다
  function refFormat(L, hdr, zone) {
    var g = G(L), key = 'ref:' + zone;
    if (g.boxes[key]) return g.boxes[key];
    var refs = (L.refs || []).filter(function (r) { return r[0] === zone; }).sort(function (a, b) { return a[2] - b[2]; });
    var f = null;
    refs.some(function (r) {
      var col = r[1], row = r[2], i, left = null, right = null, limit = zone === 'left' ? hdr.emit : L.maxCol + 1;
      for (i = col; i >= Math.max(0, col - 3) && left === null; i--) if (g.left(row, i)) left = i;
      for (i = col; i < limit; i++) if (g.right(row, i)) { right = i; if (g.X[i + 1] - g.X[left === null ? col : left] > 90) break; }
      if (left === null || right === null) return false;
      f = { left: left, right: right, h: Math.max(2, r[3] - r[2] + 1), tRow: r[2] };
      // 글자 크기는 이 시트의 기존 상자를 따른다(사용자 결정 2026-12-04): 네 자리(좌상·우상·좌하·우하)마다 그 자리에 적힌 글자의 크기를 읽는다
      var zs = {}, all = [];
      L.tx.forEach(function (t) {
        if (t[0] < r[2] || t[0] > r[3] || t[1] < left || t[1] > right) return;
        var z = (L.st[t[3]] || {}).z;
        if (!z) return;
        var k = (t[0] === r[2] ? 't' : 'b') + (t[1] - left <= (right - left) / 2 - 0.5 ? 'l' : 'r');
        if (zs[k] === undefined) zs[k] = z;
        all.push(z);
      });
      all.sort(function (a, b) { return a - b; });
      var common = all.length ? all[Math.floor(all.length / 2)] : REF_FONT;
      f.z = { tl: zs.tl || common, tr: zs.tr || common, bl: zs.bl || common, br: zs.br || common };

      return true;
    });
    if (!f) f = zone === 'left' ? { left: 1, right: Math.max(3, hdr.emit - 4), h: 2 } : { left: hdr.final, right: Math.max(hdr.final + 2, L.maxCol - 1), h: 2 };
    var pitch = 0;
    for (var k = 1; k < refs.length; k++) { var d = refs[k][2] - refs[k - 1][2]; if (d > f.h && (!pitch || d < pitch)) pitch = d; }
    f.pitch = pitch && pitch <= f.h + 3 ? pitch : f.h + 1;
    return g.boxes[key] = f;
  }

  // 설비의 추가 발생물질 목록(최대 2개)과, 유출 배관이 나가는 칸: 'main'(물질수지) · 'ww'(폐수) · 추가 발생물질 이름
  function extrasList(e) { return Array.isArray(e.extras) ? e.extras : e.extra ? [e.extra] : []; }
  // 폐수를 배출하지 않는 설비(e.ww === false)는 폐수 칸을 그리지 않고, 폐수 방향 배관은 물질수지 방향으로 돌린다(사용자 요구 2026-12-10)
  function laneKey(e, lane) { var x = extrasList(e); return lane === 'ww' ? (e.ww === false ? 'main' : 'ww') : lane === 'waste' ? (x[0] || 'main') : x.indexOf(lane) !== -1 ? lane : 'main'; }

  // 유입원·유출처 상자에 적을 네 가지 글자. 사용자가 고친 값(box.text)이 있으면 그것을, 없으면 연결된 설비의 정보를 쓴다
  function refDefault(p, isIn) {
    var id = isIn ? p.from : p.to, x = id && refIdx[id];
    return { sheet: x ? String(x.sheet || '').replace(/\(.*$/, '') : '', itemNo: x ? (x.itemNo || '') : '', purpose: x ? (x.permitName || x.name || '') : (isIn ? '외부 유입' : '외부 배출') };
  }
  function refInfo(p, isIn) {
    var d = refDefault(p, isIn), t = (p.box && p.box.text) || {};
    return { id: isIn ? (p.from || p.fromLabel) : (p.to || p.toLabel), sheet: t.sheet !== undefined ? t.sheet : d.sheet, itemNo: t.itemNo !== undefined ? t.itemNo : d.itemNo, purpose: t.purpose !== undefined ? t.purpose : d.purpose };
  }

  // 설비 상자 위에 겹쳐 그리는 표시. 클릭을 가로채지 않는다(pointer-events: none)
  function markSvg(marks, id, x1, y1, x2, y2, xMain, rowsY) {
    var closed = marks.closed && marks.closed[id], exempt = marks.exempt && marks.exempt[id], notes = (marks.notes && marks.notes[id]) || [], sel = marks.sel === id;
    if (!closed && !exempt && !notes.length && !sel) return '';
    var s = '<g class="se-mark' + (closed ? ' closed' : '') + (exempt ? ' exempt' : '') + (notes.length ? ' bad' : '') + (sel ? ' sel' : '') + '">' +
      '<rect x="' + (x1 - 2) + '" y="' + (y1 - 2) + '" width="' + (x2 - x1 + 4) + '" height="' + (y2 - y1 + 4) + '"/>';
    // 폐쇄: 글자가 적힌 줄마다 가로줄을 긋는다(엑셀의 취소선과 같은 뜻)
    if (closed) s += rowsY.map(function (y) { return '<path class="strike" d="M' + (x1 + 4) + ' ' + y + 'H' + (xMain - 4) + '"/>'; }).join('');
    var tags = (closed ? ['폐쇄'] : []).concat(exempt && !closed ? ['물질수지 미계산'] : []);
    if (tags.length) s += '<text class="tag" x="' + (x2 - 3) + '" y="' + (y1 - 5) + '" text-anchor="end">' + esc(tags.join(' · ')) + '</text>';
    notes.forEach(function (t, i) { s += '<text class="note" x="' + x1 + '" y="' + (y1 - 5 - 12 * (notes.length - 1 - i)) + '">' + esc(t) + '</text>'; });
    return s + '</g>';
  }

  /* ---------- 배치를 반영한 장면 만들기 ---------- */


  // items: [{ e: 설비 정보, pipes: [그 설비의 배관], draft, preview }]
  // marks(없어도 된다): 설비별 표시 { closed: {번호: true}, exempt: {번호: true}, notes: {번호: [빨간 글씨]}, sel: 고른 설비 번호 }
  //   marks 를 주면 기존 설비 상자 위에 더블클릭 영역도 만든다(엑셀 내보내기용 장면에는 주지 않는다)
  function buildScene(L, sheet, items, nodes, marks) {
    var g = G(L), X = g.X, hdr = sheet.header || L.header;
    var blocks = sheet.blocks.filter(function (b) { return b.zone === 'emit' || b.zone === 'prevent'; });
    var byCell = {};
    blocks.forEach(function (b) { byCell[b.cell] = b; });
    var refFmt = { 'in': refFormat(L, hdr, 'left'), out: refFormat(L, hdr, 'final') };
    // 삽입하는 행의 높이: 이 시트의 기존 유입원·유출처 상자 행 높이를 따른다(대부분 12pt = 16px, 글자가 큰 시트는 더 높다). 못 읽으면 12pt.
    var RH = REF_ROW;
    [refFmt['in'], refFmt.out].some(function (f) {
      if (f.tRow === undefined) return false;
      var h = L.rh[f.tRow] === undefined ? L.dh : L.rh[f.tRow];
      if (h >= 12 && h <= 60) { RH = h; return true; }
      return false;
    });

    // 삽입 자리(위아래 설비 사이)
    var slots = [];
    ['emit', 'prevent'].forEach(function (zone) {
      var zb = blocks.filter(function (b) { return b.zone === zone; }).map(function (b) { return { b: b, box: blockBox(L, hdr, b) }; })
        .sort(function (a, b) { return a.box.top - b.box.top; });
      zb.forEach(function (a, i) {
        var next = null;
        for (var k = i + 1; k < zb.length && !next; k++) if (zb[k].box.top > a.box.bottom) next = zb[k];
        if (i + 1 < zb.length && zb[i + 1].box.top <= a.box.bottom) return;       // 상자 안에 든 블록(겹침)은 자리로 쓰지 않는다
        var gap = next ? next.box.top - a.box.bottom - 1 : 3;
        slots.push({ zone: zone, after: a.b.cell, A: a.b, B: next ? next.b : null, boxA: a.box, boxB: next ? next.box : null, I: a.box.bottom + 1, gap: Math.max(2, Math.min(8, gap)) });
      });
    });
    var slotOf = {};
    slots.forEach(function (s) { slotOf[s.after] = s; });

    // 배치할 설비마다 상자 높이와 삽입 행 수
    var placed = [];
    items.forEach(function (it) {
      var s = it.e.place && slotOf[it.e.place.after];
      if (!s) return;
      var mine = it.pipes.filter(function (p) { return p.box && p.box.eq === it.e.id; });
      var P = { it: it, e: it.e, slot: s, I: s.I, g: s.gap, conns: [], via: it.pipes.filter(function (p) { return p.via && (p.from === it.e.id || p.to === it.e.id); }) };
      var cnt = { 'in': { band: 0, up: 0, down: 0 }, out: { band: 0, up: 0, down: 0 } };
      mine.forEach(function (p) {
        var kind = p.box.row === null || p.box.row === undefined ? 'band' : p.box.row < s.I ? 'up' : 'down';
        var ri = refInfo(p, p.box.side === 'in');
        P.conns.push({ p: p, side: p.box.side, kind: kind, n: cnt[p.box.side][kind]++, info: ri, top2: tilde(ri.id) || tilde(ri.itemNo) ? 1 : 0, bot2: tilde(ri.sheet) || tilde(ri.purpose) ? 1 : 0 });

      });
      P.pitch = Math.max(refFmt['in'].pitch, refFmt.out.pitch) + P.conns.reduce(function (a, c) { return Math.max(a, c.top2 + c.bot2); }, 0);     // 두 줄짜리 칸이 있으면 상자가 커지므로 간격도 넓힌다

      P.up = Math.max(cnt['in'].up, cnt.out.up); P.band = Math.max(cnt['in'].band, cnt.out.band); P.down = Math.max(cnt['in'].down, cnt.out.down);
      P.K = Math.max(MIN_K + (extrasList(it.e).length > 1 ? 2 : 0), 1 + P.up + P.pitch * P.band + P.down + 1);      // 발생물질 칸이 3개면 상자를 조금 키운다
      P.D = P.g + P.K;
      placed.push(P);
    });
    placed.sort(function (a, b) { return a.I - b.I; });

    // 새 행 목록: 원본 행 사이에 삽입 띠를 끼운다
    var rowsNew = [null], map = {}, Y = [0, 0], pi = 0;
    function push(row) { rowsNew.push(row); Y.push(Y[Y.length - 1] + row.h); }
    function bands(r) {
      while (pi < placed.length && placed[pi].I <= r) {
        var P = placed[pi++];
        P.bandTop = rowsNew.length; P.boxTop = P.bandTop + P.g; P.boxBottom = P.bandTop + P.D - 1;
        for (var k = 0; k < P.D; k++) push({ orig: null, P: P, h: RH });
      }
    }
    for (var r = 1; r <= L.maxRow + 1; r++) {
      bands(r);
      map[r] = rowsNew.length;
      push({ orig: r, h: L.rh[r] === undefined ? L.dh : L.rh[r] });
    }
    bands(1e9);
    function m(r) { return map[r] || (r < 1 ? 1 : rowsNew.length - 1); }
    var H = Y[Y.length - 1], W = g.W;

    var fills = {}, border = '', texts = '', over = '';
    function rect(x1, y1, x2, y2) { return 'M' + x1 + ' ' + y1 + 'H' + x2 + 'V' + y2 + 'H' + x1 + 'Z'; }
    function drawRun(n, c1, c2, s) {
      var y1 = Y[n], y2 = Y[n + 1], x1 = X[c1], x2 = X[c2 + 1];
      if (s.f) fills[s.f] = (fills[s.f] || '') + rect(x1, y1, x2, y2);
      if (s.b & 2) border += 'M' + x1 + ' ' + y1 + 'H' + x2;
      if (s.b & 8) border += 'M' + x1 + ' ' + y2 + 'H' + x2;
      if (s.b & 1) border += 'M' + x1 + ' ' + y1 + 'V' + y2;
      if (s.b & 4) border += 'M' + x2 + ' ' + y1 + 'V' + y2;
    }
    // 삽입한 행: 위아래로 이어지는 상자(삽입 위치를 가로지르는 상자)의 옆 테두리와 채우기를 이어 준다
    placed.forEach(function (P) {
      P.cont = [];
      for (var c = 0; c <= L.maxCol; c++) {
        var a = g.style(P.I - 1, c), b2 = g.style(P.I, c);
        if (!a || !b2 || g.bottom(P.I - 1, c)) continue;
        if (a.f !== b2.f || (a.b & 5) !== (b2.b & 5)) continue;
        if (a.f || (a.b & 5)) P.cont.push([c, { f: a.f, b: a.b & 5 }]);
      }
    });
    for (var n = 1; n < rowsNew.length; n++) {
      var row = rowsNew[n];
      if (row.orig === null) row.P.cont.forEach(function (x) { drawRun(n, x[0], x[0], x[1]); });
      else (L.rows[row.orig] || []).forEach(function (run) { drawRun(n, run[0], run[1], L.st[run[2]]); });
    }
    function textEl(x, y, s, anchor, size, extra) {
      return '<text x="' + Math.round(x * 10) / 10 + '" y="' + Math.round(y * 10) / 10 + '" font-size="' + size + '"' + (anchor ? ' text-anchor="' + anchor + '"' : '') + (extra || '') + '>' + esc(s) + '</text>';
    }
    // 글자가 상자(테두리)나 옆 칸의 글자를 넘지 않게 한다(사용자 요구 2026-12-02).
    // 엑셀은 '셀에 맞춤'으로 작게 보여 주는 칸이 많아, 화면에서는 폭에 맞게 글자를 줄이고 그래도 안 되면 두 줄로 나눈다.
    var G0 = G(L);
    if (!G0.occ) {
      G0.occ = {};
      L.tx.forEach(function (t) { var o = G0.occ[t[0]] = G0.occ[t[0]] || {}; for (var c = t[1]; c < t[1] + t[4]; c++) o[c] = true; });
    }
    function estW(str, z, bold) {
      var w = 0;
      for (var i = 0; i < str.length; i++) { var ch = str.charCodeAt(i); w += ch === 32 ? 0.3 : ch < 128 ? 0.57 : ch === 183 ? 0.4 : 0.98; }
      return w * z * (bold ? 1.05 : 1);
    }
    function room(t, anchor, x0, w) {
      var r = t[0], occ = G0.occ[r] || {}, c, xl = -Infinity, xr = Infinity, c1 = t[1], c2 = t[1] + t[4] - 1;
      for (c = c1; c >= Math.max(0, c1 - 40); c--) { if (G0.left(r, c) || (c < c1 && occ[c - 1]) || (c === c1 && occ[c - 1])) { xl = X[c]; break; } }
      for (c = c2; c <= Math.min(X.length - 2, c2 + 40); c++) { if (G0.right(r, c) || occ[c + 1]) { xr = X[c + 1]; break; } }
      if (anchor === 'middle') { var cx = x0 + w / 2; return 2 * Math.min(cx - xl, xr - cx) - 4; }
      if (anchor === 'end') return x0 + w - 2 - xl - 2;
      return xr - (x0 + 2) - 2;
    }
    function splitTwo(str) {
      var mid = str.length / 2, best = -1, i;
      for (i = 1; i < str.length - 1; i++) {
        var ch = str[i];
        if ((ch === ' ' || ch === '(' || ch === '·' || ch === ',' || ch === '/') && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
      }
      if (best < 0) best = Math.round(mid);
      var cut = str[best] === ' ' ? best : (str[best] === '(' ? best : best + 1);
      return [str.slice(0, cut).trim(), str.slice(cut).trim()];
    }
    L.tx.forEach(function (t) {
      var s = L.st[t[3]] || {}, n1 = m(t[0]), n2 = m(t[0] + t[5] - 1), x0 = X[t[1]], w = X[Math.min(t[1] + t[4], X.length - 1)] - x0;
      var extra = (s.c ? ' fill="' + s.c + '"' : '') + (s.k ? ' text-decoration="line-through"' : '') + (s.w ? ' font-weight="700"' : '');
      var anchor = s.a === 'c' ? 'middle' : s.a === 'r' ? 'end' : '', x = s.a === 'c' ? x0 + w / 2 : s.a === 'r' ? x0 + w - 2 : x0 + 2;
      var str = String(t[2]), z = s.z, cy = (Y[n1] + Y[n2 + 1]) / 2;
      if (TEXT_FIT !== 'auto') {
        // 'excel': 엑셀의 "셀에 맞춤"을 그대로 따른다 — 그 서식이 켜진 칸만, 자기 칸(병합 범위) 폭에 맞게 글자를 줄인다. 줄바꿈은 하지 않는다.
        // 칸 안에서 Alt+Enter 로 줄을 나눈 글자는 엑셀처럼 여러 줄로 그린다('excel' 방식일 때만).
        var parts = TEXT_FIT === 'excel' && /\n/.test(str) ? str.split(/\r?\n/).filter(function (q) { return q.trim(); }) : [str];
        if (!parts.length) return;
        var cellW = w - 5, real = 0;
        if (TEXT_FIT === 'excel' && s.h && cellW > 4) parts.forEach(function (q) { real = Math.max(real, realW(q, z, s.w)); });
        var zz = real > cellW ? Math.max(3, Math.floor(z * cellW / real * 10) / 10) : z;
        // 셀에 맞춰도 5px 미만이 되는 글자(사용자 요구 2026-12-02): 한글과 영문·숫자가 섞여 있으면
        // 띄어쓴 곳이나 한글↔영문·숫자가 바뀌는 곳에서 두 줄로 나눈 뒤 다시 칸에 맞춘다. 나눠도 더 커지지 않으면 그대로 둔다.
        if (zz < 5 && parts.length === 1 && /[가-힣]/.test(str) && /[A-Za-z0-9]/.test(str)) {
          var kind = function (ch) { return /[가-힣]/.test(ch) ? 'k' : /[A-Za-z0-9]/.test(ch) ? 'a' : ''; };
          var bestCut = -1, bestW = Infinity, ci;
          for (ci = 1; ci < str.length; ci++) {
            var ka = kind(str[ci - 1]), kb = kind(str[ci]);
            if (!(str[ci] === ' ' || str[ci - 1] === ' ' || (ka && kb && ka !== kb))) continue;
            var l1 = str.slice(0, ci).trim(), l2 = str.slice(ci).trim();
            if (!l1 || !l2) continue;
            var mw = Math.max(realW(l1, z, s.w), realW(l2, z, s.w));
            if (mw < bestW) { bestW = mw; bestCut = ci; }
          }
          if (bestCut > 0) {
            var z2 = Math.floor(Math.min(z, z * cellW / bestW, (Y[n2 + 1] - Y[n1]) / 2.3) * 10) / 10;
            if (z2 > zz + 0.3) { parts = [str.slice(0, bestCut).trim(), str.slice(bestCut).trim()]; real = bestW; zz = z2; }
          }
        }
        var lh = zz * 1.15;
        parts.forEach(function (q, qi) {
          var yy = cy + (qi - (parts.length - 1) / 2) * lh + zz * 0.36;
          var squeeze = real > cellW && realW(q, z, s.w) >= real - 0.5;
          texts += textEl(x, yy, q, anchor, zz, extra + (squeeze ? ' textLength="' + Math.round(cellW) + '" lengthAdjust="spacingAndGlyphs"' : ''));
        });
        return;
      }
      var avail = room(t, anchor, x0, w), need = estW(str, z, s.w);
      function put(line, size, yy) {
        var lw = estW(line, size, s.w);
        texts += textEl(x, yy + size * 0.36, line, anchor, Math.round(size * 10) / 10, extra + (lw > avail ? ' textLength="' + Math.max(8, Math.round(avail)) + '" lengthAdjust="spacingAndGlyphs"' : ''));
      }
      if (!(avail > 12) || need <= avail) { put(str, z, cy); return; }
      var k = avail / need;
      if (k >= 0.72 || str.length < 6) { put(str, Math.max(6, z * k), cy); return; }
      var two = splitTwo(str), k2 = Math.min(1, avail / Math.max(estW(two[0], z, s.w), estW(two[1], z, s.w)));
      var rowH = Y[n2 + 1] - Y[n1], z2 = Math.max(5.5, Math.min(z * k2, rowH * 0.48));
      if (!two[0] || !two[1] || z2 <= Math.max(6, z * k) + 0.5) { put(str, Math.max(5.5, z * k), cy); return; }
      put(two[0], z2, cy - z2 * 0.55); put(two[1], z2, cy + z2 * 0.55);
    });

    // 연결선
    var lines = '';
    var outLines = [];      // 새로 그린 선(엑셀 내보내기에서 연결선으로 옮긴다)
    function line(pts, flags, cls, attr) {
      if (cls) outLines.push({ pts: pts, flags: flags, cls: cls });
      var d = 'M' + pts.map(function (p) { return Math.round(p[0] * 10) / 10 + ' ' + Math.round(p[1] * 10) / 10; }).join('L');
      return '<path class="se-ln' + (cls ? ' ' + cls : '') + '" d="' + d + '"' + (flags & 4 ? ' stroke-dasharray="5 4"' : '') +
        (flags & 1 ? ' marker-start="url(#seHead)"' : '') + (flags & 2 ? ' marker-end="url(#seHead)"' : '') + (attr || '') + '/>';
    }
    var handled = {};
    placed.forEach(function (P) {
      var bx = P.slot.boxA, x1 = X[bx.left], x2 = X[bx.outer + 1];
      P.px = { left: x1, main: X[bx.main + 1], right: x2, top: Y[P.boxTop], bottom: Y[P.boxBottom + 1], bandTop: Y[P.bandTop] };
      P.cross = [];
      L.cn.forEach(function (c, i) {
        if (handled[i]) return;
        var xa = X[c[0]] + c[1], xb = X[c[4]] + c[5];
        if (Math.abs(xa - xb) > 8 || xa < x1 - 2 || xa > x2 + 2) return;         // 세로선이고 상자 열 안
        if (!(c[2] <= P.I && c[6] >= P.I && c[6] > c[2]) || c[2] < bx.top) return;
        handled[i] = P; P.cross.push(i);
      });
    });
    L.cn.forEach(function (c, i) {
      var xa = X[c[0]] + c[1], ya = Y[m(c[2])] + c[3], xb = X[c[4]] + c[5], yb = Y[m(c[6])] + c[7], f = c[8];
      var s = [f & 8 ? xb : xa, f & 16 ? yb : ya], e = [f & 8 ? xa : xb, f & 16 ? ya : yb];
      var P = handled[i];
      if (!P) {
        if (f & 32 && Math.abs(xa - xb) > 3 && Math.abs(ya - yb) > 3) { var mid = (xa + xb) / 2; lines += line([s, [mid, s[1]], [mid, e[1]], e], f); }
        else lines += line([s, e], f);
        return;
      }
      // A→B 세로 화살표가 신규 상자 자리를 지난다
      var k = P.cross.indexOf(i), x = s[0], yA = P.px.bandTop, top = s[1] < e[1] ? s : e, bot = s[1] < e[1] ? e : s;
      var headDown = (bot === e && (f & 2)) || (bot === s && (f & 1)), headUp = (top === e && (f & 2)) || (top === s && (f & 1));
      if (P.via.length && k === 0) {
        P.viaX = x; P.dn = { x: x, y: bot[1] };
        lines += line([[x, yA], [x, P.px.top]], (headDown ? 2 : 0) | (headUp ? 1 : 0) | (f & 4), 'se-new');
        lines += line([[x, P.px.bottom], [x, bot[1]]], (headDown ? 2 : 0) | (headUp ? 1 : 0) | (f & 4), 'se-new');
      } else {
        var xj = P.px.left - 10 - 7 * k, y1 = P.px.top - 8, y2 = P.px.bottom + 8;
        lines += line([[x, yA], [x, y1], [xj, y1], [xj, y2], [x, y2], [x, bot[1]]], (headDown ? 2 : 0) | (headUp ? 1 : 0) | (f & 4), 'se-kept');
      }
    });

    // 신규 설비 상자, 유입원·유출처 상자, 화살표
    var boxesOut = [];
    placed.forEach(function (P) {
      var e = P.e, px = P.px, bx = P.slot.boxA, rowH = RH;
      px.bodyTop = px.top + (bx.hasStrip ? rowH : 0);
      // 발생물질 칸: 폐수 칸 + 추가 발생물질 칸(최대 2개)을 본체 높이에 똑같이 나눈다
      var cells = (e.ww === false ? [] : [{ key: 'ww', label: '폐수' }]).concat(extrasList(e).map(function (k) { return { key: k, label: k }; }));
      cells.forEach(function (z) { z.code = (e.codes && e.codes[z.key]) || ''; });
      P.cells = cells;

      cells.forEach(function (z, i) { z.y1 = Math.round(px.bodyTop + (px.bottom - px.bodyTop) * i / cells.length); z.y2 = Math.round(px.bodyTop + (px.bottom - px.bodyTop) * (i + 1) / cells.length); });
      var cls = 'se-eq' + (P.it.preview ? ' preview' : P.it.draft ? ' draft' : ' fixed');
      // 이 변경안의 신규 설비는 끌어서 다른 자리로 옮길 수 있다(data-drag="move", 사용자 요구 2026-12-10)
      over += '<g class="' + cls + '" data-eq="' + esc(e.id) + '"' + (P.it.draft && !P.it.preview ? ' data-drag="move"' : '') + '><rect x="' + px.left + '" y="' + px.top + '" width="' + (px.right - px.left) + '" height="' + (px.bottom - px.top) + '" fill="' + esc(e.color || P.slot.A.fill || '#FAFABF') + '"/>' +
        (bx.hasStrip ? '<path d="M' + px.left + ' ' + (px.top + rowH) + 'H' + px.right + '"/>' : '') +
        // 발생물질 칸(원본 엑셀 설비 상자와 같은 구분선): 폐수 칸은 항상 긋고, 폐기물 칸은 폐기물을 내보내는 설비만 흰색으로 그린다(사용자 요구 2026-12-03)
        (px.main < px.right ? '<path d="M' + px.main + ' ' + px.bodyTop + 'V' + px.bottom + '"/>' +
          cells.map(function (z, i) {
            return (z.key === '폐기물' ? '<path style="fill:#fff;stroke:none" d="' + rect(px.main + 0.7, z.y1 + 0.7, px.right - 1, z.y2 - (i === cells.length - 1 ? 1 : 0.7)) + '"/>' : '') +     // 폐기물 칸만 흰색
              (i ? '<path d="M' + px.main + ' ' + z.y1 + 'H' + px.right + '"/>' : '') +
              textEl((px.main + px.right) / 2, (z.y1 + z.y2) / 2 + (z.code ? -1 : 4), z.label, 'middle', z.label.length > 3 ? 8.5 : 10) +
              (z.code ? textEl((px.main + px.right) / 2, (z.y1 + z.y2) / 2 + 9, fit(z.code, px.right - px.main - 2, 7.5), 'middle', 7.5) : '');

          }).join('') : '') +
        textEl(px.left + 4, px.top + rowH * 0.5 + 4, e.id + (P.it.preview ? '' : P.it.draft ? '  (신규 · 변경안)' : '  (신규)'), '', 11) +
        // 본체 칸: 위에서부터 설비 목적 · 설비 이름 · 인허가 번호 · 용량 · 갯수 (원본 엑셀 설비 상자와 같은 순서)
        (e.permitName ? textEl((px.left + px.main) / 2, px.top + rowH * 1.5 + 4, fit(e.permitName, px.main - px.left - 6, 8), 'middle', 8) : '') +
        textEl((px.left + px.main) / 2, px.top + rowH * 2.5 + 4, fit(e.name || '(설비명)', px.main - px.left - 8), 'middle', 12, ' font-weight="700"') +
        textEl((px.left + px.main) / 2, px.top + rowH * 3.5 + 4, e.itemNo || '????', 'middle', 11) +
        textEl((px.left + px.main) / 2, px.top + rowH * 4.5 + 4, fit(e.capacity || '', px.main - px.left - 8), 'middle', 11) +
        textEl((px.left + px.main) / 2, px.top + rowH * 5.5 + 4, e.count || '', 'middle', 11) +
        // 더블클릭하면 오른쪽에 설비 정보 창이 열린다(사용자 요구 2026-12-10: 칸마다 뜨던 수정 창 대신 한 곳에서 본다)
        (!P.it.preview ? '<rect class="se-hit" x="' + px.left + '" y="' + px.top + '" width="' + (px.right - px.left) + '" height="' + (px.bottom - px.top) + '" data-eq="' + esc(e.id) + '"><title>더블클릭하면 설비 정보가 오른쪽에 열립니다' + (P.it.draft ? '. 끌면 다른 자리로 옮깁니다' : '') + '</title></rect>' : '') + '</g>';
      if (marks && !P.it.preview) {
        var rowsY = [];
        for (var q = 0; q < 6 && P.boxTop + q <= P.boxBottom; q++) rowsY.push(Y[P.boxTop + q] + rowH / 2);
        over += markSvg(marks, e.id, px.left, px.top, px.right, px.bottom, px.main, rowsY);
      }
      if (P.via.length && P.viaX === undefined) {      // 경유인데 원본에 A→B 화살표가 없으면 본체 가운데에 그린다
        var vx = (px.left + px.main) / 2;
        lines += line([[vx, px.bandTop], [vx, px.top]], 2, 'se-new');
        if (P.slot.boxB) { lines += line([[vx, px.bottom], [vx, Y[m(P.slot.boxB.top)]]], 2, 'se-new'); P.dn = { x: vx, y: Y[m(P.slot.boxB.top)] }; }
      }
      // 화살표가 나가고 들어오는 높이
      var ups = { 'in': [], out: [] }, downs = { 'in': [], out: [] };
      P.conns.forEach(function (c) {
        var f = refFmt[c.side], bw = X[f.right + 1] - X[f.left], bh;
        if (c.kind === 'band') c.row = P.boxTop + 1 + P.up + c.n * P.pitch;
        else c.row = m(c.p.box.row);
        c.yMid = Y[c.row + (f.h === 2 ? 1 : Math.round(f.h / 2)) + c.top2];            // 윗줄과 아랫줄의 경계
        bh = Y[c.row + f.h + c.top2 + c.bot2] - Y[c.row];

        c.box = { x: X[f.left], y: Y[c.row], w: bw, h: bh };
        c.yt = c.box.y + bh / 2;                               // 화살표는 상자 세로변의 가운데에 닿는다(원본 엑셀과 같은 방식, 사용자 요구 2026-12-03)
        if (c.side === 'out') return;
        if (c.kind === 'up') ups[c.side].push(c); else if (c.kind === 'down') downs[c.side].push(c);
      });
      // 유출은 세 방향으로 나간다: 물질수지(본체 아래), 폐수(폐수 칸), 폐기물(폐기물 칸). 방향은 배관마다 사용자가 정한다(box.lane)
      var lanes = { main: [] }, side = [];
      cells.forEach(function (z) { lanes[z.key] = []; });
      P.conns.forEach(function (c) { if (c.side === 'out') { c.lane = laneKey(e, c.p.box.lane); lanes[c.lane].push(c); if (c.lane !== 'main') side.push(c); } });
      cells.forEach(function (z) {
        lanes[z.key].sort(function (a, b) { return a.yt - b.yt; }).forEach(function (c, i, arr) { c.ye = z.y1 + (z.y2 - z.y1) * (i + 1) / (arr.length + 1); });
        // 한 칸에서 나가는 유출이 하나뿐이고 유출처 상자가 그 칸 높이 안에 있으면 꺾지 않고 직선으로 나간다(사용자 요구 2026-12-03)
        var one = lanes[z.key].length === 1 ? lanes[z.key][0] : null;
        if (one && one.yt > z.y1 + 2 && one.yt < z.y2 - 2) one.ye = one.yt;
      });
      var elbow = 0;
      side.forEach(function (c) { c.straight = Math.abs(c.ye - c.yt) < 3; if (c.straight) c.ye = c.yt; });
      side.filter(function (c) { return !c.straight; }).sort(function (a, b) { return Math.abs(b.ye - b.yt) - Math.abs(a.ye - a.yt); }).forEach(function (c) { c.tr = elbow++; });
      var mainTr = elbow;        // 물질수지 유출은 줄기 하나를 같이 쓴다
      lanes.main.forEach(function (c) { c.tr = mainTr; });
      ['in', 'out'].forEach(function (side) {
        // 위쪽 상자: 가까운(아래쪽) 상자일수록 낮은 높이에서 나가고 세로 구간은 바깥쪽 → 서로 겹치지 않는다
        ups[side].sort(function (a, b) { return a.yt - b.yt; }).forEach(function (c, i, arr) { c.ye = Y[P.boxTop + 1 + i] + rowH / 2; c.tr = i; });
        downs[side].sort(function (a, b) { return a.yt - b.yt; }).forEach(function (c, i, arr) { c.ye = Y[P.boxTop + 1 + P.up + P.pitch * P.band + i] + rowH / 2; c.tr = arr.length - 1 - i; });
      });
      P.conns.forEach(function (c) {
        var p = c.p, isIn = c.side === 'in', other = isIn ? (p.from || p.fromLabel) : (p.to || p.toLabel), b = c.box;
        var info = c.info, rf = refFmt[c.side], unit = b.w / (REF_COLS[0] + REF_COLS[1] + REF_COLS[2]);
        // 왼쪽 칸 · 공백 · 오른쪽 칸: 같은 시트의 기존 상자가 세 열이면 그 열 경계를, 아니면 엑셀 규격 비율(6 : 0.54 : 15)을 쓴다
        var three = rf.right - rf.left === 2, xl2 = three ? X[rf.left + 1] : b.x + unit * REF_COLS[0], xr1 = three ? X[rf.right] : b.x + unit * (REF_COLS[0] + REF_COLS[1]);
        // 칸 하나의 글자: 크기 7, " ~ "가 있으면 두 줄. shrink 면 엑셀의 "셀에 맞춤"처럼 칸 너비에 맞게 줄인다
        var fz = rf.z || {}, cellText = function (str, x1, x2, y1, y2, z0, shrink) {
          str = String(str || '');
          var parts = tilde(str) ? [str.slice(0, str.indexOf('~') + 1).trim(), str.slice(str.indexOf('~') + 1).trim()].filter(Boolean) : [str], z = z0 || REF_FONT, real = 0, cw = x2 - x1 - 4;
          if (shrink) { parts.forEach(function (q) { real = Math.max(real, realW(q, z, false)); }); if (real > cw && cw > 4) z = Math.max(3, Math.floor(z * cw / real * 10) / 10); }
          return parts.map(function (q, qi) { return textEl((x1 + x2) / 2, (y1 + y2) / 2 + (qi - (parts.length - 1) / 2) * (REF_ROW * 0.75) + z * 0.36, q, 'middle', z); }).join('');
        };
        // 유입원·유출처 상자: 좌상단 설비 번호 · 우상단 인허가 번호 · 좌하단 엑셀 시트명 · 우하단 설비 목적 (원본 엑셀과 같은 자리)
        over += '<g class="se-ref' + (P.it.draft ? ' draft' : '') + '"' + (P.it.draft ? ' data-drag="box" data-uid="' + esc(p.uid) + '"' : '') + ' data-other="' + esc((isIn ? p.from : p.to) || '') + '"><rect x="' + b.x + '" y="' + b.y + '" width="' + b.w + '" height="' + b.h + '"/>' +
          (P.it.draft ? '<title>끌어서 옮깁니다. 더블클릭하면 그 설비가 있는 공정·시트로 가고, Alt+더블클릭하면 상자 글자를 고칩니다</title>' : '') +
          cellText(info.id || '(미지정)', b.x, xl2, b.y, c.yMid, fz.tl) + cellText(info.itemNo, xr1, b.x + b.w, b.y, c.yMid, fz.tr) +
          cellText(info.sheet, b.x, xl2, c.yMid, b.y + b.h, fz.bl) + cellText(info.purpose, xr1, b.x + b.w, c.yMid, b.y + b.h, fz.br, true) + '</g>';
        var label = (p.material || '') + (p.amount === null || p.amount === undefined ? '' : ' ' + fmt(p.amount) + '톤/일');
        var pts, edge = isIn ? px.left : px.right, far = isIn ? b.x + b.w : b.x;
        var tx = isIn ? px.left - 16 - 11 * (c.tr || 0) : px.right + 16 + 11 * (c.tr || 0);
        if (isIn) pts = c.kind === 'band' ? [[far, c.yt], [edge, c.yt]] : [[far, c.yt], [tx, c.yt], [tx, c.ye], [edge, c.ye]];
        else if (c.lane === 'main') {         // 물질수지: 본체 아랫변에서 나와 유출처 상자로 돌아 들어간다
          // 아래 설비로 내려가는 화살표가 있으면 그 화살표의 중간에서 가로로 한 번만 갈라져 나오고(원본 엑셀 방식), 유출처가 여럿이면 그 한 줄기에서 다시 직각으로 갈라진다. 대각선은 쓰지 않는다(사용자 요구 2026-12-03)
          if (P.dn) { var ymid = Math.round((px.bottom + P.dn.y) / 2); pts = [[P.dn.x, ymid], [tx, ymid], [tx, c.yt], [far, c.yt]]; }
          // 아래 설비로 나가는 것이 없고 우측으로만 나가면 본체 아랫변에서 내려와 오른쪽으로 꺾는 "ㄴ" 모양(사용자 결정 2026-12-03). 발생물질 칸에서는 출발하지 않는다.
          // 유출처 상자가 설비 아랫변보다 위에 있으면 ㄴ 으로는 닿을 수 없어 아래로 조금 내려온 뒤 오른쪽에서 올라간다.
          else { var xm = Math.max(px.left + 8, px.main - 12), yd = px.bottom + 6; pts = c.yt > px.bottom + 4 ? [[xm, px.bottom], [xm, c.yt], [far, c.yt]] : [[xm, px.bottom], [xm, yd], [tx, yd], [tx, c.yt], [far, c.yt]]; }
        }
        else pts = c.straight ? [[edge, c.yt], [far, c.yt]] : [[edge, c.ye], [tx, c.ye], [tx, c.yt], [far, c.yt]];
        lines += line(pts, 2, 'se-new', ' data-pipe="' + esc(p.uid) + '"');
        // 물질·유량 글자: 유입은 원본처럼 상자 아래 오른쪽 끝, 유출은 화살표 위 유출처 상자 앞
        over += textEl(isIn ? far - 4 : far - 8, isIn ? b.y + b.h + 12 : c.yt - 4, label, 'end', 11, ' class="se-lbl"');
        c.label = label;
        boxesOut.push({ uid: p.uid, side: c.side, row: c.row, kind: c.kind, pts: pts });
      });
      P.via.forEach(function (p, i) {
        if (p.to !== e.id) return;
        over += textEl((P.viaX === undefined ? (px.left + px.main) / 2 : P.viaX) + 8, px.top - 6 - i * 12, (p.material || '') + (p.amount === null ? '' : ' ' + fmt(p.amount) + '톤/일'), '', 11, ' class="se-lbl"');
      });
    });

    // 기존 설비 상자: 더블클릭 영역과 표시(폐쇄 가로줄 · 미계산·수지 불일치·증가량 글자). 색은 쓰지 않는다(색 표시는 흐름도에서만)
    // 기존 유입원·유출처 상자: 더블클릭하면 그 설비가 있는 공정·시트로 간다(사용자 요구 2026-12-10)
    if (marks) (L.refs || []).forEach(function (r) {
      var rf0 = refFormat(L, hdr, r[0]), c1 = rf0 ? rf0.left : r[1], c2 = rf0 ? rf0.right : r[1], rid = '';
      L.tx.forEach(function (t) {
        if (rid || t[0] < r[2] || t[0] > r[3] || t[1] < c1 || t[1] > c2) return;
        var mm = String(t[2] || '').match(/[A-Z]-[A-Z]{2}\d{5,6}/);
        if (mm) rid = mm[0];
      });
      var rx1 = X[c1], rx2 = X[c2 + 1], ry1 = Y[m(r[2])], ry2 = Y[m(r[3]) + 1];
      if (!rid || !(rx2 > rx1) || !(ry2 > ry1)) return;
      over += '<rect class="se-refx" x="' + rx1 + '" y="' + ry1 + '" width="' + (rx2 - rx1) + '" height="' + (ry2 - ry1) + '" data-other="' + esc(rid) + '"><title>더블클릭하면 ' + esc(rid) + ' 설비가 있는 공정·시트로 갑니다</title></rect>';
    });
    if (marks) blocks.forEach(function (bl) {
      var bx = blockBox(L, hdr, bl);
      var x1 = X[bx.left], x2 = X[bx.outer + 1], y1 = Y[m(bx.top)], y2 = Y[m(bx.bottom) + 1], rowsY = [];
      if (!(x2 > x1) || !(y2 > y1)) return;
      for (var r = bx.top; r <= Math.min(bx.bottom, bx.top + 6); r++) {
        if ((g.textRows[r] || []).some(function (c) { return c >= bx.left && c <= bx.main; })) rowsY.push((Y[m(r)] + Y[m(r) + 1]) / 2);
      }
      over += '<rect class="se-blk" x="' + x1 + '" y="' + y1 + '" width="' + (x2 - x1) + '" height="' + (y2 - y1) + '" data-blk="' + esc(bl.id) + '"><title>더블클릭하면 설비 정보가 오른쪽에 열립니다</title></rect>' +
        markSvg(marks, bl.id, x1, y1, x2, y2, X[bx.main + 1], rowsY);
    });

    var svg = '<defs><marker id="seHead" markerUnits="userSpaceOnUse" markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto-start-reverse"><path d="M0 0L9 4.5L0 9Z"/></marker></defs>' +
      '<rect width="' + W + '" height="' + H + '" fill="#fff"/>' +
      Object.keys(fills).map(function (c) { return '<path fill="' + c + '" d="' + fills[c] + '"/>'; }).join('') +
      '<path class="se-border" d="' + border + '"/><g class="se-text">' + texts + '</g>' + lines + over;

    // 끌어다 놓을 때 쓸 삽입 자리의 화면 좌표
    slots.forEach(function (s) {
      var after = placed.filter(function (P) { return P.slot === s; });
      s.x1 = X[s.boxA.left]; s.x2 = X[s.boxA.outer + 1];
      s.y1 = Y[m(s.boxA.bottom) + 1];
      s.y2 = s.boxB ? Y[m(s.boxB.top)] : s.y1 + 50;
      if (after.length) s.y2 = Math.max(s.y2, s.y1 + 20);
    });
    return { svg: svg, W: W, H: H, X: X, Y: Y, rowsNew: rowsNew, slots: slots, placed: placed, refFmt: refFmt, hdr: hdr, L: L, boxes: boxesOut, map: map, lines: outLines, handled: handled, rowH: RH };
  }

  /* ---------- 화면 ---------- */

  function se(ui) {
    if (!ui.se) ui.se = { file: 0, sheet: 0, zoom: 1, pick: true, ghost: false, modal: null, form: null, pending: null, scroll: [0, 0] };
    return ui.se;
  }
  function sheetOf(s) {
    var d = project().flowsheets, f = d && d.files[s.file];
    if (!f) return null;
    var visible = f.sheets.filter(function (x) { return !x.hidden; });
    var sh = visible[s.sheet] || visible[0];
    return sh ? { file: f, sheet: sh, visible: visible, L: (KIP.FLOWSHEET_LAYOUT || {})[f.fileName + '|' + sh.name] || null } : null;
  }
  // 이 시트에 놓인 신규 설비: 확정 설계에 들어간 것 + 지금 변경안의 것 (+ 끌고 있는 임시 상자)
  // skip: 끌어서 옮기는 중인 설비 번호(원래 자리에서는 빼고 그린다)
  function itemsFor(ctx, req, preview, skip) {
    var d = project().changes.design, items = [];
    function here(e) { return e.id !== skip && e.place && e.place.file === ctx.file.fileName && e.place.sheet === ctx.sheet.name; }
    d.equipment.filter(here).forEach(function (e) {
      items.push({ e: e, draft: false, pipes: d.pipes.map(function (p) { return { uid: p.key, from: p.from, to: p.to, fromLabel: p.fromLabel, toLabel: p.toLabel, material: p.material, amount: p.amount, box: p.box, via: p.via }; }) });
    });
    req.addEquipment.filter(here).forEach(function (e) { items.push({ e: e, draft: true, pipes: req.addPipes }); });
    if (preview) items.push({ e: { id: preview.id || '신규 설비', name: preview.name || '여기에 넣기', itemNo: '', capacity: '', count: '', color: '', place: { after: preview.after } }, draft: true, preview: true, pipes: [] });
    return items;
  }
  function nodesOf(b, req) {
    var n = {};
    Object.keys(b.nodes).forEach(function (id) { n[id] = b.nodes[id]; });
    req.addEquipment.forEach(function (e) { if (e.id) n[e.id] = { name: e.name, isNew: true }; });
    return n;
  }
  function svgHtml(scene, zoom) {
    return '<svg class="se-svg" width="' + Math.round(scene.W * zoom) + '" height="' + Math.round(scene.H * zoom) + '" viewBox="0 0 ' + scene.W + ' ' + scene.H + '" xmlns="http://www.w3.org/2000/svg">' + scene.svg + '</svg>';
  }

  function html(req, b, ui, computed) {
    var s = se(ui), d = project().flowsheets;
    var out = '<section class="block request se"><h3>① 설비 배치 <small>엑셀 시트와 같은 배치에서 설비를 끌어다 놓고 유입·유출을 연결합니다. 유량은 다음 단계에서 정합니다.</small></h3><div class="rq-body">';
    if (!d) return out + '<p class="empty">공정도 데이터가 없습니다.</p></div></section>';
    var ctx = sheetOf(s);
    if (!ctx) return out + '<p class="empty">시트가 없습니다.</p></div></section>';
    // 공정·시트는 왼쪽 목록에서 고른다(사용자 요구 2026-12-02: 위쪽 공정·시트 단추 삭제). 여기에는 지금 시트 이름과 크기 조절만 둔다.
    // 설비 찾기(사용자 요구 2026-12-10): 창을 띄우지 않고 여기서 바로 찾는다. 고르면 그 설비가 있는 시트로 옮겨 가고 오른쪽에 설비 정보가 열린다.
    // 수정 모드: 켜 두면 시트에서 설비를 한 번만 눌러도 설비 정보가 열린다(끄면 더블클릭).
    out += '<div class="rq-row se-pick">' + (KIP.requestView.trailCount() ? '<button class="small" data-act="rq-back" title="방금 보던 공정·시트와 설비로 돌아갑니다">← 이전 화면</button> ' : '') + '<b>' + esc(ctx.sheet.name) + '</b> <small>' + esc(ctx.file.fileName.replace(/\.xlsx$/i, '')) + '</small>' +
      findHtml(ui) +
      '<span class="spacer"></span><span>크기 <button class="small" data-act="se-zoom" data-d="-0.1">−</button> <b>' + Math.round(s.zoom * 100) + '%</b> <button class="small" data-act="se-zoom" data-d="0.1">＋</button></span></div>';

    // 유량 계산 결과: 설비 배치에서도 수지 불일치·증가량·기준 초과를 보여 준다(사용자 요구 2026-12-10, 전에는 흐름도에만 있었다)
    var result = computed || KIP.redistribute.compute(b, req), marks = marksOf(result, req, s.panel ? s.panel.id : '');
    out += balanceHtml(result, marks);

    var nodes = nodesOf(b, req), mine = req.addEquipment.filter(function (e) { return e.place; });
    // 도구 영역 접기(사용자 요구 2026-12-10): 단추로 오른쪽 끝에 접어 둔다. 단추를 누르기 전에는 설비 정보 창이 열리면 접히고 닫으면 펴진다
    var sideOff = s.sideOff !== undefined ? s.sideOff : !!s.panel;
    var side = '<aside class="se-side"><button class="small se-fold" data-act="se-side-toggle" title="도구 영역을 오른쪽 끝으로 접습니다">도구 접기 ▸</button><button class="primary" data-act="se-add"' + (s.ghost ? ' disabled' : '') + '>＋ 설비 추가</button>';
    if (s.ghost) {
      side += '<div class="se-chip eq" data-drag="eq"><b>신규 설비</b><small>이 상자를 시트의 설비와 설비 사이로 끌어다 놓으세요</small></div>' +
        '<button class="small" data-act="se-ghost-cancel">취소</button>';
    }
    side += KIP.equipUpload.sideHtml(req) + '<h4>이 변경안의 신규 설비</h4>';
    if (!mine.length) side += '<p class="empty">아직 없습니다. <b>＋ 설비 추가</b>를 누르면 임시 상자가 생깁니다.</p>';
    // 유입 설비 후보(사용자 요구 2026-12-02): 그 물질을 "수치가 있는 배관"으로 내보내는 설비만. (필요시) 배관으로만 내보내는 설비는 확정 물량이 없어 뺀다.
    var upLists = {}, upCount = {}, upHtml = '';
    function upList(mat) {
      if (upLists[mat]) return upLists[mat];
      var id = upLists[mat] = 'seUp' + Object.keys(upLists).length, sum = {};
      upCount[mat] = sum;
      b.pipes.forEach(function (x) { if (x.from && x.material === mat && x.amount !== null && x.amount !== undefined && nodes[x.from]) sum[x.from] = (sum[x.from] || 0) + x.amount; });
      req.addPipes.forEach(function (x) { if (x.from && x.material === mat && !b.nodes[x.from] && nodes[x.from] && sum[x.from] === undefined) sum[x.from] = null; });
      upHtml += '<datalist id="' + id + '">' + Object.keys(sum).sort().map(function (k) {
        return '<option value="' + esc(k) + '">' + esc((nodes[k].name || '') + (sum[k] === null ? ' · 신규' : ' · 최대 ' + fmt(Math.round(sum[k] * 1e6) / 1e6))) + '</option>';
      }).join('') + '</datalist>';
      return id;
    }
    // 유입원 추가의 "대상" 칸: 물질을 먼저 정했으면 그 물질을 수치 배관으로 내보내는 설비만 목록에 건다(사용자 요구 2026-12-02)
    function targetField(form) {
      var mat = form.side === 'in' && !upstreamId(form, nodes) ? String(form.matText || '').trim() : '', list = 'seNodes', note = '';
      if (mat) {
        list = upList(mat);
        var cnt = Object.keys(upCount[mat]).length;
        note = '<small class="' + (cnt ? '' : 'se-max over') + '">' + (cnt ? esc(mat) + ' 을(를) 수치 배관으로 내보내는 설비 ' + cnt + '개만 목록에 나옵니다.' : esc(mat) + ' 을(를) 수치 배관으로 내보내는 설비가 없습니다.') + '</small>';
      }
      return '<label>대상 <input id="seTarget" list="' + list + '" placeholder="설비 번호 또는 외부 이름" size="18" value="' + esc(form.targetText || '') + '"></label>' + note;
    }
    mine.forEach(function (e) {
      var here = ctx && e.place.file === ctx.file.fileName && e.place.sheet === ctx.sheet.name;
      side += '<div class="se-card"><div class="se-card-head"><b>' + esc(e.id) + '</b> ' + esc(e.name) + (KIP.equipUpload.canPutBack(req, e.id) ? '<button class="small" data-act="se-up-back" data-id="' + esc(e.id) + '" title="이 설비와 배관을 배치 대기 목록으로 되돌립니다. 다른 시트나 자리에 다시 놓을 때 씁니다">대기로</button>' : '') + '<button class="small" data-act="se-del-eq" data-id="' + esc(e.id) + '" title="이 설비와 연결을 지웁니다">✕</button></div>' +
        '<small>' + esc(e.place.sheet) + (e.capacity ? ' · ' + esc(e.capacity) : '') + (e.count ? ' · ' + esc(e.count) : '') + '</small>';
      req.addPipes.forEach(function (p) {
        if (p.from !== e.id && p.to !== e.id) return;
        var isIn = p.to === e.id, other = isIn ? (p.from || p.fromLabel || '외부') : (p.to || p.toLabel || '외부');
        // 배치 단계에서는 유입·유출 "설비"만 고친다(사용자 요구 2026-12-02). 유량은 다음 단계(유량 조정)에서 정하므로 여기서는 보여 주기만 한다.
        // 경유 배관은 기존 배관을 넘겨받은 것이라 상대 설비를 바꿀 수 없다(바꾸려면 설비를 지우고 다시 놓는다).
        side += '<div class="se-pipe"><span class="' + (isIn ? 'in' : 'out') + '">' + (isIn ? '유입 ← ' : '유출 → ') +
          (p.via ? esc(other) : '<input class="se-other" data-seo="' + esc(p.uid) + '" data-eq="' + esc(e.id) + '" list="' + (isIn ? upList(p.material) : 'seNodes') + '" value="' + esc(other) + '" size="12" title="' + (isIn ? '유입' : '유출') + ' 설비 번호 또는 외부 이름을 고칩니다">') + '</span> ' +
          '<button class="small" data-act="se-del-pipe" data-uid="' + esc(p.uid) + '">✕</button>' +
          (!isIn && !p.via && p.box ? laneSelect(e, p.box.lane, ' class="se-lane" data-sel="' + esc(p.uid) + '" title="설비 상자의 어느 쪽에서 나가는지"') : '') +
          // 유량: 경유 배관은 기존 배관 유량을 그대로 넘겨받으므로 보여 주기만 하고, 새로 만든 연결은 여기서도 적을 수 있다
          // (사용자 요구 2026-12-02: 카드에서 유입·유출량을 정하는 칸이 필요. 같은 값은 ② 유량 조정 표에서도 고칠 수 있다)
          '<em>' + esc(p.material) + (p.via ? ' · 경유' + (p.amount === null ? '' : ' · ' + fmt(p.amount) + ' 톤/일')
            : ' · <input class="se-amt" data-sea="' + esc(p.uid) + '" value="' + (p.amount === null ? '' : p.amount) + '" inputmode="decimal" placeholder="' + (isIn ? '유입량' : '유출량') + '" size="8" title="' + (isIn ? '유입량' : '유출량') + '(톤/일). 비워 두면 변경안 흐름도에서 정합니다."> 톤/일') + '</em>' + maxNote(p, isIn, b) + '</div>';
      });
      // 추가 발생물질: 체크하면 종류를 고른다(최대 2개 = 폐수까지 3종). 종류는 원본 엑셀 15개 파일의 발생물질 칸에 나오는 것(폐수 외 3가지)
      var exs = extrasList(e);
      side += '<label class="chk se-waste"><input type="checkbox" data-sew="' + esc(e.id) + '"' + (exs.length ? ' checked' : '') + '> 추가 발생물질</label>' +
        (exs.length ? [0, 1].map(function (i) {
          return ' <select class="se-extra" data-sex="' + esc(e.id) + '" data-i="' + i + '" title="' + (i ? '세 번째 발생물질 칸(없으면 비워 둡니다)' : '폐수 칸 아래에 생기는 발생물질 칸의 종류') + '">' +
            (i ? '<option value="">(없음)</option>' : '') + KIP.changes.EXTRA_KINDS.filter(function (k) { return k === exs[i] || exs.indexOf(k) === -1; }).map(function (k) {
              return '<option value="' + esc(k) + '"' + (k === exs[i] ? ' selected' : '') + '>' + esc(k) + '</option>';
            }).join('') + '</select>';
        }).join('') : '');
      if (here) {
        side += '<div class="se-card-btns"><button class="small" data-act="se-conn" data-id="' + esc(e.id) + '" data-side="in">＋ 유입원</button> <button class="small" data-act="se-conn" data-id="' + esc(e.id) + '" data-side="out">＋ 유출처</button></div>';
        if (s.form && s.form.eq === e.id) {
          side += '<div class="se-form"><b>' + (s.form.side === 'in' ? '유입원' : '유출처') + ' 추가</b>' +
            targetField(s.form) +
            matField(s.form, b, req, nodes) +
            (s.form.side === 'out' ? '<label>나가는 방향 ' + laneSelect(e, s.form.lane, ' id="seLane"') + '</label>' : '') +
            '<label>' + (s.form.side === 'in' ? '유입량' : '유출량') + ' (톤/일) <input id="seAmt" inputmode="decimal" placeholder="비우면 흐름도에서 정함" size="18" value="' + esc(s.form.amtText || '') + '"></label>' +
            '<div><button class="small primary" data-act="se-form-ok">임시 상자 만들기</button> <button class="small" data-act="se-form-cancel">취소</button></div></div>';
        }
        if (s.pending && s.pending.eq === e.id) {
          side += '<div class="se-chip ref" data-drag="box"><b>' + esc(s.pending.target) + '</b><small>' + (s.pending.side === 'in' ? '유입원' : '유출처') + ' · ' + esc(s.pending.material) + (s.pending.amount === null || s.pending.amount === undefined ? '' : ' · ' + fmt(s.pending.amount) + ' 톤/일') +
            '<br>시트의 ' + (s.pending.side === 'in' ? '왼쪽 유입 영역' : '오른쪽 최종처리 영역') + '으로 끌어다 놓으세요</small></div><button class="small" data-act="se-pending-cancel">취소</button>';
        }
      } else side += '<small>다른 시트에 있습니다.</small>';
      side += '</div>';
    });
    side += '<div class="se-next"><button class="primary" data-act="rq-step" data-step="review">변경안 흐름도로 →</button><small>배치와 연결이 끝나면 흐름도에서 배관별 유량을 확인하고 고칩니다.</small></div></aside>';

    // 설비 정보 창이 열려 있는 동안에는 오른쪽 도구 영역(신규 설비 목록)을 접어 시트 자리를 남긴다
    if (sideOff) side = '<aside class="se-side off"><button class="small se-fold" data-act="se-side-toggle" title="도구 영역(설비 추가 · 신규 설비 목록)을 폅니다">◂<span>도구</span></button></aside>';
    out += '<div class="se-main">';
    if (!ctx.L || !(ctx.sheet.header || ctx.L.header)) {
      cur = null;
      out += '<div class="se-wrap"><p class="empty">이 시트는 배치 정보가 없어 그릴 수 없습니다(직접 불러온 엑셀이거나 표준 양식이 아닌 시트).</p></div>';
    } else {
      refIdx = KIP.equipEdit ? KIP.equipEdit.index(req) : {};
      var scene = buildScene(ctx.L, ctx.sheet, itemsFor(ctx, req, null), nodes, marks);

      cur = { scene: scene, ctx: ctx, req: req, b: b, ui: ui, nodes: nodes, marks: marks };
      out += '<div class="se-wrap' + (s.pick ? ' picking' : '') + '"><div class="se-inner">' + svgHtml(scene, s.zoom) + '<div class="se-ghostbox"></div></div></div>';
    }
    // 설비 정보 창은 시트를 덮지 않고 옆에서 밀어낸다(사용자 요구 2026-12-10). 왼쪽 가장자리를 끌어 폭을 조절한다
    out += side + (s.panel ? panelHtml(s.panel, req, b, result, ctx) : '') + '</div>';
    if (s.modal) out += modalHtml(s.modal, b);
    if (s.upload) out += KIP.equipUpload.modalHtml(s.upload);
    if (s.edit) out += editHtml(s.edit, req);

    var mats = {};
    b.pipes.forEach(function (x) { if (x.material) mats[x.material] = true; });
    out += '<datalist id="seNodes">' + Object.keys(nodes).sort().map(function (id) { return '<option value="' + esc(id) + '">' + esc(nodes[id].name || '') + '</option>'; }).join('') + '</datalist>' +
      '<datalist id="seMats">' + Object.keys(mats).sort().map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist>' + upHtml;
    return out + '</div></section>';
  }

  /* ---------- 설비별 표시와 설비 정보 창(오른쪽 슬라이드) ---------- */

  var SAME = 0.0051;
  function val0(x) { return x === null || x === undefined ? 0 : x; }
  function r6(v) { return Math.round(v * 1e6) / 1e6; }
  function closedMap(req) {
    var m = {}, d = project().changes.design;
    Object.keys(d.removedEquipment || {}).forEach(function (id) { if (d.removedEquipment[id]) m[id] = true; });
    (req.removeEquipment || []).forEach(function (id) { m[id] = true; });
    return m;
  }
  // 설비 상자 위에 적을 표시: 폐쇄 · 물질수지 미계산 · 수지 불일치 · 기존 대비 증가량 · 인허가 기준 초과
  function marksOf(result, req, sel) {
    var notes = {}, overBy = {};
    function note(id, t) { (notes[id] = notes[id] || []).push(t); }
    result.all.forEach(function (x) { if (x.over > 0) { if (x.p.from) overBy[x.p.from] = (overBy[x.p.from] || 0) + 1; if (x.p.to) overBy[x.p.to] = (overBy[x.p.to] || 0) + 1; } });
    result.nodes.forEach(function (n) {
      if (n.removed) return;
      if (!n.exempt && Math.abs(n.gap) > SAME && !(n.loop && !n.isNew)) note(n.id, '수지 불일치 · ' + (n.gap > 0 ? '입량 ' : '출량 ') + fmt(Math.abs(n.gap)) + ' 많음');
      if (!n.isNew) {
        var inc = [];
        if (n.inNow - n.inOld > SAME) inc.push('입량 +' + fmt(r6(n.inNow - n.inOld)));
        if (n.outNow - n.outOld > SAME) inc.push('출량 +' + fmt(r6(n.outNow - n.outOld)));
        if (inc.length) note(n.id, '▲ ' + inc.join(' · ') + (overBy[n.id] ? ' · 기준 초과' : ''));
      }
    });
    return { closed: closedMap(req), exempt: result.exempt || {}, notes: notes, sel: sel || '' };
  }
  function balanceHtml(result, marks) {
    var bad = result.nodes.filter(function (n) { return !n.removed && !n.exempt && Math.abs(n.gap) > SAME && !(n.loop && !n.isNew); });
    var over = result.all.filter(function (x) { return x.over > 0; });
    var errors = result.issues.filter(function (x) { return x.level === 'error'; });
    if (!bad.length && !over.length && !errors.length) return '';
    return '<div class="se-bal">' +
      (bad.length ? '<span class="pill error">수지 불일치 설비 ' + bad.length + '</span> ' + bad.slice(0, 6).map(function (n) {
        return '<a data-act="se-panel-open" data-id="' + esc(n.id) + '">' + esc(n.id + (n.name ? ' ' + n.name : '')) + '</a> <small>' + (n.gap > 0 ? '입량이 ' : '출량이 ') + fmt(Math.abs(n.gap)) + ' 많음</small>';
      }).join(' · ') + (bad.length > 6 ? ' 외 ' + (bad.length - 6) + '개' : '') : '') +
      (over.length ? ' <span class="pill warn">인허가 기준 초과 배관 ' + over.length + '</span>' : '') +
      (errors.length ? ' <span class="pill error">확정 불가 ' + errors.length + '</span> <small>자세한 내용은 ② 변경안 흐름도에서 확인합니다</small>' : '') + '</div>';
  }

  // 발생물질 번호(폐수 W- · 폐기물 Ws- · 소음진동 N- · 대기 A-): 같은 공정(엑셀 파일)에 이미 적힌 번호를 내림차순으로 모은다
  // 기존 설비의 배출 번호 수정 항목(변경 요청의 editEquipment 에 담는다)
  var EM_FIELD = { ww: 'wwCode', '폐기물': 'wasteCode', '소음진동': 'noiseCode', '대기': 'airCode' };
  function emKind(label) { return /폐수/.test(label) ? 'ww' : /폐기물/.test(label) ? '폐기물' : /소음|진동/.test(label) ? '소음진동' : /대기/.test(label) ? '대기' : ''; }
  var CODE_PREFIX = { ww: 'W', '폐기물': 'Ws', '소음진동': 'N', '대기': 'A' }, codeCache = { data: null, byFile: {} };
  function codesIn(fileName, req) {
    var d = project().flowsheets;
    if (codeCache.data !== d) codeCache = { data: d, byFile: {} };
    var base = codeCache.byFile[fileName];
    if (!base) {
      base = codeCache.byFile[fileName] = {};
      var f = d && d.files.filter(function (x) { return x.fileName === fileName; })[0];
      if (f) f.sheets.forEach(function (sh) {
        var L = (KIP.FLOWSHEET_LAYOUT || {})[fileName + '|' + sh.name];
        if (L) L.tx.forEach(function (t) { var mm = /^\s*([A-Za-z]{1,3})-(\d{4,})\s*$/.exec(String(t[2])); if (mm) (base[mm[1]] = base[mm[1]] || {})[mm[1] + '-' + mm[2]] = true; });
      });
    }
    var out = {};
    Object.keys(base).forEach(function (p) { out[p] = Object.keys(base[p]); });
    // 확정된 신규 설비와 이 변경안의 신규 설비에 적은 번호도 넣는다
    project().changes.design.equipment.concat(req.addEquipment).forEach(function (e) {
      if (!e.place || e.place.file !== fileName) return;
      Object.keys(e.codes || {}).forEach(function (k) { var mm = /^([A-Za-z]{1,3})-(\d{4,})$/.exec(String(e.codes[k]).trim()); if (mm && (out[mm[1]] = out[mm[1]] || []).indexOf(mm[0]) === -1) out[mm[1]].push(mm[0]); });
    });
    // 기존 설비의 배출 번호를 고친 것(확정 · 이 변경안)
    [project().changes.design.equipmentEdits || {}, req.editEquipment || {}].forEach(function (m) {
      Object.keys(m).forEach(function (eid) {
        if (!refIdx[eid] || refIdx[eid].file !== fileName) return;
        Object.keys(EM_FIELD).forEach(function (k) { var mm = /^([A-Za-z]{1,3})-(\d{4,})$/.exec(String(m[eid][EM_FIELD[k]] || '').trim()); if (mm && (out[mm[1]] = out[mm[1]] || []).indexOf(mm[0]) === -1) out[mm[1]].push(mm[0]); });
      });
    });
    Object.keys(out).forEach(function (p) { out[p].sort(function (a, b2) { return Number(b2.split('-')[1]) - Number(a.split('-')[1]); }); });
    return out;
  }
  function nextCode(list, prefix) {
    if (!list || !list.length) return '';
    var digits = list[0].split('-')[1], n = String(Number(digits) + 1);
    while (n.length < digits.length) n = '0' + n;
    return prefix + '-' + n;
  }
  // 기존 설비 상자의 발생물질 칸에 적힌 글자(이름과 번호)를 원본 시트에서 읽는다
  function sheetEmissions(info) {
    var d = project().flowsheets, f = d && d.files[info.fi], sh = f && f.sheets[info.si];
    var L = sh && (KIP.FLOWSHEET_LAYOUT || {})[f.fileName + '|' + sh.name], hdr = sh && (sh.header || (L && L.header));
    var blk = sh && sh.blocks.filter(function (x) { return x.id === info.id; })[0];
    return L && hdr && blk ? emissionsOf(L, hdr, blk) : [];
  }
  // 지금 고칠 수 있는 범위(2026-12-10): 원본에 번호가 적힌 칸, 종류(폐수·폐기물·소음진동·대기)마다 첫 칸 하나.
  // 남겨 둔 여지(담당자 요청): ① 번호 없는 발생물질에 번호 넣기 ② 같은 종류의 두 번째 칸 ③ 기존 설비에 발생물질 넣기·빼기.
  //   넓힐 때 고칠 곳은 sql/module-kip/README.md 의 "나중에 넓힐 곳"에 적어 두었다. 화면은 x.field 를 정하는 아래 한 줄만 바꾸면 된다.
  // [{ label, code, r, c(번호가 적힌 칸), both(이름과 번호가 한 칸), field(고칠 수 있는 항목. 종류마다 번호가 있는 첫 칸만) }]
  function emissionsOf(L, hdr, blk) {
    var bx = blockBox(L, hdr, blk), out = [], seen = {};
    L.tx.filter(function (t) { return t[0] >= bx.top && t[0] <= bx.bottom && t[1] > bx.main && t[1] <= bx.outer; }).sort(function (a, c) { return a[0] - c[0]; }).forEach(function (t) {
      var text = String(t[2]).trim(), both = /^(.*?)\s+([A-Za-z]{1,3}-\d{4,})$/.exec(text);      // 이름과 번호가 한 칸에 줄바꿈으로 함께 적힌 시트도 있다
      if (both) out.push({ label: both[1].trim(), code: both[2], r: t[0], c: t[1], both: true, text: String(t[2]) });
      else if (/^[A-Za-z]{1,3}-\d{4,}$/.test(text) && out.length && !out[out.length - 1].code) { var last = out[out.length - 1]; last.code = text; last.r = t[0]; last.c = t[1]; last.text = String(t[2]); }
      else if (text) out.push({ label: text, code: '' });
    });
    out.forEach(function (x) { var k = emKind(x.label), f = k && EM_FIELD[k]; if (f && x.code && !seen[f]) { seen[f] = true; x.field = f; } });
    return out;
  }
  // 기존 설비의 지금 배출 번호 { 항목: 번호 } (원본 시트 + 확정된 수정)
  function emissionCodes(id) {
    var info = KIP.equipEdit.index(null)[id], out = {}, dEd = (project().changes.design.equipmentEdits || {})[id] || {};
    if (info && info.kind === 'sheet') sheetEmissions(info).forEach(function (x) { if (x.field) out[x.field] = dEd[x.field] !== undefined ? dEd[x.field] : x.code; });
    return out;
  }
  function setEmCode(req, id, info, f, v) {
    var em = sheetEmissions(info).filter(function (x) { return x.field === f; })[0];
    if (!em) return;
    var dEd = (project().changes.design.equipmentEdits || {})[id] || {}, base = dEd[f] !== undefined ? dEd[f] : em.code;
    req.editEquipment = req.editEquipment || {};
    var ed = req.editEquipment[id] || {};
    if (!v || v === base) delete ed[f]; else ed[f] = v;      // 비우면 원래 번호로 돌아간다
    if (Object.keys(ed).length) req.editEquipment[id] = ed; else delete req.editEquipment[id];
  }

  // 설비 정보 창의 폭(px). 끌어서 바꾼 값은 이 브라우저에 기억한다
  var PANEL_MIN = 300, panelW = 0;
  function panelMax() { return Math.max(PANEL_MIN, Math.min(900, Math.round(window.innerWidth * 0.7))); }
  function panelWidth() {
    if (!panelW) { try { panelW = Number(window.localStorage.getItem('kip.panelW')) || 0; } catch (err) { panelW = 0; } }
    return Math.max(PANEL_MIN, Math.min(panelMax(), panelW || 440));
  }
  function startPanelResize(e, grip) {
    var panel = grip.parentNode, x0 = e.clientX, w0 = panel.getBoundingClientRect().width;
    e.preventDefault();
    document.body.classList.add('se-resizing');
    function move(ev) { panelW = Math.max(PANEL_MIN, Math.min(panelMax(), Math.round(w0 + (x0 - ev.clientX)))); panel.style.flexBasis = panelW + 'px'; }
    function up() {
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up);
      document.body.classList.remove('se-resizing');
      try { window.localStorage.setItem('kip.panelW', String(panelW)); } catch (err) { /* 저장하지 못해도 이번 화면에서는 유지된다 */ }
    }
    document.addEventListener('pointermove', move); document.addEventListener('pointerup', up);
  }

  function panelHtml(pn, req, b, result, ctx) {
    if (pn.off) return '<aside class="se-panel off"><button class="small se-fold" data-act="se-panel-fold" title="설비 정보 창을 폅니다">◂<span>' + esc(pn.id) + '</span></button></aside>';
    var id = pn.id, info = refIdx[id], d = project().changes.design;
    var own = req.addEquipment.filter(function (x) { return x.id === id; })[0];
    var closedReq = (req.removeEquipment || []).indexOf(id) !== -1, closedDesign = !!(d.removedEquipment || {})[id];
    var exempt = !!(result.exempt && result.exempt[id]);
    var head = '<aside class="se-panel' + (pn.fresh ? ' fresh' : '') + '" style="flex-basis:' + panelWidth() + 'px"><div class="se-panel-grip" title="좌우로 끌어 창 폭을 조절합니다"></div><div class="se-panel-head"><div><b>' + esc(id) + '</b> ' +
      (own ? '<span class="pill new">신규 · 변경안</span>' : info && info.isNew ? '<span class="pill new">신규(확정)</span>' : '<span class="tag gray">기존 설비</span>') +
      (closedReq || closedDesign ? ' <span class="pill error">폐쇄' + (closedReq ? ' 예정' : '') + '</span>' : '') + (exempt ? ' <span class="pill ok">물질수지 미계산</span>' : '') +
      '</div><span class="se-panel-btns"><button class="small" data-act="se-panel-fold" title="창을 오른쪽 끝으로 접습니다(닫지 않고 얇은 띠로 남깁니다)">▸</button><button class="small" data-act="se-panel-close" title="닫기">✕</button></span></div><div class="se-panel-body">';
    pn.fresh = false;
    if (!info && !own) {
      return head + '<p class="empty">' + (closedDesign ? '확정된 변경 요청에서 폐쇄한 설비입니다. 연결된 배관은 확정 설계에서 빠져 있습니다.' : '이 설비의 정보를 찾지 못했습니다.') + '</p></div></aside>';
    }
    var e = own || info, out = head;
    function row(label, field, value, ph, attr) {
      return '<label>' + label + '<input data-pf="' + field + '" value="' + esc(value || '') + '" placeholder="' + esc(ph || '') + '"' + (attr || '') + '></label>';
    }
    function was(field) { return info && info.orig && info.orig[field] !== info[field] ? ' <small class="ee-was">기존: ' + esc(info.orig[field] || '(없음)') + '</small>' : ''; }

    // 1) 기본 정보
    out += '<h4>기본 정보</h4><div class="se-pgrid">';
    if (own) {
      out += row('설비 번호 *', 'id', own.id, '예: I-PP11002') + row('설비 이름 *', 'name', own.name, '예: SCREW PRESS #2') +
        row('설비 목적(내용)', 'permitName', own.permitName, '예: 펄프·종이 및 종이제품 제조시설(저장시설)') + row('환경부 인허가 번호', 'itemNo', own.itemNo === '????' ? '' : own.itemNo, '비우면 ????') +
        row('용량(㎥)', 'capacity', String(own.capacity || '').replace(/㎥$/, ''), '예: 100', ' inputmode="decimal"') + row('수량(갯수)', 'count', own.count, '예: 1ea') +
        '<label>상자 색<input type="color" data-pf="color" value="' + esc(/^#[0-9A-Fa-f]{6}$/.test(own.color || '') ? own.color : '#FAFABF') + '"></label>';
    } else {
      out += '<label>설비 번호<input value="' + esc(id) + '" disabled></label>' +
        row('설비 이름' + was('name'), 'name', info.name) + '<label>설비 목적(내용)<input value="' + esc(info.permitName) + '" disabled></label>' +
        row('환경부 인허가 번호' + was('itemNo'), 'itemNo', info.itemNo) + row('용량' + was('capacity'), 'capacity', info.capacity) + row('수량(갯수)' + was('count'), 'count', info.count);
    }
    out += '</div><p class="note">' + (own ? '고치면 바로 시트에 반영됩니다. ' : '공정 · 시트: ' + esc([String(info.file || '').replace(/\.xlsx?$/i, '').replace(/\s*★.*$/, ''), info.sheet].filter(Boolean).join(' · ')) + '. 고친 내용은 변경안에만 담기고 확정하면 반영됩니다. 설비 번호와 설비 목적은 배관 연결·원본 표기의 기준이라 여기서 바꾸지 않습니다. ') + '</p>';

    // 2) 물질수지: 들어오는 배관 · 나가는 배관 · 정합성
    var ins = result.all.filter(function (x) { return x.p.to === id || (!x.p.to && (x.p.toIds || []).indexOf(id) !== -1); });
    var outs = result.all.filter(function (x) { return x.p.from === id; });
    function who(pid2, label) {
      if (!pid2) return esc(label || '외부');
      var n = result.nodeInfo[pid2];
      return '<a data-act="se-panel-open" data-id="' + esc(pid2) + '" title="이 설비의 정보 보기"><b>' + esc(pid2) + '</b></a> ' + esc(n ? n.name || '' : '');
    }
    function amount(x) {
      var now = x.now === null ? '(필요시)' : fmt(x.now), old = x.old === null ? (x.isNew ? '' : '(필요시)') : fmt(x.old);
      var moved = !x.isNew && (Math.abs(val0(x.now) - val0(x.old)) > SAME || (x.now === null) !== (x.old === null));
      return (moved ? '<s>' + old + '</s> ' : '') + '<b>' + now + '</b>' + (x.isNew ? ' <span class="pill new">신규</span>' : '') + (x.removed ? ' <span class="pill error">0 · 폐쇄</span>' : '') + (x.over > 0 ? ' <span class="pill warn">기준 초과</span>' : '');
    }
    // 배관 한 개 = 카드 한 장(사용자 요구 2026-12-10: 표는 눈에 잘 안 들어온다). 위: 상대 설비, 아래: 물질 · 유량 · 고칠 칸
    function edit(x) {
      if (x.removed || closedReq || closedDesign) return '';
      return '<label class="se-pc-edit">' + (x.isNew ? '유량' : x.fixed ? '고정' : '고치기') + ' <input class="se-pamt" data-pamt="' + esc(x.key) + '" value="' + (x.now === null ? '' : x.now) + '" size="7" inputmode="decimal" title="' +
        (x.isNew ? '이 배관의 유량(톤/일)' : '이 값으로 고정합니다. 비우면 고정을 풀고 계산값으로 돌아갑니다') + '"' + (x.fixed ? ' data-fixed="1"' : '') + '></label>';
    }
    function table(list, isIn) {
      if (!list.length) return '<p class="empty">' + (isIn ? '들어오는' : '나가는') + ' 배관이 없습니다.</p>';
      return '<div class="se-pcards">' + list.map(function (x) {
        var p = x.p, other = isIn ? who(p.from, p.fromLabel) : p.to ? who(p.to) : (p.toIds && p.toIds.length ? esc(p.toIds[0] + ' 등 ' + p.toIds.length + '개') : esc(p.toLabel || '외부'));
        return '<div class="se-pcard ' + (isIn ? 'in' : 'out') + (x.removed ? ' gone' : '') + (x.now === null ? ' standby' : '') + '">' +
          '<div class="se-pc-who"><i>' + (isIn ? '유입' : '유출') + '</i><span>' + other + '</span></div>' +
          '<div class="se-pc-row"><span class="se-pc-mat">' + esc(p.material || '물질 미기재') + '</span><span class="se-pc-amt">' + amount(x) + (x.now === null ? '' : ' <small>톤/일</small>') + '</span></div>' +
          edit(x) + '</div>';
      }).join('') + '</div>';
    }
    var inNow = 0, outNow = 0, inOld = 0, outOld = 0;
    ins.forEach(function (x) { inNow += val0(x.now); inOld += val0(x.old); });
    outs.forEach(function (x) { outNow += val0(x.now); outOld += val0(x.old); });
    inNow = r6(inNow); outNow = r6(outNow); inOld = r6(inOld); outOld = r6(outOld);
    var gapNow = r6(inNow - outNow), gapOld = r6(inOld - outOld);
    var pill = closedReq || closedDesign ? '<span class="pill error">폐쇄 · 유량 0</span>'
      : exempt ? '<span class="pill ok">물질수지 미계산 시설 · 검사하지 않음</span>'
      : Math.abs(gapNow) <= SAME ? '<span class="pill ok">입출량 일치</span>'
      : !own && Math.abs(gapNow - gapOld) <= SAME ? '<span class="pill warn">차이 ' + fmt(Math.abs(gapNow)) + ' · 원본부터 있던 차이</span>'
      : '<span class="pill error">입출량 불일치 · ' + (gapNow > 0 ? '입량이 ' : '출량이 ') + fmt(Math.abs(gapNow)) + ' 많음</span>';
    out += '<h4>물질수지 <small>톤/일 · (필요시) 배관은 합계에서 뺍니다</small></h4>' +
      '<p class="se-psum">입량 <b>' + fmt(inNow) + '</b>' + (Math.abs(inNow - inOld) > SAME ? ' <small>기존 ' + fmt(inOld) + '</small>' : '') +
      ' · 출량 <b>' + fmt(outNow) + '</b>' + (Math.abs(outNow - outOld) > SAME ? ' <small>기존 ' + fmt(outOld) + '</small>' : '') + ' ' + pill + '</p>' +
      '<h5>들어오는 배관 ' + ins.length + '</h5>' + table(ins, true) + '<h5>나가는 배관 ' + outs.length + '</h5>' + table(outs, false);

    // 3) 발생물질(폐수·폐기물 등)
    out += '<h4>발생물질 <small>폐수 · 폐기물 · 소음진동 · 대기</small></h4>';
    if (own) {
      var exs = extrasList(own), codes = ctx ? codesIn(own.place ? own.place.file : ctx.file.fileName, req) : {}, lists = '';
      var kinds = [['ww', '폐수', own.ww !== false]].concat(KIP.changes.EXTRA_KINDS.map(function (k) { return [k, k, exs.indexOf(k) !== -1]; }));
      out += kinds.map(function (k) {
        var pre = CODE_PREFIX[k[0]], list = codes[pre] || [], full = k[0] !== 'ww' && !k[2] && exs.length >= 2;
        lists += '<datalist id="sePc' + pre + '">' + list.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>';
        return '<div class="se-pem"><label class="chk"><input type="checkbox" data-pem="' + esc(k[0]) + '"' + (k[2] ? ' checked' : '') + (full ? ' disabled title="폐수 외 발생물질은 두 가지까지 넣을 수 있습니다"' : '') + '> ' + esc(k[1]) + ' 배출</label>' +
          (k[2] ? '<input data-pcode="' + esc(k[0]) + '" list="sePc' + pre + '" value="' + esc((own.codes || {})[k[0]] || '') + '" placeholder="' + esc(nextCode(list, pre) || pre + '-번호') + '" size="12">' +
            '<small>' + (list.length ? '이 공정의 번호(큰 번호부터): ' + esc(list.slice(0, 8).join(', ')) + (list.length > 8 ? ' …' : '') + (nextCode(list, pre) ? ' → 다음 번호 <a data-act="se-code-next" data-key="' + esc(k[0]) + '" data-code="' + esc(nextCode(list, pre)) + '">' + esc(nextCode(list, pre)) + '</a>' : '') : '이 공정에 적힌 ' + esc(pre) + '- 번호가 없습니다') + '</small>' : '') + '</div>';
      }).join('') + lists + '<p class="note">체크를 끄면 그 발생물질 칸을 그리지 않습니다(배출하지 않는 설비). 폐수 외에는 두 가지까지 넣을 수 있습니다.</p>';
    } else {
      var ems = info.kind === 'sheet' ? sheetEmissions(info) : [];
      if (info.kind === 'design') {
        var de = d.equipment.filter(function (x) { return x.id === id; })[0] || {};
        ems = (de.ww === false ? [] : [{ label: '폐수', code: (de.codes || {}).ww || '' }]).concat(extrasList(de).map(function (k) { return { label: k, code: (de.codes || {})[k] || '' }; }));
      }
      var dEd = (d.equipmentEdits || {})[id] || {}, rEd = (req.editEquipment || {})[id] || {}, codes2 = info.kind === 'sheet' && !closedDesign ? codesIn(info.file, req) : null, lists2 = '', anyEdit = false;
      out += (ems.length ? '<table class="check se-ptable"><tbody>' + ems.map(function (x) {
        if (!codes2 || !x.field) return '<tr><td>' + esc(x.label) + '</td><td>' + esc(x.code || '(번호 없음)') + '</td></tr>';
        var base = dEd[x.field] !== undefined ? dEd[x.field] : x.code, now = rEd[x.field] !== undefined ? rEd[x.field] : base;
        var pre = x.code.split('-')[0], list = codes2[pre] || [], nx = nextCode(list, pre);
        anyEdit = true;
        lists2 += '<datalist id="sePe' + esc(x.field) + '">' + list.map(function (c) { return '<option value="' + esc(c) + '">'; }).join('') + '</datalist>';
        return '<tr><td>' + esc(x.label) + '</td><td><input data-pcode="' + esc(x.field) + '" list="sePe' + esc(x.field) + '" value="' + esc(now) + '" size="12">' +
          (now !== x.code ? ' <small class="ee-was">원본: ' + esc(x.code) + '</small>' : '') +
          '<br><small>' + (list.length ? '이 공정의 번호(큰 번호부터): ' + esc(list.slice(0, 6).join(', ')) + (list.length > 6 ? ' …' : '') + (nx ? ' → 다음 번호 <a data-act="se-code-next" data-key="' + esc(x.field) + '" data-code="' + esc(nx) + '">' + esc(nx) + '</a>' : '') : '') + '</small></td></tr>';
      }).join('') + '</tbody></table>' + lists2
        : '<p class="empty">발생물질 칸에 적힌 것이 없습니다(배출하지 않는 설비).</p>') +
        '<p class="note">' + (anyEdit ? '번호를 고치면 변경안에 담기고, 확정하면 내려받는 엑셀의 그 칸에 반영됩니다. 비우면 원래 번호로 돌아갑니다. 발생물질을 새로 넣거나 빼는 것은 신규 설비에서만 합니다.' : '기존 설비의 발생물질 칸은 엑셀 원본 그대로입니다. 여기서는 보기만 합니다.') + '</p>';
    }

    // 4) 설정: 물질수지 미계산 · 폐쇄 · 삭제
    out += '<h4>설정</h4><div class="se-pbtns"><button class="small" data-act="se-flow" data-id="' + esc(id) + '" title="이 설비를 가운데 둔 흐름도에서 배관을 추가하고 유량을 고칩니다">이 설비 중심 흐름도 · 배관 고치기 →</button></div><label class="chk se-pnb"><input type="checkbox" data-pnb="' + esc(id) + '"' + (exempt ? ' checked' : '') + '> 물질수지 미계산 시설로 지정</label>' +
      '<p class="note">가스처럼 들어온 양과 나간 양을 맞출 수 없는 설비에 씁니다. 지정하면 이 설비의 입출량 차이를 검사하지 않습니다. 흐름도에는 초록색으로, 시트에는 글자로 표시합니다.</p>';
    if (own) out += '<div class="se-pbtns"><button class="small danger" data-act="se-del-eq" data-id="' + esc(id) + '">이 신규 설비 삭제</button></div>';
    else if (closedDesign) out += '<p class="note">이미 확정된 폐쇄입니다.</p>';
    else out += '<div class="se-pbtns">' + (closedReq ? '<button class="small" data-act="se-close-undo" data-id="' + esc(id) + '">폐쇄 취소</button>'
      : '<button class="small danger" data-act="se-close-eq" data-id="' + esc(id) + '">이 설비를 폐쇄</button>') + '</div>' +
      '<p class="note">폐쇄하면 이 설비로 들어오고 나가는 배관의 유량이 모두 0이 되고, 시트에 가로줄로 표시합니다. 앞뒤 설비의 남는·모자란 유량은 ② 변경안 흐름도에서 맞춥니다.</p>';
    return out + '</div></aside>';
  }

  // 설비 찾기 줄(사용자 요구 2026-12-10): 창을 띄우지 않고 화면 위쪽에서 바로 찾는다. 열린 요청이 없을 때도 쓴다.
  function findHtml(ui) {
    var s = se(ui);
    return '<span class="se-find"><input id="seFind" placeholder="설비 찾기 · 설비명 · 관리번호 · 인허가 번호" autocomplete="off" size="34"><div class="se-find-list"></div></span>';
  }
  function findRows(q) {
    var idx = KIP.equipEdit.index(cur && cur.req ? cur.req : null), list = KIP.equipEdit.search(idx, q, 12);
    if (!list.length) return '<p class="empty">맞는 설비가 없습니다.</p>';
    return list.map(function (e) {
      return '<a data-se2="find-pick" data-id="' + esc(e.id) + '"><b>' + esc(e.id) + '</b> ' + esc(e.name) + (e.isNew ? ' <span class="pill new">신규</span>' : '') +
        '<small>' + esc([String(e.file || '').replace(/\.xlsx?$/i, '').replace(/\s*★.*$/, ''), e.sheet].filter(Boolean).join(' · ')) + (e.itemNo ? ' · ' + esc(e.itemNo) : '') + '</small></a>';
    }).join('');
  }
  function openPanel(id) {
    if (!cur) return;
    var s = cur.ui.se;
    s.panel = { id: id, fresh: !s.panel }; s.panelScroll = 0;
    KIP.app.commit();
  }
  // 설비 정보 창의 입력을 반영한 뒤 다시 그린다. 다음 칸으로 넘어가던 중이면 그 칸에 커서를 돌려 놓는다
  function later(req) {
    req.updatedAt = new Date().toISOString();
    setTimeout(function () {
      var a = document.activeElement, s = lastUi && lastUi.se;
      if (s) s.refocus = a && a.closest && a.closest('.se-panel') ? (a.dataset.pamt ? '[data-pamt="' + a.dataset.pamt + '"]' : a.dataset.pf ? '[data-pf="' + a.dataset.pf + '"]' : a.dataset.pcode ? '[data-pcode="' + a.dataset.pcode + '"]' : '') : '';
      KIP.app.commit();
    }, 0);
  }
  function renameOwn(req, e, id, b) {
    if (!id) return '설비 번호를 입력하세요.';
    if (id === e.id) return '';
    if (b.nodes[id] || req.addEquipment.concat(req.waitEquipment).some(function (x) { return x.id === id; })) return '이미 있는 설비 번호입니다: ' + id;
    req.addPipes.concat(req.waitPipes).forEach(function (p) { if (p.from === e.id) p.from = id; if (p.to === e.id) p.to = id; if (p.box && p.box.eq === e.id) p.box.eq = id; });
    if (req.keep && req.keep[e.id]) { req.keep[id] = req.keep[e.id]; delete req.keep[e.id]; }
    if (req.noBalance && req.noBalance[e.id] !== undefined) { req.noBalance[id] = req.noBalance[e.id]; delete req.noBalance[e.id]; }
    var s = cur.ui.se;
    if (s.form && s.form.eq === e.id) s.form.eq = id;
    if (s.pending && s.pending.eq === e.id) s.pending.eq = id;
    if (s.panel && s.panel.id === e.id) s.panel.id = id;
    if (cur.ui.pickNode === e.id) cur.ui.pickNode = id;
    e.id = id;
    return '';
  }
  // 설비 정보 창의 입력 처리. 처리했으면 true
  function panelChange(t, req, ui) {
    var s = se(ui), id = s.panel && s.panel.id;
    if (!id || !t.closest || !t.closest('.se-panel')) return false;
    var own = req.addEquipment.filter(function (x) { return x.id === id; })[0], info = refIdx[id];
    if (t.dataset.pamt) {
      var pk = t.dataset.pamt, raw = t.value.trim(), pn = raw === '' ? null : Number(raw.replace(/,/g, ''));
      if (pn !== null && (!isFinite(pn) || pn < 0)) { alert('유량은 0 이상의 숫자로 적어 주세요.'); KIP.app.commit(); return true; }
      var np = req.addPipes.filter(function (x) { return 'new:' + x.uid === pk; })[0];
      if (np) np.amount = pn;
      else if (pn === null) delete req.fixed[pk];
      else req.fixed[pk] = pn;
      later(req);
      return true;
    }
    if (t.dataset.pf) {
      var f = t.dataset.pf, v = t.value.trim();
      if (own) {
        if (f === 'id') { var bad = renameOwn(req, own, v.toUpperCase(), cur ? cur.b : { nodes: {} }); if (bad) { alert(bad); KIP.app.commit(); return true; } }
        else if (f === 'name') { if (!v) { alert('설비 이름을 입력하세요.'); KIP.app.commit(); return true; } own.name = v; }
        else if (f === 'itemNo') own.itemNo = v || '????';
        else if (f === 'capacity') own.capacity = KIP.changes.capacityText(v);
        else if (f === 'permitName' || f === 'count' || f === 'color') own[f] = v;
      } else if (info && ['name', 'itemNo', 'capacity', 'count'].indexOf(f) !== -1) {
        if (f === 'name' && !v) { alert('설비 이름을 입력하세요.'); KIP.app.commit(); return true; }
        req.editEquipment = req.editEquipment || {};
        var ed = req.editEquipment[id] || {};
        if (v === info.orig[f]) delete ed[f]; else ed[f] = v;
        if (Object.keys(ed).length) req.editEquipment[id] = ed; else delete req.editEquipment[id];
      }
      later(req); return true;
    }
    if (t.dataset.pem && own) {        // 발생물질 배출 여부
      var k = t.dataset.pem, old = extrasList(own), now = old.slice();
      if (k === 'ww') own.ww = t.checked;
      else if (t.checked) { if (now.indexOf(k) === -1 && now.length < 2) now.push(k); }
      else now = now.filter(function (x) { return x !== k; });
      // 없어진 칸으로 나가던 배관은 물질수지 방향으로 돌린다
      req.addPipes.forEach(function (p) {
        if (!p.box || p.box.eq !== own.id || p.box.side !== 'out') return;
        if ((p.box.lane === 'ww' && own.ww === false) || (old.indexOf(p.box.lane) !== -1 && now.indexOf(p.box.lane) === -1)) p.box.lane = 'main';
      });
      own.extras = now; delete own.extra; delete own.waste;
      if (!t.checked && own.codes) delete own.codes[k];
      later(req); return true;
    }
    if (t.dataset.pcode && own) {
      own.codes = own.codes || {};
      if (t.value.trim()) own.codes[t.dataset.pcode] = t.value.trim(); else delete own.codes[t.dataset.pcode];
      later(req); return true;
    }
    if (t.dataset.pcode && info && info.kind === 'sheet') { setEmCode(req, id, info, t.dataset.pcode, t.value.trim()); later(req); return true; }
    if (t.dataset.pnb) {               // 물질수지 미계산 시설 지정·해제
      var d = project().changes.design, was = !!(d.noBalance || {})[id];
      req.noBalance = req.noBalance || {};
      if (t.checked === was) delete req.noBalance[id]; else req.noBalance[id] = t.checked;
      later(req); return true;
    }
    return true;
  }

  function modalHtml(md, b) {
    var rows = md.pipes.map(function (x, i) {
      return '<tr><td>' + esc(x.from) + ' → ' + esc(x.to) + '<br><small>' + esc(x.material || '(물질명 없음)') + ' · ' + (x.amount === null ? '(필요시)' : fmt(x.amount) + ' 톤/일') + '</small></td>' +
        '<td><label class="chk"><input type="radio" name="seVia' + i + '" value="via"' + (md.pipes.length === 1 ? ' checked' : '') + '> 신규 설비를 경유</label><br>' +
        '<label class="chk"><input type="radio" name="seVia' + i + '" value="keep"' + (md.pipes.length === 1 ? '' : ' checked') + '> 기존 경로 유지</label></td></tr>';
    }).join('');
    return '<div class="se-modal-back"><div class="se-modal"><h4>신규 설비 정보</h4>' +
      '<p class="note"><b>' + esc(md.aName) + '</b> 아래' + (md.bName ? ', <b>' + esc(md.bName) + '</b> 위' : '') + '에 넣습니다.</p>' +
      '<div class="se-grid"><label>관리번호 *<input id="seId" value="' + esc(md.id) + '"></label><label>설비명 *<input id="seName" placeholder="예: SCREW PRESS #2"></label>' +
      '<label>설비 목적<input id="sePurpose" placeholder="예: 펄프·종이 및 종이제품 제조시설(저장시설)"></label>' +
      '<label>환경부 인허가 번호<input id="seItem" placeholder="예: TK-135-007"></label>' +

      '<label>설비 용량<span class="se-unit"><input id="seSpec" inputmode="decimal" placeholder="예: 100"><b>㎥</b></span></label>' +
      '<label>수량<input id="seCount" value="1ea"></label>' +
      '<label>박스 색상<input id="seColor" type="color" value="' + esc(md.color) + '"></label></div>' +
      '<p class="note">환경부 인허가 번호는 직접 정해 적습니다. 비워 두면 "????"로 표시되고 나중에 다시 적으려면 설비를 지우고 다시 놓습니다. 설비 용량은 숫자만 적으면 ㎥ 단위가 붙습니다.</p>' +
      (rows ? '<h4>기존 배관 처리</h4><p class="note">위아래 설비를 잇는 기존 배관입니다. 신규 설비가 이 배관의 물질수지를 받습니까?</p><table class="check">' + rows + '</table>' +
        '<p class="note">경유로 하면 기존 배관의 유량을 신규 설비가 넘겨받습니다. 기존 배관을 (필요시)로 남길지는 다음 단계에서 정합니다.</p>'
        : '<p class="note">위아래 설비를 잇는 기존 배관이 없습니다. 유입·유출 연결은 배치한 뒤에 지정합니다.</p>') +
      '<div class="se-modal-foot"><button data-act="se-cancel">취소</button> <button class="primary" data-act="se-ok">배치</button></div></div></div>';
  }

  /* ---------- 끌어다 놓기 ---------- */

  function scenePoint(e) {
    var svg = document.querySelector('.se-svg');
    if (!svg || !cur) return null;
    var r = svg.getBoundingClientRect(), z = cur.ui.se.zoom;
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return null;
    var wrap = svg.closest('.se-wrap').getBoundingClientRect();
    if (e.clientX < wrap.left || e.clientX > wrap.right || e.clientY < wrap.top || e.clientY > wrap.bottom) return null;
    return { x: (e.clientX - r.left) / z, y: (e.clientY - r.top) / z };
  }
  function rowAt(scene, y) {
    var Y = scene.Y, lo = 1, hi = Y.length - 2;
    while (lo < hi) { var mid = (lo + hi + 1) >> 1; if (Y[mid] <= y) lo = mid; else hi = mid - 1; }
    return lo;
  }
  function findSlot(pt) {
    var base = drag.base, y = pt.y;
    if (drag.slot) {          // 미리보기로 벌어진 만큼을 빼서 원래 배치의 좌표로 되돌린다
      if (y > drag.slot.y1 + drag.dpx) y -= drag.dpx; else if (y > drag.slot.y1) y = drag.slot.y1;
    }
    var best = null, bestD = 70;
    base.slots.forEach(function (s) {
      if (pt.x < s.x1 - 80 || pt.x > s.x2 + 80) return;
      var d = y < s.y1 ? s.y1 - y : y > s.y2 ? y - s.y2 : 0;
      if (d < bestD) { bestD = d; best = s; }
    });
    return best;
  }
  function boxTarget(pt) {
    var sc = cur.scene, side = drag.side, f = sc.refFmt[side], hdr = sc.hdr, g = G(sc.L);
    var okZone = side === 'in' ? pt.x < sc.X[hdr.emit] : pt.x >= sc.X[hdr.final] - 6;
    var P = sc.placed.filter(function (p) { return p.e.id === drag.eq; })[0];
    if (!P) return null;
    var n = rowAt(sc, pt.y), x = sc.X[f.left], w = sc.X[f.right + 1] - x;
    if (n >= P.bandTop && n <= P.boxBottom) {
      return { valid: okZone, row: null, rect: [x, sc.Y[P.boxTop], w, sc.Y[P.boxBottom + 1] - sc.Y[P.boxTop]], why: okZone ? '' : '영역 밖' };
    }
    var row = sc.rowsNew[n], valid = okZone && row && row.orig !== null, R = row ? row.orig : null, why = okZone ? '' : '영역 밖';
    if (valid) {
      for (var rr = R; rr < R + f.h && valid; rr++) {
        for (var c = f.left; c <= f.right && valid; c++) { var s = g.style(rr, c); if (s && (s.b || s.f)) valid = false; }
        (g.textRows[rr] || []).forEach(function (c2) { if (c2 >= f.left - 1 && c2 <= f.right) valid = false; });
        if (!sc.rowsNew[n + (rr - R)] || sc.rowsNew[n + (rr - R)].orig !== rr) valid = false;
      }
      cur.req.addPipes.forEach(function (p) {
        if (p.uid !== drag.uid && p.box && p.box.side === side && p.box.row !== null && Math.abs(p.box.row - R) < f.pitch) valid = false;
      });
      if (!valid) why = '다른 상자·글자와 겹침';
    }
    return { valid: !!valid, row: R, rect: [x, sc.Y[n], w, sc.Y[Math.min(n + f.h, sc.Y.length - 1)] - sc.Y[n]], why: why };
  }
  function showGhostBox(t) {
    var gb = document.querySelector('.se-ghostbox'), z = cur.ui.se.zoom;
    if (!gb) return;
    if (!t) { gb.style.display = 'none'; return; }
    gb.style.display = 'block'; gb.className = 'se-ghostbox' + (t.valid ? '' : ' bad');
    gb.style.left = t.rect[0] * z + 'px'; gb.style.top = t.rect[1] * z + 'px'; gb.style.width = t.rect[2] * z + 'px'; gb.style.height = t.rect[3] * z + 'px';
    gb.textContent = t.valid ? (t.row === null ? '신규 설비 옆에 나란히' : '') : t.why;
  }
  function redrawPreview() {
    var inner = document.querySelector('.se-inner');
    if (!inner || !cur) return;
    var scene = buildScene(cur.ctx.L, cur.ctx.sheet, itemsFor(cur.ctx, cur.req, drag.slot ? { after: drag.slot.after, id: drag.type === 'wait' ? drag.id : '', name: drag.name } : null, drag.type === 'move' ? drag.id : ''), cur.nodes);
    inner.innerHTML = svgHtml(scene, cur.ui.se.zoom) + '<div class="se-ghostbox"></div>';
    if (drag.slot) {
      var P = scene.placed.filter(function (p) { return p.it.preview; })[0];
      drag.dpx = P ? scene.Y[P.boxBottom + 1] - scene.Y[P.bandTop] : 0;
    }
  }
  function startDrag(e, el) {
    if (!cur) return;
    var s = cur.ui.se;
    if (el.dataset.drag === 'eq') drag = { type: 'eq', slot: null, dpx: 0, base: cur.scene };
    else if (el.dataset.drag === 'wait') {
      var we = cur.req.waitEquipment.filter(function (x) { return x.id === el.dataset.id; })[0];
      if (!we) return;
      drag = { type: 'wait', id: we.id, name: we.name, slot: null, dpx: 0, base: cur.scene };
    }
    else if (el.dataset.drag === 'move') drag = { type: 'move', id: el.dataset.eq, slot: null, dpx: 0, base: null };
    else if (el.dataset.uid) {
      var np = cur.req.addPipes.filter(function (p) { return p.uid === el.dataset.uid; })[0];
      if (!np || !np.box) return;
      drag = { type: 'box', eq: np.box.eq, side: np.box.side, uid: np.uid, label: (np.box.side === 'in' ? np.from || np.fromLabel : np.to || np.toLabel) };
    } else if (s.pending) drag = { type: 'box', eq: s.pending.eq, side: s.pending.side, uid: null, label: s.pending.target };
    else return;
    drag.sx = e.clientX; drag.sy = e.clientY; drag.moved = false;
    e.preventDefault();
    if (!floatEl) { floatEl = document.createElement('div'); document.body.appendChild(floatEl); }
    floatEl.className = 'se-float ' + (drag.type === 'move' || drag.type === 'wait' ? 'eq' : drag.type);
    floatEl.textContent = drag.type === 'eq' ? '신규 설비' : drag.type === 'move' ? drag.id + ' 옮기기' : drag.type === 'wait' ? drag.id + ' ' + drag.name : drag.label;
    moveDrag(e);
  }
  function moveDrag(e) {
    if (!drag) return;
    if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 4) drag.moved = true;
    if (drag.type === 'move') {
      if (!drag.moved) return;       // 그냥 누른 것(더블클릭 포함)은 옮기기로 보지 않는다
      if (!drag.base) { drag.base = buildScene(cur.ctx.L, cur.ctx.sheet, itemsFor(cur.ctx, cur.req, null, drag.id), cur.nodes); redrawPreview(); }
    }
    floatEl.style.display = 'block'; floatEl.style.left = e.clientX + 10 + 'px'; floatEl.style.top = e.clientY + 10 + 'px';
    var wrap = document.querySelector('.se-wrap');
    if (wrap) {       // 가장자리에서 자동 스크롤
      var wr = wrap.getBoundingClientRect();
      if (e.clientX > wr.left && e.clientX < wr.right) {
        if (e.clientY > wr.bottom - 36 && e.clientY < wr.bottom + 20) wrap.scrollTop += 24;
        else if (e.clientY < wr.top + 36 && e.clientY > wr.top - 20) wrap.scrollTop -= 24;
      }
    }
    var pt = scenePoint(e);
    if (drag.type === 'eq' || drag.type === 'move' || drag.type === 'wait') {
      var slot = pt ? findSlot(pt) : null;
      if (slot !== drag.slot) { drag.slot = slot; redrawPreview(); }
    } else {
      drag.target = pt ? boxTarget(pt) : null;
      showGhostBox(drag.target);
    }
  }
  function endDrag(cancel) {
    if (!drag) return;
    var d = drag, s = cur.ui.se, req = cur.req;
    drag = null;
    if (floatEl) floatEl.style.display = 'none';
    if (d.type === 'move') {
      if (!d.moved) return;
      var me = req.addEquipment.filter(function (x) { return x.id === d.id; })[0];
      if (!cancel && me && me.place && d.slot && d.slot.after !== me.place.after) {
        me.place.after = d.slot.after; me.place.zone = d.slot.zone;
        // 원본 행에 맞춰 놓았던 유입원·유출처 상자는 새 자리에서는 맞지 않으므로 설비 옆으로 다시 붙인다
        req.addPipes.forEach(function (p) { if (p.box && p.box.eq === me.id) p.box.row = null; });
        req.updatedAt = new Date().toISOString();
      }
      KIP.app.commit();
      return;
    }
    // 배치 대기 설비(엑셀로 올린 것): 물어보지 않고 엑셀에 적힌 정보와 배관을 그대로 등록한다(사용자 요구 2026-12-16)
    if (d.type === 'wait') {
      if (!cancel && d.slot) {
        var fill = d.slot.A.fill || '';
        var err = KIP.equipUpload.place(req, d.id, { file: cur.ctx.file.fileName, sheet: cur.ctx.sheet.name, after: d.slot.after, zone: d.slot.zone }, /^#[0-9A-Fa-f]{6}$/.test(fill) ? fill : '#FAFABF', cur.b);
        if (err) alert(err); else req.updatedAt = new Date().toISOString();
      }
      KIP.app.commit();
      return;
    }
    if (d.type === 'eq') {
      if (!cancel && d.slot) {
        var A = d.slot.A, B = d.slot.B, pipes = [];
        if (B) cur.b.pipes.forEach(function (p) {
          if ((p.from === A.id && p.to === B.id) || (p.from === B.id && p.to === A.id)) pipes.push({ key: p.key, from: p.from, to: p.to, material: p.material, amount: p.amount });
        });
        var n = 1, used = {};
        Object.keys(cur.nodes).forEach(function (id) { used[id] = true; });
        while (used['NEW-' + (n < 10 ? '0' : '') + n]) n++;
        s.modal = { after: d.slot.after, zone: d.slot.zone, pipes: pipes, id: 'NEW-' + (n < 10 ? '0' : '') + n, color: /^#[0-9A-Fa-f]{6}$/.test(A.fill || '') ? A.fill : '#FAFABF',
          aName: A.id + ' ' + (A.lines[1] || ''), bName: B ? B.id + ' ' + (B.lines[1] || '') : '' };
        s.ghost = false;
      }
      KIP.app.commit();       // 취소했거나 자리가 아니면 원래 배치로 다시 그린다
      return;
    }
    showGhostBox(null);
    if (cancel || !d.target || !d.target.valid || (d.uid && !d.moved)) return;
    if (d.uid) {
      var np = req.addPipes.filter(function (p) { return p.uid === d.uid; })[0];
      if (np) np.box.row = d.target.row;
    } else if (s.pending) {
      var p2 = KIP.changes.createPipe(), pd = s.pending, isNode = !!cur.nodes[pd.target];
      if (pd.side === 'in') { p2.to = pd.eq; if (isNode) p2.from = pd.target; else p2.fromLabel = pd.target; }
      else { p2.from = pd.eq; if (isNode) p2.to = pd.target; else p2.toLabel = pd.target; }
      p2.material = pd.material; p2.amount = pd.amount === undefined ? null : pd.amount; p2.box = { eq: pd.eq, side: pd.side, row: d.target.row, lane: pd.lane || 'main' };
      req.addPipes.push(p2);
      s.pending = null;
    }
    req.updatedAt = new Date().toISOString();
    KIP.app.commit();
  }

  /* ---------- 입력 처리 ---------- */

  // 유입원이 설비일 때는 그 전단 설비가 실제로 내보내는 물질수지 중에서만 고른다(사용자 요구 2026-12-02).
  // 외부 이름(설비 번호가 아닌 것)이나 유출처는 지금처럼 직접 적는다.
  function upstreamId(form, nodes) {
    var id = String(form.targetText || '').trim().toUpperCase();
    return form.side === 'in' && id && nodes[id] ? id : '';
  }
  function upstreamMats(id, b, req) {
    var m = {};
    // 기존 설비는 수치가 있는 배관만 센다 — (필요시) 배관뿐인 물질은 확정 물량이 없어 넘겨받을 수 없다
    function add(p, i, arr) { if (p.from !== id || !p.material) return; if (arr === b.pipes && (p.amount === null || p.amount === undefined)) return; (m[p.material] = m[p.material] || []).push((p.amount === null || p.amount === undefined ? '(필요시)' : fmt(p.amount)) + ' → ' + (p.to || p.toLabel || '외부')); }
    b.pipes.forEach(add); req.addPipes.forEach(add);
    return m;
  }
  // 유입 배관 아래에 "전단 설비에서 가져올 수 있는 최대량"을 적는다(사용자 요구 2026-12-02).
  // 최대량 = 전단 설비가 지금 그 물질로 내보내는 배관 유량의 합. (필요시)처럼 수치가 없는 배관은 합에 넣지 않고 개수만 알린다.
  function maxNote(p, isIn, b) {
    if (!isIn || !p.from || !b.nodes[p.from]) return '';
    var sum = 0, has = false, standby = 0;
    b.pipes.forEach(function (x) {
      if (x.from !== p.from || x.material !== p.material) return;
      if (x.amount === null || x.amount === undefined) standby++; else { sum += x.amount; has = true; }
    });
    if (!has && !standby) return '<small class="se-max">' + esc(p.from) + ' 에서 나가는 ' + esc(p.material) + ' 배관이 없습니다</small>';
    var over = has && p.amount !== null && p.amount > sum + 1e-9;
    return '<small class="se-max' + (over || !has ? ' over' : '') + '">' + (has ? '최대 <b>' + fmt(Math.round(sum * 1e6) / 1e6) + '</b> 톤/일' : '확정 물량 없음 — (필요시) 배관뿐인 설비입니다. 유입 설비를 바꿔 주세요') +
      (standby && has ? ' · (필요시) 배관 ' + standby + '개는 수치 없음' : '') + (over ? ' · 입력값이 최대를 넘습니다' : '') + '</small>';
  }
  // 유출 방향 고르기: 물질수지(본체 아래) · 폐수(폐수 칸) · 폐기물(폐기물 칸, 폐기물을 내보내는 설비만)
  function laneSelect(e, lane, attr) {
    var cur2 = laneKey(e, lane);
    return '<select' + attr + '>' + [['main', '물질수지'], ['ww', '폐수']].concat(extrasList(e).map(function (k) { return [k, k]; })).map(function (o) {
      return '<option value="' + esc(o[0]) + '"' + (o[0] === cur2 ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
    }).join('') + '</select>';
  }
  function matField(form, b, req, nodes) {
    var id = upstreamId(form, nodes);
    if (!id) return '<label>물질 <input id="seMat" list="seMats" placeholder="예: 일반폐수" size="18" value="' + esc(form.matText || '') + '"></label>';
    var m = upstreamMats(id, b, req), keys = Object.keys(m).sort();
    if (!keys.length) return '<p class="msg warn">' + esc(id) + ' 에서 수치가 있는 배관으로 나가는 물질수지가 없어 넘겨받을 수 없습니다((필요시) 배관은 제외).</p><input type="hidden" id="seMat" value="">';
    return '<label>물질 <select id="seMat">' + keys.map(function (k) {
      return '<option value="' + esc(k) + '"' + (k === form.matText ? ' selected' : '') + '>' + esc(k) + '</option>';      // 물질 이름만 — 어디로 얼마를 보내는지는 유량 조정 단계에서 다룬다(사용자 2026-12-02)
    }).join('') + '</select></label><small>' + esc(id) + ' 이(가) 내보내는 물질수지만 고를 수 있습니다.</small>';
  }

  function onChange(e, req, ui) {
    if (e.target.id === 'seUpFile') {
      var upFile = e.target.files[0], upState = se(ui);
      e.target.value = '';
      if (upFile) KIP.equipUpload.read(upFile, req, KIP.redistribute.base(project())).then(function (r) { upState.upload = r; KIP.app.render(); })
        .catch(function (err) { alert('엑셀을 읽지 못했습니다.\n\n' + err.message); });
      return true;
    }
    var t = e.target;
    if (panelChange(t, req, ui)) return true;
    if (t.id === 'seTarget' && ui.se && ui.se.form && cur) {
      var before = upstreamId(ui.se.form, cur.nodes);
      ui.se.form.targetText = t.value.trim();
      if (upstreamId(ui.se.form, cur.nodes) !== before) KIP.app.commit();     // 전단 설비가 바뀌면 물질 선택지를 다시 그린다
      return true;
    }
    if (t.id === 'seLane' && ui.se && ui.se.form) { ui.se.form.lane = t.value; return true; }
    if (t.dataset.sew || t.dataset.sex) {       // 추가 발생물질: 체크 여부와 종류(최대 2개)
      var we = req.addEquipment.filter(function (x) { return x.id === (t.dataset.sew || t.dataset.sex); })[0];
      if (!we) return true;
      var old = extrasList(we), now = old.slice();
      if (t.dataset.sew) now = t.checked ? [KIP.changes.EXTRA_KINDS[0]] : [];
      else {
        var xi = Number(t.dataset.i);
        if (t.value === '') now.splice(xi, 1);
        else if (KIP.changes.EXTRA_KINDS.indexOf(t.value) !== -1 && now.indexOf(t.value) === -1) now[xi] = t.value;
        now = now.filter(Boolean).slice(0, 2);
      }
      // 그 칸으로 나가던 배관: 종류만 바뀌었으면 새 이름을 따라가고, 칸이 없어졌으면 물질수지 방향으로 돌린다
      req.addPipes.forEach(function (p) {
        if (!p.box || p.box.eq !== we.id || p.box.side !== 'out') return;
        var k = laneKey(we, p.box.lane), oi = old.indexOf(k);
        if (oi === -1) return;
        p.box.lane = now.length === old.length && now[oi] ? now[oi] : now.indexOf(k) !== -1 ? k : 'main';
      });
      we.extras = now; delete we.extra; delete we.waste;
      req.updatedAt = new Date().toISOString(); KIP.app.commit();
      return true;
    }
    if (t.dataset.sel) {       // 유출 방향(물질수지·폐수·폐기물)
      var lp = req.addPipes.filter(function (p) { return p.uid === t.dataset.sel; })[0];
      if (lp && lp.box) { lp.box.lane = t.value; req.updatedAt = new Date().toISOString(); KIP.app.commit(); }
      return true;
    }
    if (t.id === 'seAmt' && ui.se && ui.se.form) { ui.se.form.amtText = t.value.trim(); return true; }
    if (t.id === 'seMat' && ui.se && ui.se.form && cur) {
      ui.se.form.matText = t.value.trim();
      var tg = document.getElementById('seTarget');
      if (tg) ui.se.form.targetText = tg.value.trim();
      if (ui.se.form.side === 'in' && !upstreamId(ui.se.form, cur.nodes)) KIP.app.commit();   // 물질이 바뀌면 대상 후보를 다시 건다
      return true;
    }
    if (t.dataset.seo) {        // 유입·유출 설비 고치기
      var op = req.addPipes.filter(function (p) { return p.uid === t.dataset.seo; })[0], v2 = t.value.trim();
      if (!op || op.via || !cur) return true;
      var bad = changeOther(req, op, t.dataset.eq, v2);
      if (bad) { alert(bad); KIP.app.commit(); return true; }       // 다시 그려 원래 값으로 되돌린다

      req.updatedAt = new Date().toISOString(); KIP.app.commit();
      return true;
    }
    if (t.dataset.sea) {
      var np = req.addPipes.filter(function (p) { return p.uid === t.dataset.sea; })[0], raw = t.value.trim().replace(/,/g, ''), v = raw === '' ? null : Number(raw);
      if (np && (v === null || (isFinite(v) && v >= 0))) { np.amount = v; req.updatedAt = new Date().toISOString(); KIP.app.commit(); }
      return true;
    }
    return !!(t.closest && t.closest('.se-modal, .se-form'));
  }

  function onClick(e, req, b, ui) {
    var btn = e.target.closest('[data-act^="se-"]'), s = se(ui);
    if (!btn) return !!e.target.closest('.se-modal-back');
    var act = btn.dataset.act, box = document.getElementById('sheetMain');
    function val(id) { var el = box.querySelector('#' + id); return el ? el.value.trim() : ''; }
    if (act === 'se-file') { s.file = Number(btn.dataset.i); s.sheet = 0; s.scroll = [0, 0]; s.form = s.pending = null; }
    else if (act === 'se-sheet') { s.sheet = Number(btn.dataset.i); s.scroll = [0, 0]; s.form = s.pending = null; }
    else if (act === 'se-zoom') s.zoom = Math.max(0.4, Math.min(1.4, Math.round((s.zoom + Number(btn.dataset.d)) * 10) / 10));
    else if (act === 'se-add') s.ghost = true;
    else if (act === 'se-ghost-cancel') s.ghost = false;
    else if (act === 'se-up-pick') { var fi = box.querySelector('#seUpFile'); if (fi) fi.click(); return true; }
    else if (act === 'se-up-form') { KIP.equipUpload.downloadForm(); return true; }
    else if (act === 'se-up-cancel') { s.upload = null; KIP.app.commit(); return true; }
    else if (act === 'se-up-ok') { if (!s.upload || s.upload.errors.length) return true; KIP.equipUpload.accept(req, s.upload); s.upload = null; s.panel = null; s.sideOff = false; }
    else if (act === 'se-up-del') KIP.equipUpload.remove(req, btn.dataset.id);
    else if (act === 'se-up-clear') { if (!window.confirm('배치 대기 목록의 설비 ' + req.waitEquipment.length + '개를 모두 뺄까요?\n이미 시트에 놓은 설비는 그대로 있습니다.')) return true; KIP.equipUpload.clear(req); }
    else if (act === 'se-up-back') { KIP.equipUpload.putBack(req, btn.dataset.id); if (s.panel && s.panel.id === btn.dataset.id) s.panel = null; s.form = s.pending = null; }
    else if (act === 'se-cancel') s.modal = null;
    else if (act === 'se-ok') {
      var id = val('seId').toUpperCase(), name = val('seName'), ctx = sheetOf(s), md = s.modal;
      if (!id || !name) { alert('관리번호와 설비명을 입력하세요.'); return true; }
      if (b.nodes[id] || req.addEquipment.concat(req.waitEquipment).some(function (x) { return x.id === id; })) { alert('이미 있는 관리번호입니다: ' + id); return true; }
      var eq = KIP.changes.createEquipment();
      eq.id = id; eq.name = name; eq.permitName = val('sePurpose'); eq.capacity = KIP.changes.capacityText(val('seSpec')); eq.itemNo = val('seItem') || '????'; eq.count = val('seCount'); eq.color = val('seColor'); eq.sheetName = ctx.sheet.name;
      eq.place = { file: ctx.file.fileName, sheet: ctx.sheet.name, after: md.after, zone: md.zone };
      req.addEquipment.push(eq);
      md.pipes.forEach(function (x, i) {
        var r = box.querySelector('input[name="seVia' + i + '"]:checked');
        if (!r || r.value !== 'via') return;
        var p1 = KIP.changes.createPipe(), p2 = KIP.changes.createPipe();
        p1.from = x.from; p1.to = id; p1.material = x.material; p1.amount = x.amount; p1.via = x.key;
        p1.replaces = [{ pipe: x.key, amount: null, toStandby: false }];
        p2.from = id; p2.to = x.to; p2.material = x.material; p2.amount = x.amount; p2.via = x.key;
        req.addPipes.push(p1, p2);
      });
      s.modal = null;
    }
    else if (act === 'se-panel-close') { s.panel = null; KIP.app.commit(); return true; }
    else if (act === 'se-panel-fold') { if (s.panel) s.panel.off = !s.panel.off; KIP.app.commit(); return true; }
    else if (act === 'se-side-toggle') { s.sideOff = !(s.sideOff !== undefined ? s.sideOff : !!s.panel); KIP.app.commit(); return true; }
    else if (act === 'se-panel-open') { KIP.requestView.goEquipment(btn.dataset.id); return true; }
    else if (act === 'se-code-next') {
      var ce = req.addEquipment.filter(function (x) { return s.panel && x.id === s.panel.id; })[0];
      var ci = s.panel && refIdx[s.panel.id];
      if (ce) { ce.codes = ce.codes || {}; ce.codes[btn.dataset.key] = btn.dataset.code; }
      else if (ci && ci.kind === 'sheet') setEmCode(req, s.panel.id, ci, btn.dataset.key, btn.dataset.code);
      else return true;
    }
    else if (act === 'se-close-eq') {
      if (!window.confirm('설비 ' + btn.dataset.id + ' 을(를) 폐쇄할까요?\n이 설비로 들어오고 나가는 배관의 유량이 모두 0이 됩니다. 확정하기 전에는 [폐쇄 취소]로 되돌릴 수 있습니다.')) return true;
      if (req.removeEquipment.indexOf(btn.dataset.id) === -1) req.removeEquipment.push(btn.dataset.id);
    }
    else if (act === 'se-close-undo') req.removeEquipment = req.removeEquipment.filter(function (x) { return x !== btn.dataset.id; });
    else if (act === 'se-flow') { KIP.requestView.editNode(btn.dataset.id, refIdx[btn.dataset.id]); return true; }
    else if (act === 'se-del-eq') {
      if (!window.confirm('신규 설비 ' + btn.dataset.id + ' 와 그 연결을 지울까요?')) return true;
      if (s.panel && s.panel.id === btn.dataset.id) s.panel = null;
      if (req.noBalance) delete req.noBalance[btn.dataset.id];
      req.addEquipment = req.addEquipment.filter(function (x) { return x.id !== btn.dataset.id; });
      req.addPipes = req.addPipes.filter(function (p) { return p.from !== btn.dataset.id && p.to !== btn.dataset.id; });
      req.waitPipes = req.waitPipes.filter(function (p) { return p.from !== btn.dataset.id && p.to !== btn.dataset.id; });
      s.form = s.pending = null;
    }
    else if (act === 'se-del-pipe') req.addPipes = req.addPipes.filter(function (p) { return p.uid !== btn.dataset.uid; });
    else if (act === 'se-conn') { s.form = { eq: btn.dataset.id, side: btn.dataset.side }; s.pending = null; }
    else if (act === 'se-form-cancel') s.form = null;
    else if (act === 'se-form-ok') {
      var target = val('seTarget'), mat = val('seMat');
      if (!target || !mat) { alert('대상과 물질을 입력하세요.'); return true; }
      s.form.targetText = target;
      var upId = upstreamId(s.form, nodesOf(b, req));
      if (upId && !upstreamMats(upId, b, req)[mat]) { alert(upId + ' 에서 나가는 물질수지 중에서 골라 주세요.'); KIP.app.commit(); return true; }
      if (b.nodes[target.toUpperCase()]) target = target.toUpperCase();
      if (target === s.form.eq) { alert('자기 자신과는 연결할 수 없습니다.'); return true; }
      var amtRaw = val('seAmt').replace(/,/g, ''), amt = amtRaw === '' ? null : Number(amtRaw);
      if (amt !== null && !(isFinite(amt) && amt >= 0)) { alert('유량은 0 이상의 숫자로 적어 주세요.'); return true; }
      s.pending = { eq: s.form.eq, side: s.form.side, target: target, material: mat, amount: amt, lane: s.form.side === 'out' ? (val('seLane') || 'main') : 'main' };
      s.form = null;
    }
    else if (act === 'se-pending-cancel') s.pending = null;
    else if (act === 'se-edit-cancel') s.edit = null;
    else if (act === 'se-edit-ok') {
      var err = saveEdit(s.edit, req, b, val);
      if (err) { alert(err); return true; }
      s.edit = null;
    }

    else return false;
    req.updatedAt = new Date().toISOString();
    KIP.app.commit();
    return true;
  }

  // 더블클릭으로 여는 수정 창. ed = { type: 'id' | 'body' | 'cell' | 'ref', eq, key, uid }
  function editHtml(ed, req) {
    var e = req.addEquipment.filter(function (x) { return x.id === ed.eq; })[0], body = '', title = '';
    function inp(id, label, value, ph, attr) { return '<label>' + label + '<input id="' + id + '" value="' + esc(value || '') + '" placeholder="' + esc(ph || '') + '"' + (attr || '') + '></label>'; }
    if (!e) return '';
    if (ed.type === 'id') {
      title = '설비 번호';
      body = '<div class="se-grid">' + inp('seEdId', '설비 번호 *', e.id, '예: I-PP11002') + '</div><p class="note">상자 맨 윗줄에 적히는 번호입니다. 바꾸면 이 설비에 이어 둔 유입·유출 연결도 새 번호를 따라갑니다.</p>';
    } else if (ed.type === 'body') {
      title = '설비 내용';
      body = '<div class="se-grid one">' + inp('seEdPurpose', '설비 목적', e.permitName, '예: 펄프·종이 및 종이제품 제조시설(저장시설)') + inp('seEdName', '설비 이름 *', e.name, '예: SCREW PRESS #2') +
        inp('seEdItem', '인허가 번호', e.itemNo === '????' ? '' : e.itemNo, '비우면 ????') +
        '<label>용량<span class="se-unit"><input id="seEdSpec" inputmode="decimal" value="' + esc(String(e.capacity || '').replace(/㎥$/, '')) + '" placeholder="예: 100"><b>㎥</b></span></label>' +
        inp('seEdCount', '갯수', e.count, '예: 1ea') + '</div><p class="note">상자 안에 위에서부터 이 순서대로 적힙니다.</p>';
    } else if (ed.type === 'cell') {
      var lab = ed.key === 'ww' ? '폐수' : ed.key;
      title = '발생물질 칸 · ' + lab;
      body = '<div class="se-grid">' + inp('seEdCode', lab + ' 번호', (e.codes || {})[ed.key], ed.key === 'ww' ? '예: W-210102' : ed.key === '폐기물' ? '예: Ws-210101' : ed.key === '소음진동' ? '예: N-210101' : '예: A-210101') + '</div><p class="note">' + esc(lab) + ' 글자 아래에 적히는 번호입니다. 비우면 적지 않습니다.</p>';
    } else {
      var p = req.addPipes.filter(function (x) { return x.uid === ed.uid; })[0];
      if (!p || !p.box) return '';
      var isIn = p.box.side === 'in', info = refInfo(p, isIn), d = refDefault(p, isIn);
      title = (isIn ? '유입원' : '유출처') + ' 상자 내용';
      body = '<div class="se-grid">' + inp('seEdTarget', '좌상단 · 설비 번호 *', info.id, '설비 번호 또는 외부 이름', ' list="seNodes"') + inp('seEdItem', '우상단 · 인허가 번호', info.itemNo, d.itemNo) +
        inp('seEdSheet', '좌하단 · 엑셀 시트명', info.sheet, d.sheet || '예: PW-01-01') + inp('seEdPurpose', '우하단 · 설비 목적', info.purpose, d.purpose) + '</div>' +
        '<p class="note">상자 안의 네 자리에 그대로 적힙니다. 설비 번호를 공정도에 있는 설비로 바꾸면 나머지 세 칸은 그 설비 정보로 다시 채워집니다.</p>';
    }
    return '<div class="se-modal-back"><div class="se-modal se-edit"><h4>' + esc(title) + ' <small>' + esc(e.id) + '</small></h4>' + body +
      '<div class="se-modal-foot"><button data-act="se-edit-cancel">취소</button> <button class="primary" data-act="se-edit-ok">저장</button></div></div></div>';
  }
  // 유입·유출 상대 설비 바꾸기. 문제가 있으면 안내 문구를, 없으면 ''를 돌려준다
  function changeOther(req, op, mineId, v2) {
    var inSide = op.to === mineId, up = v2.toUpperCase(), isNode = !!cur.nodes[up];
    if (!v2) return '설비 번호나 외부 이름을 입력하세요.';
    if (isNode && up === mineId) return '자기 자신과는 연결할 수 없습니다.';
    if (inSide && isNode && !upstreamMats(up, cur.b, req)[op.material]) return up + ' 은(는) ' + op.material + ' 을(를) 수치가 있는 배관으로 내보내지 않아 유입 설비로 쓸 수 없습니다((필요시) 배관뿐이거나 내보내지 않음).';
    var before = inSide ? (op.from || op.fromLabel) : (op.to || op.toLabel);
    if ((isNode ? up : v2) === before) return '';
    if (inSide) { op.from = isNode ? up : ''; op.fromLabel = isNode ? '' : v2; }
    else { op.to = isNode ? up : ''; op.toLabel = isNode ? '' : v2; }
    op.replaces = [];       // 상대 설비가 바뀌면 이전에 고른 "가져올 배관"은 맞지 않으므로 비운다
    if (op.box) op.box.text = {};      // 상자 글자도 새 설비 정보로 다시 채운다
    return '';
  }
  function saveEdit(ed, req, b, val) {
    var e = req.addEquipment.filter(function (x) { return x.id === ed.eq; })[0];
    if (!e) return '';
    if (ed.type === 'id') {
      var id = val('seEdId').toUpperCase();
      if (!id) return '설비 번호를 입력하세요.';
      if (id === e.id) return '';
      if (b.nodes[id] || req.addEquipment.some(function (x) { return x.id === id; })) return '이미 있는 설비 번호입니다: ' + id;
      req.addPipes.forEach(function (p) { if (p.from === e.id) p.from = id; if (p.to === e.id) p.to = id; if (p.box && p.box.eq === e.id) p.box.eq = id; });
      if (req.keep && req.keep[e.id]) { req.keep[id] = req.keep[e.id]; delete req.keep[e.id]; }
      var s = cur.ui.se;
      if (s.form && s.form.eq === e.id) s.form.eq = id;
      if (s.pending && s.pending.eq === e.id) s.pending.eq = id;
      if (cur.ui.pickNode === e.id) cur.ui.pickNode = id;
      e.id = id;
    } else if (ed.type === 'body') {
      if (!val('seEdName')) return '설비 이름을 입력하세요.';
      e.permitName = val('seEdPurpose'); e.name = val('seEdName'); e.itemNo = val('seEdItem') || '????';
      e.capacity = KIP.changes.capacityText(val('seEdSpec')); e.count = val('seEdCount');
    } else if (ed.type === 'cell') {
      e.codes = e.codes || {};
      if (val('seEdCode')) e.codes[ed.key] = val('seEdCode'); else delete e.codes[ed.key];
    } else {
      var p = req.addPipes.filter(function (x) { return x.uid === ed.uid; })[0];
      if (!p || !p.box) return '';
      var isIn = p.box.side === 'in', was = refInfo(p, isIn).id;
      var bad = changeOther(req, p, e.id, val('seEdTarget'));
      if (bad) return bad;
      if (refInfo(p, isIn).id !== was) return '';      // 설비 번호가 바뀌면 나머지 세 칸은 새 설비 정보로 다시 채운다(창에 남아 있던 이전 설비의 글자는 버린다)
      var d = refDefault(p, isIn), t = {};
      [['sheet', 'seEdSheet'], ['itemNo', 'seEdItem'], ['purpose', 'seEdPurpose']].forEach(function (f) { if (val(f[1]) !== d[f[0]]) t[f[0]] = val(f[1]); });   // 자동으로 채워지는 값과 같으면 따로 저장하지 않는다
      p.box.text = t;
    }
    return '';
  }

  function afterRender(box, ui) {

    var s = se(ui), wrap = box.querySelector('.se-wrap');
    lastUi = ui;
    if (wrap) {
      wrap.scrollLeft = s.scroll[0]; wrap.scrollTop = s.scroll[1];
      if (s.focus) {          // 찾기에서 고른 설비가 보이도록 옮긴다
        var fe = null;
        Array.prototype.forEach.call(wrap.querySelectorAll('.se-blk, .se-eq'), function (el) { if ((el.dataset.blk || el.dataset.eq) === s.focus) fe = el; });
        if (fe) { var fr = fe.getBoundingClientRect(), wr0 = wrap.getBoundingClientRect(); wrap.scrollTop += fr.top - wr0.top - Math.max(20, (wrap.clientHeight - fr.height) / 2); wrap.scrollLeft += fr.left - wr0.left - Math.max(20, (wrap.clientWidth - fr.width) / 2); s.scroll = [wrap.scrollLeft, wrap.scrollTop]; }
        s.focus = '';
      }
      wrap.addEventListener('scroll', function () { s.scroll = [wrap.scrollLeft, wrap.scrollTop]; });
    }
    var ul = box.querySelector('.se-up-list');       // 배치 대기 목록: 하나 놓을 때마다 맨 위로 돌아가지 않게 한다
    if (ul) { ul.scrollTop = s.upScroll || 0; ul.addEventListener('scroll', function () { s.upScroll = ul.scrollTop; }); }
    var pb = box.querySelector('.se-panel-body');
    if (pb) {
      pb.scrollTop = s.panelScroll || 0;
      pb.addEventListener('scroll', function () { s.panelScroll = pb.scrollTop; });
      if (s.refocus) { var rf = pb.querySelector(s.refocus); if (rf) { rf.focus(); if (rf.select && rf.type !== 'color') rf.select(); } }
    }
    s.refocus = '';
    if (hooked) return;
    hooked = true;
    // 설비 찾기 · 수정 모드 (열린 요청이 없을 때도 동작한다)
    document.addEventListener('input', function (e) {
      if (e.target.id !== 'seFind') return;
      var list = e.target.parentNode.querySelector('.se-find-list');
      list.innerHTML = e.target.value.trim() ? findRows(e.target.value) : '';
      list.style.display = list.innerHTML ? 'block' : 'none';
    });
    document.addEventListener('keydown', function (e) {
      if (e.target.id !== 'seFind' || e.key !== 'Enter') return;
      var first = e.target.parentNode.querySelector('[data-se2="find-pick"]');
      if (first) KIP.requestView.showEquipment(first.dataset.id);
    });
    document.addEventListener('click', function (e) {
      if (!e.target.closest) return;
      var b2 = e.target.closest('[data-se2]');
      if (b2 && b2.dataset.se2 === 'find-pick') { KIP.requestView.showEquipment(b2.dataset.id); return; }
      if (b2 && b2.dataset.se2 === 'pick-mode' && lastUi) { se(lastUi).pick = !se(lastUi).pick; KIP.app.commit(); return; }
      if (!e.target.closest('.se-find')) Array.prototype.forEach.call(document.querySelectorAll('.se-find-list'), function (l) { l.style.display = 'none'; });
      // 수정 모드: 시트의 설비를 한 번만 눌러도 설비 정보를 연다
      if (!cur || !cur.ui.se.pick || !e.target.closest('.se-inner')) return;
      var h1 = e.target.closest('.se-hit, .se-blk');
      if (h1) openPanel(h1.dataset.eq || h1.dataset.blk);
    });
    document.addEventListener('pointerdown', function (e) {
      var grip = e.target.closest ? e.target.closest('.se-panel-grip') : null;
      if (grip && e.button === 0) { startPanelResize(e, grip); return; }
      var el = e.target.closest ? e.target.closest('[data-drag]') : null;
      if (el && e.button === 0) startDrag(e, el);
    });
    document.addEventListener('pointermove', moveDrag);
    // 설비 상자를 더블클릭하면 오른쪽에 설비 정보 창이 열린다(신규·기존 모두). 유입원/유출처 상자는 글자를 고치는 창이 열린다
    document.addEventListener('dblclick', function (e) {
      if (!cur || !e.target.closest || !e.target.closest('.se-inner')) return;
      var h = e.target.closest('.se-hit, .se-blk'), r = e.target.closest('.se-ref.draft'), s = cur.ui.se;
      // 유입원·유출처 상자: 그 설비가 있는 공정·시트로 간다. 돌아올 때는 "← 이전 화면"
      var rx = e.target.closest('.se-refx, .se-ref');
      if (rx && rx.dataset.other && !e.altKey && refIdx[rx.dataset.other]) { KIP.requestView.goEquipment(rx.dataset.other); return; }
      if (h) { openPanel(h.dataset.eq || h.dataset.blk); return; }
      else if (r) {
        var p = cur.req.addPipes.filter(function (x) { return x.uid === r.dataset.uid; })[0];
        if (!p || !p.box) return;
        s.edit = { type: 'ref', eq: p.box.eq, uid: p.uid };
      } else return;
      KIP.app.commit();
    });

    document.addEventListener('pointerup', function () { endDrag(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && drag) endDrag(true); });
  }

  // 엑셀 내보내기용: 확정 설계에 들어간 설비만 놓은 장면(작성 중인 변경안은 넣지 않는다)
  function exportScene(fileName, sheetName) {
    var p = project(), file = p.flowsheets.files.filter(function (f) { return f.fileName === fileName; })[0];
    var sheet = file && file.sheets.filter(function (s) { return s.name === sheetName; })[0];
    var L = sheet && (KIP.FLOWSHEET_LAYOUT || {})[fileName + '|' + sheetName];
    if (!L || !(sheet.header || L.header)) return null;
    var req = KIP.changes.createRequest(''), b = KIP.redistribute.base(p), ctx = { file: file, sheet: sheet, L: L };
    refIdx = KIP.equipEdit ? KIP.equipEdit.index(null) : {};
    var scene = buildScene(L, sheet, itemsFor(ctx, req, null), nodesOf(b, req));
    scene.sheet = sheet; scene.base = b;
    return scene;
  }

  KIP.sheetEditor = { svgHtml: svgHtml, exportScene: exportScene, emissionsOf: emissionsOf, emissionCodes: emissionCodes, html: html, findHtml: findHtml,
 onClick: onClick, onChange: onChange, afterRender: afterRender, buildScene: buildScene, blockBox: blockBox };
})(window.KIP = window.KIP || {});
