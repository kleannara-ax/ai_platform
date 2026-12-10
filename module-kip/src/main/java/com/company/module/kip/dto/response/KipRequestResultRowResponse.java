package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipRequestResultRow;
import lombok.Builder;
import lombok.Getter;

import java.math.BigDecimal;

/** 변경 요청 확정 결과(배관) — 응답 */
@Getter
@Builder
public class KipRequestResultRowResponse {

    private Long resultRowId;
    private Long requestId;
    private Integer seqNo;
    private String pipeKey;
    private String pipeName;
    private BigDecimal oldAmount;
    private BigDecimal newAmount;
    private BigDecimal diffAmount;
    private String ruleText;

    public static KipRequestResultRowResponse from(KipRequestResultRow e) {
        return KipRequestResultRowResponse.builder()
                .resultRowId(e.getResultRowId())
                .requestId(e.getRequestId())
                .seqNo(e.getSeqNo())
                .pipeKey(e.getPipeKey())
                .pipeName(e.getPipeName())
                .oldAmount(e.getOldAmount())
                .newAmount(e.getNewAmount())
                .diffAmount(e.getDiffAmount())
                .ruleText(e.getRuleText())
                .build();
    }
}
