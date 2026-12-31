package com.company.module.steamenergy.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.util.List;

/**
 * 업체 한 칸의 바꾸기 전 상태 — 화면의 되돌리기(Ctrl+Z)가 그대로 돌려보낸다.
 *
 * @param sheetRowNo 서식 행 번호
 * @param names      그 칸의 이름 변경 이력 전체 (vendorName null = 그 달부터 쓰지 않는 칸)
 * @param prices     업체를 넣으면서 비운 월별 단가
 */
public record SteamFluidizedAshVendorSnapshot(
        @NotNull Integer sheetRowNo,
        @NotNull @Valid List<Name> names,
        @NotNull @Valid List<Price> prices) {

    public record Name(@NotNull @Min(2000) @Max(2100) Integer yearNo, @NotNull @Min(1) @Max(12) Integer monthNo,
                       @Size(max = 100) String vendorName) {}

    public record Price(@NotNull @Min(2000) @Max(2100) Integer yearNo, @NotNull @Min(1) @Max(12) Integer monthNo,
                        BigDecimal unitPrice) {}
}
