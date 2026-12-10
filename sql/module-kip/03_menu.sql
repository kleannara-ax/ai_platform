-- ============================================================
-- module-kip : 플랫폼 메뉴 등록
-- ============================================================
-- "통합공정도 물질수지 관리"(그룹, 사이드바 맨 아래) 아래에 세부 메뉴 3개를 둔다.
--   시트 내용 / 시트 간 대조 / 변경 요청  →  /kip/index.html?tab=sheet | check | changes
-- (2026-12-10 담당자 결정)
--
-- 여러 번 실행해도 된다: 같은 MENU_CODE 가 이미 있으면 넣지 않는다. 지우는 문장은 없다.
-- 메뉴 이름·순서를 운영 화면(메뉴 관리)에서 바꿨다면 이 파일을 다시 실행해도 덮어쓰지 않는다.
--
-- ※ 플랫폼 화면(app 의 index.html)이 /kip/ 로 시작하는 메뉴를 iframe 으로 열 수 있어야 한다.
--   README.md 의 "운영 반영 시 필요한 설정" 참고.

-- 그룹 메뉴 (URL 없음). 정렬 순서 80 = 현재 최상위 메뉴 중 가장 큰 값(70)보다 뒤 → 맨 아래
INSERT INTO core_menu (MENU_CODE, MENU_NAME, PARENT_ID, MENU_URL, ICON, MENU_TYPE, SORT_ORDER, IS_VISIBLE, IS_ACTIVE, DESCRIPTION, CREATED_AT)
SELECT 'KIP_MGMT', '통합공정도 물질수지 관리', NULL, NULL, 'project-diagram', 'MENU', 80, 1, 1, '통합공정도·물질수지 관리(KIP)', NOW()
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM core_menu WHERE MENU_CODE = 'KIP_MGMT');

-- 세부 메뉴 (parent = KIP_MGMT)
INSERT INTO core_menu (MENU_CODE, MENU_NAME, PARENT_ID, MENU_URL, ICON, MENU_TYPE, SORT_ORDER, IS_VISIBLE, IS_ACTIVE, DESCRIPTION, CREATED_AT)
SELECT 'KIP_SHEET', '시트 내용', p.MENU_ID, '/kip/index.html?tab=sheet', 'table', 'MENU', 1, 1, 1, '공정도 시트의 설비 블록·유량 문구', NOW()
FROM core_menu p WHERE p.MENU_CODE = 'KIP_MGMT' AND NOT EXISTS (SELECT 1 FROM core_menu WHERE MENU_CODE = 'KIP_SHEET');

INSERT INTO core_menu (MENU_CODE, MENU_NAME, PARENT_ID, MENU_URL, ICON, MENU_TYPE, SORT_ORDER, IS_VISIBLE, IS_ACTIVE, DESCRIPTION, CREATED_AT)
SELECT 'KIP_CHECK', '시트 간 대조', p.MENU_ID, '/kip/index.html?tab=check', 'exchange-alt', 'MENU', 2, 1, 1, '시트 사이 유량 문구 대조', NOW()
FROM core_menu p WHERE p.MENU_CODE = 'KIP_MGMT' AND NOT EXISTS (SELECT 1 FROM core_menu WHERE MENU_CODE = 'KIP_CHECK');

INSERT INTO core_menu (MENU_CODE, MENU_NAME, PARENT_ID, MENU_URL, ICON, MENU_TYPE, SORT_ORDER, IS_VISIBLE, IS_ACTIVE, DESCRIPTION, CREATED_AT)
SELECT 'KIP_CHANGES', '변경 요청', p.MENU_ID, '/kip/index.html?tab=changes', 'edit', 'MENU', 3, 1, 1, '신규 설비·배관 변경 요청과 확정', NOW()
FROM core_menu p WHERE p.MENU_CODE = 'KIP_MGMT' AND NOT EXISTS (SELECT 1 FROM core_menu WHERE MENU_CODE = 'KIP_CHANGES');

-- 메뉴 노출: 권한 정리가 끝나지 않아(2026-12-10) 우선 관리자에게만 보이게 한다.
-- 다른 역할은 플랫폼 "접근 권한" 화면에서 체크해 추가한다.
INSERT INTO core_role_menu (ROLE, MENU_ID)
SELECT 'ROLE_ADMIN', m.MENU_ID FROM core_menu m
WHERE m.MENU_CODE IN ('KIP_MGMT', 'KIP_SHEET', 'KIP_CHECK', 'KIP_CHANGES')
  AND NOT EXISTS (SELECT 1 FROM core_role_menu rm WHERE rm.ROLE = 'ROLE_ADMIN' AND rm.MENU_ID = m.MENU_ID);
