package com.company.module.steamenergy.service;

import com.company.core.common.exception.BusinessException;
import com.company.module.steamenergy.dto.SteamFluidizedAshVendorSnapshot;
import com.company.module.steamenergy.entity.SteamFluidizedAshVendor;
import com.company.module.steamenergy.legacy.service.SheetMetadataLoader;
import com.company.module.steamenergy.repository.SteamFluidizedAshVendorRepository;
import com.company.module.steamenergy.service.SteamFluidizedAshVendorService.FileVendor;
import com.company.module.steamenergy.service.SteamFluidizedAshVendorService.Kind;
import com.company.module.steamenergy.service.table.SteamFluidizedDetailDailyAdapter;
import com.company.module.steamenergy.service.table.SteamFluidizedDetailMonthAdapter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@DisplayName("유동상 소각재 반출 업체")
class SteamFluidizedAshVendorServiceTest {

    private final List<SteamFluidizedAshVendor> table = new ArrayList<>();
    private SteamFluidizedDetailDailyAdapter daily;
    private SteamFluidizedDetailMonthAdapter monthly;
    private SteamFluidizedAshVendorService service;

    @BeforeEach
    void setUp() {
        SteamFluidizedAshVendorRepository repository = mock(SteamFluidizedAshVendorRepository.class);
        when(repository.findHistory()).thenAnswer(i -> table.stream()
                .sorted(Comparator.comparing((SteamFluidizedAshVendor e) -> e.getYearNo() * 100 + e.getMonthNo())).toList());
        when(repository.save(any())).thenAnswer(i -> { table.add(i.getArgument(0)); return i.getArgument(0); });
        doAnswer(i -> table.remove(i.<SteamFluidizedAshVendor>getArgument(0))).when(repository).delete(any());
        daily = mock(SteamFluidizedDetailDailyAdapter.class);
        monthly = mock(SteamFluidizedDetailMonthAdapter.class);
        service = new SteamFluidizedAshVendorService(repository, daily, monthly);
    }

    private void quantity(LocalDate date, String field) {
        when(daily.load(date.getYear(), null)).thenReturn(List.of(Map.of("usageDate", date, field, new BigDecimal("26.1"))));
    }

    private String name(int year, int month, int row) {
        return service.namesOf(YearMonth.of(year, month)).get(row);
    }

    @Test
    @DisplayName("기본 이름은 서식의 이름과 같다")
    void defaultsMatchTemplate() {
        Map<?, ?> cells = (Map<?, ?>) new SheetMetadataLoader().load("fluidized-detail").get("cells");
        SteamFluidizedAshVendorService.DEFAULT_NAMES.forEach((row, name) ->
                assertEquals(((Map<?, ?>) cells.get("B" + row)).get("value"), SteamFluidizedAshVendorService.itemLabel(row, name)));
    }

    @Test
    @DisplayName("이름을 바꾸면 그 달부터 이어지고 지난달은 그대로다")
    void renameAppliesForward() {
        service.rename(YearMonth.of(2026, 11), 50, " 새조은 ");
        assertEquals("조은", name(2026, 10, 50));
        assertEquals("새조은", name(2026, 11, 50));
        assertEquals("새조은", name(2027, 3, 50));
        assertThrows(BusinessException.class, () -> service.rename(YearMonth.of(2026, 11), 51, "새 조은"));
    }

    @Test
    @DisplayName("반출량이 있는 달에는 삭제하지 못하고, 뒤 달에 반출량이 있으면 그 달부터 옛 이름을 지킨다")
    void removeKeepsUsedMonths() {
        quantity(LocalDate.of(2026, 11, 4), "flyAshOut02Ton");
        assertThrows(BusinessException.class, () -> service.remove(YearMonth.of(2026, 11), 51));
        service.remove(YearMonth.of(2026, 9), 51);
        assertEquals("씨엠디기술단", name(2026, 8, 51));
        assertEquals("", name(2026, 9, 51));
        assertEquals("", name(2026, 10, 51));
        assertEquals("씨엠디기술단", name(2026, 11, 51));
    }

    @Test
    @DisplayName("추가: 빈 칸을 쓰고 옛 단가를 비운다. 빈 칸이 없으면 바꿀 칸을 받아야 한다")
    void addUsesFreeSlot() {
        YearMonth month = YearMonth.of(2026, 11);
        assertThrows(BusinessException.class, () -> service.add(month, Kind.BOTTOM, "새업체", null));
        service.remove(month, 60);
        Map<String, Object> price = new HashMap<>(Map.of("yearNo", 2026, "monthNo", 11, "bottomAshOut02UnitPrice", new BigDecimal("66000")));
        when(monthly.load(2026, null)).thenReturn(List.of(price));
        assertEquals(60, service.add(month, Kind.BOTTOM, "새업체", null).sheetRowNo());
        assertEquals("새업체", name(2026, 12, 60));
        verify(monthly).saveBulk(eq(2026), eq(11), anyList(), eq(false));
        assertEquals(62, service.add(month, Kind.BOTTOM, "다른업체", 62).sheetRowNo());
        assertEquals("다른업체", name(2026, 11, 62));
    }

