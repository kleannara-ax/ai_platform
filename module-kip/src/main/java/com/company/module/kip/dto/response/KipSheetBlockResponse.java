package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipSheetBlock;
import lombok.Builder;
import lombok.Getter;


/** 공정도 설비 블록 — 응답 */
@Getter
@Builder
public class KipSheetBlockResponse {

    private Long blockId;
    private Long sheetId;
    private String permitNo;
    private String zone;
    private String cellRef;
    private String strikeYn;
    private String fillColor;
    private String note;

    public static KipSheetBlockResponse from(KipSheetBlock e) {
        return KipSheetBlockResponse.builder()
                .blockId(e.getBlockId())
                .sheetId(e.getSheetId())
                .permitNo(e.getPermitNo())
                .zone(e.getZone())
                .cellRef(e.getCellRef())
                .strikeYn(e.getStrikeYn())
                .fillColor(e.getFillColor())
                .note(e.getNote())
                .build();
    }
}
