# module-autodrawing

AI 기반 자동 도면(축 부품) 생성 모듈. 플랫폼과 **같은 DB**(`platform_db`)를 사용한다.
작성 기준: `모듈 생성 프롬프트_v5` / 담당자: `hmlee`

---

## 1. 모듈 설명

손으로 그린 도면 사진이나 직접 입력한 치수(구간·TAP·키홈·스냅링·베어링·관통홀·체인기어)로
KS 규격 축 부품 도면(A3/A4)을 자동으로 그리고, 편집기에서 노트·데이텀·기하공차·표면거칠기를
추가한 뒤 PDF/DXF/PNG로 내보낸다.

**저장 원칙**
- 서버에는 **입력값만** 저장한다 (항목 1개 = 컬럼 1개, 11개 테이블).
- 선/치수/문자 같은 도면 요소는 저장하지 않는다. 화면을 열 때마다 입력값으로 **다시 생성**한다
  (`static/autodrawing/js/project-mapper.js` → `AIEngine.generateFromCustomSpec`).
- 프로젝트 전체를 JSON 한 칸에 담는 방식은 쓰지 않는다.

## 2. 주요 기능

| 기능 | 설명 |
|------|------|
| 손도면 분석 | 사진 업로드 → OpenAI Vision 으로 치수 인식 → 입력 화면에 채움 (`POST /autodrawing-api/analyze`) |
| 도면 작성 | 구간/TAP/키홈/스냅링/베어링/관통홀/체인기어 입력 → KS 규격 도면 자동 생성 |
| 편집기 | 노트(주기), 데이텀, 기하공차, 표면거칠기, 수량/비고 입력 |
| 도면 DB | 팀별 프로젝트 목록 / 열기 / 파라미터 수정 / 내보내기 / 삭제(소프트 삭제) |
| 내보내기 | PDF, DXF, PNG |

## 3. 생성 테이블 목록 (11개, 총 221개 컬럼)

| 테이블 | 컬럼 수 | COMMENT |
|--------|--------:|---------|
| `autodrawing_project` | 28 | 자동도면 프로젝트 (도면 기본정보) |
| `autodrawing_section` | 19 | 자동도면 축 구간 |
| `autodrawing_tap` | 18 | 자동도면 TAP |
| `autodrawing_keyway` | 18 | 자동도면 키홈 |
| `autodrawing_snapring` | 15 | 자동도면 스냅링 |
| `autodrawing_bearing` | 19 | 자동도면 베어링 |
| `autodrawing_through_hole` | 13 | 자동도면 관통홀 |
| `autodrawing_chain_gear` | 26 | 자동도면 체인기어 |
| `autodrawing_chain_gear_boss` | 15 | 자동도면 체인기어 보스 |
| `autodrawing_note` | 11 | 자동도면 노트(주기) |
| `autodrawing_annotation` | 39 | 자동도면 편집기 주석 (데이텀/기하공차/표면거칠기) |

- 모든 테이블에 공통 컬럼 7개 포함: `CREATED_AT, CREATED_BY, UPDATED_AT, UPDATED_BY, DELETED_YN, DELETED_AT, DELETED_BY`
- FK 는 업무 테이블 사이에만 있다 (자식 → `autodrawing_project`, 보스 → `autodrawing_chain_gear`). core 테이블 FK 없음.
- 사용자 ID(`CREATED_BY` 등)는 core 인증 정보의 `userId` 값만 저장한다.

## 4. 테이블-컬럼 매핑표 (v5 4-1 규칙)

화면 입력 항목 1개 = 실제 컬럼 1개. 아래 표는 `01_schema.sql` 에서 그대로 뽑아 화면 입력 항목을 붙인 것이며,
Entity `@Column(name=...)` 과 221개 컬럼 모두 일치함을 확인했다.
"(자동)" 은 사용자가 직접 입력하지 않고 화면/서버가 채우는 값이다.

