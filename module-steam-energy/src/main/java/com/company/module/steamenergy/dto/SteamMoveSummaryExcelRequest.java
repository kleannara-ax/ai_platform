package com.company.module.steamenergy.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * 운영 최적화 › 연료비 요약 엑셀 다운로드 요청 — 화면이 쓰는 두 달의 입력값.
 *
 * <p>당월 값은 브라우저(move-plan-calc.js)에서 계산되고 서버에 저장되지 않으므로 화면이 보낸다.
 * 모르는 값은 null. 호기 목록의 순서는 제지2 · 제지3 · 화장지3 · 화장지4 · 화장지5,
 * 보일러 목록의 순서는 LNG · 복합 · 폐합성 · 유동상 · 외부.
 */
public record SteamMoveSummaryExcelRequest(
        @Min(2000) @Max(2100) int year,
        @Min(1) @Max(12) int month,
        @Min(2000) @Max(2100) int compareYear,
        @Min(1) @Max(12) int compareMonth,
        @NotNull @Valid Model current,
        @NotNull @Valid Model compare) {

    /**
     * @param production  제품생산량(톤)
     * @param fuel        총연료비용(백만원)
     * @param steamUnit   스팀 원단위(스팀톤/톤)
     * @param lngUnit     버너 LNG 원단위(㎥/톤)
     * @param procLngCost 공정 LNG 연료비(백만원)
     * @param lngPrice    LNG 단가(원/㎥)
     */
    public record Model(
            @NotNull @Size(min = 5, max = 5) List<Double> production,
            @NotNull @Size(min = 5, max = 5) List<Double> fuel,
            @NotNull @Size(min = 5, max = 5) List<Double> steamUnit,
            @NotNull @Size(min = 5, max = 5) List<Double> lngUnit,
            @NotNull @Size(min = 5, max = 5) List<@NotNull Boiler> boilers,
            Double procLngCost,
            Double lngPrice) {
    }

    /** 스팀사용량(톤) · 스팀단가(천원/톤) · 운영비용(백만원) */
    public record Boiler(Double usage, Double price, Double cost) {
    }
}
