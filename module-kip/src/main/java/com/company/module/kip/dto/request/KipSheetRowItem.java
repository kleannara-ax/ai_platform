package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;


/** 시트 행 높이 — 저장 요청 항목 */
@Getter
@Setter
public class KipSheetRowItem {

    /** 행 번호 */
    @NotNull
    private Integer rowNo;

    /** 높이(px) */
    @NotNull
    private Integer heightPx;

}
