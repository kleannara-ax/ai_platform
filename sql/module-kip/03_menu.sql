-- ============================================================
-- module-kip : 플랫폼 메뉴 등록
-- ============================================================
-- "통합공정도 물질수지 관리"(그룹, 사이드바 맨 아래) 아래에 세부 메뉴 4개를 둔다.
--   시트 카드 / 설비 변경 / 시나리오 생성 / 이력관리  →  /kip/index.html?tab=cards | changes | scenario | history
-- (2026-12-30 사용자 요구: 화면 안의 탭 단추와 같게. 그 전 2026-12-10 구성은 시트 내용 / 시트 간 대조 / 변경 요청)
--
-- 여러 번 실행해도 된다: 같은 MENU_CODE 가 이미 있으면 넣지 않는다. 지우는 문장은 없다.
-- 예전 구성으로 등록된 메뉴는 이 파일 아래쪽에서 이름·주소가 예전 값 그대로일 때만 새 구성으로 바꾼다.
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
SELECT 'KIP_SHEET', '시트 카드', p.MENU_ID, '/kip/index.html?tab=cards', 'table', 'MENU', 1, 1, 1, '공정(시트)별 물질수지 현황과 시트 간 유량 불일치', NOW()
FROM core_menu p WHERE p.MENU_CODE = 'KIP_MGMT' AND NOT EXISTS (SELECT 1 FROM core_menu WHERE MENU_CODE = 'KIP_SHEET');

INSERT INTO core_menu (MENU_CODE, MENU_NAME, PARENT_ID, MENU_URL, ICON, MENU_TYPE, SORT_ORDER, IS_VISIBLE, IS_ACTIVE, DESCRIPTION, CREATED_AT)
SELECT 'KIP_CHANGES', '설비 변경', p.MENU_ID, '/kip/index.html?tab=changes', 'edit', 'MENU', 2, 1, 1, '신규 설비·배관 추가, 기존 설비 수정, 유량 변경과 확정', NOW()
FROM core_menu p WHERE p.MENU_CODE = 'KIP_MGMT' AND NOT EXISTS (SELECT 1 FROM core_menu WHERE MENU_CODE = 'KIP_CHANGES');

INSERT INTO core_menu (MENU_CODE, MENU_NAME, PARENT_ID, MENU_URL, ICON, MENU_TYPE, SORT_ORDER, IS_VISIBLE, IS_ACTIVE, DESCRIPTION, CREATED_AT)
SELECT 'KIP_SCENARIO', '시나리오 생성', p.MENU_ID, '/kip/index.html?tab=scenario', 'project-diagram', 'MENU', 3, 1, 1, '설비를 골라 경로와 유량을 고치고 물질수지 변동 확인', NOW()
FROM core_menu p WHERE p.MENU_CODE = 'KIP_MGMT' AND NOT EXISTS (SELECT 1 FROM core_menu WHERE MENU_CODE = 'KIP_SCENARIO');

INSERT INTO core_menu (MENU_CODE, MENU_NAME, PARENT_ID, MENU_URL, ICON, MENU_TYPE, SORT_ORDER, IS_VISIBLE, IS_ACTIVE, DESCRIPTION, CREATED_AT)
SELECT 'KIP_HISTORY', '이력관리', p.MENU_ID, '/kip/index.html?tab=history', 'history', 'MENU', 4, 1, 1, '임시저장한 시나리오와 확정한 변경', NOW()
FROM core_menu p WHERE p.MENU_CODE = 'KIP_MGMT' AND NOT EXISTS (SELECT 1 FROM core_menu WHERE MENU_CODE = 'KIP_HISTORY');

-- 예전 구성(2026-12-10)으로 이미 등록된 곳: 이름과 주소가 예전 값 그대로일 때만 새 구성으로 바꾼다(운영 화면에서 고친 것은 건드리지 않는다).
UPDATE core_menu SET MENU_NAME = '시트 카드', MENU_URL = '/kip/index.html?tab=cards', DESCRIPTION = '공정(시트)별 물질수지 현황과 시트 간 유량 불일치'
WHERE MENU_CODE = 'KIP_SHEET' AND MENU_NAME = '시트 내용' AND MENU_URL = '/kip/index.html?tab=sheet';

UPDATE core_menu SET MENU_NAME = '설비 변경', SORT_ORDER = 2, DESCRIPTION = '신규 설비·배관 추가, 기존 설비 수정, 유량 변경과 확정'
WHERE MENU_CODE = 'KIP_CHANGES' AND MENU_NAME = '변경 요청' AND MENU_URL = '/kip/index.html?tab=changes';

-- "시트 간 대조"는 시트 카드에 합쳐졌다. 지우지 않고 메뉴에서만 감춘다.
UPDATE core_menu SET IS_VISIBLE = 0, IS_ACTIVE = 0
WHERE MENU_CODE = 'KIP_CHECK' AND MENU_NAME = '시트 간 대조' AND MENU_URL = '/kip/index.html?tab=check';

-- 메뉴 노출: 권한 정리가 끝나지 않아(2026-12-10) 우선 관리자에게만 보이게 한다.
-- 다른 역할은 플랫폼 "접근 권한" 화면에서 체크해 추가한다.
INSERT INTO core_role_menu (ROLE, MENU_ID)
SELECT 'ROLE_ADMIN', m.MENU_ID FROM core_menu m
WHERE m.MENU_CODE IN ('KIP_MGMT', 'KIP_SHEET', 'KIP_CHANGES', 'KIP_SCENARIO', 'KIP_HISTORY')
  AND NOT EXISTS (SELECT 1 FROM core_role_menu rm WHERE rm.ROLE = 'ROLE_ADMIN' AND rm.MENU_ID = m.MENU_ID);