| 메뉴/기능 | 테이블명 | 컬럼명 | 타입 | NULL | COMMENT | 대응 입력항목 |
|---|---|---|---|---|---|---|
| 도면 작성 / 도면 DB (기본정보) | autodrawing_project | `PROJECT_ID` | BIGINT | N | 프로젝트 ID | (PK) |
|  |  | `PROJECT_UUID` | VARCHAR(100) | N | 프로젝트 고유 식별자 (화면 ID) | (자동) 화면 프로젝트 ID |
|  |  | `TEAM_ID` | VARCHAR(50) | N | 팀 ID | (자동) 팀 |
|  |  | `PROJECT_NAME` | VARCHAR(200) | N | 프로젝트명 | 저장 시 프로젝트명 |
|  |  | `DRAWING_TYPE` | VARCHAR(30) | N | 도면 유형 (shaft 등) | (자동) 도면 유형 |
|  |  | `SHAFT_TYPE` | VARCHAR(20) | N | 축 종류 (solid/hollow) | 축 유형 |
|  |  | `HOLLOW_OUTER_DIAMETER` | DECIMAL(10,2) | Y | 중공축 외경 | 외경 (중공축) |
|  |  | `HOLLOW_BORE_DIAMETER` | DECIMAL(10,2) | Y | 중공축 내경 | 내경 (mm) — 중공 직경 |
|  |  | `TOTAL_LENGTH` | DECIMAL(10,2) | Y | 전체 길이 | 전체 길이 (mm) |
|  |  | `PART_NAME` | VARCHAR(200) | Y | 부품명 | 품명 |
|  |  | `PART_NO` | VARCHAR(100) | Y | 부품번호 | 부품번호 (표제란) |
|  |  | `MATERIAL` | VARCHAR(100) | Y | 재질 | 재질 |
|  |  | `PAPER_SIZE` | VARCHAR(10) | N | 용지 크기 | 용지 크기 |
|  |  | `DRAWING_SCALE` | VARCHAR(20) | N | 척도 | 척도 (A:B) |
|  |  | `PROJECTION_METHOD` | VARCHAR(20) | N | 투상법 | 각법 |
|  |  | `UNIT` | VARCHAR(10) | N | 단위 | (고정) 단위 |
|  |  | `QUANTITY` | VARCHAR(50) | Y | 수량 (편집기 주석 패널) | 편집기 주석 패널 > 수량 |
|  |  | `REMARKS` | VARCHAR(500) | Y | 비고 (편집기 주석 패널) | 편집기 주석 패널 > 비고 |
|  |  | `SURFACE_FINISH` | VARCHAR(100) | Y | 표면거칠기 표기 (편집기 주석 패널) | 편집기 주석 패널 > 표면거칠기 |
|  |  | `NOTE_FONT_SIZE` | DECIMAL(5,1) | Y | 노트 글자 크기 | 편집기 > 노트 글자 크기 |
|  |  | `LEGACY_MIGRATED_YN` | CHAR(1) | N | 기존(JSON) 데이터 이전 여부 | (자동) 기존 데이터 이전 표시 |
| 도면 작성 > 축 구간 (1:N) | autodrawing_section | `SECTION_ID` | BIGINT | N | 구간 ID | (PK) |
|  |  | `PROJECT_ID` | BIGINT | N | 프로젝트 ID | (FK) |
|  |  | `SECTION_SEQ` | INT | N | 구간 순서 (왼쪽부터 1) | (자동) 구간 순서 |
|  |  | `SECTION_CODE` | VARCHAR(10) | N | 구간 코드 (S1, S2 ...) | (자동) 구간 이름 S1~Sn |
|  |  | `SECTION_LENGTH` | DECIMAL(10,2) | N | 구간 길이 | 구간 길이 |
|  |  | `DIAMETER` | DECIMAL(10,2) | Y | 지름 (테이퍼면 좌측 지름) | 구간 직경 (테이퍼: 좌측 직경) |
|  |  | `DIAMETER_END` | DECIMAL(10,2) | Y | 테이퍼 우측 지름 | 우측 직경 (테이퍼) |
|  |  | `PROFILE` | VARCHAR(20) | N | 형상 (CYLINDER/TAPER) | 테이퍼 체크 |
|  |  | `CHAMFER_LEFT` | DECIMAL(10,2) | Y | 좌측 모따기 | 좌측 모따기 C |
|  |  | `CHAMFER_RIGHT` | DECIMAL(10,2) | Y | 우측 모따기 | 우측 모따기 C |
|  |  | `DIAMETER_CONF` | VARCHAR(20) | Y | 지름 AI 분석 신뢰도 (confirmed/estimated/uncertain) | (자동) 손도면 분석 직경 신뢰도 |
|  |  | `LENGTH_CONF` | VARCHAR(20) | Y | 길이 AI 분석 신뢰도 (confirmed/estimated/uncertain) | (자동) 손도면 분석 길이 신뢰도 |
| 도면 작성 > TAP 좌/우 (1:N) | autodrawing_tap | `TAP_ID` | BIGINT | N | TAP ID | (PK) |
|  |  | `PROJECT_ID` | BIGINT | N | 프로젝트 ID | (FK) |
|  |  | `SIDE` | VARCHAR(10) | N | 위치 (left/right) | TAP 좌측 / 우측 |
|  |  | `SECTION_CODE` | VARCHAR(10) | N | 적용 구간 (끝단 구간) | (자동) 끝단 구간 |
|  |  | `THREAD_TYPE` | VARCHAR(10) | N | 나사 종류 (coarse: 미터 보통나사 KS B 0201 / fine: 미터 가는나사 KS B 0204) | 보통나사 / 가는나사 |
|  |  | `THREAD_DESIGNATION` | VARCHAR(20) | N | 나사 호칭 (M10 등) | 나사 호칭 (M 크기) |
|  |  | `THREAD_PITCH` | DECIMAL(6,3) | N | 나사 피치 | 피치 |
|  |  | `TAP_DEPTH` | DECIMAL(10,2) | Y | TAP 깊이 (미입력 시 NULL) | 깊이 |
|  |  | `COUNTERBORE_YN` | CHAR(1) | N | 카운터보어 여부 | 카운터보어 체크 |
|  |  | `COUNTERBORE_DIAMETER` | DECIMAL(10,2) | Y | 카운터보어 지름 | C/B 직경 |
|  |  | `COUNTERBORE_DEPTH` | DECIMAL(10,2) | Y | 카운터보어 깊이 | C/B 깊이 |
| 도면 작성 > 키홈 (1:N) | autodrawing_keyway | `KEYWAY_ID` | BIGINT | N | 키홈 ID | (PK) |
|  |  | `PROJECT_ID` | BIGINT | N | 프로젝트 ID | (FK) |
|  |  | `KEYWAY_SEQ` | INT | N | 키홈 순서 (입력 순번) | 키홈 n |
|  |  | `SECTION_CODE` | VARCHAR(10) | N | 적용 구간 | 적용 구간 |
|  |  | `KEYWAY_LENGTH` | DECIMAL(10,2) | N | 키홈 길이 l (축방향) | 축방향 키홈 길이 l (mm) |
|  |  | `LEFT_OFFSET` | DECIMAL(10,2) | Y | 좌측 오프셋 | 좌측 이격 (mm) |
|  |  | `RIGHT_OFFSET` | DECIMAL(10,2) | Y | 우측 오프셋 | 우측 이격 (mm) |
|  |  | `KEY_WIDTH` | DECIMAL(10,2) | N | 키홈 폭 (KS B 1311 자동값, 보조투상도 세로 치수) | b (폭) / b 폭 — 수동 |
|  |  | `KEYWAY_DEPTH` | DECIMAL(10,2) | N | 축 키홈 깊이 t1 (KS B 1311 자동값) | t1 (축깊이) / t1 깊이 — 수동 |
|  |  | `DIRECTION` | VARCHAR(10) | N | 키 방향 (front/side) | 키 방향: 정면 / 측면 |
|  |  | `SHAPE` | VARCHAR(20) | N | 키 형상 (obround/one-side-round/rect) | 키 형상 |
| 도면 작성 > 스냅링 (1:N) | autodrawing_snapring | `SNAPRING_ID` | BIGINT | N | 스냅링 ID | (PK) |
|  |  | `PROJECT_ID` | BIGINT | N | 프로젝트 ID | (FK) |
|  |  | `SNAPRING_SEQ` | INT | N | 스냅링 순서 (입력 순번) | 스냅링 n |
|  |  | `SECTION_CODE` | VARCHAR(10) | N | 적용 구간 | 적용 구간 |
|  |  | `GROOVE_DIAMETER` | DECIMAL(10,2) | N | 홈 지름 (KS B 1336 자동값 또는 수동) | 홈 지름 d2 |
|  |  | `GROOVE_WIDTH` | DECIMAL(10,2) | N | 홈 폭 (KS B 1336 자동값 또는 수동) | 두께 m |
|  |  | `LEFT_OFFSET` | DECIMAL(10,2) | Y | 좌측 오프셋 | 좌측 이격 (mm) |
|  |  | `RIGHT_OFFSET` | DECIMAL(10,2) | Y | 우측 오프셋 | 우측 이격 (mm) |
| 도면 작성 > 베어링 (1:N) | autodrawing_bearing | `BEARING_ID` | BIGINT | N | 베어링 ID | (PK) |
|  |  | `PROJECT_ID` | BIGINT | N | 프로젝트 ID | (FK) |
|  |  | `BEARING_SEQ` | INT | N | 베어링 순서 (입력 순번) | 베어링 n |
|  |  | `SECTION_CODE` | VARCHAR(10) | N | 적용 구간 | 적용 구간 |
|  |  | `DESIGNATION` | VARCHAR(20) | N | 베어링 호칭 (KS B 2023) | 베어링 호칭 (예: 6206) |
|  |  | `BORE_DIAMETER` | DECIMAL(10,2) | Y | 내경 d | 내경 d |
|  |  | `OUTER_DIAMETER` | DECIMAL(10,2) | N | 외경 D | 외경 D |
|  |  | `BEARING_WIDTH` | DECIMAL(10,2) | N | 폭 B | 폭 B |
|  |  | `FILLET_R` | DECIMAL(10,2) | Y | 필렛 r | 필렛 r |
|  |  | `LEFT_OFFSET` | DECIMAL(10,2) | Y | 좌측 오프셋 | 좌측 이격 (mm) |
|  |  | `RIGHT_OFFSET` | DECIMAL(10,2) | Y | 우측 오프셋 | 우측 이격 (mm) |
|  |  | `FORCED_FIT_YN` | CHAR(1) | N | 억지 끼워맞춤 여부 | 억지 끼워맞춤 체크 |
| 도면 작성 > 관통 구멍 (1:N) | autodrawing_through_hole | `THROUGH_HOLE_ID` | BIGINT | N | 관통홀 ID | (PK) |
|  |  | `PROJECT_ID` | BIGINT | N | 프로젝트 ID | (FK) |
|  |  | `HOLE_SEQ` | INT | N | 관통홀 순서 (입력 순번) | 관통 구멍 n |
|  |  | `SECTION_CODE` | VARCHAR(10) | N | 적용 구간 | 적용 구간 |
|  |  | `DIAMETER` | DECIMAL(10,2) | N | 홀 지름 | 구멍 직경 (mm) |
|  |  | `OFFSET_FROM_LEFT` | DECIMAL(10,2) | Y | 좌측 기준 위치 | 좌측에서 거리 (빈칸=구간 중심) |
| 도면 작성 > 체인스프라켓 (1:N) | autodrawing_chain_gear | `CHAIN_GEAR_ID` | BIGINT | N | 체인기어 ID | (PK) |
|  |  | `PROJECT_ID` | BIGINT | N | 프로젝트 ID | (FK) |
|  |  | `GEAR_SEQ` | INT | N | 체인기어 순서 (입력 순번) | 체인스프라켓 n |
|  |  | `SECTION_CODE` | VARCHAR(10) | N | 장착 구간 (사이 배치면 좌측 구간) | 장착 구간 |
|  |  | `PLACEMENT` | VARCHAR(20) | Y | 배치 방식 (between=구간 사이, NULL=끝단) | 구간 사이 배치 |
|  |  | `SECTION_LEFT` | VARCHAR(10) | Y | 좌측 구간 (사이 배치 시) | 좌측 구간 (사이 배치) |
|  |  | `SECTION_RIGHT` | VARCHAR(10) | Y | 우측 구간 (사이 배치 시) | 우측 구간 (사이 배치) |
|  |  | `SIDE` | VARCHAR(10) | Y | 장착 방향 (left/right) | 장착 방향 |
|  |  | `CHAIN_SPEC` | VARCHAR(20) | N | 체인 규격 (RS35 등) | 체인 규격 |
|  |  | `TEETH` | INT | N | 잇수 | 톱니수 (PT) |
|  |  | `OUTER_DIAMETER` | DECIMAL(10,2) | N | 외경 | 외경 Do (mm) |
|  |  | `BORE_DIAMETER` | DECIMAL(10,2) | N | 축 구멍 지름 | 내경 D (보어, mm) |
|  |  | `GEAR_WIDTH` | DECIMAL(10,2) | N | 기어 폭 | 기어 두께 (mm) |
|  |  | `BOSS_DIRECTION` | VARCHAR(20) | Y | 보스 방향 | 보스 위치 |
|  |  | `AUX_VIEW_YN` | CHAR(1) | N | 보조투상도 여부 | 보조투상도 체크 |
|  |  | `KEY_YN` | CHAR(1) | N | 키 여부 | 키 체크 |
|  |  | `KEY_WIDTH` | DECIMAL(10,2) | Y | 키 폭 | 키 폭 (mm) |
|  |  | `KEY_HEIGHT` | DECIMAL(10,2) | Y | 키 높이 | 키 높이 (mm) |
|  |  | `KEY_DEPTH` | DECIMAL(10,2) | Y | 키 깊이 | 키 깊이 (mm) |
| 도면 작성 > 체인스프라켓 보스 (1:N) | autodrawing_chain_gear_boss | `BOSS_ID` | BIGINT | N | 보스 ID | (PK) |
|  |  | `CHAIN_GEAR_ID` | BIGINT | N | 체인기어 ID | (FK) |
|  |  | `BOSS_SEQ` | INT | N | 보스 순서 | 보스 n (보스 갯수) |
|  |  | `OUTER_DIAMETER` | DECIMAL(10,2) | N | 보스 외경 | 보스 외경 (mm) |
|  |  | `THICKNESS` | DECIMAL(10,2) | N | 보스 두께 | 보스 두께 (mm) |
|  |  | `FILLET_YN` | CHAR(1) | N | 필렛 여부 | R 적용 체크 |
|  |  | `FILLET_SIDE` | VARCHAR(10) | Y | 필렛 위치 (left/right/both) | R 적용 위치 |
|  |  | `FILLET_VALUE` | DECIMAL(10,2) | Y | 필렛 값 | R값 (mm) |
| 편집기 > 노트(주기) (1:N) | autodrawing_note | `NOTE_ID` | BIGINT | N | 노트 ID | (PK) |
|  |  | `PROJECT_ID` | BIGINT | N | 프로젝트 ID | (FK) |
|  |  | `LINE_SEQ` | INT | N | 줄 순서 | (자동) 줄 번호 |
|  |  | `LINE_TEXT` | VARCHAR(500) | N | 노트 내용 (빈 줄 포함) | 노트 입력란 한 줄 |
| 편집기 > 데이텀/기하공차/표면거칠기 (1:N) | autodrawing_annotation | `ANNOTATION_ID` | BIGINT | N | 주석 ID | (PK) |
|  |  | `PROJECT_ID` | BIGINT | N | 프로젝트 ID | (FK) |
|  |  | `ANNOTATION_SEQ` | INT | N | 주석 순서 | (자동) 순서 |
|  |  | `ANNOTATION_TYPE` | VARCHAR(20) | N | 주석 종류 (datum/geotolerance/surfacefinish) | 편집기 속성 패널 > 주석 종류 (datum/geotolerance/surfacefinish) |
|  |  | `POS_X` | DOUBLE | N | 위치 X | (자동) 편집기 위치/드래그 |
|  |  | `POS_Y` | DOUBLE | N | 위치 Y | (자동) 편집기 위치/드래그 |
|  |  | `COLOR` | VARCHAR(20) | Y | 색상 | 편집기 속성 패널 > 색상 |
|  |  | `FONT_SIZE` | DECIMAL(5,1) | Y | 글자 크기 | 편집기 속성 패널 > 글자 크기 |
|  |  | `LOCKED_YN` | CHAR(1) | N | 잠금 여부 | 편집기 속성 패널 > 잠금 여부 |
|  |  | `CONFIDENCE` | VARCHAR(20) | Y | 신뢰도 표시값 | 편집기 속성 패널 > 신뢰도 표시값 |
|  |  | `DATUM_LETTER` | VARCHAR(5) | Y | 데이텀 문자 (데이텀) | 편집기 속성 패널 > 데이텀 문자 (데이텀) |
|  |  | `DATUM_SIDE` | VARCHAR(10) | Y | 데이텀 삼각형 방향 (데이텀) | 편집기 속성 패널 > 데이텀 삼각형 방향 (데이텀) |
|  |  | `EXT_LINE_END_X` | DOUBLE | Y | 치수보조선 끝 X (데이텀) | (자동) 편집기 위치/드래그 |
|  |  | `EXT_LINE_END_Y` | DOUBLE | Y | 치수보조선 끝 Y (데이텀) | (자동) 편집기 위치/드래그 |
|  |  | `NARROW_FACE_YN` | CHAR(1) | N | 좁은 면 부착 여부 (데이텀) | 편집기 속성 패널 > 좁은 면 부착 여부 (데이텀) |
|  |  | `SYMBOL_TYPE` | VARCHAR(30) | Y | 기하공차 종류 (기하공차) | 편집기 속성 패널 > 기하공차 종류 (기하공차) |
|  |  | `TOLERANCE_VALUE` | VARCHAR(30) | Y | 공차값 (기하공차) | 편집기 속성 패널 > 공차값 (기하공차) |
|  |  | `DATUM_REF` | VARCHAR(5) | Y | 참조 데이텀 (기하공차) | 편집기 속성 패널 > 참조 데이텀 (기하공차) |
|  |  | `LEADER_SIDE` | VARCHAR(10) | Y | 지시선 방향 (기하공차) | 편집기 속성 패널 > 지시선 방향 (기하공차) |
|  |  | `LEADER_X` | DOUBLE | Y | 지시선 끝 X (기하공차) | (자동) 편집기 위치/드래그 |
|  |  | `LEADER_Y` | DOUBLE | Y | 지시선 끝 Y (기하공차) | (자동) 편집기 위치/드래그 |
|  |  | `LEADER_ELBOW_YN` | CHAR(1) | N | 지시선 꺾임 여부 (기하공차) | 편집기 속성 패널 > 지시선 꺾임 여부 (기하공차) |
|  |  | `DATUM_ENABLED_YN` | CHAR(1) | N | 데이텀 칸 표시 여부 (기하공차) | 편집기 속성 패널 > 데이텀 칸 표시 여부 (기하공차) |
|  |  | `ATTACHED_DATUM_LETTER` | VARCHAR(5) | Y | 연결된 데이텀 문자 (기하공차) | 편집기 속성 패널 > 연결된 데이텀 문자 (기하공차) |
|  |  | `STACK_SYMBOL_TYPE` | VARCHAR(30) | Y | 추가(적층) 공차 종류 (기하공차) | 편집기 속성 패널 > 추가(적층) 공차 종류 (기하공차) |
|  |  | `STACK_VALUE` | VARCHAR(30) | Y | 추가(적층) 공차값 (기하공차) | 편집기 속성 패널 > 추가(적층) 공차값 (기하공차) |
|  |  | `STACK_DATUM` | VARCHAR(5) | Y | 추가(적층) 공차 참조 데이텀 (기하공차) | 편집기 속성 패널 > 추가(적층) 공차 참조 데이텀 (기하공차) |
|  |  | `SF_GRADE` | VARCHAR(20) | Y | 다듬질 등급 (표면거칠기) | 편집기 속성 패널 > 다듬질 등급 (표면거칠기) |
|  |  | `SF_VALUE_TYPE` | VARCHAR(10) | Y | 표준값 유형 Ra/Rmax/Rz (표면거칠기) | 편집기 속성 패널 > 표준값 유형 Ra/Rmax/Rz (표면거칠기) |
|  |  | `SF_VALUE` | VARCHAR(20) | Y | 표준값 (표면거칠기) | 편집기 속성 패널 > 표준값 (표면거칠기) |
|  |  | `SF_TRIANGLES` | INT | Y | 삼각 기호 개수 (표면거칠기) | 편집기 속성 패널 > 삼각 기호 개수 (표면거칠기) |
|  |  | `SF_ROTATION` | DOUBLE | Y | 회전 각도 (표면거칠기) | 편집기 속성 패널 > 회전 각도 (표면거칠기) |

