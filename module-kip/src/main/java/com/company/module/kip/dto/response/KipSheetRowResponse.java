package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipSheetRow;
import lombok.Builder;
import lombok.Getter;


/** 시트 행 높이 — 응답 */
@Getter
@Builder
public class KipSheetRowResponse {

    private Long sheetRowId;
    private Long sheetId;
    private Integer rowNo;
    private Integer heightPx;

    public static KipSheetRowResponse from(KipSheetRow e) {
        return KipSheetRowResponse.builder()
                .sheetRowId(e.getSheetRowId())
                .sheetId(e.getSheetId())
                .rowNo(e.getRowNo())
                .heightPx(e.getHeightPx())
                .build();
    }
}
