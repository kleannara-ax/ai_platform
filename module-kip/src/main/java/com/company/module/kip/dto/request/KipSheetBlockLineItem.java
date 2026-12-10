package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;


/** 설비 블록의 줄 — 저장 요청 항목 */
@Getter
@Setter
public class KipSheetBlockLineItem {

    /** 줄 순서 */
    @NotNull
    private Integer lineNo;

    /** 줄 글자 */
    @NotNull
    @Size(max = 300)
    private String lineText;

}
