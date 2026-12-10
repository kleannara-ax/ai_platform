package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;


/** 변경 요청 확정 결과(확인 항목) — 저장 요청 항목 */
@Getter
@Setter
public class KipRequestResultCheckItem {

    /** 순서 */
    @NotNull
    private Integer seqNo;

    /** 확인 항목 글자 */
    @NotNull
    @Size(max = 1000)
    private String checkText;

}
