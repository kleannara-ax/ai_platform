package com.company.module.steamenergy.service;

import com.company.module.steamenergy.dto.SteamCombinedBoilerCostResponse;
import com.company.module.steamenergy.dto.SteamFuelDailyUsageSaveRequest;
import com.company.module.steamenergy.entity.SteamFuelDailyUsage;
import com.company.module.steamenergy.entity.SteamPrice;
import com.company.module.steamenergy.repository.SteamFuelDailyUsageRepository;
import com.company.module.steamenergy.repository.SteamPriceRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

/** 복합보일러 단가 — 누계 물량이 BSCⅠ · BSCⅡ · ASC 구간을 넘을 때의 규칙 */
class CombinedBoilerPricingTest {

    private static BigDecimal n(String value) { return value == null ? null : new BigDecimal(value); }

    private static void same(String expected, BigDecimal actual) {
        assertEquals(0, n(expected).compareTo(actual), expected + " != " + actual);
    }

    /** 2026년 11월 계약 값 */
    private static CombinedBoilerPricing november() {
        return CombinedBoilerPricing.of(n("45263"), n("3263"), n("25311"), n("1"), n("18000"), n("16194"), n("1"));
    }

    @Test
    @DisplayName("구간을 넘을 때마다 단가가 바뀌고, 경계에 걸린 날은 물량으로 섞는다")
    void switchesPriceAtEachThreshold() {
        List<BigDecimal> prices = november().dailyPrices(Arrays.asList(
                n("41000"), n("2000"), n("2000"), n("1000"), n("500"), null));
        same("25311", prices.get(0));
        same("21655.5", prices.get(1));                       // BSCⅠ 1,000 + BSCⅡ 1,000
        same("18000", prices.get(2));
        same("16668.978", prices.get(3));                     // BSCⅡ 263 + ASC 737
        same("16194", prices.get(4));
        same("16194", prices.get(5));                         // 물량이 없는 날은 다음 톤의 단가
    }

    @Test
    @DisplayName("2026년 11월 46,183톤 = 인보이스 1,136,694,480원")
    void novemberMatchesInvoice() {
        var cost = SteamCombinedBoilerCostResponse.of(2026, 11, true, n("46183"), november());
        same("1136694480", cost.usageCost());
        same("0", cost.chargedShortfall());
        same("920", cost.tiers().get(2).usedTon());
    }

    @Test
    @DisplayName("보증량 미달이면 못 채운 BSCⅠ · BSCⅡ 를 각각의 단가로 낸다 — 끝난 달만 월 비용에 넣는다")
    void shortfallIsChargedPerTier() {
        var closed = SteamCombinedBoilerCostResponse.of(2026, 11, true, n("41000"), november());
        same("25311000", closed.tiers().get(0).shortfallCost());
        same("58734000", closed.tiers().get(1).shortfallCost());
        same("84045000", closed.chargedShortfall());
        same("1121796000", closed.usageCost().add(closed.chargedShortfall()));   // 보증량 전체 비용

        var open = SteamCombinedBoilerCostResponse.of(2026, 12, false, n("41000"), november());
        same("84045000", open.shortfallCost());
        same("0", open.chargedShortfall());
    }

    @Test
    @DisplayName("BSCⅡ 물량이 없으면 두 구간, 필요한 단가가 비면 계산하지 않는다")
    void optionalAndMissingValues() {
        var two = CombinedBoilerPricing.of(n("100"), null, n("18100"), n("1.185"), null, n("11500"), n("1.28"));
        assertEquals(List.of(0, 0), List.of(two.dailyPrices(List.of(n("100"), n("10"))).get(0).compareTo(n("21449")),
                two.dailyPrices(List.of(n("100"), n("10"))).get(1).compareTo(n("14720"))));
        assertNull(CombinedBoilerPricing.of(null, n("1"), n("1"), null, n("1"), n("1"), null));
        assertNull(CombinedBoilerPricing.of(n("100"), n("10"), n("1"), null, null, n("1"), null));
    }

    @Test
    @DisplayName("앞날 물량을 저장하면 뒷날 단가까지 다시 계산한다. 옛 계약 달은 건드리지 않는다")
    void savingRecalculatesWholeMonth() {
        SteamFuelDailyUsageRepository usages = mock(SteamFuelDailyUsageRepository.class);
        SteamPriceRepository prices = mock(SteamPriceRepository.class);
        Map<String, String> registered = Map.of("comb_bsc_guarantee", "45263", "comb_bsc2_guarantee", "3263",
                "comb_bsc", "25311", "comb_bsc2", "18000", "comb_asc", "16194");
        when(prices.findByYearNoAndMonthNoAndItemCode(anyInt(), anyInt(), anyString())).thenAnswer(inv -> {
            String value = registered.get(inv.<String>getArgument(2));
            return value == null ? Optional.empty() : Optional.of(SteamPrice.builder().priceValue(n(value)).build());
        });
        SteamFuelDailyUsage first = row(LocalDate.of(2026, 11, 1), "1000"), second = row(LocalDate.of(2026, 11, 2), "1000");
        SteamFuelDailyUsage old = row(LocalDate.of(2026, 10, 1), "1000");
        when(usages.findByUsageDate(any())).thenAnswer(inv -> Optional.of(
                inv.getArgument(0).equals(first.getUsageDate()) ? first : old));
        when(usages.findByUsageDateBetweenOrderByUsageDateAsc(any(), any())).thenReturn(List.of(first, second));
        SteamFuelDailyUsageService service = new SteamFuelDailyUsageService(usages, prices);

        service.save(request(first.getUsageDate(), "43000"));
        same("18000", second.getCombinedUnitPrice());
        service.save(request(old.getUsageDate(), "43000"));
        same("18100", old.getCombinedUnitPrice());
    }

    private static SteamFuelDailyUsage row(LocalDate date, String ton) {
        return SteamFuelDailyUsage.builder().usageDate(date).combinedSteamTon(n(ton)).combinedUnitPrice(n("18100")).build();
    }

    private static SteamFuelDailyUsageSaveRequest request(LocalDate date, String ton) {
        SteamFuelDailyUsageSaveRequest request = new SteamFuelDailyUsageSaveRequest();
        request.setUsageDate(date);
        request.setCombinedSteamTon(n(ton));
        request.setCombinedUnitPrice(n("18100"));
        return request;
    }
}
