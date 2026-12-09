package com.company.module.personalinfo.service;

import com.company.module.personalinfo.dto.PermissionResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.stereotype.Component;

import java.util.Locale;

/**
 * 개인정보 위수탁 권한 판정 ({@code @PreAuthorize("@piAuth.isPiAdmin(authentication)")} 에서 사용).
 *
 * <p>PI 관리자 = 공통코드 그룹 {@code ROLE_PI_ADMIN}(활성)의 상세코드(활성) CODE 가
 * 로그인 사용자의 login_id 와 같은 사용자. 공통코드는 대문자로만 등록되므로 양쪽을 대문자로 바꿔 비교한다.
 * 등록·해제는 공통코드 관리 화면에서 하며 다음 요청부터 바로 반영된다(재로그인 불필요).</p>
 */
@Slf4j
@Component("piAuth")
@RequiredArgsConstructor
public class PiAuthorization {

    private static final String ADMIN_SQL = """
            SELECT COUNT(*)
              FROM code_detail d
              JOIN code_group g ON g.GROUP_ID = d.GROUP_ID
             WHERE g.GROUP_CODE = ?
               AND g.IS_ACTIVE = 1
               AND d.IS_ACTIVE = 1
               AND UPPER(TRIM(d.CODE)) = ?
            """;

    private final JdbcTemplate jdbc;

    /** PI 관리자 여부 (접근 기록·양식 관리·알림 실행·삭제·전체 부서 조회) */
    public boolean isPiAdmin(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated() || authentication.getName() == null) {
            return false;
        }
        String loginId = authentication.getName().trim().toUpperCase(Locale.ROOT);
        if (loginId.isEmpty()) {
            return false;
        }
        try {
            Integer n = jdbc.queryForObject(ADMIN_SQL, Integer.class, PiRoles.PI_ADMIN_GROUP, loginId);
            return n != null && n > 0;
        } catch (RuntimeException e) {
            log.warn("[personalinfo] PI 관리자 공통코드 조회 실패 loginId={}: {}", loginId, e.getMessage());
            return false;
        }
    }

    /** 메뉴 사용 권한 (ROLE_PI 또는 플랫폼 관리자) */
    public boolean hasMenuRole(Authentication authentication) {
        if (authentication == null) {
            return false;
        }
        return authentication.getAuthorities().stream().map(GrantedAuthority::getAuthority)
                .anyMatch(r -> PiRoles.PI.equals(r) || PiRoles.PLATFORM_ADMIN.equals(r));
    }

    /** 화면 버튼 노출용 권한 */
    public PermissionResponse permissionsOf(Authentication authentication) {
        boolean admin = isPiAdmin(authentication);
        boolean user = admin || hasMenuRole(authentication);
        return PermissionResponse.builder()
                .canRead(user)
                .canWrite(user)
                .canDelete(admin)
                .canSendMail(user)
                .canManageForms(admin)
                .build();
    }
}
