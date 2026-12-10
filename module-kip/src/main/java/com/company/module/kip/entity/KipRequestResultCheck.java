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


/** 변경 요청 확정 결과(확인 항목) (kip_request_result_check) */
@Entity
@Table(name = "kip_request_result_check")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipRequestResultCheck extends KipBaseEntity {

    /** 확인 항목 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "RESULT_CHECK_ID")
    private Long resultCheckId;

    /** 변경 요청 ID */
    @Column(name = "REQUEST_ID", nullable = false, updatable = false)
    private Long requestId;

    /** 순서 */
    @Column(name = "SEQ_NO", nullable = false)
    private Integer seqNo;

    /** 확인 항목 글자 */
    @Column(name = "CHECK_TEXT", nullable = false, length = 1000)
    private String checkText;

    @Builder
    private KipRequestResultCheck(Long requestId, Integer seqNo, String checkText, String createdBy) {
        this.requestId = requestId;
        this.seqNo = seqNo;
        this.checkText = checkText;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer seqNo, String checkText, String updatedBy) {
        this.seqNo = seqNo;
        this.checkText = checkText;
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
