package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipRequestEquipmentSetting;
import lombok.Builder;
import lombok.Getter;


/** 변경 요청의 기존 설비 설정 — 응답 */
@Getter
@Builder
public class KipRequestEquipmentSettingResponse {

    private Long equipmentSettingId;
    private Long requestId;
    private String permitNo;
    private String keepInYn;
    private String keepOutYn;
    private String editName;
    private String editItemNo;
    private String editCapacity;
    private String editCount;

    public static KipRequestEquipmentSettingResponse from(KipRequestEquipmentSetting e) {
        return KipRequestEquipmentSettingResponse.builder()
                .equipmentSettingId(e.getEquipmentSettingId())
                .requestId(e.getRequestId())
                .permitNo(e.getPermitNo())
                .keepInYn(e.getKeepInYn())
                .keepOutYn(e.getKeepOutYn())
                .editName(e.getEditName())
                .editItemNo(e.getEditItemNo())
                .editCapacity(e.getEditCapacity())
                .editCount(e.getEditCount())
                .build();
    }
}
