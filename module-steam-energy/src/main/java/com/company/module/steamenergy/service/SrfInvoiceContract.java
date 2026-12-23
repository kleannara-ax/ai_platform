package com.company.module.steamenergy.service;

import java.time.YearMonth;

/**
 * 복합보일러(SRF) 스팀 공급 계약 — 어느 달부터 새 양식(BSCⅠ · BSCⅡ · ASC)인지 한 곳에서 정한다.
 *
 * <ul>
 *   <li>2026-10 까지: BSC(단가 × 계수 × 공급량) + ASC. 누계 표는 6월~다음 해 5월.</li>
 *   <li>2026-11 부터: BSCⅠ(단가 × 계수 × 공급량) + BSCⅡ(단가 × 공급량, 계수 없음) + ASC. 누계 표는 11월~다음 해 10월.</li>
 * </ul>
 * 화면 쪽 기준은 js/srf-store.js 의 {@code isNewContract} 이다 — 바꾸면 같이 바꾼다.
 */
public final class SrfInvoiceContract {

    public static final YearMonth NEW_FROM = YearMonth.of(2026, 11);

    private SrfInvoiceContract() {
    }

    public static boolean isNew(int year, int month) {
        return !YearMonth.of(year, month).isBefore(NEW_FROM);
    }

    /** 연/월이 속한 새 계약 연도(11월 시작) */
    public static int contractYearOf(int year, int month) {
        return month >= 11 ? year : year - 1;
    }

    /** 새 계약 연도의 달 → 실제 연도 */
    public static int calendarYear(int contractYear, int month) {
        return month >= 11 ? contractYear : contractYear + 1;
    }
}
