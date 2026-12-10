package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;


/** 시트 칸 묶음(테두리·채우기) — 저장 요청 항목 */
@Getter
@Setter
public class KipSheetCellRunItem {

    /** 행 번호 */
    @NotNull
    private Integer rowNo;

    /** 시작 열 */
    @NotNull
    private Integer colFrom;

    /** 끝 열 */
    @NotNull
    private Integer colTo;

    /** 모양 번호 */
    @NotNull
    private Integer styleNo;

}
