package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipRequestResultCheck;
import lombok.Builder;
import lombok.Getter;


/** 변경 요청 확정 결과(확인 항목) — 응답 */
@Getter
@Builder
public class KipRequestResultCheckResponse {

    private Long resultCheckId;
    private Long requestId;
    private Integer seqNo;
    private String checkText;

    public static KipRequestResultCheckResponse from(KipRequestResultCheck e) {
        return KipRequestResultCheckResponse.builder()
                .resultCheckId(e.getResultCheckId())
                .requestId(e.getRequestId())
                .seqNo(e.getSeqNo())
                .checkText(e.getCheckText())
                .build();
    }
}
