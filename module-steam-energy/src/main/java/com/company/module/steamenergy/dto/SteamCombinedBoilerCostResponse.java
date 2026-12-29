package com.company.module.steamenergy.dto;

import com.company.module.steamenergy.service.CombinedBoilerPricing;

import java.math.BigDecimal;
import java.util.List;

/**
 * 복합보일러 한 달 비용 — 구간(BSCⅠ · BSCⅡ · ASC)별 물량·단가·비용과 보증량 미달분. 비용 단위는 원.
 *
 * @param applicable        구간 단가를 쓰는 달인지 (새 계약이고 단가·보증량이 등록됨). false 면 나머지 값은 없다
 * @param closed            달이 끝났는지 — 끝난 달만 미달분을 월 비용에 넣는다
 * @param shortfallCost     보증량 미달분 비용 (진행 중인 달은 지금 멈췄을 때의 값)
 * @param chargedShortfall  월 비용에 넣을 미달분 (진행 중인 달은 0)
 */
public record SteamCombinedBoilerCostResponse(
        int year, int month, boolean applicable, boolean closed,
        BigDecimal totalTon, BigDecimal guaranteeTon,
        BigDecimal usageCost, BigDecimal shortfallCost, BigDecimal chargedShortfall,
        List<Tier> tiers) {

    /** contractTon · shortTon 은 ASC 에는 없다(null) */
    public record Tier(String name, BigDecimal contractTon, BigDecimal usedTon, BigDecimal shortTon,
                       BigDecimal unitPrice, BigDecimal usageCost, BigDecimal shortfallCost) {

        private static Tier guaranteed(String name, BigDecimal contract, BigDecimal used, BigDecimal price) {
            BigDecimal shortTon = contract.subtract(used);
            return new Tier(name, contract, used, shortTon, price, used.multiply(price), shortTon.multiply(price));
        }
    }

    public static SteamCombinedBoilerCostResponse notApplicable(int year, int month) {
        return new SteamCombinedBoilerCostResponse(year, month, false, false, null, null, null, null, null, List.of());
    }

    public static SteamCombinedBoilerCostResponse of(int year, int month, boolean closed, BigDecimal total, CombinedBoilerPricing pricing) {
        Tier first = Tier.guaranteed("BSCⅠ", pricing.bsc1Ton(), pricing.bsc1Used(total), pricing.bsc1Price());
        Tier second = Tier.guaranteed("BSCⅡ", pricing.bsc2Ton(), pricing.bsc2Used(total), pricing.bsc2Price());
        BigDecimal excess = pricing.ascUsed(total);
        Tier asc = new Tier("ASC", null, excess, null, pricing.ascPrice(), excess.multiply(pricing.ascPrice()), BigDecimal.ZERO);
        BigDecimal shortfall = first.shortfallCost().add(second.shortfallCost());
        return new SteamCombinedBoilerCostResponse(year, month, true, closed, total, pricing.guarantee(),
                pricing.usageCost(total), shortfall, closed ? shortfall : BigDecimal.ZERO, List.of(first, second, asc));
    }
}
