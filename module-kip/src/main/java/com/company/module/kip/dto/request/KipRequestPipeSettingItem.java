package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

/** 변경 요청의 기존 배관 설정 — 저장 요청 항목 */
@Getter
@Setter
public class KipRequestPipeSettingItem {

    /** 배관 열쇠 */
    @NotNull
    @Size(max = 150)
    private String pipeKey;

    /** 고정 유량 */
    private BigDecimal fixedAmount;

    /** (필요시) 표기 변경(NULL = 안 바꿈) */
    @Size(max = 1)
    private String standbyYn;

}
