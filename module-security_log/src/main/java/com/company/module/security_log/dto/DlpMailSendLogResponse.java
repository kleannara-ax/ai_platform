package com.company.module.security_log.dto;

import com.company.module.security_log.entity.SecLogDlpAiMailLog;
import com.company.module.security_log.entity.SecLogDlpMailSendLog;
import lombok.Builder;
import lombok.Getter;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** 메일 알림 보낸 기록 1행 */
@Getter
@Builder
public class DlpMailSendLogResponse {

    private Long mailSendLogId;
    private Long mailRuleId;
    private String ruleName;
    private String deptName;
    private String userName;
    private LocalDate endDate;
    private String toAddrs;
    private String ccAddrs;
    private String subject;
    private String body;
    private String sendStatus;
    private Integer tryCount;
    private LocalDateTime sentAt;
    private LocalDateTime lastTryAt;
    private String errorMessage;
    /** 기록 종류 (KAKAO = 자동 규칙 / MANUAL = 직접 보낸 규칙, 대상 월 기준) · MANUAL 이면 대상 월 */
    private String kind;
    private String targetYm;

    public static DlpMailSendLogResponse from(SecLogDlpMailSendLog l, String ruleName) {
        return DlpMailSendLogResponse.builder()
                .mailSendLogId(l.getMailSendLogId()).mailRuleId(l.getMailRuleId()).ruleName(ruleName)
                .deptName(l.getDeptName()).userName(l.getUserName()).endDate(l.getEndDate())
                .toAddrs(l.getToAddrs()).ccAddrs(l.getCcAddrs()).subject(l.getSubject()).body(l.getBody())
                .sendStatus(l.getSendStatus()).tryCount(l.getTryCount()).sentAt(l.getSentAt()).lastTryAt(l.getLastTryAt())
                .errorMessage(l.getErrorMessage()).kind("KAKAO").build();
    }

    /** 직접 보낸 규칙 기록 (생성형 AI·카카오톡 미승인·USB 미등록·장기 미접속, 보낼 때마다 1행, 시도 1회) */
    public static DlpMailSendLogResponse fromAi(SecLogDlpAiMailLog l, String ruleName) {
        return DlpMailSendLogResponse.builder()
                .mailSendLogId(l.getAiMailLogId()).mailRuleId(l.getMailRuleId()).ruleName(ruleName)
                .deptName(l.getDeptName()).userName(l.getUserName())
                .toAddrs(l.getToAddr()).ccAddrs(l.getCcAddrs()).subject(l.getSubject()).body(l.getBody())
                .sendStatus(l.getSendStatus()).tryCount(1)
                .sentAt(SecLogDlpAiMailLog.SENT.equals(l.getSendStatus()) ? l.getTryAt() : null).lastTryAt(l.getTryAt())
                .errorMessage(l.getErrorMessage()).kind("MANUAL").targetYm(l.getTargetYm()).build();
    }
}
