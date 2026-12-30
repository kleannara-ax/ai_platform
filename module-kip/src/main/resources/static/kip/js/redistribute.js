/*
 * redistribute.js — 유량 조정 계산: 설비·배관을 추가하거나 제거할 때 전·후단 배관 유량을 다시 계산한다
 *
 * 세 가지 값을 구분한다.
 *   인허가 기준 최대량 : 통합공정도 엑셀에 적힌 수치. 프로그램이 바꾸지 않는다(상한으로 쓴다).
 *   확정 설계 유량     : 확정된 변경 요청이 반영된 현재 값. 처음에는 인허가 기준과 같다(changes.design 에 차이만 저장).
 *   변경안 유량        : 지금 작성 중인 변경 요청의 계산 결과. 확정하기 전에는 어디에도 반영하지 않는다.
 *
 * 배관 = "출발 설비 → 도착 설비(또는 외부)" 하나, 유량도 하나. 엑셀에는 출발 시트의 유출 문구와 도착 시트의
 * 유입 문구 두 곳에 적히지만 한 배관으로 묶어 양쪽 설비 수지에 같은 값을 쓴다.
 *
 * 조정 규칙 (사용자 요구 2026-12-01)
 *   A. 대체 이전   : 신규 배관이 기존 배관의 유량을 넘겨받으면 그만큼 기존 배관에서 빼고 신규 배관에 더한다.
 *   B. 비율 재배분 : "비율 자동 조절"이 켜져 있으면 설비의 목표 총량에서 신규·고정·이전 배관을 먼저 빼고,
 *                    남은 양을 조정 가능한 기존 배관에 "확정 설계 유량" 비율대로 나눈다.
 *                    예) 총 유출 200, 기존 100/50/50, 신규 50 → 75/37.5/37.5
 *   C. 제거        : 제거한 배관은 0. 설비를 제거하면 연결된 배관 전부 제거. 상대 설비 수지를 다시 계산한다.
 *   전·후단 전달   : 설비의 목표 총유출 = 확정 설계 총유출 + 유입 변화량 (총유출 유지로 지정한 설비는 설계 총유출 그대로).
 *                    조정된 배관의 도착 설비로 같은 절차를 이어 간다. 한 설비로 들어오는 변화는 모두 더한 뒤 한 번 계산한다.
 *   순환 구간      : 영향이 순환 구간(서로 되돌아오는 설비 묶음)에 닿으면 그 설비에서 전달을 멈추고 확인 지점으로 표시한다.
 *   자동으로 하지 않는 것: 인허가 기준 변경, 수치 없는 (필요시) 배관 열기, 외부 취수·방류 임의 변경.
 *
 * 사용자 피드백 2026-12-02
 *   - 설비 사이를 도는 배관(공정 안·공정 사이 순환)은 인허가 기준보다 커져도 된다(오류 아님). 대신 흐름도에서
 *     설비에 기존 대비 증가량을 빨간색으로 보여 준다. 공정 밖으로 나가거나 밖에서 들어오는 배관은 여전히 상한을 넘을 수 없다.
 *   - 하천 방류량과 하천 유입량은 어떤 경우에도 바뀔 수 없다(자동 조정 대상에서 빼고, 직접 바꿔도 오류).
 *   - 기존 경로와 신규 경로를 함께 쓰는 것은 막지 않는다. 대체 여부는 배관마다 사용자가 지정한다.
 *
 * 배분은 같은 물질의 배관끼리만 한다(사용자 결정 2026-11-25). 유입 물질과 같은 물질의 유출 배관이 없으면
 * 임의로 다른 물질에 나누지 않고 확인 항목으로 남긴다.
 * 계산은 언제나 확정 설계에서 새로 시작한다(미리보기 결과를 다음 계산의 기준으로 쓰지 않는다).
 */
