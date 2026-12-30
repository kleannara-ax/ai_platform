package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipSheetConnector;
import lombok.Builder;
import lombok.Getter;


/** 시트 연결선(화살표) — 응답 */
@Getter
@Builder
public class KipSheetConnectorResponse {

    private Long connectorId;
    private Long sheetId;
    private Integer seqNo;
    private Integer fromCol;
    private Integer fromColOff;
    private Integer fromRow;
    private Integer fromRowOff;
    private Integer toCol;
    private Integer toColOff;
    private Integer toRow;
    private Integer toRowOff;
    private String arrowStartYn;
    private String arrowEndYn;
    private String dashedYn;
    private String flipHYn;
    private String flipVYn;
    private String bentYn;
    private String arcYn;

    public static KipSheetConnectorResponse from(KipSheetConnector e) {
        return KipSheetConnectorResponse.builder()
                .connectorId(e.getConnectorId())
                .sheetId(e.getSheetId())
                .seqNo(e.getSeqNo())
                .fromCol(e.getFromCol())
                .fromColOff(e.getFromColOff())
                .fromRow(e.getFromRow())
                .fromRowOff(e.getFromRowOff())
                .toCol(e.getToCol())
                .toColOff(e.getToColOff())
                .toRow(e.getToRow())
                .toRowOff(e.getToRowOff())
                .arrowStartYn(e.getArrowStartYn())
                .arrowEndYn(e.getArrowEndYn())
                .dashedYn(e.getDashedYn())
                .flipHYn(e.getFlipHYn())
                .flipVYn(e.getFlipVYn())
                .bentYn(e.getBentYn())
                .arcYn(e.getArcYn())
                .build();
    }
}