공통 컬럼 7개(`CREATED_AT, CREATED_BY, UPDATED_AT, UPDATED_BY, DELETED_YN, DELETED_AT, DELETED_BY`)는 11개 테이블 모두에 있으며 표에서는 생략했다.

## 5. API 목록 (prefix `/autodrawing-api`)

모든 응답은 core `ApiResponse<T>` 형식이며 Entity 를 직접 반환하지 않는다 (DTO 사용).

| Method | URL | 설명 | 요청 | 응답 |
|--------|-----|------|------|------|
| GET | `/autodrawing-api/projects?teamId=` | 팀별 프로젝트 목록 (입력값 포함) | - | `ApiResponse<List<ProjectResponse>>` |
| GET | `/autodrawing-api/projects/{projectUuid}?teamId=` | 단건 조회 | - | `ApiResponse<ProjectResponse>` |
| PUT | `/autodrawing-api/projects/{projectUuid}?teamId=` | 저장 (없으면 생성, 있으면 덮어쓰기) | `ProjectSaveRequest` (JSON, `@Valid`) | `ApiResponse<ProjectResponse>` |
| DELETE | `/autodrawing-api/projects/{projectUuid}?teamId=` | 소프트 삭제 (`DELETED_YN='Y'`) | - | `ApiResponse<Void>` |
| POST | `/autodrawing-api/analyze` | 손도면 이미지 분석 (DB 저장 없음) | multipart `image` | `ApiResponse<AnalyzeResponse>` |

