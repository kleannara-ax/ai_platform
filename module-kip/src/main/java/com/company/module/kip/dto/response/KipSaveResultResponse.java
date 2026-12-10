package com.company.module.kip.dto.response;

import lombok.Builder;
import lombok.Getter;

/** 변경 요청 저장·확정 결과 */
@Getter
@Builder
public class KipSaveResultResponse {

    private String requestUid;
    private Long versionNo;
    private String status;
    private Long designVersion;
}
