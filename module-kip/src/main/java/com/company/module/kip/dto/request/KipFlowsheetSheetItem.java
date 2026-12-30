package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;


/** 공정도 시트 — 저장 요청 항목 */
@Getter
@Setter
public class KipFlowsheetSheetItem {

    /** 시트 이름 */
    @NotNull
    @Size(max = 100)
    private String sheetName;

    /** 시트 순서 */
    @NotNull
    private Integer sortNo;

    /** 숨김 시트 여부(숨김 시트는 이름만 저장) */
    @NotNull
    @Size(max = 1)
    private String hiddenYn;

    /** 양식 구분 */
    @Size(max = 20)
    private String formatType;

    /** 제목 행 번호 */
    private Integer headerRow;

    /** 배출시설 열 */
    private Integer emitCol;

    /** 방지시설 열 */
    private Integer preventCol;

    /** 최종처리 열 */
    private Integer finalCol;

    /** 글자 있는 칸 수 */
    private Integer cellCount;

    /** 참조 상자 수 */
    private Integer refCount;

    /** 화살표 수 */
    private Integer arrowCount;

    /** 폐쇄 표시 상자 수 */
    private Integer closedBoxCount;

    /** 기본 행 높이(px) */
    private Integer defaultRowHeight;

    /** 마지막 열 */
    private Integer maxCol;

    /** 마지막 행 */
    private Integer maxRow;

    /** 인쇄영역 첫 열(0부터). 인쇄영역이 없으면 비운다 */
    private Integer printColFrom;

    /** 인쇄영역 첫 행 */
    private Integer printRowFrom;

    /** 인쇄영역 마지막 열(0부터) */
    private Integer printColTo;

    /** 인쇄영역 마지막 행 */
    private Integer printRowTo;

}
