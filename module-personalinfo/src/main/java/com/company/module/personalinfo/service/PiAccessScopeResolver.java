package com.company.module.personalinfo.service;

import com.company.module.personalinfo.entity.PiContract;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/**
 * 로그인 사용자의 계약 조회 범위({@link PiAccessScope})를 정한다.
 *
 * <p>PI 관리자는 전체. 그 밖의 사용자는 login_id(대문자)가 등록된 서비스 그룹(PI_SERVICE_LIST 의 코드와 같은 코드 그룹)의
 * 계약만 본다({@link PiServiceCodes}). 사용자 관리의 부서는 더 이상 쓰지 않는다.</p>
 *
 * <p>인증 정보가 없는 호출(만료 알림 스케줄러 등 시스템 작업)은 전체 범위로 본다.
 * 화면 API 는 모두 {@code @PreAuthorize} 로 로그인 사용자만 들어온다.</p>
 */
@Component
@RequiredArgsConstructor
public class PiAccessScopeResolver {

    private final PiAuthorization piAuth;
    private final PiServiceCodes serviceCodes;

    public PiAccessScope current() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            return PiAccessScope.ALL;
        }
        // PI 관리자(공통코드 ROLE_PI_ADMIN 그룹에 login_id 등록)는 전체 계약
        if (piAuth.isPiAdmin(auth)) {
            return PiAccessScope.ALL;
        }
        return PiAccessScope.services(serviceCodes.codesOf(auth.getName()));
    }

    /** 로그인 사용자(login_id 대문자)가 담당자로 등록된 서비스구분 — 관리자도 같은 기준 (계약 등록 시 서비스구분 결정) */
    public java.util.List<com.company.module.personalinfo.dto.ServiceCodeResponse> myServiceCodes() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            return java.util.List.of();
        }
        return serviceCodes.codesOf(auth.getName());
    }

    /** 현재 사용자가 이 계약을 볼 수 있는지 확인 (아니면 403) */
    public PiContract check(PiContract c) {
        current().check(c);
        return c;
    }
}
