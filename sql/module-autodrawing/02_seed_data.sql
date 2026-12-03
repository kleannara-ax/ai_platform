-- ============================================================
--  module-autodrawing: 플랫폼 메뉴 / 역할별 노출 권한 등록 (운영자 검토용 seed)
--
--  ※ 모듈 생성 프롬프트 v5 - 13. 메뉴/권한 등록 SQL 규칙
--    core 메뉴/권한 테이블 구조(sql/V1.0.0__init_schema.sql)가 명확히 제공되어 있으므로
--    운영자 검토용 seed 를 작성한다. core 테이블을 CREATE/ALTER/DROP 하지 않는다.
--
--  등록 내용
--    1) AUTODRAWING_MGMT    : 최상위 독립 그룹 (URL 없음, PARENT_ID = NULL)
--    2) AUTODRAWING_DRAWING : 도면 제작  MENU_URL = /autodrawing/index.html
--    3) AUTODRAWING_DB      : 도면 DB    MENU_URL = /autodrawing/index.html?mode=db
--       (같은 화면을 열고, mode=db 이면 저장된 도면 목록 화면으로 바로 전환된다)
--    4) core_role_menu      : ROLE_ADMIN / ROLE_MANAGER / ROLE_USER 노출
--
--  API 권한
--    /autodrawing-api/** 의 모든 Controller 는
--    @PreAuthorize("@coreMenuService.hasMenuAccessByAuth(authentication.authorities, 'AUTODRAWING_MGMT')")
--    로 보호된다. 즉 core_role_menu 에 AUTODRAWING_MGMT 가 매핑된 역할만 API 를 호출할 수 있다.
--    역할을 빼려면 core_role_menu 에서 해당 행을 운영자가 직접 정리한다 (이 스크립트는 삭제하지 않음).
--
--  재실행 안전
--    - 메뉴는 MENU_CODE UNIQUE 키 기준 INSERT ... ON DUPLICATE KEY UPDATE (MENU_ID 유지)
--    - 역할 매핑은 (ROLE, MENU_ID) UNIQUE 키 기준 INSERT IGNORE
--    - SORT_ORDER 는 운영자가 조정할 수 있는 값이므로 최초 등록 때만 넣고 덮어쓰지 않는다
--    - DROP / TRUNCATE / DELETE 없음
--
--  실행
--    mysql -u platform_user --default-character-set=utf8mb4 platform_db < 02_seed_data.sql
-- ============================================================

SET NAMES utf8mb4;

-- 1) 최상위 독립 그룹
INSERT INTO core_menu (MENU_CODE, MENU_NAME, PARENT_ID, MENU_URL, ICON, MENU_TYPE, SORT_ORDER, IS_VISIBLE, IS_ACTIVE, DESCRIPTION, CREATED_AT)
VALUES ('AUTODRAWING_MGMT', 'Autodrawing', NULL, NULL, 'drafting-compass', 'MENU', 90, 1, 1, 'AI 기반 자동 도면 생성', NOW())
ON DUPLICATE KEY UPDATE
    MENU_NAME   = VALUES(MENU_NAME),
    MENU_URL    = VALUES(MENU_URL),
    ICON        = VALUES(ICON),
    MENU_TYPE   = VALUES(MENU_TYPE),
    IS_VISIBLE  = VALUES(IS_VISIBLE),
    IS_ACTIVE   = VALUES(IS_ACTIVE),
    DESCRIPTION = VALUES(DESCRIPTION);

-- 2) 페이지 메뉴 (parent = AUTODRAWING_MGMT)
--    같은 테이블을 참조하므로 파생 테이블로 한 번 감싼다 (MariaDB 제약).
INSERT INTO core_menu (MENU_CODE, MENU_NAME, PARENT_ID, MENU_URL, ICON, MENU_TYPE, SORT_ORDER, IS_VISIBLE, IS_ACTIVE, DESCRIPTION, CREATED_AT)
VALUES ('AUTODRAWING_DRAWING', '도면 제작',
        (SELECT MENU_ID FROM (SELECT MENU_ID FROM core_menu WHERE MENU_CODE = 'AUTODRAWING_MGMT') AS g),
        '/autodrawing/index.html', 'drafting-compass', 'MENU', 1, 1, 1, '손도면 업로드 / 입력값으로 도면 생성', NOW())
ON DUPLICATE KEY UPDATE
    MENU_NAME   = VALUES(MENU_NAME),
    PARENT_ID   = VALUES(PARENT_ID),
    MENU_URL    = VALUES(MENU_URL),
    ICON        = VALUES(ICON),
    MENU_TYPE   = VALUES(MENU_TYPE),
    IS_VISIBLE  = VALUES(IS_VISIBLE),
    IS_ACTIVE   = VALUES(IS_ACTIVE),
    DESCRIPTION = VALUES(DESCRIPTION);

-- 3) 도면 DB 메뉴 (parent = AUTODRAWING_MGMT) — 저장된 도면 목록
INSERT INTO core_menu (MENU_CODE, MENU_NAME, PARENT_ID, MENU_URL, ICON, MENU_TYPE, SORT_ORDER, IS_VISIBLE, IS_ACTIVE, DESCRIPTION, CREATED_AT)
VALUES ('AUTODRAWING_DB', '도면 DB',
        (SELECT MENU_ID FROM (SELECT MENU_ID FROM core_menu WHERE MENU_CODE = 'AUTODRAWING_MGMT') AS g),
        '/autodrawing/index.html?mode=db', 'database', 'MENU', 2, 1, 1, '저장된 도면 목록 / 열기 / 수정 / 삭제', NOW())
ON DUPLICATE KEY UPDATE
    MENU_NAME   = VALUES(MENU_NAME),
    PARENT_ID   = VALUES(PARENT_ID),
    MENU_URL    = VALUES(MENU_URL),
    ICON        = VALUES(ICON),
    MENU_TYPE   = VALUES(MENU_TYPE),
    IS_VISIBLE  = VALUES(IS_VISIBLE),
    IS_ACTIVE   = VALUES(IS_ACTIVE),
    DESCRIPTION = VALUES(DESCRIPTION);

-- 4) 역할별 메뉴 노출 + API 접근 권한 (ROLE, MENU_ID UNIQUE 이므로 중복 삽입은 무시된다)
INSERT IGNORE INTO core_role_menu (ROLE, MENU_ID)
SELECT 'ROLE_ADMIN', MENU_ID FROM core_menu WHERE MENU_CODE IN ('AUTODRAWING_MGMT', 'AUTODRAWING_DRAWING', 'AUTODRAWING_DB');
INSERT IGNORE INTO core_role_menu (ROLE, MENU_ID)
SELECT 'ROLE_MANAGER', MENU_ID FROM core_menu WHERE MENU_CODE IN ('AUTODRAWING_MGMT', 'AUTODRAWING_DRAWING', 'AUTODRAWING_DB');
INSERT IGNORE INTO core_role_menu (ROLE, MENU_ID)
SELECT 'ROLE_USER', MENU_ID FROM core_menu WHERE MENU_CODE IN ('AUTODRAWING_MGMT', 'AUTODRAWING_DRAWING', 'AUTODRAWING_DB');

-- 확인
SELECT MENU_ID, MENU_CODE, MENU_NAME, PARENT_ID, MENU_URL, SORT_ORDER, IS_VISIBLE, IS_ACTIVE
FROM core_menu WHERE MENU_CODE LIKE 'AUTODRAWING\_%' ORDER BY PARENT_ID IS NOT NULL, SORT_ORDER, MENU_ID;

SELECT rm.ROLE, m.MENU_CODE
FROM core_role_menu rm JOIN core_menu m ON m.MENU_ID = rm.MENU_ID
WHERE m.MENU_CODE LIKE 'AUTODRAWING\_%' ORDER BY rm.ROLE, m.MENU_CODE;
