-- 운영 DB 에서 실행 (읽기 전용 SELECT 한 개). 복지관의 소화기 · 소화전 · 에어컨 · 정수기를
-- 로컬 DB 에 그대로 넣을 수 있는 INSERT 문장으로 뽑는다. 결과는 SQL_LINE 한 칸짜리 여러 줄이다.
--   - 좌표 X, Y 는 2D 도면에 찍은 값(도면 그림 기준 %) 그대로 나온다.
--   - 건물·층은 번호가 아니라 이름으로 맞춘다 (운영과 로컬의 번호가 달라도 된다).
--   - 점검 이력, 사진 경로, 소화기 묶음(GROUP_ID)은 뺀다 (위치 확인에 필요 없음).
-- 결과 전체를 머리글 없이 UTF-8 텍스트 파일로 저장한다.
SELECT t.SQL_LINE
FROM (
    SELECT 1 AS ORD, e.EXTINGUISHER_ID AS ID, CONCAT(
        'INSERT INTO extinguisher (SERIAL_NUMBER, BUILDING_ID, FLOOR_ID, EXTINGUISHER_TYPE, MANUFACTURE_DATE, REPLACEMENT_CYCLE_YEARS, REPLACEMENT_DUE_DATE, QUANTITY, X, Y, NOTE, NOTE_KEY) SELECT ',
        QUOTE(e.SERIAL_NUMBER), ', b.BUILDING_ID, f.FLOOR_ID, ', QUOTE(e.EXTINGUISHER_TYPE), ', ', QUOTE(e.MANUFACTURE_DATE), ', ',
        QUOTE(e.REPLACEMENT_CYCLE_YEARS), ', ', QUOTE(e.REPLACEMENT_DUE_DATE), ', ', QUOTE(e.QUANTITY), ', ', QUOTE(e.X), ', ', QUOTE(e.Y), ', ',
        QUOTE(e.NOTE), ', ', QUOTE(e.NOTE_KEY),
        ' FROM building b, floor f WHERE b.BUILDING_NAME = ', QUOTE(b.BUILDING_NAME), ' AND f.FLOOR_NAME = ', QUOTE(f.FLOOR_NAME), ';') AS SQL_LINE
    FROM extinguisher e
    JOIN building b ON b.BUILDING_ID = e.BUILDING_ID
    JOIN floor    f ON f.FLOOR_ID    = e.FLOOR_ID
    WHERE b.BUILDING_NAME = '복지관'

    UNION ALL
    SELECT 2, h.HYDRANT_ID, CONCAT(
        'INSERT INTO fire_hydrant (SERIAL_NUMBER, HYDRANT_TYPE, OPERATION_TYPE, BUILDING_ID, FLOOR_ID, X, Y, LOCATION_DESCRIPTION, QR_KEY, IS_ACTIVE) SELECT ',
        QUOTE(h.SERIAL_NUMBER), ', ', QUOTE(h.HYDRANT_TYPE), ', ', QUOTE(h.OPERATION_TYPE), ', b.BUILDING_ID, f.FLOOR_ID, ', QUOTE(h.X), ', ', QUOTE(h.Y), ', ',
        QUOTE(h.LOCATION_DESCRIPTION), ', ', QUOTE(h.QR_KEY), ', ', QUOTE(h.IS_ACTIVE),
        ' FROM building b, floor f WHERE b.BUILDING_NAME = ', QUOTE(b.BUILDING_NAME), ' AND f.FLOOR_NAME = ', QUOTE(f.FLOOR_NAME), ';')
    FROM fire_hydrant h
    JOIN building b ON b.BUILDING_ID = h.BUILDING_ID
    JOIN floor    f ON f.FLOOR_ID    = h.FLOOR_ID
    WHERE b.BUILDING_NAME = '복지관'

    UNION ALL
    SELECT 3, q.EQUIPMENT_ID, CONCAT(
        'INSERT INTO facility_equipment (CATEGORY, SERIAL_NUMBER, EQUIPMENT_CODE, BUILDING_ID, FLOOR_ID, EQUIPMENT_TYPE, MANUFACTURER, LOCATION_DESCRIPTION, OUTDOOR_UNIT_COUNT, MANUFACTURE_DATE, REPLACEMENT_CYCLE_YEARS, REPLACEMENT_DUE_DATE, X, Y, NOTE, QR_KEY) SELECT ',
        QUOTE(q.CATEGORY), ', ', QUOTE(q.SERIAL_NUMBER), ', ', QUOTE(q.EQUIPMENT_CODE), ', b.BUILDING_ID, f.FLOOR_ID, ', QUOTE(q.EQUIPMENT_TYPE), ', ', QUOTE(q.MANUFACTURER), ', ',
        QUOTE(q.LOCATION_DESCRIPTION), ', ', QUOTE(q.OUTDOOR_UNIT_COUNT), ', ', QUOTE(q.MANUFACTURE_DATE), ', ', QUOTE(q.REPLACEMENT_CYCLE_YEARS), ', ', QUOTE(q.REPLACEMENT_DUE_DATE), ', ',
        QUOTE(q.X), ', ', QUOTE(q.Y), ', ', QUOTE(q.NOTE), ', ', QUOTE(q.QR_KEY),
        ' FROM building b, floor f WHERE b.BUILDING_NAME = ', QUOTE(b.BUILDING_NAME), ' AND f.FLOOR_NAME = ', QUOTE(f.FLOOR_NAME), ';')
    FROM facility_equipment q
    JOIN building b ON b.BUILDING_ID = q.BUILDING_ID
    JOIN floor    f ON f.FLOOR_ID    = q.FLOOR_ID
    WHERE b.BUILDING_NAME = '복지관'
) t
ORDER BY t.ORD, t.ID;
