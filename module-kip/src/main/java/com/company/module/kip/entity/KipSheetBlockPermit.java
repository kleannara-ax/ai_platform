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


/** 설비 블록의 범위 관리번호 (kip_sheet_block_permit) */
@Entity
@Table(name = "kip_sheet_block_permit")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipSheetBlockPermit extends KipBaseEntity {

    /** 범위 번호 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "BLOCK_PERMIT_ID")
    private Long blockPermitId;

    /** 블록 ID */
    @Column(name = "BLOCK_ID", nullable = false, updatable = false)
    private Long blockId;

    /** 순서 */
    @Column(name = "SEQ_NO", nullable = false)
    private Integer seqNo;

    /** 범위에 든 관리번호 */
    @Column(name = "PERMIT_NO", nullable = false, length = 30)
    private String permitNo;

    @Builder
    private KipSheetBlockPermit(Long blockId, Integer seqNo, String permitNo, String createdBy) {
        this.blockId = blockId;
        this.seqNo = seqNo;
        this.permitNo = permitNo;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer seqNo, String permitNo, String updatedBy) {
        this.seqNo = seqNo;
        this.permitNo = permitNo;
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
