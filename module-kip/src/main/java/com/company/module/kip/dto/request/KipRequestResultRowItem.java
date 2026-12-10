package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

/** 변경 요청 확정 결과(배관) — 저장 요청 항목 */
@Getter
@Setter
public class KipRequestResultRowItem {

    /** 순서 */
    @NotNull
    private Integer seqNo;

    /** 배관 열쇠 */
    @NotNull
    @Size(max = 150)
    private String pipeKey;

    /** 배관 이름 */
    @NotNull
    @Size(max = 500)
    private String pipeName;

    /** 바꾸기 전 유량 */
    private BigDecimal oldAmount;

    /** 바꾼 뒤 유량 */
    private BigDecimal newAmount;

    /** 차이 */
    private BigDecimal diffAmount;

    /** 적용한 규칙 */
    @Size(max = 500)
    private String ruleText;

}
