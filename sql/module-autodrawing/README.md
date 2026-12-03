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

화면 입력 항목 1개 = 실제 컬럼 1개. 아래 표는 `01_schema.sql` 에서 그대로 뽑은 것이며
(공통 컬럼 7개는 생략), Entity `@Column(name=...)` 과 221개 컬럼 모두 일치함을 확인했다.

#### `autodrawing_project` — 자동도면 프로젝트 (도면 기본정보) (28개 컬럼 = 업무/키 21 + 공통 7)

| 컬럼 | 타입 | 화면 입력 항목 / 의미 |
|---|---|---|
| `PROJECT_ID` | BIGINT | 프로젝트 ID |
| `PROJECT_UUID` | VARCHAR(100) | 프로젝트 고유 식별자 (화면 ID) |
| `TEAM_ID` | VARCHAR(50) | 팀 ID |
| `PROJECT_NAME` | VARCHAR(200) | 프로젝트명 |
| `DRAWING_TYPE` | VARCHAR(30) | 도면 유형 (shaft 등) |
| `SHAFT_TYPE` | VARCHAR(20) | 축 종류 (solid/hollow) |
| `HOLLOW_OUTER_DIAMETER` | DECIMAL(10,2) | 중공축 외경 |
| `HOLLOW_BORE_DIAMETER` | DECIMAL(10,2) | 중공축 내경 |
| `TOTAL_LENGTH` | DECIMAL(10,2) | 전체 길이 |
| `PART_NAME` | VARCHAR(200) | 부품명 |
| `PART_NO` | VARCHAR(100) | 부품번호 |
| `MATERIAL` | VARCHAR(100) | 재질 |
| `PAPER_SIZE` | VARCHAR(10) | 용지 크기 |
| `DRAWING_SCALE` | VARCHAR(20) | 척도 |
| `PROJECTION_METHOD` | VARCHAR(20) | 투상법 |
| `UNIT` | VARCHAR(10) | 단위 |
| `QUANTITY` | VARCHAR(50) | 수량 (편집기 주석 패널) |
| `REMARKS` | VARCHAR(500) | 비고 (편집기 주석 패널) |
| `SURFACE_FINISH` | VARCHAR(100) | 표면거칠기 표기 (편집기 주석 패널) |
| `NOTE_FONT_SIZE` | DECIMAL(5,1) | 노트 글자 크기 |
| `LEGACY_MIGRATED_YN` | CHAR(1) | 기존(JSON) 데이터 이전 여부 |

#### `autodrawing_section` — 자동도면 축 구간 (19개 컬럼 = 업무/키 12 + 공통 7)

| 컬럼 | 타입 | 화면 입력 항목 / 의미 |
|---|---|---|
| `SECTION_ID` | BIGINT | 구간 ID |
| `PROJECT_ID` | BIGINT | 프로젝트 ID |
| `SECTION_SEQ` | INT | 구간 순서 (왼쪽부터 1) |
| `SECTION_CODE` | VARCHAR(10) | 구간 코드 (S1, S2 ...) |
| `SECTION_LENGTH` | DECIMAL(10,2) | 구간 길이 |
| `DIAMETER` | DECIMAL(10,2) | 지름 (테이퍼면 좌측 지름) |
| `DIAMETER_END` | DECIMAL(10,2) | 테이퍼 우측 지름 |
| `PROFILE` | VARCHAR(20) | 형상 (CYLINDER/TAPER) |
| `CHAMFER_LEFT` | DECIMAL(10,2) | 좌측 모따기 |
| `CHAMFER_RIGHT` | DECIMAL(10,2) | 우측 모따기 |
| `DIAMETER_CONF` | VARCHAR(20) | 지름 AI 분석 신뢰도 (confirmed/estimated/uncertain) |
| `LENGTH_CONF` | VARCHAR(20) | 길이 AI 분석 신뢰도 (confirmed/estimated/uncertain) |

#### `autodrawing_tap` — 자동도면 TAP (18개 컬럼 = 업무/키 11 + 공통 7)