- `teamId` 기본값: `default`
- 저장 시 기존 자식 행은 소프트 삭제하고 새 행을 넣는다 (이력 보존).
- 오류는 `BusinessException(ErrorCode.INVALID_INPUT …)` / `EntityNotFoundException` 으로 던지고 core `GlobalExceptionHandler` 가 처리한다.

## 6. 메뉴 등록 요청 정보

| 항목 | 값 |
|------|----|
| 메뉴명 | Autodrawing (그룹) > 도면 제작, 도면 DB |
| 메뉴 위치 | 최상위 독립 그룹 `AUTODRAWING_MGMT` > `AUTODRAWING_DRAWING`(도면 제작), `AUTODRAWING_DB`(도면 DB) |
| 메뉴 URL | 도면 제작 `/autodrawing/index.html`, 도면 DB `/autodrawing/index.html?mode=db` (그룹 메뉴는 URL 없음) |
| API Prefix | `/autodrawing-api` |
| 정렬 순서 | 90 (최초 등록 시에만, 이후 운영자 조정값 유지) |
| 아이콘 | `drafting-compass` |

`02_seed_data.sql` 이 위 내용을 `core_menu` / `core_role_menu` 에 등록한다 (재실행 안전).
두 메뉴는 같은 화면을 열며, `mode=db` 이면 저장된 도면 목록으로 바로 전환된다. 화면 상단의 DB 버튼으로도 오갈 수 있다.

