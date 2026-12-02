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
 * DLP 관리 &gt; 메일 알림 관리 - '생성형 AI 위험도 상 알림' 보낸 기록 (수동 발송, 보낼 때마다 1행)
 */
@Entity
@Table(name = "sec_log_dlp_ai_mail_log")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class SecLogDlpAiMailLog {

    public static final String SENT = "SENT";
    public static final String FAIL = "FAIL";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "AI_MAIL_LOG_ID")
    private Long aiMailLogId;

    @Column(name = "MAIL_RULE_ID", nullable = false, updatable = false)
    private Long mailRuleId;

    @Column(name = "TARGET_YM", nullable = false, length = 6, updatable = false)
    private String targetYm;

    @Column(name = "USER_KEY", nullable = false, length = 200, updatable = false)
    private String userKey;

    @Column(name = "USER_ID", length = 200)
    private String userId;

    @Column(name = "DEPT_NAME", length = 200)
    private String deptName;

    @Column(name = "USER_NAME", length = 200)
    private String userName;

    @Column(name = "RISK", nullable = false, length = 5)
    private String risk;

    @Column(name = "TO_ADDR", nullable = false, length = 300)
    private String toAddr;

    @Column(name = "CC_ADDRS", length = 1000)
    private String ccAddrs;

    @Column(name = "SUBJECT", nullable = false, length = 500)
    private String subject;

    @Column(name = "BODY", nullable = false, length = 4000)
    private String body;

    @Column(name = "SEND_STATUS", nullable = false, length = 10)
    private String sendStatus;

    @Column(name = "TRY_AT", nullable = false)
    private LocalDateTime tryAt;

    @Column(name = "ERROR_MESSAGE", length = 1000)
    private String errorMessage;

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

    /** error == null 이면 보냄(SENT), 아니면 실패(FAIL) */
    @Builder
    private SecLogDlpAiMailLog(Long mailRuleId, String targetYm, String userKey, String userId, String deptName, String userName,
                               String risk, String toAddr, String ccAddrs, String subject, String body, String error, Long createdBy) {
        this.mailRuleId = mailRuleId;
        this.targetYm = targetYm;
        this.userKey = userKey;
        this.userId = userId;
        this.deptName = deptName;
        this.userName = userName;
        this.risk = risk;
        this.toAddr = toAddr;
        this.ccAddrs = ccAddrs;
        this.subject = subject;
        this.body = body;
        this.sendStatus = error == null ? SENT : FAIL;
        this.errorMessage = error;
        this.tryAt = SecLogTime.now();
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
}
