-- ============================================================
-- module-security_log : 22_dlp_ai_mail.sql
-- DLP 관리 > 메일 알림 관리 - '생성형 AI 위험도 상 알림' 메일 규칙 (수동 전용)
--   - 대상: DLP 보고서 06 생성형 AI 업로드 파일 내역(이용 빈도 상위 10명) 중 보안 위험도 '상'인 사람
--           (직접 지정 값 우선, 없으면 자동 제안 값)
--   - 받는 사람: 그 사람 본인 1명당 1통 (주소 = 아이디@회사 메일 도메인 첫 번째, 아이디에 @ 가 있으면 그대로)
--   - 자동 발송 없음: 관리자가 [메일 보내기]를 눌러 대상 월·대상자를 고른 뒤 보냄, 같은 사람에게 다시 보내기 가능
--   - 보낸 기록 = sec_log_dlp_ai_mail_log (보낼 때마다 1행)
--
-- 대상 DB : MariaDB 10.11+ (utf8mb4)
-- 재실행  : 가능 (CREATE TABLE IF NOT EXISTS, INSERT IGNORE + UK_SEC_LOG_DLP_MAIL_RULE_KEY)
--           화면에서 바꾼 규칙(제목·본문·참조)은 덮어쓰지 않음
-- 주의    : DROP / TRUNCATE / DELETE / ALTER 없음, core 테이블 FK 없음
--           (FK 는 모듈 테이블 sec_log_dlp_mail_rule 만 참조)
-- 선행    : 19_dlp_mail_rule.sql
-- ============================================================

SET NAMES utf8mb4;

-- ------------------------------------------------------------
-- 22-1. 생성형 AI 위험도 상 알림 보낸 기록 (보낼 때마다 1행, 다시 보내면 새 행)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sec_log_dlp_ai_mail_log (
    AI_MAIL_LOG_ID   BIGINT        NOT NULL AUTO_INCREMENT COMMENT '생성형 AI 위험도 알림 보낸 기록 ID',
    MAIL_RULE_ID     BIGINT        NOT NULL                COMMENT '메일 알림 규칙 ID (sec_log_dlp_mail_rule, RULE_KEY = AI_HIGH)',
    TARGET_YM        CHAR(6)       NOT NULL                COMMENT '대상 월 (YYYYMM, DLP 보고서 모니터링 월)',
    USER_KEY         VARCHAR(200)  NOT NULL                COMMENT '사람 구분 값 (보고서 06 의 사용자 키 = 아이디, 없으면 이름)',
    USER_ID          VARCHAR(200)  NULL                    COMMENT '아이디 (보낼 때 값)',
    DEPT_NAME        VARCHAR(200)  NULL                    COMMENT '부서 (보낼 때 값)',
    USER_NAME        VARCHAR(200)  NULL                    COMMENT '이름 (보낼 때 값)',
    RISK             VARCHAR(5)    NOT NULL                COMMENT '보낼 때 보안 위험도 (상)',
    TO_ADDR          VARCHAR(300)  NOT NULL                COMMENT '받는 사람 (본인 주소, 보낼 때 값)',
    CC_ADDRS         VARCHAR(1000) NULL                    COMMENT '참조 (보낼 때 값)',
    SUBJECT          VARCHAR(500)  NOT NULL                COMMENT '메일 제목 (자리표시를 채운 값)',
    BODY             VARCHAR(4000) NOT NULL                COMMENT '메일 본문 (자리표시를 채운 값)',
    SEND_STATUS      VARCHAR(10)   NOT NULL                COMMENT '발송 결과 (SENT 보냄 / FAIL 실패)',
    TRY_AT           DATETIME      NOT NULL                COMMENT '보낸(시도한) 일시',
    ERROR_MESSAGE    VARCHAR(1000) NULL                    COMMENT '실패 사유',

    CREATED_AT       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY       BIGINT        NULL                    COMMENT '생성자 ID (보낸 관리자, core 사용자 ID 값, FK 없음)',
    UPDATED_AT       DATETIME      NULL                    COMMENT '수정일시',
    UPDATED_BY       BIGINT        NULL                    COMMENT '수정자 ID',
    DELETED_YN       CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '삭제 여부 (Y/N, 소프트 삭제)',
    DELETED_AT       DATETIME      NULL                    COMMENT '삭제일시',
    DELETED_BY       BIGINT        NULL                    COMMENT '삭제자 ID',

    PRIMARY KEY (AI_MAIL_LOG_ID),
    INDEX IDX_SEC_LOG_DLP_AI_MAIL_YM_USER (TARGET_YM, USER_KEY),
    INDEX IDX_SEC_LOG_DLP_AI_MAIL_TRY (DELETED_YN, TRY_AT),
    CONSTRAINT FK_SEC_LOG_DLP_AI_MAIL_RULE FOREIGN KEY (MAIL_RULE_ID) REFERENCES sec_log_dlp_mail_rule (MAIL_RULE_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='보안로그 DLP 관리 - 생성형 AI 위험도 상 알림 보낸 기록 (수동 발송)';

-- ------------------------------------------------------------
-- 22-2. 규칙 1개: 생성형 AI 위험도 상 알림 (수동 전용 - 사용 여부 N, 보내는 날·시각·받는 사람 칸은 쓰지 않음)
--       이미 있으면 덮어쓰지 않음 → 화면(DLP 관리 > 메일 알림 관리)에서 제목·본문·참조 변경
-- ------------------------------------------------------------
INSERT IGNORE INTO sec_log_dlp_mail_rule
    (RULE_KEY, RULE_NAME, OFFSET_DAYS, SEND_TIME, TO_ADDRS, CC_ADDRS, SUBJECT_TPL, BODY_TPL, USE_YN, START_DATE, CREATED_BY)
VALUES ('AI_HIGH', '생성형 AI 위험도 상 알림', 0, '00:00', '', NULL,
        '[정보보안] 생성형 AI 업로드 파일 보안 위험도 안내 - {부서} {이름}',
        CONCAT('{부서} {이름}님, 안녕하세요.', CHAR(10), CHAR(10),
               'DLP 모니터링 결과 {대상월} 생성형 AI 서비스에 올린 파일 중 회사 식별정보가 포함된 파일이 확인되어 안내드립니다.', CHAR(10), CHAR(10),
               '- 업로드 건 수: {건수}건', CHAR(10),
               '- 보안 위험도: {위험도}', CHAR(10),
               '- 판정 이유: {판정이유}', CHAR(10),
               '- 주요 업로드 파일: {주요파일}', CHAR(10),
               '- 사용 서비스: {사용서비스}', CHAR(10), CHAR(10),
               '회사 정보가 담긴 파일은 외부 생성형 AI 서비스에 올리지 않도록 주의 부탁드립니다.', CHAR(10), CHAR(10),
               '정보보안 담당자 드림'),
        'N', CURDATE(), NULL);
