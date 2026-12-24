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

import java.time.LocalDateTime;

/**
 * DLP 관리 &gt; 메일 알림 관리 - 규칙별 대상 종류·조건 (24_dlp_mail_rule_cond.sql, 규칙 1개당 1행)
 * - 대상 종류는 만든 뒤 바꾸지 않음 (보낸 기록 기준이 달라지므로), 조건·받는 사람 방식만 수정
 */
@Entity
@Table(name = "sec_log_dlp_mail_rule_cond")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class SecLogDlpMailRuleCond {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "MAIL_RULE_COND_ID")
    private Long mailRuleCondId;

    @Column(name = "MAIL_RULE_ID", nullable = false, updatable = false)
    private Long mailRuleId;

    @Column(name = "TARGET_KIND", nullable = false, length = 30, updatable = false)
    private String targetKind;

    @Column(name = "TO_MODE", nullable = false, length = 10)
    private String toMode;

    @Column(name = "MIN_COUNT")
    private Integer minCount;

    @Column(name = "MIN_DAYS")
    private Integer minDays;

    @Column(name = "RISK_LEVELS", length = 20)
    private String riskLevels;

    @Column(name = "ACTION_FILTER", length = 200)
    private String actionFilter;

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
    private SecLogDlpMailRuleCond(Long mailRuleId, String targetKind, String toMode, Integer minCount, Integer minDays,
                                  String riskLevels, String actionFilter, Long createdBy) {
        this.mailRuleId = mailRuleId;
        this.targetKind = targetKind;
        this.toMode = toMode;
        this.minCount = minCount;
        this.minDays = minDays;
        this.riskLevels = riskLevels;
        this.actionFilter = actionFilter;
        this.createdBy = createdBy;
        this.deletedYn = "N";
    }

    @PrePersist
    protected void onCreate() {
        this.createdAt = SecLogTime.now();
        if (this.deletedYn == null) {
            this.deletedYn = "N";
        }
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = SecLogTime.now();
    }

    /** 조건·받는 사람 방식 수정 (대상 종류는 그대로) */
    public void change(String toMode, Integer minCount, Integer minDays, String riskLevels, String actionFilter, Long userId) {
        this.toMode = toMode;
        this.minCount = minCount;
        this.minDays = minDays;
        this.riskLevels = riskLevels;
        this.actionFilter = actionFilter;
        this.updatedBy = userId;
    }

    public void delete(Long userId) {
        this.deletedYn = "Y";
        this.deletedAt = SecLogTime.now();
        this.deletedBy = userId;
    }
}
