package com.company.module.kip.entity;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import lombok.Getter;

import java.time.LocalDateTime;

/**
 * KIP 업무 테이블 공통 컬럼.
 * <ul>
 *   <li>CREATED_AT / CREATED_BY — 생성 일시 / 생성자</li>
 *   <li>UPDATED_AT / UPDATED_BY — 수정 일시 / 수정자</li>
 *   <li>DELETED_YN / DELETED_AT / DELETED_BY — 소프트 삭제 (물리 삭제는 하지 않는다)</li>
 * </ul>
 * 사용자 값은 플랫폼 로그인 ID 글자다. core 에 CurrentUserProvider 가 없어 사용자 ID(BIGINT)를 얻을 수 없기 때문이며
 * (module-safety 와 같은 방식), core 에 추가되면 BIGINT 로 정리한다. core 사용자 테이블에 FK 는 걸지 않는다.
 * Setter 는 없다. 하위 Entity 의 생성자·update()·delete()·restore() 가 아래 protected 메서드로만 값을 채운다.
 */
@Getter
@MappedSuperclass
public abstract class KipBaseEntity {

    @Column(name = "CREATED_AT", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "CREATED_BY", length = 50, updatable = false)
    private String createdBy;

    @Column(name = "UPDATED_AT")
    private LocalDateTime updatedAt;

    @Column(name = "UPDATED_BY", length = 50)
    private String updatedBy;

    @Column(name = "DELETED_YN", nullable = false, length = 1)
    private String deletedYn;

    @Column(name = "DELETED_AT")
    private LocalDateTime deletedAt;

    @Column(name = "DELETED_BY", length = 50)
    private String deletedBy;

    @PrePersist
    protected void onCreate() {
        this.createdAt = LocalDateTime.now();
        if (this.deletedYn == null) {
            this.deletedYn = "N";
        }
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }

    protected void markCreated(String createdBy) {
        this.createdBy = createdBy;
        this.deletedYn = "N";
    }

    protected void markUpdated(String updatedBy) {
        this.updatedBy = updatedBy;
    }

    protected void markDeleted(String deletedBy) {
        this.deletedYn = "Y";
        this.deletedBy = deletedBy;
        this.deletedAt = LocalDateTime.now();
    }

    protected void markRestored(String updatedBy) {
        this.deletedYn = "N";
        this.deletedBy = null;
        this.deletedAt = null;
        this.updatedBy = updatedBy;
    }
}
