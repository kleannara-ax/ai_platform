/*
 * equip-upload.js — 설비 엑셀 올리기 (사용자 요구 2026-12-16)
 *   설비 여러 개의 전단·후단 설비, 물질수지 종류, 유량을 엑셀에 적어 올리면 "배치 대기" 목록에 쌓인다.
 *   목록의 설비를 시트에 끌어다 놓으면 설비와 배관이 한 번에 등록된다(끌어 놓기는 sheet-editor.js).
 *   - 대기 중인 설비·배관(req.waitEquipment · req.waitPipes)은 유량 계산에 들어가지 않는다.
 *   - 대기 설비끼리 잇는 배관은 양쪽이 모두 놓였을 때 등록된다.
 *
 *   [엑셀 형식] 아직 정해지지 않았다(임시 양식). 형식이 정해지면 COLUMNS 와 rowsToRecords 만 고치면 된다.
 *   지금은 첫 번째 시트에서 한 줄 = 연결 하나이고, 설비 번호를 비우면 바로 위 설비에 이어지는 줄로 읽는다.
 */
(function (KIP) {
  'use strict';

  // 열 이름. names 가운데 하나와 같으면(띄어쓰기·괄호 안 글자·* 는 무시) 그 열로 읽는다
  var COLUMNS = [
    { key: 'id', title: '설비번호', names: ['설비번호', '관리번호', '인허가관리번호'], required: true },
    { key: 'name', title: '설비명', names: ['설비명', '시설명', '설비이름'], required: true },
    { key: 'permitName', title: '설비 목적', names: ['설비목적', '용도', '인허가명칭'] },
    { key: 'itemNo', title: '환경부 인허가 번호', names: ['환경부인허가번호', 'itemno'] },
    { key: 'capacity', title: '용량(㎥)', names: ['용량', '설비용량'] },
    { key: 'count', title: '수량', names: ['수량'] },
    { key: 'limit', title: '유입 한도(톤/일)', names: ['유입한도'] },
    { key: 'from', title: '전단 설비', names: ['전단설비', '유입설비', '전단'] },
    { key: 'to', title: '후단 설비', names: ['후단설비', '유출설비', '후단'] },
    { key: 'material', title: '물질수지 종류', names: ['물질수지종류', '물질수지', '물질', '물질명'] },
    { key: 'amount', title: '이동 유량(톤/일)', names: ['이동유량', '유량'] },
    { key: 'waste', title: '폐기량(톤/일)', names: ['폐기량', '폐기물량', '폐기물발생량'] },
    { key: 'river', title: '하천수 유입량(톤/일)', names: ['하천수유입량', '하천수'] }
  ];
  // 폐기량·하천수 열은 상대 설비가 없으므로 외부 배관으로 만든다(이름은 원본 공정도에 쓰인 표기)
  var WASTE = { label: '외부위탁처리', material: '폐기물' }, RIVER = { label: '하천수', material: '하천수' };
  var ID_IN_TEXT = /[A-Z]-[A-Z]{2}\d{5,6}/g, SAME = 1e-6, SHOW = 12;

  function esc(s) { return KIP.util.esc(s); }
  function fmt(v) { return KIP.changes.fmt(v); }
  function text(v) { return v === null || v === undefined ? '' : String(v).trim(); }
  function headKey(v) { return text(v).replace(/\(.*?\)|\[.*?\]|\*|\s/g, '').toLowerCase(); }

  /* ---------- 엑셀 → 줄 목록 ---------- */

  function findHeader(rows) {
    var best = null;
    rows.slice(0, 20).forEach(function (row, i) {
      var map = {}, n = 0;
      row.cells.forEach(function (v, c) {
        var k = headKey(v);
        if (!k) return;
        COLUMNS.forEach(function (col) { if (map[col.key] === undefined && col.names.indexOf(k) !== -1) { map[col.key] = c; n++; } });
      });
      if (n > 1 && (!best || n > best.n)) best = { at: i, map: map, n: n };
    });
    return best;
  }
  function rowsToRecords(sheet) {
    var head = findHeader(sheet.rows);
    if (!head) throw new Error('열 이름 줄을 찾지 못했습니다. 첫 번째 시트에 "설비번호", "설비명" 같은 열 이름이 있어야 합니다.');
    var missing = COLUMNS.filter(function (c) { return c.required && head.map[c.key] === undefined; }).map(function (c) { return c.title; });
    if (missing.length) throw new Error('꼭 있어야 하는 열이 없습니다: ' + missing.join(', '));
    return sheet.rows.slice(head.at + 1).map(function (row) {
      var o = { line: row.r }, any = false;
      COLUMNS.forEach(function (c) {
        var v = head.map[c.key] === undefined ? null : row.cells[head.map[c.key]];
        o[c.key] = v === undefined ? null : v;
        if (text(o[c.key])) any = true;
      });
      return any ? o : null;
    }).filter(Boolean);
  }

  /* ---------- 줄 목록 → 설비·배관 (검사 포함) ---------- */

  // 반환 { equipment, pipes, errors, warnings }. errors 가 하나라도 있으면 올리지 않는다
  function build(records, req, b) {
    var errors = [], warnings = [], byId = {}, order = [], placed = {}, waiting = waitingIds(req), again = 0, skipped = {}, raw = [], last = '';
    req.addEquipment.forEach(function (e) { placed[e.id] = true; });
    function bad(line, msg) { errors.push(line + '행: ' + msg); }
    function number(o, key, title) {
      var t = text(o[key]).replace(/,/g, '');
      if (!t) return null;
      var n = Number(t);
      if (!isFinite(n) || n < 0) { bad(o.line, title + ' 값이 0 이상의 숫자가 아닙니다: ' + text(o[key])); return undefined; }
      return n;
    }

    records.forEach(function (o) {
      var id = text(o.id).toUpperCase() || last;
      if (!id) { bad(o.line, '설비번호가 없습니다.'); return; }
      last = id;
      o.eq = id;
      var e = byId[id];
      if (!e) {
        e = byId[id] = KIP.changes.createEquipment();
        e.id = id; e.itemNo = ''; e.count = ''; e.line = o.line;
        order.push(id);
        if (id.length > 30) bad(o.line, '설비번호가 30자를 넘습니다: ' + id);
        if (b.nodes[id]) bad(o.line, '이미 공정도에 있는 설비번호입니다: ' + id);
        else if (placed[id]) skipped[id] = true;
        else if (waiting[id]) again++;
        else if (!KIP.changes.ID_FORMAT.test(id)) warnings.push(o.line + '행: 설비번호 형식이 다릅니다(예: C-PW12099): ' + id);
      }
      [['name', text(o.name)], ['permitName', text(o.permitName)], ['itemNo', text(o.itemNo)], ['capacity', KIP.changes.capacityText(o.capacity)], ['count', text(o.count)]].forEach(function (f) {
        if (!f[1]) return;
        if (e[f[0]] && e[f[0]] !== f[1]) warnings.push(o.line + '행: ' + id + ' 의 정보가 앞줄과 달라 앞줄 값을 씁니다(' + e[f[0]] + ' / ' + f[1] + ').');
        else e[f[0]] = f[1];
      });
      var limit = number(o, 'limit', '유입 한도');
      if (limit !== null && limit !== undefined && e.limit === null) e.limit = limit;
    });
    order.forEach(function (id) {
      var e = byId[id];
      if (!e.name) bad(e.line, '설비명이 없습니다: ' + id);
      e.itemNo = e.itemNo || '????'; e.count = e.count || '1ea';
    });

    function known(id) { return !!(byId[id] || placed[id] || waiting[id] || b.nodes[id]); }
    // 상대 칸: 설비 번호가 들어 있으면 그 설비, 없으면 외부 이름
    function other(o, value, title) {
      var t = text(value), ids = t.toUpperCase().match(ID_IN_TEXT) || [];
      if (known(t.toUpperCase())) ids = [t.toUpperCase()];
      if (ids.length > 1) { bad(o.line, title + ' 칸에는 설비를 하나만 적어 주세요: ' + t); return null; }
      if (!ids.length) return { label: t };
      if (ids[0] === o.eq) { bad(o.line, title + '가 자기 자신입니다: ' + ids[0]); return null; }
      if (!known(ids[0])) { bad(o.line, title + '를 공정도와 이 엑셀에서 찾을 수 없습니다: ' + ids[0]); return null; }
      return { id: ids[0] };
    }
    function pipe(o, side, end, material, amount) {
      var p = KIP.changes.createPipe();
      if (side === 'in') { p.to = o.eq; p.from = end.id || ''; p.fromLabel = end.label || ''; }
      else { p.from = o.eq; p.to = end.id || ''; p.toLabel = end.label || ''; }
      p.material = material; p.amount = amount;
      raw.push({ p: p, by: o.eq, line: o.line });
    }
    records.forEach(function (o) {
      if (!o.eq) return;
      var hasIn = !!text(o.from), hasOut = !!text(o.to), mat = text(o.material), amt = number(o, 'amount', '이동 유량');
      if (hasIn || hasOut) {
        if (!mat) bad(o.line, '물질수지 종류가 없습니다.');
        var f = hasIn ? other(o, o.from, '전단 설비') : null, t = hasOut ? other(o, o.to, '후단 설비') : null;
        if (mat && amt !== undefined) { if (f) pipe(o, 'in', f, mat, amt); if (t) pipe(o, 'out', t, mat, amt); }
      } else if (amt || mat) bad(o.line, '물질수지나 이동 유량이 있는데 전단·후단 설비가 없습니다.');
      var waste = number(o, 'waste', '폐기량'), river = number(o, 'river', '하천수 유입량');
      if (waste) pipe(o, 'out', { label: WASTE.label }, WASTE.material, waste);
      if (river) pipe(o, 'in', { label: RIVER.label }, RIVER.material, river);
    });

    // 같은 배관을 앞 설비 줄과 뒤 설비 줄에 모두 적었으면 하나로 합친다. 유량이 다르면 어느 쪽이 맞는지 알 수 없으므로 오류
    var groups = {}, pipes = [];
    raw.forEach(function (x) { var k = keyOf(x.p); (groups[k] = groups[k] || []).push(x); });
    Object.keys(groups).forEach(function (k) {
      var g = groups[k], a = g.filter(function (x) { return x.by === x.p.from; }), c = g.filter(function (x) { return x.by !== x.p.from; });
      var amounts = function (list) { return list.map(function (x) { return x.p.amount; }).sort(function (m, n) { return val(m) - val(n); }); };
      if (a.length && c.length) {
        var A = amounts(a), C = amounts(c), same = A.length === C.length && A.every(function (v, i) { return (v === null) === (C[i] === null) && Math.abs(val(v) - val(C[i])) < SAME; });
        if (!same) errors.push(a[0].line + '행 · ' + c[0].line + '행: 같은 배관인데 유량이 다릅니다: ' + endText(a[0].p, 'from') + ' → ' + endText(a[0].p, 'to') + ' ' + a[0].p.material + ' (' + A.map(amtText).join(', ') + ' / ' + C.map(amtText).join(', ') + ')');
        g = a;
      }
      if (g.length > 1) warnings.push(g.map(function (x) { return x.line; }).join('·') + '행: 출발·도착·물질이 같은 배관이 ' + g.length + '줄입니다. 각각 다른 배관으로 등록합니다.');
      g.forEach(function (x) { pipes.push(x); });
    });

    var ids = order.filter(function (id) { return !skipped[id]; }), incoming = {}, have = {};
    ids.forEach(function (id) { incoming[id] = true; });
    if (Object.keys(skipped).length) warnings.push('이미 시트에 놓은 설비 ' + Object.keys(skipped).length + '개는 건너뜁니다: ' + Object.keys(skipped).join(', '));
    if (again) warnings.push('이미 배치 대기 중인 설비 ' + again + '개는 이번 엑셀 내용으로 바꿉니다. 그 설비에 이어진 대기 배관도 이번 엑셀에 적힌 것만 남습니다.');
    req.addPipes.forEach(function (p) { have[keyOf(p)] = true; });
    pipes = pipes.filter(function (x) { return (incoming[x.p.from] || incoming[x.p.to]) && !have[keyOf(x.p)]; }).sort(function (x, y) { return x.line - y.line; }).map(function (x) { return x.p; });
    var equipment = ids.map(function (id) {
      var e = byId[id];
      delete e.line;
      // 이 설비에서 나가는 배출 물질에 맞춰 발생물질 칸(폐기물·소음진동·대기, 최대 2개)을 만든다
      pipes.forEach(function (p) { var l = p.from === id ? laneOf(p.material) : ''; if (l && l !== 'ww' && l !== 'main' && e.extras.indexOf(l) === -1) { if (e.extras.length < 2) e.extras.push(l); else warnings.push(id + ': 발생물질 칸은 2개까지라 ' + l + ' 배관은 물질수지 쪽에 그립니다.'); } });
      if (!pipes.some(function (p) { return p.from === id || p.to === id; })) warnings.push(id + ': 연결된 배관이 없습니다.');
      return e;
    });
    if (!equipment.length && !errors.length) errors.push('새로 올릴 설비가 없습니다.');
    if (pipes.some(function (p) { return !p.from && /하천/.test(p.fromLabel + ' ' + p.material); })) warnings.push('하천수 유입이 들어 있습니다. 지금 검증 규칙은 하천 유입량이 달라지면 확정을 막습니다. 배치와 시나리오 저장은 할 수 있습니다.');
    return { equipment: equipment, pipes: pipes, errors: errors, warnings: warnings };
  }
  function val(v) { return v === null || v === undefined ? 0 : v; }
  function amtText(v) { return v === null || v === undefined ? '빈칸' : fmt(v); }
  function keyOf(p) { return [p.from || '~' + p.fromLabel, p.to || '~' + p.toLabel, String(p.material).replace(/\s/g, '')].join('|'); }
  function endText(p, side) { return p[side] || p[side + 'Label'] || '외부'; }
  function laneOf(material) { return /폐수/.test(material) ? 'ww' : /폐기물/.test(material) ? '폐기물' : /소음|진동/.test(material) ? '소음진동' : /대기/.test(material) ? '대기' : 'main'; }

  // 파일 하나를 읽어 검사까지 한다
  function read(file, req, b) {
    if (!/\.xlsx$/i.test(file.name)) return Promise.reject(new Error('xlsx 파일만 올릴 수 있습니다.'));
    return file.arrayBuffer().then(function (buf) { return KIP.xlsx.readFirstSheet(buf); }).then(function (sheet) {
      var r = build(rowsToRecords(sheet), req, b);
      r.fileName = file.name; r.sheetName = sheet.sheetName; r.sheetCount = sheet.sheetCount;
      return r;
    });
  }

  /* ---------- 배치 대기 목록 ---------- */

  function touches(p, set) { return !!(set[p.from] || set[p.to]); }
  function waitingIds(req) { var o = {}; req.waitEquipment.forEach(function (e) { o[e.id] = true; }); return o; }

  // 검사를 통과한 결과를 대기 목록에 넣는다. 이미 대기 중인 같은 번호는 새 내용으로 바꾼다
  function accept(req, r) {
    var ids = {};
    r.equipment.forEach(function (e) { ids[e.id] = true; });
    req.waitEquipment = req.waitEquipment.filter(function (e) { return !ids[e.id]; }).concat(r.equipment);
    req.waitPipes = req.waitPipes.filter(function (p) { return !touches(p, ids); }).concat(r.pipes);
  }
  // 대기 설비를 시트에 놓는다: 설비를 등록하고, 양쪽이 다 준비된 배관을 함께 등록한다. 문제가 있으면 안내 글자를 돌려준다
  function place(req, id, where, color, b) {
    var e = req.waitEquipment.filter(function (x) { return x.id === id; })[0];
    if (!e) return '배치 대기 목록에 없는 설비입니다: ' + id;
    if (b.nodes[id] || req.addEquipment.some(function (x) { return x.id === id; })) return '이미 있는 설비번호입니다: ' + id;
    e.place = where; e.sheetName = where.sheet; e.color = e.color || color;
    req.waitEquipment = req.waitEquipment.filter(function (x) { return x !== e; });
    req.addEquipment.push(e);
    var still = waitingIds(req), mine = {};
    mine[id] = true;
    req.waitPipes = req.waitPipes.filter(function (p) {
      if (!touches(p, mine) || touches(p, still)) return true;
      var out = p.from === id;
      p.box = { eq: id, side: out ? 'out' : 'in', row: null, lane: out ? laneOf(p.material) : 'main', text: {} };
      req.addPipes.push(p);
      return false;
    });
    return '';
  }
  // 놓은 설비를 다시 대기 목록으로 돌린다(잘못 놓았을 때). 기존 배관을 넘겨받은(경유) 설비는 돌릴 수 없다
  function canPutBack(req, id) { return !req.addPipes.some(function (p) { return (p.from === id || p.to === id) && (p.via || p.replaces.length); }); }
  function putBack(req, id) {
    var e = req.addEquipment.filter(function (x) { return x.id === id; })[0], mine = {};
    if (!e || !canPutBack(req, id)) return;
    mine[id] = true;
    req.addEquipment = req.addEquipment.filter(function (x) { return x !== e; });
    e.place = null; e.sheetName = '';
    req.waitEquipment.unshift(e);
    req.addPipes = req.addPipes.filter(function (p) {
      if (!touches(p, mine)) return true;
      p.box = null; req.waitPipes.push(p);
      return false;
    });
    delete req.keep[id]; delete req.noBalance[id];
  }
  // 대기 설비를 목록에서 뺀다. 그 설비와 잇는 대기 배관도 함께 없어진다
  function remove(req, id) {
    var mine = {};
    mine[id] = true;
    req.waitEquipment = req.waitEquipment.filter(function (e) { return e.id !== id; });
    req.waitPipes = req.waitPipes.filter(function (p) { return !touches(p, mine); });
  }
  function clear(req) { req.waitEquipment = []; req.waitPipes = []; }

  /* ---------- 화면 ---------- */

  function pipeLine(p, id, still) {
    var isIn = p.to === id, o = isIn ? p.from : p.to;
    return (isIn ? '유입 ← ' : '유출 → ') + endText(p, isIn ? 'from' : 'to') + ' · ' + p.material + (p.amount === null ? ' · (필요시)' : ' · ' + fmt(p.amount) + ' 톤/일') + (o && still[o] ? ' (상대 설비도 대기 중)' : '');
  }
  // 오른쪽 도구 영역에 들어가는 부분
  function sideHtml(req) {
    var list = req.waitEquipment, still = waitingIds(req);
    var out = '<div class="se-up"><button data-act="se-up-pick" title="여러 설비의 전단·후단, 물질수지, 유량을 적은 엑셀을 올립니다">엑셀로 설비 올리기</button>' +
      '<button class="small" data-act="se-up-form" title="지금 읽을 수 있는 열 이름이 든 빈 엑셀입니다. 정식 양식이 정해지면 바뀝니다">임시 양식 받기</button>' +
      '<input type="file" id="seUpFile" accept=".xlsx" hidden></div>';
    if (!list.length) return out;
    out += '<h4>배치 대기 <b>' + list.length + '</b>개 <button class="small" data-act="se-up-clear">목록 비우기</button></h4>' +
      '<p class="note">시트의 설비와 설비 사이로 끌어다 놓으면 설비와 배관이 함께 등록됩니다.</p><div class="se-up-list">';
    list.forEach(function (e) {
      var mine = req.waitPipes.filter(function (p) { return p.from === e.id || p.to === e.id; }), lines = mine.map(function (p) { return pipeLine(p, e.id, still); });
      out += '<div class="se-up-item"><div class="se-up-chip" data-drag="wait" data-id="' + esc(e.id) + '" title="' + esc(lines.join('\n') || '연결된 배관 없음') + '"><b>' + esc(e.id) + '</b> ' + esc(e.name) +
        lines.slice(0, 3).map(function (l) { return '<small>' + esc(l) + '</small>'; }).join('') + (lines.length > 3 ? '<small>외 ' + (lines.length - 3) + '개</small>' : '') + '</div>' +
        '<button class="small" data-act="se-up-del" data-id="' + esc(e.id) + '" title="대기 목록에서 뺍니다">✕</button></div>';
    });
    return out + '</div>';
  }
  // 올리기 전 확인 창
  function modalHtml(r) {
    function listOf(title, items, cls) {
      return items.length ? '<h4>' + title + ' ' + items.length + '건</h4><div class="se-up-msgs">' + items.map(function (m) { return '<p class="msg ' + cls + '">' + esc(m) + '</p>'; }).join('') + '</div>' : '';
    }
    var ok = !r.errors.length, set = {};
    r.equipment.forEach(function (e) { set[e.id] = true; });
    return '<div class="se-modal-back"><div class="se-modal se-up-modal"><h4>설비 엑셀 확인</h4>' +
      '<p class="note"><b>' + esc(r.fileName) + '</b> · 시트 ' + esc(r.sheetName) + (r.sheetCount > 1 ? ' (첫 번째 시트만 읽습니다)' : '') + '<br>설비 <b>' + r.equipment.length + '</b>개 · 배관 <b>' + r.pipes.length + '</b>개</p>' +
      listOf('오류', r.errors, 'error') + (ok ? '' : '<p class="note">오류를 엑셀에서 고친 뒤 다시 올려 주세요. 오류가 있으면 하나도 올리지 않습니다.</p>') + listOf('확인', r.warnings, 'warn') +
      (ok ? '<table class="check"><thead><tr><th>설비번호</th><th>설비명</th><th class="num">유입</th><th class="num">유출</th></tr></thead><tbody>' + r.equipment.slice(0, SHOW).map(function (e) {
        function n(side) { return r.pipes.filter(function (p) { return p[side] === e.id; }).length; }
        return '<tr><td>' + esc(e.id) + '</td><td>' + esc(e.name) + '</td><td class="num">' + n('to') + '</td><td class="num">' + n('from') + '</td></tr>';
      }).join('') + '</tbody></table>' + (r.equipment.length > SHOW ? '<p class="note">외 ' + (r.equipment.length - SHOW) + '개</p>' : '') : '') +
      '<div class="se-modal-foot"><button data-act="se-up-cancel">취소</button> <button class="primary" data-act="se-up-ok"' + (ok ? '' : ' disabled') + '>배치 대기 목록에 올리기</button></div></div></div>';
  }

  // 임시 양식: 열 이름 줄만 있는 빈 엑셀
  function downloadForm() {
    var cells = COLUMNS.map(function (c, i) { return '<c r="' + KIP.xlsx.columnName(i) + '1" t="inlineStr"><is><t>' + esc(c.title + (c.required ? '*' : '')) + '</t></is></c>'; }).join('');
    var X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', REL = NS + 'officeDocument/2006/relationships', PKG = NS + 'package/2006/';
    KIP.xlsxWrite.create({
      '[Content_Types].xml': X + '<Types xmlns="' + PKG + 'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
      '_rels/.rels': X + '<Relationships xmlns="' + PKG + 'relationships"><Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml': X + '<workbook xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + REL + '"><sheets><sheet name="설비" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': X + '<Relationships xmlns="' + PKG + 'relationships"><Relationship Id="rId1" Type="' + REL + '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/worksheets/sheet1.xml': X + '<worksheet xmlns="' + NS + 'spreadsheetml/2006/main"><cols><col min="1" max="' + COLUMNS.length + '" width="20" customWidth="1"/></cols><sheetData><row r="1">' + cells + '</row></sheetData></worksheet>'
    }).then(function (blob) { KIP.xlsxWrite.download(blob, '설비 올리기 임시 양식.xlsx'); }).catch(function (err) { window.alert('양식을 만들지 못했습니다.\n\n' + err.message); });
  }

  KIP.equipUpload = { COLUMNS: COLUMNS, read: read, build: build, accept: accept, place: place, canPutBack: canPutBack, putBack: putBack, remove: remove, clear: clear, sideHtml: sideHtml, modalHtml: modalHtml, downloadForm: downloadForm };
})(window.KIP = window.KIP || {});
