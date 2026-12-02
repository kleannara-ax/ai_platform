package com.company.module.security_log.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.util.List;
import java.util.Map;

/** 생성형 AI 위험도 상 알림 보내기 (대상 월 + 고른 사람) */
@Getter
@Setter
public class DlpAiMailSendRequest {

    @NotBlank(message = "대상 월을 골라 주세요.")
    @Pattern(regexp = "^\\d{6}$", message = "대상 월은 YYYYMM 형식입니다.")
    private String targetYm;

    @NotEmpty(message = "보낼 사람을 1명 이상 골라 주세요.")
    @Size(max = 10, message = "한 번에 10명까지 보낼 수 있습니다.")
    private List<String> userKeys;

    /** 받는 사람 주소 (사용자 키 → 주소, 창에서 직접 고친 값). 없으면 저장된 주소 → 아이디@회사 메일 도메인 */
    private Map<String, String> toAddrs;
}
