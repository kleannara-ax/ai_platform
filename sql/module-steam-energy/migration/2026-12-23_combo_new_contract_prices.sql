-- =====================================================================
-- [module-steam-energy] 복합보일러 새 계약(2026-11~) 단가 · 보증량 반영
-- 작성일 : 2026-12-23
-- 배경   : 2026년 11월부터 인보이스 양식이 BSC · ASC → BSCⅠ · BSCⅡ · ASC 로 바뀌었다
--          (원본: KleanNara SRF Boiler AOT invoice(11월).xls 의 Summary(VK) · Accumulated steam volume).
--            1. BSCⅠ = 25,311원 × 계수 1 × BSCⅠ 물량,  2. BSCⅡ = 18,000원 × BSCⅡ 물량,  3. ASC = 16,194원 × 계수 1 × 초과 물량
-- 전제   : 01_schema.sql 을 먼저 실행한다 (BSC2_* 컬럼).
-- 남는 것: 2026년 10월까지의 모든 값. comb_bsc_guarantee(BSCⅠ+BSCⅡ 합계)도 이미 들어 있는 값을 바꾸지 않는다.
-- 재실행 안전. DROP/TRUNCATE/DELETE 없음 — 옛 계약 값 그대로인 칸과 비어 있는 칸만 바꾸므로, 화면에서 고친 값은 덮어쓰지 않는다.
-- =====================================================================

-- 1) 2026년 11 · 12월 단가 — 옛 계약 값이 남아 있는 것만 새 값으로
UPDATE steam_price SET PRICE_VALUE = 25311, UPDATED_AT = NOW()
 WHERE YEAR_NO = 2026 AND MONTH_NO IN (11, 12) AND ITEM_CODE = 'comb_bsc' AND (PRICE_VALUE IS NULL OR PRICE_VALUE = 18100);
UPDATE steam_price SET PRICE_VALUE = 1, UPDATED_AT = NOW()
 WHERE YEAR_NO = 2026 AND MONTH_NO IN (11, 12) AND ITEM_CODE = 'comb_bsc_factor' AND (PRICE_VALUE IS NULL OR PRICE_VALUE = 1.185);
UPDATE steam_price SET PRICE_VALUE = 16194, UPDATED_AT = NOW()
 WHERE YEAR_NO = 2026 AND MONTH_NO IN (11, 12) AND ITEM_CODE = 'comb_asc' AND (PRICE_VALUE IS NULL OR PRICE_VALUE = 11500);
UPDATE steam_price SET PRICE_VALUE = 1, UPDATED_AT = NOW()
 WHERE YEAR_NO = 2026 AND MONTH_NO IN (11, 12) AND ITEM_CODE = 'comb_asc_factor' AND (PRICE_VALUE IS NULL OR PRICE_VALUE = 1.28);

-- 2) 없는 단가는 새로 넣는다 (BSCⅡ 단가는 새 항목)
INSERT INTO steam_price (YEAR_NO, MONTH_NO, FACILITY, ITEM_CODE, ITEM_NAME, INPUT_TYPE, UNIT, PRICE_VALUE, REMARK, CREATED_AT)
SELECT 2026, m.MONTH_NO, '복합보일러', p.CODE, p.NAME, 'DIRECT', p.UNIT, p.VAL, '2026-11 새 계약', NOW()
  FROM (SELECT 11 AS MONTH_NO UNION ALL SELECT 12) m
  JOIN (SELECT 'comb_bsc' AS CODE, 'BSC 단가' AS NAME, '원/톤' AS UNIT, 25311 AS VAL
        UNION ALL SELECT 'comb_bsc_factor', 'BSC FACTOR', NULL, 1
        UNION ALL SELECT 'comb_bsc2', 'BSCⅡ 단가', '원/톤', 18000
        UNION ALL SELECT 'comb_asc', 'ASC 단가', '원/톤', 16194
        UNION ALL SELECT 'comb_asc_factor', 'ASC FACTOR', NULL, 1) p
 WHERE NOT EXISTS (SELECT 1 FROM steam_price x WHERE x.YEAR_NO = 2026 AND x.MONTH_NO = m.MONTH_NO AND x.ITEM_CODE = p.CODE);

-- 3) 계약 물량 (Accumulated steam volume, 2026-11 ~ 2027-10)
CREATE TEMPORARY TABLE IF NOT EXISTS tmp_combo_contract (YEAR_NO INT, MONTH_NO INT, BSC1 DECIMAL(18,6), BSC2 DECIMAL(18,6), PRIMARY KEY (YEAR_NO, MONTH_NO));
REPLACE INTO tmp_combo_contract VALUES
    (2026, 11, 42000, 3263), (2026, 12, 42000, 2124), (2027, 1, 41880, 2124), (2027, 2, 38160, 1908),
    (2027, 3, 41880, 2124), (2027, 4, 37440, 1872), (2027, 5, 41760, 2088), (2027, 6, 40320, 2016),
    (2027, 7, 41760, 2088), (2027, 8, 41760, 2088), (2027, 9, 32400, 1620), (2027, 10, 33840, 1692);

