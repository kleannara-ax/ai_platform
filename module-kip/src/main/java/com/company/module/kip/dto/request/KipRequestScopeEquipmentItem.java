package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

/** 시나리오에서 고른 설비 — 저장 요청 항목 */
@Getter
@Setter
public class KipRequestScopeEquipmentItem {

    /** 순서 */
    @NotNull
    private Integer seqNo;

    /** 설비 번호 */
    @NotNull
    @Size(min = 1, max = 30)
    private String permitNo;
}
