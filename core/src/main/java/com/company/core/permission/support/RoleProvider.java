package com.company.core.permission.support;

import java.util.List;
import java.util.Map;

/**
 * 역할(Role) 목록 제공 인터페이스.
 * core 모듈은 공통코드(module-common)에 직접 의존하지 않고,
 * app 모듈에서 공통코드 기반 구현체를 주입받는다.
 */
public interface RoleProvider {

    /**
     * 활성 역할 코드 목록 (정렬순)
     * e.g. ["ROLE_ADMIN", "ROLE_MANAGER", "ROLE_USER"]
     */
    List<String> getActiveRoles();

    /**
     * 역할 코드 → 역할 이름 맵
     * e.g. {"ROLE_ADMIN":"관리자", "ROLE_MANAGER":"매니저", ...}
     */
    Map<String, String> getRoleNameMap();

    /**
     * 공통코드 명단으로 정해지는 역할 중 이 로그인 ID 가 속한 것 (예: KIMS 서울 → ["KIMS_PERM_SEOUL"]).
     * 사용자 관리에서 역할을 주지 않아도, 명단에 등록되면 접근 권한 표의 그 열에 체크한 메뉴가 보인다.
     */
    default List<String> getCodeMemberRoles(String loginId) {
        return List.of();
    }

    /** 공통코드 명단으로 정해지는 역할 코드 전체 (사용자가 직접 보낸 역할 목록에서 걸러내는 데 쓴다) */
    default List<String> getCodeMemberRoleCodes() {
        return List.of();
    }
}
