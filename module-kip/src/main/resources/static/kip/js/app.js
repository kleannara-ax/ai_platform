/*
 * app.js — 프로그램 상태와 흐름 제어
 *   데이터는 서버에 있다(server.js). 화면에서 데이터를 바꾸면 commit() → 화면 갱신 → 서버 저장.
 *   다른 사람이 바꾼 내용은 server.js 가 몇 초마다 받아 와 render() 로 다시 그린다.
 */
(function (KIP) {
  'use strict';

  var state = {
    project: null,
    view: 'sheets'       // 'sheets'(공정도 원본) | 'master'(설비 마스터)
  };

  function $(id) { return document.getElementById(id); }

  // 화면만 다시 그린다 (서버에서 받은 내용을 반영할 때)
  function render() {
    if (!state.project) return;
    document.body.classList.toggle('view-master', state.view === 'master');
    document.body.classList.toggle('view-sheets', state.view === 'sheets');
    $('viewMaster').classList.toggle('on', state.view === 'master');
    $('viewSheets').classList.toggle('on', state.view === 'sheets');
    KIP.masterView.render();
    KIP.flowsheetView.render();
  }

  // 화면에서 데이터를 바꾼 뒤 부른다: 다시 그리고, 바뀐 변경 요청을 서버에 저장한다
  function commit() {
    render();
    KIP.server.afterCommit();
  }

  function setView(view) {
    state.view = view;
    render();
  }

  // 마스터 엑셀 불러오기: 서버의 마스터를 통째로 바꾼다
  function setMaster(master) {
    KIP.server.importMaster(master).then(function (saved) { if (saved) render(); })
      .catch(function (err) { alert('설비 마스터를 저장하지 못했습니다.\n\n' + err.message); });
  }

  // 공정도 엑셀 불러오기: items = [{ parsed, layouts, file }] (flowsheet-view.js 의 importFiles 참고)
  function importFlowsheets(items) {
    KIP.server.importFlowsheets(items)
      .catch(function (err) { alert('공정도를 저장하지 못했습니다.\n\n' + err.message + '\n\n끝까지 올라가지 않은 파일은 반영되지 않았습니다. 다시 불러와 주세요.'); });
  }

  function init() {
    KIP.masterView.init();
    KIP.flowsheetView.init();
    $('viewSheets').addEventListener('click', function () { setView('sheets'); });
    $('viewMaster').addEventListener('click', function () { setView('master'); });

    KIP.server.start().then(function () { render(); }).catch(function (err) {
      var el = $('syncInfo');
      if (el) { el.textContent = err.message; el.classList.add('bad'); }
      alert('데이터를 불러오지 못했습니다.\n\n' + err.message);
    });
  }

  KIP.app = {
    state: state, init: init, commit: commit, render: render, setView: setView, setMaster: setMaster, importFlowsheets: importFlowsheets
  };

  document.addEventListener('DOMContentLoaded', init);
})(window.KIP = window.KIP || {});
