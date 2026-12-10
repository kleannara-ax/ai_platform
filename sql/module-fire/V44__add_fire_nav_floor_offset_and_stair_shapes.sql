-- =============================================================================
-- [module-fire] 길 안내 모델 — 층 평면도 위치 · 계단 모양 추가
-- 작성일: 2026-12-10
--
-- 1) fire_nav_floor 에 OFFSET_X_M / OFFSET_Z_M 추가
--    층마다 평면도 이미지가 담은 범위·크기가 달라, 위아래 층을 겹쳐 맞추려면
--    가로·세로(m) 말고도 "건물 기준 평면도 중심 위치" 가 필요하다.
--    층 m 좌표 = (OFFSET_X_M + (x/100 - 0.5) × WIDTH_M, OFFSET_Z_M + (y/100 - 0.5) × DEPTH_M)
--    기존 행은 0 (지금과 같은 위치).
-- 2) fire_nav_stair.SHAPE 에 STRAIGHT_LANDING(일자+중간 참), L_TURN(ㄱ자), SPIRAL(나선) 추가
--    컬럼 타입은 그대로, COMMENT 만 고친다. 값 검사는 서비스(NavModelService.STAIR_SHAPES)가 한다.
--
-- 재실행 안전 (ADD COLUMN IF NOT EXISTS / MODIFY 는 같은 정의로 덮어쓴다).
-- =============================================================================

ALTER TABLE fire_nav_floor
    ADD COLUMN IF NOT EXISTS OFFSET_X_M DECIMAL(9,2) NOT NULL DEFAULT 0
        COMMENT '건물 기준 이 층 평면도 중심 X(m) — 층마다 평면도 범위가 달라 위아래 층을 맞출 때 사용' AFTER ELEVATION_M,
    ADD COLUMN IF NOT EXISTS OFFSET_Z_M DECIMAL(9,2) NOT NULL DEFAULT 0
        COMMENT '건물 기준 이 층 평면도 중심 Z(m, 평면도 아래쪽이 +)' AFTER OFFSET_X_M;

ALTER TABLE fire_nav_stair
    MODIFY COLUMN SHAPE VARCHAR(20) NOT NULL DEFAULT 'U_TURN'
        COMMENT '모양 (STRAIGHT 일자 / STRAIGHT_LANDING 일자+중간 참 / L_TURN ㄱ자 / U_TURN 되돌아 오르는 U자 / SPIRAL 나선)',
    MODIFY COLUMN TURN_DIR VARCHAR(10) NOT NULL DEFAULT 'LEFT'
        COMMENT '꺾는 쪽 (LEFT / RIGHT, 오르는 방향 기준) — ㄱ자·U자는 꺾는 쪽, 나선은 도는 쪽';
