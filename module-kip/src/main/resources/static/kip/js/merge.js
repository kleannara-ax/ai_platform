/*
 * 합류 배관 (사용자 확인 2026-12-17)
 *
 * 위 설비 A에서 아래 설비 B로 내려가는 세로선 중간에 옆에서 유입 X가 붙는 곳을 찾는다.
 *   B의 유입 = A의 유출(U) + 중간 유입(X).   세로선 아래에 적힌 수치 T는 보통 이미 합친 양이다(T = U + X).
 * 그대로 더하면 X를 두 번 세거나(T + X) A의 유출을 T로 읽게 되므로, 배관의 유량은 U로 보고 문구에는 합친 양을 적는다.
 *
 * 찾는 법: 왼쪽에서 온 가로 화살표의 끝이 설비 상자가 아니라 두 설비 사이 세로선에 닿는 곳(배치 정보의 연결선과 상자 좌표).
 * 읽는 법(mode):
 *   after  T는 합친 뒤의 양 → U = T − X
 *   before T는 합치기 전의 양 → U = T
 *   calc   세로선에 수치가 없음 → A의 남는 양이 B의 모자란 양과 꼭 맞을 때만 그 양으로 본다
 *   up     합친 뒤 B가 아니라 A의 옆으로 나간다 → X를 A의 유입으로 본다
 *   (없음)  위 어느 것으로 읽어도 두 설비의 수지가 더 나빠지면 합류로 보지 않고 원래 해석을 그대로 둔다
 * 위 설비 옆에 유출 수치가 적혀 있으면 그 수치로 after / before 를 가르고, 없으면 두 설비의 수지가 맞는 쪽을 고른다.
 * 판정은 엑셀 원본 수치에 확정된 "원본 정정"만 반영해서 한다(변경안을 고칠 때마다 해석이 달라지지 않게).
 */
