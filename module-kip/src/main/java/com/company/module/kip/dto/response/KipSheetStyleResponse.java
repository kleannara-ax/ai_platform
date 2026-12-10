package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipSheetStyle;
import lombok.Builder;
import lombok.Getter;


/** 시트 칸 모양 종류 — 응답 */
@Getter
@Builder
public class KipSheetStyleResponse {

    private Long sheetStyleId;
    private Long sheetId;
    private Integer styleNo;
    private String fillColor;
    private Integer borderMask;
    private Integer fontSizePx;
    private String boldYn;
    private String align;
    private String strikeYn;
    private String fontColor;
    private String shrinkYn;

    public static KipSheetStyleResponse from(KipSheetStyle e) {
        return KipSheetStyleResponse.builder()
                .sheetStyleId(e.getSheetStyleId())
                .sheetId(e.getSheetId())
                .styleNo(e.getStyleNo())
                .fillColor(e.getFillColor())
                .borderMask(e.getBorderMask())
                .fontSizePx(e.getFontSizePx())
                .boldYn(e.getBoldYn())
                .align(e.getAlign())
                .strikeYn(e.getStrikeYn())
                .fontColor(e.getFontColor())
                .shrinkYn(e.getShrinkYn())
                .build();
    }
}
