-- ============================================================
--  [module-fire] V43 — 3D 도면·길 안내 메뉴
--
--  설비관리시스템(FIRE_MGMT) 아래
--    FIRE_FLOOR_3D    3D 도면 · 길 안내   /fire/floor-3d   (층별 도면과 같은 역할에게 보인다)
--    FIRE_NAV_EDITOR  길 안내 모델 편집   /fire/nav-editor (관리자만. 저장은 FIRE_PERM 공통코드 권한도 필요)
--
--  플랫폼 화면(app/static/index.html)은 메뉴 코드로 화면을 연다 (fire_floor_3d · fire_nav_editor).
--  재실행 안전: 메뉴는 MENU_CODE 기준 upsert, 역할 매핑은 INSERT IGNORE. 지우는 문장 없음.
-- ============================================================

SET NAMES utf8mb4;

INSERT INTO core_menu (MENU_CODE, MENU_NAME, PARENT_ID, MENU_URL, ICON, MENU_TYPE, SORT_ORDER, IS_VISIBLE, IS_ACTIVE, CREATED_AT)
VALUES ('FIRE_FLOOR_3D', '3D 도면 · 길 안내',
        (SELECT MENU_ID FROM (SELECT MENU_ID FROM core_menu WHERE MENU_CODE = 'FIRE_MGMT') AS p),
        '/fire/floor-3d', 'cube', 'MENU', 2, 1, 1, NOW())
ON DUPLICATE KEY UPDATE
    MENU_NAME  = VALUES(MENU_NAME),
    PARENT_ID  = VALUES(PARENT_ID),
    MENU_URL   = VALUES(MENU_URL),
    ICON       = VALUES(ICON),
    MENU_TYPE  = VALUES(MENU_TYPE),
    IS_VISIBLE = VALUES(IS_VISIBLE),
    IS_ACTIVE  = VALUES(IS_ACTIVE);

INSERT INTO core_menu (MENU_CODE, MENU_NAME, PARENT_ID, MENU_URL, ICON, MENU_TYPE, SORT_ORDER, IS_VISIBLE, IS_ACTIVE, CREATED_AT)
VALUES ('FIRE_NAV_EDITOR', '길 안내 모델 편집',
        (SELECT MENU_ID FROM (SELECT MENU_ID FROM core_menu WHERE MENU_CODE = 'FIRE_MGMT') AS p),
        '/fire/nav-editor', 'edit', 'MENU', 2, 1, 1, NOW())
ON DUPLICATE KEY UPDATE
    MENU_NAME  = VALUES(MENU_NAME),
    PARENT_ID  = VALUES(PARENT_ID),
    MENU_URL   = VALUES(MENU_URL),
    ICON       = VALUES(ICON),
    MENU_TYPE  = VALUES(MENU_TYPE),
    IS_VISIBLE = VALUES(IS_VISIBLE),
    IS_ACTIVE  = VALUES(IS_ACTIVE);

-- 3D 도면: 층별 도면(FIRE_FLOOR)이 열린 역할과 같게
INSERT IGNORE INTO core_role_menu (ROLE, MENU_ID)
SELECT rm.ROLE, m3.MENU_ID
  FROM core_role_menu rm
  JOIN core_menu mf ON mf.MENU_ID = rm.MENU_ID AND mf.MENU_CODE = 'FIRE_FLOOR'
  JOIN core_menu m3 ON m3.MENU_CODE = 'FIRE_FLOOR_3D';

-- 모델 편집: 관리자만
INSERT IGNORE INTO core_role_menu (ROLE, MENU_ID)
SELECT 'ROLE_ADMIN', MENU_ID FROM core_menu WHERE MENU_CODE = 'FIRE_NAV_EDITOR';

SELECT m.MENU_ID, m.MENU_CODE, m.MENU_NAME, m.MENU_URL, m.SORT_ORDER,
       (SELECT GROUP_CONCAT(r.ROLE) FROM core_role_menu r WHERE r.MENU_ID = m.MENU_ID) AS ROLES
  FROM core_menu m WHERE m.MENU_CODE IN ('FIRE_FLOOR', 'FIRE_FLOOR_3D', 'FIRE_NAV_EDITOR');
