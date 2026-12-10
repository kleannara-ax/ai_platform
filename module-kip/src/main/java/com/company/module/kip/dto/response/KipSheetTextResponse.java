package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipSheetText;
import lombok.Builder;
import lombok.Getter;


/** 시트 칸 글자 — 응답 */
@Getter
@Builder
public class KipSheetTextResponse {

    private Long sheetTextId;
    private Long sheetId;
    private Integer rowNo;
    private Integer colNo;
    private String cellText;
    private Integer styleNo;
    private Integer colSpan;
    private Integer rowSpan;

    public static KipSheetTextResponse from(KipSheetText e) {
        return KipSheetTextResponse.builder()
                .sheetTextId(e.getSheetTextId())
                .sheetId(e.getSheetId())
                .rowNo(e.getRowNo())
                .colNo(e.getColNo())
                .cellText(e.getCellText())
                .styleNo(e.getStyleNo())
                .colSpan(e.getColSpan())
                .rowSpan(e.getRowSpan())
                .build();
    }
}
