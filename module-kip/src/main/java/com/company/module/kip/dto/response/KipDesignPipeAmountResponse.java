package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipDesignPipeAmount;
import lombok.Builder;
import lombok.Getter;

import java.math.BigDecimal;

/** 확정 설계의 배관 유량 — 응답 */
@Getter
@Builder
public class KipDesignPipeAmountResponse {

    private Long designAmountId;
    private String pipeKey;
    private BigDecimal amount;
    private String standbyYn;
    private Long requestId;

    public static KipDesignPipeAmountResponse from(KipDesignPipeAmount e) {
        return KipDesignPipeAmountResponse.builder()
                .designAmountId(e.getDesignAmountId())
                .pipeKey(e.getPipeKey())
                .amount(e.getAmount())
                .standbyYn(e.getStandbyYn())
                .requestId(e.getRequestId())
                .build();
    }
}
