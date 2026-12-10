package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;


/** 시트 칸 글자 — 저장 요청 항목 */
@Getter
@Setter
public class KipSheetTextItem {

    /** 행 번호 */
    @NotNull
    private Integer rowNo;

    /** 열 번호 */
    @NotNull
    private Integer colNo;

    /** 글자 */
    @NotNull
    @Size(max = 2000)
    private String cellText;

    /** 모양 번호 */
    @NotNull
    private Integer styleNo;

    /** 가로 병합 칸 수 */
    @NotNull
    private Integer colSpan;

    /** 세로 병합 칸 수 */
    @NotNull
    private Integer rowSpan;

}
