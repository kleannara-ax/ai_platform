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
 * DLP 관리 &gt; 메일 알림 관리 - 사람별 메일 주소 (생성형 AI 위험도 상 알림 [메일 보내기] 창에서 직접 입력한 주소)
 */
@Entity
@Table(name = "sec_log_dlp_user_mail_addr")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class SecLogDlpUserMailAddr {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "USER_MAIL_ADDR_ID")
    private Long userMailAddrId;

    @Column(name = "USER_KEY", nullable = false, length = 200, updatable = false)
    private String userKey;

    @Column(name = "USER_ID", length = 200)
    private String userId;

    @Column(name = "DEPT_NAME", length = 200)
    private String deptName;

    @Column(name = "USER_NAME", length = 200)
    private String userName;

    @Column(name = "MAIL_ADDR", nullable = false, length = 200)
    private String mailAddr;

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
    private SecLogDlpUserMailAddr(String userKey, String userId, String deptName, String userName, String mailAddr, Long createdBy) {
        this.userKey = userKey;
        this.userId = userId;
        this.deptName = deptName;
        this.userName = userName;
        this.mailAddr = mailAddr;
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

    /** 주소 바꾸기 (소프트 삭제된 행이면 다시 살림) */
    public void change(String mailAddr, String userId, String deptName, String userName, Long userIdBy) {
        this.mailAddr = mailAddr;
        this.userId = userId;
        this.deptName = deptName;
        this.userName = userName;
        this.updatedBy = userIdBy;
        this.deletedYn = "N";
        this.deletedAt = null;
        this.deletedBy = null;
    }

    /** 소프트 삭제 (자동 주소로 되돌림) */
    public void delete(Long userIdBy) {
        this.deletedYn = "Y";
        this.deletedAt = SecLogTime.now();
        this.deletedBy = userIdBy;
    }
}
