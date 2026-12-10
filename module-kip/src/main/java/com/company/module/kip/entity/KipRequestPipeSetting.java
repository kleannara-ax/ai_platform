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

/** 변경 요청의 기존 배관 설정 (kip_request_pipe_setting) */
@Entity
@Table(name = "kip_request_pipe_setting")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipRequestPipeSetting extends KipBaseEntity {

    /** 배관 설정 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "PIPE_SETTING_ID")
    private Long pipeSettingId;

    /** 변경 요청 ID */
    @Column(name = "REQUEST_ID", nullable = false, updatable = false)
    private Long requestId;

    /** 배관 열쇠 */
    @Column(name = "PIPE_KEY", nullable = false, length = 150)
    private String pipeKey;

    /** 고정 유량 */
    @Column(name = "FIXED_AMOUNT", precision = 18, scale = 6)
    private BigDecimal fixedAmount;

    /** (필요시) 표기 변경(NULL = 안 바꿈) */
    @Column(name = "STANDBY_YN", length = 1)
    private String standbyYn;

    @Builder
    private KipRequestPipeSetting(Long requestId, String pipeKey, BigDecimal fixedAmount, String standbyYn, String createdBy) {
        this.requestId = requestId;
        this.pipeKey = pipeKey;
        this.fixedAmount = fixedAmount;
        this.standbyYn = standbyYn;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(String pipeKey, BigDecimal fixedAmount, String standbyYn, String updatedBy) {
        this.pipeKey = pipeKey;
        this.fixedAmount = fixedAmount;
        this.standbyYn = standbyYn;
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
