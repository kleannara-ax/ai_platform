package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipSheetFlowOther;
import lombok.Builder;
import lombok.Getter;


/** 유량 문구의 상대 설비 — 응답 */
@Getter
@Builder
public class KipSheetFlowOtherResponse {

    private Long flowOtherId;
    private Long flowId;
    private Integer seqNo;
    private String permitNo;
    private String itemNo;

    public static KipSheetFlowOtherResponse from(KipSheetFlowOther e) {
        return KipSheetFlowOtherResponse.builder()
                .flowOtherId(e.getFlowOtherId())
                .flowId(e.getFlowId())
                .seqNo(e.getSeqNo())
                .permitNo(e.getPermitNo())
                .itemNo(e.getItemNo())
                .build();
    }
}
