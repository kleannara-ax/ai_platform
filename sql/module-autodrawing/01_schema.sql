-- ============================================================
--  module-autodrawing : 스키마 (DDL)
--  MariaDB 10.11+ / utf8mb4
--
--  원칙 (모듈 생성 프롬프트 v5, 4-1)
--   - 입력 항목 1개 = 실제 컬럼 1개. 프로젝트 전체를 JSON 한 칸에 담지 않는다.
--   - 도면 요소(선/치수/문자 등)는 저장하지 않는다.
--     아래 입력값으로 화면을 열 때마다 다시 생성한다.
--   - 재실행 안전: CREATE TABLE IF NOT EXISTS 만 사용 (DROP/TRUNCATE/DELETE 없음)
--   - core 테이블(core_user 등)에는 FK를 만들지 않는다. 사용자 ID 값만 저장한다.
--
--  테이블 (11개)
--   autodrawing_project          도면 기본정보
--   autodrawing_section          축 구간 (1:N)
--   autodrawing_tap              TAP 좌/우 (1:N)
--   autodrawing_keyway           키홈 (1:N)
--   autodrawing_snapring         스냅링 (1:N)
--   autodrawing_bearing          베어링 (1:N)
--   autodrawing_through_hole     관통홀 (1:N)
--   autodrawing_chain_gear       체인기어 (1:N)
--   autodrawing_chain_gear_boss  체인기어 보스 (체인기어 1:N)
--   autodrawing_note             도면 노트(주기) 줄 (1:N)
--   autodrawing_annotation       편집기 주석 - 데이텀/기하공차/표면거칠기 (1:N)
-- ============================================================

SET NAMES utf8mb4;

