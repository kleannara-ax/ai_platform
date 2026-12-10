package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipRequestPipeReplace;
import lombok.Builder;
import lombok.Getter;

import java.math.BigDecimal;

/** 신규 배관이 대체하는 기존 배관 — 응답 */
@Getter
@Builder
public class KipRequestPipeReplaceResponse {

    private Long pipeReplaceId;
    private Long requestPipeId;
    private String targetPipeKey;
    private BigDecimal amount;
    private String toStandbyYn;

    public static KipRequestPipeReplaceResponse from(KipRequestPipeReplace e) {
        return KipRequestPipeReplaceResponse.builder()
                .pipeReplaceId(e.getPipeReplaceId())
                .requestPipeId(e.getRequestPipeId())
                .targetPipeKey(e.getTargetPipeKey())
                .amount(e.getAmount())
                .toStandbyYn(e.getToStandbyYn())
                .build();
    }
}