| 컬럼 | 타입 | 화면 입력 항목 / 의미 |
|---|---|---|
| `TAP_ID` | BIGINT | TAP ID |
| `PROJECT_ID` | BIGINT | 프로젝트 ID |
| `SIDE` | VARCHAR(10) | 위치 (left/right) |
| `SECTION_CODE` | VARCHAR(10) | 적용 구간 (끝단 구간) |
| `THREAD_TYPE` | VARCHAR(10) | 나사 종류 (coarse: 미터 보통나사 KS B 0201 / fine: 미터 가는나사 KS B 0204) |
| `THREAD_DESIGNATION` | VARCHAR(20) | 나사 호칭 (M10 등) |
| `THREAD_PITCH` | DECIMAL(6,3) | 나사 피치 |
| `TAP_DEPTH` | DECIMAL(10,2) | TAP 깊이 (미입력 시 NULL) |
| `COUNTERBORE_YN` | CHAR(1) | 카운터보어 여부 |
| `COUNTERBORE_DIAMETER` | DECIMAL(10,2) | 카운터보어 지름 |
| `COUNTERBORE_DEPTH` | DECIMAL(10,2) | 카운터보어 깊이 |

#### `autodrawing_keyway` — 자동도면 키홈 (18개 컬럼 = 업무/키 11 + 공통 7)

| 컬럼 | 타입 | 화면 입력 항목 / 의미 |
|---|---|---|
| `KEYWAY_ID` | BIGINT | 키홈 ID |
| `PROJECT_ID` | BIGINT | 프로젝트 ID |
| `KEYWAY_SEQ` | INT | 키홈 순서 (입력 순번) |
| `SECTION_CODE` | VARCHAR(10) | 적용 구간 |
| `KEYWAY_LENGTH` | DECIMAL(10,2) | 키홈 길이 l (축방향) |
| `LEFT_OFFSET` | DECIMAL(10,2) | 좌측 오프셋 |
| `RIGHT_OFFSET` | DECIMAL(10,2) | 우측 오프셋 |
| `KEY_WIDTH` | DECIMAL(10,2) | 키홈 폭 (KS B 1311 자동값, 보조투상도 세로 치수) |
| `KEYWAY_DEPTH` | DECIMAL(10,2) | 축 키홈 깊이 t1 (KS B 1311 자동값) |
| `DIRECTION` | VARCHAR(10) | 키 방향 (front/side) |
| `SHAPE` | VARCHAR(20) | 키 형상 (obround/one-side-round/rect) |

#### `autodrawing_snapring` — 자동도면 스냅링 (15개 컬럼 = 업무/키 8 + 공통 7)

| 컬럼 | 타입 | 화면 입력 항목 / 의미 |
|---|---|---|
| `SNAPRING_ID` | BIGINT | 스냅링 ID |
| `PROJECT_ID` | BIGINT | 프로젝트 ID |
| `SNAPRING_SEQ` | INT | 스냅링 순서 (입력 순번) |
| `SECTION_CODE` | VARCHAR(10) | 적용 구간 |
| `GROOVE_DIAMETER` | DECIMAL(10,2) | 홈 지름 (KS B 1336 자동값 또는 수동) |
| `GROOVE_WIDTH` | DECIMAL(10,2) | 홈 폭 (KS B 1336 자동값 또는 수동) |
| `LEFT_OFFSET` | DECIMAL(10,2) | 좌측 오프셋 |
| `RIGHT_OFFSET` | DECIMAL(10,2) | 우측 오프셋 |

#### `autodrawing_bearing` — 자동도면 베어링 (19개 컬럼 = 업무/키 12 + 공통 7)

| 컬럼 | 타입 | 화면 입력 항목 / 의미 |
|---|---|---|
| `BEARING_ID` | BIGINT | 베어링 ID |
| `PROJECT_ID` | BIGINT | 프로젝트 ID |
| `BEARING_SEQ` | INT | 베어링 순서 (입력 순번) |
| `SECTION_CODE` | VARCHAR(10) | 적용 구간 |
| `DESIGNATION` | VARCHAR(20) | 베어링 호칭 (KS B 2023) |
| `BORE_DIAMETER` | DECIMAL(10,2) | 내경 d |
| `OUTER_DIAMETER` | DECIMAL(10,2) | 외경 D |
| `BEARING_WIDTH` | DECIMAL(10,2) | 폭 B |
| `FILLET_R` | DECIMAL(10,2) | 필렛 r |
| `LEFT_OFFSET` | DECIMAL(10,2) | 좌측 오프셋 |
| `RIGHT_OFFSET` | DECIMAL(10,2) | 우측 오프셋 |
| `FORCED_FIT_YN` | CHAR(1) | 억지 끼워맞춤 여부 |

