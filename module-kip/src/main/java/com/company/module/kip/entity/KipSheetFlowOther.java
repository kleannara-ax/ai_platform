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


/** 유량 문구의 상대 설비 (kip_sheet_flow_other) */
@Entity
@Table(name = "kip_sheet_flow_other")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipSheetFlowOther extends KipBaseEntity {

    /** 상대 설비 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "FLOW_OTHER_ID")
    private Long flowOtherId;

    /** 유량 문구 ID */
    @Column(name = "FLOW_ID", nullable = false, updatable = false)
    private Long flowId;

    /** 순서 */
    @Column(name = "SEQ_NO", nullable = false)
    private Integer seqNo;

    /** 상대 관리번호 */
    @Column(name = "PERMIT_NO", length = 30)
    private String permitNo;

    /** 상대 ItemNo */
    @Column(name = "ITEM_NO", length = 50)
    private String itemNo;

    @Builder
    private KipSheetFlowOther(Long flowId, Integer seqNo, String permitNo, String itemNo, String createdBy) {
        this.flowId = flowId;
        this.seqNo = seqNo;
        this.permitNo = permitNo;
        this.itemNo = itemNo;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer seqNo, String permitNo, String itemNo, String updatedBy) {
        this.seqNo = seqNo;
        this.permitNo = permitNo;
        this.itemNo = itemNo;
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
