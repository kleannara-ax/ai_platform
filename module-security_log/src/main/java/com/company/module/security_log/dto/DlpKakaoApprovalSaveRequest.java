package com.company.module.security_log.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDate;

/** 카카오톡 사용 승인 대장 등록·수정 (등록 = 신청중, 수정 때 신청중 / 퇴사 선택) */
@Getter
@Setter
public class DlpKakaoApprovalSaveRequest {

    @Size(max = 200, message = "사업부는 200자까지 입력할 수 있습니다.")
    private String divisionName;

    @NotBlank(message = "부서를 입력해 주세요.")
    @Size(max = 200, message = "부서는 200자까지 입력할 수 있습니다.")
    private String deptName;

    @NotBlank(message = "이름을 입력해 주세요.")
    @Size(max = 200, message = "이름은 200자까지 입력할 수 있습니다.")
    private String userName;

    @NotNull(message = "신청 시작일을 입력해 주세요.")
    private LocalDate startDate;

    @NotNull(message = "신청 종료일을 입력해 주세요.")
    private LocalDate endDate;

    @Size(max = 100, message = "전자결재 문서번호는 100자까지 입력할 수 있습니다.")
    private String approvalDocNo;

    @Size(max = 500, message = "사유는 500자까지 입력할 수 있습니다.")
    private String reason;

    /** 신청 상태 (수정 때만 사용: 신청중 / 퇴사 - 바꾸면 같은 사람(부서+이름)의 줄 모두 같은 상태로, 비우면 그대로, 등록은 항상 신청중) */
    @Pattern(regexp = "^(신청중|퇴사)$", message = "신청 상태는 신청중 또는 퇴사입니다.")
    private String applyStatus;

    /**
     * [등록] 때만: true = 같은 사람의 기존 승인 기간과 겹치면 시작일을 기존 종료일 다음 날로 맞춰 등록
     * (화면 확인 창에서 [확인]을 누른 경우, 신청서 원래 시작일은 사유에 남김)
     */
    private Boolean adjustStart;
}
