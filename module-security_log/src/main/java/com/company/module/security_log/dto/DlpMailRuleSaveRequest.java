package com.company.module.security_log.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

/** 메일 알림 규칙 등록·수정 */
@Getter
@Setter
public class DlpMailRuleSaveRequest {

    @NotBlank(message = "규칙 이름을 입력해 주세요.")
    @Size(max = 100, message = "규칙 이름은 100자까지 입력할 수 있습니다.")
    private String ruleName;

    /** 보내는 날 = 신청 종료일 + N일 (음수 = 종료일 전) */
    @NotNull(message = "보내는 날(신청 종료일 기준 일수)을 입력해 주세요.")
    @Min(value = -90, message = "보내는 날은 신청 종료일 90일 전부터 90일 후까지 정할 수 있습니다.")
    @Max(value = 90, message = "보내는 날은 신청 종료일 90일 전부터 90일 후까지 정할 수 있습니다.")
    private Integer offsetDays;

    @NotBlank(message = "보내는 시각을 입력해 주세요.")
    @Pattern(regexp = "^([01]\\d|2[0-3]):[0-5]\\d$", message = "보내는 시각은 HH:MM (예: 11:00) 형식입니다.")
    private String sendTime;

    /** 받는 사람 (비어 있으면 규칙을 켤 수 없음 - useYn = N 으로만 저장) */
    @Size(max = 1000, message = "받는 사람은 1000자까지 입력할 수 있습니다.")
    private String toAddrs;

    @Size(max = 1000, message = "참조는 1000자까지 입력할 수 있습니다.")
    private String ccAddrs;

    @NotBlank(message = "메일 제목을 입력해 주세요.")
    @Size(max = 300, message = "메일 제목은 300자까지 입력할 수 있습니다.")
    private String subjectTpl;

    @NotBlank(message = "메일 본문을 입력해 주세요.")
    @Size(max = 2000, message = "메일 본문은 2000자까지 입력할 수 있습니다.")
    private String bodyTpl;

    @Pattern(regexp = "^[YN]$", message = "사용 여부는 Y 또는 N 입니다.")
    private String useYn;

    /** 대상 종류 (KAKAO_END / KAKAO_START / KAKAO_UNAPPROVED / USB_UNREG / PI_OFFLINE / AI_RISK). 없으면 추가 = KAKAO_END, 수정 = 조건 그대로 */
    @Size(max = 30, message = "대상 종류가 올바르지 않습니다.")
    private String targetKind;

    /** 받는 사람 방식 (SELF 해당 인원 본인 / FIXED 받는 사람 칸 주소) - 직접 보내는 종류만 */
    @Pattern(regexp = "^(SELF|FIXED)$", message = "받는 사람 방식은 SELF 또는 FIXED 입니다.")
    private String toMode;

    /** 조건: 건 수 N건 이상 (카카오톡 미승인 / USB 미등록 / 생성형 AI) */
    private Integer minCount;

    /** 조건: 미접속 N일 이상 (장기 미접속) */
    private Integer minDays;

    /** 조건: 보안 위험도 (생성형 AI, 쉼표로 여러 개 예: 상,중) */
    @Size(max = 20, message = "보안 위험도가 올바르지 않습니다.")
    private String riskLevels;

    /** 조건: 조치 구분(장기 미접속) / 승인 여부(USB) - 쉼표로 여러 개 */
    @Size(max = 200, message = "조치 구분이 올바르지 않습니다.")
    private String actionFilter;
}