    @Test
    @DisplayName("되돌리기: 이름 이력과 비운 단가가 그대로 돌아오고, 다시 실행하면 바꾼 상태가 된다")
    void restoreBringsBackNamesAndPrices() {
        YearMonth month = YearMonth.of(2026, 11);
        Map<String, Object> price = new HashMap<>(Map.of("yearNo", 2026, "monthNo", 11, "bottomAshOut04UnitPrice", new BigDecimal("66000")));
        when(monthly.load(2026, null)).thenAnswer(i -> List.of(price));
        when(monthly.saveBulk(eq(2026), eq(11), anyList(), eq(false))).thenAnswer(i -> { price.putAll(i.<List<Map<String, Object>>>getArgument(2).get(0)); return null; });

        SteamFluidizedAshVendorSnapshot before = service.add(month, Kind.BOTTOM, "새업체", 62);
        assertEquals(null, price.get("bottomAshOut04UnitPrice"));
        SteamFluidizedAshVendorSnapshot after = service.restore(before);
        assertEquals(0, table.size());
        assertEquals("삼영에스엔알", name(2026, 11, 62));
        assertEquals(new BigDecimal("66000"), price.get("bottomAshOut04UnitPrice"));
        service.restore(after);
        assertEquals("새업체", name(2026, 12, 62));
        assertEquals(null, price.get("bottomAshOut04UnitPrice"));
    }

    @Test
    @DisplayName("되돌리기: 되살린 업체에 수량을 넣은 뒤에는 다시 없애지 못한다")
    void restoreRefusesWhenUsed() {
        SteamFluidizedAshVendorSnapshot before = service.remove(YearMonth.of(2026, 11), 60);
        SteamFluidizedAshVendorSnapshot after = service.restore(before);
        quantity(LocalDate.of(2026, 11, 4), "bottomAshOut02Ton");
        assertThrows(BusinessException.class, () -> service.restore(after));
        assertEquals("제이에이그린", name(2026, 11, 60));
    }

    @Test
    @DisplayName("슬러지위탁 업체도 같은 방식으로 바꾼다")
    void sludgeVendors() {
        YearMonth month = YearMonth.of(2026, 11);
        quantity(LocalDate.of(2026, 11, 4), "sludgeOutsource02Ton");
        assertThrows(BusinessException.class, () -> service.remove(month, 82));
        service.remove(month, 81);
        assertEquals("", name(2026, 11, 81));
        assertEquals("에덴녹화", name(2026, 10, 81));
        assertEquals(81, service.add(month, Kind.SLUDGE, "새농장", null).sheetRowNo());
        assertEquals("슬러지위탁 - 새농장", SteamFluidizedAshVendorService.itemLabel(81, name(2026, 12, 81)));
        assertThrows(BusinessException.class, () -> service.add(month, Kind.SLUDGE, "열두번째", null));
    }

    @Test
    @DisplayName("파일의 업체: 같은 이름은 순서가 달라도 제 칸, 새 이름은 빠진 업체의 칸, 넘치면 반출량 없는 줄부터 뺀다")
    void assignFileVendors() {
        Map<Integer, String> current = service.namesOf(YearMonth.of(2026, 11));
        Map<Integer, FileVendor> assigned = SteamFluidizedAshVendorService.assign(Kind.BOTTOM, current, List.of(
                new FileVendor(70, "새롬산업", true), new FileVendor(71, "새업체", true), new FileVendor(72, "하이콘코리아", false)));
        assertEquals(70, assigned.get(61).sheetRow());
        assertEquals(71, assigned.get(60).sheetRow());
        assertEquals(72, assigned.get(59).sheetRow());
        assertEquals(null, assigned.get(62));

        List<FileVendor> five = new ArrayList<>(List.of(new FileVendor(1, "가", true), new FileVendor(2, "나", false),
                new FileVendor(3, "다", true), new FileVendor(4, "라", true), new FileVendor(5, "마", true)));
        assertEquals(4, SteamFluidizedAshVendorService.assign(Kind.BOTTOM, current, five).size());
        five.set(1, new FileVendor(2, "나", true));
        assertThrows(BusinessException.class, () -> SteamFluidizedAshVendorService.assign(Kind.BOTTOM, current, five));
    }
}
