package com.company.module.personalinfo.service;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.ErrorCode;
import com.company.module.personalinfo.entity.PiContract;
import org.springframework.util.StringUtils;

import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * 현재 사용자가 볼 수 있는 계약 범위.
 *
 * <ul>
 *   <li>PI 관리자(공통코드 ROLE_PI_ADMIN 그룹에 login_id 등록): 전체 계약</li>
 *   <li>그 밖의 사용자: 계약의 <b>서비스구분</b>(pi_contract.DEPT_NAME 에 저장된 PI_SERVICE_LIST 코드)이
 *       본인 login_id 가 등록된 서비스 그룹(PI_LOGI 등)인 계약만</li>
 *   <li>어느 서비스 그룹에도 등록되지 않은 사용자: 볼 수 있는 계약 없음</li>
 * </ul>
 * 비교는 공백 제거·대소문자 무시. (필드명 deptName/deptKeys 는 DB 컬럼 DEPT_NAME 을 그대로 쓰기 때문에 유지)
 */
public record PiAccessScope(boolean all, String deptName, Set<String> deptKeys) {

    public static final PiAccessScope ALL = new PiAccessScope(true, null, Set.of());

    /** JPQL IN 절에 빈 목록을 넘기지 않기 위한 자리표시 값 (실제 부서명과 겹치지 않음) */
    private static final List<String> NO_MATCH = List.of("\u0000");

    /** 사용자에게 허용된 서비스구분 (label: 화면 표시용 이름, 쉼표 구분) */
    public static PiAccessScope services(List<com.company.module.personalinfo.dto.ServiceCodeResponse> codes) {
        java.util.LinkedHashSet<String> keys = new java.util.LinkedHashSet<>();
        List<String> names = new java.util.ArrayList<>();
        for (var c : codes) {
            if (!StringUtils.hasText(c.code())) continue;
            keys.add(key(c.code()));
            names.add(StringUtils.hasText(c.name()) ? c.name().trim() : c.code().trim());
        }
        return new PiAccessScope(false, names.isEmpty() ? null : String.join(", ", names), Set.copyOf(keys));
    }

    public static PiAccessScope none() {
        return new PiAccessScope(false, null, Set.of());
    }

    /** 부서명 비교 키: 공백 제거 + 소문자 (JPQL: lower(replace(deptName, ' ', ''))) */
    public static String key(String dept) {
        return dept == null ? "" : dept.replace(" ", "").toLowerCase(Locale.ROOT);
    }

    /** 비관리자이면서 소속부서가 있음 */
    public boolean hasDept() {
        return all || !deptKeys.isEmpty();
    }

    public boolean allows(PiContract c) {
        return c != null && (all || allowsDept(c.getDeptName()));
    }

    public boolean allowsDept(String dept) {
        return all || (StringUtils.hasText(dept) && deptKeys.contains(key(dept.trim())));
    }

    /** 검색 JPQL 파라미터: 부서 조건 사용 여부 (0/1) */
    public int deptOn() {
        return all ? 0 : 1;
    }

    /** 검색 JPQL 파라미터: 허용 부서 키 목록 (비어 있으면 자리표시 값) */
    public List<String> deptKeyList() {
        return deptKeys.isEmpty() ? NO_MATCH : List.copyOf(deptKeys);
    }

    /** 볼 수 없는 서비스구분 계약이면 403 */
    public void check(PiContract c) {
        if (!allows(c)) {
            throw new BusinessException(ErrorCode.ACCESS_DENIED, deptName == null
                    ? "등록된 서비스구분이 없어 계약을 볼 수 없습니다. 관리자에게 서비스 그룹(PI_LOGI 등)에 로그인 ID 등록을 요청하세요."
                    : "서비스구분(" + deptName + ") 계약만 볼 수 있습니다.");
        }
    }

    /**
     * 등록·수정 시 저장할 서비스구분 (비관리자).
     * 비우면 서비스가 하나일 때 그 서비스로 채우고, 허용되지 않은 서비스는 거부한다.
     * 관리자 값 검증(사용 중 코드인지)은 {@link PiContractService} 에서 한다.
     */
    public String deptForSave(String requested) {
        if (all) {
            return requested;
        }
        if (deptKeys.isEmpty()) {
            throw new BusinessException(ErrorCode.ACCESS_DENIED,
                    "등록된 서비스구분이 없어 계약을 등록·수정할 수 없습니다. 관리자에게 서비스 그룹(PI_LOGI 등)에 로그인 ID 등록을 요청하세요.");
        }
        if (!StringUtils.hasText(requested)) {
            if (deptKeys.size() == 1) {
                return deptKeys.iterator().next().toUpperCase(Locale.ROOT);
            }
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "서비스구분을 선택하세요.");
        }
        if (!allowsDept(requested)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE,
                    "서비스구분은 본인에게 등록된 서비스(" + deptName + ")만 선택할 수 있습니다.");
        }
        return requested.trim().toUpperCase(Locale.ROOT);
    }
}
