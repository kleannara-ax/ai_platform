-- =============================================================================
-- [module-fire] 길 안내 모델 — 집기 (테이블·의자·캐비닛 등) · 계단 층간 연동
-- 작성일: 2026-12-10
--
-- 1) 집기 표 fire_nav_furniture (새 표)
-- 2) fire_nav_room.ROOM_TYPE 에 OUTLINE(바닥 범위) 추가 — COMMENT 만
-- 3) fire_nav_stair 에 UPPER_X / UPPER_Y 추가 — 계단 층간 연동
--      층마다 평면도가 담은 범위·크기가 달라서, 같은 계단이 아래층·위층 평면도에서 다른 자리에 그려져 있다.
--      계단 첫 단 위치를 아래층 평면도 좌표(START_X/Y)와 위층 평면도 좌표(UPPER_X/Y) 두 가지로 저장해 두고,
--      편집기가 두 좌표가 같은 실제 위치가 되도록 층 위치(OFFSET_X_M/OFFSET_Z_M)를 맞춘다. NULL = 연동 안 함.
--
-- 3D 도면을 실제처럼 보이게 하려고 층마다 집기를 놓는다.
--   위치(X, Y)는 소화기와 같은 "평면도 기준 %", 크기(가로·세로·높이)는 실제 m.
--   ANGLE_DEG 는 평면도에서 시계 방향(0 = 가로가 평면도 가로와 나란함).
-- 종류 값 검사는 서비스(NavModelService.FURNITURE_TYPES)가 한다.
-- 방 종류에 OUTLINE(바닥 범위·건물 외곽)도 추가했다 — 컬럼은 그대로, COMMENT 만 고친다.
--
-- 재실행 안전 (CREATE TABLE IF NOT EXISTS / ADD COLUMN IF NOT EXISTS / MODIFY 는 같은 정의로 덮어쓴다).
-- =============================================================================

CREATE TABLE IF NOT EXISTS fire_nav_furniture (
    NAV_FURNITURE_ID   BIGINT        NOT NULL AUTO_INCREMENT COMMENT '집기 ID',
    NAV_FLOOR_ID       BIGINT        NOT NULL                COMMENT '층 모델 ID',
    FURNITURE_TYPE     VARCHAR(20)   NOT NULL DEFAULT 'BOX'  COMMENT '종류 (TABLE 테이블 / ROUND_TABLE 원형 테이블 / DESK 책상 / CHAIR 의자 / SOFA 소파 / CABINET 캐비닛 / SHELF 선반 / PARTITION 칸막이 / COUNTER 카운터 / BED 침대 / PLANT 화분 / MACHINE 설비 / BOX 상자)',
    FURNITURE_NAME     VARCHAR(100)  NULL                    COMMENT '이름 (선택)',
    X                  DECIMAL(9,4)  NOT NULL                COMMENT '가운데 X(%)',
    Y                  DECIMAL(9,4)  NOT NULL                COMMENT '가운데 Y(%)',
    WIDTH_M            DECIMAL(5,2)  NOT NULL DEFAULT 1.2    COMMENT '가로(m)',
    DEPTH_M            DECIMAL(5,2)  NOT NULL DEFAULT 0.6    COMMENT '세로(m)',
    HEIGHT_M           DECIMAL(5,2)  NOT NULL DEFAULT 0.75   COMMENT '높이(m)',
    ANGLE_DEG          DECIMAL(6,2)  NOT NULL DEFAULT 0      COMMENT '회전(도, 평면도에서 시계 방향)',

    CREATED_AT         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY         BIGINT        NULL COMMENT '생성자 사용자 ID',
    UPDATED_AT         DATETIME      NULL COMMENT '수정일시',
    UPDATED_BY         BIGINT        NULL COMMENT '수정자 사용자 ID',
    DELETED_YN         CHAR(1)       NOT NULL DEFAULT 'N' COMMENT '삭제 여부',
    DELETED_AT         DATETIME      NULL COMMENT '삭제일시',
    DELETED_BY         BIGINT        NULL COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (NAV_FURNITURE_ID),
    INDEX IDX_FIRE_NAV_FURNITURE_FLOOR (NAV_FLOOR_ID, DELETED_YN),
    CONSTRAINT FK_FIRE_NAV_FURNITURE_FLOOR FOREIGN KEY (NAV_FLOOR_ID) REFERENCES fire_nav_floor (NAV_FLOOR_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='[module-fire] 길 안내 집기 (테이블·의자 등)';

ALTER TABLE fire_nav_room
    MODIFY COLUMN ROOM_TYPE VARCHAR(30) NOT NULL DEFAULT 'ROOM'
        COMMENT '종류 (ROOM 실 / CORRIDOR 복도 / TOILET 화장실 / STAIR 계단실 / MACHINE 기계실 / OUTDOOR 실외 구역 / OUTLINE 바닥 범위·건물 외곽)';

ALTER TABLE fire_nav_stair
    ADD COLUMN IF NOT EXISTS UPPER_X DECIMAL(9,4) NULL COMMENT '위층 평면도에서 본 첫 단 X(%) — 층간 연동 기준 (NULL = 연동 안 함)' AFTER GAP_M,
    ADD COLUMN IF NOT EXISTS UPPER_Y DECIMAL(9,4) NULL COMMENT '위층 평면도에서 본 첫 단 Y(%) — 층간 연동 기준 (NULL = 연동 안 함)' AFTER UPPER_X;
