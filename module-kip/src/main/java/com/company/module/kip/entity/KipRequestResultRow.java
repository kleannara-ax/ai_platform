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

/** 변경 요청 확정 결과(배관) (kip_request_result_row) */
@Entity
@Table(name = "kip_request_result_row")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipRequestResultRow extends KipBaseEntity {

    /** 결과 행 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "RESULT_ROW_ID")
    private Long resultRowId;

    /** 변경 요청 ID */
    @Column(name = "REQUEST_ID", nullable = false, updatable = false)
    private Long requestId;

    /** 순서 */
    @Column(name = "SEQ_NO", nullable = false)
    private Integer seqNo;

    /** 배관 열쇠 */
    @Column(name = "PIPE_KEY", nullable = false, length = 150)
    private String pipeKey;

    /** 배관 이름 */
    @Column(name = "PIPE_NAME", nullable = false, length = 500)
    private String pipeName;

    /** 바꾸기 전 유량 */
    @Column(name = "OLD_AMOUNT", precision = 18, scale = 6)
    private BigDecimal oldAmount;

    /** 바꾼 뒤 유량 */
    @Column(name = "NEW_AMOUNT", precision = 18, scale = 6)
    private BigDecimal newAmount;

    /** 차이 */
    @Column(name = "DIFF_AMOUNT", precision = 18, scale = 6)
    private BigDecimal diffAmount;

    /** 적용한 규칙 */
    @Column(name = "RULE_TEXT", length = 500)
    private String ruleText;

    @Builder
    private KipRequestResultRow(Long requestId, Integer seqNo, String pipeKey, String pipeName, BigDecimal oldAmount, BigDecimal newAmount, BigDecimal diffAmount, String ruleText, String createdBy) {
        this.requestId = requestId;
        this.seqNo = seqNo;
        this.pipeKey = pipeKey;
        this.pipeName = pipeName;
        this.oldAmount = oldAmount;
        this.newAmount = newAmount;
        this.diffAmount = diffAmount;
        this.ruleText = ruleText;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer seqNo, String pipeKey, String pipeName, BigDecimal oldAmount, BigDecimal newAmount, BigDecimal diffAmount, String ruleText, String updatedBy) {
        this.seqNo = seqNo;
        this.pipeKey = pipeKey;
        this.pipeName = pipeName;
        this.oldAmount = oldAmount;
        this.newAmount = newAmount;
        this.diffAmount = diffAmount;
        this.ruleText = ruleText;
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