-- ------------------------------------------------------------
-- 1. 도면 기본정보
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS autodrawing_project (
    PROJECT_ID             BIGINT        NOT NULL AUTO_INCREMENT COMMENT '프로젝트 ID',
    PROJECT_UUID           VARCHAR(100)  NOT NULL                COMMENT '프로젝트 고유 식별자 (화면 ID)',
    TEAM_ID                VARCHAR(50)   NOT NULL                COMMENT '팀 ID',
    PROJECT_NAME           VARCHAR(200)  NOT NULL                COMMENT '프로젝트명',
    DRAWING_TYPE           VARCHAR(30)   NOT NULL DEFAULT 'shaft' COMMENT '도면 유형 (shaft 등)',
    SHAFT_TYPE             VARCHAR(20)   NOT NULL DEFAULT 'solid' COMMENT '축 종류 (solid/hollow)',
    HOLLOW_OUTER_DIAMETER  DECIMAL(10,2) NULL                    COMMENT '중공축 외경',
    HOLLOW_BORE_DIAMETER   DECIMAL(10,2) NULL                    COMMENT '중공축 내경',
    TOTAL_LENGTH           DECIMAL(10,2) NULL                    COMMENT '전체 길이',
    PART_NAME              VARCHAR(200)  NULL                    COMMENT '부품명',
    PART_NO                VARCHAR(100)  NULL                    COMMENT '부품번호',
    MATERIAL               VARCHAR(100)  NULL                    COMMENT '재질',
    PAPER_SIZE             VARCHAR(10)   NOT NULL DEFAULT 'A3'   COMMENT '용지 크기',
    DRAWING_SCALE          VARCHAR(20)   NOT NULL DEFAULT '1:1'  COMMENT '척도',
    PROJECTION_METHOD      VARCHAR(20)   NOT NULL DEFAULT '3각법' COMMENT '투상법',
    UNIT                   VARCHAR(10)   NOT NULL DEFAULT 'mm'   COMMENT '단위',
    QUANTITY               VARCHAR(50)   NULL                    COMMENT '수량 (편집기 주석 패널)',
    REMARKS                VARCHAR(500)  NULL                    COMMENT '비고 (편집기 주석 패널)',
    SURFACE_FINISH         VARCHAR(100)  NULL                    COMMENT '표면거칠기 표기 (편집기 주석 패널)',
    NOTE_FONT_SIZE         DECIMAL(5,1)  NULL                    COMMENT '노트 글자 크기',
    LEGACY_MIGRATED_YN     CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '기존(JSON) 데이터 이전 여부',

    CREATED_AT             DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY             BIGINT        NULL                    COMMENT '생성자 사용자 ID',
    UPDATED_AT             DATETIME      NULL                    COMMENT '수정일시',
    UPDATED_BY             BIGINT        NULL                    COMMENT '수정자 사용자 ID',
    DELETED_YN             CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '삭제 여부',
    DELETED_AT             DATETIME      NULL                    COMMENT '삭제일시',
    DELETED_BY             BIGINT        NULL                    COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (PROJECT_ID),
    CONSTRAINT UK_AUTODRAWING_PROJECT_UUID UNIQUE (PROJECT_UUID),
    INDEX IDX_AUTODRAWING_PROJECT_TEAM (TEAM_ID, DELETED_YN),
    INDEX IDX_AUTODRAWING_PROJECT_UPDATED (UPDATED_AT)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='자동도면 프로젝트 (도면 기본정보)';

-- ------------------------------------------------------------
-- 2. 축 구간
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS autodrawing_section (
    SECTION_ID      BIGINT        NOT NULL AUTO_INCREMENT COMMENT '구간 ID',
    PROJECT_ID      BIGINT        NOT NULL                COMMENT '프로젝트 ID',
    SECTION_SEQ     INT           NOT NULL                COMMENT '구간 순서 (왼쪽부터 1)',
    SECTION_CODE    VARCHAR(10)   NOT NULL                COMMENT '구간 코드 (S1, S2 ...)',
    SECTION_LENGTH  DECIMAL(10,2) NOT NULL                COMMENT '구간 길이',
    DIAMETER        DECIMAL(10,2) NULL                    COMMENT '지름 (테이퍼면 좌측 지름)',
    DIAMETER_END    DECIMAL(10,2) NULL                    COMMENT '테이퍼 우측 지름',
    PROFILE         VARCHAR(20)   NOT NULL DEFAULT 'CYLINDER' COMMENT '형상 (CYLINDER/TAPER)',
    CHAMFER_LEFT    DECIMAL(10,2) NULL                    COMMENT '좌측 모따기',
    CHAMFER_RIGHT   DECIMAL(10,2) NULL                    COMMENT '우측 모따기',
    DIAMETER_CONF   VARCHAR(20)   NULL                    COMMENT '지름 AI 분석 신뢰도 (confirmed/estimated/uncertain)',
    LENGTH_CONF     VARCHAR(20)   NULL                    COMMENT '길이 AI 분석 신뢰도 (confirmed/estimated/uncertain)',

    CREATED_AT      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY      BIGINT        NULL                    COMMENT '생성자 사용자 ID',
    UPDATED_AT      DATETIME      NULL                    COMMENT '수정일시',
    UPDATED_BY      BIGINT        NULL                    COMMENT '수정자 사용자 ID',
    DELETED_YN      CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '삭제 여부',
    DELETED_AT      DATETIME      NULL                    COMMENT '삭제일시',
    DELETED_BY      BIGINT        NULL                    COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (SECTION_ID),
    INDEX IDX_AUTODRAWING_SECTION_PROJECT (PROJECT_ID, DELETED_YN),
    CONSTRAINT FK_AUTODRAWING_SECTION_PROJECT FOREIGN KEY (PROJECT_ID) REFERENCES autodrawing_project (PROJECT_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='자동도면 축 구간';

-- ------------------------------------------------------------
-- 3. TAP (좌/우)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS autodrawing_tap (
    TAP_ID                BIGINT        NOT NULL AUTO_INCREMENT COMMENT 'TAP ID',
    PROJECT_ID            BIGINT        NOT NULL                COMMENT '프로젝트 ID',
    SIDE                  VARCHAR(10)   NOT NULL                COMMENT '위치 (left/right)',
    SECTION_CODE          VARCHAR(10)   NOT NULL                COMMENT '적용 구간 (끝단 구간)',
    THREAD_TYPE           VARCHAR(10)   NOT NULL DEFAULT 'coarse' COMMENT '나사 종류 (coarse: 미터 보통나사 KS B 0201 / fine: 미터 가는나사 KS B 0204)',
    THREAD_DESIGNATION    VARCHAR(20)   NOT NULL                COMMENT '나사 호칭 (M10 등)',
    THREAD_PITCH          DECIMAL(6,3)  NOT NULL                COMMENT '나사 피치',
    TAP_DEPTH             DECIMAL(10,2) NULL                    COMMENT 'TAP 깊이 (미입력 시 NULL)',
    COUNTERBORE_YN        CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '카운터보어 여부',
    COUNTERBORE_DIAMETER  DECIMAL(10,2) NULL                    COMMENT '카운터보어 지름',
    COUNTERBORE_DEPTH     DECIMAL(10,2) NULL                    COMMENT '카운터보어 깊이',

    CREATED_AT            DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY            BIGINT        NULL                    COMMENT '생성자 사용자 ID',
    UPDATED_AT            DATETIME      NULL                    COMMENT '수정일시',
    UPDATED_BY            BIGINT        NULL                    COMMENT '수정자 사용자 ID',
    DELETED_YN            CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '삭제 여부',
    DELETED_AT            DATETIME      NULL                    COMMENT '삭제일시',
    DELETED_BY            BIGINT        NULL                    COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (TAP_ID),
    INDEX IDX_AUTODRAWING_TAP_PROJECT (PROJECT_ID, DELETED_YN),
    CONSTRAINT FK_AUTODRAWING_TAP_PROJECT FOREIGN KEY (PROJECT_ID) REFERENCES autodrawing_project (PROJECT_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='자동도면 TAP';

-- ------------------------------------------------------------
-- 4. 키홈
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS autodrawing_keyway (
    KEYWAY_ID       BIGINT        NOT NULL AUTO_INCREMENT COMMENT '키홈 ID',
    PROJECT_ID      BIGINT        NOT NULL                COMMENT '프로젝트 ID',
    KEYWAY_SEQ      INT           NOT NULL                COMMENT '키홈 순서 (입력 순번)',
    SECTION_CODE    VARCHAR(10)   NOT NULL                COMMENT '적용 구간',
    KEYWAY_LENGTH   DECIMAL(10,2) NOT NULL                COMMENT '키홈 길이 l (축방향)',
    LEFT_OFFSET     DECIMAL(10,2) NULL                    COMMENT '좌측 오프셋',
    RIGHT_OFFSET    DECIMAL(10,2) NULL                    COMMENT '우측 오프셋',
    KEY_WIDTH       DECIMAL(10,2) NOT NULL                COMMENT '키홈 폭 (KS B 1311 자동값, 보조투상도 세로 치수)',
    KEYWAY_DEPTH    DECIMAL(10,2) NOT NULL                COMMENT '축 키홈 깊이 t1 (KS B 1311 자동값)',
    DIRECTION       VARCHAR(10)   NOT NULL DEFAULT 'side' COMMENT '키 방향 (front/side)',
    SHAPE           VARCHAR(20)   NOT NULL DEFAULT 'obround' COMMENT '키 형상 (obround/one-side-round/rect)',

    CREATED_AT      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY      BIGINT        NULL                    COMMENT '생성자 사용자 ID',
    UPDATED_AT      DATETIME      NULL                    COMMENT '수정일시',
    UPDATED_BY      BIGINT        NULL                    COMMENT '수정자 사용자 ID',
    DELETED_YN      CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '삭제 여부',
    DELETED_AT      DATETIME      NULL                    COMMENT '삭제일시',
    DELETED_BY      BIGINT        NULL                    COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (KEYWAY_ID),
    INDEX IDX_AUTODRAWING_KEYWAY_PROJECT (PROJECT_ID, DELETED_YN),
    CONSTRAINT FK_AUTODRAWING_KEYWAY_PROJECT FOREIGN KEY (PROJECT_ID) REFERENCES autodrawing_project (PROJECT_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='자동도면 키홈';

-- ------------------------------------------------------------
-- 5. 스냅링
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS autodrawing_snapring (
    SNAPRING_ID      BIGINT        NOT NULL AUTO_INCREMENT COMMENT '스냅링 ID',
    PROJECT_ID       BIGINT        NOT NULL                COMMENT '프로젝트 ID',
    SNAPRING_SEQ     INT           NOT NULL                COMMENT '스냅링 순서 (입력 순번)',
    SECTION_CODE     VARCHAR(10)   NOT NULL                COMMENT '적용 구간',
    GROOVE_DIAMETER  DECIMAL(10,2) NOT NULL                COMMENT '홈 지름 (KS B 1336 자동값 또는 수동)',
    GROOVE_WIDTH     DECIMAL(10,2) NOT NULL                COMMENT '홈 폭 (KS B 1336 자동값 또는 수동)',
    LEFT_OFFSET      DECIMAL(10,2) NULL                    COMMENT '좌측 오프셋',
    RIGHT_OFFSET     DECIMAL(10,2) NULL                    COMMENT '우측 오프셋',

    CREATED_AT       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY       BIGINT        NULL                    COMMENT '생성자 사용자 ID',
    UPDATED_AT       DATETIME      NULL                    COMMENT '수정일시',
    UPDATED_BY       BIGINT        NULL                    COMMENT '수정자 사용자 ID',
    DELETED_YN       CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '삭제 여부',
    DELETED_AT       DATETIME      NULL                    COMMENT '삭제일시',
    DELETED_BY       BIGINT        NULL                    COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (SNAPRING_ID),
    INDEX IDX_AUTODRAWING_SNAPRING_PROJECT (PROJECT_ID, DELETED_YN),
    CONSTRAINT FK_AUTODRAWING_SNAPRING_PROJECT FOREIGN KEY (PROJECT_ID) REFERENCES autodrawing_project (PROJECT_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='자동도면 스냅링';

-- ------------------------------------------------------------
-- 6. 베어링
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS autodrawing_bearing (
    BEARING_ID      BIGINT        NOT NULL AUTO_INCREMENT COMMENT '베어링 ID',
    PROJECT_ID      BIGINT        NOT NULL                COMMENT '프로젝트 ID',
    BEARING_SEQ     INT           NOT NULL                COMMENT '베어링 순서 (입력 순번)',
    SECTION_CODE    VARCHAR(10)   NOT NULL                COMMENT '적용 구간',
    DESIGNATION     VARCHAR(20)   NOT NULL DEFAULT ''     COMMENT '베어링 호칭 (KS B 2023)',
    BORE_DIAMETER   DECIMAL(10,2) NULL                    COMMENT '내경 d',
    OUTER_DIAMETER  DECIMAL(10,2) NOT NULL                COMMENT '외경 D',
    BEARING_WIDTH   DECIMAL(10,2) NOT NULL                COMMENT '폭 B',
    FILLET_R        DECIMAL(10,2) NULL                    COMMENT '필렛 r',
    LEFT_OFFSET     DECIMAL(10,2) NULL                    COMMENT '좌측 오프셋',
    RIGHT_OFFSET    DECIMAL(10,2) NULL                    COMMENT '우측 오프셋',
    FORCED_FIT_YN   CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '억지 끼워맞춤 여부',

    CREATED_AT      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY      BIGINT        NULL                    COMMENT '생성자 사용자 ID',
    UPDATED_AT      DATETIME      NULL                    COMMENT '수정일시',
    UPDATED_BY      BIGINT        NULL                    COMMENT '수정자 사용자 ID',
    DELETED_YN      CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '삭제 여부',
    DELETED_AT      DATETIME      NULL                    COMMENT '삭제일시',
    DELETED_BY      BIGINT        NULL                    COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (BEARING_ID),
    INDEX IDX_AUTODRAWING_BEARING_PROJECT (PROJECT_ID, DELETED_YN),
    CONSTRAINT FK_AUTODRAWING_BEARING_PROJECT FOREIGN KEY (PROJECT_ID) REFERENCES autodrawing_project (PROJECT_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='자동도면 베어링';

-- ------------------------------------------------------------
-- 7. 관통홀
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS autodrawing_through_hole (
    THROUGH_HOLE_ID   BIGINT        NOT NULL AUTO_INCREMENT COMMENT '관통홀 ID',
    PROJECT_ID        BIGINT        NOT NULL                COMMENT '프로젝트 ID',
    HOLE_SEQ          INT           NOT NULL                COMMENT '관통홀 순서 (입력 순번)',
    SECTION_CODE      VARCHAR(10)   NOT NULL                COMMENT '적용 구간',
    DIAMETER          DECIMAL(10,2) NOT NULL                COMMENT '홀 지름',
    OFFSET_FROM_LEFT  DECIMAL(10,2) NULL                    COMMENT '좌측 기준 위치',

    CREATED_AT        DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY        BIGINT        NULL                    COMMENT '생성자 사용자 ID',
    UPDATED_AT        DATETIME      NULL                    COMMENT '수정일시',
    UPDATED_BY        BIGINT        NULL                    COMMENT '수정자 사용자 ID',
    DELETED_YN        CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '삭제 여부',
    DELETED_AT        DATETIME      NULL                    COMMENT '삭제일시',
    DELETED_BY        BIGINT        NULL                    COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (THROUGH_HOLE_ID),
    INDEX IDX_AUTODRAWING_THROUGH_HOLE_PROJECT (PROJECT_ID, DELETED_YN),
    CONSTRAINT FK_AUTODRAWING_THROUGH_HOLE_PROJECT FOREIGN KEY (PROJECT_ID) REFERENCES autodrawing_project (PROJECT_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='자동도면 관통홀';

-- ------------------------------------------------------------
-- 8. 체인기어
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS autodrawing_chain_gear (
    CHAIN_GEAR_ID    BIGINT        NOT NULL AUTO_INCREMENT COMMENT '체인기어 ID',
    PROJECT_ID       BIGINT        NOT NULL                COMMENT '프로젝트 ID',
    GEAR_SEQ         INT           NOT NULL                COMMENT '체인기어 순서 (입력 순번)',
    SECTION_CODE     VARCHAR(10)   NOT NULL                COMMENT '장착 구간 (사이 배치면 좌측 구간)',
    PLACEMENT        VARCHAR(20)   NULL                    COMMENT '배치 방식 (between=구간 사이, NULL=끝단)',
    SECTION_LEFT     VARCHAR(10)   NULL                    COMMENT '좌측 구간 (사이 배치 시)',
    SECTION_RIGHT    VARCHAR(10)   NULL                    COMMENT '우측 구간 (사이 배치 시)',
    SIDE             VARCHAR(10)   NULL                    COMMENT '장착 방향 (left/right)',
    CHAIN_SPEC       VARCHAR(20)   NOT NULL                COMMENT '체인 규격 (RS35 등)',
    TEETH            INT           NOT NULL                COMMENT '잇수',
    OUTER_DIAMETER   DECIMAL(10,2) NOT NULL                COMMENT '외경',
    BORE_DIAMETER    DECIMAL(10,2) NOT NULL                COMMENT '축 구멍 지름',
    GEAR_WIDTH       DECIMAL(10,2) NOT NULL                COMMENT '기어 폭',
    BOSS_DIRECTION   VARCHAR(20)   NULL                    COMMENT '보스 방향',
    AUX_VIEW_YN      CHAR(1)       NOT NULL DEFAULT 'Y'    COMMENT '보조투상도 여부',
    KEY_YN           CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '키 여부',
    KEY_WIDTH        DECIMAL(10,2) NULL                    COMMENT '키 폭',
    KEY_HEIGHT       DECIMAL(10,2) NULL                    COMMENT '키 높이',
    KEY_DEPTH        DECIMAL(10,2) NULL                    COMMENT '키 깊이',

    CREATED_AT       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY       BIGINT        NULL                    COMMENT '생성자 사용자 ID',
    UPDATED_AT       DATETIME      NULL                    COMMENT '수정일시',
    UPDATED_BY       BIGINT        NULL                    COMMENT '수정자 사용자 ID',
    DELETED_YN       CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '삭제 여부',
    DELETED_AT       DATETIME      NULL                    COMMENT '삭제일시',
    DELETED_BY       BIGINT        NULL                    COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (CHAIN_GEAR_ID),
    INDEX IDX_AUTODRAWING_CHAIN_GEAR_PROJECT (PROJECT_ID, DELETED_YN),
    CONSTRAINT FK_AUTODRAWING_CHAIN_GEAR_PROJECT FOREIGN KEY (PROJECT_ID) REFERENCES autodrawing_project (PROJECT_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='자동도면 체인기어';

-- ------------------------------------------------------------
-- 9. 체인기어 보스
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS autodrawing_chain_gear_boss (
    BOSS_ID          BIGINT        NOT NULL AUTO_INCREMENT COMMENT '보스 ID',
    CHAIN_GEAR_ID    BIGINT        NOT NULL                COMMENT '체인기어 ID',
    BOSS_SEQ         INT           NOT NULL                COMMENT '보스 순서',
    OUTER_DIAMETER   DECIMAL(10,2) NOT NULL                COMMENT '보스 외경',
    THICKNESS        DECIMAL(10,2) NOT NULL                COMMENT '보스 두께',
    FILLET_YN        CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '필렛 여부',
    FILLET_SIDE      VARCHAR(10)   NULL                    COMMENT '필렛 위치 (left/right/both)',
    FILLET_VALUE     DECIMAL(10,2) NULL                    COMMENT '필렛 값',

    CREATED_AT       DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY       BIGINT        NULL                    COMMENT '생성자 사용자 ID',
    UPDATED_AT       DATETIME      NULL                    COMMENT '수정일시',
    UPDATED_BY       BIGINT        NULL                    COMMENT '수정자 사용자 ID',
    DELETED_YN       CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '삭제 여부',
    DELETED_AT       DATETIME      NULL                    COMMENT '삭제일시',
    DELETED_BY       BIGINT        NULL                    COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (BOSS_ID),
    INDEX IDX_AUTODRAWING_CHAIN_GEAR_BOSS_GEAR (CHAIN_GEAR_ID, DELETED_YN),
    CONSTRAINT FK_AUTODRAWING_CHAIN_GEAR_BOSS_GEAR FOREIGN KEY (CHAIN_GEAR_ID) REFERENCES autodrawing_chain_gear (CHAIN_GEAR_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='자동도면 체인기어 보스';

-- ------------------------------------------------------------
-- 10. 도면 노트(주기) - 1줄 = 1행
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS autodrawing_note (
    NOTE_ID      BIGINT        NOT NULL AUTO_INCREMENT COMMENT '노트 ID',
    PROJECT_ID   BIGINT        NOT NULL                COMMENT '프로젝트 ID',
    LINE_SEQ     INT           NOT NULL                COMMENT '줄 순서',
    LINE_TEXT    VARCHAR(500)  NOT NULL DEFAULT ''     COMMENT '노트 내용 (빈 줄 포함)',

    CREATED_AT   DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY   BIGINT        NULL                    COMMENT '생성자 사용자 ID',
    UPDATED_AT   DATETIME      NULL                    COMMENT '수정일시',
    UPDATED_BY   BIGINT        NULL                    COMMENT '수정자 사용자 ID',
    DELETED_YN   CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '삭제 여부',
    DELETED_AT   DATETIME      NULL                    COMMENT '삭제일시',
    DELETED_BY   BIGINT        NULL                    COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (NOTE_ID),
    INDEX IDX_AUTODRAWING_NOTE_PROJECT (PROJECT_ID, DELETED_YN),
    CONSTRAINT FK_AUTODRAWING_NOTE_PROJECT FOREIGN KEY (PROJECT_ID) REFERENCES autodrawing_project (PROJECT_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='자동도면 노트(주기)';

-- ------------------------------------------------------------
-- 11. 편집기 주석 (데이텀 / 기하공차 / 표면거칠기)
--     주석이 붙어 있던 도면 선 ID는 열 때마다 새로 생성되므로 저장하지 않고,
--     위치(POS_X, POS_Y)로 같은 자리에 표시한다.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS autodrawing_annotation (
    ANNOTATION_ID          BIGINT        NOT NULL AUTO_INCREMENT COMMENT '주석 ID',
    PROJECT_ID             BIGINT        NOT NULL                COMMENT '프로젝트 ID',
    ANNOTATION_SEQ         INT           NOT NULL                COMMENT '주석 순서',
    ANNOTATION_TYPE        VARCHAR(20)   NOT NULL                COMMENT '주석 종류 (datum/geotolerance/surfacefinish)',
    POS_X                  DOUBLE        NOT NULL                COMMENT '위치 X',
    POS_Y                  DOUBLE        NOT NULL                COMMENT '위치 Y',
    COLOR                  VARCHAR(20)   NULL                    COMMENT '색상',
    FONT_SIZE              DECIMAL(5,1)  NULL                    COMMENT '글자 크기',
    LOCKED_YN              CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '잠금 여부',
    CONFIDENCE             VARCHAR(20)   NULL                    COMMENT '신뢰도 표시값',
    DATUM_LETTER           VARCHAR(5)    NULL                    COMMENT '데이텀 문자 (데이텀)',
    DATUM_SIDE             VARCHAR(10)   NULL                    COMMENT '데이텀 삼각형 방향 (데이텀)',
    EXT_LINE_END_X         DOUBLE        NULL                    COMMENT '치수보조선 끝 X (데이텀)',
    EXT_LINE_END_Y         DOUBLE        NULL                    COMMENT '치수보조선 끝 Y (데이텀)',
    NARROW_FACE_YN         CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '좁은 면 부착 여부 (데이텀)',
    SYMBOL_TYPE            VARCHAR(30)   NULL                    COMMENT '기하공차 종류 (기하공차)',
    TOLERANCE_VALUE        VARCHAR(30)   NULL                    COMMENT '공차값 (기하공차)',
    DATUM_REF              VARCHAR(5)    NULL                    COMMENT '참조 데이텀 (기하공차)',
    LEADER_SIDE            VARCHAR(10)   NULL                    COMMENT '지시선 방향 (기하공차)',
    LEADER_X               DOUBLE        NULL                    COMMENT '지시선 끝 X (기하공차)',
    LEADER_Y               DOUBLE        NULL                    COMMENT '지시선 끝 Y (기하공차)',
    LEADER_ELBOW_YN        CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '지시선 꺾임 여부 (기하공차)',
    DATUM_ENABLED_YN       CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '데이텀 칸 표시 여부 (기하공차)',
    ATTACHED_DATUM_LETTER  VARCHAR(5)    NULL                    COMMENT '연결된 데이텀 문자 (기하공차)',
    STACK_SYMBOL_TYPE      VARCHAR(30)   NULL                    COMMENT '추가(적층) 공차 종류 (기하공차)',
    STACK_VALUE            VARCHAR(30)   NULL                    COMMENT '추가(적층) 공차값 (기하공차)',
    STACK_DATUM            VARCHAR(5)    NULL                    COMMENT '추가(적층) 공차 참조 데이텀 (기하공차)',
    SF_GRADE               VARCHAR(20)   NULL                    COMMENT '다듬질 등급 (표면거칠기)',
    SF_VALUE_TYPE          VARCHAR(10)   NULL                    COMMENT '표준값 유형 Ra/Rmax/Rz (표면거칠기)',
    SF_VALUE               VARCHAR(20)   NULL                    COMMENT '표준값 (표면거칠기)',
    SF_TRIANGLES           INT           NULL                    COMMENT '삼각 기호 개수 (표면거칠기)',
    SF_ROTATION            DOUBLE        NULL                    COMMENT '회전 각도 (표면거칠기)',

    CREATED_AT             DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT '생성일시',
    CREATED_BY             BIGINT        NULL                    COMMENT '생성자 사용자 ID',
    UPDATED_AT             DATETIME      NULL                    COMMENT '수정일시',
    UPDATED_BY             BIGINT        NULL                    COMMENT '수정자 사용자 ID',
    DELETED_YN             CHAR(1)       NOT NULL DEFAULT 'N'    COMMENT '삭제 여부',
    DELETED_AT             DATETIME      NULL                    COMMENT '삭제일시',
    DELETED_BY             BIGINT        NULL                    COMMENT '삭제자 사용자 ID',

    PRIMARY KEY (ANNOTATION_ID),
    INDEX IDX_AUTODRAWING_ANNOTATION_PROJECT (PROJECT_ID, DELETED_YN),
    CONSTRAINT FK_AUTODRAWING_ANNOTATION_PROJECT FOREIGN KEY (PROJECT_ID) REFERENCES autodrawing_project (PROJECT_ID)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  COMMENT='자동도면 편집기 주석 (데이텀/기하공차/표면거칠기)';
