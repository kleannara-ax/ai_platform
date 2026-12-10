/*
 * model.js — 프로젝트 데이터(JSON)의 뼈대
 *
 * 프로젝트 JSON 구조:
 *   {
 *     schemaVersion: 2,
 *     name:       프로젝트 이름,
 *     master:     설비 마스터 (구조는 master.js),
 *     flowsheets: 통합공정도 엑셀에서 읽은 설비 블록·유량 문구 (구조는 flowsheet.js),
 *     changes:    변경 요청과 확정 설계 (구조는 changes.js)
 *   }
 *
 * 공정도 그 자체는 환경부 공식 양식인 엑셀 파일이다. 이 프로그램은 엑셀을 읽어
 * 내용을 관리하고, 수정 결과를 원본 양식 그대로의 엑셀로 내려받게 하는 것을 목표로 한다.
 * (초기 MVP에 있던 자유 배치 공정도 화면은 2026-11-23 담당자 결정으로 없앴다.)
 */
(function (KIP) {
  'use strict';

  var SCHEMA_VERSION = 2;

  function createEmpty() {
    return { schemaVersion: SCHEMA_VERSION, name: '통합공정도', master: null, flowsheets: null, changes: KIP.changes.empty() };
  }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // 불러온 JSON 검증·보정. 반환: { project, issues[] }. 구조가 맞지 않으면 Error.
  function normalize(raw) {
    var issues = [];
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('JSON 최상위가 객체가 아닙니다.');
    if (!('master' in raw) && !('flowsheets' in raw) && !('schemaVersion' in raw)) {
      throw new Error('이 프로그램에서 내보낸 파일이 아닙니다.');
    }
    var p = createEmpty();
    if (typeof raw.name === 'string' && raw.name) p.name = raw.name;
    if (raw.equipment || raw.pipes || raw.diagrams) {
      issues.push('예전 버전의 자유 배치 공정도 데이터(설비·배관 배치)는 더 이상 쓰지 않아 불러오지 않았습니다.');
    }
    p.master = KIP.master.validate(raw.master);
    if (raw.master && !p.master) issues.push('설비 마스터 데이터의 형식이 맞지 않아 제외했습니다.');
    p.flowsheets = KIP.flowsheet.validate(raw.flowsheets);
    if (raw.flowsheets && !p.flowsheets) issues.push('공정도 원본 데이터의 형식이 맞지 않아 제외했습니다.');
    p.changes = KIP.changes.validate(raw.changes);
    return { project: p, issues: issues };
  }

  KIP.util = { esc: esc };
  KIP.model = { SCHEMA_VERSION: SCHEMA_VERSION, createEmpty: createEmpty, normalize: normalize };
})(window.KIP = window.KIP || {});
