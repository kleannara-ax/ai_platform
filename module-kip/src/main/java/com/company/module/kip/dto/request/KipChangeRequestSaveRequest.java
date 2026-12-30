package com.company.module.kip.dto.request;

import jakarta.validation.Valid;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

/**
 * 변경 요청 저장 요청 (요청 한 건 전체).
 * versionNo 는 화면이 마지막으로 받은 값이다. 서버 값과 다르면 다른 사람이 먼저 고친 것이므로 저장하지 않는다.
 */
@Getter
@Setter
public class KipChangeRequestSaveRequest extends KipChangeRequestItem {

    @Valid
    private List<KipRequestEquipmentItem> equipment;

    @Valid
    private List<KipRequestPipeSaveRequest> pipes;

    @Valid
    private List<KipRequestPipeSettingItem> pipeSettings;

    @Valid
    private List<KipRequestEquipmentSettingItem> equipmentSettings;

    /** 시나리오에서 고른 설비 */
    @Valid
    private List<KipRequestScopeEquipmentItem> scopeEquipment;

    @Valid
    private List<KipRequestResultRowItem> resultRows;

    @Valid
    private List<KipRequestResultCheckItem> resultChecks;

    /** 공정도 메모 */
    @Valid
    private List<KipRequestMemoItem> memos;
}
