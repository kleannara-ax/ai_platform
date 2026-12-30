/*
 * changes.js — 변경 요청과 확정 설계의 저장 구조
 *
 * 원본에서 읽은 데이터(flowsheets = 인허가 기준)는 고치지 않는다. 바꾸려는 내용은 "변경 요청"으로 쌓고,
 * 검증을 통과해 확정한 것만 "확정 설계"(design)에 반영한다. 계산 규칙은 redistribute.js 참고.
 *
 * 저장 구조 (프로젝트 JSON 의 changes)
 *   requests: [{
 *     uid, title, status: 'draft' | 'confirmed', createdAt, updatedAt, confirmedAt,
 *     autoRatio,                 // 기존 배관의 비율 자동 조절 사용 여부
 *     addEquipment: [{ id, name, permitName, itemNo('????' = 인허가 전), capacity, count, limit(유입 한도, 톤/일), sheetName }],
 *     removeEquipment: [설비 번호],
 *     addPipes: [{ uid, from, to, fromLabel, toLabel, material, amount,
 *                  replaces: [{ pipe: 기존 배관 키, amount(null = 전량), toStandby }] }],
 *                                // from 이 비면 외부에서 들어오는 별도 유입, to 가 비면 외부 배출·손실
 *     removePipes: [배관 키],
 *     fixed:   { 배관 키: 고정 유량 },          // 수동 고정. 수치 없는 (필요시) 배관에 유량을 배정할 때도 쓴다
 *     standby: { 배관 키: true | false },       // (필요시) 표기 변경. 유량과 따로 관리한다
 *     keep:    { 설비 번호: { in: 총유입 유지, out: 총유출 유지 } },
 *     noBalance: { 설비 번호: true | false },   // 물질수지 미계산 시설 지정(true)·해제(false). 가스처럼 입출량을 맞출 수 없는 설비 (사용자 요구 2026-12-10)
 *                                // removeEquipment 는 "설비 폐쇄"로 쓴다(사용자 요구 2026-12-10): 연결된 배관 유량이 모두 0이 되고 시트에 가로줄로 표시한다
 *     summary: { rows, checks }  // 확정했을 때의 결과 요약
 *   }]
 *   design: {                    // 확정 설계 = 인허가 기준과 다른 부분만
 *     amounts: { 배관 키: 유량 }, removedPipes: { 배관 키: true }, standby: { 배관 키: bool },
 *     pipes: [{ key, from, to, fromLabel, toLabel, material, amount, request }],   // 확정된 신규 배관
 *     equipment: [{ id, name, ..., request }], removedEquipment: { 설비 번호: true }
 *   }
 *
 * 배관 키: 기존 배관은 "시트!셀"(출발 쪽 문구의 위치), 확정된 신규 배관은 "d:<uid>", 작성 중인 신규 배관은 "new:<uid>".
 */
