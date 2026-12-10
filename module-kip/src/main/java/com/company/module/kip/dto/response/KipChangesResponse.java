package com.company.module.kip.dto.response;

import lombok.Builder;
import lombok.Getter;

import java.util.List;

/** 변경 요청 전체와 확정 설계 */
@Getter
@Builder
public class KipChangesResponse {

    private Long designVersion;
    private List<KipChangeRequestDetailResponse> requests;
    private KipDesignResponse design;
}
