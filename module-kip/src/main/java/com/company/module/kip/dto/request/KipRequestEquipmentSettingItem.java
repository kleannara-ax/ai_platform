package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;


/** 변경 요청의 기존 설비 설정 — 저장 요청 항목 */
@Getter
@Setter
public class KipRequestEquipmentSettingItem {

    /** 설비 번호 */
    @NotNull
    @Size(max = 30)
    private String permitNo;

    /** 총유입 유지 여부 */
    @NotNull
    @Size(max = 1)
    private String keepInYn;

    /** 총유출 유지 여부 */
    @NotNull
    @Size(max = 1)
    private String keepOutYn;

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

}
