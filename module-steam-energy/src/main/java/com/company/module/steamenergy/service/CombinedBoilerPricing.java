package com.company.module.steamenergy.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;

/**
 * 복합보일러(SRF) 스팀 단가 — 그 달 누계 물량이 계약 구간을 넘을 때마다 단가를 바꾼다 (2026-11 새 계약).
 *
 * <pre>
 *   BSC 보증량 = 총 보증 물량 = BSCⅠ + BSCⅡ
 *   누계 0 ~ (보증량 − BSCⅡ 보증량)  : BSCⅠ = BSC 단가 × BSC 계수
 *   그 다음 ~ 보증량                  : BSCⅡ = BSCⅡ 단가 (계수 없음)
 *   보증량을 넘은 물량                : ASC   = ASC 단가 × ASC 계수
 *   보증량 미달                       : 못 채운 BSCⅠ · BSCⅡ 물량도 각각의 단가로 낸다
 * </pre>
 * 경계에 걸린 날은 두 단가를 물량으로 섞는다 (그 날 비용 ÷ 그 날 톤).
 */
public final class CombinedBoilerPricing {

    private static final int PRICE_SCALE = 6;   // COMBINED_UNIT_PRICE decimal(18,6)

    private final BigDecimal bsc1Ton;
    private final BigDecimal bsc2Ton;
    private final BigDecimal bsc1Price;
    private final BigDecimal bsc2Price;
    private final BigDecimal ascPrice;

    private CombinedBoilerPricing(BigDecimal bsc1Ton, BigDecimal bsc2Ton, BigDecimal bsc1Price, BigDecimal bsc2Price, BigDecimal ascPrice) {
        this.bsc1Ton = bsc1Ton;
        this.bsc2Ton = bsc2Ton;
        this.bsc1Price = bsc1Price;
        this.bsc2Price = bsc2Price;
        this.ascPrice = ascPrice;
    }

    /** 단가 입력 값으로 만든다. 꼭 필요한 값(보증량·BSC·ASC, BSCⅡ 물량이 있으면 BSCⅡ 단가)이 없으면 null. */
    public static CombinedBoilerPricing of(BigDecimal guarantee, BigDecimal bsc2Guarantee,
                                           BigDecimal bsc, BigDecimal bscFactor, BigDecimal bsc2,
                                           BigDecimal asc, BigDecimal ascFactor) {
        if (guarantee == null || guarantee.signum() <= 0 || bsc == null || asc == null) return null;
        BigDecimal second = bsc2Guarantee == null ? BigDecimal.ZERO : bsc2Guarantee.max(BigDecimal.ZERO).min(guarantee);
        if (second.signum() > 0 && bsc2 == null) return null;
        return new CombinedBoilerPricing(guarantee.subtract(second), second,
                withFactor(bsc, bscFactor), bsc2 == null ? BigDecimal.ZERO : bsc2, withFactor(asc, ascFactor));
    }

    /** 인보이스와 같이 단가 × 계수를 원 단위로 반올림한다 */
    private static BigDecimal withFactor(BigDecimal price, BigDecimal factor) {
        return factor == null ? price : price.multiply(factor).setScale(0, RoundingMode.HALF_UP);
    }

    /** 날짜 순 물량 → 날짜 순 단가. 물량이 없는 날은 그때까지의 누계에서 다음 톤에 붙을 단가. */
    public List<BigDecimal> dailyPrices(List<BigDecimal> tons) {
        List<BigDecimal> prices = new ArrayList<>(tons.size());
        BigDecimal used = BigDecimal.ZERO;
        for (BigDecimal ton : tons) {
            if (ton == null || ton.signum() <= 0) {
                prices.add(priceAt(used));
                continue;
            }
            BigDecimal next = used.add(ton);
            prices.add(usageCost(next).subtract(usageCost(used)).divide(ton, PRICE_SCALE, RoundingMode.HALF_UP));
            used = next;
        }
        return prices;
    }

    private BigDecimal priceAt(BigDecimal used) {
        if (used.compareTo(bsc1Ton) < 0) return bsc1Price;
        return used.compareTo(guarantee()) < 0 ? bsc2Price : ascPrice;
    }

    /** 누계 물량 전체의 사용 비용(원) — 미달분 제외 */
    public BigDecimal usageCost(BigDecimal total) {
        return bsc1Used(total).multiply(bsc1Price).add(bsc2Used(total).multiply(bsc2Price)).add(ascUsed(total).multiply(ascPrice));
    }

    public BigDecimal bsc1Used(BigDecimal total) { return total.min(bsc1Ton); }

    public BigDecimal bsc2Used(BigDecimal total) { return total.subtract(bsc1Ton).max(BigDecimal.ZERO).min(bsc2Ton); }

    public BigDecimal ascUsed(BigDecimal total) { return total.subtract(guarantee()).max(BigDecimal.ZERO); }

    public BigDecimal guarantee() { return bsc1Ton.add(bsc2Ton); }

    public BigDecimal bsc1Ton() { return bsc1Ton; }

    public BigDecimal bsc2Ton() { return bsc2Ton; }

    public BigDecimal bsc1Price() { return bsc1Price; }

    public BigDecimal bsc2Price() { return bsc2Price; }

    public BigDecimal ascPrice() { return ascPrice; }
}
