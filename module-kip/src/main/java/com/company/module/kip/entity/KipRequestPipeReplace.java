package com.company.module.kip.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/** 신규 배관이 대체하는 기존 배관 (kip_request_pipe_replace) */
@Entity
@Table(name = "kip_request_pipe_replace")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipRequestPipeReplace extends KipBaseEntity {

    /** 대체 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "PIPE_REPLACE_ID")
    private Long pipeReplaceId;

    /** 신규 배관 ID */
    @Column(name = "REQUEST_PIPE_ID", nullable = false, updatable = false)
    private Long requestPipeId;

    /** 기존 배관 열쇠 */
    @Column(name = "TARGET_PIPE_KEY", nullable = false, length = 150)
    private String targetPipeKey;

    /** 옮기는 양(NULL = 전량) */
    @Column(name = "AMOUNT", precision = 18, scale = 6)
    private BigDecimal amount;

    /** (필요시)로 바꿈 여부 */
    @Column(name = "TO_STANDBY_YN", nullable = false, length = 1)
    private String toStandbyYn;

    @Builder
    private KipRequestPipeReplace(Long requestPipeId, String targetPipeKey, BigDecimal amount, String toStandbyYn, String createdBy) {
        this.requestPipeId = requestPipeId;
        this.targetPipeKey = targetPipeKey;
        this.amount = amount;
        this.toStandbyYn = toStandbyYn;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(String targetPipeKey, BigDecimal amount, String toStandbyYn, String updatedBy) {
        this.targetPipeKey = targetPipeKey;
        this.amount = amount;
        this.toStandbyYn = toStandbyYn;
        markUpdated(updatedBy);
    }

    /** 소프트 삭제 */
    public void delete(String deletedBy) {
        markDeleted(deletedBy);
    }

    /** 삭제 취소 */
    public void restore(String updatedBy) {
        markRestored(updatedBy);
    }
}
