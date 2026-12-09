package com.company.module.personalinfo.service;

/**
 * 개인정보 위수탁 모듈 권한 기준.
 *
 * <table>
 *   <tr><th>구분</th><th>등록 위치</th><th>할 수 있는 일</th></tr>
 *   <tr><td>메뉴 사용자</td><td>공통코드 사용자역할(ROLE) 그룹의 {@code ROLE_PI} 를 사용자에게 부여
 *       (플랫폼 {@code ROLE_ADMIN} 도 포함)</td>
 *       <td>메뉴 접근, 소속부서 계약 조회·등록·수정·업로드·메일 발송</td></tr>
 *   <tr><td>PI 관리자</td><td>공통코드 그룹 {@code ROLE_PI_ADMIN} 의 상세코드(CODE)에 login_id(대문자) 등록</td>
 *       <td>위 권한 + 접근 기록, 양식 관리, 알림 실행, 삭제, 전체 부서 계약 조회</td></tr>
 * </table>
 *
 * <p>공통코드는 대문자로만 등록되므로 login_id 는 대문자로 바꿔 비교한다({@link PiAuthorization}).</p>
 */
public final class PiRoles {

    public static final String PLATFORM_ADMIN = "ROLE_ADMIN";
    /** 메뉴 접근 역할 (공통코드 ROLE 그룹) */
    public static final String PI = "ROLE_PI";
    /** PI 관리자 login_id 를 등록하는 공통코드 그룹 코드 */
    public static final String PI_ADMIN_GROUP = "ROLE_PI_ADMIN";

    /** 조회 권한 */
    public static final String CAN_READ = "hasAnyAuthority('ROLE_ADMIN','ROLE_PI') or @piAuth.isPiAdmin(authentication)";
    /** 등록/수정 권한 */
    public static final String CAN_WRITE = "hasAnyAuthority('ROLE_ADMIN','ROLE_PI') or @piAuth.isPiAdmin(authentication)";
    /** PI 관리자 (공통코드 ROLE_PI_ADMIN 그룹에 login_id 등록된 사용자) */
    public static final String CAN_ADMIN = "@piAuth.isPiAdmin(authentication)";
    /** 양식 관리·접근 기록 = PI 관리자 */
    public static final String CAN_MANAGE_FORMS = CAN_ADMIN;
    /** 삭제·알림 실행 = PI 관리자 */
    public static final String CAN_DELETE = CAN_ADMIN;

    private PiRoles() {
    }
}
