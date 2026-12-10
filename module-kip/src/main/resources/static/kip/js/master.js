/*
 * master.js — 설비 마스터 데이터 (엑셀 "전체 목록.xlsx" 첫 번째 시트)
 *
 * 저장 구조 (프로젝트 JSON 의 master 항목):
 *   {
 *     keyColumn: "인허가 관리번호",          // 설비를 구분하는 열
 *     columns:   ["인허가 관리번호", ...],   // 엑셀 1행의 열 이름을 그대로
 *     rows:      [["I-PU11001", "UPW-001", ...], ...],   // columns 와 같은 순서, 빈 칸은 null
 *     source:    { fileName, sheetName, importedAt }
 *   }
 * 열 이름과 값을 바꾸거나 해석하지 않고 엑셀에 적힌 그대로 보관한다.
 * (숫자 셀은 숫자, 글자 셀은 글자. "-" 나 "해당없음" 같은 표기도 그대로 둔다.)
 */
(function (KIP) {
  'use strict';

  var PREFERRED_KEY = '인허가 관리번호';

  // 엑셀에서 읽은 시트 → 마스터 구조. 반환: { master, issues[] }
  function fromSheet(sheet, fileName) {
    var issues = [];
    if (!sheet.rows.length) throw new Error('첫 번째 시트 "' + sheet.sheetName + '"에 데이터가 없습니다.');

    var header = sheet.rows[0].cells;
    var columns = [];
    for (var i = 0; i < header.length; i++) {
      var name = header[i] === null ? '' : String(header[i]).trim();
      if (!name) { name = '(이름 없는 열 ' + (i + 1) + ')'; issues.push((i + 1) + '번째 열의 제목이 비어 있습니다.'); }
      if (columns.indexOf(name) !== -1) { issues.push('열 제목 "' + name + '"이 중복됩니다.'); name += ' (' + (i + 1) + ')'; }
      columns.push(name);
    }

    var keyColumn = columns.indexOf(PREFERRED_KEY) !== -1 ? PREFERRED_KEY : columns[0];
    var keyIndex = columns.indexOf(keyColumn);
    if (keyColumn !== PREFERRED_KEY) issues.push('"' + PREFERRED_KEY + '" 열이 없어 첫 번째 열 "' + keyColumn + '"을 구분 열로 사용합니다.');

    var rows = [], seen = {}, blank = 0, dup = [], overflow = 0;
    sheet.rows.slice(1).forEach(function (r) {
      var row = [];
      for (var c = 0; c < columns.length; c++) row.push(r.cells[c] === undefined ? null : r.cells[c]);
      if (r.cells.length > columns.length) overflow++;
      var key = row[keyIndex];
      if (key === null) blank++;
      else if (seen[key]) dup.push(key + ' (엑셀 ' + r.r + '행)');
      else seen[key] = true;
      rows.push(row);
    });
    if (blank) issues.push(keyColumn + '가 비어 있는 행: ' + blank + '건');
    if (dup.length) issues.push(keyColumn + ' 중복: ' + dup.length + '건 — ' + dup.slice(0, 5).join(', ') + (dup.length > 5 ? ' 외' : ''));
    if (overflow) issues.push('제목이 없는 열에 값이 있는 행: ' + overflow + '건 (그 값은 가져오지 않았습니다)');

    return {
      master: {
        keyColumn: keyColumn,
        columns: columns,
        rows: rows,
        source: { fileName: fileName || '', sheetName: sheet.sheetName, importedAt: new Date().toISOString() }
      },
      issues: issues
    };
  }

  // 불러온 JSON 안의 master 가 올바른 모양인지 확인. 아니면 null.
  function validate(m) {
    if (!m || !Array.isArray(m.columns) || !Array.isArray(m.rows) || !m.columns.length) return null;
    if (m.columns.indexOf(m.keyColumn) === -1) return null;
    var width = m.columns.length;
    var ok = m.rows.every(function (r) { return Array.isArray(r) && r.length === width; });
    if (!ok) return null;
    return {
      keyColumn: m.keyColumn, columns: m.columns.map(String), rows: m.rows,
      source: {
        fileName: String(m.source && m.source.fileName || ''),
        sheetName: String(m.source && m.source.sheetName || ''),
        importedAt: String(m.source && m.source.importedAt || '')
      }
    };
  }

  // 기존 마스터와 새 마스터를 구분 열 기준으로 비교: 추가/삭제/변경 건수
  function diff(oldM, newM) {
    var result = { added: 0, removed: 0, changed: 0, same: 0 };
    if (!oldM) { result.added = newM.rows.length; return result; }
    var oldKey = oldM.columns.indexOf(oldM.keyColumn), newKey = newM.columns.indexOf(newM.keyColumn);
    var sameColumns = JSON.stringify(oldM.columns) === JSON.stringify(newM.columns);
    var old = {};
    oldM.rows.forEach(function (r) { if (r[oldKey] !== null) old[r[oldKey]] = r; });
    newM.rows.forEach(function (r) {
      var before = old[r[newKey]];
      if (!before) { result.added++; return; }
      delete old[r[newKey]];
      if (sameColumns && JSON.stringify(before) === JSON.stringify(r)) result.same++; else result.changed++;
    });
    result.removed = Object.keys(old).length;
    result.columnsChanged = !sameColumns;
    return result;
  }

  KIP.master = { fromSheet: fromSheet, validate: validate, diff: diff };
})(window.KIP = window.KIP || {});
