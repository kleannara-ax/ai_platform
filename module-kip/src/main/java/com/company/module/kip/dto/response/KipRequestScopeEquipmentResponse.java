package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipRequestScopeEquipment;
import lombok.Builder;
import lombok.Getter;

/** 시나리오에서 고른 설비 — 응답 */
@Getter
@Builder
public class KipRequestScopeEquipmentResponse {

    private Long scopeEquipmentId;
    private Long requestId;
    private Integer seqNo;
    private String permitNo;

    public static KipRequestScopeEquipmentResponse from(KipRequestScopeEquipment e) {
        return KipRequestScopeEquipmentResponse.builder()
                .scopeEquipmentId(e.getScopeEquipmentId())
                .requestId(e.getRequestId())
                .seqNo(e.getSeqNo())
                .permitNo(e.getPermitNo())
                .build();
    }
}
