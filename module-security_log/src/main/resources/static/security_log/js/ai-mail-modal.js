/**
 * 생성형 AI 위험도 '상' 알림 메일 보내기 창 (공통) — 보고서 06 · DLP 관리 > 메일 알림 관리에서 같은 창을 띄운다.
 * 사용: SECLOG_AI_MAIL.open({ ym: '202610', onDone: (result) => {...} })
 * - 관리자(ADMIN)만 사용, 서버도 같은 권한으로 막음
 * - 대상 = 고른 달 보고서 06 상위 10명 중 보안 위험도 '상' (직접 지정 값 우선, 없으면 자동 제안)
 * - 받는 사람 = 본인 1명당 1통 · 칸에 직접 입력 가능 (처음 값 = 저장된 주소 → 아이디@회사 메일 도메인), 보내면 사람별로 저장
 * - 저장된 주소는 칸 아래 [저장 주소 지우기]로 지움 (그 사람 칸만 자동 주소 / 빈 칸으로, 다른 사람이 입력 중인 값은 그대로)
 * - 회사 메일 도메인 주소만 (형식·도메인을 입력할 때 바로 검사, 서버도 한 번 더 검사), 자동 발송 없음, 다시 보내기 가능
 * - 필요: bootstrap.bundle.js, js/seclog.js
 */