## 7. 권한 코드 목록

이 모듈은 별도 `core_permission` 코드를 새로 만들지 않고, 플랫폼 다른 모듈(fire, ps-insp, steam-energy)과
같은 **메뉴 기반 권한**을 사용한다.

```java
@PreAuthorize("@coreMenuService.hasMenuAccessByAuth(authentication.authorities, 'AUTODRAWING_MGMT')")
```

| 구분 | 역할 | 권한 |
|------|------|------|
| 관리자 | `ROLE_ADMIN` | 메뉴 노출 + 조회/저장/삭제/분석 |
| 일반 사용자 | `ROLE_MANAGER`, `ROLE_USER` | 메뉴 노출 + 조회/저장/삭제/분석 |
| 조회 전용 | (없음) | 현재 요구사항에 조회 전용 역할이 없음. 필요하면 `AUTODRAWING_READ` / `AUTODRAWING_WRITE` 코드를 core 에 등록하고 Controller 를 `hasAuthority` 로 바꾼다 |

역할에서 Autodrawing 을 빼려면 `core_role_menu` 에서 해당 역할 행을 운영자가 정리한다.

## 8. SQL 실행 순서

| 순서 | 파일 | 설명 | 재실행 |
|------|------|------|--------|
| 1 | `01_schema.sql` | 업무 테이블 11개 생성 (`CREATE TABLE IF NOT EXISTS`) | 안전 |
| 2 | `02_seed_data.sql` | 메뉴 3개 + 역할 매핑 9행 (`ON DUPLICATE KEY UPDATE` / `INSERT IGNORE`) | 안전 |
| 3 | `03_migrate_legacy_projects.sql` | 기존 22개 프로젝트 이전 (`INSERT IGNORE` + `NOT EXISTS`, `LEGACY_MIGRATED_YN='Y'`) | 안전 |

