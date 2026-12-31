package com.company.module.steamenergy.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/** 유동상 소각재 반출 업체 이름 변경 · 추가 · 삭제 */
@Getter
@Setter
@NoArgsConstructor
public class SteamFluidizedAshVendorRequest {

    @NotNull(message = "연도는 필수입니다.")
    @Min(value = 2000, message = "연도가 올바르지 않습니다.")
    @Max(value = 2100, message = "연도가 올바르지 않습니다.")
    private Integer yearNo;

    @NotNull(message = "월은 필수입니다.")
    @Min(value = 1, message = "월이 올바르지 않습니다.")
    @Max(value = 12, message = "월이 올바르지 않습니다.")
    private Integer monthNo;

    /** 서식 행 번호. 이름 변경 · 삭제에서는 필수, 추가에서는 바꿔 쓸 칸(없으면 빈 칸) */
    private Integer sheetRowNo;

    /** 추가할 구분 — FLY(비산재) / BOTTOM(바닥재) / SLUDGE(슬러지위탁) */
    @Size(max = 10)
    private String ashKind;

    @Size(max = 100, message = "업체명은 100자까지 넣을 수 있습니다.")
    private String vendorName;
}
