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
    /** 시나리오 번호(임시저장한 시나리오일 때 서버가 매긴 값) */
    private Integer scenarioNo;
}
