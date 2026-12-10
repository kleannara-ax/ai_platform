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

/** 확정 설계의 배관 유량 (kip_design_pipe_amount) */
@Entity
@Table(name = "kip_design_pipe_amount")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipDesignPipeAmount extends KipBaseEntity {

    /** 확정 유량 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "DESIGN_AMOUNT_ID")
    private Long designAmountId;

    /** 배관 열쇠 */
    @Column(name = "PIPE_KEY", nullable = false, length = 150)
    private String pipeKey;

    /** 확정 유량 */
    @Column(name = "AMOUNT", precision = 18, scale = 6)
    private BigDecimal amount;

    /** (필요시) 표기(NULL = 원본대로) */
    @Column(name = "STANDBY_YN", length = 1)
    private String standbyYn;

    /** 마지막으로 바꾼 변경 요청 ID */
    @Column(name = "REQUEST_ID")
    private Long requestId;

    @Builder
    private KipDesignPipeAmount(String pipeKey, BigDecimal amount, String standbyYn, Long requestId, String createdBy) {
        this.pipeKey = pipeKey;
        this.amount = amount;
        this.standbyYn = standbyYn;
        this.requestId = requestId;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(String pipeKey, BigDecimal amount, String standbyYn, Long requestId, String updatedBy) {
        this.pipeKey = pipeKey;
        this.amount = amount;
        this.standbyYn = standbyYn;
        this.requestId = requestId;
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
