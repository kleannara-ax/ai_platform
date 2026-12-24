package com.company.module.security_log.dto;

import lombok.Builder;
import lombok.Getter;

import java.time.LocalDateTime;
import java.util.List;

/** 메일 서버 설정 (관리자 화면용 - 비밀번호 값은 내보내지 않음) */
@Getter
@Builder
public class DlpMailServerResponse {

    /** 화면에서 저장한 설정이 있는지 */
    private boolean saved;
    /** 지금 메일을 보낼 때 쓰는 설정 (SCREEN 화면 값 / ENV 서버 환경 변수 / NONE 없음) */
    private String source;
    /** 지금 보낼 수 있는지 (메일 서버 정보가 있고, 로그인을 쓰면 비밀번호를 풀 수 있음) */
    private boolean ready;
    /** 보낼 수 없을 때 이유 한 줄 */
    private String notReadyReason;
    /** 비밀번호 암호화 키(SECLOG_MAIL_SECRET_KEY) 설정 여부 */
    private boolean secretKeyReady;

    private String smtpHost;
    private Integer smtpPort;
    private String securityType;
    private String authYn;
    private String smtpUsername;
    /** 비밀번호가 저장돼 있는지 (값은 보내지 않음) */
    private boolean passwordSaved;
    /** 저장된 비밀번호를 지금 키로 풀 수 있는지 */
    private boolean passwordUsable;
    private String fromAddr;
    private String fromName;
    private Integer timeoutSec;
    /** 화면에 저장한 회사 메일 도메인 (쉼표 구분 원문) */
    private String allowedDomains;
    /** 지금 적용 중인 회사 메일 도메인 (화면 값, 없으면 환경 변수 값) */
    private List<String> effectiveDomains;
    /** 도메인이 어디서 왔는지 (SCREEN / ENV / NONE) */
    private String domainSource;

    private LocalDateTime lastTestAt;
    private String lastTestResult;
    private LocalDateTime updatedAt;
}
