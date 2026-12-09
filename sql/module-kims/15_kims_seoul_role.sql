-- ============================================================
--  module-kims: 'KIMS 서울' 을 사용자 관리 역할(ROLE_KIMS_SEOUL)로 전환
--
--  배경: 지금까지 KIMS 서울(PC 관리 서울 전용) 사용자는 공통코드 그룹
--        'KIMS_PERM_SEOUL' 명단에 로그인 ID 를 넣어 정했다.
--        이제는 사용자 관리 → 역할 변경에서 'KIMS 서울' 역할을 주는 방식으로 바꾼다.
--        - 이 역할이 있으면 PC 관리에서 서울 데이터만 조회·수정(청주 차단) — 기존과 같음
--          (KIMS_PERM 관리자·ROLE_MANAGER 는 이 역할이 있어도 전체)
--        - 접근 권한 화면에 'KIMS 서울' 열이 생기고, 체크한 메뉴가 이 역할 사용자에게 보인다
--
--  플랫폼 역할은 공통코드 ROLE 그룹으로 관리한다
--  (sql/module-cckb/05_dedicated_role.sql 과 같은 패턴).
--
--  이 파일이 하는 일 (코드 배포 전에 실행):
--    1) ROLE 그룹에 ROLE_KIMS_SEOUL('KIMS 서울') 역할 추가
--    2) 접근 권한 화면 'KIMS 서울' 열(이전 방식, core_role_menu.ROLE='KIMS_PERM_SEOUL')에
--       이미 체크해 둔 메뉴를 새 역할로 옮김
--    3) KIMS_PERM_SEOUL 명단에 이미 등록된 사용자에게 새 역할을 줌
--       (옮기지 않으면 배포 후 이들의 서울 전용 제한이 풀리므로 반드시 필요)
--    4) KIMS_PERM_SEOUL 공통코드 그룹 비활성화 (더 이상 쓰지 않음, 삭제는 하지 않음)
--
--  재실행 안전: NOT EXISTS / INSERT IGNORE / 조건부 UPDATE·DELETE 만 사용.
-- ============================================================

SET NAMES utf8mb4;

-- 1) ROLE 공통코드 그룹에 KIMS 서울 역할 추가 (없으면 추가, 있으면 이름/설명만 보정)
INSERT INTO code_detail (GROUP_ID, CODE, CODE_NAME, DESCRIPTION, EXTRA_VALUE1, IS_ACTIVE, SORT_ORDER, CREATED_AT, UPDATED_AT)
SELECT g.GROUP_ID,
       'ROLE_KIMS_SEOUL',
       'KIMS 서울',
       'KIMS PC 관리에서 서울 사업장 데이터만 조회·수정 (청주 차단)',
       'kims',
       1,
       COALESCE((SELECT MAX(d2.SORT_ORDER) FROM code_detail d2 WHERE d2.GROUP_ID = g.GROUP_ID), 0) + 1,
       NOW(), NOW()
FROM code_group g
WHERE g.GROUP_CODE = 'ROLE'
  AND NOT EXISTS (
      SELECT 1 FROM code_detail d WHERE d.GROUP_ID = g.GROUP_ID AND d.CODE = 'ROLE_KIMS_SEOUL'
  );

UPDATE code_detail d
  JOIN code_group g ON g.GROUP_ID = d.GROUP_ID
SET d.CODE_NAME = 'KIMS 서울',
    d.DESCRIPTION = 'KIMS PC 관리에서 서울 사업장 데이터만 조회·수정 (청주 차단)',
    d.EXTRA_VALUE1 = 'kims',
    d.IS_ACTIVE = 1,
    d.UPDATED_AT = NOW()
WHERE g.GROUP_CODE = 'ROLE' AND d.CODE = 'ROLE_KIMS_SEOUL';

-- 2) 이전 방식 'KIMS 서울' 열(KIMS_PERM_SEOUL)에 체크된 메뉴를 새 역할로 옮김
INSERT IGNORE INTO core_role_menu (ROLE, MENU_ID)
SELECT 'ROLE_KIMS_SEOUL', MENU_ID FROM core_role_menu WHERE ROLE = 'KIMS_PERM_SEOUL';

DELETE FROM core_role_menu WHERE ROLE = 'KIMS_PERM_SEOUL';

-- 3) KIMS_PERM_SEOUL 명단(코드 = 로그인 ID)에 있던 사용자에게 새 역할 부여
INSERT IGNORE INTO core_user_role (user_id, role)
SELECT DISTINCT u.user_id, 'ROLE_KIMS_SEOUL'
FROM core_user u
JOIN code_detail d ON LOWER(TRIM(d.CODE)) = LOWER(TRIM(u.login_id))
JOIN code_group g ON g.GROUP_ID = d.GROUP_ID
WHERE g.GROUP_CODE = 'KIMS_PERM_SEOUL'
  AND g.IS_ACTIVE = 1
  AND d.IS_ACTIVE = 1;

-- 4) KIMS_PERM_SEOUL 공통코드 그룹은 더 이상 쓰지 않으므로 비활성화 (명단 데이터는 남겨 둠)
UPDATE code_group
SET IS_ACTIVE = 0,
    DESCRIPTION = '(사용 안 함) 사용자 관리의 KIMS 서울 역할(ROLE_KIMS_SEOUL)로 대체됨 — 15_kims_seoul_role.sql'
WHERE GROUP_CODE = 'KIMS_PERM_SEOUL';

SELECT '--- ROLE_KIMS_SEOUL 등록 결과 ---' AS '';
SELECT d.CODE, d.CODE_NAME, d.SORT_ORDER, d.IS_ACTIVE
FROM code_detail d JOIN code_group g ON g.GROUP_ID = d.GROUP_ID
WHERE g.GROUP_CODE = 'ROLE' ORDER BY d.SORT_ORDER;

SELECT '--- KIMS 서울 역할을 가진 사용자 ---' AS '';
SELECT u.login_id, u.user_name
FROM core_user_role ur JOIN core_user u ON u.user_id = ur.user_id
WHERE ur.role = 'ROLE_KIMS_SEOUL' ORDER BY u.login_id;

SELECT '--- KIMS 서울 역할에 노출되는 메뉴 ---' AS '';
SELECT m.MENU_CODE, m.MENU_NAME
FROM core_role_menu rm JOIN core_menu m ON m.MENU_ID = rm.MENU_ID
WHERE rm.ROLE = 'ROLE_KIMS_SEOUL' ORDER BY m.MENU_CODE;
