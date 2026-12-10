package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;


/** 유량 문구의 상대 설비 — 저장 요청 항목 */
@Getter
@Setter
public class KipSheetFlowOtherItem {

    /** 순서 */
    @NotNull
    private Integer seqNo;

    /** 상대 관리번호 */
    @Size(max = 30)
    private String permitNo;

    /** 상대 ItemNo */
    @Size(max = 50)
    private String itemNo;

}
