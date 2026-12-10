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


/** 시트 칸 묶음(테두리·채우기) (kip_sheet_cell_run) */
@Entity
@Table(name = "kip_sheet_cell_run")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipSheetCellRun extends KipBaseEntity {

    /** 칸 묶음 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "CELL_RUN_ID")
    private Long cellRunId;

    /** 시트 ID */
    @Column(name = "SHEET_ID", nullable = false, updatable = false)
    private Long sheetId;

    /** 행 번호 */
    @Column(name = "ROW_NO", nullable = false)
    private Integer rowNo;

    /** 시작 열 */
    @Column(name = "COL_FROM", nullable = false)
    private Integer colFrom;

    /** 끝 열 */
    @Column(name = "COL_TO", nullable = false)
    private Integer colTo;

    /** 모양 번호 */
    @Column(name = "STYLE_NO", nullable = false)
    private Integer styleNo;

    @Builder
    private KipSheetCellRun(Long sheetId, Integer rowNo, Integer colFrom, Integer colTo, Integer styleNo, String createdBy) {
        this.sheetId = sheetId;
        this.rowNo = rowNo;
        this.colFrom = colFrom;
        this.colTo = colTo;
        this.styleNo = styleNo;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer rowNo, Integer colFrom, Integer colTo, Integer styleNo, String updatedBy) {
        this.rowNo = rowNo;
        this.colFrom = colFrom;
        this.colTo = colTo;
        this.styleNo = styleNo;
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