(() => {
  const st = { modal: null, ym: null, d: null, onDone: null, ready: false, busy: false };
  const $ = (id) => document.getElementById(id);
  const toInput = (ym) => ym.slice(0, 4) + '-' + ym.slice(4);
  const fmtDt = (v) => v ? String(v).replace('T', ' ').slice(0, 16) : '';
  const EMAIL = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/;
  // 받는 사람 주소 검사 - 안 되면 이유, 되면 null (서버와 같은 기준: 형식 + 회사 메일 도메인)
  const addrErr = (v) => {
    const a = (v || '').trim(), doms = (st.d && st.d.allowedDomains) || [];
    if (!a) return '주소를 입력하세요';
    if (a.length > 200 || !EMAIL.test(a)) return '메일 주소 형식이 아님';
    if (!doms.length) return '회사 메일 도메인 미설정 (메일 서버 설정에서 입력)';
    if (!doms.includes(a.slice(a.lastIndexOf('@') + 1).toLowerCase())) return `회사 메일(@${doms.join(', @')})만 가능`;
    return null;
  };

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
          <li>받는 사람 = <b>본인 1명당 1통</b> · 칸에 <b>직접 입력·수정 가능</b> (처음 값 = 저장된 주소, 없으면 아이디@회사 메일 도메인) · <b>회사 메일만</b> 가능, 형식·도메인이 틀리면 빨간 글씨로 알리고 보내지 않음</li>
          <li>직접 고친 주소는 <b>보낼 때 사람별로 저장</b> → 다음 달 창에 자동으로 채움 · 지우려면 칸 아래 <b>[저장 주소 지우기]</b> (자동 주소로 다시 고쳐 보내도 지워짐) · 오타가 나면 다른 사람에게 갈 수 있으니 확인 창에서 주소를 꼭 확인</li>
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
    // 주소를 고치면 바로 검사: 틀리면 빨간 이유 + 고르기 해제·잠금, 맞으면 다시 고를 수 있게
    $('amBody').oninput = (e) => {
      const inp = e.target.closest('.am-addr'); if (!inp) return;
      const tr = inp.closest('tr'), chk = tr.querySelector('.am-chk'), err = addrErr(inp.value);
      const wasOff = chk.disabled;
      tr.querySelector('.am-addr-err').textContent = err || '';
      inp.classList.toggle('is-invalid', !!err);
      tr.classList.toggle('kk-row-off', !!err);
      chk.disabled = !!err;
      if (err) chk.checked = false; else if (wasOff) chk.checked = true;
      const t = st.d.targets[+inp.dataset.i];
      tr.querySelector('.am-addr-note').textContent = addrNote(t, inp.value.trim());
      selInfo();
    };
    $('amBody').onclick = (e) => {
      const a = e.target.closest('.am-view'); if (!a) return;
      e.preventDefault();
      const t = st.d.targets[+a.dataset.i];
      const to = document.querySelector(`#amBody .am-addr[data-i="${a.dataset.i}"]`)?.value.trim();
      alert(`받는 사람: ${to || '(주소 없음)'}${st.d.ccAddrs ? '\n참조: ' + st.d.ccAddrs : ''}\n제목: ${t.subject}\n\n${t.body}`);
    };
    $('amSend').onclick = send;
    // 저장 주소 지우기: 확인 → 서버에서 지움 → 그 사람 칸만 자동 주소(없으면 빈 칸)로 바꾸고 다시 검사
    $('amBody').addEventListener('click', async (e) => {
      const b = e.target.closest('.am-addr-del'); if (!b) return;
      const { api, toast, josa } = SECLOG;
      const t = st.d.targets[+b.dataset.i];
      if (!confirm(`'${t.userName}'의 저장된 주소(${t.toAddr || '-'})를 지울까요?\n\n지우면 ${t.autoAddr ? `자동 주소(${t.autoAddr})로 돌아갑니다.` : '빈 칸이 됩니다. (아이디가 없어 자동 주소를 만들 수 없습니다)'}\n보낸 기록은 그대로 남습니다.`)) return;
      b.disabled = true;
      try {
        await api(`/dlp-leak/ai-mail/addr?userKey=${encodeURIComponent(t.userKey)}`, { method: 'DELETE' });
        t.savedAddr = false; t.toAddr = t.autoAddr || null; t.addrError = t.autoError || null;
        const inp = b.closest('td').querySelector('.am-addr');
        inp.value = t.autoAddr || '';
        b.remove();
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        if (!inp.value) b.closest('tr')?.querySelector('.am-addr-err')?.replaceChildren();
        toast(`'${t.userName}'의 저장된 주소를 지웠습니다.`);
      } catch (err) { toast(err.message, 'error'); b.disabled = false; }
    });
    st.ready = true;
  }

  const picked = () => [...document.querySelectorAll('#amBody .am-chk:checked')].map(c => c.value);
  // 고른 사람의 지금 입력한 주소 (사용자 키 → 주소)
  const typedAddrs = () => {
    const m = {};
    document.querySelectorAll('#amBody .am-addr').forEach(i => { m[st.d.targets[+i.dataset.i].userKey] = i.value.trim(); });
    return m;
  };
  // 주소 칸 아래 작은 안내: 저장된 주소 / 자동 주소 / 직접 입력 (저장 예정)
  const addrNote = (t, v) => {
    if (t.autoAddr && v.toLowerCase() === t.autoAddr.toLowerCase()) return '자동 (아이디@회사 메일)';
    if (t.savedAddr && v === t.toAddr) return `저장된 주소${t.autoAddr ? ' · 자동 ' + t.autoAddr : ''}`;
    if (v) return `직접 입력 → 보내면 저장${t.autoAddr ? ' · 자동 ' + t.autoAddr : ''}`;
    return t.addrError ? `자동 주소 없음: ${t.addrError}` : '';
  };
  function selInfo() {
    const n = picked().length;
    $('amSel').textContent = n ? `${n}명 고름 → ${n}통 보냄` : '보낼 사람을 고르세요';
    $('amSend').disabled = !n || st.busy || !st.d || !st.d.ruleReady || !st.d.ruleOn || !st.d.smtpReady;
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
      else if (!d.ruleOn) warn.push("'" + (d.ruleName || '생성형 AI 위험도 상 알림') + "' 규칙이 꺼져 있음 → DLP 관리 > 메일 알림 관리에서 켠 뒤 보낼 수 있음");
      if (!d.smtpReady) warn.push('메일 서버 미설정 → DLP 관리 > 메일 알림 관리 > 메일 서버 설정에서 먼저 저장');
      if (!(d.allowedDomains || []).length) warn.push('회사 메일 도메인 미설정 → 본인 주소를 만들 수 없음 (메일 서버 설정에서 입력)');
      if (warn.length) { $('amWarn').innerHTML = warn.map(w => `<div><i class="fas fa-triangle-exclamation"></i> ${esc(w)}</div>`).join(''); $('amWarn').classList.remove('hidden'); }
      $('amInfo').innerHTML = `${esc(fmtYm(st.ym))} 06 상위 ${fmtNum(d.topCount)}명 중 위험도 <b class="rp-red">상</b> <b>${fmtNum(d.targets.length)}명</b>`
        + (d.ccAddrs ? ` · 참조 ${esc(d.ccAddrs)}` : '') + (d.allowedDomains?.length ? ` · 주소 = 아이디@${esc(d.allowedDomains[0])}` : '');
      $('amBody').innerHTML = d.targets.length ? d.targets.map((t, i) => { const v = t.toAddr || '', err = addrErr(v); return `<tr class="${err ? 'kk-row-off' : ''}">
          <td class="text-center"><input type="checkbox" class="form-check-input am-chk" value="${esc(t.userKey)}" ${err ? 'disabled' : 'checked'} aria-label="${esc(t.userName)} 고르기"></td>
          <td>${esc(t.deptName || '-')}</td><td><b>${esc(t.userName || '-')}</b>${t.userId ? `<div class="lr-r-sub mono">${esc(t.userId)}</div>` : ''}</td>
          <td class="text-center">${fmtNum(t.count)}</td>
          <td class="am-why" title="${esc(t.riskReason || '')}">${esc(t.riskReason || '')}</td>
          <td class="am-addr-cell"><input type="email" class="form-control form-control-sm am-addr ${err ? 'is-invalid' : ''}" data-i="${i}" value="${esc(v)}" maxlength="200" placeholder="이름@${esc((d.allowedDomains || [])[0] || '회사도메인')}" aria-label="${esc(t.userName)} 받는 사람 주소">
            <div class="am-addr-err rp-red">${v ? esc(err || '') : ''}</div><div class="lr-r-sub am-addr-note">${esc(addrNote(t, v))}</div>${t.savedAddr ? `<button type="button" class="am-addr-del" data-i="${i}"><i class="fas fa-eraser"></i>저장 주소 지우기</button>` : ''}</td>
          <td class="text-center">${t.sentCount ? `<span class="badge-st kk-mail-sent">보냄 ${t.sentCount}회</span><div class="lr-r-sub">${esc(fmtDt(t.lastSentAt))}</div>`
            : t.lastStatus === 'FAIL' ? '<span class="badge-st kk-mail-fail">실패</span>' : '<span class="lr-r-sub">아직 없음</span>'}</td>
          <td>${t.subject ? `<a href="#" class="am-view" data-i="${i}">미리보기</a>` : '-'}</td></tr>`; }).join('')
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
    const addrs = typedAddrs();
    const bad = keys.filter(k => addrErr(addrs[k]));
    if (bad.length) { toast('받는 사람 주소를 확인해 주세요.', 'error'); return; }
    const names = st.d.targets.filter(t => keys.includes(t.userKey));
    const changed = names.filter(t => addrs[t.userKey] !== (t.toAddr || '') || (!t.savedAddr && addrs[t.userKey].toLowerCase() !== (t.autoAddr || '').toLowerCase())).length;
    const again = names.filter(t => t.sentCount > 0).length;
    if (!confirm(`${fmtYm(st.ym)} 위험도 '상' ${keys.length}명에게 본인 메일을 1통씩 보낼까요?\n\n${names.map(t => `- ${t.deptName || '-'} ${t.userName} → ${addrs[t.userKey]}`).join('\n')}`
      + (changed ? `\n\n※ 직접 입력한 주소 ${changed}명은 사람별로 저장되어 다음에도 쓰입니다. (오타가 없는지 확인해 주세요)` : '')
      + (again ? `\n\n※ 이 중 ${again}명은 이 달에 이미 보낸 적이 있습니다. (다시 보냅니다)` : ''))) return;
    st.busy = true; selInfo();
    $('amSend').innerHTML = '<i class="fas fa-spinner fa-spin"></i>보내는 중...';
    try {
      const r = await api('/dlp-leak/ai-mail/send', { method: 'POST', body: { targetYm: st.ym, userKeys: keys, toAddrs: Object.fromEntries(keys.map(k => [k, addrs[k]])) } });
      toast(`메일 보내기를 마쳤습니다. (${r.result})`, /실패/.test(r.result) ? 'error' : 'success');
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
