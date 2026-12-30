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


/** 공정도 시트 (kip_flowsheet_sheet) */
@Entity
@Table(name = "kip_flowsheet_sheet")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipFlowsheetSheet extends KipBaseEntity {

    /** 시트 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "SHEET_ID")
    private Long sheetId;

    /** 파일 ID */
    @Column(name = "FILE_ID", nullable = false, updatable = false)
    private Long fileId;

    /** 시트 이름 */
    @Column(name = "SHEET_NAME", nullable = false, length = 100)
    private String sheetName;

    /** 시트 순서 */
    @Column(name = "SORT_NO", nullable = false)
    private Integer sortNo;

    /** 숨김 시트 여부(숨김 시트는 이름만 저장) */
    @Column(name = "HIDDEN_YN", nullable = false, length = 1)
    private String hiddenYn;

    /** 양식 구분 */
    @Column(name = "FORMAT_TYPE", length = 20)
    private String formatType;

    /** 제목 행 번호 */
    @Column(name = "HEADER_ROW")
    private Integer headerRow;

    /** 배출시설 열 */
    @Column(name = "EMIT_COL")
    private Integer emitCol;

    /** 방지시설 열 */
    @Column(name = "PREVENT_COL")
    private Integer preventCol;

    /** 최종처리 열 */
    @Column(name = "FINAL_COL")
    private Integer finalCol;

    /** 글자 있는 칸 수 */
    @Column(name = "CELL_COUNT")
    private Integer cellCount;

    /** 참조 상자 수 */
    @Column(name = "REF_COUNT")
    private Integer refCount;

    /** 화살표 수 */
    @Column(name = "ARROW_COUNT")
    private Integer arrowCount;

    /** 폐쇄 표시 상자 수 */
    @Column(name = "CLOSED_BOX_COUNT")
    private Integer closedBoxCount;

    /** 기본 행 높이(px) */
    @Column(name = "DEFAULT_ROW_HEIGHT")
    private Integer defaultRowHeight;

    /** 마지막 열 */
    @Column(name = "MAX_COL")
    private Integer maxCol;

    /** 마지막 행 */
    @Column(name = "MAX_ROW")
    private Integer maxRow;

    /** 인쇄영역 첫 열(0부터). 인쇄영역이 없으면 비운다 */
    @Column(name = "PRINT_COL_FROM")
    private Integer printColFrom;

    /** 인쇄영역 첫 행 */
    @Column(name = "PRINT_ROW_FROM")
    private Integer printRowFrom;

    /** 인쇄영역 마지막 열(0부터) */
    @Column(name = "PRINT_COL_TO")
    private Integer printColTo;

    /** 인쇄영역 마지막 행 */
    @Column(name = "PRINT_ROW_TO")
    private Integer printRowTo;

    @Builder
    private KipFlowsheetSheet(Long fileId, String sheetName, Integer sortNo, String hiddenYn, String formatType, Integer headerRow, Integer emitCol, Integer preventCol, Integer finalCol, Integer cellCount, Integer refCount, Integer arrowCount, Integer closedBoxCount, Integer defaultRowHeight, Integer maxCol, Integer maxRow, Integer printColFrom, Integer printRowFrom, Integer printColTo, Integer printRowTo, String createdBy) {
        this.fileId = fileId;
        this.sheetName = sheetName;
        this.sortNo = sortNo;
        this.hiddenYn = hiddenYn;
        this.formatType = formatType;
        this.headerRow = headerRow;
        this.emitCol = emitCol;
        this.preventCol = preventCol;
        this.finalCol = finalCol;
        this.cellCount = cellCount;
        this.refCount = refCount;
        this.arrowCount = arrowCount;
        this.closedBoxCount = closedBoxCount;
        this.defaultRowHeight = defaultRowHeight;
        this.maxCol = maxCol;
        this.maxRow = maxRow;
        this.printColFrom = printColFrom;
        this.printRowFrom = printRowFrom;
        this.printColTo = printColTo;
        this.printRowTo = printRowTo;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(String sheetName, Integer sortNo, String hiddenYn, String formatType, Integer headerRow, Integer emitCol, Integer preventCol, Integer finalCol, Integer cellCount, Integer refCount, Integer arrowCount, Integer closedBoxCount, Integer defaultRowHeight, Integer maxCol, Integer maxRow, Integer printColFrom, Integer printRowFrom, Integer printColTo, Integer printRowTo, String updatedBy) {
        this.sheetName = sheetName;
        this.sortNo = sortNo;
        this.hiddenYn = hiddenYn;
        this.formatType = formatType;
        this.headerRow = headerRow;
        this.emitCol = emitCol;
        this.preventCol = preventCol;
        this.finalCol = finalCol;
        this.cellCount = cellCount;
        this.refCount = refCount;
        this.arrowCount = arrowCount;
        this.closedBoxCount = closedBoxCount;
        this.defaultRowHeight = defaultRowHeight;
        this.maxCol = maxCol;
        this.maxRow = maxRow;
        this.printColFrom = printColFrom;
        this.printRowFrom = printRowFrom;
        this.printColTo = printColTo;
        this.printRowTo = printRowTo;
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
