-- 소화기 조회 (2D 도면 · 3D 화면이 쓰는 값과 같은 항목)
--   X, Y        : 도면 그림 기준 가로·세로 % (2D 도면에 찍은 좌표 그대로. 화면은 이 값만 쓴다)
--   GROUP_X/Y   : 묶음(extinguisher_group)에 따로 적힌 좌표 — 참고용
--   LAST_*      : 가장 최근 점검 1건
-- 읽기 전용. 건물을 바꾸려면 맨 아래 WHERE 의 건물 이름만 고치면 된다 (전체는 WHERE 줄 삭제).
SELECT
    e.EXTINGUISHER_ID,
    e.SERIAL_NUMBER,
    b.BUILDING_ID,
    b.BUILDING_NAME,
    f.FLOOR_ID,
    f.FLOOR_NAME,
    e.EXTINGUISHER_TYPE,
    e.QUANTITY,
    e.X,
    e.Y,
    e.GROUP_ID,
    g.X                       AS GROUP_X,
    g.Y                       AS GROUP_Y,
    e.MANUFACTURE_DATE,
    e.REPLACEMENT_CYCLE_YEARS,
    e.REPLACEMENT_DUE_DATE,
    li.INSPECTION_DATE        AS LAST_INSPECTION_DATE,
    li.IS_FAULTY              AS LAST_IS_FAULTY,
    li.FAULT_REASON           AS LAST_FAULT_REASON,
    li.INSPECTED_BY_NAME      AS LAST_INSPECTOR_NAME,
    e.NOTE
FROM extinguisher e
JOIN building b ON b.BUILDING_ID = e.BUILDING_ID
JOIN floor    f ON f.FLOOR_ID    = e.FLOOR_ID
LEFT JOIN extinguisher_group g ON g.GROUP_ID = e.GROUP_ID
LEFT JOIN extinguisher_inspection li
       ON li.INSPECTION_ID = (
            SELECT i.INSPECTION_ID
            FROM extinguisher_inspection i
            WHERE i.EXTINGUISHER_ID = e.EXTINGUISHER_ID
            ORDER BY i.INSPECTION_DATE DESC, i.INSPECTION_ID DESC
            LIMIT 1)
WHERE b.BUILDING_NAME = '복지관'
ORDER BY f.SORT_ORDER, e.SERIAL_NUMBER;