```bash
mysql -u platform_user --default-character-set=utf8mb4 platform_db < 01_schema.sql
mysql -u platform_user --default-character-set=utf8mb4 platform_db < 02_seed_data.sql
mysql -u platform_user --default-character-set=utf8mb4 platform_db < 03_migrate_legacy_projects.sql
```

> ⚠️ 반드시 `--default-character-set=utf8mb4` 를 붙인다. 빼면 한글이 깨져서 저장된다.

DROP / TRUNCATE / 무조건 DELETE / `ALTER TABLE DROP COLUMN` 은 어느 파일에도 없다.

**기존 데이터 이전 (03)**
- 대상: 이전 localStorage/JSON 방식으로 저장되어 있던 22개 프로젝트
- 원본 보관: `legacy/projects_legacy_20260529.json` (파일로만 보관, DB 에 JSON 저장 안 함)
- 생성기: `legacy/generate_migration_sql.js` — 화면 저장과 같은 `ProjectMapper.docToSaveRequest` 로 변환
- 검증: MariaDB 10.11 에서 2회 실행 → 행 수 동일
  (project 22 / section 112 / tap 25 / keyway 42 / snapring 6 / bearing 0 / through_hole 1 / chain_gear 3 / boss 4 / note 6 / annotation 2)
- 라운드트립: 원본 22개 → 저장 → 다시 생성 결과가 원본 도면 요소와 **22/22 일치**
- 이전 후 열람이 안 되는 프로젝트는 "파라미터 수정"으로 다시 만들어 저장한다.

