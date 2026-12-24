package com.company.module.security_log.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

/**
 * 메일 서버 설정 저장 / 연결 확인 / 테스트 메일 (화면의 지금 입력값)
 * - smtpPassword 를 비우면 저장된 비밀번호를 그대로 씀
 * - testTo 는 [테스트 메일 보내기] 에서만 씀 (저장하지 않음)
 */
@Getter
@Setter
public class DlpMailServerSaveRequest {

    @NotBlank(message = "메일 서버 주소를 입력해 주세요.")
    @Size(max = 200, message = "메일 서버 주소는 200자까지 입력할 수 있습니다.")
    @Pattern(regexp = "^[A-Za-z0-9.\\-]+$", message = "메일 서버 주소는 영문·숫자·점(.)·하이픈(-)만 쓸 수 있습니다. (예: smtp.company.co.kr)")
    private String smtpHost;

    @NotNull(message = "포트를 입력해 주세요.")
    @Min(value = 1, message = "포트는 1~65535 입니다.")
    @Max(value = 65535, message = "포트는 1~65535 입니다.")
    private Integer smtpPort;

    /** NONE / STARTTLS / SSL */
    @NotBlank(message = "암호화 방식을 골라 주세요.")
    @Pattern(regexp = "^(NONE|STARTTLS|SSL)$", message = "암호화 방식은 없음 / STARTTLS / SSL 중 하나입니다.")
    private String securityType;

    /** Y = 계정·비밀번호로 로그인, N = 로그인 없이 보냄 */
    @NotBlank(message = "로그인 사용 여부를 골라 주세요.")
    @Pattern(regexp = "^[YN]$", message = "로그인 사용 여부는 Y 또는 N 입니다.")
    private String authYn;

    @Size(max = 200, message = "로그인 계정은 200자까지 입력할 수 있습니다.")
    private String smtpUsername;

    /** 새 비밀번호 (비우면 기존 비밀번호 그대로) */
    @Size(max = 200, message = "비밀번호는 200자까지 입력할 수 있습니다.")
    private String smtpPassword;

    @NotBlank(message = "보내는 주소를 입력해 주세요.")
    @Size(max = 200, message = "보내는 주소는 200자까지 입력할 수 있습니다.")
    private String fromAddr;

    @Size(max = 100, message = "보내는 사람 이름은 100자까지 입력할 수 있습니다.")
    private String fromName;

    @NotNull(message = "연결 제한 시간을 입력해 주세요.")
    @Min(value = 3, message = "연결 제한 시간은 3~60초 입니다.")
    @Max(value = 60, message = "연결 제한 시간은 3~60초 입니다.")
    private Integer timeoutSec;

    /** 회사 메일 도메인 (쉼표 구분, 예: company.co.kr) */
    @Size(max = 1000, message = "회사 메일 도메인은 1000자까지 입력할 수 있습니다.")
    private String allowedDomains;

    /** [테스트 메일 보내기] 받는 주소 (회사 메일 1곳) */
    @Size(max = 200, message = "테스트 메일 받는 주소는 200자까지 입력할 수 있습니다.")
    private String testTo;
}
