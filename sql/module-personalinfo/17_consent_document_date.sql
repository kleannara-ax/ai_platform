-- ============================================================
-- 17_consent_document_date.sql
-- 재위탁 동의서에도 서류 일자(체결일)를 입력할 수 있게 됨 → pi_contract_file.DOCUMENT_DATE 컬럼 설명만 변경
-- 타입·데이터 변경 없음. 재실행 가능 (DROP·DELETE 없음)
-- ============================================================

SET NAMES utf8mb4;

ALTER TABLE pi_contract_file
    MODIFY COLUMN DOCUMENT_DATE DATE NULL COMMENT '받은 서류의 일자 (재위탁 동의서 체결일 / 정보보호 및 비밀유지 확약서 서명일 / 개인정보 파기 확인서 파기 완료일)';

-- 확인용
SELECT COLUMN_NAME, COLUMN_COMMENT FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pi_contract_file' AND COLUMN_NAME = 'DOCUMENT_DATE';
