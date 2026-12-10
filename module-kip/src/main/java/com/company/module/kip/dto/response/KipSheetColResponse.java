package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipSheetCol;
import lombok.Builder;
import lombok.Getter;


/** 시트 열 너비 — 응답 */
@Getter
@Builder
public class KipSheetColResponse {

    private Long sheetColId;
    private Long sheetId;
    private Integer colNo;
    private Integer widthPx;

    public static KipSheetColResponse from(KipSheetCol e) {
        return KipSheetColResponse.builder()
                .sheetColId(e.getSheetColId())
                .sheetId(e.getSheetId())
                .colNo(e.getColNo())
                .widthPx(e.getWidthPx())
                .build();
    }
}
