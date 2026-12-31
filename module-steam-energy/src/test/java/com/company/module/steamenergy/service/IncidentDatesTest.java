package com.company.module.steamenergy.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;

class IncidentDatesTest {

    @ParameterizedTest
    @CsvSource({
            "5/19, 2026-05-19",
            "5/19~20, 2026-05-19~05-20",
            "5/31~6/2, 2026-05-31~06-02",
            "1/9~1/10, 2026-01-09~01-10",
            "5월 19일 ~ 20일, 2026-05-19~05-20",
            "2026-05-19, 2026-05-19",
            "2026-05-19~05-20, 2026-05-19~05-20",
            "2026-05-19 ~ 2026-05-20, 2026-05-19~05-20",
            "2026.5.19, 2026-05-19",
            "26.5.19, 2026-05-19",
            "2025-01-09 00:00:00, 2025-01-09",
            "46161, 2026-05-19",
            "5/19~19, 2026-05-19",
            "12/30~1/2, 2026-12-30~2027-01-02",
            "2026-12-30~2027-01-02, 2026-12-30~2027-01-02",
    })
    void unifiesDates(String input, String expected) {
        assertThat(IncidentDates.normalize(input, 2026)).isEqualTo(expected);
        assertThat(IncidentDates.normalize(expected, 2026)).isEqualTo(expected);
    }

    @ParameterizedTest
    @CsvSource({"미정", "13/40", "5/19~5", "5월 중순", "20", "2/30"})
    void keepsTextThatIsNotADate(String input) {
        assertThat(IncidentDates.normalize(input, 2026)).isEqualTo(input);
    }

    @Test
    void keepsEmpty() {
        assertThat(IncidentDates.normalize(null, 2026)).isNull();
        assertThat(IncidentDates.normalize("", 2026)).isEmpty();
    }
}
