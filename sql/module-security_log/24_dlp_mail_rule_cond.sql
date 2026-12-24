-- ============================================================
-- module-security_log : 24_dlp_mail_rule_cond.sql
-- DLP 관리 > 메일 알림 관리 - 규칙별 '대상 종류'와 조건 (규칙을 화면 [규칙 추가]로 직접 만들어 쓰기)
--   - 규칙 1개당 1행 (sec_log_dlp_mail_rule 1:1)
--   - 대상 종류 (TARGET_KIND)
--       KAKAO_END        카카오톡 승인 종료  (신청 종료일 ± N일, 매일 정한 시각 자동)
--       KAKAO_START      카카오톡 승인 시작  (신청 시작일 ± N일, 매일 정한 시각 자동)
--       KAKAO_UNAPPROVED 카카오톡 미승인 사용자 (보고서 02, 건 수 N건 이상, 직접 [메일 보내기])
--       USB_UNREG        USB 미등록 사용      (보고서 01, 건 수 N건 이상, 직접 [메일 보내기])
--       PI_OFFLINE       Privacy-I 장기 미접속 (보고서 04, 미접속 N일 이상 + 조치 구분, 직접 [메일 보내기])
--       AI_RISK          생성형 AI 위험도     (보고서 06, 위험도 + 건 수 N건 이상, 직접 [메일 보내기])
--   - 직접 보내는 종류의 보낸 기록 = sec_log_dlp_ai_mail_log (22번 표 함께 사용, RISK 칸 = 위험도, 다른 종류는 '-')
--   - 이 행이 없는 규칙은 화면·서버에서 기존처럼 처리 (AI_HIGH = AI_RISK 위험도 '상', 그 밖 = KAKAO_END)
--
-- 대상 DB : MariaDB 10.11+ (utf8mb4)
-- 재실행  : 가능 (CREATE TABLE IF NOT EXISTS, INSERT IGNORE + UK_SEC_LOG_DLP_MAIL_RULE_COND_RULE)
--           이미 있는 행(화면에서 바꾼 조건)은 덮어쓰지 않음
-- 주의    : DROP / TRUNCATE / DELETE / ALTER 없음, core 테이블 FK 없음
--           (FK 는 모듈 테이블 sec_log_dlp_mail_rule 만 참조)
-- 선행    : 19_dlp_mail_rule.sql, 22_dlp_ai_mail.sql
-- ============================================================

SET NAMES utf8mb4;

-- ------------------------------------------------------------
-- 24-1. 규칙별 대상 종류·조건 (규칙 1개당 1행)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sec_log_dlp_mail_rule_cond (
    MAIL_RULE_COND_ID  BIGINT        NOT NULL AUTO_INCREMENT COMMENT '메일 알림 규칙 조건 ID',
    MAIL_RULE_ID       BIGINT        NOT NULL                COMMENT '메일 알림 규칙 ID (sec_log_dlp_mail_rule, 1:1)',
    TARGET_KIND        VARCHAR(30)   NOT NULL                COMMENT '대상 종류 (KAKAO_END / KAKAO_START / KAKAO_UNAPPROVED / USB_UNREG / PI_OFFLINE / AI_RISK)',
    TO_MODE            VARCHAR(10)   NOT NULL DEFAULT 'SELF' COMMENT '받는 사람 방식 (SELF 해당 인원 본인 / FIXED 규칙에 정한 주소, 자동 종류는 FIXED)',
    MIN_COUNT          INT           NULL                    COMMENT '조건: 건 수 N건 이상 (KAKAO_UNAPPROVED / USB_UNREG / AI_RISK)',
    MIN_DAYS           INT           NULL                    COMMENT '조건: 미접속 N일 이상 (PI_OFFLINE)',
    RISK_LEVELS        VARCHAR(20)   NULL                    COMMENT '조건: 보안 위험도 (AI_RISK, 쉼표로 여러 개 예: 상,중)',
    ACTION_FILTER      VARCHAR(200)  NULL                    COMMENT '조건: 조치 구분 (PI_OFFLINE, 쉼표로 여러 개 예: 미조치,보류,미선택)',

    CREATED_AT         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY         BIGINT        NULL                    COMMENT '생성자 ID (core 사용자 ID 값, FK 없음)',
    UPDATED_AT         DATETIME      NULL                    COMMENT '수정일시',
    UPDATED_BY         BIGINT        NULL                    COMMENT '수정자 ID',
    DELETED_YN         CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '삭제 여부 (Y/N, 소프트 삭제)',
    DELETED_AT         DATETIME      NULL                    COMMENT '삭제일시',
    DELETED_BY         BIGINT        NULL                    COMMENT '삭제자 ID',

    PRIMARY KEY (MAIL_RULE_COND_ID),
    UNIQUE KEY UK_SEC_LOG_DLP_MAIL_RULE_COND_RULE (MAIL_RULE_ID),
    INDEX IDX_SEC_LOG_DLP_MAIL_RULE_COND_KIND (DELETED_YN, TARGET_KIND),
    CONSTRAINT FK_SEC_LOG_DLP_MAIL_RULE_COND_RULE FOREIGN KEY (MAIL_RULE_ID) REFERENCES sec_log_dlp_mail_rule (MAIL_RULE_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='보안로그 DLP 관리 - 메일 알림 규칙별 대상 종류·조건';

-- ------------------------------------------------------------
-- 24-2. 이미 있는 규칙의 조건 채우기 (없는 것만)
--       생성형 AI 위험도 상 알림(AI_HIGH) = AI_RISK · 본인 · 위험도 '상' · 1건 이상
--       그 밖의 규칙(카카오톡 승인 기한 경과 등) = KAKAO_END · 정한 주소
-- ------------------------------------------------------------
INSERT IGNORE INTO sec_log_dlp_mail_rule_cond
    (MAIL_RULE_ID, TARGET_KIND, TO_MODE, MIN_COUNT, MIN_DAYS, RISK_LEVELS, ACTION_FILTER, CREATED_BY)
SELECT r.MAIL_RULE_ID,
       CASE WHEN r.RULE_KEY = 'AI_HIGH' THEN 'AI_RISK' ELSE 'KAKAO_END' END,
       CASE WHEN r.RULE_KEY = 'AI_HIGH' THEN 'SELF' ELSE 'FIXED' END,
       CASE WHEN r.RULE_KEY = 'AI_HIGH' THEN 1 ELSE NULL END,
       NULL,
       CASE WHEN r.RULE_KEY = 'AI_HIGH' THEN '상' ELSE NULL END,
       NULL,
       NULL
  FROM sec_log_dlp_mail_rule r
 WHERE r.DELETED_YN = 'N';
