-- 2026-12-29 유동상 운전일지 요약(그외) 직접 입력 3칸 + 세부 운영내역 보일러 정비 표시 · 소각재 업체 표
--  · 컬럼 4개와 표 1개를 추가만 한다. 이미 있는 값은 바뀌지 않는다. 여러 번 실행해도 안전하다.
--  · 새 프로그램을 올리기 전에 실행한다 (컬럼이 없으면 두 화면 조회가 실패한다).

ALTER TABLE steam_fluidized_detail_daily
    ADD COLUMN IF NOT EXISTS BOILER_STOP_YN CHAR(1) NULL COMMENT '보일러 정비로 멈춘 날(Y) — 운휴시간 고정비를 내지 않는다' AFTER INSPECTION_FEE_QTY;

ALTER TABLE steam_fluidized_daily_log
    ADD COLUMN IF NOT EXISTS UNWEIGHED_KG DECIMAL(18,6) NULL COMMENT '소각량 미계근(KG) — 요약(그외) 직접 입력' AFTER INCOMBUSTIBLE_NIGHT,
    ADD COLUMN IF NOT EXISTS MIXED_FUEL_QTY DECIMAL(18,6) NULL COMMENT '소각량 혼합연료 — 요약(그외) 직접 입력' AFTER UNWEIGHED_KG,
    ADD COLUMN IF NOT EXISTS AUTO_HOPPER_QTY DECIMAL(18,6) NULL COMMENT '소각량 자동호퍼 — 요약(그외) 직접 입력' AFTER MIXED_FUEL_QTY;

-- ── 유동상 소각재 반출 업체 (2026-12-29) ──
CREATE TABLE IF NOT EXISTS steam_fluidized_ash_vendor (
    ASH_VENDOR_ID  BIGINT        NOT NULL AUTO_INCREMENT COMMENT '유동상 소각재 반출 업체 ID (PK)',
    YEAR_NO        INT           NOT NULL COMMENT '업체가 바뀐 연도',
    MONTH_NO       INT           NOT NULL COMMENT '업체가 바뀐 월 (1~12) — 다음 변경이 있을 때까지 뒤 달에도 이어진다',
    SHEET_ROW_NO   INT           NOT NULL COMMENT '세부 운영내역 서식 행 번호 (비산재 50~57, 바닥재 59~62, 슬러지위탁 81~91)',
    VENDOR_NAME    VARCHAR(100)  NULL COMMENT '업체명 — 비우면 이 달부터 쓰지 않는 칸. 행이 없으면 서식의 기본 이름',
    CREATED_AT     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY     BIGINT        NULL COMMENT '생성자 사용자 ID',
    UPDATED_AT     DATETIME      NULL COMMENT '수정일시',
    UPDATED_BY     BIGINT        NULL COMMENT '수정자 사용자 ID',
    DELETED_YN     CHAR(1)       NOT NULL DEFAULT 'N' COMMENT '삭제 여부 (Y/N)',
    DELETED_AT     DATETIME      NULL COMMENT '삭제일시',
    DELETED_BY     BIGINT        NULL COMMENT '삭제자 사용자 ID',
    PRIMARY KEY (ASH_VENDOR_ID),
    CONSTRAINT UK_STEAM_FLUIDIZED_ASH_VENDOR_KEY UNIQUE (YEAR_NO, MONTH_NO, SHEET_ROW_NO)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='[module-steam-energy] 유동상 소각재 반출 · 슬러지 위탁 업체 — 업체가 바뀐 달의 칸별 이름';
CREATE INDEX IF NOT EXISTS IDX_STEAM_FLUIDIZED_ASH_VENDOR_DELETED_YN ON steam_fluidized_ash_vendor (DELETED_YN);
