package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;


/** 공정도 점선 경로 — 저장 요청 항목 */
@Getter
@Setter
public class KipSheetDashedItem {

    /** 점선 묶음 번호 */
    @NotNull
    private Integer groupNo;

    /** 묶음 안 순서 */
    @NotNull
    private Integer seqNo;

    /** 항목 구분(range/block/text) */
    @NotNull
    @Size(max = 10)
    private String itemKind;

    /** 셀 위치 또는 범위 */
    @NotNull
    @Size(max = 30)
    private String cellRef;

    /** 점선이 닿는 설비 번호 */
    @Size(max = 30)
    private String permitNo;

    /** 점선 옆 글자 */
    @Size(max = 300)
    private String nearText;

    /** 옆 글자가 유량 문구인지 여부 */
    @NotNull
    @Size(max = 1)
    private String amountYn;

    /** 옆 글자 취소선 여부 */
    @NotNull
    @Size(max = 1)
    private String strikeYn;

}
