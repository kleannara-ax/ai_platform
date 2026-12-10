package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;


/** 확정 설계의 설비 정보 수정 — 저장 요청 항목 */
@Getter
@Setter
public class KipDesignEquipmentEditItem {

    /** 설비 번호 */
    @NotNull
    @Size(max = 30)
    private String permitNo;

    /** 고친 시설명 */
    @Size(max = 200)
    private String editName;

    /** 고친 ItemNo */
    @Size(max = 50)
    private String editItemNo;

    /** 고친 용량 */
    @Size(max = 50)
    private String editCapacity;

    /** 고친 수량 */
    @Size(max = 20)
    private String editCount;

    /** 마지막으로 바꾼 변경 요청 ID */
    private Long requestId;

}
