package com.company.module.steamenergy.service.excel;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * 연료비 요약 '2. 사업계획대비' 의 한 달 계획 값. 모르는 값은 null.
 *
 * @param paperFuel   제지 연료비(백만원) — 회계비용 계획
 * @param boilerUsage 계획 스팀생산량(톤) — LNG · 복합 · 폐합성 · 유동상 · 외부
 * @param boilerCost  계획 운영비용(백만원) — 같은 순서
 * @param procLngCost 공정(버너) LNG 비용(백만원)
 * @param missing     없는 자료 이름 (다 있으면 빈 문자열)
 */
public record MoveSummaryPlan(
        Double paperProduction, Double tissueProduction, Double paperFuel, Double tissueFuel,
        List<Double> boilerUsage, List<Double> boilerCost, Double procLngCost,
        Double paperSteam, Double tissueSteam, Double paperLng, Double tissueLng, Double lngPrice,
        boolean hasFuelPlan, boolean hasAccountingPlan, String missing) {

    /**
     * @param fuel       연료비 사업계획 — 줄 열쇠("t01|r01") → 값
     * @param accounting 회계비용 계획 — 줄 열쇠("r16") → 값
     */
    public static MoveSummaryPlan of(int year, int month, Map<String, Double> fuel, Map<String, Double> accounting) {
        Double paperSteam = fuel.get("t01|r11");
        Double tissueSteam = fuel.get("t01|r12");
        Double combo = fuel.get("t04|r03"), waste = fuel.get("t04|r02"), fluid = fuel.get("t04|r05"), ext = fuel.get("t04|r04");
        // 엑셀 사업계획 28행: LNG 보일러 = 스팀 총 사용량 − 나머지 설비
        Double lngBoiler = paperSteam == null || tissueSteam == null ? null
                : paperSteam + tissueSteam - sum(combo, waste, fluid, ext);
        Double paperLng = fuel.get("t06|r07");
        List<Double> tissue = Arrays.asList(fuel.get("t06|r03"), fuel.get("t06|r04"), fuel.get("t06|r05"));
        Double tissueLng = tissue.stream().allMatch(Objects::isNull) ? null : sum(tissue.toArray(Double[]::new));
        Double price = fuel.get("t07|r01");
        // 엑셀 사업계획 73행: 공정 LNG 비용 = LNG 단가 × 버너용 LNG 사용량
        Double procLng = price == null || (paperLng == null && tissueLng == null) ? null : price * sum(paperLng, tissueLng) / 1e6;
        Double lngBuy = accounting.get("r03");
        Double lngBoilerCost = lngBuy == null ? null : lngBuy - sum(procLng);

        boolean hasFuel = fuel.get("t01|r01") != null && fuel.get("t01|r02") != null && paperSteam != null && tissueSteam != null;
        boolean hasAccounting = accounting.get("r16") != null && accounting.get("r17") != null;
        String label = "%02d년 %d월 ".formatted(year % 100, month);
        String missing = hasFuel ? (hasAccounting ? "" : label + "회계비용 계획")
                : hasAccounting ? label + "연료비 사업계획" : label + "연료비 사업계획 · 회계비용 계획";
        return new MoveSummaryPlan(fuel.get("t01|r01"), fuel.get("t01|r02"), accounting.get("r16"), accounting.get("r17"),
                Arrays.asList(lngBoiler, combo, waste, fluid, ext),
                Arrays.asList(lngBoilerCost, accounting.get("r36"), accounting.get("r04"), accounting.get("r05"), accounting.get("r37")),
                procLng, paperSteam, tissueSteam, paperLng, tissueLng, price, hasFuel, hasAccounting, missing);
    }

    private static double sum(Double... values) {
        return Arrays.stream(values).filter(Objects::nonNull).mapToDouble(Double::doubleValue).sum();
    }
}
