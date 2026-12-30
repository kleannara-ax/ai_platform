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
    private String editWwCode;
    private String editWasteCode;
    private String editNoiseCode;
    private String editAirCode;
    private String moveFile;
    private String moveSheet;
    private String moveAfter;
    private String moveZone;
    private Long requestId;
    private String noBalanceYn;
    private String closedYn;

    public static KipDesignEquipmentEditResponse from(KipDesignEquipmentEdit e) {
        return KipDesignEquipmentEditResponse.builder()
                .designEditId(e.getDesignEditId())
                .permitNo(e.getPermitNo())
                .editName(e.getEditName())
                .editItemNo(e.getEditItemNo())
                .editCapacity(e.getEditCapacity())
                .editCount(e.getEditCount())
                .editWwCode(e.getEditWwCode())
                .editWasteCode(e.getEditWasteCode())
                .editNoiseCode(e.getEditNoiseCode())
                .editAirCode(e.getEditAirCode())
                .moveFile(e.getMoveFile())
                .moveSheet(e.getMoveSheet())
                .moveAfter(e.getMoveAfter())
                .moveZone(e.getMoveZone())
                .requestId(e.getRequestId())
                .noBalanceYn(e.getNoBalanceYn())
                .closedYn(e.getClosedYn())
                .build();
    }
}
