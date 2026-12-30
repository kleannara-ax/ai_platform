/*
 * 폐쇄된 배관 (사용자 요구 2026-12-17)
 *
 * 공정도에서 취소선은 삭제 표시다. 그런데 보내는 쪽 시트에서는 유출처 상자에 취소선을 긋고 유량 문구도 지웠는데,
 * 받는 쪽 시트에는 유입 수치가 취소선 없이 남아 있는 곳이 있다. 그대로 두면 없어진 배관이 합계에 들어가므로 뺀다.
 *
 * 설비 A → 설비 B 문구를 빼는 경우
 *   1. A 옆의 유출처 상자 B가 취소선이다. 또는 B로 가는 화살표에 "폐쇄" 상자가 있고, B가 다른 곳에서 취소선으로 적혀 있다.
 *   2. A의 설비 상자가 취소선이고, B도 다른 곳에서 취소선으로 적혀 있다.
 * 어느 쪽이든 A의 시트에 B로 가는 살아 있는 화살표나 유출 문구가 하나도 없을 때만 뺀다.
 * 자기 시트에서 상자째 취소선인 설비로 들어가는 문구는 그대로 둔다. 취소선 상자를 지나 다음 설비로 가는 배관이라 빼면 앞뒤 수지가 끊긴다.
 * 원본 문구는 고치지 않는다. 문구에 gone 표시만 하고, 합계를 내는 쪽(flowsheet.js · merge.js · redistribute.js)이 건너뛴다.
 */
(function (KIP) {
  'use strict';

  var ID = /[A-Z]-P[A-Z]\d{5}/g;

  function at(cell) {
    var m = /^([A-Z]+)(\d+)$/.exec(cell), c = 0, i;
    for (i = 0; i < m[1].length; i++) c = c * 26 + m[1].charCodeAt(i) - 64;
    return { c: c - 1, r: Number(m[2]) };
  }

  // 시트의 유출처 상자 목록 [{ ids, row, strike, boxed(화살표 위에 "폐쇄" 상자) }]
  function targets(L) {
    var shut = L.tx.filter(function (t) { return String(t[2]).replace(/\s+/g, '') === '폐쇄'; });
    var lines = L.cn.map(function (a) { return { x1: Math.min(a[0], a[4]), x2: Math.max(a[0], a[4]), y1: a[2] + a[3] / 16 + 1, y2: a[6] + a[7] / 16 + 1 }; })
      .filter(function (a) { return Math.abs(a.y1 - a.y2) < 0.7 && a.x2 > a.x1; });
    return (L.refs || []).filter(function (r) { return r[0] === 'final'; }).map(function (r) {
      var o = { ids: [], row: r[2], strike: false, boxed: false };
      L.tx.forEach(function (t) {
        if (t[1] < r[1] || t[1] > r[1] + 2 || t[0] < r[2] || t[0] > r[3]) return;
        var ids = String(t[2]).match(ID);
        if (!ids) return;
        o.ids = o.ids.concat(ids);
        if ((L.st[t[3]] || {}).k) o.strike = true;
      });
      o.boxed = shut.some(function (p) {
        return lines.some(function (l) {
          return l.y1 >= p[0] - 0.2 && l.y1 <= p[0] + (p[5] || 1) + 0.2 && l.y1 >= r[2] - 0.2 && l.y1 <= r[3] + 1.2 &&
            p[1] >= l.x1 - 6 && p[1] <= l.x2 + 3 && l.x2 >= r[1] - 3;
        });
      });
      return o;
    }).filter(function (o) { return o.ids.length; });
  }

  // 없어진 배관의 문구에 gone 표시를 하고 목록을 돌려준다 [{ key, sheet, cell, from, to, material, amount }]
  function mark(data) {
    var LS = KIP.FLOWSHEET_LAYOUT || {}, canon = {}, dead = {}, alive = {}, struck = {}, live = {}, seen = {}, list = [], sheets = [];
    function c(id) { return canon[id] || id; }
    data.files.forEach(function (f, fi) {
      f.sheets.forEach(function (s, si) {
        s.flows.forEach(function (fl) { delete fl.gone; });
        if (s.hidden) return;
        var L = LS[f.fileName + '|' + s.name];
        sheets.push({ s: s, key: fi + ':' + si + ':', refs: L && L.tx && L.cn ? targets(L) : [] });
        s.blocks.forEach(function (b) {
          (b.ids && b.ids.length ? b.ids : [b.id]).forEach(function (id) { if (!canon[id]) canon[id] = b.id; });
          (b.strike ? dead : alive)[b.id] = true;
        });
      });
    });
    Object.keys(dead).forEach(function (id) { if (alive[id]) delete dead[id]; else struck[id] = true; });
    sheets.forEach(function (x) { x.refs.forEach(function (r) { if (r.strike) r.ids.forEach(function (id) { struck[c(id)] = true; }); }); });

    sheets.forEach(function (x) {
      // 설비 A 옆의 유출처: A의 첫 행부터 취소선이 아닌 다음 설비가 시작하기 전까지.
      // 안쪽으로 들여 그린 설비나 다른 칸의 설비가 A 옆에서 먼저 시작하기도 해서, 없앤 배관은 같은 칸의 다음 설비까지 찾는다
      var blocks = x.s.blocks.filter(function (b) { return b.zone === 'emit' || b.zone === 'prevent'; }).map(function (b) { var p = at(b.cell); return { b: b, r: p.r, c: p.c }; });
      blocks.forEach(function (a) {
        var end = blocks.reduce(function (n, o) { return o.r > a.r && !o.b.strike ? Math.min(n, o.r) : n; }, Infinity);
        var far = blocks.reduce(function (n, o) { return o.r > a.r && !o.b.strike && o.b.zone === a.b.zone && o.c <= a.c + 1 ? Math.min(n, o.r) : n; }, Infinity);
        x.refs.forEach(function (r) {
          if (r.row < a.r - 1 || r.row >= far) return;
          r.ids.forEach(function (id) {
            var to = c(id), k = a.b.id + '>' + to;
            if (r.strike || (r.boxed && struck[to])) seen[k] = true; else if (r.row < end) live[k] = true;
          });
        });
      });
      x.s.flows.forEach(function (fl) {
        if (fl.strike || fl.closed || fl.duplicate || !fl.owner || (fl.dir !== 'out' && fl.dir !== 'treat') || !fl.other) return;
        (fl.other.ids || []).forEach(function (id) { live[c(fl.owner) + '>' + c(id)] = true; });
      });
    });

    sheets.forEach(function (x) {
      x.s.flows.forEach(function (fl) {
        if (fl.strike || fl.closed || fl.duplicate || !fl.owner || !fl.other) return;
        var ids = (fl.other.ids || []).map(c).filter(function (id, i, all) { return all.indexOf(id) === i; }), own = c(fl.owner);
        if (fl.dir !== 'in' || ids.length !== 1) return;
        var from = ids[0], to = own, k = from + '>' + to;
        if (dead[to] || live[k] || !(seen[k] || (dead[from] && struck[to]))) return;
        fl.gone = true;
        list.push({ key: x.key + fl.cell, sheet: x.s.name, cell: fl.cell, from: from, to: to, material: fl.material || '', amount: fl.amount });
      });
    });
    return list;
  }

  KIP.closed = { mark: mark };
})(window.KIP = window.KIP || {});
