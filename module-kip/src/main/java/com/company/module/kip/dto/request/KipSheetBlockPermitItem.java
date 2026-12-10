package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;


/** 설비 블록의 범위 관리번호 — 저장 요청 항목 */
@Getter
@Setter
public class KipSheetBlockPermitItem {

    /** 순서 */
    @NotNull
    private Integer seqNo;

    /** 범위에 든 관리번호 */
    @NotNull
    @Size(max = 30)
    private String permitNo;

}
