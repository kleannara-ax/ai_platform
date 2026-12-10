package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipSheetBlockPermit;
import lombok.Builder;
import lombok.Getter;


/** 설비 블록의 범위 관리번호 — 응답 */
@Getter
@Builder
public class KipSheetBlockPermitResponse {

    private Long blockPermitId;
    private Long blockId;
    private Integer seqNo;
    private String permitNo;

    public static KipSheetBlockPermitResponse from(KipSheetBlockPermit e) {
        return KipSheetBlockPermitResponse.builder()
                .blockPermitId(e.getBlockPermitId())
                .blockId(e.getBlockId())
                .seqNo(e.getSeqNo())
                .permitNo(e.getPermitNo())
                .build();
    }
}
