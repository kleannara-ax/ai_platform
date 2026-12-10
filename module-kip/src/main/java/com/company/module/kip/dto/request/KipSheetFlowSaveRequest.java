package com.company.module.kip.dto.request;

import jakarta.validation.Valid;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

/** 유량 문구 저장 요청 (상대 설비 포함) */
@Getter
@Setter
public class KipSheetFlowSaveRequest extends KipSheetFlowItem {

    /** 상대(유입원·유출처) 설비 */
    @Valid
    private List<KipSheetFlowOtherItem> others;
}
