-- ============================================================
-- 모듈: module-dailyreport (세부공장일보 — 표1 주요 생산지표 현황)
-- 파일: 20_update_sludge_tissue_remark_20261019.sql
-- 설명: 2026-10-19 일보, 표1(TBL_PRODUCTION_INDEX) "슬러지원단위 - 화장지"
--       행(ROW_INDEX=9)의 "비고 사항" 컬럼(COL_INDEX=13, 엑셀좌표 O14)에
--       아래 텍스트를 입력 (2026-10-21, 사용자 요청).
--
--       입력할 텍스트:
--       "TM3 고지생산 일수 증가 및 4, 5호기 가동 일수 감소로 지난달 대비
--        슬러지 원단위 높은 수준 마감 예상"
--
--       [배경]
--       - 이 셀(O14)은 CELL_TYPE='DATA'인 사람 직접 입력 셀(비고란, textarea)이며,
--         코드 재배포/재계산 대상이 아니므로 DB에서 직접 수정해야 한다.
--       - 비고란은 자유 텍스트라 "수정 전 값"이 매번 달라 WHERE 조건에 고정값으로
--         걸 수 없다. 대신 REPORT_DATE + TABLE_CODE + ROW_INDEX + COL_INDEX +
--         CELL_TYPE='DATA' 조합으로 정확히 셀 1건만 매칭되는지 사전 점검([0])에서
--         먼저 확인한 뒤에만 실행한다.
--       - 콤마(,)를 포함한 텍스트이지만, 이 스크립트는 DB에 직접 쓰는 것이라
--         프론트엔드 저장 로직(콤마 제거 버그, PR #145로 수정완료)과 무관하게
--         입력한 텍스트 그대로 저장된다.
--       - 이 값은 "일자별 비고"로, 다음날 리포트로 자동 전파(propagate)되는
--         대상이 아니다(비고란은 DATA 셀이지만 값 전파/이어받기 대상에서
--         제외되는 통상적인 자유 입력 칸) — 전파 불필요, 이 날짜 1건만 수정.
--
-- 실행 순서: 0.사전점검 → 1.값입력 → 2.사후검증
--
-- 주의:
--   - CELL_TYPE='DATA' 조건을 반드시 포함.
--   - [0-2] 사전 점검에서 target_count가 정확히 1이 아니면 절대 [1]을
--     실행하지 말 것 — 좌표가 여러 건이거나 0건이면 즉시 중단하고 재확인한다.
--   - 재실행해도 안전(idempotent) — 이미 같은 텍스트로 저장되어 있다면
--     재실행 시 값 자체는 동일하게 유지된다(덮어쓰기이므로 부작용 없음).
--   - 운영/플랫폼: mysql -u {user} -p platform_db < 20_update_sludge_tissue_remark_20261019.sql
--
-- ★ 실행 이력: 2026-10-21 운영 DB에 담당자가 아래 쿼리문을 직접 복사/실행하여
--   이미 반영 완료됨. 이 파일은 "앞으로 실행할 스크립트"가 아니라, 그 수동
--   실행 내역을 git 이력으로 추적 가능하게 사후 동기화하는 목적으로 추가됨
--   (재실행해도 idempotent하므로 안전).
-- ============================================================


-- ═══════════════════════════════════════════════
-- [0] 사전 점검 — 대상 셀 현재 상태 확인 (정확히 1건이어야 함)
-- ═══════════════════════════════════════════════
SELECT '=== 0-1. 사전 점검: 대상 셀 현재 값 ===' AS section;

SELECT r.REPORT_ID, r.REPORT_DATE, t.TABLE_CODE,
       c.CELL_ID, c.ROW_INDEX, c.COL_INDEX, c.EXCEL_COORD,
       c.CELL_TYPE, c.CELL_VALUE, c.LAST_EDITOR_ID, c.LAST_EDITED_AT
  FROM daily_report_cell c
  JOIN daily_report_table t ON t.TABLE_ID = c.TABLE_ID
  JOIN daily_report r ON r.REPORT_ID = t.REPORT_ID
 WHERE r.REPORT_DATE = '2026-10-19'
   AND t.TABLE_CODE = 'TBL_PRODUCTION_INDEX'
   AND c.ROW_INDEX = 9
   AND c.COL_INDEX = 13
   AND c.CELL_TYPE = 'DATA';

SELECT '=== 0-2. 사전 점검: 변경 대상 건수 (반드시 1 이어야 함 — 1이 아니면 중단) ===' AS section;

SELECT COUNT(*) AS target_count
  FROM daily_report_cell c
  JOIN daily_report_table t ON t.TABLE_ID = c.TABLE_ID
  JOIN daily_report r ON r.REPORT_ID = t.REPORT_ID
 WHERE r.REPORT_DATE = '2026-10-19'
   AND t.TABLE_CODE = 'TBL_PRODUCTION_INDEX'
   AND c.ROW_INDEX = 9
   AND c.COL_INDEX = 13
   AND c.CELL_TYPE = 'DATA';


-- ═══════════════════════════════════════════════
-- [1] 값 입력 — 2026-10-19 리포트 O14(슬러지원단위-화장지, 비고)
-- ═══════════════════════════════════════════════
SELECT '=== 1. 값 입력: 2026-10-19 O14 비고란 텍스트 저장 ===' AS section;

UPDATE daily_report_cell c
  JOIN daily_report_table t ON t.TABLE_ID = c.TABLE_ID
  JOIN daily_report r ON r.REPORT_ID = t.REPORT_ID
   SET c.CELL_VALUE = 'TM3 고지생산 일수 증가 및 4, 5호기 가동 일수 감소로 지난달 대비 슬러지 원단위 높은 수준 마감 예상'
 WHERE r.REPORT_DATE = '2026-10-19'
   AND t.TABLE_CODE = 'TBL_PRODUCTION_INDEX'
   AND c.ROW_INDEX = 9
   AND c.COL_INDEX = 13
   AND c.CELL_TYPE = 'DATA';


-- ═══════════════════════════════════════════════
-- [2] 사후 검증
-- ═══════════════════════════════════════════════
SELECT '=== 2-1. 사후 검증: 대상 셀 최종 값 확인 ===' AS section;

SELECT r.REPORT_DATE, t.TABLE_CODE, c.ROW_INDEX, c.COL_INDEX, c.EXCEL_COORD,
       c.CELL_TYPE, c.CELL_VALUE, c.LAST_EDITOR_ID, c.LAST_EDITED_AT
  FROM daily_report_cell c
  JOIN daily_report_table t ON t.TABLE_ID = c.TABLE_ID
  JOIN daily_report r ON r.REPORT_ID = t.REPORT_ID
 WHERE r.REPORT_DATE = '2026-10-19'
   AND t.TABLE_CODE = 'TBL_PRODUCTION_INDEX'
   AND c.ROW_INDEX = 9
   AND c.COL_INDEX = 13
   AND c.CELL_TYPE = 'DATA';

SELECT '=== 20_update_sludge_tissue_remark_20261019.sql 실행 완료 ===' AS message;
