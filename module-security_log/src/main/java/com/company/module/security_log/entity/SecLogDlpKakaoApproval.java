package com.company.module.security_log.entity;

import com.company.module.security_log.support.SecLogTime;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * DLP 모니터링 - PC 카카오톡 사용 승인 대장 (전자결재 승인 건, 기존 엑셀 대장 대체)
 * - 상태(사용 중·만료·시작 전)·최신여부는 저장하지 않고 날짜로 계산
 */
@Entity
@Table(name = "sec_log_dlp_kakao_approval")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class SecLogDlpKakaoApproval {

    public static final String STATUS_APPLY = "신청중";
    /** 퇴사 처리: 신청 종료일 = 퇴사일 (퇴사일까지는 유효, 원래 종료일은 남지 않음) */
    public static final String STATUS_RETIRED = "퇴사";
    /** 퇴사 처리: 퇴사일보다 늦게 시작하는 건 (기간은 그대로 두고 무효 처리 - 보고서·메일·사용 인원에서 제외) */
    public static final String STATUS_RETIRED_UNSTARTED = "퇴사(시작 전)";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "KAKAO_APPROVAL_ID")
    private Long kakaoApprovalId;

    @Column(name = "DIVISION_NAME", length = 200)
    private String divisionName;

    @Column(name = "DEPT_NAME", nullable = false, length = 200)
    private String deptName;

    @Column(name = "USER_NAME", nullable = false, length = 200)
    private String userName;

    @Column(name = "START_DATE", nullable = false)
    private LocalDate startDate;

    @Column(name = "END_DATE", nullable = false)
    private LocalDate endDate;

    @Column(name = "APPLY_STATUS", nullable = false, length = 20)
    private String applyStatus;

    @Column(name = "APPROVAL_DOC_NO", length = 100)
    private String approvalDocNo;

    @Column(name = "REASON", length = 500)
    private String reason;

    @Column(name = "CREATED_AT", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "CREATED_BY", updatable = false)
    private Long createdBy;

    @Column(name = "UPDATED_AT")
    private LocalDateTime updatedAt;

    @Column(name = "UPDATED_BY")
    private Long updatedBy;

    @Column(name = "DELETED_YN", nullable = false, length = 1)
    private String deletedYn;

    @Column(name = "DELETED_AT")
    private LocalDateTime deletedAt;

    @Column(name = "DELETED_BY")
    private Long deletedBy;

    @Builder
    private SecLogDlpKakaoApproval(String divisionName, String deptName, String userName, LocalDate startDate, LocalDate endDate,
                                   String approvalDocNo, String reason, Long createdBy) {
        this.divisionName = divisionName;
        this.deptName = deptName;
        this.userName = userName;
        this.startDate = startDate;
        this.endDate = endDate;
        this.applyStatus = STATUS_APPLY;
        this.approvalDocNo = approvalDocNo;
        this.reason = reason;
        this.createdBy = createdBy;
        this.deletedYn = "N";
    }

    @PrePersist
    protected void onCreate() {
        this.createdAt = SecLogTime.now();
        if (this.deletedYn == null) {
            this.deletedYn = "N";
        }
        if (this.applyStatus == null) {
            this.applyStatus = STATUS_APPLY;
        }
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = SecLogTime.now();
    }

    public void update(String divisionName, String deptName, String userName, LocalDate startDate, LocalDate endDate,
                       String approvalDocNo, String reason, Long updatedBy) {
        this.divisionName = divisionName;
        this.deptName = deptName;
        this.userName = userName;
        this.startDate = startDate;
        this.endDate = endDate;
        this.approvalDocNo = approvalDocNo;
        this.reason = reason;
        this.updatedBy = updatedBy;
        this.updatedAt = SecLogTime.now();
    }

    /** 사업부·부서 관리에서 이름을 바꿨을 때 대장의 사업부·부서 이름만 함께 바꿈 */
    public void renameOrg(String divisionName, String deptName, Long updatedBy) {
        this.divisionName = divisionName;
        this.deptName = deptName;
        this.updatedBy = updatedBy;
        this.updatedAt = SecLogTime.now();
    }

    /** 퇴사 건인지 (퇴사 / 퇴사(시작 전)) */
    public boolean isRetired() {
        return STATUS_RETIRED.equals(applyStatus) || STATUS_RETIRED_UNSTARTED.equals(applyStatus);
    }

    /**
     * 퇴사 처리 (같은 사람의 줄마다 호출)
     * - 퇴사일보다 늦게 시작 → '퇴사(시작 전)' (기간 그대로, 무효)
     * - 퇴사일에 기간 안 → 신청 종료일 = 퇴사일, '퇴사'
     * - 퇴사일 전에 이미 끝남 → 바꾸지 않음
     * @return 바뀌었으면 true
     */
    public boolean retire(LocalDate retireDate, Long updatedBy) {
        if (startDate.isAfter(retireDate)) {
            this.applyStatus = STATUS_RETIRED_UNSTARTED;
        } else if (!endDate.isBefore(retireDate)) {
            this.endDate = retireDate;
            this.applyStatus = STATUS_RETIRED;
        } else {
            return false;
        }
        this.updatedBy = updatedBy;
        this.updatedAt = SecLogTime.now();
        return true;
    }

    /** 퇴사 취소 (신청 상태만 '신청중'으로 - 퇴사일로 바꾼 신청 종료일은 그대로) */
    public boolean unretire(Long updatedBy) {
        if (!isRetired()) {
            return false;
        }
        this.applyStatus = STATUS_APPLY;
        this.updatedBy = updatedBy;
        this.updatedAt = SecLogTime.now();
        return true;
    }

    public void delete(Long deletedBy) {
        this.deletedYn = "Y";
        this.deletedAt = SecLogTime.now();
        this.deletedBy = deletedBy;
    }
}
