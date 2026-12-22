-- ============================================================
-- 모듈: module-dailyreport (세부공장일보 — 표1 주요 생산지표 현황)
-- 파일: 19_fix_production_index_ps_coating_excl_yield_20261018.sql
-- 설명: 2026-10-18 일보, 표1(TBL_PRODUCTION_INDEX) "수율(%) - PS 코팅제외"
--       행(ROW_INDEX=5)의 "당월" 실측 입력 컬럼(COL_INDEX=13, 엑셀좌표 O10)
--       오타 정정 — 90.3 → 80.3 (2026-10-20, 운영 데이터 오입력 발견).
--
--       [배경]
--       - 이 셀(O10)은 CELL_TYPE='DATA'인 사람 직접 입력 셀이며, 코드
--         재배포/재계산 대상이 아니므로 DB에서 직접 수정해야 한다.
--       - 이 값은 "당월" 라이브 입력값으로, 다음날 리포트가 생성되면
--         매일 새로 입력되는 값이라 미래로 전파(propagate)할 필요가
--         없다 — 사용자 확인 완료. 따라서 이 스크립트는 전파 로직 없이
--         정확히 2026-10-18 리포트의 이 셀 1건만 수정한다.
--       - 안전장치: REPORT_DATE + TABLE_CODE + ROW_INDEX + COL_INDEX +
--         CELL_TYPE='DATA' + 수정 전 값(90.3) 전부를 WHERE 조건에 포함해,
--         의도한 셀이 정확히 1건만 존재할 때만 UPDATE가 실행되도록
--         방어적으로 좁혔다.
--
-- 실행 순서: 0.사전점검 → 1.값정정 → 2.사후검증
--
-- 주의:
--   - CELL_TYPE='DATA' 조건을 반드시 포함 (이 좌표가 READONLY/HEADER로
--     바뀌는 일은 없지만 방어적으로 명시).
--   - 재실행해도 안전(idempotent) — 이미 정정된 셀(80.3)은 WHERE의
--     CELL_VALUE='90.3' 조건에 걸리지 않아 자동으로 0건 처리된다.
--   - 운영/플랫폼: mysql -u {user} -p platform_db < 19_fix_production_index_ps_coating_excl_yield_20261018.sql
--
-- ★ 실행 이력: 2026-10-20 운영 DB에 담당자가 아래 쿼리문을 직접 복사/실행하여
--   이미 반영 완료됨. 이 파일은 "앞으로 실행할 스크립트"가 아니라, 그 수동
--   실행 내역을 git 이력으로 추적 가능하게 사후 동기화하는 목적으로 추가됨
--   (재실행해도 idempotent하므로 안전).
-- ============================================================


-- ═══════════════════════════════════════════════
-- [0] 사전 점검 — 대상 셀 현재 상태 확인 (정확히 1건이어야 함)
-- ═══════════════════════════════════════════════
SELECT '=== 0-1. 사전 점검: 대상 셀 현재 값 (정확히 1건, CELL_VALUE=90.3 이어야 함) ===' AS section;

SELECT r.REPORT_ID, r.REPORT_DATE, t.TABLE_CODE,
       c.CELL_ID, c.ROW_INDEX, c.COL_INDEX, c.EXCEL_COORD,
       c.CELL_TYPE, c.CELL_VALUE, c.LAST_EDITOR_ID, c.LAST_EDITED_AT
  FROM daily_report_cell c
  JOIN daily_report_table t ON t.TABLE_ID = c.TABLE_ID
  JOIN daily_report r ON r.REPORT_ID = t.REPORT_ID
 WHERE r.REPORT_DATE = '2026-10-18'
   AND t.TABLE_CODE = 'TBL_PRODUCTION_INDEX'
   AND c.ROW_INDEX = 5
   AND c.COL_INDEX = 13
   AND c.CELL_TYPE = 'DATA';

SELECT '=== 0-2. 사전 점검: 변경 대상 건수 (위 조건 + CELL_VALUE=90.3, 1건이어야 함) ===' AS section;

SELECT COUNT(*) AS target_count
  FROM daily_report_cell c
  JOIN daily_report_table t ON t.TABLE_ID = c.TABLE_ID
  JOIN daily_report r ON r.REPORT_ID = t.REPORT_ID
 WHERE r.REPORT_DATE = '2026-10-18'
   AND t.TABLE_CODE = 'TBL_PRODUCTION_INDEX'
   AND c.ROW_INDEX = 5
   AND c.COL_INDEX = 13
   AND c.CELL_TYPE = 'DATA'
   AND c.CELL_VALUE = '90.3';


-- ═══════════════════════════════════════════════
-- [1] 값 정정 — 2026-10-18 리포트 O10(PS 코팅제외 수율, 당월): 90.3 → 80.3
-- ═══════════════════════════════════════════════
SELECT '=== 1. 값 정정: 2026-10-18 O10 CELL_VALUE 90.3 → 80.3 ===' AS section;

UPDATE daily_report_cell c
  JOIN daily_report_table t ON t.TABLE_ID = c.TABLE_ID
  JOIN daily_report r ON r.REPORT_ID = t.REPORT_ID
   SET c.CELL_VALUE = '80.3'
 WHERE r.REPORT_DATE = '2026-10-18'
   AND t.TABLE_CODE = 'TBL_PRODUCTION_INDEX'
   AND c.ROW_INDEX = 5
   AND c.COL_INDEX = 13
   AND c.CELL_TYPE = 'DATA'
   AND c.CELL_VALUE = '90.3';


-- ═══════════════════════════════════════════════
-- [2] 사후 검증
-- ═══════════════════════════════════════════════
SELECT '=== 2-1. 사후 검증: 옛값(90.3) 남아있는 셀 (0건이어야 함) ===' AS section;

SELECT COUNT(*) AS remaining_old_value
  FROM daily_report_cell c
  JOIN daily_report_table t ON t.TABLE_ID = c.TABLE_ID
  JOIN daily_report r ON r.REPORT_ID = t.REPORT_ID
 WHERE r.REPORT_DATE = '2026-10-18'
   AND t.TABLE_CODE = 'TBL_PRODUCTION_INDEX'
   AND c.ROW_INDEX = 5
   AND c.COL_INDEX = 13
   AND c.CELL_VALUE = '90.3';

SELECT '=== 2-2. 사후 검증: 대상 셀 최종 값 확인 (CELL_VALUE=80.3 이어야 함) ===' AS section;

SELECT r.REPORT_DATE, t.TABLE_CODE, c.ROW_INDEX, c.COL_INDEX, c.EXCEL_COORD,
       c.CELL_TYPE, c.CELL_VALUE, c.LAST_EDITOR_ID, c.LAST_EDITED_AT
  FROM daily_report_cell c
  JOIN daily_report_table t ON t.TABLE_ID = c.TABLE_ID
  JOIN daily_report r ON r.REPORT_ID = t.REPORT_ID
 WHERE r.REPORT_DATE = '2026-10-18'
   AND t.TABLE_CODE = 'TBL_PRODUCTION_INDEX'
   AND c.ROW_INDEX = 5
   AND c.COL_INDEX = 13
   AND c.CELL_TYPE = 'DATA';

SELECT '=== 19_fix_production_index_ps_coating_excl_yield_20261018.sql 실행 완료 ===' AS message;
