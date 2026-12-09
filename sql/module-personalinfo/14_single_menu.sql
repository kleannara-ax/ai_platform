-- ============================================================
-- 14_single_menu.sql
-- 개인정보 위수탁 관리 메뉴를 최상위 단일 메뉴(PI_MGMT)로 변경
--   - PI_MGMT : 이름 '개인정보 위수탁 관리', URL '/personalinfo/index.html', 상위 없음
--   - PI_CONTRACT(이전 하위 메뉴) : 삭제하지 않고 숨김/비활성화 (IS_VISIBLE=0, IS_ACTIVE=0)
-- 재실행 가능 (UPDATE / INSERT IGNORE 만 사용, DELETE/DROP 없음)
-- ============================================================

UPDATE core_menu
   SET MENU_NAME   = '개인정보 위수탁 관리',
       PARENT_ID   = NULL,
       MENU_URL    = '/personalinfo/index.html',
       ICON        = 'file-contract',
       MENU_TYPE   = 'MENU',
       IS_VISIBLE  = 1,
       IS_ACTIVE   = 1,
       DESCRIPTION = '위수탁 계약서 등록/조회, 만료 알림, 점검 체크리스트'
 WHERE MENU_CODE = 'PI_MGMT';

UPDATE core_menu
   SET IS_VISIBLE  = 0,
       IS_ACTIVE   = 0,
       DESCRIPTION = '[미사용] PI_MGMT 단일 메뉴로 통합됨 (14_single_menu.sql)'
 WHERE MENU_CODE = 'PI_CONTRACT';

INSERT IGNORE INTO core_role_menu (ROLE, MENU_ID) SELECT 'ROLE_ADMIN',     MENU_ID FROM core_menu WHERE MENU_CODE = 'PI_MGMT';
INSERT IGNORE INTO core_role_menu (ROLE, MENU_ID) SELECT 'ROLE_PI_ADMIN',  MENU_ID FROM core_menu WHERE MENU_CODE = 'PI_MGMT';
INSERT IGNORE INTO core_role_menu (ROLE, MENU_ID) SELECT 'ROLE_PI_USER',   MENU_ID FROM core_menu WHERE MENU_CODE = 'PI_MGMT';
INSERT IGNORE INTO core_role_menu (ROLE, MENU_ID) SELECT 'ROLE_PI_VIEWER', MENU_ID FROM core_menu WHERE MENU_CODE = 'PI_MGMT';

-- 확인용
SELECT MENU_ID, MENU_CODE, MENU_NAME, PARENT_ID, MENU_URL, IS_VISIBLE, IS_ACTIVE
  FROM core_menu WHERE MENU_CODE IN ('PI_MGMT', 'PI_CONTRACT') ORDER BY MENU_ID;
