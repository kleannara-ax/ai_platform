package com.company.module.security_log.dto;

import lombok.Builder;
import lombok.Getter;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** 메일 알림 관리 화면 (메일 서버 상태 + 규칙 목록 + 자리표시 안내) */
@Getter
@Builder
public class DlpMailRuleResponse {

    /** 메일 서버(SMTP) 설정 여부 (화면 값, 없으면 서버 환경 변수) */
    private boolean smtpReady;
    /** 보내는 주소 (화면 값, 없으면 SECLOG_MAIL_FROM → SMTP 계정) */
    private String fromAddr;
    /** 받을 수 있는 회사 메일 도메인 (화면 값, 없으면 SECLOG_MAIL_ALLOWED_DOMAINS - 비어 있으면 아무 데도 보내지 않음) */
    private List<String> allowedDomains;
    /** 제목·본문에 쓸 수 있는 자리표시 (예: {부서} = 부서) */
    private List<Placeholder> placeholders;
    /** 생성형 AI 위험도 상 알림 규칙의 자리표시 (1명당 1통) */
    private List<Placeholder> aiPlaceholders;
    /** 대상 종류별 자리표시 (KAKAO_END / KAKAO_START / KAKAO_UNAPPROVED / USB_UNREG / PI_OFFLINE / AI_RISK) */
    private Map<String, List<Placeholder>> kindPlaceholders;
    /** [규칙 추가]에서 고를 수 있는 대상 종류 */
    private List<Kind> kinds;
    /** 24_dlp_mail_rule_cond.sql 적용 여부 (false = 카카오톡 승인 종료 규칙만 만들 수 있음) */
    private boolean condReady;
    private List<Rule> rules;

    @Getter
    @Builder
    public static class Placeholder {
        private String key;
        private String desc;
    }

    @Getter
    @Builder
    public static class Kind {
        private String key;
        private String name;
        /** true = 직접 [메일 보내기] (대상 월 기준), false = 매일 정한 시각 자동 */
        private boolean manual;
    }

    @Getter
    @Builder
    public static class Rule {
        private Long mailRuleId;
        /** SQL 로 넣은 기본 규칙 여부 */
        private boolean basic;
        /** 기본 '생성형 AI 위험도 상 알림' 규칙 (삭제 불가) */
        private boolean aiHigh;
        private String kindName;
        /** true = 직접 [메일 보내기] */
        private boolean manual;
        /** 받는 사람 방식 (SELF 해당 인원 본인 / FIXED 규칙에 정한 주소) */
        private String toMode;
        private Integer minCount;
        private Integer minDays;
        private String riskLevels;
        private String actionFilter;
        /** 조건 한 줄 (예: 미접속 7일 이상 · 조치 미조치·보류) */
        private String condText;
        /** 대상 종류 (KAKAO_END / KAKAO_START / KAKAO_UNAPPROVED / USB_UNREG / PI_OFFLINE / AI_RISK) */
        private String kind;
        private String ruleName;
        private Integer offsetDays;
        /** 예: 신청 종료일 + 1일 */
        private String offsetText;
        private String sendTime;
        private String toAddrs;
        private String ccAddrs;
        private String subjectTpl;
        private String bodyTpl;
        private String useYn;
        private LocalDate startDate;
        private LocalDateTime lastRunAt;
        private String lastRunResult;
        /** 보낼 차례인데 아직 못 보낸 사람 수 (실패·메일 서버 미설정 포함) */
        private long pendingCount;
        private long sentCount;
        private long failCount;
    }
}
