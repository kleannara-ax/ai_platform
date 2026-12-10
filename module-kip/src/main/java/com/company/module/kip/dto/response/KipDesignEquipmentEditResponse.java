package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipDesignEquipmentEdit;
import lombok.Builder;
import lombok.Getter;


/** 확정 설계의 설비 정보 수정 — 응답 */
@Getter
@Builder
public class KipDesignEquipmentEditResponse {

    private Long designEditId;
    private String permitNo;
    private String editName;
    private String editItemNo;
    private String editCapacity;
    private String editCount;
    private Long requestId;

    public static KipDesignEquipmentEditResponse from(KipDesignEquipmentEdit e) {
        return KipDesignEquipmentEditResponse.builder()
                .designEditId(e.getDesignEditId())
                .permitNo(e.getPermitNo())
                .editName(e.getEditName())
                .editItemNo(e.getEditItemNo())
                .editCapacity(e.getEditCapacity())
                .editCount(e.getEditCount())
                .requestId(e.getRequestId())
                .build();
    }
}
