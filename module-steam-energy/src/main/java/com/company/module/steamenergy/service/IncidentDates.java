package com.company.module.steamenergy.service;

import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 사고·정비 이력의 일자 표기를 하나로 맞춘다.
 *
 * <ul>
 *   <li>하루: {@code 2026-05-19}</li>
 *   <li>여러 날: {@code 2026-05-19~05-20} (해를 넘기면 {@code 2026-12-30~2027-01-02})</li>
 * </ul>
 *
 * 화면 입력과 엑셀에는 {@code 5/19~20}, {@code 5/31~6/2}, {@code 5월 19일}, {@code 2026.5.19}, 엑셀 날짜 숫자가 섞여 들어온다.
 * 연도가 없으면 그 기록의 연도로 본다. 날짜로 읽을 수 없는 글자는 고치지 않고 그대로 둔다.
 */
public final class IncidentDates {

    private static final Pattern RANGE = Pattern.compile("\\s*[~～∼〜]\\s*");
    private static final Pattern DAY = Pattern.compile(
            "(?:(?:(\\d{4}|\\d{2})\\s*[-./년]\\s*)?(\\d{1,2})\\s*[-./월]\\s*)?(\\d{1,2})\\s*[일.]?(?:[ T]+0{1,2}:00(?::00(?:\\.0+)?)?)?");
    private static final Pattern EXCEL_SERIAL = Pattern.compile("[3-6]\\d{4}(?:\\.0+)?");

    private IncidentDates() {}

    public static String normalize(String text, Integer year) {
        if (text == null || text.isBlank() || year == null) return text;
        String[] parts = RANGE.split(text.trim(), -1);
        if (parts.length > 2) return text;
        try {
            LocalDate from = parse(parts[0], year, null);
            if (from == null) return text;
            if (parts.length == 1) return from.toString();
            LocalDate to = parse(parts[1], from.getYear(), from);
            if (to == null || to.isBefore(from)) return text;
            if (to.equals(from)) return from.toString();
            return from + "~" + (to.getYear() == from.getYear() ? to.toString().substring(5) : to.toString());
        } catch (DateTimeException notADate) {
            return text;
        }
    }

    /** from 이 있으면 끝 날짜 — 월이 없으면 시작 월, 연도가 없고 시작보다 앞이면 다음 해(12/30~1/2)로 본다. */
    private static LocalDate parse(String raw, int year, LocalDate from) {
        String text = raw.trim();
        if (EXCEL_SERIAL.matcher(text).matches()) return LocalDate.of(1899, 12, 30).plusDays((long) Double.parseDouble(text));
        Matcher m = DAY.matcher(text);
        if (!m.matches()) return null;
        int day = Integer.parseInt(m.group(3));
        if (m.group(2) == null) return from == null ? null : from.withDayOfMonth(day);
        int month = Integer.parseInt(m.group(2));
        if (m.group(1) != null) {
            int given = Integer.parseInt(m.group(1));
            return LocalDate.of(given < 100 ? 2000 + given : given, month, day);
        }
        LocalDate date = LocalDate.of(year, month, day);
        return from != null && month < from.getMonthValue() ? date.plusYears(1) : date;
    }
}
