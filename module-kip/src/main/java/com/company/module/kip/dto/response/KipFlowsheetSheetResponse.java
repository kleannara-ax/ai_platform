package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipFlowsheetSheet;
import lombok.Builder;
import lombok.Getter;


/** 공정도 시트 — 응답 */
@Getter
@Builder
public class KipFlowsheetSheetResponse {

    private Long sheetId;
    private Long fileId;
    private String sheetName;
    private Integer sortNo;
    private String hiddenYn;
    private String formatType;
    private Integer headerRow;
    private Integer emitCol;
    private Integer preventCol;
    private Integer finalCol;
    private Integer cellCount;
    private Integer refCount;
    private Integer arrowCount;
    private Integer closedBoxCount;
    private Integer defaultRowHeight;
    private Integer maxCol;
    private Integer maxRow;
    private Integer printColFrom;
    private Integer printRowFrom;
    private Integer printColTo;
    private Integer printRowTo;

    public static KipFlowsheetSheetResponse from(KipFlowsheetSheet e) {
        return KipFlowsheetSheetResponse.builder()
                .sheetId(e.getSheetId())
                .fileId(e.getFileId())
                .sheetName(e.getSheetName())
                .sortNo(e.getSortNo())
                .hiddenYn(e.getHiddenYn())
                .formatType(e.getFormatType())
                .headerRow(e.getHeaderRow())
                .emitCol(e.getEmitCol())
                .preventCol(e.getPreventCol())
                .finalCol(e.getFinalCol())
                .cellCount(e.getCellCount())
                .refCount(e.getRefCount())
                .arrowCount(e.getArrowCount())
                .closedBoxCount(e.getClosedBoxCount())
                .defaultRowHeight(e.getDefaultRowHeight())
                .maxCol(e.getMaxCol())
                .maxRow(e.getMaxRow())
                .printColFrom(e.getPrintColFrom())
                .printRowFrom(e.getPrintRowFrom())
                .printColTo(e.getPrintColTo())
                .printRowTo(e.getPrintRowTo())
                .build();
    }
}
