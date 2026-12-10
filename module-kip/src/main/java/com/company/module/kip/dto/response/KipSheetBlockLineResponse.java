package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipSheetBlockLine;
import lombok.Builder;
import lombok.Getter;


/** 설비 블록의 줄 — 응답 */
@Getter
@Builder
public class KipSheetBlockLineResponse {

    private Long blockLineId;
    private Long blockId;
    private Integer lineNo;
    private String lineText;

    public static KipSheetBlockLineResponse from(KipSheetBlockLine e) {
        return KipSheetBlockLineResponse.builder()
                .blockLineId(e.getBlockLineId())
                .blockId(e.getBlockId())
                .lineNo(e.getLineNo())
                .lineText(e.getLineText())
                .build();
    }
}
