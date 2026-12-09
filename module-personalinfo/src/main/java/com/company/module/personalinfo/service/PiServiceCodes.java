package com.company.module.personalinfo.service;

import com.company.module.personalinfo.dto.ServiceCodeResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * 위수탁 서비스구분 (계약의 '서비스구분' = pi_contract.DEPT_NAME 에 코드로 저장).
 *
 * <ul>
 *   <li>선택 목록: 공통코드 그룹 {@code PI_SERVICE_LIST} 의 사용 중 상세코드 (예: PI_LOGI 물류 서비스)</li>
 *   <li>사용자별 서비스: 상세코드와 같은 이름의 코드 그룹(예: {@code PI_LOGI})의 상세코드 CODE 가 login_id 인 사용자.
 *       공통코드는 대문자로만 등록되므로 login_id 를 대문자로 바꿔 비교한다.</li>
 * </ul>
 * 공통코드 관리 화면에서 바꾸면 다음 요청부터 바로 반영된다.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class PiServiceCodes {

    public static final String GROUP = "PI_SERVICE_LIST";

    private static final String LIST_SQL = """
            SELECT d.CODE, d.CODE_NAME
              FROM code_detail d
              JOIN code_group g ON g.GROUP_ID = d.GROUP_ID
             WHERE g.GROUP_CODE = ? AND g.IS_ACTIVE = 1 AND d.IS_ACTIVE = 1
             ORDER BY d.SORT_ORDER, d.CODE
            """;

    private static final String USER_SQL = """
            SELECT d.CODE, d.CODE_NAME
              FROM code_detail d
              JOIN code_group g ON g.GROUP_ID = d.GROUP_ID
             WHERE g.GROUP_CODE = ? AND g.IS_ACTIVE = 1 AND d.IS_ACTIVE = 1
               AND EXISTS (SELECT 1
                             FROM code_group sg
                             JOIN code_detail sd ON sd.GROUP_ID = sg.GROUP_ID
                            WHERE sg.GROUP_CODE = d.CODE AND sg.IS_ACTIVE = 1 AND sd.IS_ACTIVE = 1
                              AND UPPER(TRIM(sd.CODE)) = ?)
             ORDER BY d.SORT_ORDER, d.CODE
            """;

    private final JdbcTemplate jdbc;

    /** 서비스구분 선택 목록 */
    public List<ServiceCodeResponse> list() {
        try {
            return jdbc.query(LIST_SQL, (rs, i) -> new ServiceCodeResponse(rs.getString(1), rs.getString(2)), GROUP);
        } catch (RuntimeException e) {
            log.warn("[personalinfo] 서비스구분 공통코드 조회 실패: {}", e.getMessage());
            return List.of();
        }
    }

    /** login_id 가 등록된 서비스구분 (대문자 비교) */
    public List<ServiceCodeResponse> codesOf(String loginId) {
        if (!StringUtils.hasText(loginId)) {
            return List.of();
        }
        try {
            return jdbc.query(USER_SQL, (rs, i) -> new ServiceCodeResponse(rs.getString(1), rs.getString(2)),
                    GROUP, loginId.trim().toUpperCase(Locale.ROOT));
        } catch (RuntimeException e) {
            log.warn("[personalinfo] 사용자 서비스구분 조회 실패 loginId={}: {}", loginId, e.getMessage());
            return List.of();
        }
    }

    /** 코드 → 이름 (목록에 없으면 저장값 그대로: 이전 담당부서명 등) */
    public Map<String, String> names() {
        Map<String, String> m = new LinkedHashMap<>();
        list().forEach(s -> m.put(s.code(), s.name()));
        return m;
    }

    public String label(String value) {
        return label(names(), value);
    }

    public static String label(Map<String, String> names, String value) {
        if (!StringUtils.hasText(value)) {
            return value;
        }
        String name = names.get(value.trim().toUpperCase(Locale.ROOT));
        return name != null ? name : value;
    }

    /** 사용 중인 서비스구분 코드면 대문자 코드, 아니면 null */
    public String normalize(String value) {
        if (!StringUtils.hasText(value)) {
            return null;
        }
        String code = value.trim().toUpperCase(Locale.ROOT);
        return names().containsKey(code) ? code : null;
    }
}
