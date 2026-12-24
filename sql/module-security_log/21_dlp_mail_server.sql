-- ============================================================
-- module-security_log : 21_dlp_mail_server.sql
-- DLP 관리 > 메일 알림 관리 > 메일 서버 설정 (화면에서 관리자가 직접 등록·변경)
--   - 메일 서버(SMTP) 정보가 바뀌어도 서버 재시작·환경 변수 수정 없이 화면에서 바꿈
--   - 1행만 사용 (CONFIG_KEY = 'DEFAULT', 화면에서 처음 저장할 때 생김)
--   - 로그인 비밀번호는 암호화해서 저장 (AES-GCM, 키 = 서버 환경 변수 SECLOG_MAIL_SECRET_KEY)
--     → 키가 없으면 비밀번호 저장 불가, 키를 바꾸면 화면에서 비밀번호를 다시 넣어야 함
--   - 화면 값이 없으면 예전처럼 서버 환경 변수(SPRING_MAIL_*, SECLOG_MAIL_FROM, SECLOG_MAIL_ALLOWED_DOMAINS) 사용
--
-- 대상 DB : MariaDB 10.11+ (utf8mb4)
-- 재실행  : 가능 (CREATE TABLE IF NOT EXISTS, 기본 데이터 INSERT 없음)
-- 주의    : DROP / TRUNCATE / DELETE / ALTER 없음, FK 없음 (core 테이블 참조 없음)
-- 선행    : 19_dlp_mail_rule.sql
-- ============================================================

SET NAMES utf8mb4;

-- ------------------------------------------------------------
-- 21-1. 메일 서버 설정 (1행)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sec_log_dlp_mail_server (
    MAIL_SERVER_ID     BIGINT        NOT NULL AUTO_INCREMENT COMMENT '메일 서버 설정 ID',
    CONFIG_KEY         VARCHAR(20)   NOT NULL                COMMENT '설정 구분값 (항상 DEFAULT, 1행만 사용)',
    SMTP_HOST          VARCHAR(200)  NOT NULL                COMMENT '메일 서버 주소 (예: smtp.company.co.kr 또는 IP)',
    SMTP_PORT          INT           NOT NULL                COMMENT '메일 서버 포트 (보통 25 / 587 / 465)',
    SECURITY_TYPE      VARCHAR(10)   NOT NULL DEFAULT 'STARTTLS' COMMENT '암호화 방식 (NONE 없음 / STARTTLS / SSL)',
    AUTH_YN            CHAR(1)       NOT NULL DEFAULT 'Y'    COMMENT '로그인 사용 여부 (Y = 계정·비밀번호로 로그인, N = 로그인 없이 보냄 - 서버가 IP 허용한 경우)',
    SMTP_USERNAME      VARCHAR(200)  NULL                    COMMENT '로그인 계정 (메일 발송 전용 계정 권장)',
    SMTP_PASSWORD_ENC  VARCHAR(1000) NULL                    COMMENT '로그인 비밀번호 (암호화한 값, 화면에 다시 보이지 않음)',
    FROM_ADDR          VARCHAR(200)  NOT NULL                COMMENT '보내는 주소',
    FROM_NAME          VARCHAR(100)  NULL                    COMMENT '보내는 사람 이름 (없으면 DLP 모니터링)',
    TIMEOUT_SEC        INT           NOT NULL DEFAULT 10     COMMENT '연결 제한 시간 (초, 3~60)',
    ALLOWED_DOMAINS    VARCHAR(1000) NULL                    COMMENT '받는 사람·참조로 쓸 수 있는 회사 메일 도메인 (쉼표 구분, 비우면 환경 변수 값)',
    LAST_TEST_AT       DATETIME      NULL                    COMMENT '마지막 연결 확인·테스트 메일 일시',
    LAST_TEST_RESULT   VARCHAR(1000) NULL                    COMMENT '마지막 연결 확인·테스트 메일 결과 한 줄',

    CREATED_AT         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY         BIGINT        NULL                    COMMENT '생성자 ID (core 사용자 ID 값, FK 없음)',
    UPDATED_AT         DATETIME      NULL                    COMMENT '수정일시',
    UPDATED_BY         BIGINT        NULL                    COMMENT '수정자 ID',
    DELETED_YN         CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '삭제 여부 (Y/N, 소프트 삭제)',
    DELETED_AT         DATETIME      NULL                    COMMENT '삭제일시',
    DELETED_BY         BIGINT        NULL                    COMMENT '삭제자 ID',

    PRIMARY KEY (MAIL_SERVER_ID),
    UNIQUE KEY UK_SEC_LOG_DLP_MAIL_SERVER_KEY (CONFIG_KEY)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='보안로그 DLP 관리 - 메일 서버 설정 (화면 등록, 1행)';
