-- ============================================================
-- module-security_log : 23_dlp_user_mail_addr.sql
-- DLP 관리 > 메일 알림 관리 - 생성형 AI 위험도 상 알림의 사람별 메일 주소 (직접 입력한 주소 저장)
--   - [메일 보내기] 창에서 받는 사람 주소를 직접 고쳐 보내면 그 사람(사용자 키) 주소로 저장
--   - 다음에 창을 열면 저장된 주소를 먼저 채움 (없으면 아이디@회사 메일 도메인)
--   - 회사 메일 도메인 주소만 저장 (회사 밖 주소는 저장·발송 안 됨)
--
-- 대상 DB : MariaDB 10.11+ (utf8mb4)
-- 재실행  : 가능 (CREATE TABLE IF NOT EXISTS, 기본 데이터 INSERT 없음)
-- 주의    : DROP / TRUNCATE / DELETE / ALTER 없음, FK 없음 (core 테이블 참조 없음)
-- 선행    : 22_dlp_ai_mail.sql
-- ============================================================

SET NAMES utf8mb4;

-- ------------------------------------------------------------
-- 23-1. 사람별 메일 주소 (사용자 키당 1행, 다시 고치면 같은 행을 수정)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sec_log_dlp_user_mail_addr (
    USER_MAIL_ADDR_ID  BIGINT        NOT NULL AUTO_INCREMENT COMMENT '사람별 메일 주소 ID',
    USER_KEY           VARCHAR(200)  NOT NULL                COMMENT '사람 구분 값 (보고서 06 의 사용자 키 = 아이디, 없으면 이름)',
    USER_ID            VARCHAR(200)  NULL                    COMMENT '아이디 (저장할 때 값)',
    DEPT_NAME          VARCHAR(200)  NULL                    COMMENT '부서 (저장할 때 값)',
    USER_NAME          VARCHAR(200)  NULL                    COMMENT '이름 (저장할 때 값)',
    MAIL_ADDR          VARCHAR(200)  NOT NULL                COMMENT '메일 주소 (직접 입력, 회사 메일 도메인만)',

    CREATED_AT         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY         BIGINT        NULL                    COMMENT '생성자 ID (core 사용자 ID 값, FK 없음)',
    UPDATED_AT         DATETIME      NULL                    COMMENT '수정일시',
    UPDATED_BY         BIGINT        NULL                    COMMENT '수정자 ID',
    DELETED_YN         CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '삭제 여부 (Y/N, 소프트 삭제)',
    DELETED_AT         DATETIME      NULL                    COMMENT '삭제일시',
    DELETED_BY         BIGINT        NULL                    COMMENT '삭제자 ID',

    PRIMARY KEY (USER_MAIL_ADDR_ID),
    UNIQUE KEY UK_SEC_LOG_DLP_USER_MAIL_ADDR_KEY (USER_KEY)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='보안로그 DLP 관리 - 사람별 메일 주소 (생성형 AI 위험도 상 알림에서 직접 입력한 주소)';