## 9. 운영 반영 시 필요한 설정 (운영자 작업)

모듈은 아래 파일을 **수정하지 않는다** (v5 규칙). 운영자가 직접 반영한다.

### 9-1. Gradle 등록

```gradle
// settings.gradle
include 'module-autodrawing'

// app/build.gradle (dependencies 블록)
implementation project(':module-autodrawing')
```

### 9-2. SecurityConfig — 정적 화면만 공개

화면 파일(`/autodrawing/**`)은 iframe 으로 열리므로 공개하고, API(`/autodrawing-api/**`)는 인증을 유지한다.

```java
// 자동도면 모듈: 화면(iframe)·정적리소스만 공개, API(/autodrawing-api/**)는 인증 필요
.requestMatchers("/autodrawing/**").permitAll()
```

### 9-3. 플랫폼 SPA (app/src/main/resources/static/index.html) — iframe 연결

cckb/kims/safety/steam 과 같은 동적 prefix 방식(`autodrawing::`). 4곳을 추가한다.

1. 전역 변수: `let autodrawingMenuNames = {};` 와 메뉴 순회 시 `/autodrawing/` 로 시작하는 `menuUrl` 수집
2. `renderMenuNode()`:
   ```javascript
   const isAutodrawingPage = menu.menuUrl && String(menu.menuUrl).indexOf('/autodrawing/') === 0;
   // page 계산식에 추가
   : isAutodrawingPage ? ('autodrawing::' + menu.menuUrl)
   ```
3. `navigate()` 에 분기 추가 (`navigateToCckbPage` 와 같은 형태의 `navigateToAutodrawingPage(path)` 로 iframe 로드)
4. `isValidPage()` 에 `|| p.indexOf('autodrawing::') === 0` 추가

화면은 플랫폼 로그인 시 저장되는 `localStorage['fireweb_user']` 의 JWT 로 API 를 호출한다
(module-cckb 와 같은 방식, `static/autodrawing/js/auth.js`). 별도 로그인 화면은 없다.

### 9-4. OpenAI Vision 설정 (손도면 분석 사용 시)

**플랫폼 app 설정에 추가 필요.** `VisionAnalyzeService` 는 아래 프로퍼티만 읽는다 (모듈 안에서 설정 파일을 만들거나 읽지 않음).

| 프로퍼티 | 환경변수 예 | 설명 |
|----------|-------------|------|
| `openai.api-key` | `OPENAI_API_KEY` | 손도면 분석에 필수. 없으면 분석 API 만 "키가 설정되지 않았습니다" 오류를 돌려주고 나머지 기능은 정상 |
| `openai.base-url` | `OPENAI_BASE_URL` | 선택 (기본 OpenAI 주소) |

이미지 업로드 크기는 플랫폼 공통 `spring.servlet.multipart` 설정을 따른다.

## 10. core 에 추가로 필요한 기능

| 항목 | 현황 / 대응 |
|------|-------------|
| **core 에서 CurrentUserProvider 제공 필요** (`com.company.core.security.CurrentUserProvider`) | 현재 core 에 없다. 모듈은 SecurityContextHolder 를 직접 다루지 않고, Spring 표준 `@AuthenticationPrincipal(expression = "userId") Long userId` 로 core `CustomUserDetails.userId` 를 받아 Service 에 넘긴다. core 에 추가되면 Service 에서 `currentUserProvider.getCurrentUserId()` 로 교체한다 |
| 메뉴 기반 권한 체크 | 기존 `CoreMenuService.hasMenuAccessByAuth` 사용 (추가 불필요) |

