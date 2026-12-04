package com.company.module.security_log.dto;

import lombok.Builder;
import lombok.Getter;

import java.time.LocalDateTime;
import java.util.List;

/** 생성형 AI 위험도 상 알림 - 보내기 전 미리보기 (대상 월의 보고서 06 상위 10명 중 '상') */
@Getter
@Builder
public class DlpAiMailPreviewResponse {
    private String targetYm;
    private Long mailRuleId;
    private String ruleName;
    /** 규칙(22_dlp_ai_mail.sql)이 있는지 */
    private boolean ruleReady;
    /** 규칙이 켜져 있는지 (꺼져 있으면 보내기 막음) */
    private boolean ruleOn;
    private boolean smtpReady;
    private List<String> allowedDomains;
    private String ccAddrs;
    /** 06 상위 10명 수 (보고서 기준) */
    private int topCount;
    private List<Target> targets;

    @Getter
    @Builder
    public static class Target {
        private String userKey;
        private String deptName;
        private String userName;
        private String userId;
        private long count;
        private String risk;
        private boolean riskManual;
        private String riskReason;
        /** 본인 주소 (아이디@회사 메일 도메인), 만들 수 없으면 null */
        private String toAddr;
        /** 주소를 만들 수 없는 이유 */
        private String addrError;
        /** 자동으로 만든 주소 (아이디@회사 메일 도메인, 못 만들면 null) */
        private String autoAddr;
        /** 자동 주소를 만들 수 없는 이유 (저장 주소를 지우면 보일 이유) */
        private String autoError;
        /** toAddr 가 직접 입력해 저장한 주소인지 */
        private boolean savedAddr;
        private String subject;
        private String body;
        /** 이 달 이 사람에게 보낸(성공) 횟수 · 마지막 보낸 일시 */
        private int sentCount;
        private LocalDateTime lastSentAt;
        private String lastStatus;
    }
}
