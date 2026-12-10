package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipSheetDashed;
import lombok.Builder;
import lombok.Getter;


/** 공정도 점선 경로 — 응답 */
@Getter
@Builder
public class KipSheetDashedResponse {

    private Long dashedId;
    private Long sheetId;
    private Integer groupNo;
    private Integer seqNo;
    private String itemKind;
    private String cellRef;
    private String permitNo;
    private String nearText;
    private String amountYn;
    private String strikeYn;

    public static KipSheetDashedResponse from(KipSheetDashed e) {
        return KipSheetDashedResponse.builder()
                .dashedId(e.getDashedId())
                .sheetId(e.getSheetId())
                .groupNo(e.getGroupNo())
                .seqNo(e.getSeqNo())
                .itemKind(e.getItemKind())
                .cellRef(e.getCellRef())
                .permitNo(e.getPermitNo())
                .nearText(e.getNearText())
                .amountYn(e.getAmountYn())
                .strikeYn(e.getStrikeYn())
                .build();
    }
}
