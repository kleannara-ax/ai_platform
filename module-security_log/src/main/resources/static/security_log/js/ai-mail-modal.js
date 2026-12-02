/**
 * 생성형 AI 위험도 '상' 알림 메일 보내기 창 (공통) — 보고서 06 · DLP 관리 > 메일 알림 관리에서 같은 창을 띄운다.
 * 사용: SECLOG_AI_MAIL.open({ ym: '202610', onDone: (result) => {...} })
 * - 관리자(ADMIN)만 사용, 서버도 같은 권한으로 막음
 * - 대상 = 고른 달 보고서 06 상위 10명 중 보안 위험도 '상' (직접 지정 값 우선, 없으면 자동 제안)
 * - 받는 사람 = 본인 1명당 1통 (아이디@회사 메일 도메인), 자동 발송 없음, 같은 사람에게 다시 보내기 가능
 * - 필요: bootstrap.bundle.js, js/seclog.js
 */
(() => {
  const st = { modal: null, ym: null, d: null, onDone: null, ready: false, busy: false };
  const $ = (id) => document.getElementById(id);
  const toInput = (ym) => ym.slice(0, 4) + '-' + ym.slice(4);
  const fmtDt = (v) => v ? String(v).replace('T', ' ').slice(0, 16) : '';

  const HTML = `
<div class="modal fade" id="aiMailModal" tabindex="-1" aria-labelledby="amTitle" aria-hidden="true">
  <div class="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable">
    <div class="modal-content">
      <div class="modal-header">
        <h5 class="modal-title" id="amTitle"><i class="fas fa-envelope me-2" style="color:var(--brand)"></i>생성형 AI 위험도 '상' 메일 보내기</h5>
        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="닫기"></button>
      </div>
      <div class="modal-body">
        <div class="am-top">
          <label class="lr-f"><span>대상 월</span><input type="month" class="form-control form-control-sm" id="amYm" aria-label="대상 월"></label>
          <span class="am-info" id="amInfo"></span>
        </div>
        <div class="am-warn hidden" id="amWarn" role="alert"></div>
        <div class="table-responsive"><table class="table rp-tbl align-middle am-tbl">
          <thead><tr><th class="text-center"><input type="checkbox" class="form-check-input" id="amAll" aria-label="모두 고르기"></th>
            <th>부서</th><th>이름</th><th>건 수</th><th>판정 이유</th><th>받는 사람 (본인)</th><th>이 달 보낸 기록</th><th>메일 내용</th></tr></thead>
          <tbody id="amBody"></tbody>
        </table></div>
        <ul class="rp-note-list">
          <li>대상 = 고른 달 보고서 <b>06 생성형 AI 업로드 파일 내역(상위 10명) 중 보안 위험도 '상'</b> (직접 지정 값 우선, 없으면 자동 제안)</li>
          <li>받는 사람 = <b>본인 1명당 1통</b> · 주소 = 아이디@회사 메일 도메인 (아이디와 메일 주소가 다르면 받지 못함) · 회사 밖 주소·아이디 없음은 보내지 않음</li>
          <li>자동으로 보내지 않음 · 이미 보낸 사람도 다시 보낼 수 있음 · 제목·본문·참조는 DLP 관리 &gt; 메일 알림 관리 &gt; '생성형 AI 위험도 상 알림' [수정]에서 변경</li>
        </ul>
      </div>
      <div class="modal-footer">
        <span class="am-sel" id="amSel"></span>
        <button type="button" class="btn-m btn-outline-m" data-bs-dismiss="modal">닫기</button>
        <button type="button" class="btn-m btn-primary-m" id="amSend"><i class="fas fa-paper-plane"></i>고른 사람에게 보내기</button>
      </div>
    </div>
  </div>
</div>`;

  function init() {
    if (st.ready) return;
    document.body.insertAdjacentHTML('beforeend', HTML);
    st.modal = new bootstrap.Modal($('aiMailModal'));
    $('amYm').onchange = () => { const v = $('amYm').value.replace('-', ''); if (/^\d{6}$/.test(v)) { st.ym = v; load(); } };
    $('amAll').onchange = () => { document.querySelectorAll('#amBody .am-chk:not(:disabled)').forEach(c => { c.checked = $('amAll').checked; }); selInfo(); };
    $('amBody').onchange = (e) => { if (e.target.classList.contains('am-chk')) selInfo(); };
    $('amBody').onclick = (e) => {
      const a = e.target.closest('.am-view'); if (!a) return;
      e.preventDefault();
      const t = st.d.targets[+a.dataset.i];
      alert(`받는 사람: ${t.toAddr || '(주소 없음)'}${st.d.ccAddrs ? '\n참조: ' + st.d.ccAddrs : ''}\n제목: ${t.subject}\n\n${t.body}`);
    };
    $('amSend').onclick = send;
    st.ready = true;
  }

  const picked = () => [...document.querySelectorAll('#amBody .am-chk:checked')].map(c => c.value);
  function selInfo() {
    const n = picked().length;
    $('amSel').textContent = n ? `${n}명 고름 → ${n}통 보냄` : '보낼 사람을 고르세요';
    $('amSend').disabled = !n || st.busy || !st.d || !st.d.ruleReady || !st.d.smtpReady;
    const all = document.querySelectorAll('#amBody .am-chk:not(:disabled)');
    $('amAll').checked = all.length > 0 && [...all].every(c => c.checked);
  }

  async function load() {
    const { api, esc, fmtNum, fmtYm, toast } = SECLOG;
    $('amYm').value = toInput(st.ym);
    $('amBody').innerHTML = '<tr><td colspan="8" class="lr-r-empty">불러오는 중...</td></tr>';
    $('amWarn').classList.add('hidden');
    try {
      const d = st.d = await api(`/dlp-leak/ai-mail/preview?targetYm=${st.ym}`);
      const warn = [];
      if (!d.ruleReady) warn.push("'생성형 AI 위험도 상 알림' 규칙이 없음 → 22_dlp_ai_mail.sql 적용 필요");
      if (!d.smtpReady) warn.push('메일 서버 미설정 → DLP 관리 > 메일 알림 관리 > 메일 서버 설정에서 먼저 저장');
      if (!(d.allowedDomains || []).length) warn.push('회사 메일 도메인 미설정 → 본인 주소를 만들 수 없음 (메일 서버 설정에서 입력)');
      if (warn.length) { $('amWarn').innerHTML = warn.map(w => `<div><i class="fas fa-triangle-exclamation"></i> ${esc(w)}</div>`).join(''); $('amWarn').classList.remove('hidden'); }
      $('amInfo').innerHTML = `${esc(fmtYm(st.ym))} 06 상위 ${fmtNum(d.topCount)}명 중 위험도 <b class="rp-red">상</b> <b>${fmtNum(d.targets.length)}명</b>`
        + (d.ccAddrs ? ` · 참조 ${esc(d.ccAddrs)}` : '') + (d.allowedDomains?.length ? ` · 주소 = 아이디@${esc(d.allowedDomains[0])}` : '');
      $('amBody').innerHTML = d.targets.length ? d.targets.map((t, i) => `<tr class="${t.toAddr ? '' : 'kk-row-off'}">
          <td class="text-center"><input type="checkbox" class="form-check-input am-chk" value="${esc(t.userKey)}" ${t.toAddr ? 'checked' : 'disabled'} aria-label="${esc(t.userName)} 고르기"></td>
          <td>${esc(t.deptName || '-')}</td><td><b>${esc(t.userName || '-')}</b>${t.userId ? `<div class="lr-r-sub mono">${esc(t.userId)}</div>` : ''}</td>
          <td class="text-center">${fmtNum(t.count)}</td>
          <td class="am-why" title="${esc(t.riskReason || '')}">${esc(t.riskReason || '')}</td>
          <td>${t.toAddr ? esc(t.toAddr) : `<span class="rp-red">${esc(t.addrError || '주소 없음')}</span>`}</td>
          <td class="text-center">${t.sentCount ? `<span class="badge-st kk-mail-sent">보냄 ${t.sentCount}회</span><div class="lr-r-sub">${esc(fmtDt(t.lastSentAt))}</div>`
            : t.lastStatus === 'FAIL' ? '<span class="badge-st kk-mail-fail">실패</span>' : '<span class="lr-r-sub">아직 없음</span>'}</td>
          <td>${t.subject ? `<a href="#" class="am-view" data-i="${i}">미리보기</a>` : '-'}</td></tr>`).join('')
        : `<tr><td colspan="8" class="lr-r-empty">${esc(fmtYm(st.ym))} 06 상위 ${fmtNum(d.topCount)}명 중 위험도 '상'인 사람 없음</td></tr>`;
    } catch (e) {
      st.d = null;
      $('amBody').innerHTML = `<tr><td colspan="8" class="lr-r-empty">${esc(e.message)}</td></tr>`;
      toast(e.message, 'error');
    }
    selInfo();
  }

  async function send() {
    const { api, fmtYm, toast } = SECLOG;
    const keys = picked();
    if (!keys.length || st.busy) return;
    const names = st.d.targets.filter(t => keys.includes(t.userKey));
    const again = names.filter(t => t.sentCount > 0).length;
    if (!confirm(`${fmtYm(st.ym)} 위험도 '상' ${keys.length}명에게 본인 메일을 1통씩 보낼까?\n\n${names.map(t => `- ${t.deptName || '-'} ${t.userName} (${t.toAddr})`).join('\n')}`
      + (again ? `\n\n※ 이 중 ${again}명은 이 달에 이미 보낸 적 있음 (다시 보냄)` : ''))) return;
    st.busy = true; selInfo();
    $('amSend').innerHTML = '<i class="fas fa-spinner fa-spin"></i>보내는 중...';
    try {
      const r = await api('/dlp-leak/ai-mail/send', { method: 'POST', body: { targetYm: st.ym, userKeys: keys } });
      toast(r.result, /실패/.test(r.result) ? 'error' : 'success');
      if (st.onDone) st.onDone(r.result);
    } catch (e) { toast(e.message, 'error'); }
    finally {
      st.busy = false;
      $('amSend').innerHTML = '<i class="fas fa-paper-plane"></i>고른 사람에게 보내기';
      await load();
    }
  }

  window.SECLOG_AI_MAIL = {
    open({ ym, onDone } = {}) {
      init();
      st.ym = /^\d{6}$/.test(ym || '') ? ym : SECLOG.reviewYm();
      st.onDone = onDone || null;
      st.modal.show();
      load();
    },
  };
})();
