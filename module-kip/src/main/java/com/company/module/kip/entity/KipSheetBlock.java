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


/** 공정도 설비 블록 (kip_sheet_block) */
@Entity
@Table(name = "kip_sheet_block")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipSheetBlock extends KipBaseEntity {

    /** 블록 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "BLOCK_ID")
    private Long blockId;

    /** 시트 ID */
    @Column(name = "SHEET_ID", nullable = false, updatable = false)
    private Long sheetId;

    /** 인허가 관리번호 */
    @Column(name = "PERMIT_NO", nullable = false, length = 30)
    private String permitNo;

    /** 구역 */
    @Column(name = "ZONE", nullable = false, length = 10)
    private String zone;

    /** 셀 위치 */
    @Column(name = "CELL_REF", nullable = false, length = 10)
    private String cellRef;

    /** 취소선(삭제 표시) 여부 */
    @Column(name = "STRIKE_YN", nullable = false, length = 1)
    private String strikeYn;

    /** 채우기 색 */
    @Column(name = "FILL_COLOR", length = 7)
    private String fillColor;

    /** 덧붙인 말 */
    @Column(name = "NOTE", length = 100)
    private String note;

    @Builder
    private KipSheetBlock(Long sheetId, String permitNo, String zone, String cellRef, String strikeYn, String fillColor, String note, String createdBy) {
        this.sheetId = sheetId;
        this.permitNo = permitNo;
        this.zone = zone;
        this.cellRef = cellRef;
        this.strikeYn = strikeYn;
        this.fillColor = fillColor;
        this.note = note;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(String permitNo, String zone, String cellRef, String strikeYn, String fillColor, String note, String updatedBy) {
        this.permitNo = permitNo;
        this.zone = zone;
        this.cellRef = cellRef;
        this.strikeYn = strikeYn;
        this.fillColor = fillColor;
        this.note = note;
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
