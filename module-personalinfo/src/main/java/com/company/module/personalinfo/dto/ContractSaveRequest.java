package com.company.module.personalinfo.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDate;

/**
 * 위수탁 계약 등록/수정 요청.
 * 항목은 "외부위탁 현황 리스트" 엑셀 컬럼을 기준으로 한다.
 */
@Getter
@Setter
public class ContractSaveRequest {

    private static final String YN = "^[YN]$";
    private static final String EMAILS = "^$|^[^@\\s,;]+@[^@\\s,;]+(\\s*[,;]\\s*[^@\\s,;]+@[^@\\s,;]+)*$";

    /** ISMS 범위 여부 (Y/N) */
    @Pattern(regexp = YN, message = "ISMS 범위 여부는 Y 또는 N 입니다.")
    private String ismsScopeYn = "Y";

    /** 수탁업체명 */
    @NotBlank(message = "수탁업체명은 필수입니다.")
    @Size(max = 200)
    private String vendorName;

    /** 계약명 (필수. 한 업체의 여러 계약 구분. 예: 본사 물류 위탁계약, 부산지사 물류 위탁계약) */
    @NotBlank(message = "계약명은 필수입니다.")
    @Size(max = 200)
    private String contractName;

    /** 관련 서비스 (예: 자사몰, 임직원몰, OMS) */
    @Size(max = 200)
    private String serviceName;

    /** 위탁업무 내용 */
    @NotBlank(message = "위탁업무 내용은 필수입니다.")
    @Size(max = 1000)
    private String entrustedTask;

    /** 당사 담당부서 */
    @Size(max = 100)
    private String deptName;

    /** 당사 계약 담당자 */
    @Size(max = 100)
    private String managerName;

    /** 당사 계약 담당자 이메일 (만료 알림 수신) */
    @Size(max = 200)
    @Pattern(regexp = EMAILS, message = "담당자 이메일 형식이 올바르지 않습니다.")
    private String managerEmail;

    /** 수탁사 담당자 */
    @Size(max = 100)
    private String vendorContactName;

    @Size(max = 200)
    @Pattern(regexp = EMAILS, message = "수탁사 담당자 이메일 형식이 올바르지 않습니다.")
    private String vendorContactEmail;

    @Size(max = 50)
    private String vendorContactPhone;

    /** 원계약 시작일 (필수) */
    @NotNull(message = "원계약 시작일은 필수입니다.")
    private LocalDate contractStartDate;

    /** 원계약 종료일 (필수, 만료 알림 기준) */
    @NotNull(message = "원계약 종료일은 필수입니다.")
    private LocalDate contractEndDate;

    /** 계약기간 비고 (예: 체결일로부터 1년, 이용약관) */
    @Size(max = 500)
    private String contractPeriodNote;

    /** 자동연장 여부 */
    @Pattern(regexp = YN)
    private String autoRenewYn = "N";

    /** 자동연장 비고 (예: 1개월 단위) */
    @Size(max = 200)
    private String autoRenewNote;

    /** 자동연장 기간 (개월, 기본 12 = 1년 단위, 1~120) */
    @Min(1)
    @Max(120)
    private Integer autoRenewPeriodMonths = 12;

    /** 정기 파기확인 대상 여부 (Y 면 주기마다 개인정보 파기 확인서를 받아 관리) */
    @Pattern(regexp = YN)
    private String periodicDestructionYn = "N";

    /** 정기 파기확인 주기 (MONTH 월 / QUARTER 분기 / HALF 반기) */
    @Pattern(regexp = "^$|^(MONTH|QUARTER|HALF)$", message = "정기 파기확인 주기는 MONTH, QUARTER, HALF 중 하나입니다.")
    private String periodicDestructionCycle = "QUARTER";

    /** 정기 파기확인 요청·독촉 메일 발송 여부 */
    @Pattern(regexp = YN)
    private String periodicDestructionMailYn = "Y";

    /** 개인정보처리 위탁 여부 (N 이면 계약서·파기 확인서·점검 이력·재위탁 동의서·정기 파기확인 면제) */
    @Pattern(regexp = YN)
    private String personalInfoYn = "Y";

    /** 개인정보처리 위탁계약서 작성 여부 */
    @Pattern(regexp = YN)
    private String contractDocYn = "N";

    /** 개인정보처리 위탁계약 체결일 */
    private LocalDate contractSignedDate;

    /** 재위탁 여부 */
    @Pattern(regexp = YN)
    private String subcontractYn = "N";

    /** 재위탁 업체명 */
    @Size(max = 500)
    private String subcontractorName;

    /** 재위탁 업무 */
    @Size(max = 1000)
    private String subcontractTask;

    /** 재위탁 동의서 작성 여부 */
    @Pattern(regexp = "^$|^[YN]$")
    private String subcontractConsentYn;

    /** 만료 알림 사용 여부 */
    @Pattern(regexp = YN)
    private String alertYn = "Y";

    /** 만료 N일 전부터 알림 */
    @Min(value = 1, message = "알림 기준일은 1일 이상입니다.")
    @Max(value = 365, message = "알림 기준일은 365일 이하입니다.")
    private Integer alertDaysBefore = 30;

    /** 추가 알림 수신자 (쉼표/세미콜론 구분) */
    @Size(max = 1000)
    @Pattern(regexp = EMAILS, message = "추가 수신자 이메일 형식이 올바르지 않습니다.")
    private String alertExtraEmails;

    @Size(max = 2000)
    private String remark;
}
