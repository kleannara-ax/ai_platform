package com.company.module.kip.dto.response;

import lombok.Builder;
import lombok.Getter;

import java.util.List;

/** 변경 요청 한 건 전체 */
@Getter
@Builder
public class KipChangeRequestDetailResponse {

    private KipChangeRequestResponse request;
    private List<KipRequestEquipmentResponse> equipment;
    private List<KipRequestPipeResponse> pipes;
    /** 신규 배관이 대체하는 기존 배관. requestPipeId 로 pipes 와 묶는다. */
    private List<KipRequestPipeReplaceResponse> pipeReplaces;
    private List<KipRequestPipeSettingResponse> pipeSettings;
    private List<KipRequestEquipmentSettingResponse> equipmentSettings;
    /** 시나리오에서 고른 설비 */
    private List<KipRequestScopeEquipmentResponse> scopeEquipment;
    private List<KipRequestResultRowResponse> resultRows;
    private List<KipRequestResultCheckResponse> resultChecks;
    private List<KipRequestMemoResponse> memos;
}
