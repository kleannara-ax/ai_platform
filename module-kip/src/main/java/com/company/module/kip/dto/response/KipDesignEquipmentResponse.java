package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipDesignEquipment;
import lombok.Builder;
import lombok.Getter;

import java.math.BigDecimal;

/** 확정 설계의 신규 설비 — 응답 */
@Getter
@Builder
public class KipDesignEquipmentResponse {

    private Long designEquipmentId;
    private Long requestId;
    private String permitNo;
    private String facilityName;
    private String permitName;
    private String itemNo;
    private String capacity;
    private String countText;
    private BigDecimal inflowLimit;
    private String sheetName;
    private String placeFile;
    private String placeSheet;
    private String placeAfter;
    private String placeZone;
    private String boxColor;
    private String extraKind1;
    private String extraKind2;
    private String wwCode;
    private String wasteCode;
    private String noiseCode;
    private String airCode;
    private String wwYn;

    public static KipDesignEquipmentResponse from(KipDesignEquipment e) {
        return KipDesignEquipmentResponse.builder()
                .designEquipmentId(e.getDesignEquipmentId())
                .requestId(e.getRequestId())
                .permitNo(e.getPermitNo())
                .facilityName(e.getFacilityName())
                .permitName(e.getPermitName())
                .itemNo(e.getItemNo())
                .capacity(e.getCapacity())
                .countText(e.getCountText())
                .inflowLimit(e.getInflowLimit())
                .sheetName(e.getSheetName())
                .placeFile(e.getPlaceFile())
                .placeSheet(e.getPlaceSheet())
                .placeAfter(e.getPlaceAfter())
                .placeZone(e.getPlaceZone())
                .boxColor(e.getBoxColor())
                .extraKind1(e.getExtraKind1())
                .extraKind2(e.getExtraKind2())
                .wwCode(e.getWwCode())
                .wasteCode(e.getWasteCode())
                .noiseCode(e.getNoiseCode())
                .airCode(e.getAirCode())
                .wwYn(e.getWwYn())
                .build();
    }
}
