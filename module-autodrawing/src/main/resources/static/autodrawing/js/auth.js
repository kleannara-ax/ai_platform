/* ============================================================
   auth.js — 플랫폼 로그인 정보 사용 (모듈 자체 로그인 없음)

   - 로그인/로그아웃/사용자 관리는 플랫폼 core 가 담당한다.
   - 플랫폼이 로그인 시 localStorage('fireweb_user') 에 저장한 JWT 를 읽어
     모듈 API 호출 시 Authorization: Bearer {token} 헤더로 붙인다.
     (module-cckb 와 같은 방식)
   - 하위호환: 예전 방식 키(ad_jwt_token)가 있으면 그것도 사용한다.
   ============================================================ */

const Auth = (() => {
  const PLATFORM_KEY = 'fireweb_user';
  const LEGACY_TOKEN_KEY = 'ad_jwt_token';
  let _currentUser = null;

  function _platformSession() {
    try { return JSON.parse(localStorage.getItem(PLATFORM_KEY) || '{}') || {}; }
    catch (e) { return {}; }
  }

  function _getToken() {
    return _platformSession().token || localStorage.getItem(LEGACY_TOKEN_KEY) || '';
  }

  /** JWT 를 붙인 fetch */
  function authFetch(url, options = {}) {
    const token = _getToken();
    const opts = Object.assign({}, options);
    opts.headers = Object.assign({}, options.headers || {});
    if (token) opts.headers['Authorization'] = `Bearer ${token}`;
    return fetch(url, opts);
  }

  /** 세션 확인 — 플랫폼 core /api/auth/me */
  async function checkSession() {
    if (!_getToken()) return null;
    try {
      const res = await authFetch('/api/auth/me');
      const data = await res.json();
      if (data.success && data.data) {
        const roles = data.data.roles || (data.data.role ? [data.data.role] : []);
        _currentUser = {
          id: data.data.loginId || data.data.userId,
          userId: data.data.userId,
          name: data.data.userName || data.data.loginId,
          roles: roles,
          teamId: 'default',
        };
        return _currentUser;
      }
    } catch (e) { /* ignore */ }
    _currentUser = null;
    return null;
  }

  function currentUser() { return _currentUser; }

  return { checkSession, currentUser, authFetch };
})();
