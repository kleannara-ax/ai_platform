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
    /** 퇴사 (같은 사람의 줄은 모두 같은 상태 - 사용 인원·메일 알림에서 제외) */
    public static final String STATUS_RETIRED = "퇴사";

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
                                   String applyStatus, String approvalDocNo, String reason, Long createdBy) {
        this.divisionName = divisionName;
        this.deptName = deptName;
        this.userName = userName;
        this.startDate = startDate;
        this.endDate = endDate;
        this.applyStatus = applyStatus == null ? STATUS_APPLY : applyStatus;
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

    /** 퇴사 줄인지 */
    public boolean isRetired() {
        return STATUS_RETIRED.equals(applyStatus);
    }

    /**
     * 신청 상태 변경 (신청중 / 퇴사) - 신청 기간 등 다른 값은 그대로
     * @return 바뀌었으면 true
     */
    public boolean changeStatus(String status, Long updatedBy) {
        if (status == null || status.equals(this.applyStatus)) {
            return false;
        }
        this.applyStatus = status;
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