(function (KIP) {
  'use strict';

  var NEAR = 0.03;        // 문구를 소수 둘째 자리로 반올림해 적으면서 생기는 차이
  var cache = typeof WeakMap === 'function' ? new WeakMap() : null;       // 시트의 blocks 배열 → 합류 목록

  function cellOf(ref) {
    var m = /^([A-Z]+)(\d+)$/.exec(ref), c = 0, i;
    for (i = 0; i < m[1].length; i++) c = c * 26 + m[1].charCodeAt(i) - 64;
    return { c: c - 1, r: Number(m[2]) };
  }
  function r6(v) { return Math.round(v * 1e6) / 1e6; }
  function usable(fl) { return !fl.strike && !fl.closed && !fl.gone && !fl.duplicate && fl.amount !== null && KIP.redistribute.isTon(fl.unit); }

  // 세로선 중간에 붙는 유입 찾기. 좌표의 세로는 엑셀 행 번호(5행의 윗변 = 5), 가로는 0부터 센 열
  function find(sheet, L, hdr) {
    var boxes = sheet.blocks.filter(function (b) { return b.zone === 'emit' || b.zone === 'prevent'; }).map(function (b) {
      var x = KIP.sheetEditor.blockBox(L, hdr, b);
      return { id: b.id, cell: b.cell, top: x.top, bottom: x.bottom + 1, left: x.left, right: x.outer + 1 };
    });
    var lines = L.cn.map(function (a) { return { x1: a[0], y1: a[2] + a[3] / 16 + 1, x2: a[4], y2: a[6] + a[7] / 16 + 1 }; });
    var vs = lines.filter(function (a) { return Math.abs(a.x1 - a.x2) <= 1 && Math.abs(a.y1 - a.y2) >= 1; })
      .map(function (a) { return { x: a.x1, top: Math.min(a.y1, a.y2), bottom: Math.max(a.y1, a.y2) }; });
    var groups = {}, order = [], seen = {};
    lines.forEach(function (h) {
      if (Math.abs(h.y1 - h.y2) >= 0.7 || Math.abs(h.x1 - h.x2) < 2) return;
      var from = Math.min(h.x1, h.x2), end = Math.max(h.x1, h.x2), y = (h.y1 + h.y2) / 2;
      if (from >= hdr.emit || end >= hdr.prevent) return;
      var v = vs.filter(function (q) { return Math.abs(q.x - end) <= 1 && q.top < y - 0.1 && q.bottom > y + 0.1; })
        .sort(function (a, b) { return (a.bottom - a.top) - (b.bottom - b.top); })[0];
      if (!v) return;
      // 화살표 끝에 설비 상자의 왼쪽 변이 있으면 그 설비의 유입이다
      if (boxes.some(function (b) { return y >= b.top - 0.1 && y <= b.bottom + 0.1 && b.left >= end - 1 && b.left <= end + 1; })) return;
      var fl = sheet.flows.filter(function (f) {
        var p = cellOf(f.cell);
        return f.dir === 'in' && p.c <= hdr.emit && p.c >= from - 3 && Math.abs(p.r + 1 - y) <= 1.3;
      }).sort(function (a, b) { return Math.abs(cellOf(a.cell).r + 1 - y) - Math.abs(cellOf(b.cell).r + 1 - y); })[0];
      if (!fl || !usable(fl) || !fl.ownerCell || seen[fl.cell]) return;
      function on(b) { return b.left <= v.x + 1 && b.right >= v.x - 1; }
      var low = boxes.filter(function (b) { return on(b) && b.top - v.bottom <= 2.3 && b.top - v.bottom >= -1.3; }).sort(function (a, b) { return a.top - b.top; })[0];
      var up = boxes.filter(function (b) { return on(b) && Math.abs(b.bottom - v.top) <= 1.6; })[0];
      if (!low || !up || low.id === up.id) return;
      seen[fl.cell] = true;
      var k = v.x + ':' + v.top + ':' + v.bottom;
      if (!groups[k]) { groups[k] = { up: up, low: low, v: v, xs: [], first: y, last: y }; order.push(k); }
      groups[k].xs.push(fl);
      groups[k].first = Math.min(groups[k].first, y); groups[k].last = Math.max(groups[k].last, y);
    });
    return order.map(function (k) { return labels(sheet, hdr, groups[k]); });
  }

  // 세로선 옆에 적힌 수치: below = 합류 아래(T), above = 위 설비의 유출(U)
  function labels(sheet, hdr, g) {
    var list = sheet.flows.filter(function (f) { return usable(f) && (f.dir === 'internal' || f.dir === 'unknown') && g.xs.indexOf(f) === -1; }).map(function (f) {
      var p = cellOf(f.cell);
      return { f: f, y: p.r + 0.5, dx: Math.abs(p.c - g.v.x), src: f.other && f.other.ids.length ? f.other.ids[0] : '' };
    }).filter(function (x) { return x.dx <= 9 && x.y > g.v.top - 1.2 && x.y < g.v.bottom + 1; }).sort(function (a, b) { return a.dx - b.dx || a.y - b.y; });
    var t = list.filter(function (x) { return x.f.dir === 'internal' && x.f.ownerCell === g.low.cell && x.src === g.up.id && x.y > g.last - 1; })[0];
    var u = list.filter(function (x) {
      return x !== t && x.dx <= 4 && x.y < g.first - 0.4 && (x.f.dir === 'unknown' ? x.f.ownerCell === g.up.cell : x.src === g.up.id);
    })[0];
    // 같은 세로선에 같은 수치를 한 번 더 적은 문구
    var again = t ? list.filter(function (x) { return x !== t && x !== u && x.f.dir === 'unknown' && x.y > g.last - 1 && x.dx <= 4 && Math.abs(x.f.amount - t.f.amount) <= 1e-9; }) : [];
    return {
      up: g.up.id, upCell: g.up.cell, low: g.low.id, lowCell: g.low.cell, mode: '', calc: null,
      xs: g.xs.map(function (f) { return f.cell; }), x: r6(g.xs.reduce(function (n, f) { return n + f.amount; }, 0)),
      below: t ? t.f.cell : '', belowAmount: t ? t.f.amount : null, again: again.map(function (x) { return x.f.cell; }),
      above: u ? u.f.cell : '', aboveAmount: u ? u.f.amount : null
    };
  }

  /*
   * 시트의 설비별 합계에 합류를 반영하는 준비: 합류에 쓰인 문구를 빼고, 나중에 더할 양을 돌려준다(flowsheet.js balances 가 쓴다).
   * 반환 { flows, add: [{ cell, side, amount }] }
   */
  function apply(flows, list, calcNow) {
    var by = {}, skip = {}, owner = {}, add = [];
    flows.forEach(function (f) { by[f.cell] = f; });
    function amt(cell) { var f = by[cell]; return f && !f.strike && f.amount ? f.amount : 0; }
    list.forEach(function (m) {
      if (!m.mode) return;
      if (m.mode === 'up') { m.xs.forEach(function (c) { owner[c] = { id: m.up, cell: m.upCell }; }); return; }
      var x = m.xs.reduce(function (n, c) { return n + amt(c); }, 0), t = m.below ? amt(m.below) : null;
      var u = m.mode === 'calc' ? (calcNow && calcNow[m.key] !== undefined ? calcNow[m.key] : m.calc) : m.mode === 'after' ? t - x : t;
      m.xs.concat(m.below, m.above).forEach(function (c) { if (c) skip[c] = true; });
      add.push({ cell: m.upCell, side: 'out', amount: r6(u) }, { cell: m.lowCell, side: 'in', amount: r6(u + x) });
    });
    return {
      add: add,
      flows: flows.filter(function (f) { return !skip[f.cell]; }).map(function (f) {
        var o = owner[f.cell], copy = {};
        if (!o) return f;
        Object.keys(f).forEach(function (k) { copy[k] = f[k]; });
        copy.owner = o.id; copy.ownerCell = o.cell; delete copy.inStream;
        return copy;
      })
    };
  }

  // 어느 쪽으로 읽을지 정한다: 설비 수지가 가장 덜 어긋나는 해석. 같으면 앞의 것
  function decide(sheet, list) {
    function score() {
      var res = KIP.flowsheet.balances(sheet, list), n = 0;
      Object.keys(res).forEach(function (c) { if (Math.abs(res[c]['in'] - res[c].out) > NEAR) n++; });
      return n;
    }
    list.forEach(function (m) {
      if (m.below) {
        var after = m.belowAmount - m.x >= -NEAR;
        if (m.above && Math.abs(m.aboveAmount - m.belowAmount) <= NEAR) m.options = ['before', ''];
        else if (!after) m.options = ['before', ''];
        else if (m.above && Math.abs(m.aboveAmount + m.x - m.belowAmount) <= NEAR) m.options = ['after', ''];
        else m.options = ['after', 'before', ''];
      } else m.options = ['', 'up'];
      m.mode = m.options[0];
    });
    for (var round = 0; round < 3; round++) {
      var moved = false;
      list.forEach(function (m) {
        var keep = m.mode, best = null, bestN = Infinity;
        if (!m.below) {       // 수치가 없는 세로선: 위 설비에 남는 양과 아래 설비에 모자란 양(중간 유입을 더하고도)이 꼭 맞을 때만
          m.mode = 'calc'; m.calc = 0;
          var r = KIP.flowsheet.balances(sheet, list), left = r[m.upCell]['in'] - r[m.upCell].out, need = r[m.lowCell].out - r[m.lowCell]['in'];
          m.calc = null;
          m.options = left > NEAR && Math.abs(left - need) <= NEAR ? ['calc', '', 'up'] : ['', 'up'];
          if (m.options[0] === 'calc') m.calc = r6(left);
        }
        m.options.forEach(function (o) { m.mode = o; var n = score(); if (n < bestN) { bestN = n; best = o; } });
        m.mode = best;
        if (best !== keep) moved = true;
      });
      if (!moved) break;
    }
    return list.filter(function (m) { delete m.options; return m.mode; });
  }

  // 이 시트의 합류 목록. 배치 정보를 아직 불러오지 못했으면 null
  // prefix: 문구 열쇠의 앞부분("파일:시트:"), fixNow: 정정된 문구 수치
  function of(fileName, sheet, prefix, fixNow) {
    var L = (KIP.FLOWSHEET_LAYOUT || {})[fileName + '|' + sheet.name], hdr = sheet.header || (L && L.header), list = [];
    if (!L || !L.cn || !hdr || !KIP.sheetEditor) return null;
    if (!sheet.hidden) {
      var src = { blocks: sheet.blocks, flows: sheet.flows.map(function (f) {
        var v = fixNow[prefix + f.cell], copy = {};
        if (v === undefined) return f;
        Object.keys(f).forEach(function (k) { copy[k] = f[k]; });
        copy.amount = v;
        return copy;
      }) };
      list = decide(src, find(src, L, hdr));
      // 빼는 양(중간 유입)은 원본 문구의 수치로 잡는다
      list.forEach(function (m) { m.x = r6(sheet.flows.reduce(function (n, f) { return n + (m.xs.indexOf(f.cell) !== -1 ? f.amount || 0 : 0); }, 0)); });
    }
    list.forEach(function (m) { m.key = sheet.name + '!' + m.xs[0] + '+'; });      // 문구 없는 배관의 열쇠로도 쓴다
    if (cache) cache.set(sheet.blocks, list);
    return list;
  }
  // 합계 계산용: 공정도 해석 때(불러오기 중)나 배치 정보가 없을 때는 null
  function known(blocks) { return (cache && cache.get(blocks)) || null; }

  KIP.merge = { of: of, known: known, apply: apply };
})(window.KIP = window.KIP || {});
