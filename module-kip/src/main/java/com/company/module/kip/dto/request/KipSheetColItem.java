package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;


/** 시트 열 너비 — 저장 요청 항목 */
@Getter
@Setter
public class KipSheetColItem {

    /** 열 번호(0부터) */
    @NotNull
    private Integer colNo;

    /** 너비(px) */
    @NotNull
    private Integer widthPx;

}
