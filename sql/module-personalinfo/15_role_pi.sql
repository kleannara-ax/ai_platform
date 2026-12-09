-- ============================================================
-- 15_role_pi.sql
-- 개인정보 위수탁 권한 단순화
--   1) 메뉴 권한 : 공통코드 사용자역할(ROLE) 그룹에 ROLE_PI 추가 → 사용자 관리에서 부여하면 메뉴 노출·사용
--   2) PI 관리자 : 공통코드 그룹 ROLE_PI_ADMIN 추가 → 상세코드(CODE)에 login_id(대문자)를 등록한 사용자만
--                  [접근 기록]·[양식 관리]·[알림 실행] 버튼과 삭제·전체 부서 조회 가능
--                  (모듈이 login_id 를 대문자로 바꿔 CODE 와 비교)
--   3) 기존 역할 ROLE_PI_ADMIN / ROLE_PI_USER / ROLE_PI_VIEWER (ROLE 그룹 상세코드) 는 삭제하지 않고 비활성화
-- 재실행 가능 (NOT EXISTS / INSERT IGNORE / UPDATE 만 사용, DROP·DELETE 없음)
-- ============================================================

SET NAMES utf8mb4;

-- 1) ROLE 그룹에 ROLE_PI 추가
INSERT INTO code_detail (GROUP_ID, CODE, CODE_NAME, DESCRIPTION, EXTRA_VALUE1, IS_ACTIVE, SORT_ORDER, CREATED_AT, UPDATED_AT)
SELECT g.GROUP_ID, 'ROLE_PI', '개인정보 위수탁', '개인정보 위수탁 관리 메뉴 사용 (조회·등록·수정)', 'pi', 1, 40, NOW(), NOW()
  FROM code_group g
 WHERE g.GROUP_CODE = 'ROLE'
   AND NOT EXISTS (SELECT 1 FROM code_detail d WHERE d.GROUP_ID = g.GROUP_ID AND d.CODE = 'ROLE_PI');

-- 메뉴 노출: ROLE_PI, ROLE_ADMIN → PI_MGMT
INSERT IGNORE INTO core_role_menu (ROLE, MENU_ID) SELECT 'ROLE_PI',    MENU_ID FROM core_menu WHERE MENU_CODE = 'PI_MGMT';
INSERT IGNORE INTO core_role_menu (ROLE, MENU_ID) SELECT 'ROLE_ADMIN', MENU_ID FROM core_menu WHERE MENU_CODE = 'PI_MGMT';

-- 2) PI 관리자 그룹 (상세코드 CODE = login_id 대문자, CODE_NAME = 사용자 이름)
INSERT INTO code_group (GROUP_CODE, GROUP_NAME, DESCRIPTION, IS_ACTIVE, SORT_ORDER, CREATED_AT)
SELECT 'ROLE_PI_ADMIN', '개인정보 위수탁 관리자',
       '상세코드에 login_id(대문자)를 등록한 사용자만 접근 기록·양식 관리·알림 실행·삭제 가능', 1, 90, NOW()
  FROM DUAL
 WHERE NOT EXISTS (SELECT 1 FROM code_group WHERE GROUP_CODE = 'ROLE_PI_ADMIN');

-- (예시) 관리자 등록 — 공통코드 관리 화면에서 등록해도 된다
-- INSERT INTO code_detail (GROUP_ID, CODE, CODE_NAME, IS_ACTIVE, SORT_ORDER, CREATED_AT)
-- SELECT g.GROUP_ID, 'HONGGILDONG', '홍길동', 1, 1, NOW() FROM code_group g
--  WHERE g.GROUP_CODE = 'ROLE_PI_ADMIN'
--    AND NOT EXISTS (SELECT 1 FROM code_detail d WHERE d.GROUP_ID = g.GROUP_ID AND d.CODE = 'HONGGILDONG');

-- 3) 기존 세분화 역할 비활성화 (삭제 없음)
UPDATE code_detail d
  JOIN code_group g ON g.GROUP_ID = d.GROUP_ID
   SET d.IS_ACTIVE = 0,
       d.DESCRIPTION = '[미사용] ROLE_PI + 공통코드 ROLE_PI_ADMIN 그룹으로 대체 (15_role_pi.sql)'
 WHERE g.GROUP_CODE = 'ROLE'
   AND d.CODE IN ('ROLE_PI_ADMIN', 'ROLE_PI_USER', 'ROLE_PI_VIEWER');

-- 확인용
SELECT d.CODE, d.CODE_NAME, d.IS_ACTIVE FROM code_detail d JOIN code_group g ON g.GROUP_ID = d.GROUP_ID
 WHERE g.GROUP_CODE = 'ROLE' AND d.CODE LIKE 'ROLE_PI%' ORDER BY d.SORT_ORDER;
SELECT g.GROUP_CODE, g.GROUP_NAME, d.CODE AS LOGIN_ID, d.CODE_NAME, d.IS_ACTIVE
  FROM code_group g LEFT JOIN code_detail d ON d.GROUP_ID = g.GROUP_ID
 WHERE g.GROUP_CODE = 'ROLE_PI_ADMIN';
