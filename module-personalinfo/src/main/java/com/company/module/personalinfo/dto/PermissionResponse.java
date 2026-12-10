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
    /** 전체 서비스구분 계약 조회 가능 (PI 관리자) */
    private boolean allDepartments;
    /** 비관리자에게 등록된 서비스구분 이름 (쉼표 구분, 없으면 null → 볼 수 있는 계약 없음) */
    private String deptName;
    /** 서비스구분 전체 목록 (공통코드 PI_SERVICE_LIST) - 선택 목록·코드명 표시용 */
    private java.util.List<ServiceCodeResponse> serviceCodes;
    /** login_id 가 담당자로 등록된 서비스구분 (계약 등록 시 자동 선택, 비어 있으면 등록 불가) */
    private java.util.List<ServiceCodeResponse> myServiceCodes;
}
