package com.company.module.steamenergy.dto;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.util.List;

/** 유동상 세부 운영내역 — 보일러 정비로 멈춘 날 표시 */
@Getter
@Setter
@NoArgsConstructor
public class SteamFluidizedBoilerStopRequest {

    @NotEmpty(message = "일자는 필수입니다.")
    @Size(max = 31, message = "한 번에 31일까지 바꿀 수 있습니다.")
    private List<LocalDate> dates;

    /** true = 보일러 정비(고정비 없음), false = 해제 */
    private boolean stopped;
}
