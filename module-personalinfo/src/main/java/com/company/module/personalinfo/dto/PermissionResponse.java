package com.company.module.personalinfo.dto;

import lombok.Builder;
import lombok.Getter;

/** 화면 버튼 노출 제어용 현재 사용자 권한 */
@Getter
@Builder(toBuilder = true)
public class PermissionResponse {

    private boolean canRead;
    private boolean canWrite;
    private boolean canDelete;
    private boolean canSendMail;
    /** PI 관리자 - 접근 기록·양식 관리·알림 실행 버튼 (공통코드 ROLE_PI_ADMIN 그룹 login_id) */
    private boolean canManageForms;
    /** 전체 부서 계약 조회 가능 (관리자) */
    private boolean allDepartments;
    /** 비관리자의 소속부서 (없으면 null → 볼 수 있는 계약 없음) */
    private String deptName;
}
