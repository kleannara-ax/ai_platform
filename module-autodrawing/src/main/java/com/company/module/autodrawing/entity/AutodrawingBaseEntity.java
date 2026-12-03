package com.company.module.autodrawing.entity;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import lombok.Getter;

import java.time.LocalDateTime;

/**
 * 자동도면 업무 테이블 공통 컬럼 (모듈 생성 프롬프트 v5 - 10. 공통 컬럼 규칙)
 *
 * <p>삭제는 DELETED_YN = 'Y' 소프트 삭제만 사용한다.</p>
 */
@Getter
@MappedSuperclass
public abstract class AutodrawingBaseEntity {

    @Column(name = "CREATED_AT", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "CREATED_BY", updatable = false)
    private Long createdBy;

    @Column(name = "UPDATED_AT")
    private LocalDateTime updatedAt;

    @Column(name = "UPDATED_BY")
    private Long updatedBy;

    @Column(name = "DELETED_YN", nullable = false, length = 1, columnDefinition = "CHAR(1)")
    private String deletedYn = "N";

    @Column(name = "DELETED_AT")
    private LocalDateTime deletedAt;

    @Column(name = "DELETED_BY")
    private Long deletedBy;

    /** 생성자 사용자 ID 기록 (엔티티 생성 시 1회) */
    protected void markCreatedBy(Long userId) {
        this.createdBy = userId;
    }

    /** 수정자/수정일시 기록 — 값이 같아도 수정일시를 갱신한다 */
    protected void markUpdated(Long userId) {
        this.updatedBy = userId;
        this.updatedAt = LocalDateTime.now();
    }

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = LocalDateTime.now();
        }
        if (this.deletedYn == null) {
            this.deletedYn = "N";
        }
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }

    /** 소프트 삭제 */
    public void delete(Long userId) {
        this.deletedYn = "Y";
        this.deletedBy = userId;
        this.deletedAt = LocalDateTime.now();
    }

    /** 소프트 삭제 복구 */
    public void restore(Long userId) {
        this.deletedYn = "N";
        this.deletedBy = null;
        this.deletedAt = null;
        markUpdated(userId);
    }

    public boolean isDeleted() {
        return "Y".equals(this.deletedYn);
    }
}
