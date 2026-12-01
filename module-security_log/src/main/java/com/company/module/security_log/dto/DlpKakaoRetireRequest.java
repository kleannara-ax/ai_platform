package com.company.module.security_log.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDate;

/** 카카오톡 승인 대장 퇴사 처리 (같은 사람의 신청중 줄 모두) */
@Getter
@Setter
public class DlpKakaoRetireRequest {

    /** 퇴사일 (이 날까지 승인 유효, 다음 날부터 사용 인원·메일 대상에서 빠짐) */
    @NotNull(message = "퇴사일을 입력해 주세요.")
    private LocalDate retireDate;
}
