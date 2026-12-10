package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipSheetFlow;
import lombok.Builder;
import lombok.Getter;

import java.math.BigDecimal;

/** 공정도 유량 문구 — 응답 */
@Getter
@Builder
public class KipSheetFlowResponse {

    private Long flowId;
    private Long sheetId;
    private String cellRef;
    private String flowText;
    private String material;
    private BigDecimal amount;
    private String unit;
    private String remark;
    private String dir;
    private String method;
    private String ownerPermitNo;
    private String ownerCellRef;
    private String standbyYn;
    private String strikeYn;
    private String fontColor;
    private String closedYn;
    private String duplicateYn;
    private String inStream;
    private String joinsYn;
    private String passingYn;
    private String upwardYn;
    private String otherYn;
    private String otherCode;
    private String otherName;
    private String otherLabel;
    private String otherStrikeYn;

    public static KipSheetFlowResponse from(KipSheetFlow e) {
        return KipSheetFlowResponse.builder()
                .flowId(e.getFlowId())
                .sheetId(e.getSheetId())
                .cellRef(e.getCellRef())
                .flowText(e.getFlowText())
                .material(e.getMaterial())
                .amount(e.getAmount())
                .unit(e.getUnit())
                .remark(e.getRemark())
                .dir(e.getDir())
                .method(e.getMethod())
                .ownerPermitNo(e.getOwnerPermitNo())
                .ownerCellRef(e.getOwnerCellRef())
                .standbyYn(e.getStandbyYn())
                .strikeYn(e.getStrikeYn())
                .fontColor(e.getFontColor())
                .closedYn(e.getClosedYn())
                .duplicateYn(e.getDuplicateYn())
                .inStream(e.getInStream())
                .joinsYn(e.getJoinsYn())
                .passingYn(e.getPassingYn())
                .upwardYn(e.getUpwardYn())
                .otherYn(e.getOtherYn())
                .otherCode(e.getOtherCode())
                .otherName(e.getOtherName())
                .otherLabel(e.getOtherLabel())
                .otherStrikeYn(e.getOtherStrikeYn())
                .build();
    }
}