## 11. 자체 검수 체크리스트 결과 (v5 15장, 32항목)

| 번호 | 검수 항목 | 결과 | 비고 |
|---|---|---|---|
| 1 | User/Auth/Role/Menu/Security 클래스 미생성 | 통과 | 해당 이름 클래스 0개 |
| 2 | SecurityConfig, JwtProvider, AuthController 미생성 | 통과 | 없음 (옛 login.html/master.html 도 삭제) |
| 3 | application.yml, application.properties 미생성 | 통과 | 모듈 resources 에 `static/` 만 존재. 모듈이 별도 설정 파일(yaml)을 읽던 코드도 제거 |
| 4 | Dockerfile, docker-compose.yml, Nginx 설정 미생성 | 통과 | 없음 |
| 5 | SpringBootApplication main class 미생성 | 통과 | 없음 |
| 6 | API URL `/{모듈명}-api/**` 규칙 준수 | 통과 | `/autodrawing-api`, `/autodrawing-api/projects` |
| 7 | 금지 URL(/api, /admin, /auth 등) 미사용 | 통과 | 옛 `/api/autodrawing` 제거 |
| 8 | Entity 에 @Setter 없음 | 통과 | `@Getter` + Builder + 비즈니스 메서드 |
| 9 | Entity 에 @Data 없음 | 통과 | |
| 10 | Service 에서 entity.setXxx() 미사용 | 통과 | `overwriteWith()`, `delete()`, Builder 사용 |
| 11 | 모든 Entity 컬럼에 @Column(name="UPPER_SNAKE_CASE") | 통과 | 누락/소문자 0건 |
| 12 | 모든 업무 테이블에 공통 컬럼 포함 | 통과 | 11개 테이블 모두 7개 공통 컬럼 (`AutodrawingBaseEntity`) |
| 13 | DELETED_YN 기반 소프트 삭제 | 통과 | 조회는 `DeletedYn='N'` 조건 |
| 14 | 모든 테이블·컬럼에 COMMENT 존재 | 통과 | COMMENT 없는 컬럼 0건 |
| 15 | SQL 에 DROP TABLE 없음 | 통과 | |
| 16 | SQL 에 TRUNCATE TABLE 없음 | 통과 | |
| 17 | SQL 에 무조건 DELETE 없음 | 통과 | |
| 18 | SQL 에 ALTER TABLE DROP COLUMN 없음 | 통과 | |
| 19 | core 테이블에 FK 미생성 | 통과 | FK 10개 모두 업무 테이블 사이 |
| 20 | Controller 응답이 ApiResponse<T> | 통과 | 5개 API 모두 `ResponseEntity<ApiResponse<DTO>>` (분석 API 도 `AnalyzeResponse` DTO) |
| 21 | Entity 직접 반환 없음 | 통과 | `ProjectResponse` 등 DTO `from()` |
| 22 | RuntimeException/IllegalArgumentException 직접 throw 없음 | 통과 | `BusinessException` / `EntityNotFoundException` |
| 23 | ddl-auto 미의존, SQL DDL 제공 | 통과 | `01_schema.sql` |
| 24 | core 모듈 미수정 | 통과 | `git diff origin/main -- core` 없음 |
| 25 | app 모듈 미수정 | 통과 | `app/`, `settings.gradle` 변경 없음 (9장 운영자 작업으로 안내) |
| 26 | README 에 메뉴/권한 등록 정보 작성 | 통과 | 6장, 7장 |
| 27 | core 추가 필요 사항 README 명시 | 통과 | 10장 |
| 28 | 메타(EAV) 테이블 없음 | 통과 | |
| 29 | 입력 항목 1개 = 실제 컬럼 1개 (4-1 매핑표 대조) | 통과 | 4장, Entity↔DDL 221컬럼 일치 |
| 30 | 런타임 동적 SQL·런타임 DDL 없음 | 통과 | Spring Data JPA 메서드 쿼리만 사용 |
| 31 | 등록/수정 메뉴마다 대응 업무 테이블 존재 | 통과 | 입력 화면 단위(구간/TAP/키홈/…/노트/주석) 모두 테이블 보유 |
| 32 | 금지 식별자 없음 (table_name, column_name, attr_value, data_json, field1, tb_table) | 통과 | grep 0건 |

**추가 확인**
- 실제 생성된 CREATE TABLE: 3장 표 (11개, 221컬럼)
- 총 업무 테이블 수: **11**
- 4-1 매핑표와 DDL 컬럼 일치 여부: **일치** (매핑표는 DDL 에서 자동 추출, Entity 대조 221/221)
- 빌드: 운영자 작업 9-1 을 임시 적용한 상태에서 `./gradlew clean build -x test` 성공 (커밋에는 미포함)
- SQL: MariaDB 10.11 에서 01/02/03 각 2회 실행 성공
