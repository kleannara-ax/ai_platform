-- ============================================================
--  [module-fire] V42 — 3D 길 안내(네비게이션)용 건물 모델 표
--
--  평면도 위에 그린 벽·방·문·계단·통로를 실제 컬럼으로 저장한다.
--  좌표 규칙: X, Y 는 기존 소화기·소화전 좌표와 같은 "그 층 평면도 이미지 기준 %" (왼쪽 위 0,0 ~ 오른쪽 아래 100,100).
--            → 소화기 좌표를 그대로 길 안내 목적지로 쓴다.
--  실제 크기: 층마다 평면도 가로(WIDTH_M)·세로(DEPTH_M)를 실제 m 로 넣어 % 를 m 로 바꾼다.
--            (평면도 이미지는 실제 비율과 조금 다르게 그려져 있어 가로·세로를 따로 둔다)
--  실외: BUILDING_ID=99(옥외)·FLOOR_ID=99(옥외) 층 모델이 공장 전체 배치도다.
--
--  재실행 안전 (CREATE TABLE IF NOT EXISTS). 기존 표는 바꾸지 않는다. DROP · DELETE 없음.
-- ============================================================

SET NAMES utf8mb4;

-- 1) 층 모델 — 건물·층별 실제 크기와 실외 배치도 위 위치
CREATE TABLE IF NOT EXISTS fire_nav_floor (
    NAV_FLOOR_ID       BIGINT        NOT NULL AUTO_INCREMENT COMMENT '층 모델 ID',
    BUILDING_ID        BIGINT        NOT NULL                COMMENT '건물 ID (building.BUILDING_ID, 99 = 옥외)',
    FLOOR_ID           BIGINT        NOT NULL                COMMENT '층 ID (floor.FLOOR_ID, 99 = 옥외)',
    PLAN_IMAGE_PATH    VARCHAR(300)  NULL                    COMMENT '좌표 기준 평면도 이미지 경로',
    WIDTH_M            DECIMAL(8,2)  NOT NULL DEFAULT 20     COMMENT '평면도 가로(이미지 X 방향) 실제 길이(m)',
    DEPTH_M            DECIMAL(8,2)  NOT NULL DEFAULT 12     COMMENT '평면도 세로(이미지 Y 방향) 실제 길이(m)',
    FLOOR_HEIGHT_M     DECIMAL(6,2)  NOT NULL DEFAULT 4      COMMENT '층고(m) — 계단 단 높이 계산에 쓴다',
    ELEVATION_M        DECIMAL(8,2)  NOT NULL DEFAULT 0      COMMENT '바닥 높이(m, 지면 0 기준, 지하는 음수)',
    SITE_X_M           DECIMAL(9,2)  NOT NULL DEFAULT 0      COMMENT '실외 배치도 위 평면도 중심 X(m)',
    SITE_Z_M           DECIMAL(9,2)  NOT NULL DEFAULT 0      COMMENT '실외 배치도 위 평면도 중심 Z(m)',
    SITE_ROTATION_DEG  DECIMAL(6,2)  NOT NULL DEFAULT 0      COMMENT '실외 배치도 위 회전(도, 위에서 볼 때 시계 방향)',
    NOTE               VARCHAR(500)  NULL                    COMMENT '비고',

    CREATED_AT         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY         BIGINT        NULL COMMENT '생성자 사용자 ID',
    UPDATED_AT         DATETIME      NULL COMMENT '수정일시',
    UPDATED_BY         BIGINT        NULL COMMENT '수정자 사용자 ID',
    DELETED_YN         CHAR(1)       NOT NULL DEFAULT 'N' COMMENT '삭제 여부',
    DELETED_AT         DATETIME      NULL COMMENT '삭제일시',
    DELETED_BY         BIGINT        NULL COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (NAV_FLOOR_ID),
    CONSTRAINT UK_FIRE_NAV_FLOOR UNIQUE (BUILDING_ID, FLOOR_ID),
    INDEX IDX_FIRE_NAV_FLOOR_DELETED_YN (DELETED_YN)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='[module-fire] 길 안내 층 모델';

-- 2) 벽 — 선분 하나가 벽 하나
CREATE TABLE IF NOT EXISTS fire_nav_wall (
    NAV_WALL_ID        BIGINT        NOT NULL AUTO_INCREMENT COMMENT '벽 ID',
    NAV_FLOOR_ID       BIGINT        NOT NULL                COMMENT '층 모델 ID',
    X1                 DECIMAL(9,4)  NOT NULL                COMMENT '시작점 X(%)',
    Y1                 DECIMAL(9,4)  NOT NULL                COMMENT '시작점 Y(%)',
    X2                 DECIMAL(9,4)  NOT NULL                COMMENT '끝점 X(%)',
    Y2                 DECIMAL(9,4)  NOT NULL                COMMENT '끝점 Y(%)',
    THICKNESS_M        DECIMAL(5,2)  NOT NULL DEFAULT 0.2    COMMENT '두께(m)',
    HEIGHT_M           DECIMAL(6,2)  NULL                    COMMENT '높이(m), 비우면 층고',
    WALL_TYPE          VARCHAR(20)   NOT NULL DEFAULT 'INTERIOR' COMMENT '종류 (EXTERIOR 외벽 / INTERIOR 내벽 / GLASS 유리 / RAILING 난간)',

    CREATED_AT         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY         BIGINT        NULL COMMENT '생성자 사용자 ID',
    UPDATED_AT         DATETIME      NULL COMMENT '수정일시',
    UPDATED_BY         BIGINT        NULL COMMENT '수정자 사용자 ID',
    DELETED_YN         CHAR(1)       NOT NULL DEFAULT 'N' COMMENT '삭제 여부',
    DELETED_AT         DATETIME      NULL COMMENT '삭제일시',
    DELETED_BY         BIGINT        NULL COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (NAV_WALL_ID),
    INDEX IDX_FIRE_NAV_WALL_FLOOR (NAV_FLOOR_ID, DELETED_YN),
    CONSTRAINT FK_FIRE_NAV_WALL_FLOOR FOREIGN KEY (NAV_FLOOR_ID) REFERENCES fire_nav_floor (NAV_FLOOR_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='[module-fire] 길 안내 벽';

-- 3) 방 — 이름·종류와 글자 위치 (외곽선은 4) 꼭짓점 표)
CREATE TABLE IF NOT EXISTS fire_nav_room (
    NAV_ROOM_ID        BIGINT        NOT NULL AUTO_INCREMENT COMMENT '방 ID',
    NAV_FLOOR_ID       BIGINT        NOT NULL                COMMENT '층 모델 ID',
    ROOM_NAME          VARCHAR(100)  NOT NULL                COMMENT '방 이름 (길 안내 목적지 검색어)',
    ROOM_TYPE          VARCHAR(30)   NOT NULL DEFAULT 'ROOM' COMMENT '종류 (ROOM 실 / CORRIDOR 복도 / TOILET 화장실 / STAIR 계단실 / MACHINE 기계실 / OUTDOOR 실외 구역)',
    LABEL_X            DECIMAL(9,4)  NULL                    COMMENT '이름 표시 X(%)',
    LABEL_Y            DECIMAL(9,4)  NULL                    COMMENT '이름 표시 Y(%)',
    SEARCHABLE_YN      CHAR(1)       NOT NULL DEFAULT 'Y'    COMMENT '목적지 검색 대상 여부',

    CREATED_AT         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY         BIGINT        NULL COMMENT '생성자 사용자 ID',
    UPDATED_AT         DATETIME      NULL COMMENT '수정일시',
    UPDATED_BY         BIGINT        NULL COMMENT '수정자 사용자 ID',
    DELETED_YN         CHAR(1)       NOT NULL DEFAULT 'N' COMMENT '삭제 여부',
    DELETED_AT         DATETIME      NULL COMMENT '삭제일시',
    DELETED_BY         BIGINT        NULL COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (NAV_ROOM_ID),
    INDEX IDX_FIRE_NAV_ROOM_FLOOR (NAV_FLOOR_ID, DELETED_YN),
    INDEX IDX_FIRE_NAV_ROOM_NAME (ROOM_NAME),
    CONSTRAINT FK_FIRE_NAV_ROOM_FLOOR FOREIGN KEY (NAV_FLOOR_ID) REFERENCES fire_nav_floor (NAV_FLOOR_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='[module-fire] 길 안내 방';

-- 4) 방 외곽선 꼭짓점 (1:N)
CREATE TABLE IF NOT EXISTS fire_nav_room_point (
    NAV_ROOM_POINT_ID  BIGINT        NOT NULL AUTO_INCREMENT COMMENT '방 꼭짓점 ID',
    NAV_ROOM_ID        BIGINT        NOT NULL                COMMENT '방 ID',
    POINT_SEQ          INT           NOT NULL                COMMENT '꼭짓점 순서 (1부터)',
    X                  DECIMAL(9,4)  NOT NULL                COMMENT 'X(%)',
    Y                  DECIMAL(9,4)  NOT NULL                COMMENT 'Y(%)',

    CREATED_AT         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY         BIGINT        NULL COMMENT '생성자 사용자 ID',
    UPDATED_AT         DATETIME      NULL COMMENT '수정일시',
    UPDATED_BY         BIGINT        NULL COMMENT '수정자 사용자 ID',
    DELETED_YN         CHAR(1)       NOT NULL DEFAULT 'N' COMMENT '삭제 여부',
    DELETED_AT         DATETIME      NULL COMMENT '삭제일시',
    DELETED_BY         BIGINT        NULL COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (NAV_ROOM_POINT_ID),
    INDEX IDX_FIRE_NAV_ROOM_POINT_ROOM (NAV_ROOM_ID, DELETED_YN, POINT_SEQ),
    CONSTRAINT FK_FIRE_NAV_ROOM_POINT_ROOM FOREIGN KEY (NAV_ROOM_ID) REFERENCES fire_nav_room (NAV_ROOM_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='[module-fire] 길 안내 방 외곽선 꼭짓점';

-- 5) 문 — 벽에 뚫린 출입 지점
CREATE TABLE IF NOT EXISTS fire_nav_door (
    NAV_DOOR_ID        BIGINT        NOT NULL AUTO_INCREMENT COMMENT '문 ID',
    NAV_FLOOR_ID       BIGINT        NOT NULL                COMMENT '층 모델 ID',
    X                  DECIMAL(9,4)  NOT NULL                COMMENT '문 가운데 X(%)',
    Y                  DECIMAL(9,4)  NOT NULL                COMMENT '문 가운데 Y(%)',
    WIDTH_M            DECIMAL(5,2)  NOT NULL DEFAULT 0.9    COMMENT '폭(m)',
    ANGLE_DEG          DECIMAL(6,2)  NOT NULL DEFAULT 0      COMMENT '문이 놓인 벽 방향(도, 평면도 기준 0 = 가로)',
    DOOR_TYPE          VARCHAR(20)   NOT NULL DEFAULT 'SINGLE' COMMENT '종류 (SINGLE 외여닫이 / DOUBLE 양여닫이 / OPENING 문 없는 통로 / EMERGENCY 비상구)',
    ENTRANCE_YN        CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '건물 출입구 여부 (길 안내 출발점 목록)',
    ENTRANCE_NAME      VARCHAR(100)  NULL                    COMMENT '출입구 이름 (예: 복지관 정면 출입구)',

    CREATED_AT         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY         BIGINT        NULL COMMENT '생성자 사용자 ID',
    UPDATED_AT         DATETIME      NULL COMMENT '수정일시',
    UPDATED_BY         BIGINT        NULL COMMENT '수정자 사용자 ID',
    DELETED_YN         CHAR(1)       NOT NULL DEFAULT 'N' COMMENT '삭제 여부',
    DELETED_AT         DATETIME      NULL COMMENT '삭제일시',
    DELETED_BY         BIGINT        NULL COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (NAV_DOOR_ID),
    INDEX IDX_FIRE_NAV_DOOR_FLOOR (NAV_FLOOR_ID, DELETED_YN),
    CONSTRAINT FK_FIRE_NAV_DOOR_FLOOR FOREIGN KEY (NAV_FLOOR_ID) REFERENCES fire_nav_floor (NAV_FLOOR_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='[module-fire] 길 안내 문';

-- 6) 계단 — 아래층과 위층을 잇는다. 단 높이 = (위층 바닥 높이 - 아래층 바닥 높이) / STEP_COUNT
CREATE TABLE IF NOT EXISTS fire_nav_stair (
    NAV_STAIR_ID       BIGINT        NOT NULL AUTO_INCREMENT COMMENT '계단 ID',
    STAIR_NAME         VARCHAR(100)  NULL                    COMMENT '계단 이름 (예: 중앙 계단)',
    LOWER_NAV_FLOOR_ID BIGINT        NOT NULL                COMMENT '아래층 모델 ID (계단이 시작하는 층)',
    UPPER_NAV_FLOOR_ID BIGINT        NOT NULL                COMMENT '위층 모델 ID (계단이 끝나는 층)',
    SHAPE              VARCHAR(20)   NOT NULL DEFAULT 'U_TURN' COMMENT '모양 (STRAIGHT 일자 / U_TURN 중간 참에서 되돌아 오르는 계단)',
    START_X            DECIMAL(9,4)  NOT NULL                COMMENT '첫 단 가운데 X(%, 아래층 평면도 기준)',
    START_Y            DECIMAL(9,4)  NOT NULL                COMMENT '첫 단 가운데 Y(%, 아래층 평면도 기준)',
    ANGLE_DEG          DECIMAL(6,2)  NOT NULL DEFAULT 0      COMMENT '첫 계단참까지 오르는 방향(도, 평면도 기준 0 = 오른쪽, 시계 방향 +)',
    FLIGHT_WIDTH_M     DECIMAL(5,2)  NOT NULL DEFAULT 1.2    COMMENT '계단 한 줄 폭(m)',
    RUN_LENGTH_M       DECIMAL(6,2)  NOT NULL DEFAULT 3.6    COMMENT '한 줄(첫 단~참)의 수평 길이(m)',
    STEP_COUNT         INT           NOT NULL DEFAULT 24     COMMENT '전체 단 수 (U자형은 두 줄 합)',
    LANDING_DEPTH_M    DECIMAL(5,2)  NOT NULL DEFAULT 1.2    COMMENT '중간 참 깊이(m)',
    TURN_DIR           VARCHAR(10)   NOT NULL DEFAULT 'LEFT' COMMENT 'U자형 되돌아 오르는 쪽 (LEFT / RIGHT, 오르는 방향 기준)',
    GAP_M              DECIMAL(5,2)  NOT NULL DEFAULT 0.2    COMMENT 'U자형 두 줄 사이 간격(m)',

    CREATED_AT         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY         BIGINT        NULL COMMENT '생성자 사용자 ID',
    UPDATED_AT         DATETIME      NULL COMMENT '수정일시',
    UPDATED_BY         BIGINT        NULL COMMENT '수정자 사용자 ID',
    DELETED_YN         CHAR(1)       NOT NULL DEFAULT 'N' COMMENT '삭제 여부',
    DELETED_AT         DATETIME      NULL COMMENT '삭제일시',
    DELETED_BY         BIGINT        NULL COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (NAV_STAIR_ID),
    INDEX IDX_FIRE_NAV_STAIR_LOWER (LOWER_NAV_FLOOR_ID, DELETED_YN),
    INDEX IDX_FIRE_NAV_STAIR_UPPER (UPPER_NAV_FLOOR_ID, DELETED_YN),
    CONSTRAINT FK_FIRE_NAV_STAIR_LOWER FOREIGN KEY (LOWER_NAV_FLOOR_ID) REFERENCES fire_nav_floor (NAV_FLOOR_ID),
    CONSTRAINT FK_FIRE_NAV_STAIR_UPPER FOREIGN KEY (UPPER_NAV_FLOOR_ID) REFERENCES fire_nav_floor (NAV_FLOOR_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='[module-fire] 길 안내 계단';

-- 7) 통로 점 — 길 찾기 연결망의 점 (복도 꺾이는 곳·문·계단 끝·출입구·실외 길)
CREATE TABLE IF NOT EXISTS fire_nav_node (
    NAV_NODE_ID        BIGINT        NOT NULL AUTO_INCREMENT COMMENT '통로 점 ID',
    NAV_FLOOR_ID       BIGINT        NOT NULL                COMMENT '층 모델 ID',
    X                  DECIMAL(9,4)  NOT NULL                COMMENT 'X(%)',
    Y                  DECIMAL(9,4)  NOT NULL                COMMENT 'Y(%)',
    NODE_TYPE          VARCHAR(20)   NOT NULL DEFAULT 'PATH' COMMENT '종류 (PATH 통로 / DOOR 문 / STAIR 계단 끝 / ENTRANCE 건물 출입구 / GATE 정문·후문)',
    NODE_NAME          VARCHAR(100)  NULL                    COMMENT '이름 (출입구·정문 등 출발점 목록에 보인다)',
    NAV_DOOR_ID        BIGINT        NULL                    COMMENT '연결된 문 ID',
    NAV_STAIR_ID       BIGINT        NULL                    COMMENT '연결된 계단 ID',
    STAIR_END          VARCHAR(10)   NULL                    COMMENT '계단 끝 (BOTTOM 아래 / TOP 위)',

    CREATED_AT         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY         BIGINT        NULL COMMENT '생성자 사용자 ID',
    UPDATED_AT         DATETIME      NULL COMMENT '수정일시',
    UPDATED_BY         BIGINT        NULL COMMENT '수정자 사용자 ID',
    DELETED_YN         CHAR(1)       NOT NULL DEFAULT 'N' COMMENT '삭제 여부',
    DELETED_AT         DATETIME      NULL COMMENT '삭제일시',
    DELETED_BY         BIGINT        NULL COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (NAV_NODE_ID),
    INDEX IDX_FIRE_NAV_NODE_FLOOR (NAV_FLOOR_ID, DELETED_YN),
    INDEX IDX_FIRE_NAV_NODE_STAIR (NAV_STAIR_ID),
    CONSTRAINT FK_FIRE_NAV_NODE_FLOOR FOREIGN KEY (NAV_FLOOR_ID) REFERENCES fire_nav_floor (NAV_FLOOR_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='[module-fire] 길 안내 통로 점';

-- 8) 통로 선 — 두 통로 점을 잇는 걸을 수 있는 길 (층이 다른 점끼리는 계단·출입구 연결)
CREATE TABLE IF NOT EXISTS fire_nav_edge (
    NAV_EDGE_ID        BIGINT        NOT NULL AUTO_INCREMENT COMMENT '통로 선 ID',
    FROM_NODE_ID       BIGINT        NOT NULL                COMMENT '시작 통로 점 ID',
    TO_NODE_ID         BIGINT        NOT NULL                COMMENT '끝 통로 점 ID',
    EDGE_TYPE          VARCHAR(20)   NOT NULL DEFAULT 'WALK' COMMENT '종류 (WALK 걷기 / STAIR 계단 / OUTDOOR 실외 길 / LINK 건물 안팎 연결)',
    ONE_WAY_YN         CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '한 방향만 갈 수 있는지',

    CREATED_AT         DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY         BIGINT        NULL COMMENT '생성자 사용자 ID',
    UPDATED_AT         DATETIME      NULL COMMENT '수정일시',
    UPDATED_BY         BIGINT        NULL COMMENT '수정자 사용자 ID',
    DELETED_YN         CHAR(1)       NOT NULL DEFAULT 'N' COMMENT '삭제 여부',
    DELETED_AT         DATETIME      NULL COMMENT '삭제일시',
    DELETED_BY         BIGINT        NULL COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (NAV_EDGE_ID),
    INDEX IDX_FIRE_NAV_EDGE_FROM (FROM_NODE_ID, DELETED_YN),
    INDEX IDX_FIRE_NAV_EDGE_TO (TO_NODE_ID, DELETED_YN),
    CONSTRAINT FK_FIRE_NAV_EDGE_FROM FOREIGN KEY (FROM_NODE_ID) REFERENCES fire_nav_node (NAV_NODE_ID),
    CONSTRAINT FK_FIRE_NAV_EDGE_TO FOREIGN KEY (TO_NODE_ID) REFERENCES fire_nav_node (NAV_NODE_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='[module-fire] 길 안내 통로 선';
