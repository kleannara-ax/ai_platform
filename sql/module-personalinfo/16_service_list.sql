-- ============================================================
-- 16_service_list.sql
-- 담당부서 → 서비스구분 (공통코드 PI_SERVICE_LIST)
--   1) 공통코드 그룹 PI_SERVICE_LIST(위수탁 서비스 구분) + 상세코드 5개
--      PI_LOGI(물류 서비스), PI_HL(HL 서비스), PI_PS(PS 서비스), PI_HR(HR 서비스), PI_AX(AX 서비스)
--   2) 같은 이름의 코드 그룹 5개 (PI_LOGI ~ PI_AX) — 상세코드 CODE 에 login_id(대문자)를 등록하면
--      그 사용자가 해당 서비스구분 계약을 조회·등록·수정할 수 있다. (모듈이 login_id 를 대문자로 바꿔 비교)
--   3) 계약의 서비스구분은 기존 컬럼 pi_contract.DEPT_NAME 에 코드(예: PI_HR)로 저장 — 컬럼 COMMENT 만 변경
--      기존 담당부서 값은 지우지 않는다(화면에 그대로 표시, 수정 시 서비스구분 다시 선택).
-- 재실행 가능 (NOT EXISTS / MODIFY COMMENT 만 사용, DROP·DELETE 없음)
-- ============================================================

SET NAMES utf8mb4;

-- 1) PI_SERVICE_LIST 그룹 + 상세코드
INSERT INTO code_group (GROUP_CODE, GROUP_NAME, DESCRIPTION, IS_ACTIVE, SORT_ORDER, CREATED_AT)
SELECT 'PI_SERVICE_LIST', '위수탁 서비스 구분', '개인정보 위수탁 계약의 서비스구분 선택 목록', 1, 91, NOW()
  FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM code_group WHERE GROUP_CODE = 'PI_SERVICE_LIST');

INSERT INTO code_detail (GROUP_ID, CODE, CODE_NAME, DESCRIPTION, IS_ACTIVE, SORT_ORDER, CREATED_AT)
SELECT g.GROUP_ID, v.CODE, v.CODE_NAME, '같은 코드의 코드 그룹에 login_id 등록', 1, v.SORT_ORDER, NOW()
  FROM code_group g
  JOIN (SELECT 'PI_LOGI' AS CODE, '물류 서비스' AS CODE_NAME, 1 AS SORT_ORDER
        UNION ALL SELECT 'PI_HL', 'HL 서비스', 2
        UNION ALL SELECT 'PI_PS', 'PS 서비스', 3
        UNION ALL SELECT 'PI_HR', 'HR 서비스', 4
        UNION ALL SELECT 'PI_AX', 'AX 서비스', 5) v
 WHERE g.GROUP_CODE = 'PI_SERVICE_LIST'
   AND NOT EXISTS (SELECT 1 FROM code_detail d WHERE d.GROUP_ID = g.GROUP_ID AND d.CODE = v.CODE);

-- 2) 서비스별 사용자 그룹 (상세코드 CODE = login_id 대문자, CODE_NAME = 이름)
INSERT INTO code_group (GROUP_CODE, GROUP_NAME, DESCRIPTION, IS_ACTIVE, SORT_ORDER, CREATED_AT)
SELECT v.CODE, v.CODE_NAME, '상세코드에 login_id(대문자)를 등록한 사용자가 이 서비스구분 계약을 조회·등록·수정', 1, v.SORT_ORDER, NOW()
  FROM (SELECT 'PI_LOGI' AS CODE, '물류 서비스' AS CODE_NAME, 92 AS SORT_ORDER
        UNION ALL SELECT 'PI_HL', 'HL 서비스', 93
        UNION ALL SELECT 'PI_PS', 'PS 서비스', 94
        UNION ALL SELECT 'PI_HR', 'HR 서비스', 95
        UNION ALL SELECT 'PI_AX', 'AX 서비스', 96) v
 WHERE NOT EXISTS (SELECT 1 FROM code_group g WHERE g.GROUP_CODE = v.CODE);

-- (예시) 사용자 등록 — 공통코드 관리 화면에서 등록해도 된다
-- INSERT INTO code_detail (GROUP_ID, CODE, CODE_NAME, IS_ACTIVE, SORT_ORDER, CREATED_AT)
-- SELECT g.GROUP_ID, 'HONGGILDONG', '홍길동', 1, 1, NOW() FROM code_group g
--  WHERE g.GROUP_CODE = 'PI_HR'
--    AND NOT EXISTS (SELECT 1 FROM code_detail d WHERE d.GROUP_ID = g.GROUP_ID AND d.CODE = 'HONGGILDONG');

-- 3) 컬럼 설명 변경 (타입·데이터 변경 없음)
ALTER TABLE pi_contract
    MODIFY COLUMN DEPT_NAME VARCHAR(100) NULL COMMENT '서비스구분 (공통코드 PI_SERVICE_LIST 코드, 예: PI_HR. 이전 데이터는 담당부서명)';
ALTER TABLE pi_contact_history
    MODIFY COLUMN DEPT_NAME VARCHAR(100) NULL COMMENT '서비스구분 (변경 후, 공통코드 PI_SERVICE_LIST 코드. 이전 데이터는 담당부서명)';

-- 확인용
SELECT g.GROUP_CODE, d.CODE, d.CODE_NAME, d.IS_ACTIVE
  FROM code_group g JOIN code_detail d ON d.GROUP_ID = g.GROUP_ID
 WHERE g.GROUP_CODE = 'PI_SERVICE_LIST' ORDER BY d.SORT_ORDER;
SELECT GROUP_CODE, GROUP_NAME, IS_ACTIVE FROM code_group
 WHERE GROUP_CODE IN ('PI_LOGI', 'PI_HL', 'PI_PS', 'PI_HR', 'PI_AX') ORDER BY SORT_ORDER;
