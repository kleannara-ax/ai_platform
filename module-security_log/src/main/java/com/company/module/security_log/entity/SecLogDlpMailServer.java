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
 * DLP 관리 &gt; 메일 알림 관리 &gt; 메일 서버 설정 (1행, CONFIG_KEY = DEFAULT)
 * - 관리자가 화면에서 등록·변경, 비밀번호는 암호화한 값만 저장
 */
@Entity
@Table(name = "sec_log_dlp_mail_server")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class SecLogDlpMailServer {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "MAIL_SERVER_ID")
    private Long mailServerId;

    @Column(name = "CONFIG_KEY", nullable = false, length = 20, updatable = false)
    private String configKey;

    @Column(name = "SMTP_HOST", nullable = false, length = 200)
    private String smtpHost;

    @Column(name = "SMTP_PORT", nullable = false)
    private Integer smtpPort;

    @Column(name = "SECURITY_TYPE", nullable = false, length = 10)
    private String securityType;

    @Column(name = "AUTH_YN", nullable = false, length = 1)
    private String authYn;

    @Column(name = "SMTP_USERNAME", length = 200)
    private String smtpUsername;

    @Column(name = "SMTP_PASSWORD_ENC", length = 1000)
    private String smtpPasswordEnc;

    @Column(name = "FROM_ADDR", nullable = false, length = 200)
    private String fromAddr;

    @Column(name = "FROM_NAME", length = 100)
    private String fromName;

    @Column(name = "TIMEOUT_SEC", nullable = false)
    private Integer timeoutSec;

    @Column(name = "ALLOWED_DOMAINS", length = 1000)
    private String allowedDomains;

    @Column(name = "LAST_TEST_AT")
    private LocalDateTime lastTestAt;

    @Column(name = "LAST_TEST_RESULT", length = 1000)
    private String lastTestResult;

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
    private SecLogDlpMailServer(String configKey, String smtpHost, Integer smtpPort, String securityType, String authYn,
                                String smtpUsername, String smtpPasswordEnc, String fromAddr, String fromName,
                                Integer timeoutSec, String allowedDomains, Long createdBy) {
        this.configKey = configKey;
        this.smtpHost = smtpHost;
        this.smtpPort = smtpPort;
        this.securityType = securityType;
        this.authYn = authYn;
        this.smtpUsername = smtpUsername;
        this.smtpPasswordEnc = smtpPasswordEnc;
        this.fromAddr = fromAddr;
        this.fromName = fromName;
        this.timeoutSec = timeoutSec;
        this.allowedDomains = allowedDomains;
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

    /**
     * 설정 수정
     * @param newPasswordEnc 새 비밀번호(암호화한 값) - null 이면 기존 비밀번호 그대로
     */
    public void update(String smtpHost, Integer smtpPort, String securityType, String authYn, String smtpUsername,
                       String newPasswordEnc, String fromAddr, String fromName, Integer timeoutSec, String allowedDomains,
                       Long userId) {
        this.smtpHost = smtpHost;
        this.smtpPort = smtpPort;
        this.securityType = securityType;
        this.authYn = authYn;
        this.smtpUsername = smtpUsername;
        if (newPasswordEnc != null) {
            this.smtpPasswordEnc = newPasswordEnc;
        }
        this.fromAddr = fromAddr;
        this.fromName = fromName;
        this.timeoutSec = timeoutSec;
        this.allowedDomains = allowedDomains;
        this.updatedBy = userId;
    }

    /** 연결 확인·테스트 메일 결과 한 줄 기록 */
    public void recordTest(String result) {
        this.lastTestAt = SecLogTime.now();
        this.lastTestResult = result;
    }
}
