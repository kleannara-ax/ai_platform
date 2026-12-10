package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipSheetRefBox;
import lombok.Builder;
import lombok.Getter;


/** 시트 유입원·유출처 상자 자리 — 응답 */
@Getter
@Builder
public class KipSheetRefBoxResponse {

    private Long refBoxId;
    private Long sheetId;
    private String side;
    private Integer colNo;
    private Integer rowFrom;
    private Integer rowTo;

    public static KipSheetRefBoxResponse from(KipSheetRefBox e) {
        return KipSheetRefBoxResponse.builder()
                .refBoxId(e.getRefBoxId())
                .sheetId(e.getSheetId())
                .side(e.getSide())
                .colNo(e.getColNo())
                .rowFrom(e.getRowFrom())
                .rowTo(e.getRowTo())
                .build();
    }
}
