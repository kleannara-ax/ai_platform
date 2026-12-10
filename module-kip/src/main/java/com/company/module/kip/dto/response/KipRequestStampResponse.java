package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipChangeRequest;
import lombok.Builder;
import lombok.Getter;

/** 변경 요청의 현재 판 번호 (자동 갱신용) */
@Getter
@Builder
public class KipRequestStampResponse {

    private String requestUid;
    private Long versionNo;
    private String status;

    public static KipRequestStampResponse from(KipChangeRequest e) {
        return KipRequestStampResponse.builder()
                .requestUid(e.getRequestUid())
                .versionNo(e.getVersionNo())
                .status(e.getStatus())
                .build();
    }
}
