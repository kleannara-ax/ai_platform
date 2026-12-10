package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;


/** 시트 칸 모양 종류 — 저장 요청 항목 */
@Getter
@Setter
public class KipSheetStyleItem {

    /** 시트 안 모양 번호 */
    @NotNull
    private Integer styleNo;

    /** 채우기 색 */
    @Size(max = 7)
    private String fillColor;

    /** 테두리(왼1 위2 오른4 아래8) */
    @NotNull
    private Integer borderMask;

    /** 글자 크기(px) */
    @NotNull
    private Integer fontSizePx;

    /** 굵게 여부 */
    @NotNull
    @Size(max = 1)
    private String boldYn;

    /** 정렬(c/r/l) */
    @Size(max = 1)
    private String align;

    /** 취소선 여부 */
    @NotNull
    @Size(max = 1)
    private String strikeYn;

    /** 글자 색 */
    @Size(max = 7)
    private String fontColor;

    /** 셀에 맞춤 여부 */
    @NotNull
    @Size(max = 1)
    private String shrinkYn;

}
