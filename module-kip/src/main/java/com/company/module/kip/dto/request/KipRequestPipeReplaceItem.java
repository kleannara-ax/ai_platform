package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

/** 신규 배관이 대체하는 기존 배관 — 저장 요청 항목 */
@Getter
@Setter
public class KipRequestPipeReplaceItem {

    /** 기존 배관 열쇠 */
    @NotNull
    @Size(max = 150)
    private String targetPipeKey;

    /** 옮기는 양(NULL = 전량) */
    private BigDecimal amount;

    /** (필요시)로 바꿈 여부 */
    @NotNull
    @Size(max = 1)
    private String toStandbyYn;

}