(function (KIP) {
  'use strict';

  var TOL = 1e-6, SAME = 0.0051;
  var cache = { data: null, graph: null, key: '' };

  function norm(s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); }
  function isTon(u) { u = String(u || '').toLowerCase(); return u === '톤/일' || u === 'ton/일' || u === '/일'; }
  function round(v) { return Math.round(v * 1e6) / 1e6; }

  /* ---------- 1. 공정도에서 배관 목록 만들기 (인허가 기준) ---------- */

  function build(data) {
    // 합류 배관(merge.js)은 배치 정보로 찾는다. 배치는 나중에 파일별로 들어오므로 늘어날 때마다 다시 만든다
    // 어느 쪽으로 읽을지는 원본 수치에 확정된 "원본 정정"을 반영해 정한다. 일반 변경 요청으로는 해석이 달라지지 않는다
    var fix = corrections(), key = Object.keys(KIP.FLOWSHEET_LAYOUT || {}).length + '|' + JSON.stringify(fix) + JSON.stringify(correctionPipes());
    if (cache.data === data && cache.key === key) return cache.graph;
    var now = {}, closed = KIP.closed ? KIP.closed.mark(data) : [];      // 취소선으로 없앤 배관의 문구를 먼저 가려낸다
    if (Object.keys(fix).length) make(data, null).pipes.forEach(function (p) {
      if (fix[p.key] !== undefined) p.texts.forEach(function (t) { now[t.key] = t.parts ? textAmount(t, p, fix) : fix[p.key]; });
    });
    cache.graph = make(data, now); cache.graph.closed = closed; cache.data = data; cache.key = key;
    return cache.graph;
  }
  // 확정된 원본 정정 요청이 정한 유량 { 배관 열쇠: 문구에 적힐 양 }
  function corrections() {
    var o = {}, c = KIP.app && KIP.app.state.project && KIP.app.state.project.changes;
    ((c && c.requests) || []).forEach(function (r) {
      if (r.status === 'confirmed' && KIP.changes.isCorrection(r)) Object.keys(r.fixed || {}).forEach(function (k) { o[k] = r.fixed[k]; });
    });
    return o;
  }
  // 확정된 원본 정정이 새로 넣은 연결 중 다른 배관의 양을 넘겨받지 않는 것. 묶음 유출에서 받는 설비의 몫을 정할 때 쓴다(foldLumps)
  function correctionPipes() {
    var list = [], c = KIP.app && KIP.app.state.project && KIP.app.state.project.changes;
    ((c && c.requests) || []).forEach(function (r) {
      if (r.status !== 'confirmed' || !KIP.changes.isCorrection(r)) return;
      (r.addPipes || []).forEach(function (p) {
        if (p.from && p.to && !(p.replaces || []).some(function (x) { return x.pipe; })) list.push({ from: p.from, to: p.to, mat: norm(p.material), amount: Number(p.amount) || 0 });
      });
    });
    return list;
  }

  // fixNow: 정정된 문구 수치 { 문구 열쇠: 양 }. null 이면 합류를 따지지 않는다
  function make(data, fixNow) {
    var canon = {}, names = {}, ranges = {}, pipes = [], outSide = {}, inSide = {};

    data.files.forEach(function (f) {
      f.sheets.forEach(function (s) {
        if (s.hidden) return;
        s.blocks.forEach(function (b) {
          (b.ids && b.ids.length ? b.ids : [b.id]).forEach(function (id) { if (!canon[id]) canon[id] = b.id; });
          if (!names[b.id]) names[b.id] = b.lines[1] || '';
          if (b.ids && b.ids.length > 1 && (!ranges[b.id] || ranges[b.id].length < b.ids.length)) ranges[b.id] = b.ids.slice();
        });
      });
    });
    function c(id) { return canon[id] || id; }

    function addPipe(from, toIds, labels, fl, text, flags) {
      var uniq = toIds.filter(function (id, i) { return toIds.indexOf(id) === i; });
      var p = {
        key: text.sheet + '!' + text.cell, from: from, to: uniq.length === 1 ? uniq[0] : null, toIds: uniq,
        fromLabel: labels.from || '', toLabel: labels.to || '',
        mat: norm(fl.material), material: fl.material, orig: fl.amount, standby: fl.amount === null, texts: [text]
      };
      if (flags) Object.keys(flags).forEach(function (k) { p[k] = flags[k]; });
      pipes.push(p);
      return p;
    }

    var others = [], merges = [];
    data.files.forEach(function (f, fi) {
      f.sheets.forEach(function (s, si) {
        if (s.hidden) return;
        // 합류에 쓰인 문구: 중간 유입은 아래 설비의 유입으로, 위 설비 옆의 유출 수치는 따로 배관을 만들지 않고 같은 배관의 문구로 본다
        var role = {};
        ((fixNow && KIP.merge && KIP.merge.of(f.fileName, s, fi + ':' + si + ':', fixNow)) || []).forEach(function (m) {
          var x = { m: m, fi: fi, si: si, sheet: s.name, below: null, above: [], again: [] };
          merges.push(x);
          if (m.mode !== 'up') m.xs.forEach(function (cell) { role[cell] = { low: m.low }; });
          if (m.below) role[m.below] = { m: x, at: 'below' };
          if (m.above && m.mode !== 'up') role[m.above] = { m: x, at: 'above' };
          m.again.forEach(function (cell) { role[cell] = { m: x, at: 'again' }; });
        });
        s.flows.forEach(function (fl) {
          if (fl.strike || fl.closed || fl.gone || fl.duplicate || !fl.owner) return;
          if (fl.amount !== null && !isTon(fl.unit)) {      // 톤이 아닌 문구는 물질수지에 넣지 않는다. 설비를 옮길 때 함께 옮기려고 따로 모아 둔다
            others.push({ owner: c(fl.owner), out: fl.dir === 'out' || fl.dir === 'treat', ids: fl.other && fl.other.ids ? fl.other.ids.map(c) : [], label: fl.other ? fl.other.label || '' : '',
              material: fl.material || '', text: { fi: fi, sheet: s.name, cell: fl.cell, text: fl.text, at: [c(fl.owner)] } });
            return;
          }
          var ids = fl.other && fl.other.ids ? fl.other.ids.map(c) : [];
          var text = { key: fi + ':' + si + ':' + fl.cell, fi: fi, si: si, sheet: s.name, cell: fl.cell, text: fl.text, amount: fl.amount };
          var owner = c(role[fl.cell] && role[fl.cell].low || fl.owner), p, mk = role[fl.cell] && role[fl.cell].m;
          text.at = fl.dir === 'internal' ? [owner].concat(ids) : [owner];      // 이 문구가 붙어 있는 설비(위치를 옮긴 설비의 원래 문구를 찾을 때 쓴다)
          if (mk && role[fl.cell].at !== 'below') { mk[role[fl.cell].at].push(text); return; }
          if (mk) mk.below = text;
          if (fl.dir === 'out' || fl.dir === 'treat') {
            p = addPipe(owner, ids, { to: fl.other ? fl.other.label : '' }, fl, text);
            if (p.to && fl.amount !== null) (outSide[owner + '>' + p.to] = outSide[owner + '>' + p.to] || []).push(p);
          } else if (fl.dir === 'internal') {
            if (ids.length) addPipe(ids[0], [owner], {}, fl, text, { arrow: true });
          } else if (fl.dir === 'in') {
            var one = ids.length && ids.every(function (id) { return id === ids[0]; }) && canon[ids[0]] && ids[0] !== owner;
            if (one && fl.amount !== null) {
              // 도착 쪽 문구: 출발 시트의 유출 문구와 한 배관으로 묶는다(아래)
              var k = ids[0] + '>' + owner;
              (inSide[k] = inSide[k] || []).push({ mat: norm(fl.material), fl: fl, text: text });
            } else if (one) {
              addPipe(ids[0], [owner], {}, fl, text, { inOnly: true });
            } else if (!ids.length || !ids.some(function (id) { return canon[id]; })) {
              // 공정도에 없는 곳에서 들어오는 유입 = 외부 유입(하천수, 약품, 외기 등)
              addPipe(null, [owner], { from: (fl.other && (fl.other.label || fl.other.name)) || ids.join(', ') || '외부' }, fl, text);
            } else {
              // 여러 설비에서 함께 들어오는 유입: 출발 설비를 하나로 정할 수 없다
              addPipe(null, [owner], { from: ids[0] + ' 등 ' + ids.length + '개' }, fl, text, { fromIds: ids });
            }
          }
        });
      });
    });

    // 출발 쪽 문구와 도착 쪽 문구를 한 배관으로 묶는다
    Object.keys(inSide).forEach(function (k) {
      var outs = (outSide[k] || []).slice(), ins = inSide[k].slice();
      function attach(p, i, flag) {
        p.texts.push(i.text);
        if (Math.abs(p.orig - i.fl.amount) > SAME) p.mismatch = true;   // 원본에서 두 시트의 수치가 다름
        if (flag) p.materialDiffers = true;
      }
      // 한쪽 시트는 합계 하나로, 다른 쪽 시트는 나눠서 적은 배관(예: 유출 144.44 = 유입 72.22 + 72.22)은 나눠 적은 쪽을 배관으로 보고
      // 합계 문구는 그 배관들이 함께 쓴다(text.parts). 따로 세면 같은 유량을 두 번 더하게 된다
      function bySum() {
        var mats = {};
        outs.forEach(function (p) { (mats[p.mat] = mats[p.mat] || { o: [], i: [] }).o.push(p); });
        ins.forEach(function (i) { if (mats[i.mat]) mats[i.mat].i.push(i); });
        Object.keys(mats).forEach(function (m) {
          var o = mats[m].o, n = mats[m].i, parts;
          function total(list, get) { return list.reduce(function (t, x) { return t + get(x); }, 0); }
          if (o.length === 1 && n.length > 1 && Math.abs(total(n, function (i) { return i.fl.amount; }) - o[0].orig) <= SAME) {
            var first = o[0], sumText = first.texts[0], ends = k.split('>');
            parts = n.map(function (i, j) {
              if (j) return addPipe(ends[0], [ends[1]], {}, i.fl, i.text);
              first.orig = i.fl.amount; first.texts.push(i.text);
              return first;
            });
            parts.slice(1).forEach(function (p) { p.texts.push(sumText); });
            sumText.parts = parts;
          } else if (n.length === 1 && o.length > 1 && Math.abs(total(o, function (p) { return p.orig; }) - n[0].fl.amount) <= SAME) {
            parts = o.slice();
            parts.forEach(function (p) { p.texts.push(n[0].text); });
            n[0].text.parts = parts;
          } else return;
          outs = outs.filter(function (p) { return o.indexOf(p) === -1; });
          ins = ins.filter(function (i) { return n.indexOf(i) === -1; });
        });
      }
      [function (p, i) { return p.mat === i.mat && Math.abs(p.orig - i.fl.amount) <= SAME; },
       bySum,
       function (p, i) { return p.mat === i.mat; }].forEach(function (test) {
        if (test === bySum) { bySum(); return; }
        outs = outs.filter(function (p) {
          var j = -1;
          ins.some(function (i, n) { if (test(p, i)) { j = n; return true; } return false; });
          if (j < 0) return true;
          attach(p, ins.splice(j, 1)[0]);
          return false;
        });
      });
      if (outs.length === 1 && ins.length === 1) { attach(outs[0], ins[0], true); ins = []; }
      var parts = k.split('>');
      ins.forEach(function (i) { addPipe(parts[0], [parts[1]], {}, i.fl, i.text, { inOnly: true }); });
    });

    var groups = fixNow ? foldGroups(pipes, fixNow) : [];
    groups.forEach(function (g) { pipes.splice(pipes.indexOf(g.total), 1); });
    if (fixNow) groups = groups.concat(foldSplits(pipes, fixNow));
    if (fixNow) groups = groups.concat(foldLumps(pipes, fixNow));

    // 합류 배관: 유량은 위 설비가 내보낸 양으로 보고, 합류 아래 문구는 "그 양 + 중간 유입"으로 적는다
    merges.forEach(function (x) {
      var m = x.m, up = c(m.up), low = c(m.low);
      function has(p, cell) { return p.texts.some(function (t) { return t.fi === x.fi && t.si === x.si && t.cell === cell; }); }
      var xs = pipes.filter(function (p) { return m.xs.some(function (cell) { return has(p, cell); }); }), main;
      if (m.mode === 'up') { xs.forEach(function (p) { if (p.to === low) { p.to = up; p.toIds = [up]; } }); return; }
      if (m.mode === 'calc') {
        // 세로선에 수치가 적혀 있지 않다: 두 설비의 수지로 구한 양
        var like = pipes.filter(function (p) { return p.from === low && p.orig !== null; }).sort(function (a, b) { return b.orig - a.orig; })[0];
        main = addPipe(up, [low], {}, { material: like ? like.material : '', amount: m.calc }, { sheet: x.sheet, cell: m.xs[0] + '+' }, { calc: true });
        main.texts = [];
        return;
      }
      main = pipes.filter(function (p) { return has(p, m.below); })[0];
      if (!main) return;
      if (m.mode === 'after') {
        main.less = m.x; main.orig = round(main.orig - m.x);
        [x.below].concat(x.again).forEach(function (t) { t.join = { pipe: main, xs: xs }; });
        main.joined = x.below;
      }
      x.main = main;
      main.texts = main.texts.concat(x.above, x.again);
    });

    var repeats = fixNow ? foldRepeats(pipes) : [];

    // 같은 키가 겹치면(한 셀 문구가 두 번 쓰이는 일은 없지만 안전하게) 뒤에 번호를 붙인다
    var seen = {};
    pipes.forEach(function (p) { if (seen[p.key]) p.key += '#' + (++seen[p.key]); else seen[p.key] = 1; });

    var less = {};
    pipes.forEach(function (p) { if (p.less) less[p.key] = p.less; });
    return { canon: canon, names: names, ranges: ranges, repeats: repeats, pipes: pipes, others: others, less: less, groups: groups.map(function (g) { return g.text; }).filter(function (t, i, a) { return a.indexOf(t) === i; }), merges: merges.filter(function (x) { return x.m.mode === 'after' && x.main; }) };
  }

  /*
   * 묶음 문구 (사용자 확인 2026-12-17)
   * 보내는 시트에는 여러 설비로 가는 양을 한 줄로 묶어 적고 받는 시트에는 설비마다 나눠 적은 곳(또는 그 반대)이 있다.
   * 둘을 따로 세면 같은 유량을 두 번 더하게 되므로, 같은 물질로 서로 이어진 문구끼리 모아 양쪽 합이 같으면
   * 나눠 적은 쪽만 배관으로 두고 묶음 문구는 그 배관들의 합계 문구(text.group)로 본다. 합이 다르면 그대로 둔다.
   * 반환 [{ total: 뺄 배관, text: 묶음 문구 }]
   */
  function foldGroups(pipes, fixNow) {
    var NEAR = 0.03, res = [], outs = [], ins = [], design = (KIP.app && KIP.app.state.project && KIP.app.state.project.changes && KIP.app.state.project.changes.design) || {}, fix = corrections();
    function uniq(a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); }
    function val(p) { var v = fixNow[p.texts[0].key]; return v === undefined ? p.orig : v; }
    function sum(list) { return list.reduce(function (t, x) { return t + val(x.p); }, 0); }
    pipes.forEach(function (p) {
      if (p.orig === null || p.texts.length !== 1 || !p.toIds.length) return;
      // 정정이 아닌 변경으로 유량이 확정된 배관은 그 기록이 배관 단위라 묶지 않는다
      if (design.amounts && design.amounts[p.key] !== undefined && fix[p.key] === undefined && p.toIds.length + (p.fromIds || []).length > 1) return;
      if (p.inOnly || p.fromIds) ins.push({ p: p, from: p.fromIds ? uniq(p.fromIds) : [p.from], to: [p.to] });
      else if (p.from) outs.push({ p: p, from: [p.from], to: p.toIds });
    });
    function linked(o, i) { return o.p.mat === i.p.mat && i.from.indexOf(o.from[0]) !== -1 && o.to.indexOf(i.to[0]) !== -1; }
    // 묶음 문구가 둘 이상이면 나눠 적은 문구를 어느 묶음에 넣어야 합이 모두 맞는지 찾는다. 반환 [묶음마다의 문구 목록] 또는 null
    function split(fold, keep, byIn) {
      if (fold.length === 1) return [keep];
      if (keep.length > 12) return null;
      var part = fold.map(function () { return []; });
      function put(n) {
        if (n === keep.length) return part.every(function (list, k) { return list.length && Math.abs(sum(list) - val(fold[k].p)) <= NEAR; });
        return fold.some(function (t, k) {
          if (!(byIn ? linked(t, keep[n]) : linked(keep[n], t)) || sum(part[k]) + val(keep[n].p) - val(t.p) > NEAR) return false;
          part[k].push(keep[n]);
          if (put(n + 1)) return true;
          part[k].pop();
          return false;
        });
      }
      return put(0) ? part : null;
    }
    var seen = [], sets = [];
    outs.forEach(function (start) {
      if (seen.indexOf(start) !== -1) return;
      var set = { o: [], i: [] }, queue = [start];
      seen.push(start);
      while (queue.length) {
        var x = queue.pop(), isOut = outs.indexOf(x) !== -1;
        set[isOut ? 'o' : 'i'].push(x);
        (isOut ? ins : outs).forEach(function (y) { if (seen.indexOf(y) === -1 && (isOut ? linked(x, y) : linked(y, x))) { seen.push(y); queue.push(y); } });
      }
      if (set.i.length) sets.push(set);
    });
    var left = ins.filter(function (x) { return seen.indexOf(x) === -1; });
    sets.forEach(function (set) {
      var o = set.o, i = set.i;
      if (!o.concat(i).some(function (x) { return x.from.length > 1 || x.to.length > 1; })) return;
      if (Math.abs(sum(o) - sum(i)) > NEAR) {
        // 묶음에 적힌 설비 번호가 받는 시트와 조금 다른 곳: 같은 설비가 보낸, 짝이 없는 나머지 문구까지 더해 합이 꼭 맞을 때만 같은 묶음으로 본다
        if (o.length !== 1) return;
        var more = left.filter(function (x) { return x.p.mat === o[0].p.mat && x.from.length === 1 && x.from[0] === o[0].from[0]; });
        if (!more.length || Math.abs(sum(o) - sum(i.concat(more))) > SAME) return;
        i = i.concat(more);
      }
      var byIn = uniq(o.map(function (x) { return x.from[0]; })).length === 1, keep = byIn ? i : o, fold = byIn ? o : i;
      if (uniq(fold.map(function (x) { return (byIn ? x.from : x.to)[0]; })).length !== 1) return;      // 한쪽 끝이 설비 하나로 모이지 않으면 나눌 수 없다
      var shares = split(fold, keep, byIn);
      if (!shares) return;
      keep.forEach(function (x) {
        if (byIn) { x.p.from = o[0].from[0]; x.p.fromLabel = ''; delete x.p.fromIds; delete x.p.inOnly; }
        else { x.p.to = i[0].to[0]; x.p.toIds = [x.p.to]; }
      });
      fold.forEach(function (t, n) {
        var text = t.p.texts[0], ref = {};
        shares[n].forEach(function (x) { ref[x.p.key] = val(x.p); x.p.texts.push(text); });
        text.group = { key: t.p.key, pipes: shares[n].map(function (x) { return x.p; }), amount: val(t.p), ref: ref };
        res.push({ total: t.p, text: text });
      });
    });
    return res;
  }

  // 번호 여럿을 한 상자에 적은 설비(예: 1번 ~ 2번)는 공정도에 적힌 대로 범위로 보여 준다. 계산은 첫 번호로 한다
  function idText(id) {
    var ids = id && cache.graph && cache.graph.ranges[id];
    if (!ids) return id || '';
    function no(x) { var m = /(\d+)$/.exec(x); return m ? +m[1] : NaN; }
    return no(ids[ids.length - 1]) - no(ids[0]) === ids.length - 1 ? ids[0] + ' ~ ' + ids[ids.length - 1] : ids.join(', ');
  }

  /*
   * 한쪽에만 합쳐 적은 유량 (사용자 확인 2026-12-18)
   * 보내는 쪽 수치가 받는 쪽 수치보다 큰 배관에서, 그 차이가 짝이 없는 다른 유입 문구와 꼭 같으면 보내는 쪽이 두 갈래를 합쳐 적은 것이다.
   *  가) 같은 설비가 보낸, 다른 설비로 가는 유입 문구: 보내는 쪽이 도착 설비 하나만 적고 양은 합쳐 적었다
   *  나) 같은 설비로 들어오는 유입 문구인데 출발 설비가 다르게 적힌 것: 그 출발 설비가 같은 양을 이 배관의 출발 설비로 보내고 있으면(거쳐 가는 물)
   *      받는 쪽이 한 배관의 양을 둘로 나눠 적은 것이다
   * 배관은 나눠 적은 양으로 두고 합쳐 적은 문구는 그 합계 문구(text.group)로 본다. 반환 [{ text }]
   */
  function foldSplits(pipes, fixNow) {
    var res = [], design = (KIP.app && KIP.app.state.project && KIP.app.state.project.changes && KIP.app.state.project.changes.design) || {};
    function now(t) { var v = fixNow[t.key]; return v === undefined ? t.amount : v; }
    function free(q) { return q.inOnly && q.orig !== null && q.texts.length === 1 && q.from && q.to; }
    pipes.slice().forEach(function (p) {
      if (!p.mismatch || !p.from || !p.to || p.from === p.to || p.texts.length !== 2 || (design.amounts && design.amounts[p.key] !== undefined)) return;
      var out = p.texts[0], inn = p.texts[1];
      if (out.parts || inn.parts || out.group || inn.group || out.amount === null || inn.amount === null) return;
      var gap = now(out) - now(inn);
      if (gap <= SAME) return;
      var same = pipes.filter(function (q) { return free(q) && q.from === p.from && q.to !== p.to && q.mat === p.mat && Math.abs(now(q.texts[0]) - gap) <= SAME; });
      var via = pipes.filter(function (q) {
        return free(q) && q.to === p.to && q.from !== p.from && q.mat === p.mat && Math.abs(now(q.texts[0]) - gap) <= SAME &&
          pipes.some(function (s) { return s !== q && s.from === q.from && s.to === p.from && s.orig !== null && Math.abs(now(s.texts[0]) - gap) <= SAME; });
      });
      var q = same.length === 1 ? same[0] : !same.length && via.length === 1 ? via[0] : null;
      if (!q) return;
      if (q.from !== p.from) { q.from = p.from; q.relabeled = true; }
      delete q.inOnly;
      var ref = {};
      ref[p.key] = now(inn); ref[q.key] = now(q.texts[0]);
      p.orig = inn.amount; p.mismatch = false;
      out.group = { key: p.key, pipes: [p, q], amount: now(out), ref: ref };
      q.texts.push(out);
      res.push({ text: out });
    });
    return res;
  }

  /*
   * 여러 설비로 묶어 적은 유출 (사용자 결정 2026-12-18)
   * 보내는 시트에 "A ~ C" 처럼 여러 설비로 가는 양을 한 줄로 적었는데 받는 시트의 수치와 합이 맞지 않는 곳.
   * 설비마다 받는 양은 그 설비의 시트에 적힌 양으로 본다(적혀 있지 않으면 받는 양 없음). 묶음 문구는 엑셀에 적힌 그대로 두고(text.group),
   * 묶음 배관에는 설비별로 적힌 양을 뺀 나머지만 남긴다. 나머지는 받는 설비가 정해지지 않은 양이라 어느 설비의 유입에도 넣지 않는다.
   * 설비별 합이 묶음보다 크면 나머지는 0 이고, 그 초과분은 text.group.over 로 알린다. 반환 [{ text }]
   */
  function foldLumps(pipes, fixNow) {
    var res = [], design = (KIP.app && KIP.app.state.project && KIP.app.state.project.changes && KIP.app.state.project.changes.design) || {}, fix = corrections();
    function now(t) { var v = fixNow[t.key]; return v === undefined ? t.amount : v; }
    pipes.forEach(function (p) {
      if (!p.from || p.to || p.toIds.length < 2 || p.orig === null || p.texts.length !== 1 || p.texts[0].group || p.texts[0].parts) return;
      if (design.amounts && design.amounts[p.key] !== undefined) return;
      var parts = pipes.filter(function (q) {
        return q !== p && q.inOnly && q.from === p.from && q.to && p.toIds.indexOf(q.to) !== -1 && q.mat === p.mat && q.orig !== null && q.texts.length === 1 &&
          !(design.amounts && design.amounts[q.key] !== undefined && fix[q.key] === undefined);      // 정정이 아닌 변경으로 확정된 배관은 묶지 않는다
      });
      // 받는 설비의 시트에 적혀 있지 않아도 원본 정정으로 몫을 정한 연결이 있으면 그만큼은 그 설비가 받은 것이다(사용자 결정 2026-12-21)
      var given = correctionPipes().filter(function (c) { return c.from === p.from && p.toIds.indexOf(c.to) !== -1 && c.mat === p.mat; });
      if (!parts.length && !given.length) return;
      var text = p.texts[0], lump = now(text), sum = 0, ref = {};
      given.forEach(function (c) { sum += c.amount; });
      parts.forEach(function (q) { ref[q.key] = now(q.texts[0]); sum += ref[q.key]; q.texts.push(text); delete q.inOnly; });
      p.orig = Math.max(round(lump - sum), 0);
      ref[p.key] = p.orig;
      text.group = { key: p.key, pipes: [p].concat(parts), amount: lump, ref: ref, lump: true, over: Math.max(round(sum - lump), 0) };
      res.push({ text: text });
    });
    return res;
  }

  /*
   * 같은 유량을 한 번 더 적은 유입 문구 (사용자 확인 2026-12-18)
   *  가) 다른 시트에 화살표로만 그려진(받는 쪽 문구가 아직 없는) 같은 두 설비 사이 배관과 물질·양이 같은 유입 문구
   *  나) 자기 자신으로 되돌아오는(순환) 배관과 양이 같은 유입 문구
   *  다) 한 화살표에 같은 양을 위아래로 두 번 적은 문구(예: 위에는 원질, 아래에는 초지로 이름만 달리 적음). 유량이 두 번 흐르는 것이 아니다
   * 따로 세면 두 번 더하게 되므로 그 배관의 문구로 붙인다. 반환 [{ text, pipe: 붙인 배관, key: 없앤 배관 열쇠 }]
   */
  function foldRepeats(pipes) {
    var res = [];
    pipes.slice().forEach(function (q) {
      if (!q.arrow || q.orig === null || q.texts.length !== 1 || pipes.indexOf(q) === -1) return;
      var t = q.texts[0];
      pipes.filter(function (x) {
        return x !== q && x.arrow && x.from === q.from && x.to === q.to && x.orig !== null && x.texts.length === 1 &&
          x.texts[0].fi === t.fi && x.texts[0].si === t.si && Math.abs(x.orig - q.orig) <= SAME;
      }).forEach(function (x) {
        q.texts.push(x.texts[0]);
        pipes.splice(pipes.indexOf(x), 1);
        res.push({ text: x.texts[0], pipe: q, key: x.key });
      });
    });
    pipes.slice().forEach(function (q) {
      if (!q.inOnly || q.orig === null || q.texts.length !== 1 || !q.from || !q.to) return;
      var t = q.texts[0], hit = null;
      var m = pipes.filter(function (x) {
        if (x === q || x.inOnly || x.calc || x.texts.length !== 1 || x.from !== q.from || x.to !== q.to || x.mat !== q.mat) return false;
        if (x.texts.some(function (y) { return y.fi === t.fi && y.si === t.si; })) return false;
        hit = x.texts.filter(function (y) { return y.amount !== null && Math.abs(y.amount - t.amount) <= SAME; })[0];
        return !!hit;
      });
      if (m.length !== 1) {
        hit = null;
        m = pipes.filter(function (x) { return x !== q && x.from === q.to && x.to === q.to && x.orig !== null && x.texts.length === 1 && Math.abs(x.orig - q.orig) <= SAME; });
        if (m.length !== 1) return;
      } else hit = m[0].texts.filter(function (y) { return y.amount !== null && Math.abs(y.amount - t.amount) <= SAME; })[0];
      if (hit && hit.join) t.join = hit.join;
      res.push({ text: t, pipe: m[0], key: q.key });
      m[0].texts.push(t);
      pipes.splice(pipes.indexOf(q), 1);
    });
    return res;
  }

  // 문구 하나에 적힐 지금 수치. 여러 배관의 합계 문구면 그 배관들을 더한다
  function textAmount(text, pipe, amounts) {
    function now(p) { return amounts[p.key] !== undefined ? amounts[p.key] : p.orig; }
    // 합류 아래 문구: 원래 적힌 양에 위 설비 유출과 중간 유입이 달라진 만큼을 더한다
    if (text.join) return round([text.join.pipe].concat(text.join.xs).reduce(function (t, p) { return t + (now(p) || 0) - (p.orig || 0); }, text.amount));
    // 묶음 문구: 적힌 양(원본 정정 반영)에 설비별 배관이 달라진 만큼을 더한다
    if (text.group) return round(text.group.pipes.reduce(function (t, p) { return t + (now(p) || 0) - text.group.ref[p.key]; }, text.group.amount));
    return text.parts ? round(text.parts.reduce(function (t, p) { return t + (now(p) || 0); }, 0)) : now(pipe);
  }
  /*
   * 저장하는 유량(확정 설계 amounts · 변경 요청 fixed)은 공정도 문구에 적힌 양이다. 합류 배관은 문구가 합친 양이라
   * 계산할 때는 중간 유입(원본 수치)을 뺀다. 화면에서 받은 값을 저장할 때는 stored() 로 되돌려 적는다.
   */
  function lessOf(key) { var d = KIP.app && KIP.app.state.project.flowsheets; return (d && build(d).less[key]) || 0; }
  function stored(key, v) { return v === null || v === undefined ? v : round(v + lessOf(key)); }
  function unstored(key, v) { return v === null || v === undefined ? v : round(v - lessOf(key)); }
  function designAmounts(d) {
    var o = {};
    Object.keys((d && d.amounts) || {}).forEach(function (k) { o[k] = unstored(k, d.amounts[k]); });
    return o;
  }

  /* ---------- 2. 확정 설계 = 인허가 기준 + 확정된 변경 ---------- */

  // 계산의 출발점. { nodes: { 번호: { name, isNew } }, pipes: [{ key, from, to, toIds, fromLabel, toLabel, material, mat,
  //   permit(인허가 기준, 신규 배관은 null), amount(확정 설계, 수치 없는 필요시는 null), standby, isNew, texts }] }
  function base(project) {
    var d = (project.changes && project.changes.design) || {};
    if (project.flowsheets) build(project.flowsheets);
    var amounts = designAmounts(d), removed = d.removedPipes || {}, standby = d.standby || {}, goneEq = d.removedEquipment || {};
    var nodes = {}, pipes = [];
    if (project.flowsheets) {
      var g = build(project.flowsheets);
      Object.keys(g.canon).forEach(function (id) {
        var cid = g.canon[id];
        if (!goneEq[cid] && !nodes[cid]) nodes[cid] = { name: g.names[cid] || '', isNew: false, kinds: null };
      });
      var kinds = sheetKinds(project.flowsheets, g.canon);
      Object.keys(nodes).forEach(function (id) { nodes[id].kinds = kinds[id] || {}; });
      g.pipes.forEach(function (p) {
        if (removed[p.key] || (p.from && goneEq[p.from]) || (p.to && goneEq[p.to])) return;
        pipes.push({
          key: p.key, from: p.from, to: p.to, toIds: p.toIds, fromLabel: p.fromLabel, toLabel: p.toLabel,
          material: p.material, mat: p.mat, permit: p.orig,
          amount: amounts[p.key] !== undefined ? amounts[p.key] : p.orig,
          standby: standby[p.key] !== undefined ? standby[p.key] : p.standby,
          isNew: false, mismatch: !!p.mismatch, multiFrom: !!p.fromIds, texts: p.texts, joined: p.joined || null, calc: !!p.calc
        });
      });
    }
    (d.equipment || []).forEach(function (e) { if (!goneEq[e.id]) nodes[e.id] = { name: e.name || '', isNew: true, kinds: ownKinds(e) }; });
    // 확정된 설비 정보 수정(설비명)은 번호는 그대로 두고 이름만 바꾼다 — 배관 연결은 설비 번호 기준이라 그대로 유지된다
    Object.keys(d.equipmentEdits || {}).forEach(function (id) { var ed = d.equipmentEdits[id]; if (nodes[id] && ed && ed.name !== undefined) nodes[id].name = ed.name; });
    (d.pipes || []).forEach(function (p) {
      if (removed[p.key] || (p.from && goneEq[p.from]) || (p.to && goneEq[p.to])) return;
      pipes.push({
        key: p.key, from: p.from || null, to: p.to || null, toIds: p.to ? [p.to] : [], fromLabel: p.fromLabel || '', toLabel: p.toLabel || '',
        material: p.material, mat: norm(p.material), permit: null,
        amount: amounts[p.key] !== undefined ? amounts[p.key] : p.amount,
        standby: !!standby[p.key], isNew: true, texts: [], lane: laneOfBox(p)
      });
    });
    // 물질수지 미계산 시설(확정된 지정): 가스처럼 입출량을 맞출 수 없는 설비. 수지 검사와 자동 전달에서 뺀다
    var noBalance = {};
    Object.keys(d.noBalance || {}).forEach(function (id) { if (d.noBalance[id]) noBalance[id] = true; });
    return { nodes: nodes, pipes: pipes, noBalance: noBalance };
  }

  // 신규 배관이 설비 상자의 어느 칸에서 나가는지(물질수지 쪽이면 '')
  function laneOfBox(p) { return p.box && p.box.side === 'out' && p.box.eq === p.from && p.box.lane && p.box.lane !== 'main' ? p.box.lane : ''; }

  // 공정 밖과 이어진 배관인가: 'in'(밖에서 들어옴) | 'out'(밖으로 나감) | null(설비 사이 배관)
  function externalSide(p) {
    if (p.from && !p.to && !(p.toIds && p.toIds.length)) return 'out';
    if (!p.from && p.to && !p.multiFrom) return 'in';
    return null;
  }
  /* ---------- 배출 물질(순환하면 안 되는 비순환 물질) 가려내기 ---------- */

  // 설비 상자 오른쪽 칸에 적힌 발생물질 종류: 'ww'(폐수) · '폐기물' · '소음진동' · '대기'.
  // 이름 없이 번호만 적힌 시트가 많아 번호 앞글자(W·WT / Ws·WsD / N / A·AT)로도 가린다.
  function kindsOfText(t) {
    var o = {};
    if (/폐수/.test(t) || /(^|[^A-Za-z])WT?-\d/.test(t)) o.ww = true;
    if (/폐기물/.test(t) || /(^|[^A-Za-z])WsD?-\d/.test(t)) o['폐기물'] = true;
    if (/소음|진동/.test(t) || /(^|[^A-Za-z])N-\d/.test(t)) o['소음진동'] = true;
    if (/대기/.test(t) || /(^|[^A-Za-z])AT?-\d/.test(t)) o['대기'] = true;
    return o;
  }
  var kindCache = { data: null, key: '', map: {} };
  // 원본 공정도의 설비별 오른쪽 칸 { 설비 번호: { 종류: true } }. 배치 정보는 따로 불러오므로 다 불러온 뒤의 것만 기억한다
  function sheetKinds(data, canon) {
    var LS = KIP.FLOWSHEET_LAYOUT || {}, key = Object.keys(LS).length + '';
    if (!KIP.sheetEditor) return {};
    if (kindCache.data === data && kindCache.key === key) return kindCache.map;
    var map = {};
    data.files.forEach(function (f) { f.sheets.forEach(function (s) {
      var L = LS[f.fileName + '|' + s.name], hdr = s.header || (L && L.header);
      if (s.hidden || !L || !hdr) return;
      (s.blocks || []).forEach(function (blk) {
        if (blk.zone !== 'emit' && blk.zone !== 'prevent') return;
        var k = kindsOfText(KIP.sheetEditor.emissionsOf(L, hdr, blk).map(function (x) { return x.label + ' ' + x.code; }).join(' '));
        [blk.id].concat(blk.ids || []).forEach(function (id) {
          if (!id) return;
          var t = map[canon[id] || id] = map[canon[id] || id] || {};
          Object.keys(k).forEach(function (x) { t[x] = true; });
        });
      });
    }); });
    kindCache = { data: data, key: key, map: map };
    return map;
  }
  // 신규 설비는 화면에서 체크한 발생물질을 쓴다
  function ownKinds(e) {
    var o = {};
    if (e.ww !== false) o.ww = true;
    (Array.isArray(e.extras) ? e.extras : e.extra ? [e.extra] : []).forEach(function (k) { o[k] = true; });
    return o;
  }
  // 물질명만으로 배출 물질인 것
  function nameKind(m) { return /폐수/.test(m) ? 'ww' : /폐기물/.test(m) ? '폐기물' : /소음|진동/.test(m) ? '소음진동' : /대기/.test(m) ? '대기' : ''; }
  // 나가는 설비의 오른쪽 칸에 그 종류가 있을 때만 배출 물질인 것(사용자 결정 2026-12-16: 폐합성수지·비산재·배출가스 등은 오른쪽 칸을 보고 넣고 뺀다)
  function boxKind(m) {
    return /폐\s*합성\s*수지|비산재|바닥재|소각재|폐\s*활성탄|폐\S*촉매|폐사(?![가-힣])|슬러지/.test(m) ? '폐기물' : /배출\s*가스|배가스/.test(m) ? '대기' : /오수/.test(m) ? 'ww' : '';
  }
  // 이 배관이 실어 나르는 배출 물질의 종류. 배출 물질이 아니면 ''.  by: 'name' 물질명 · 'lane' 사용자가 고른 칸 · 'box' 오른쪽 칸
  function emission(p, nodes) {
    var m = String(p.material || ''), k = nameKind(m), n = p.from && nodes[p.from], own = (n && n.kinds) || {};
    if (k) return { kind: k, by: 'name' };
    if (p.lane && p.lane !== 'main' && own[p.lane]) return { kind: p.lane, by: 'lane' };
    k = boxKind(m);
    return k && own[k] ? { kind: k, by: 'box' } : { kind: '', by: '' };
  }

  // 기체 유량인가. 공기 같은 기체는 양을 정확히 맞출 수 없어 설비·공정의 입출량 정합성 계산에 넣지 않는다(사용자 결정 2026-12-22).
  // 지금은 물질명에 "공기"가 든 것만 기체로 본다(공기·연소공기·압축공기·주입공기 등). 배출가스·LNG·증기는 회의 확인 대상이라 그대로 센다.
  var GAS = /공기/;
  function isGas(material) { return GAS.test(String(material || '')); }

  // 하천 방류·하천 유입 배관인가. 방류는 처리처 이름, 유입은 출처 이름이나 물질명에 "하천"이 들어 있는 외부 배관.
  function isRiver(p) {
    var side = externalSide(p);
    if (side === 'out') return /하천/.test(p.toLabel || '');
    if (side === 'in') return /하천/.test((p.fromLabel || '') + ' ' + (p.material || ''));
    return false;
  }

  /* ---------- 3. 순환 구간 찾기 (Tarjan, 반복문 구현) ---------- */

  // 반환: { comp: { 설비: 묶음 번호 }, loop: { 설비: true(순환 구간에 속함) }, order: [위상 순서의 설비 목록] }
  function components(nodeIds, edges) {
    var adj = {}, index = {}, low = {}, onStack = {}, stack = [], comp = {}, comps = [], counter = 0;
    nodeIds.forEach(function (n) { adj[n] = []; });
    var selfLoop = {};
    edges.forEach(function (e) { if (adj[e[0]] && adj[e[1]]) { adj[e[0]].push(e[1]); if (e[0] === e[1]) selfLoop[e[0]] = true; } });
    nodeIds.forEach(function (start) {
      if (index[start] !== undefined) return;
      var work = [{ n: start, i: 0 }];
      index[start] = low[start] = counter++; stack.push(start); onStack[start] = true;
      while (work.length) {
        var top = work[work.length - 1], n = top.n;
        if (top.i < adj[n].length) {
          var m = adj[n][top.i++];
          if (index[m] === undefined) {
            index[m] = low[m] = counter++; stack.push(m); onStack[m] = true;
            work.push({ n: m, i: 0 });
          } else if (onStack[m]) low[n] = Math.min(low[n], index[m]);
        } else {
          work.pop();
          if (work.length) { var parent = work[work.length - 1].n; low[parent] = Math.min(low[parent], low[n]); }
          if (low[n] === index[n]) {
            var members = [], x;
            do { x = stack.pop(); onStack[x] = false; comp[x] = comps.length; members.push(x); } while (x !== n);
            comps.push(members);
          }
        }
      }
    });
    var loop = {};
    comps.forEach(function (members) { if (members.length > 1 || selfLoop[members[0]]) members.forEach(function (n) { loop[n] = true; }); });
    // Tarjan 은 묶음을 "뒤에서부터"(하류 먼저) 내놓는다 → 뒤집으면 상류에서 하류 순서
    var order = [];
    for (var i = comps.length - 1; i >= 0; i--) comps[i].slice().sort().forEach(function (n) { order.push(n); });
    return { comp: comp, loop: loop, order: order };
  }

  /* ---------- 4. 변경 요청 계산 ---------- */

  /*
   * b   : base(project) 결과(확정 설계)
   * req : 변경 요청 (changes.js 의 request 구조)
   * 반환 {
   *   rows:   [{ key, pipe, old, now, diff, rules[], fixed, removed, isNew, standbyOld, standbyNow, notes[] }]  변경표(바뀌거나 지정된 배관)
   *   nodes:  [{ id, name, isNew, removed, inOld, inNow, outOld, outNow, gap }]   영향을 받은 설비. gap = 유입 변화 − 유출 변화
   *   issues: [{ level: 'error'|'check'|'info', node, pipe, amount, text }]      error 가 있으면 확정할 수 없다
   *   totals: { extIn: {old, now}, extOut: {old, now} }                          공정 전체 외부 유입·배출(순환수 제외)
   *   amountOf: { 배관 키: 변경안 유량 }, valid
   * }
   */
  function compute(b, req) {
    var fmt = KIP.changes.fmt;
    var res = { rows: [], nodes: [], issues: [], totals: null, amountOf: {}, valid: false };
    function issue(level, text, extra) {
      var x = { level: level, text: text, node: null, pipe: null, amount: null };
      if (extra) Object.keys(extra).forEach(function (k) { x[k] = extra[k]; });
      res.issues.push(x);
    }
    // 원본 정정: 원래 맞지 않던 수치를 바로잡는 요청이라 "이번 변경으로 생긴 증감"이 서로 맞을 수 없다. 수지·상한은 확인 항목으로만 알린다.
    // 하천 유입·방류량도 담당 부서가 확인한 값이면 정정할 수 있다(사용자 결정 2026-12-16). 일반 변경 요청에서는 그대로 막는다.
    // 음수, 연결 누락은 정정 요청이어도 막는다.
    var HARD = KIP.changes.isCorrection(req) ? 'check' : 'error';
    var nodes = {};
    Object.keys(b.nodes).forEach(function (id) { nodes[id] = { name: b.nodes[id].name, isNew: b.nodes[id].isNew, removed: false, kinds: b.nodes[id].kinds || {} }; });
// 이 요청의 설비 정보 수정: 이름은 화면 표시에 바로 쓴다. 배관·유량 계산에는 영향이 없다.
    Object.keys(req.editEquipment || {}).forEach(function (id) { var ed = req.editEquipment[id]; if (nodes[id] && ed && ed.name !== undefined) nodes[id].name = ed.name; });
    function label(id) { return idText(id) + (nodes[id] && nodes[id].name ? ' ' + nodes[id].name : ''); }
    // 물질수지 미계산 시설: 확정된 지정에 이 요청의 지정(true)·해제(false)를 덮는다
    var exempt = {};
    Object.keys(b.noBalance || {}).forEach(function (id) { if (b.noBalance[id]) exempt[id] = true; });
    Object.keys(req.noBalance || {}).forEach(function (id) { if (req.noBalance[id]) exempt[id] = true; else delete exempt[id]; });

    Object.keys(req.editEquipment || {}).forEach(function (id) {
      var mv = (req.editEquipment[id] || {}).move;
      if (nodes[id] && mv) issue('check', mv.after ? '기존 설비의 위치를 옮깁니다: ' + label(id) + ' → ' + mv.sheet + ' 시트. 위치 이동 인허가를 받았는지 확인해 주세요.' : '옮겼던 기존 설비를 원래 자리로 되돌립니다: ' + label(id), { node: id });
    });

    // 배관 상태. old/now 가 null 이면 수치 없는 (필요시) 배관
    var st = {}, list = [];
    function addState(p, old) {
      var s = { p: p, key: p.key, old: old, now: old, locked: false, fixed: false, removed: false, isNew: false, rules: [], notes: [], standbyNow: !!p.standby, river: isRiver(p), over: 0 };
      st[p.key] = s; list.push(s);
      return s;
    }
    b.pipes.forEach(function (p) { addState(p, p.amount); });
    function val(x) { return x === null || x === undefined ? 0 : x; }

    /* 4-1. 요청 내용을 직접 반영 */
    (req.addEquipment || []).forEach(function (e) {
      var id = String(e.id || '').trim();
      if (!id) { issue('error', '신규 설비의 관리번호가 비어 있습니다.'); return; }
      if (nodes[id]) { issue('error', '신규 설비 번호 ' + id + ' 는 이미 있는 설비입니다.', { node: id }); return; }
      nodes[id] = { name: e.name || '', isNew: true, removed: false, limit: e.limit === undefined ? null : e.limit, kinds: ownKinds(e) };
    });
    (req.removeEquipment || []).forEach(function (id) {
      if (!nodes[id]) { issue('error', '폐쇄할 설비 ' + id + ' 를 찾을 수 없습니다.', { node: id }); return; }
      nodes[id].removed = true;
      list.forEach(function (s) {
        if (s.p.from !== id && s.p.to !== id && s.p.toIds.indexOf(id) === -1) return;
        if (s.removed) return;
        s.now = 0; s.removed = true; s.locked = true; s.rules.push('C 폐쇄(설비 ' + id + ' 폐쇄)');
      });
    });
    (req.removePipes || []).forEach(function (key) {
      var s = st[key];
      if (!s) { issue('error', '제거할 배관 ' + key + ' 를 찾을 수 없습니다.', { pipe: key }); return; }
      if (s.removed) return;
      s.now = 0; s.removed = true; s.locked = true; s.rules.push('C 제거');
    });
    (req.addPipes || []).forEach(function (np, i) {
      var name = '신규 배관 ' + (i + 1);
      var from = String(np.from || '').trim() || null, to = String(np.to || '').trim() || null;
      var p = {
        key: 'new:' + np.uid, from: from, to: to, toIds: to ? [to] : [], fromLabel: np.fromLabel || '', toLabel: np.toLabel || '',
        material: np.material || '', mat: norm(np.material), permit: null, amount: null, standby: false, isNew: true, texts: [], lane: laneOfBox(np)
      };
      var s = addState(p, null);
      s.isNew = true; s.locked = true; s.rules.push('신규');
      s.now = np.amount === null || np.amount === undefined ? null : np.amount;
      if (!from && !to) issue('error', name + ': 출발 설비와 도착 설비가 모두 비어 있습니다.', { pipe: p.key });
      if (from && (!nodes[from] || nodes[from].removed)) issue('error', name + ': 출발 설비 ' + from + (nodes[from] ? ' 는 이 요청에서 폐쇄하는 설비입니다.' : ' 를 찾을 수 없습니다(연결 누락).'), { pipe: p.key });
      if (to && (!nodes[to] || nodes[to].removed)) issue('error', name + ': 도착 설비 ' + to + (nodes[to] ? ' 는 이 요청에서 폐쇄하는 설비입니다.' : ' 를 찾을 수 없습니다(연결 누락).'), { pipe: p.key });
      if (from && to && from === to) issue('error', name + ': 출발 설비와 도착 설비가 같습니다.', { pipe: p.key });
      if (!p.mat) issue('error', name + ': 물질명이 비어 있습니다.', { pipe: p.key });
      if (s.now === null) issue('error', name + ': 유량이 비어 있습니다.', { pipe: p.key });
      else if (s.now < 0) issue('error', name + ': 유량은 0 이상이어야 합니다.', { pipe: p.key });
      // A. 기존 배관의 유량을 넘겨받는다
      (np.replaces || []).forEach(function (r) {
        var o = st[r.pipe];
        if (!o || o.isNew) { issue('error', name + ': 대체 대상 배관 ' + r.pipe + ' 를 찾을 수 없습니다.', { pipe: p.key }); return; }
        if (o.removed) { issue('error', name + ': 대체 대상 배관은 이 요청에서 제거하는 배관입니다. 제거와 이전을 함께 지정할 수 없습니다.', { pipe: o.key }); return; }
        var moved = r.amount === null || r.amount === undefined ? val(o.old) : r.amount;
        if (moved < 0) { issue('error', name + ': 이전량은 0 이상이어야 합니다.', { pipe: o.key }); return; }
        if (moved - val(o.now) > TOL) issue('error', name + ': 이전량 ' + fmt(moved) + ' 이 대체 대상 배관의 유량 ' + fmt(val(o.now)) + ' 보다 큽니다.', { pipe: o.key, amount: moved - val(o.now) });
        o.now = round(val(o.now) - moved); o.locked = true;
        o.rules.push('A 이전(' + fmt(moved) + ' → ' + name + ')');
        s.notes.push('기존 배관 ' + o.key + ' 에서 ' + fmt(moved) + ' 넘겨받음');
        if (r.toStandby) { o.standbyNow = true; o.notes.push('(필요시) 표기로 전환'); }
        if (Math.abs(o.now) <= TOL) o.notes.push('전량 이전');
        else {
          o.notes.push('일부 이전, 잔여 ' + fmt(o.now));
          issue('info', '기존 경로(' + pipeName(o) + ', 잔여 ' + fmt(o.now) + ')와 신규 경로를 함께 씁니다. 전·후단 유량은 수치를 직접 지정하거나 비율 자동 조절로 맞춥니다.', { pipe: o.key });
        }
        if (o.p.mat !== p.mat) issue('check', name + ': 대체 대상 배관의 물질("' + o.p.material + '")과 신규 배관의 물질("' + p.material + '")이 다릅니다.', { pipe: p.key });
      });
    });
    function pipeName(s) {
      var p = s.p;
      return (p.from ? label(p.from) : (p.fromLabel || '외부')) + ' → ' + (p.to ? label(p.to) : p.toIds.length ? p.toIds[0] + ' 등 ' + p.toIds.length + '개' : (p.toLabel || '외부')) + ' "' + p.material + '"';
    }
    // 수동 고정 / (필요시) 배관에 유량 배정
    var project0 = KIP.app && KIP.app.state.project && KIP.app.state.project.flowsheets;
    Object.keys(req.fixed || {}).forEach(function (key) {
      var s = st[key], v = unstored(key, req.fixed[key]);
      if (!s && project0 && build(project0).groups.some(function (t) { return t.group.key === key; })) { issue('check', '묶음으로 적힌 유량 ' + key + ' 은(는) 설비별 배관의 합계입니다. 설비별 배관의 유량으로 정해집니다.'); return; }
      if (!s && project0 && build(project0).repeats.some(function (x) { return x.key === key; })) { issue('check', '같은 유량을 한 번 더 적은 문구 ' + key + ' 은(는) 원래 배관의 유량을 따릅니다.'); return; }
      if (!s) { issue('error', '고정할 배관 ' + key + ' 를 찾을 수 없습니다.', { pipe: key }); return; }
      if (s.removed) { issue('error', '제거하는 배관은 고정할 수 없습니다: ' + pipeName(s), { pipe: key }); return; }
      if (v === null || v === undefined || !(v >= 0)) { issue('error', '고정값은 0 이상의 수치여야 합니다: ' + pipeName(s), { pipe: key }); return; }
      if (s.rules.length && !s.isNew) s.notes.push('이전·조정보다 수동 고정값을 우선함');
      s.now = v; s.locked = true; s.fixed = true; s.rules.push(s.old === null ? '(필요시) 배관에 유량 배정' : '수동 고정');
    });
    Object.keys(req.standby || {}).forEach(function (key) {
      var s = st[key];
      if (s) { s.standbyNow = !!req.standby[key]; if (s.standbyNow !== !!s.p.standby) s.notes.push(s.standbyNow ? '(필요시) 표기로 전환' : '(필요시) 표기 해제'); }
    });

    /* 4-2. 설비별 배관 목록, 순환 구간, 처리 순서 */
    var ins = {}, outs = {};
    list.forEach(function (s) {
      if (s.p.from && nodes[s.p.from]) (outs[s.p.from] = outs[s.p.from] || []).push(s);
      if (s.p.to && nodes[s.p.to]) (ins[s.p.to] = ins[s.p.to] || []).push(s);
    });
    var ids = Object.keys(nodes).sort();
    var cc = components(ids, list.filter(function (s) { return s.p.from && s.p.to && !s.removed; }).map(function (s) { return [s.p.from, s.p.to]; }));
    var keep = req.keep || {};

    function sum(arr, mat, field) {
      var t = 0;
      (arr || []).forEach(function (s) { if (s.p.mat === mat) t += val(s[field]); });
      return t;
    }
    function mats(id) {
      var m = {};
      (ins[id] || []).concat(outs[id] || []).forEach(function (s) { if (!isGas(s.p.material)) m[s.p.mat] = s.p.material; });      // 기체는 자동 전달하지 않는다
      return m;
    }

    var dirty = {}, done = {}, stopped = {};
    list.forEach(function (s) {
      if (!s.locked && !s.isNew) return;
      if (s.p.from && nodes[s.p.from]) dirty[s.p.from] = true;
      if (s.p.to && nodes[s.p.to]) dirty[s.p.to] = true;
    });
    Object.keys(keep).forEach(function (id) { if (nodes[id]) dirty[id] = true; });
    var origin = {};
    Object.keys(dirty).forEach(function (id) { origin[id] = true; });

    // 남은 양을 조정 가능한 배관에 확정 설계 유량 비율대로 나눈다. 반환: 바뀐 배관 목록
    function distribute(id, side, mat, material, target, pipes) {
      var word = side === 'out' ? '유출' : '유입';
      var current = sum(pipes, mat, 'now');
      if (Math.abs(current - target) <= TOL) return [];
      var mine = pipes.filter(function (s) { return s.p.mat === mat; });
      // 수치 없는 (필요시) 배관은 자동으로 열지 않고, 외부에서 들어오는 양(취수 등)은 자동으로 바꾸지 않는다
      // 하천 방류·하천 유입 배관은 바뀔 수 없으므로 조정 대상에서 뺀다
      var adjustable = mine.filter(function (s) { return !s.locked && !s.removed && !s.river && s.old !== null && s.old > TOL && !(side === 'in' && !s.p.from); });
      var gap = round(target - current);
      // 순환 구간의 기존 설비는 입출량이 맞지 않아도 되므로(회의 결정 2026-12-02) 배분하지 못한 양도 오류가 아니라 참고로 알린다
      function soft(nid) { return HARD === 'check' || (cc.loop[nid] && !nodes[nid].isNew) ? 'info' : 'error'; }
      var who = label(id) + ' "' + material + '" ' + word;
      if (!req.autoRatio) {
        issue(soft(id), who + ': 미배분 ' + (gap > 0 ? '+' : '') + fmt(gap) + ' 톤/일. 연결 배관 비율별 분배를 쓰지 않으므로 흐름도에서 배관 유량을 직접 지정해야 합니다(목표 ' + fmt(round(target)) + ', 현재 ' + fmt(round(current)) + ').', { node: id, amount: gap });
        return [];
      }
      var lockedSum = 0, baseSum = 0;
      mine.forEach(function (s) { if (adjustable.indexOf(s) === -1) lockedSum += val(s.now); else baseSum += s.old; });
      var remaining = round(target - lockedSum);
      if (remaining < -TOL) {
        issue(soft(id), who + ': 신규·고정 배관의 합(' + fmt(round(lockedSum)) + ')이 목표 총량(' + fmt(round(target)) + ')보다 ' + fmt(-remaining) + ' 많습니다. 배분할 잔여량이 음수입니다.', { node: id, amount: remaining });
        return [];
      }
      if (!adjustable.length || baseSum <= TOL) {
        if (remaining > TOL || Math.abs(gap) > TOL) {
          issue(soft(id), who + ': ' + (gap > 0 ? '부족' : '초과') + ' ' + fmt(Math.abs(gap)) + ' 톤/일. 조정 가능한 기존 배관이 없습니다(공급원·배출 경로를 정해야 합니다).', { node: id, amount: gap });
        }
        return [];
      }
      var changed = [];
      adjustable.forEach(function (s) {
        var v = round(remaining * s.old / baseSum);
        if (Math.abs(v - s.now) <= TOL) return;
        s.now = v;
        if (s.rules.indexOf('B 비율 재배분') === -1) s.rules.push('B 비율 재배분');
        changed.push(s);
      });
      return changed;
    }

    function processNode(id) {
      done[id] = true;
      var n = nodes[id];
      if (n.removed) return [];
      if (exempt[id]) return [];      // 미계산 시설은 유입 변화를 유출로 넘기지 않는다(입출량이 원래 맞지 않는 설비)
      // 하천수를 쓰는 이번 신규 설비: 하천수가 들어와 폐수 등 다른 이름으로 나가므로 물질별로 나누지 않는다. 총입량 = 총출량은 아래 검증에서 그대로 검사한다
      if (n.isNew && !b.nodes[id] && (ins[id] || []).some(function (s) { return s.river && s.isNew; })) return [];
      var k = keep[id] || {}, m = mats(id), touched = [];
      Object.keys(m).sort().forEach(function (mat) {
        var inOld = sum(ins[id], mat, 'old'), outOld = sum(outs[id], mat, 'old');
        // 총유입 유지: 다른 유입 배관을 비율대로 조정한다(상류 설비로 영향이 간다)
        if (k['in']) {
          distribute(id, 'in', mat, m[mat], inOld, ins[id] || []).forEach(function (s) { s.locked = true; touched.push({ s: s, node: s.p.from, up: true }); });
        }
        var dIn = sum(ins[id], mat, 'now') - inOld;
        var hasOut = (outs[id] || []).some(function (s) { return s.p.mat === mat; });
        if (!hasOut) return;     // 이 물질의 유출 배관이 없으면 아래 수지 점검에서 알린다
        var target = k.out ? outOld : outOld + dIn;
        if (k.out && Math.abs(dIn) > TOL) {
          issue('error', label(id) + ': 총유출 ' + fmt(round(outOld)) + ' 을 유지하려면 "' + m[mat] + '" 유입이 ' + fmt(Math.abs(round(dIn))) + ' 톤/일 ' + (dIn < 0 ? '부족' : '초과') + '합니다. 공급 경로를 지정하거나 총유출 유지를 푸세요.', { node: id, amount: round(dIn) });
        }
        distribute(id, 'out', mat, m[mat], target, outs[id] || []).forEach(function (s) { touched.push({ s: s, node: s.p.to, up: false }); });
      });
      return touched;
    }

    // 상류에서 하류 순서로 한 번씩. 총유입 유지로 상류가 바뀌면 그 설비만 다음 바퀴에 다시 계산한다(최대 3바퀴).
    for (var sweep = 0; sweep < 3 && Object.keys(dirty).length; sweep++) {
      var next = {};
      cc.order.forEach(function (id) {
        if (!dirty[id]) return;
        delete dirty[id];
        processNode(id).forEach(function (t) {
          var d = t.node;
          if (!d || !nodes[d]) {
            if (!t.up && t.s.p.toIds.length > 1) issue('check', '여러 설비로 가는 배관이 조정됐습니다. 그 뒤 설비들은 계산하지 않았습니다: ' + pipeName(t.s), { pipe: t.s.key });
            return;
          }
          if (t.up) { next[d] = true; return; }
          // 순환 구간에 닿으면 멈춘다(변경을 직접 지정한 설비는 한 번 계산한다)
          if (cc.loop[d] && (done[d] || !origin[d])) { (stopped[d] = stopped[d] || []).push(t.s); return; }
          if (done[d]) next[d] = true; else dirty[d] = true;
        });
      });
      Object.keys(next).forEach(function (id) { if (!(cc.loop[id] && done[id] && !origin[id])) dirty[id] = true; });
    }

    /* 4-3. 검증 */
    var affected = {};
    list.forEach(function (s) {
      var changed = s.isNew || s.removed || s.fixed || s.locked || Math.abs(val(s.now) - val(s.old)) > TOL || (s.now === null) !== (s.old === null) || s.standbyNow !== !!s.p.standby;
      if (!changed) return;
      if (s.p.from && nodes[s.p.from]) affected[s.p.from] = true;
      if (s.p.to && nodes[s.p.to]) affected[s.p.to] = true;
      if (val(s.now) < -TOL) issue('error', '음수 유량: ' + pipeName(s) + ' ' + fmt(round(s.now)), { pipe: s.key, amount: round(s.now) });
      if (!s.isNew && s.p.permit !== null && s.p.permit !== undefined && val(s.now) - s.p.permit > SAME) {
        var ext = externalSide(s.p);
        s.over = round(s.now - s.p.permit);
        // 설비 사이를 도는 배관은 인허가 기준을 넘어도 된다(흐름도에서 증가량을 빨간색으로 보여 준다). 공정 밖과 이어진 배관만 막는다.
        if (ext) issue(HARD, '상한 초과: ' + pipeName(s) + ' 인허가 기준 ' + fmt(s.p.permit) + ', 변경안 ' + fmt(round(s.now)) + ', 초과 ' + fmt(s.over) + (ext === 'out' ? ' (공정 밖으로 나가는 배관)' : ' (공정 밖에서 들어오는 배관)'), { pipe: s.key, amount: s.over });
        else issue('info', '순환 배관이 인허가 기준을 넘습니다(허용): ' + pipeName(s) + ' 인허가 기준 ' + fmt(s.p.permit) + ', 변경안 ' + fmt(round(s.now)) + ', 초과 ' + fmt(s.over), { pipe: s.key, amount: s.over });
      }
      if (s.river && (s.removed || Math.abs(val(s.now) - val(s.old)) > TOL)) {
        // 이번 변경안에서 새로 넣는 설비가 쓰는 하천수는 유입량 인허가 변경을 함께 진행한다고 보고 허용한다(사용자 결정 2026-12-16).
        // 기존 설비의 하천수 유입량과 하천 방류량은 그대로 막는다.
        s.riverOk = externalSide(s.p) === 'in' && s.isNew && !!s.p.to && !b.nodes[s.p.to] && !!nodes[s.p.to];
        if (s.riverOk) issue('check', '신규 설비가 하천수를 씁니다(허용): ' + pipeName(s) + ' ' + fmt(round(val(s.now))) + ' 톤/일. 하천수 유입량 인허가 변경을 진행하는지 확인해 주세요.', { pipe: s.key, amount: round(val(s.now)) });
        else issue(HARD, '하천 ' + (externalSide(s.p) === 'out' ? '방류량' : '유입량') + (HARD === 'check' ? '을 정정합니다: ' : '은 바꿀 수 없습니다: ') + pipeName(s) + ' ' + (s.old === null ? '없음' : fmt(val(s.old))) + ' → ' + (s.removed ? '제거' : fmt(round(val(s.now)))), { pipe: s.key, amount: round(val(s.now) - val(s.old)) });
      }
      if (!s.isNew && s.p.permit === null && s.fixed) issue('info', '수치 없는 (필요시) 배관에 유량 ' + fmt(s.now) + ' 을 배정했습니다. 인허가 기준에 수치가 없어 상한은 비교하지 않았습니다: ' + pipeName(s), { pipe: s.key });
      if (!s.isNew && !s.fixed && !s.removed && !s.river && !s.p.to && !s.p.toIds.length && Math.abs(val(s.now) - val(s.old)) > TOL) {
        issue('check', '공정 밖으로 나가는 양이 자동 조정으로 바뀝니다: ' + pipeName(s) + ' ' + fmt(val(s.old)) + ' → ' + fmt(round(s.now)), { pipe: s.key });
      }
      if (s.p.mismatch) issue('info', '원본에서 두 시트의 수치가 서로 다른 배관입니다(출발 쪽 수치 기준): ' + pipeName(s), { pipe: s.key });
      res.rows.push({
        key: s.key, pipe: s.p, name: pipeName(s), old: s.old, now: s.now === null ? null : round(s.now),
        diff: round(val(s.now) - val(s.old)), rules: s.rules, fixed: s.fixed, removed: s.removed, isNew: s.isNew,
        standbyOld: !!s.p.standby, standbyNow: s.standbyNow, notes: s.notes
      });
    });
    Object.keys(origin).forEach(function (id) { affected[id] = true; });
    Object.keys(req.noBalance || {}).forEach(function (id) { if (nodes[id]) affected[id] = true; });
    Object.keys(affected).sort().forEach(function (id) {
      var n = nodes[id];
      var row = { id: id, name: n.name, isNew: n.isNew, removed: n.removed, inOld: 0, inNow: 0, outOld: 0, outNow: 0, gap: 0, loop: !!cc.loop[id], exempt: !!exempt[id] };
      // 기체(공기) 유량은 입출량 합계에 넣지 않는다
      (ins[id] || []).forEach(function (s) { if (isGas(s.p.material)) return; row.inOld += val(s.old); row.inNow += val(s.now); });
      (outs[id] || []).forEach(function (s) { if (isGas(s.p.material)) return; row.outOld += val(s.old); row.outNow += val(s.now); });
      ['inOld', 'inNow', 'outOld', 'outNow'].forEach(function (f) { row[f] = round(row[f]); });
      // 수지 차이는 "변화량"으로 본다(원본 자체가 안 맞는 설비가 있어도 이번 변경으로 생긴 차이만 잡는다)
      row.gap = round((row.inNow - row.inOld) - (row.outNow - row.outOld));
      res.nodes.push(row);
      if (n.removed) return;
      // 순환 구간(공정 안에서 도는 것과 공정 사이를 도는 것 모두)에 속한 기존 설비는 이번 변경으로 입출량이 달라져도 된다
      // (회의 결정 2026-12-02, 규칙 3·5·6). 오류가 아니라 참고로만 알린다. 신규 설비 자체의 입량 = 출량은 그대로 검사한다.
      row.loopOk = !row.exempt && !!cc.loop[id] && !n.isNew && Math.abs(row.gap) > SAME;
      if (row.exempt) {
        if (Math.abs(row.gap) > SAME) issue('info', '물질수지 미계산 시설(허용): ' + label(id) + ' — 입출량 차이 ' + fmt(Math.abs(row.gap)) + ' 톤/일은 검사하지 않습니다.', { node: id, amount: row.gap });
      } else if (row.loopOk) {
        issue('info', '순환 구간 수지 차이(허용): ' + label(id) + ' — 이번 변경으로 ' + (row.gap > 0 ? '입량이 출량보다 ' : '출량이 입량보다 ') + fmt(Math.abs(row.gap)) + ' 톤/일 많아졌습니다. 순환 구간이라 확정할 수 있습니다.', { node: id, amount: row.gap, loop: true });
      } else if (Math.abs(row.gap) > SAME) {
        var why = '';
        if (stopped[id]) why = ' 순환 구간이라 자동 계산을 여기서 멈췄습니다. 이 설비의 유출 배관을 직접 고정하거나 확인이 필요합니다.';
        else {
          var m = mats(id), lone = Object.keys(m).filter(function (mat) {
            return Math.abs(sum(ins[id], mat, 'now') - sum(ins[id], mat, 'old')) > TOL && !(outs[id] || []).some(function (s) { return s.p.mat === mat; });
          });
          if (lone.length) why = ' 유입이 달라진 물질("' + lone.map(function (x) { return m[x]; }).join('", "') + '")과 같은 물질의 유출 배관이 없어 자동으로 나누지 않았습니다.';
          if (n.isNew) why = ' 신규 설비는 전단 공급량 합계와 후단 수취량 합계(별도 유입·배출·손실 포함)가 같아야 합니다.';
        }
        issue(HARD, (cc.loop[id] ? '수지 불일치: ' : '비순환 물질수지 불일치: ') + label(id) + ' 유입 ' + fmt(row.inNow) + ' / 유출 ' + fmt(row.outNow) + ' — 이번 변경으로 유입이 ' + fmt(Math.abs(row.gap)) + ' 톤/일 ' + (row.gap > 0 ? '남습니다(배출 경로 필요).' : '부족합니다(공급 경로 필요).') + why,
          { node: id, amount: row.gap, loop: !!stopped[id] });
      }
      // 배출 물질(폐수·폐기물·소음진동 등)은 순환하면 안 되는 비순환 물질수지다(사용자 결정 2026-12-10).
      // 순환 구간에 속한 설비라도 이번 변경으로 그 물질의 유입·유출이 달라졌으면 달라진 양이 서로 같아야 확정할 수 있다.
      // 그 물질이 들어오기만 하거나 나가기만 하는 설비(발생원·처리시설)는 비교할 짝이 없어 검사하지 않는다.
      if (!row.exempt) {
        // 물질 묶음: 폐수·폐기물·소음진동은 함께, 대기(배출가스)는 따로 본다.
        // 태우거나 말려 배출가스를 새로 내보내는 설비는 들어온 폐기물이 재와 가스로 바뀌므로, 오른쪽 칸으로 가린 물질은 짝을 맞추지 않는다.
        var em = { solid: { i: 0, o: 0, hi: false, ho: false }, air: { i: 0, o: 0, hi: false, ho: false } };
        var inE = (ins[id] || []).map(function (s) { return { s: s, e: emission(s.p, nodes) }; }), outE = (outs[id] || []).map(function (s) { return { s: s, e: emission(s.p, nodes) }; });
        var isAir = function (x) { return x.e.kind === '대기' && x.e.by !== 'name'; }, burner = outE.some(isAir) && !inE.some(isAir);
        [[inE, 'i'], [outE, 'o']].forEach(function (g) {
          g[0].forEach(function (x) {
            if (!x.e.kind || (burner && x.e.by !== 'name')) return;
            var t = em[isAir(x) ? 'air' : 'solid'];
            t['h' + g[1]] = true; t[g[1]] += val(x.s.now) - val(x.s.old);
          });
        });
        var gaps = ['solid', 'air'].map(function (k) { return em[k].hi && em[k].ho ? round(em[k].i - em[k].o) : 0; });
        var pick = Math.abs(gaps[1]) > Math.abs(gaps[0]) ? 'air' : 'solid', emIn = em[pick].i, emOut = em[pick].o;
        row.emGap = pick === 'air' ? gaps[1] : gaps[0];
        if (Math.abs(row.emGap) > SAME && (row.loopOk || Math.abs(row.gap) <= SAME)) {
          issue(HARD, '비순환 물질수지 불일치(폐수·폐기물 등 배출 물질): ' + label(id) + ' — 이번 변경으로 배출 물질 유입이 ' + fmt(round(emIn)) + ', 유출이 ' + fmt(round(emOut)) + ' 톤/일 달라져 ' + fmt(Math.abs(row.emGap)) + ' 톤/일이 맞지 않습니다. 배출 물질은 순환 구간이어도 유입·유출 변화가 같아야 합니다.',
            { node: id, amount: row.emGap, emission: true });
        }
      }
      if (n.isNew && n.limit !== null && n.limit !== undefined && row.inNow - n.limit > SAME) {
        issue('error', '용량 초과: ' + label(id) + ' 유입 ' + fmt(row.inNow) + ' 이 유입 한도 ' + fmt(n.limit) + ' 를 ' + fmt(round(row.inNow - n.limit)) + ' 넘습니다.', { node: id, amount: round(row.inNow - n.limit) });
      }
      if (n.isNew && !(ins[id] || []).length && !(outs[id] || []).length) issue('error', '연결 누락: 신규 설비 ' + label(id) + ' 에 연결된 배관이 없습니다.', { node: id });
    });
    Object.keys(stopped).forEach(function (id) {
      issue('check', '순환 구간 확인 지점: ' + label(id) + ' — 영향이 순환 구간에 닿아 이 설비부터는 반복 계산하지 않았습니다. 들어오는 배관: ' +
        stopped[id].map(function (s) { return pipeName(s) + ' ' + fmt(val(s.old)) + ' → ' + fmt(round(val(s.now))); }).join(' / '), { node: id, loop: true });
    });

    // 공정 전체의 외부 유입·배출 (설비 사이를 도는 순환수는 넣지 않는다)
    var t = { extIn: { old: 0, now: 0 }, extOut: { old: 0, now: 0 }, riverIn: { old: 0, now: 0 }, riverOut: { old: 0, now: 0 }, riverNew: 0 };
    list.forEach(function (s) {
      var external = s.p.from && !s.p.to && !s.p.toIds.length ? 'extOut' : !s.p.from && s.p.to ? 'extIn' : null;
      if (!external) return;
      t[external].old += val(s.old); t[external].now += val(s.now);
      if (s.river) { var rk = external === 'extOut' ? 'riverOut' : 'riverIn'; t[rk].old += val(s.old); t[rk].now += val(s.now); if (s.riverOk) t.riverNew += val(s.now); }
    });
    ['extIn', 'extOut', 'riverIn', 'riverOut'].forEach(function (k2) { t[k2].old = round(t[k2].old); t[k2].now = round(t[k2].now); });
    t.riverNew = round(t.riverNew);        // 신규 설비가 새로 쓰는 하천수(허용)
    res.totals = t;

    list.forEach(function (s) { res.amountOf[s.key] = s.now === null ? null : round(s.now); });
    // 흐름도용: 모든 배관의 상태와 설비 정보
    res.all = list.map(function (s) {
      return { key: s.key, p: s.p, old: s.old, now: s.now === null ? null : round(s.now), removed: s.removed, isNew: s.isNew, fixed: s.fixed, standbyOld: !!s.p.standby, standbyNow: s.standbyNow, river: s.river, riverOk: !!s.riverOk, over: s.over, emission: emission(s.p, nodes).kind, gas: isGas(s.p.material) };
    });
    res.nodeInfo = nodes;
    res.loop = cc.loop;
    res.exempt = exempt;
    res.rows.sort(function (x, y) { return (y.isNew - x.isNew) || (y.removed - x.removed) || x.name.localeCompare(y.name, 'ko'); });
    res.valid = !res.issues.some(function (x) { return x.level === 'error'; });
    return res;
  }

  /* ---------- 5. 확정: 변경안을 확정 설계에 반영 ---------- */

  // 검증을 통과한 결과만 반영한다. 인허가 기준(엑셀에서 읽은 값)은 건드리지 않는다. 반환: 반영 여부
  function confirm(project, req, result) {
    if (!result || !result.valid) return false;
    return applyTo(project.changes.design, req, result);
  }
  // 변경안을 반영한 설계를 미리 본다(확정 설계는 건드리지 않는다). 공정도에 고치기 전·후를 함께 보여 줄 때 쓴다
  function preview(project, req, result) {
    var d = JSON.parse(JSON.stringify(project.changes.design));
    try { applyTo(d, req, result || { rows: [] }); } catch (e) { return null; }
    return d;
  }
  function applyTo(d, req, result) {
    (result.rows || []).forEach(function (r) {
      if (r.isNew) {
        var np = req.addPipes.filter(function (x) { return 'new:' + x.uid === r.key; })[0];
        if (!np) return;
        d.pipes.push({
          key: 'd:' + np.uid, from: r.pipe.from, to: r.pipe.to, fromLabel: r.pipe.fromLabel, toLabel: r.pipe.toLabel,
          material: r.pipe.material, amount: r.now, request: req.uid, box: np.box || null, via: np.via || '', labelCell: np.labelCell || ''
        });
        return;
      }
      // 없어지는 배관(설비 폐쇄): 앞서 확정된 정정 수치는 지우지 않는다 — 공정도에 그 수치로 취소선을 긋는다. 계산에서는 폐쇄한 설비의 배관을 먼저 뺀다
      if (r.removed) { d.removedPipes[r.key] = true; return; }
      // 두 시트에 다르게 적힌 배관을 한쪽 값으로 고정한 때도 남긴다(나머지 문구가 그 값으로 바뀐다)
      var differ = r.fixed && (r.pipe.texts || []).some(function (t) { return !t.parts && !t.join && !t.group && t.amount !== null && t.amount !== r.now; });
      if (r.now !== r.old || differ) d.amounts[r.key] = stored(r.key, r.now);
      if (r.standbyNow !== r.standbyOld) d.standby[r.key] = r.standbyNow;
    });
    (req.addEquipment || []).forEach(function (e) {
      d.equipment.push({ id: e.id, name: e.name, permitName: e.permitName || '', itemNo: e.itemNo || '????', capacity: e.capacity || '', count: e.count || '', limit: e.limit, sheetName: e.sheetName || '', request: req.uid, place: e.place || null, color: e.color || '', extras: (e.extras || []).slice(), codes: JSON.parse(JSON.stringify(e.codes || {})), ww: e.ww !== false });
    });
d.equipmentEdits = d.equipmentEdits || {};
    Object.keys(req.editEquipment || {}).forEach(function (id) {
      var ed = req.editEquipment[id], own = d.equipment.filter(function (e) { return e.id === id; })[0];
      if (own) {
        Object.keys(ed).forEach(function (f) { if (f !== 'move') own[f] = ed[f]; });
        if (ed.move && ed.move.after) {
          own.place = { file: ed.move.file, sheet: ed.move.sheet, after: ed.move.after, zone: ed.move.zone }; own.sheetName = ed.move.sheet;
          d.pipes.forEach(function (p) { if (p.box && p.box.eq === id) p.box.row = null; });      // 상자 자리는 새 자리에서 다시 잡는다
        }
        return;
      }     // 앞서 확정된 신규 설비는 그 기록을 직접 고친다
      var t = d.equipmentEdits[id] = d.equipmentEdits[id] || {};
      Object.keys(ed).forEach(function (f) { t[f] = ed[f]; });
      if (t.move && !t.move.after) delete t.move;                 // 원래 자리로 되돌렸다
      if (!Object.keys(t).length) delete d.equipmentEdits[id];
    });
    d.noBalance = d.noBalance || {};
    Object.keys(req.noBalance || {}).forEach(function (id) { if (req.noBalance[id]) d.noBalance[id] = true; else delete d.noBalance[id]; });
    (req.removeEquipment || []).forEach(function (id) {
      d.removedEquipment[id] = true;
      d.equipment = d.equipment.filter(function (e) { return e.id !== id; });
    });
    return true;
  }

  KIP.redistribute = { idText: idText, textAmount: textAmount, stored: stored, unstored: unstored, designAmounts: designAmounts, emission: emission, kindsOfText: kindsOfText, graph: build, base: base, compute: compute, confirm: confirm, preview: preview, components: components, isTon: isTon, isGas: isGas };
})(window.KIP = window.KIP || {});