INSERT INTO steam_price (YEAR_NO, MONTH_NO, FACILITY, ITEM_CODE, ITEM_NAME, INPUT_TYPE, UNIT, PRICE_VALUE, REMARK, CREATED_AT)
SELECT c.YEAR_NO, c.MONTH_NO, '복합보일러', 'comb_bsc2_guarantee', 'BSCⅡ 보증량', 'DIRECT', NULL, c.BSC2, '2026-11 새 계약', NOW()
  FROM tmp_combo_contract c
 WHERE NOT EXISTS (SELECT 1 FROM steam_price x WHERE x.YEAR_NO = c.YEAR_NO AND x.MONTH_NO = c.MONTH_NO AND x.ITEM_CODE = 'comb_bsc2_guarantee');
INSERT INTO steam_price (YEAR_NO, MONTH_NO, FACILITY, ITEM_CODE, ITEM_NAME, INPUT_TYPE, UNIT, PRICE_VALUE, REMARK, CREATED_AT)
SELECT c.YEAR_NO, c.MONTH_NO, '복합보일러', 'comb_bsc_guarantee', 'BSC 보증량', 'DIRECT', NULL, c.BSC1 + c.BSC2, '2026-11 새 계약', NOW()
  FROM tmp_combo_contract c
 WHERE NOT EXISTS (SELECT 1 FROM steam_price x WHERE x.YEAR_NO = c.YEAR_NO AND x.MONTH_NO = c.MONTH_NO AND x.ITEM_CODE = 'comb_bsc_guarantee');

-- 누계 표의 계약 물량 — 아직 새 계약으로 바뀌지 않은 줄(BSCⅡ 가 빈 줄)만
INSERT IGNORE INTO steam_srf_invoice_accumulated (YEAR_NO, MONTH_NO, CREATED_AT) SELECT YEAR_NO, MONTH_NO, NOW() FROM tmp_combo_contract;
UPDATE steam_srf_invoice_accumulated a JOIN tmp_combo_contract c USING (YEAR_NO, MONTH_NO)
   SET a.CONTRACT_VOLUME = c.BSC1, a.CONTRACT_BSC2_VOLUME = c.BSC2, a.UPDATED_AT = NOW()
 WHERE a.CONTRACT_BSC2_VOLUME IS NULL;

-- 4) 인보이스 Summary(VK) — 단가 입력 값을 그대로 옮긴다 (화면의 단가 연동과 같은 규칙). BSCⅡ 물량이 빈 달만
INSERT IGNORE INTO steam_srf_invoice_summary (YEAR_NO, MONTH_NO, CREATED_AT) SELECT YEAR_NO, MONTH_NO, NOW() FROM tmp_combo_contract;
UPDATE steam_srf_invoice_summary s
  JOIN tmp_combo_contract c USING (YEAR_NO, MONTH_NO)
  JOIN (SELECT YEAR_NO, MONTH_NO,
               MAX(CASE WHEN ITEM_CODE = 'comb_bsc' THEN PRICE_VALUE END) AS BSC,
               MAX(CASE WHEN ITEM_CODE = 'comb_bsc_factor' THEN PRICE_VALUE END) AS BSC_FACTOR,
               MAX(CASE WHEN ITEM_CODE = 'comb_bsc2' THEN PRICE_VALUE END) AS BSC2,
               MAX(CASE WHEN ITEM_CODE = 'comb_asc' THEN PRICE_VALUE END) AS ASC_PRICE,
               MAX(CASE WHEN ITEM_CODE = 'comb_asc_factor' THEN PRICE_VALUE END) AS ASC_FACTOR,
               MAX(CASE WHEN ITEM_CODE = 'comb_bsc_guarantee' THEN PRICE_VALUE END) AS TOTAL_TON,
               MAX(CASE WHEN ITEM_CODE = 'comb_bsc2_guarantee' THEN PRICE_VALUE END) AS BSC2_TON
          FROM steam_price WHERE DELETED_YN = 'N' GROUP BY YEAR_NO, MONTH_NO) p USING (YEAR_NO, MONTH_NO)
   SET s.BSC_RATE = COALESCE(p.BSC, s.BSC_RATE), s.BSC_FACTOR = COALESCE(p.BSC_FACTOR, s.BSC_FACTOR), s.BSC2_RATE = p.BSC2,
       s.ASC_RATE = COALESCE(p.ASC_PRICE, s.ASC_RATE), s.ASC_FACTOR = COALESCE(p.ASC_FACTOR, s.ASC_FACTOR),
       s.BSC_STEAM_AMOUNT = p.TOTAL_TON - p.BSC2_TON, s.BSC2_STEAM_AMOUNT = p.BSC2_TON, s.UPDATED_AT = NOW()
 WHERE s.BSC2_STEAM_AMOUNT IS NULL;

DROP TEMPORARY TABLE IF EXISTS tmp_combo_contract;
