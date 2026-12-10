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


/** 시트 칸 글자 (kip_sheet_text) */
@Entity
@Table(name = "kip_sheet_text")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipSheetText extends KipBaseEntity {

    /** 칸 글자 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "SHEET_TEXT_ID")
    private Long sheetTextId;

    /** 시트 ID */
    @Column(name = "SHEET_ID", nullable = false, updatable = false)
    private Long sheetId;

    /** 행 번호 */
    @Column(name = "ROW_NO", nullable = false)
    private Integer rowNo;

    /** 열 번호 */
    @Column(name = "COL_NO", nullable = false)
    private Integer colNo;

    /** 글자 */
    @Column(name = "CELL_TEXT", nullable = false, length = 2000)
    private String cellText;

    /** 모양 번호 */
    @Column(name = "STYLE_NO", nullable = false)
    private Integer styleNo;

    /** 가로 병합 칸 수 */
    @Column(name = "COL_SPAN", nullable = false)
    private Integer colSpan;

    /** 세로 병합 칸 수 */
    @Column(name = "ROW_SPAN", nullable = false)
    private Integer rowSpan;

    @Builder
    private KipSheetText(Long sheetId, Integer rowNo, Integer colNo, String cellText, Integer styleNo, Integer colSpan, Integer rowSpan, String createdBy) {
        this.sheetId = sheetId;
        this.rowNo = rowNo;
        this.colNo = colNo;
        this.cellText = cellText;
        this.styleNo = styleNo;
        this.colSpan = colSpan;
        this.rowSpan = rowSpan;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer rowNo, Integer colNo, String cellText, Integer styleNo, Integer colSpan, Integer rowSpan, String updatedBy) {
        this.rowNo = rowNo;
        this.colNo = colNo;
        this.cellText = cellText;
        this.styleNo = styleNo;
        this.colSpan = colSpan;
        this.rowSpan = rowSpan;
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
