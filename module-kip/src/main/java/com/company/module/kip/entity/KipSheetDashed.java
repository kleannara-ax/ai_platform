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


/** 공정도 점선 경로 (kip_sheet_dashed) */
@Entity
@Table(name = "kip_sheet_dashed")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipSheetDashed extends KipBaseEntity {

    /** 점선 항목 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "DASHED_ID")
    private Long dashedId;

    /** 시트 ID */
    @Column(name = "SHEET_ID", nullable = false, updatable = false)
    private Long sheetId;

    /** 점선 묶음 번호 */
    @Column(name = "GROUP_NO", nullable = false)
    private Integer groupNo;

    /** 묶음 안 순서 */
    @Column(name = "SEQ_NO", nullable = false)
    private Integer seqNo;

    /** 항목 구분(range/block/text) */
    @Column(name = "ITEM_KIND", nullable = false, length = 10)
    private String itemKind;

    /** 셀 위치 또는 범위 */
    @Column(name = "CELL_REF", nullable = false, length = 30)
    private String cellRef;

    /** 점선이 닿는 설비 번호 */
    @Column(name = "PERMIT_NO", length = 30)
    private String permitNo;

    /** 점선 옆 글자 */
    @Column(name = "NEAR_TEXT", length = 300)
    private String nearText;

    /** 옆 글자가 유량 문구인지 여부 */
    @Column(name = "AMOUNT_YN", nullable = false, length = 1)
    private String amountYn;

    /** 옆 글자 취소선 여부 */
    @Column(name = "STRIKE_YN", nullable = false, length = 1)
    private String strikeYn;

    @Builder
    private KipSheetDashed(Long sheetId, Integer groupNo, Integer seqNo, String itemKind, String cellRef, String permitNo, String nearText, String amountYn, String strikeYn, String createdBy) {
        this.sheetId = sheetId;
        this.groupNo = groupNo;
        this.seqNo = seqNo;
        this.itemKind = itemKind;
        this.cellRef = cellRef;
        this.permitNo = permitNo;
        this.nearText = nearText;
        this.amountYn = amountYn;
        this.strikeYn = strikeYn;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer groupNo, Integer seqNo, String itemKind, String cellRef, String permitNo, String nearText, String amountYn, String strikeYn, String updatedBy) {
        this.groupNo = groupNo;
        this.seqNo = seqNo;
        this.itemKind = itemKind;
        this.cellRef = cellRef;
        this.permitNo = permitNo;
        this.nearText = nearText;
        this.amountYn = amountYn;
        this.strikeYn = strikeYn;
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
