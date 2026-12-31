package com.company.module.personalinfo.dto;

import com.company.module.personalinfo.entity.ContractStatus;
import com.company.module.personalinfo.entity.PiContract;
import lombok.Builder;
import lombok.Getter;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** 계약 상세 (첨부파일, 점검 이력, 알림 이력 포함) */
@Getter
@Builder
public class ContractDetailResponse {

    private Long contractId;
    private String ismsScopeYn;
    private String vendorName;
    private String contractName;
    private String serviceName;
    private String entrustedTask;
    private String deptName;
    private String managerName;
    private String managerEmail;
    private String vendorContactName;
    private String vendorContactEmail;
    private String vendorContactPhone;
    private LocalDate contractStartDate;
    private LocalDate contractEndDate;
    private String contractPeriodNote;
    private String autoRenewYn;
    private String autoRenewNote;
    /** 자동연장 기간 (개월) */
    private Integer autoRenewPeriodMonths;
    /** 자동연장 중 — 만료 대상 아님 */
    private boolean autoRenewing;
    /** 기준일까지 자동연장된 횟수 */
    private int autoRenewCount;
    /** 현재 계약 종료일 (자동연장 반영) */
    private LocalDate currentEndDate;
    /** 정기 파기확인 대상 여부 (Y/N) */
    private String periodicDestructionYn;
    /** 정기 파기확인 주기 (MONTH / QUARTER / HALF) */
    private String periodicDestructionCycle;
    /** 정기 파기확인 주기 이름 (월 / 분기 / 반기) */
    private String periodicDestructionCycleLabel;
    /** 정기 파기확인 요청·독촉 메일 발송 여부 */
    private String periodicDestructionMailYn;
    /** 정기 파기확인 관리 시작일 (이 날 이후에 끝나는 기간부터 미수취 판정) */
    private LocalDate periodicDestructionFrom;
    /** 개인정보처리 위탁 여부 (Y/N) */
    private String personalInfoYn;
    private String contractDocYn;
    private LocalDate contractSignedDate;
    private String subcontractYn;
    private String subcontractorName;
    private String subcontractTask;
    private String subcontractConsentYn;
    private String alertYn;
    private Integer alertDaysBefore;
    private String alertExtraEmails;
    private String terminatedYn;
    private LocalDate terminatedDate;
    private String terminationReason;
    private Long lastInspectionId;
    private LocalDate lastInspectionDate;
    private String lastInspectionResult;
    private String lastInspectionResultLabel;
    private String remark;

    private String status;
    private String statusLabel;
    private Long daysLeft;

    private Long createdBy;
    private LocalDateTime createdAt;
    private Long updatedBy;
    private LocalDateTime updatedAt;

    /** 만료 서류 미수취 종료 사유 */
    private String expiryDocsNote;
    /** 미수취 만료 서류 독촉 메일 발송 여부 */
    private String expiryDocsRemindYn;
    /** 보안팀 확인 필요 상태 (만료 서류, 조치 지연, 재위탁 동의서, 파기 완료일) */
    private FollowUpResponse followUp;

    private List<ContractFileResponse> files;
    private List<InspectionResponse> inspections;
    private List<AlertLogResponse> alerts;

    public static ContractDetailResponse of(PiContract c, LocalDate today,
                                            List<ContractFileResponse> files,
                                            List<InspectionResponse> inspections,
                                            List<AlertLogResponse> alerts) {
        ContractStatus status = ContractStatus.of(c, today);
        return ContractDetailResponse.builder()
                .contractId(c.getContractId())
                .ismsScopeYn(c.getIsmsScopeYn())
                .vendorName(c.getVendorName())
                .contractName(c.getContractName())
                .serviceName(c.getServiceName())
                .entrustedTask(c.getEntrustedTask())
                .deptName(c.getDeptName())
                .managerName(c.getManagerName())
                .managerEmail(c.getManagerEmail())
                .vendorContactName(c.getVendorContactName())
                .vendorContactEmail(c.getVendorContactEmail())
                .vendorContactPhone(c.getVendorContactPhone())
                .contractStartDate(c.getContractStartDate())
                .contractEndDate(c.getContractEndDate())
                .contractPeriodNote(c.getContractPeriodNote())
                .autoRenewYn(c.getAutoRenewYn())
                .autoRenewNote(c.getAutoRenewNote())
                .autoRenewPeriodMonths(c.autoRenewMonths())
                .autoRenewing(c.isAutoRenewing())
                .autoRenewCount(c.autoRenewCount(today))
                .currentEndDate(c.getContractEndDate() == null ? null : c.currentEndDate(today))
                .periodicDestructionYn(c.getPeriodicDestructionYn())
                .periodicDestructionCycle(c.destructionCycle().name())
                .periodicDestructionCycleLabel(c.destructionCycle().getLabel())
                .periodicDestructionMailYn(c.getPeriodicDestructionMailYn())
                .periodicDestructionFrom(c.getPeriodicDestructionFrom())
                .personalInfoYn(c.getPersonalInfoYn())
                .contractDocYn(c.getContractDocYn())
                .contractSignedDate(c.getContractSignedDate())
                .subcontractYn(c.getSubcontractYn())
                .subcontractorName(c.getSubcontractorName())
                .subcontractTask(c.getSubcontractTask())
                .subcontractConsentYn(c.getSubcontractConsentYn())
                .alertYn(c.getAlertYn())
                .alertDaysBefore(c.getAlertDaysBefore())
                .alertExtraEmails(c.getAlertExtraEmails())
                .terminatedYn(c.getTerminatedYn())
                .terminatedDate(c.getTerminatedDate())
                .terminationReason(c.getTerminationReason())
                .expiryDocsNote(c.getExpiryDocsNote())
                .expiryDocsRemindYn(c.getExpiryDocsRemindYn())
                .lastInspectionId(c.getLastInspectionId())
                .lastInspectionDate(c.getLastInspectionDate())
                .lastInspectionResult(c.getLastInspectionResult())
                .lastInspectionResultLabel(ContractSummaryResponse.resultLabel(c.getLastInspectionResult()))
                .remark(c.getRemark())
                .status(status.name())
                .statusLabel(status.getLabel())
                .daysLeft(ContractSummaryResponse.daysLeft(c, today))
                .createdBy(c.getCreatedBy())
                .createdAt(c.getCreatedAt())
                .updatedBy(c.getUpdatedBy())
                .updatedAt(c.getUpdatedAt())
                .files(files)
                .inspections(inspections)
                .alerts(alerts)
                .build();
    }

    public ContractDetailResponse withFollowUp(FollowUpResponse f) {
        this.followUp = f;
        return this;
    }
}