#### `autodrawing_through_hole` — 자동도면 관통홀 (13개 컬럼 = 업무/키 6 + 공통 7)

| 컬럼 | 타입 | 화면 입력 항목 / 의미 |
|---|---|---|
| `THROUGH_HOLE_ID` | BIGINT | 관통홀 ID |
| `PROJECT_ID` | BIGINT | 프로젝트 ID |
| `HOLE_SEQ` | INT | 관통홀 순서 (입력 순번) |
| `SECTION_CODE` | VARCHAR(10) | 적용 구간 |
| `DIAMETER` | DECIMAL(10,2) | 홀 지름 |
| `OFFSET_FROM_LEFT` | DECIMAL(10,2) | 좌측 기준 위치 |

#### `autodrawing_chain_gear` — 자동도면 체인기어 (26개 컬럼 = 업무/키 19 + 공통 7)

| 컬럼 | 타입 | 화면 입력 항목 / 의미 |
|---|---|---|
| `CHAIN_GEAR_ID` | BIGINT | 체인기어 ID |
| `PROJECT_ID` | BIGINT | 프로젝트 ID |
| `GEAR_SEQ` | INT | 체인기어 순서 (입력 순번) |
| `SECTION_CODE` | VARCHAR(10) | 장착 구간 (사이 배치면 좌측 구간) |
| `PLACEMENT` | VARCHAR(20) | 배치 방식 (between=구간 사이, NULL=끝단) |
| `SECTION_LEFT` | VARCHAR(10) | 좌측 구간 (사이 배치 시) |
| `SECTION_RIGHT` | VARCHAR(10) | 우측 구간 (사이 배치 시) |
| `SIDE` | VARCHAR(10) | 장착 방향 (left/right) |
| `CHAIN_SPEC` | VARCHAR(20) | 체인 규격 (RS35 등) |
| `TEETH` | INT | 잇수 |
| `OUTER_DIAMETER` | DECIMAL(10,2) | 외경 |
| `BORE_DIAMETER` | DECIMAL(10,2) | 축 구멍 지름 |
| `GEAR_WIDTH` | DECIMAL(10,2) | 기어 폭 |
| `BOSS_DIRECTION` | VARCHAR(20) | 보스 방향 |
| `AUX_VIEW_YN` | CHAR(1) | 보조투상도 여부 |
| `KEY_YN` | CHAR(1) | 키 여부 |
| `KEY_WIDTH` | DECIMAL(10,2) | 키 폭 |
| `KEY_HEIGHT` | DECIMAL(10,2) | 키 높이 |
| `KEY_DEPTH` | DECIMAL(10,2) | 키 깊이 |

#### `autodrawing_chain_gear_boss` — 자동도면 체인기어 보스 (15개 컬럼 = 업무/키 8 + 공통 7)

| 컬럼 | 타입 | 화면 입력 항목 / 의미 |
|---|---|---|
| `BOSS_ID` | BIGINT | 보스 ID |
| `CHAIN_GEAR_ID` | BIGINT | 체인기어 ID |
| `BOSS_SEQ` | INT | 보스 순서 |
| `OUTER_DIAMETER` | DECIMAL(10,2) | 보스 외경 |
| `THICKNESS` | DECIMAL(10,2) | 보스 두께 |
| `FILLET_YN` | CHAR(1) | 필렛 여부 |
| `FILLET_SIDE` | VARCHAR(10) | 필렛 위치 (left/right/both) |
| `FILLET_VALUE` | DECIMAL(10,2) | 필렛 값 |

#### `autodrawing_note` — 자동도면 노트(주기) (11개 컬럼 = 업무/키 4 + 공통 7)

