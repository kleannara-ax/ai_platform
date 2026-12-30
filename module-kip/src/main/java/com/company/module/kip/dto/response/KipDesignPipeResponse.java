package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipDesignPipe;
import lombok.Builder;
import lombok.Getter;

import java.math.BigDecimal;

/** 확정 설계의 신규 배관 — 응답 */
@Getter
@Builder
public class KipDesignPipeResponse {

    private Long designPipeId;
    private String pipeKey;
    private Long requestId;
    private String fromPermitNo;
    private String toPermitNo;
    private String fromLabel;
    private String toLabel;
    private String material;
    private BigDecimal amount;
    private String viaText;
    private String labelCell;
    private String boxEquipmentNo;
    private String boxSide;
    private Integer boxRow;
    private String boxLane;
    private String boxTextSheet;
    private String boxTextItemNo;
    private String boxTextPurpose;

    public static KipDesignPipeResponse from(KipDesignPipe e) {
        return KipDesignPipeResponse.builder()
                .designPipeId(e.getDesignPipeId())
                .pipeKey(e.getPipeKey())
                .requestId(e.getRequestId())
                .fromPermitNo(e.getFromPermitNo())
                .toPermitNo(e.getToPermitNo())
                .fromLabel(e.getFromLabel())
                .toLabel(e.getToLabel())
                .material(e.getMaterial())
                .amount(e.getAmount())
                .viaText(e.getViaText())
                .labelCell(e.getLabelCell())
                .boxEquipmentNo(e.getBoxEquipmentNo())
                .boxSide(e.getBoxSide())
                .boxRow(e.getBoxRow())
                .boxLane(e.getBoxLane())
                .boxTextSheet(e.getBoxTextSheet())
                .boxTextItemNo(e.getBoxTextItemNo())
                .boxTextPurpose(e.getBoxTextPurpose())
                .build();
    }
}
