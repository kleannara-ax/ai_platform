package com.company.module.fire.nav.service;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;

/**
 * 길 안내 모델 편집 권한 — 2D 도면에서 설비를 등록·수정할 수 있는 사람과 같다.
 * 공통코드 FIRE_PERM 에 로그인 ID 가 등록돼 있어야 한다 (기타설비 OTHER_PERM 판정과 같은 방식).
 */
@Service("navPermissionService")
@RequiredArgsConstructor
public class NavPermissionService {

    private static final String FIRE_PERMISSION_GROUP = "FIRE_PERM";
    private static final String LEGACY_FIRE_ADMIN_CODE = "FIRE_ADMIN";

    private final JdbcTemplate jdbcTemplate;

    public boolean hasFireAdmin(Authentication authentication) {
        if (authentication == null || !authentication.isAuthenticated()) return false;
        String loginId = authentication.getName();
        if (loginId == null || loginId.isBlank()) return false;
        Integer matched = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM code_detail d JOIN code_group g ON g.GROUP_ID = d.GROUP_ID "
                        + "WHERE g.GROUP_CODE = ? AND LOWER(d.CODE) = LOWER(?) AND d.CODE <> ? "
                        + "AND COALESCE(g.IS_ACTIVE, 1) = 1 AND COALESCE(d.IS_ACTIVE, 1) = 1",
                Integer.class, FIRE_PERMISSION_GROUP, loginId.trim(), LEGACY_FIRE_ADMIN_CODE);
        return matched != null && matched > 0;
    }
}