| 컬럼 | 타입 | 화면 입력 항목 / 의미 |
|---|---|---|
| `NOTE_ID` | BIGINT | 노트 ID |
| `PROJECT_ID` | BIGINT | 프로젝트 ID |
| `LINE_SEQ` | INT | 줄 순서 |
| `LINE_TEXT` | VARCHAR(500) | 노트 내용 (빈 줄 포함) |

#### `autodrawing_annotation` — 자동도면 편집기 주석 (데이텀/기하공차/표면거칠기) (39개 컬럼 = 업무/키 32 + 공통 7)

| 컬럼 | 타입 | 화면 입력 항목 / 의미 |
|---|---|---|
| `ANNOTATION_ID` | BIGINT | 주석 ID |
| `PROJECT_ID` | BIGINT | 프로젝트 ID |
| `ANNOTATION_SEQ` | INT | 주석 순서 |
| `ANNOTATION_TYPE` | VARCHAR(20) | 주석 종류 (datum/geotolerance/surfacefinish) |
| `POS_X` | DOUBLE | 위치 X |
| `POS_Y` | DOUBLE | 위치 Y |
| `COLOR` | VARCHAR(20) | 색상 |
| `FONT_SIZE` | DECIMAL(5,1) | 글자 크기 |
| `LOCKED_YN` | CHAR(1) | 잠금 여부 |
| `CONFIDENCE` | VARCHAR(20) | 신뢰도 표시값 |
| `DATUM_LETTER` | VARCHAR(5) | 데이텀 문자 (데이텀) |
| `DATUM_SIDE` | VARCHAR(10) | 데이텀 삼각형 방향 (데이텀) |
| `EXT_LINE_END_X` | DOUBLE | 치수보조선 끝 X (데이텀) |
| `EXT_LINE_END_Y` | DOUBLE | 치수보조선 끝 Y (데이텀) |
| `NARROW_FACE_YN` | CHAR(1) | 좁은 면 부착 여부 (데이텀) |
| `SYMBOL_TYPE` | VARCHAR(30) | 기하공차 종류 (기하공차) |
| `TOLERANCE_VALUE` | VARCHAR(30) | 공차값 (기하공차) |
| `DATUM_REF` | VARCHAR(5) | 참조 데이텀 (기하공차) |
| `LEADER_SIDE` | VARCHAR(10) | 지시선 방향 (기하공차) |
| `LEADER_X` | DOUBLE | 지시선 끝 X (기하공차) |
| `LEADER_Y` | DOUBLE | 지시선 끝 Y (기하공차) |
| `LEADER_ELBOW_YN` | CHAR(1) | 지시선 꺾임 여부 (기하공차) |
| `DATUM_ENABLED_YN` | CHAR(1) | 데이텀 칸 표시 여부 (기하공차) |
| `ATTACHED_DATUM_LETTER` | VARCHAR(5) | 연결된 데이텀 문자 (기하공차) |
| `STACK_SYMBOL_TYPE` | VARCHAR(30) | 추가(적층) 공차 종류 (기하공차) |
| `STACK_VALUE` | VARCHAR(30) | 추가(적층) 공차값 (기하공차) |
| `STACK_DATUM` | VARCHAR(5) | 추가(적층) 공차 참조 데이텀 (기하공차) |
| `SF_GRADE` | VARCHAR(20) | 다듬질 등급 (표면거칠기) |
| `SF_VALUE_TYPE` | VARCHAR(10) | 표준값 유형 Ra/Rmax/Rz (표면거칠기) |
| `SF_VALUE` | VARCHAR(20) | 표준값 (표면거칠기) |
| `SF_TRIANGLES` | INT | 삼각 기호 개수 (표면거칠기) |
| `SF_ROTATION` | DOUBLE | 회전 각도 (표면거칠기) |

## 5. API 목록 (prefix `/autodrawing-api`)

모든 응답은 core `ApiResponse<T>` 형식이며 Entity 를 직접 반환하지 않는다 (DTO 사용).

