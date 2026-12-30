package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipRequestPipe;
import lombok.Builder;
import lombok.Getter;

import java.math.BigDecimal;

/** 변경 요청의 신규 배관 — 응답 */
@Getter
@Builder
public class KipRequestPipeResponse {

    private Long requestPipeId;
    private Long requestId;
    private Integer seqNo;
    private String pipeUid;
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
    private String waitingYn;

    public static KipRequestPipeResponse from(KipRequestPipe e) {
        return KipRequestPipeResponse.builder()
                .requestPipeId(e.getRequestPipeId())
                .requestId(e.getRequestId())
                .seqNo(e.getSeqNo())
                .pipeUid(e.getPipeUid())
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
                .waitingYn(e.getWaitingYn())
                .build();
    }
}
