package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipRequestEquipment;
import lombok.Builder;
import lombok.Getter;

import java.math.BigDecimal;

/** 변경 요청의 신규 설비 — 응답 */
@Getter
@Builder
public class KipRequestEquipmentResponse {

    private Long requestEquipmentId;
    private Long requestId;
    private Integer seqNo;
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
    private String waitingYn;

    public static KipRequestEquipmentResponse from(KipRequestEquipment e) {
        return KipRequestEquipmentResponse.builder()
                .requestEquipmentId(e.getRequestEquipmentId())
                .requestId(e.getRequestId())
                .seqNo(e.getSeqNo())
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
                .waitingYn(e.getWaitingYn())
                .build();
    }
}