| Method | URL | 설명 | 요청 | 응답 |
|--------|-----|------|------|------|
| GET | `/autodrawing-api/projects?teamId=` | 팀별 프로젝트 목록 (입력값 포함) | - | `ApiResponse<List<ProjectResponse>>` |
| GET | `/autodrawing-api/projects/{projectUuid}?teamId=` | 단건 조회 | - | `ApiResponse<ProjectResponse>` |
| PUT | `/autodrawing-api/projects/{projectUuid}?teamId=` | 저장 (없으면 생성, 있으면 덮어쓰기) | `ProjectSaveRequest` (JSON, `@Valid`) | `ApiResponse<ProjectResponse>` |
| DELETE | `/autodrawing-api/projects/{projectUuid}?teamId=` | 소프트 삭제 (`DELETED_YN='Y'`) | - | `ApiResponse<Void>` |
| POST | `/autodrawing-api/analyze` | 손도면 이미지 분석 | multipart `image` | `ApiResponse<JsonNode>` (Vision 결과) |

- `teamId` 기본값: `default`
- 저장 시 기존 자식 행은 소프트 삭제하고 새 행을 넣는다 (이력 보존).
- 오류는 `BusinessException(ErrorCode.INVALID_INPUT …)` / `EntityNotFoundException` 으로 던지고 core `GlobalExceptionHandler` 가 처리한다.

## 6. 메뉴 등록 요청 정보

| 항목 | 값 |
|------|----|
| 메뉴명 | Autodrawing |
| 메뉴 위치 | 최상위 독립 그룹 `AUTODRAWING_MGMT` > 페이지 `AUTODRAWING_DRAWING` |
| 메뉴 URL | `/autodrawing/index.html` (그룹 메뉴는 URL 없음) |
| API Prefix | `/autodrawing-api` |
| 정렬 순서 | 90 (최초 등록 시에만, 이후 운영자 조정값 유지) |
| 아이콘 | `drafting-compass` |

`02_seed_data.sql` 이 위 내용을 `core_menu` / `core_role_menu` 에 등록한다 (재실행 안전).
화면 안의 "도면 작성 / 도면 DB" 전환은 모듈 페이지 자체 메뉴가 담당하므로 core 메뉴는 1개만 둔다.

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
| 2 | `02_seed_data.sql` | 메뉴 2개 + 역할 매핑 6행 (`ON DUPLICATE KEY UPDATE` / `INSERT IGNORE`) | 안전 |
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

`VisionAnalyzeService` 는 아래 프로퍼티를 읽는다. 운영 `application.yml` 또는 환경변수로 넣는다.

| 프로퍼티 | 환경변수 예 | 설명 |
|----------|-------------|------|
| `openai.api-key` | `OPENAI_API_KEY` | 필수 (없으면 분석 API 가 오류 반환, 나머지 기능은 정상) |
| `openai.base-url` | `OPENAI_BASE_URL` | 선택 (기본 OpenAI 주소) |

이미지 업로드 크기는 플랫폼 공통 `spring.servlet.multipart` 설정을 따른다.

## 10. core 에 추가로 필요한 기능

| 항목 | 현황 / 대응 |
|------|-------------|
| `com.company.core.security.CurrentUserProvider` | 현재 core 에 없음. 대신 `@AuthenticationPrincipal(expression = "userId") Long userId` 로 core `CustomUserDetails.userId` 를 읽는다. core 에 추가되면 교체 가능 |
| 메뉴 기반 권한 체크 | 기존 `CoreMenuService.hasMenuAccessByAuth` 사용 (추가 불필요) |

## 11. 자체 검수 체크리스트 결과 (v5 15장, 32항목)

| # | 항목 | 결과 | 근거 |
|---|------|------|------|
| 1 | User/Auth/Role/Menu/Security 클래스 미생성 | 통과 | 해당 이름 클래스 0개 |
| 2 | SecurityConfig, JwtProvider, AuthController 미생성 | 통과 | 없음 (옛 login.html/master.html 도 삭제) |
| 3 | application.yml, application.properties 미생성 | 통과 | 모듈 resources 에 `static/` 만 존재 |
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
| 20 | Controller 응답이 ApiResponse<T> | 통과 | 5개 API 모두 |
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
