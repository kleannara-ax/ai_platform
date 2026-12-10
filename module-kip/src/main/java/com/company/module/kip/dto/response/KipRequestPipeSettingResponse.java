package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipRequestPipeSetting;
import lombok.Builder;
import lombok.Getter;

import java.math.BigDecimal;

/** 변경 요청의 기존 배관 설정 — 응답 */
@Getter
@Builder
public class KipRequestPipeSettingResponse {

    private Long pipeSettingId;
    private Long requestId;
    private String pipeKey;
    private BigDecimal fixedAmount;
    private String standbyYn;

    public static KipRequestPipeSettingResponse from(KipRequestPipeSetting e) {
        return KipRequestPipeSettingResponse.builder()
                .pipeSettingId(e.getPipeSettingId())
                .requestId(e.getRequestId())
                .pipeKey(e.getPipeKey())
                .fixedAmount(e.getFixedAmount())
                .standbyYn(e.getStandbyYn())
                .build();
    }
}
