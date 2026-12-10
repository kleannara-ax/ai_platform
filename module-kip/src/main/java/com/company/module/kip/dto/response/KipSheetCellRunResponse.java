package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipSheetCellRun;
import lombok.Builder;
import lombok.Getter;


/** 시트 칸 묶음(테두리·채우기) — 응답 */
@Getter
@Builder
public class KipSheetCellRunResponse {

    private Long cellRunId;
    private Long sheetId;
    private Integer rowNo;
    private Integer colFrom;
    private Integer colTo;
    private Integer styleNo;

    public static KipSheetCellRunResponse from(KipSheetCellRun e) {
        return KipSheetCellRunResponse.builder()
                .cellRunId(e.getCellRunId())
                .sheetId(e.getSheetId())
                .rowNo(e.getRowNo())
                .colFrom(e.getColFrom())
                .colTo(e.getColTo())
                .styleNo(e.getStyleNo())
                .build();
    }
}
