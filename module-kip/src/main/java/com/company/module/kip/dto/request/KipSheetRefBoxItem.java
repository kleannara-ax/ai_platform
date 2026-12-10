package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;


/** 시트 유입원·유출처 상자 자리 — 저장 요청 항목 */
@Getter
@Setter
public class KipSheetRefBoxItem {

    /** 쪽(left/final 등) */
    @NotNull
    @Size(max = 10)
    private String side;

    /** 열 번호 */
    @NotNull
    private Integer colNo;

    /** 시작 행 */
    @NotNull
    private Integer rowFrom;

    /** 끝 행 */
    @NotNull
    private Integer rowTo;

}
