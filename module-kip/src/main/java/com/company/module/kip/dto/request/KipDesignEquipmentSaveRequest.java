package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

/** 확정 설계의 신규 설비 저장 요청 */
@Getter
@Setter
public class KipDesignEquipmentSaveRequest extends KipDesignEquipmentItem {

    /** 이 설비를 확정한 변경 요청의 고유 번호 */
    @NotBlank
    @Size(max = 40)
    private String requestUid;
}
