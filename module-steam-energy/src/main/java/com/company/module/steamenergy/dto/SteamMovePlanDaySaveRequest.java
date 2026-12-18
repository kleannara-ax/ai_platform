package com.company.module.steamenergy.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * 이동계획 일자별 운휴 저장 요청 — (PLAN_DATE) 업서트. 보내지 않은 항목은 빈 값으로 저장된다.
 */
@Getter
@Setter
public class SteamMovePlanDaySaveRequest {

    @NotNull(message = "일자(planDate)는 필수입니다.")
    private LocalDate planDate;

    @DecimalMin(value = "0", message = "downPm2 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "24", message = "downPm2 은(는) 24 이하여야 합니다.")
    private BigDecimal downPm2;
    @DecimalMin(value = "0", message = "downPm3 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "24", message = "downPm3 은(는) 24 이하여야 합니다.")
    private BigDecimal downPm3;
    @DecimalMin(value = "0", message = "downTm3 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "24", message = "downTm3 은(는) 24 이하여야 합니다.")
    private BigDecimal downTm3;
    @DecimalMin(value = "0", message = "downTm4 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "24", message = "downTm4 은(는) 24 이하여야 합니다.")
    private BigDecimal downTm4;
    @DecimalMin(value = "0", message = "downTm5 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "24", message = "downTm5 은(는) 24 이하여야 합니다.")
    private BigDecimal downTm5;
    @DecimalMin(value = "0", message = "stopWaste1 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "24", message = "stopWaste1 은(는) 24 이하여야 합니다.")
    private BigDecimal stopWaste1;
    @DecimalMin(value = "0", message = "stopWaste2 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "24", message = "stopWaste2 은(는) 24 이하여야 합니다.")
    private BigDecimal stopWaste2;
    @DecimalMin(value = "0", message = "stopCombo 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "24", message = "stopCombo 은(는) 24 이하여야 합니다.")
    private BigDecimal stopCombo;
    @DecimalMin(value = "0", message = "stopFluid 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "24", message = "stopFluid 은(는) 24 이하여야 합니다.")
    private BigDecimal stopFluid;
    @DecimalMin(value = "0", message = "stopLng 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "24", message = "stopLng 은(는) 24 이하여야 합니다.")
    private BigDecimal stopLng;
    @DecimalMin(value = "0", message = "idleWaste1 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "24", message = "idleWaste1 은(는) 24 이하여야 합니다.")
    private BigDecimal idleWaste1;
    @DecimalMin(value = "0", message = "idleWaste2 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "24", message = "idleWaste2 은(는) 24 이하여야 합니다.")
    private BigDecimal idleWaste2;
    @DecimalMin(value = "0", message = "idleCombo 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "24", message = "idleCombo 은(는) 24 이하여야 합니다.")
    private BigDecimal idleCombo;
    @DecimalMin(value = "0", message = "idleFluid 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "24", message = "idleFluid 은(는) 24 이하여야 합니다.")
    private BigDecimal idleFluid;
    @DecimalMin(value = "0", message = "idleLng 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "24", message = "idleLng 은(는) 24 이하여야 합니다.")
    private BigDecimal idleLng;
    @DecimalMin(value = "0", message = "planWaste1 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "99999", message = "planWaste1 은(는) 99999 이하여야 합니다.")
    private BigDecimal planWaste1;
    @DecimalMin(value = "0", message = "planWaste2 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "99999", message = "planWaste2 은(는) 99999 이하여야 합니다.")
    private BigDecimal planWaste2;
    @DecimalMin(value = "0", message = "planCombo 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "99999", message = "planCombo 은(는) 99999 이하여야 합니다.")
    private BigDecimal planCombo;
    @DecimalMin(value = "0", message = "planFluid 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "99999", message = "planFluid 은(는) 99999 이하여야 합니다.")
    private BigDecimal planFluid;
    @DecimalMin(value = "0", message = "planLng 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "99999", message = "planLng 은(는) 99999 이하여야 합니다.")
    private BigDecimal planLng;
    /** 그 날 필요 스팀량(톤/일) 직접 입력 — 비우면 생산계획에서 계산한 값 */
    @DecimalMin(value = "0", message = "planDemand 은(는) 0 이상이어야 합니다.")
    @DecimalMax(value = "99999", message = "planDemand 은(는) 99999 이하여야 합니다.")
    private BigDecimal planDemand;
    @Size(max = 500)
    private String note;
}
