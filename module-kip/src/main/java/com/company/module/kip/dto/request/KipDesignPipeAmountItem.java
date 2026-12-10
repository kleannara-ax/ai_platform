package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

/** 확정 설계의 배관 유량 — 저장 요청 항목 */
@Getter
@Setter
public class KipDesignPipeAmountItem {

    /** 배관 열쇠 */
    @NotNull
    @Size(max = 150)
    private String pipeKey;

    /** 확정 유량 */
    private BigDecimal amount;

    /** (필요시) 표기(NULL = 원본대로) */
    @Size(max = 1)
    private String standbyYn;

    /** 마지막으로 바꾼 변경 요청 ID */
    private Long requestId;

}