(function (KIP) {
  'use strict';

  var ID_FORMAT = /^[A-Z]-[A-Z]{2}\d{5,6}$/;

  function emptyDesign() { return { amounts: {}, removedPipes: {}, standby: {}, pipes: [], equipment: [], removedEquipment: {}, equipmentEdits: {}, noBalance: {} }; }
  // 설비 정보 수정 목록 { 설비 번호: { name, itemNo, capacity, count } } — 적힌 항목만 바꾼다
  function editMap(m) {
    var o = {};
    Object.keys(m && typeof m === 'object' ? m : {}).forEach(function (id) {
      var e = m[id], x = {};
      if (!e || typeof e !== 'object') return;
      // wwCode·wasteCode·noiseCode·airCode: 기존 설비의 배출 번호 수정(사용자 요구 2026-12-10)
      ['name', 'itemNo', 'capacity', 'count', 'wwCode', 'wasteCode', 'noiseCode', 'airCode'].forEach(function (f) { if (e[f] !== undefined && e[f] !== null) x[f] = String(e[f]); });
      // move: 기존 설비의 위치 이동 { file, sheet, after(이 칸의 설비 다음), zone }. after 가 비면 "원래 자리로"(확정된 이동을 되돌린다)
      if (e.move && typeof e.move === 'object') x.move = { file: String(e.move.file || ''), sheet: String(e.move.sheet || ''), after: String(e.move.after || ''), zone: String(e.move.zone || '') };
      if (Object.keys(x).length) o[id] = x;
    });
    return o;
  }
  // 추가 발생물질(설비 상자의 폐수 칸 아래 칸). 원본 엑셀 15개 파일에 나오는 종류는 폐수·폐기물·소음진동·대기 네 가지(2026-12-03 집계)
  var EXTRA_KINDS = ['폐기물', '소음진동', '대기'];
  // 한 설비에 추가 칸은 2개까지(원본에 폐수+소음진동+폐기물 3종인 설비가 있다). 예전 저장값(extra 한 개, waste)도 읽는다
  function extrasOf(e) {
    var src = Array.isArray(e.extras) ? e.extras : e.extra ? [e.extra] : e.waste === true ? ['폐기물'] : [], out = [];
    src.forEach(function (k) { if (EXTRA_KINDS.indexOf(k) !== -1 && out.indexOf(k) === -1 && out.length < 2) out.push(k); });
    return out;
  }
  // 발생물질 칸에 적는 번호(예: W-210102). 열쇠는 'ww'(폐수) 또는 추가 발생물질 이름
  function codesOf(e) {
    var o = {}, c = e.codes && typeof e.codes === 'object' ? e.codes : {};
    ['ww'].concat(EXTRA_KINDS).forEach(function (k) { if (c[k]) o[k] = String(c[k]); });
    return o;
  }
  // 유입원·유출처 상자에 적는 글자 중 사용자가 직접 고친 것(엑셀 시트명·인허가 번호·설비 목적). 없으면 연결된 설비 정보에서 가져와 보여 준다
  function textOf(t) {
    var o = {};
    if (t && typeof t === 'object') ['sheet', 'itemNo', 'purpose'].forEach(function (k) { if (t[k] !== undefined && t[k] !== null) o[k] = String(t[k]); });
    return o;
  }
  function empty() { return { requests: [], design: emptyDesign() }; }
  function uid() { return 'R' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36); }

  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }
  function str(v) { return v === null || v === undefined ? '' : String(v); }
  function numMap(o) { var r = {}; Object.keys(o || {}).forEach(function (k) { var n = num(o[k]); if (n !== null) r[k] = n; }); return r; }
  function boolMap(o) { var r = {}; Object.keys(o || {}).forEach(function (k) { r[k] = !!o[k]; }); return r; }
  // 시트 위 배치(설비 추가 화면): place = 설비를 넣은 자리, box = 유입원·유출처 상자를 놓은 자리
  function placeOf(p) { return p && typeof p === 'object' && p.sheet ? { file: str(p.file), sheet: str(p.sheet), after: str(p.after), zone: str(p.zone) } : null; }
  function boxOf(b) { return b && typeof b === 'object' && b.eq ? { eq: str(b.eq), side: b.side === 'out' ? 'out' : 'in', row: num(b.row), lane: b.lane === 'ww' || b.lane === 'waste' || EXTRA_KINDS.indexOf(b.lane) !== -1 ? b.lane : 'main', text: textOf(b.text) } : null; }

  function createRequest(title) {
    var now = new Date().toISOString();
    return {
      uid: uid(), title: title || '', status: 'draft', createdAt: now, updatedAt: now, confirmedAt: '',
      autoRatio: false, autoAsked: false, addEquipment: [], removeEquipment: [], addPipes: [], removePipes: [], fixed: {}, standby: {}, keep: {}, editEquipment: {}, noBalance: {}, summary: null, scenarioNo: null, sourceUid: '', scope: [], waitEquipment: [], waitPipes: [], memos: []
    };
  }
  // 공정도 메모(사용자 요구 2026-12-29): 시트의 칸에 적는 글자 { uid, file, sheet, cell, text, eq(폐쇄 메모일 때 그 설비) }
  function memoOf(m) { return { uid: str(m.uid) || uid(), file: str(m.file), sheet: str(m.sheet), cell: str(m.cell).toUpperCase(), text: str(m.text), eq: str(m.eq) }; }
  // 공정도에 보일 메모: 확정된 요청의 것 + (작성 중인 요청을 주면) 그 요청의 것
  function memosOf(project, req) {
    var out = [];
    (project.changes.requests || []).forEach(function (r) {
      if (r.status !== 'confirmed' && r !== req) return;
      (r.memos || []).forEach(function (m) { out.push({ uid: m.uid, file: m.file, sheet: m.sheet, cell: m.cell, text: m.text, eq: m.eq, draft: r.status !== 'confirmed' }); });
    });
    if (req && (project.changes.requests || []).indexOf(req) === -1) (req.memos || []).forEach(function (m) { out.push({ uid: m.uid, file: m.file, sheet: m.sheet, cell: m.cell, text: m.text, eq: m.eq, draft: req.status !== 'confirmed' }); });
    return out;
  }
  // 원본 정정 요청: 담당 부서가 확인한 값으로 기존 수치를 바로잡은 요청(화면에서 만들지 않고 정정 SQL 로만 넣는다)
  function isCorrection(r) { return !!r && r.sourceUid === 'correction'; }
  function createPipe() { return { uid: uid(), from: '', to: '', fromLabel: '', toLabel: '', material: '', amount: null, replaces: [], box: null, via: '', labelCell: '' }; }
  function createEquipment() { return { id: '', name: '', permitName: '', itemNo: '????', capacity: '', count: '1ea', limit: null, sheetName: '', place: null, color: '', extras: [], codes: {}, ww: true }; }

  function validateRequest(r) {
    var q = createRequest(str(r.title));
    q.uid = str(r.uid) || q.uid;
    // scenario: 임시저장한 시나리오(사용자 요구 2026-12-10). 저장한 뒤에는 고치지 않는 기록이고, 불러오면 새 작업본(draft)이 만들어진다
    q.status = r.status === 'confirmed' ? 'confirmed' : r.status === 'scenario' ? 'scenario' : 'draft';
    q.scenarioNo = num(r.scenarioNo); q.sourceUid = str(r.sourceUid);
    q.createdAt = str(r.createdAt) || q.createdAt; q.updatedAt = str(r.updatedAt) || q.updatedAt; q.confirmedAt = str(r.confirmedAt);
    // 비율별 분배는 기본으로 쓰지 않는다(회의 결정 2026-12-02). 사용자가 확인창에서 동의한 요청(autoAsked)과 이미 확정된 요청만 켜진 상태를 유지한다.
    q.autoAsked = r.autoAsked === true;
    q.autoRatio = r.autoRatio === true && (q.autoAsked || q.status === 'confirmed');
    function equipmentOf(e) {
      return { id: str(e.id), name: str(e.name), permitName: str(e.permitName), itemNo: str(e.itemNo) || '????', capacity: str(e.capacity), count: str(e.count), limit: num(e.limit), sheetName: str(e.sheetName), place: placeOf(e.place), color: str(e.color), extras: extrasOf(e), codes: codesOf(e), ww: e.ww !== false };
    }
    q.addEquipment = (Array.isArray(r.addEquipment) ? r.addEquipment : []).map(equipmentOf);
    // 엑셀로 올렸지만 아직 시트에 놓지 않은 설비와 배관(사용자 요구 2026-12-16). 계산에는 넣지 않는다 (equip-upload.js)
    q.waitEquipment = (Array.isArray(r.waitEquipment) ? r.waitEquipment : []).map(equipmentOf);
    q.removeEquipment = (Array.isArray(r.removeEquipment) ? r.removeEquipment : []).map(str);
    function requestPipeOf(p) {
      return {
        uid: str(p.uid) || uid(), from: str(p.from), to: str(p.to), fromLabel: str(p.fromLabel), toLabel: str(p.toLabel),
        material: str(p.material), amount: num(p.amount), box: boxOf(p.box), via: str(p.via), labelCell: str(p.labelCell),
        replaces: (Array.isArray(p.replaces) ? p.replaces : []).map(function (x) { return { pipe: str(x.pipe), amount: num(x.amount), toStandby: !!x.toStandby }; })
      };
    }
    q.addPipes = (Array.isArray(r.addPipes) ? r.addPipes : []).map(requestPipeOf);
    q.waitPipes = (Array.isArray(r.waitPipes) ? r.waitPipes : []).map(requestPipeOf);
    q.removePipes = (Array.isArray(r.removePipes) ? r.removePipes : []).map(str);
    // 배관 제거는 쓰지 않는다(사용자 결정 2026-12-02: 배관은 (필요시)로만 바꾼다). 이미 확정된 요청의 기록만 남긴다.
    // 설비 제거(removeEquipment)는 "설비 폐쇄"로 다시 쓴다(사용자 요구 2026-12-10).
    if (q.status !== 'confirmed') q.removePipes = [];
    q.noBalance = boolMap(r.noBalance);
    q.memos = (Array.isArray(r.memos) ? r.memos : []).filter(function (m) { return m && m.sheet && m.cell && str(m.text); }).map(memoOf);
    q.fixed = numMap(r.fixed); q.standby = boolMap(r.standby); q.editEquipment = editMap(r.editEquipment);
    Object.keys(r.keep || {}).forEach(function (id) { var k = r.keep[id] || {}; if (k['in'] || k.out) q.keep[id] = { 'in': !!k['in'], out: !!k.out }; });
    q.summary = r.summary && typeof r.summary === 'object' ? r.summary : null;
    // 시나리오 생성에서 고른 설비(사용자 요구 2026-12-11)
    (Array.isArray(r.scope) ? r.scope : []).forEach(function (id) { id = str(id); if (id && q.scope.indexOf(id) === -1) q.scope.push(id); });
    return q;
  }

  // 저장된 내용을 읽어 구조를 맞춘다. 예전 구조(신규 설비 목록 equipment)는 초안 변경 요청으로 옮긴다.
  function validate(raw) {
    var out = empty();
    if (!raw || typeof raw !== 'object') return out;
    (Array.isArray(raw.requests) ? raw.requests : []).forEach(function (r) { if (r && typeof r === 'object') out.requests.push(validateRequest(r)); });
    var d = raw.design;
    if (d && typeof d === 'object') {
      out.design.amounts = numMap(d.amounts); out.design.removedPipes = boolMap(d.removedPipes); out.design.standby = boolMap(d.standby);
      out.design.removedEquipment = boolMap(d.removedEquipment); out.design.equipmentEdits = editMap(d.equipmentEdits);
      Object.keys(d.noBalance || {}).forEach(function (id) { if (d.noBalance[id]) out.design.noBalance[id] = true; });
      out.design.pipes = (Array.isArray(d.pipes) ? d.pipes : []).filter(function (p) { return p && p.key; }).map(function (p) {
        return { key: str(p.key), from: str(p.from) || null, to: str(p.to) || null, fromLabel: str(p.fromLabel), toLabel: str(p.toLabel), material: str(p.material), amount: num(p.amount), request: str(p.request), box: boxOf(p.box), via: str(p.via), labelCell: str(p.labelCell) };
      });
      out.design.equipment = (Array.isArray(d.equipment) ? d.equipment : []).filter(function (e) { return e && e.id; }).map(function (e) {
        return { id: str(e.id), name: str(e.name), permitName: str(e.permitName), itemNo: str(e.itemNo) || '????', capacity: str(e.capacity), count: str(e.count), limit: num(e.limit), sheetName: str(e.sheetName), request: str(e.request), place: placeOf(e.place), color: str(e.color), extras: extrasOf(e), codes: codesOf(e), ww: e.ww !== false };
      });
    }
    if (Array.isArray(raw.equipment) && raw.equipment.length) {
      raw.equipment.forEach(function (e) {
        if (!e || typeof e !== 'object') return;
        var q = createRequest('신규 설비 ' + str(e.id) + ' (이전 버전에서 옮김)');
        q.addEquipment.push({ id: str(e.id), name: str(e.name), permitName: str(e.permitName), itemNo: str(e.itemNo) || '????', capacity: str(e.capacity), count: str(e.count), limit: num(e.limit), sheetName: str(e.sheetName) });
        (Array.isArray(e.flows) ? e.flows : []).forEach(function (f) {
          var p = createPipe();
          if (f.dir === 'out') { p.from = str(e.id); p.to = str(f.otherId); p.toLabel = str(f.otherLabel); }
          else { p.to = str(e.id); p.from = str(f.otherId); p.fromLabel = str(f.otherLabel); }
          p.material = str(f.material); p.amount = num(f.amount);
          q.addPipes.push(p);
        });
        out.requests.push(q);
      });
    }
    return out;
  }

  function fmt(v) { return v === null || v === undefined ? '' : Number(v).toLocaleString('ko-KR', { maximumFractionDigits: 6 }); }

  KIP.changes = { isCorrection: isCorrection, memosOf: memosOf,
    empty: empty, validate: validate, clone: function (r) { return validateRequest(JSON.parse(JSON.stringify(r))); }, uid: uid, createRequest: createRequest, createPipe: createPipe, createEquipment: createEquipment,
    fmt: fmt, ID_FORMAT: ID_FORMAT, capacityText: capacityText, EXTRA_KINDS: EXTRA_KINDS
  };
  // 설비 용량: 단위는 ㎥ 고정. 숫자만 남기고 ㎥를 붙인다. 비어 있으면 빈 값.
  function capacityText(v) { var m = String(v === null || v === undefined ? '' : v).match(/[0-9][0-9.,]*/); return m ? m[0] + '㎥' : ''; }   // 맨 앞 숫자만 쓴다("100 m3" → 100㎥)
})(window.KIP = window.KIP || {});
