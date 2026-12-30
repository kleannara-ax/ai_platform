# module-kip — 통합공정도·물질수지 관리 (KIP)

## 모듈 설명

환경부 통합환경허가의 통합공정도(엑셀 15개 파일)와 설비 마스터를 읽어 관리하고, 신규 설비·배관을 넣을 때
물질수지를 재배분한 "변경 요청"을 만들어 확정하는 화면이다. 여러 사람이 같은 주소(`/kip`)에서 함께 쓰며,
한 사람이 고친 내용은 몇 초 안에 다른 사람 화면에 반영된다.

- 화면: `/kip/index.html` (정적 HTML/JS, 플랫폼 SPA 안에서 iframe 으로 로드)
- API: `/kip-api/**`
- 패키지: `com.company.module.kip`
- DB: 플랫폼과 같은 DB(`platform_db`)의 `kip_*` 테이블 32개

엑셀 해석과 물질수지 계산은 화면(브라우저)이 한다. 서버는 저장·조회·동시 수정 확인만 맡는다.

## 주요 기능

1. 설비 마스터 엑셀(`전체 목록.xlsx` 첫 시트) 불러오기·조회
2. 통합공정도 엑셀 불러오기(설비 블록·유량 문구·시트 배치 저장, 원본 엑셀 파일 보관)
3. 변경 요청 작성(신규 설비·배관, 유량 고정, (필요시) 표기, 설비 정보 수정) — 고칠 때마다 자동 저장
4. 변경 요청 확정 → 확정 설계에 반영
5. 확정한 변경안의 엑셀 내려받기(서버가 보관한 원본을 복사해 바뀐 시트만 고친 파일. 원본을 다시 올릴 필요 없음)
6. 자동 갱신: 화면이 4초마다 `/kip-api/sync` 로 판 번호를 확인해 바뀐 데이터만 다시 받는다

### 동시에 고칠 때

| 상황 | 처리 |
|---|---|
| 같은 변경 요청을 두 사람이 고침 | 요청마다 `VERSION_NO` 가 있다. 먼저 저장한 사람이 반영되고, 나중 사람은 409 를 받아 "다른 사람이 먼저 고쳤습니다" 안내 뒤 최신 내용을 다시 받는다 |
| 내가 계산하는 사이 다른 요청이 확정됨 | 확정 요청에 화면이 쓴 확정 설계 판 번호(확정한 횟수 + 확정된 요청을 삭제한 횟수)를 함께 보낸다. 서버 값과 다르면 409 — 최신 확정 설계로 다시 계산해야 확정된다 |
| 저장·삭제·확정이 동시에 들어옴 | `KipWriteGuard` 가 한 번에 하나씩 처리한다(app 1대 전제) |

## 생성 테이블 목록

| 테이블 | 컬럼 수(공통 7개 포함) | 설명 |
|---|---|---|
| `kip_flowsheet_file` | 13 | 공정도 엑셀 파일 |
| `kip_flowsheet_sheet` | 28 | 공정도 시트 |
| `kip_sheet_block` | 15 | 공정도 설비 블록 |
| `kip_sheet_block_line` | 11 | 설비 블록의 줄 |
| `kip_sheet_block_permit` | 11 | 설비 블록의 범위 관리번호 |
| `kip_sheet_flow` | 33 | 공정도 유량 문구 |
| `kip_sheet_flow_other` | 12 | 유량 문구의 상대 설비 |
| `kip_sheet_dashed` | 17 | 공정도 점선 경로 |
| `kip_sheet_col` | 11 | 시트 열 너비 |
| `kip_sheet_row` | 11 | 시트 행 높이 |
| `kip_sheet_style` | 18 | 시트 칸 모양 종류 |
| `kip_sheet_cell_run` | 13 | 시트 칸 묶음(테두리·채우기) |
| `kip_sheet_text` | 15 | 시트 칸 글자 |
| `kip_sheet_connector` | 24 | 시트 연결선(화살표) |
| `kip_sheet_ref_box` | 13 | 시트 유입원·유출처 상자 자리 |
| `kip_master_import` | 12 | 설비 마스터 엑셀 불러오기 기록 |
| `kip_master_equipment` | 48 | 설비 마스터 |
| `kip_change_request` | 18 | 변경 요청(작업 중 · 임시저장한 시나리오 · 확정) |
| `kip_request_equipment` | 31 | 변경 요청의 신규 설비 |
| `kip_request_pipe` | 26 | 변경 요청의 신규 배관 |
| `kip_request_pipe_replace` | 12 | 신규 배관이 대체하는 기존 배관 |
| `kip_request_pipe_setting` | 12 | 변경 요청의 기존 배관 설정 |
| `kip_request_equipment_setting` | 26 | 변경 요청의 기존 설비 설정 |
| `kip_request_result_row` | 16 | 변경 요청 확정 결과(배관) |
| `kip_request_result_check` | 11 | 변경 요청 확정 결과(확인 항목) |
| `kip_request_memo` | 16 | 변경 요청의 공정도 메모(시트의 칸에 적는 글자) |
| `kip_request_scope_equipment` | 11 | 시나리오에서 고른 설비 |
| `kip_request_comment` | 10 | 시나리오·확정 이력의 댓글 |
| `kip_design_pipe_amount` | 12 | 확정 설계의 배관 유량 |
| `kip_design_pipe` | 24 | 확정 설계의 신규 배관 |
| `kip_design_equipment` | 29 | 확정 설계의 신규 설비 |
| `kip_design_equipment_edit` | 24 | 확정 설계의 설비 정보 수정 |

**원본 정정 요청**(`kip_change_request.SOURCE_UID = 'correction'`): 원래 맞지 않던 기존 유량을 담당 부서가 확인한 값으로 바로잡는 확정 요청이다.
화면에서는 만들 수 없고 정정 SQL 로만 넣는다. 수지·상한 검사와 하천 유입·방류량 변경은 오류가 아니라 확인 항목으로 알리고, 연결 오류와 음수 유량은 그대로 막는다(일반 변경 요청에서는 기존 설비의 하천 유량을 바꿀 수 없다).
엑셀에서 가져온 원본(`kip_sheet_flow`)은 고치지 않는다. 정정 SQL 에는 실제 유량이 들어가므로 저장소에 올리지 않는다.

모든 테이블에 공통 컬럼 7개(`CREATED_AT, CREATED_BY, UPDATED_AT, UPDATED_BY, DELETED_YN, DELETED_AT, DELETED_BY`)가 있다.
삭제는 모두 `DELETED_YN='Y'` 소프트 삭제다. 메타(EAV) 테이블·JSON 컬럼·범용 저장 테이블은 없다.

검토 때 확정한 매핑표와 달라진 곳 3가지(구현하면서 필요해 바꿈):

| 테이블 | 바뀐 점 | 이유 |
|---|---|---|
| `kip_sheet_dashed` | `BLOCK_CELL_REF, NEAR_TEXT` 2개 → `SEQ_NO, ITEM_KIND, CELL_REF, PERMIT_NO, NEAR_TEXT, AMOUNT_YN, STRIKE_YN` | 점선 묶음 하나에 범위·닿는 설비·옆 글자가 각각 여러 개 있어 항목 구분이 필요했다 |
| `kip_sheet_flow` | `OTHER_YN` 추가 | 상대(유입원·유출처) 상자가 "없음"과 "있지만 글자가 빔"을 구분해야 했다 |
| `kip_master_equipment` | `MASTER_IMPORT_ID` 추가 | 어느 불러오기의 행인지 묶어, 마스터를 교체할 때 이전 행을 한 번에 지움 표시한다 |

## 테이블-컬럼 매핑표

공통 컬럼 7개는 표에서 생략했다. 사용자 컬럼(`*_BY`)은 로그인 ID 글자 `VARCHAR(50)` 이다(아래 "core 에 추가로 필요한 기능" 참고).

| 메뉴/기능 | 테이블명 | 컬럼명 | 타입 | NULL | COMMENT | 대응 입력항목 |
|---|---|---|---|---|---|---|
| 공정도 엑셀 파일 | kip_flowsheet_file | FILE_ID | BIGINT | N | 파일 ID | (PK) |
|  |  | FILE_NAME | VARCHAR(200) | N | 엑셀 파일 이름 | 엑셀 파일 이름 |
|  |  | STORED_NAME | VARCHAR(200) | N | 서버에 보관한 원본 파일 이름(빈 값이면 올리는 중) | 서버에 보관한 원본 파일 이름(빈 값이면 올리는 중) |
|  |  | FILE_SIZE | BIGINT | N | 파일 크기(바이트) | 파일 크기(바이트) |
|  |  | IMPORTED_AT | DATETIME | N | 읽은 일시 | 읽은 일시 |
|  |  | SORT_NO | INT | N | 표시 순서 | 표시 순서 |
| 공정도 시트 | kip_flowsheet_sheet | SHEET_ID | BIGINT | N | 시트 ID | (PK) |
|  |  | FILE_ID | BIGINT | N | 파일 ID | (부모 ID) |
|  |  | SHEET_NAME | VARCHAR(100) | N | 시트 이름 | 시트 이름 |
|  |  | SORT_NO | INT | N | 시트 순서 | 시트 순서 |
|  |  | HIDDEN_YN | CHAR(1) | N | 숨김 시트 여부(숨김 시트는 이름만 저장) | 숨김 시트 여부(숨김 시트는 이름만 저장) |
|  |  | FORMAT_TYPE | VARCHAR(20) | Y | 양식 구분 | 양식 구분 |
|  |  | HEADER_ROW | INT | Y | 제목 행 번호 | 제목 행 번호 |
|  |  | EMIT_COL | INT | Y | 배출시설 열 | 배출시설 열 |
|  |  | PREVENT_COL | INT | Y | 방지시설 열 | 방지시설 열 |
|  |  | FINAL_COL | INT | Y | 최종처리 열 | 최종처리 열 |
|  |  | CELL_COUNT | INT | Y | 글자 있는 칸 수 | 글자 있는 칸 수 |
|  |  | REF_COUNT | INT | Y | 참조 상자 수 | 참조 상자 수 |
|  |  | ARROW_COUNT | INT | Y | 화살표 수 | 화살표 수 |
|  |  | CLOSED_BOX_COUNT | INT | Y | 폐쇄 표시 상자 수 | 폐쇄 표시 상자 수 |
|  |  | DEFAULT_ROW_HEIGHT | INT | Y | 기본 행 높이(px) | 기본 행 높이(px) |
|  |  | MAX_COL | INT | Y | 마지막 열 | 마지막 열 |
|  |  | MAX_ROW | INT | Y | 마지막 행 | 마지막 행 |
|  |  | PRINT_COL_FROM | INT | Y | 인쇄영역 첫 열(0부터, 인쇄영역이 없으면 NULL) | 엑셀 인쇄영역 |
|  |  | PRINT_ROW_FROM | INT | Y | 인쇄영역 첫 행 | 엑셀 인쇄영역 |
|  |  | PRINT_COL_TO | INT | Y | 인쇄영역 마지막 열(0부터) | 엑셀 인쇄영역 |
|  |  | PRINT_ROW_TO | INT | Y | 인쇄영역 마지막 행 | 엑셀 인쇄영역 |
| 공정도 설비 블록 | kip_sheet_block | BLOCK_ID | BIGINT | N | 블록 ID | (PK) |
|  |  | SHEET_ID | BIGINT | N | 시트 ID | (부모 ID) |
|  |  | PERMIT_NO | VARCHAR(30) | N | 인허가 관리번호 | 인허가 관리번호 |
|  |  | ZONE | VARCHAR(10) | N | 구역 | 구역 |
|  |  | CELL_REF | VARCHAR(10) | N | 셀 위치 | 셀 위치 |
|  |  | STRIKE_YN | CHAR(1) | N | 취소선(삭제 표시) 여부 | 취소선(삭제 표시) 여부 |
|  |  | FILL_COLOR | VARCHAR(7) | Y | 채우기 색 | 채우기 색 |
|  |  | NOTE | VARCHAR(100) | Y | 덧붙인 말 | 덧붙인 말 |
| 설비 블록의 줄 | kip_sheet_block_line | BLOCK_LINE_ID | BIGINT | N | 줄 ID | (PK) |
|  |  | BLOCK_ID | BIGINT | N | 블록 ID | (부모 ID) |
|  |  | LINE_NO | INT | N | 줄 순서 | 줄 순서 |
|  |  | LINE_TEXT | VARCHAR(300) | N | 줄 글자 | 줄 글자 |
| 설비 블록의 범위 관리번호 | kip_sheet_block_permit | BLOCK_PERMIT_ID | BIGINT | N | 범위 번호 ID | (PK) |
|  |  | BLOCK_ID | BIGINT | N | 블록 ID | (부모 ID) |
|  |  | SEQ_NO | INT | N | 순서 | 순서 |
|  |  | PERMIT_NO | VARCHAR(30) | N | 범위에 든 관리번호 | 범위에 든 관리번호 |
| 공정도 유량 문구 | kip_sheet_flow | FLOW_ID | BIGINT | N | 유량 문구 ID | (PK) |
|  |  | SHEET_ID | BIGINT | N | 시트 ID | (부모 ID) |
|  |  | CELL_REF | VARCHAR(10) | N | 셀 위치 | 셀 위치 |
|  |  | FLOW_TEXT | VARCHAR(300) | N | 엑셀에 적힌 글자 | 엑셀에 적힌 글자 |
|  |  | MATERIAL | VARCHAR(100) | Y | 물질명 | 물질명 |
|  |  | AMOUNT | DECIMAL(18,6) | Y | 유량 | 유량 |
|  |  | UNIT | VARCHAR(20) | Y | 단위 | 단위 |
|  |  | REMARK | VARCHAR(300) | Y | 덧붙인 말 | 덧붙인 말 |
|  |  | DIR | VARCHAR(10) | N | 분류(in/out/treat/internal/note/unknown) | 분류(in/out/treat/internal/note/unknown) |
|  |  | METHOD | VARCHAR(100) | Y | 분류 근거 | 분류 근거 |
|  |  | OWNER_PERMIT_NO | VARCHAR(30) | Y | 문구가 딸린 설비 번호 | 문구가 딸린 설비 번호 |
|  |  | OWNER_CELL_REF | VARCHAR(10) | Y | 문구가 딸린 설비의 셀 위치 | 문구가 딸린 설비의 셀 위치 |
|  |  | STANDBY_YN | CHAR(1) | N | (필요시) 여부 | (필요시) 여부 |
|  |  | STRIKE_YN | CHAR(1) | N | 취소선 여부 | 취소선 여부 |
|  |  | FONT_COLOR | VARCHAR(7) | Y | 글자 색 | 글자 색 |
|  |  | CLOSED_YN | CHAR(1) | N | 폐쇄 표시 여부 | 폐쇄 표시 여부 |
|  |  | DUPLICATE_YN | CHAR(1) | N | 중복 문구 여부 | 중복 문구 여부 |
|  |  | IN_STREAM | VARCHAR(20) | Y | 유입 줄기 구분 | 유입 줄기 구분 |
|  |  | JOINS_YN | CHAR(1) | N | 합류 여부 | 합류 여부 |
|  |  | PASSING_YN | CHAR(1) | N | 지나가는 문구 여부 | 지나가는 문구 여부 |
|  |  | UPWARD_YN | CHAR(1) | N | 위쪽 방향 여부 | 위쪽 방향 여부 |
|  |  | OTHER_YN | CHAR(1) | N | 상대(유입원·유출처) 상자 있음 여부 | 상대(유입원·유출처) 상자 있음 여부 |
|  |  | OTHER_CODE | VARCHAR(30) | Y | 상대 공정번호 | 상대 공정번호 |
|  |  | OTHER_NAME | VARCHAR(200) | Y | 상대 명칭 | 상대 명칭 |
|  |  | OTHER_LABEL | VARCHAR(200) | Y | 상대 표시 글자 | 상대 표시 글자 |
|  |  | OTHER_STRIKE_YN | CHAR(1) | N | 상대 상자 취소선 여부 | 상대 상자 취소선 여부 |
| 유량 문구의 상대 설비 | kip_sheet_flow_other | FLOW_OTHER_ID | BIGINT | N | 상대 설비 ID | (PK) |
|  |  | FLOW_ID | BIGINT | N | 유량 문구 ID | (부모 ID) |
|  |  | SEQ_NO | INT | N | 순서 | 순서 |
|  |  | PERMIT_NO | VARCHAR(30) | Y | 상대 관리번호 | 상대 관리번호 |
|  |  | ITEM_NO | VARCHAR(50) | Y | 상대 ItemNo | 상대 ItemNo |
| 공정도 점선 경로 | kip_sheet_dashed | DASHED_ID | BIGINT | N | 점선 항목 ID | (PK) |
|  |  | SHEET_ID | BIGINT | N | 시트 ID | (부모 ID) |
|  |  | GROUP_NO | INT | N | 점선 묶음 번호 | 점선 묶음 번호 |
|  |  | SEQ_NO | INT | N | 묶음 안 순서 | 묶음 안 순서 |
|  |  | ITEM_KIND | VARCHAR(10) | N | 항목 구분(range/block/text) | 항목 구분(range/block/text) |
|  |  | CELL_REF | VARCHAR(30) | N | 셀 위치 또는 범위 | 셀 위치 또는 범위 |
|  |  | PERMIT_NO | VARCHAR(30) | Y | 점선이 닿는 설비 번호 | 점선이 닿는 설비 번호 |
|  |  | NEAR_TEXT | VARCHAR(300) | Y | 점선 옆 글자 | 점선 옆 글자 |
|  |  | AMOUNT_YN | CHAR(1) | N | 옆 글자가 유량 문구인지 여부 | 옆 글자가 유량 문구인지 여부 |
|  |  | STRIKE_YN | CHAR(1) | N | 옆 글자 취소선 여부 | 옆 글자 취소선 여부 |
| 시트 열 너비 | kip_sheet_col | SHEET_COL_ID | BIGINT | N | 열 ID | (PK) |
|  |  | SHEET_ID | BIGINT | N | 시트 ID | (부모 ID) |
|  |  | COL_NO | INT | N | 열 번호(0부터) | 열 번호(0부터) |
|  |  | WIDTH_PX | INT | N | 너비(px) | 너비(px) |
| 시트 행 높이 | kip_sheet_row | SHEET_ROW_ID | BIGINT | N | 행 ID | (PK) |
|  |  | SHEET_ID | BIGINT | N | 시트 ID | (부모 ID) |
|  |  | ROW_NO | INT | N | 행 번호 | 행 번호 |
|  |  | HEIGHT_PX | INT | N | 높이(px) | 높이(px) |
| 시트 칸 모양 종류 | kip_sheet_style | SHEET_STYLE_ID | BIGINT | N | 모양 ID | (PK) |
|  |  | SHEET_ID | BIGINT | N | 시트 ID | (부모 ID) |
|  |  | STYLE_NO | INT | N | 시트 안 모양 번호 | 시트 안 모양 번호 |
|  |  | FILL_COLOR | VARCHAR(7) | Y | 채우기 색 | 채우기 색 |
|  |  | BORDER_MASK | INT | N | 테두리(왼1 위2 오른4 아래8) | 테두리(왼1 위2 오른4 아래8) |
|  |  | FONT_SIZE_PX | INT | N | 글자 크기(px) | 글자 크기(px) |
|  |  | BOLD_YN | CHAR(1) | N | 굵게 여부 | 굵게 여부 |
|  |  | ALIGN | VARCHAR(1) | Y | 정렬(c/r/l) | 정렬(c/r/l) |
|  |  | STRIKE_YN | CHAR(1) | N | 취소선 여부 | 취소선 여부 |
|  |  | FONT_COLOR | VARCHAR(7) | Y | 글자 색 | 글자 색 |
|  |  | SHRINK_YN | CHAR(1) | N | 셀에 맞춤 여부 | 셀에 맞춤 여부 |
| 시트 칸 묶음(테두리·채우기) | kip_sheet_cell_run | CELL_RUN_ID | BIGINT | N | 칸 묶음 ID | (PK) |
|  |  | SHEET_ID | BIGINT | N | 시트 ID | (부모 ID) |
|  |  | ROW_NO | INT | N | 행 번호 | 행 번호 |
|  |  | COL_FROM | INT | N | 시작 열 | 시작 열 |
|  |  | COL_TO | INT | N | 끝 열 | 끝 열 |
|  |  | STYLE_NO | INT | N | 모양 번호 | 모양 번호 |
| 시트 칸 글자 | kip_sheet_text | SHEET_TEXT_ID | BIGINT | N | 칸 글자 ID | (PK) |
|  |  | SHEET_ID | BIGINT | N | 시트 ID | (부모 ID) |
|  |  | ROW_NO | INT | N | 행 번호 | 행 번호 |
|  |  | COL_NO | INT | N | 열 번호 | 열 번호 |
|  |  | CELL_TEXT | VARCHAR(2000) | N | 글자 | 글자 |
|  |  | STYLE_NO | INT | N | 모양 번호 | 모양 번호 |
|  |  | COL_SPAN | INT | N | 가로 병합 칸 수 | 가로 병합 칸 수 |
|  |  | ROW_SPAN | INT | N | 세로 병합 칸 수 | 세로 병합 칸 수 |
| 시트 연결선(화살표) | kip_sheet_connector | CONNECTOR_ID | BIGINT | N | 연결선 ID | (PK) |
|  |  | SHEET_ID | BIGINT | N | 시트 ID | (부모 ID) |
|  |  | SEQ_NO | INT | N | 엑셀 안 순서 | 엑셀 안 순서 |
|  |  | FROM_COL | INT | N | 시작 열 | 시작 열 |
|  |  | FROM_COL_OFF | INT | N | 시작 열 안 위치(px) | 시작 열 안 위치(px) |
|  |  | FROM_ROW | INT | N | 시작 행 | 시작 행 |
|  |  | FROM_ROW_OFF | INT | N | 시작 행 안 위치(px) | 시작 행 안 위치(px) |
|  |  | TO_COL | INT | N | 끝 열 | 끝 열 |
|  |  | TO_COL_OFF | INT | N | 끝 열 안 위치(px) | 끝 열 안 위치(px) |
|  |  | TO_ROW | INT | N | 끝 행 | 끝 행 |
|  |  | TO_ROW_OFF | INT | N | 끝 행 안 위치(px) | 끝 행 안 위치(px) |
|  |  | ARROW_START_YN | CHAR(1) | N | 시작 쪽 화살촉 여부 | 시작 쪽 화살촉 여부 |
|  |  | ARROW_END_YN | CHAR(1) | N | 끝 쪽 화살촉 여부 | 끝 쪽 화살촉 여부 |
|  |  | DASHED_YN | CHAR(1) | N | 점선 여부 | 점선 여부 |
|  |  | FLIP_H_YN | CHAR(1) | N | 좌우 뒤집힘 여부 | 좌우 뒤집힘 여부 |
|  |  | FLIP_V_YN | CHAR(1) | N | 상하 뒤집힘 여부 | 상하 뒤집힘 여부 |
|  |  | BENT_YN | CHAR(1) | N | 꺾인 선 여부 | 꺾인 선 여부 |
|  |  | ARC_YN | CHAR(1) | N | 교차 구간 반원(원호 도형) 여부 | 교차 구간 반원 여부 |
| 시트 유입원·유출처 상자 자리 | kip_sheet_ref_box | REF_BOX_ID | BIGINT | N | 상자 자리 ID | (PK) |
|  |  | SHEET_ID | BIGINT | N | 시트 ID | (부모 ID) |
|  |  | SIDE | VARCHAR(10) | N | 쪽(left/final 등) | 쪽(left/final 등) |
|  |  | COL_NO | INT | N | 열 번호 | 열 번호 |
|  |  | ROW_FROM | INT | N | 시작 행 | 시작 행 |
|  |  | ROW_TO | INT | N | 끝 행 | 끝 행 |
| 설비 마스터 엑셀 불러오기 기록 | kip_master_import | MASTER_IMPORT_ID | BIGINT | N | 불러오기 ID | (PK) |
|  |  | FILE_NAME | VARCHAR(200) | N | 엑셀 파일 이름 | 엑셀 파일 이름 |
|  |  | SHEET_NAME | VARCHAR(100) | N | 시트 이름 | 시트 이름 |
|  |  | IMPORTED_AT | DATETIME | N | 읽은 일시 | 읽은 일시 |
|  |  | ROW_COUNT | INT | N | 설비 건수 | 설비 건수 |
| 설비 마스터 | kip_master_equipment | MASTER_EQUIPMENT_ID | BIGINT | N | 설비 마스터 ID | (PK) |
|  |  | MASTER_IMPORT_ID | BIGINT | N | 불러오기 ID | (부모 ID) |
|  |  | SORT_NO | INT | N | 엑셀 행 순서 | 엑셀 행 순서 |
|  |  | PERMIT_NO | VARCHAR(30) | N | 인허가 관리번호 | 인허가 관리번호 |
|  |  | ITEM_NO | VARCHAR(50) | Y | 사업장 ItemNo. | 사업장 ItemNo. |
|  |  | MID_CLASS_NO | VARCHAR(20) | Y | 중분류번호 | 중분류번호 |
|  |  | MAIN_CLASS_NO | VARCHAR(20) | Y | 대분류번호 | 대분류번호 |
|  |  | PROCESS_CLASS | VARCHAR(50) | Y | 공정분류 | 공정분류 |
|  |  | FACILITY_NAME | VARCHAR(200) | Y | 시설명 | 시설명 |
|  |  | PERMIT_NAME | VARCHAR(200) | Y | 인허가 명칭 | 인허가 명칭 |
|  |  | PERMIT_MAIN_CLASS | VARCHAR(50) | Y | 인허가 대분류 | 인허가 대분류 |
|  |  | WATER | VARCHAR(20) | Y | 수질 | 수질 |
|  |  | NONPOINT | VARCHAR(20) | Y | 비점 | 비점 |
|  |  | AIR | VARCHAR(20) | Y | 대기 | 대기 |
|  |  | NOISE | VARCHAR(20) | Y | 소음진동 | 소음진동 |
|  |  | SOIL | VARCHAR(20) | Y | 토양 | 토양 |
|  |  | WASTE | VARCHAR(20) | Y | 폐기물 | 폐기물 |
|  |  | LOG_TARGET | VARCHAR(20) | Y | 일지작성대상 | 일지작성대상 |
|  |  | RECORD_TARGET1 | VARCHAR(50) | Y | 기록보존대상1 | 기록보존대상1 |
|  |  | COLLECT_METHOD1 | VARCHAR(100) | Y | 수집방법1 | 수집방법1 |
|  |  | RECORD_TARGET2 | VARCHAR(50) | Y | 기록보존대상2 | 기록보존대상2 |
|  |  | COLLECT_METHOD2 | VARCHAR(100) | Y | 수집방법2 | 수집방법2 |
|  |  | RECORD_TARGET3 | VARCHAR(50) | Y | 기록보존대상3 | 기록보존대상3 |
|  |  | COLLECT_METHOD3 | VARCHAR(100) | Y | 수집방법3 | 수집방법3 |
|  |  | CAPACITY | VARCHAR(50) | Y | 용량 | 용량 |
|  |  | CAPACITY_UNIT | VARCHAR(30) | Y | 용량단위 | 용량단위 |
|  |  | QUANTITY | VARCHAR(20) | Y | 수량 | 수량 |
|  |  | OPER_TEMP | VARCHAR(50) | Y | 운전온도(℃) | 운전온도(℃) |
|  |  | OPER_PRESSURE | VARCHAR(50) | Y | 운전압력(kPa) | 운전압력(kPa) |
|  |  | DAILY_HOURS | VARCHAR(20) | Y | 일일 가동시간(시간/일) | 일일 가동시간(시간/일) |
|  |  | YEARLY_DAYS | VARCHAR(20) | Y | 연간 가동일수(일/년) | 연간 가동일수(일/년) |
|  |  | PURPOSE | VARCHAR(300) | Y | 용도 | 용도 |
|  |  | WASTE_KIND | VARCHAR(100) | Y | 폐기물종류 | 폐기물종류 |
|  |  | WASTE_AMOUNT | VARCHAR(50) | Y | 폐기물량 (톤/일) | 폐기물량 (톤/일) |
|  |  | WASTE_DEST | VARCHAR(200) | Y | 폐기물 이동처 | 폐기물 이동처 |
|  |  | WW_KIND | VARCHAR(100) | Y | 폐수 종류 | 폐수 종류 |
|  |  | WW_AMOUNT | VARCHAR(50) | Y | 폐수량 (톤/일) | 폐수량 (톤/일) |
|  |  | WW_DEST | VARCHAR(200) | Y | 폐수 이동처 | 폐수 이동처 |
|  |  | PID_NO | VARCHAR(100) | Y | P&ID No. | P&ID No. |
|  |  | CLOSED | VARCHAR(20) | Y | 폐쇄여부 | 폐쇄여부 |
|  |  | EXISTS_ON_PAPER | VARCHAR(20) | Y | 서류상 현존 | 서류상 현존 |
| 변경 요청 | kip_change_request | REQUEST_ID | BIGINT | N | 변경 요청 ID | (PK) |
|  |  | REQUEST_UID | VARCHAR(40) | N | 화면에서 만든 고유 번호 | 화면에서 만든 고유 번호 |
|  |  | TITLE | VARCHAR(200) | N | 제목 | 제목 |
|  |  | STATUS | VARCHAR(20) | N | 상태(draft/scenario/confirmed) | 상태(draft/scenario/confirmed) |
|  |  | AUTO_RATIO_YN | CHAR(1) | N | 비율별 분배 사용 여부 | 비율별 분배 사용 여부 |
|  |  | AUTO_ASKED_YN | CHAR(1) | N | 비율별 분배 동의 여부 | 비율별 분배 동의 여부 |
|  |  | CONFIRMED_AT | DATETIME | Y | 확정 일시 | 확정 일시 |
|  |  | CONFIRMED_BY | VARCHAR(50) | Y | 확정한 사용자 로그인 ID | 확정한 사용자 로그인 ID |
|  |  | VERSION_NO | BIGINT | N | 저장 횟수(동시 수정 덮어쓰기 방지) | 저장 횟수(동시 수정 덮어쓰기 방지) |
|  |  | SCENARIO_NO | INT | Y | 시나리오 번호(임시저장한 시나리오에만) | 시나리오 번호(서버가 1부터 차례로 매긴다) |
|  |  | SOURCE_UID | VARCHAR(40) | Y | 어느 요청에서 나왔는지(REQUEST_UID) | 임시저장이면 작업하던 요청, 불러온 작업본이면 불러온 시나리오. `correction` 이면 원본 정정 요청 |
| 변경 요청의 신규 설비 | kip_request_equipment | REQUEST_EQUIPMENT_ID | BIGINT | N | 신규 설비 ID | (PK) |
|  |  | REQUEST_ID | BIGINT | N | 변경 요청 ID | (부모 ID) |
|  |  | SEQ_NO | INT | N | 순서 | 순서 |
|  |  | PERMIT_NO | VARCHAR(30) | Y | 인허가 관리번호 | 인허가 관리번호 |
|  |  | FACILITY_NAME | VARCHAR(200) | Y | 시설명 | 시설명 |
|  |  | PERMIT_NAME | VARCHAR(200) | Y | 인허가 명칭 | 인허가 명칭 |
|  |  | ITEM_NO | VARCHAR(50) | Y | ItemNo(???? = 인허가 전) | ItemNo(???? = 인허가 전) |
|  |  | CAPACITY | VARCHAR(50) | Y | 용량 | 용량 |
|  |  | COUNT_TEXT | VARCHAR(20) | Y | 수량 | 수량 |
|  |  | INFLOW_LIMIT | DECIMAL(18,6) | Y | 유입 한도(톤/일) | 유입 한도(톤/일) |
|  |  | SHEET_NAME | VARCHAR(100) | Y | 시트 이름 | 시트 이름 |
|  |  | PLACE_FILE | VARCHAR(200) | Y | 넣은 자리 파일 | 넣은 자리 파일 |
|  |  | PLACE_SHEET | VARCHAR(100) | Y | 넣은 자리 시트 | 넣은 자리 시트 |
|  |  | PLACE_AFTER | VARCHAR(30) | Y | 넣은 자리(이 설비 다음) | 넣은 자리(이 설비 다음) |
|  |  | PLACE_ZONE | VARCHAR(10) | Y | 넣은 자리 구역 | 넣은 자리 구역 |
|  |  | BOX_COLOR | VARCHAR(20) | Y | 상자 색 | 상자 색 |
|  |  | EXTRA_KIND1 | VARCHAR(20) | Y | 추가 발생물질 1 | 추가 발생물질 1 |
|  |  | EXTRA_KIND2 | VARCHAR(20) | Y | 추가 발생물질 2 | 추가 발생물질 2 |
|  |  | WW_CODE | VARCHAR(30) | Y | 폐수 번호 | 폐수 번호 |
|  |  | WASTE_CODE | VARCHAR(30) | Y | 폐기물 번호 | 폐기물 번호 |
|  |  | NOISE_CODE | VARCHAR(30) | Y | 소음진동 번호 | 소음진동 번호 |
|  |  | AIR_CODE | VARCHAR(30) | Y | 대기 번호 | 대기 번호 |
|  |  | WW_YN | CHAR(1) | N | 폐수 배출 여부 | Y: 폐수 칸을 그린다, N: 폐수를 배출하지 않는 설비. 기본 Y |
|  |  | WAITING_YN | CHAR(1) | N | 배치 대기 여부 | 배치 대기 여부 (Y: 엑셀로 올렸지만 아직 시트에 놓지 않음) |
| 변경 요청의 신규 배관 | kip_request_pipe | REQUEST_PIPE_ID | BIGINT | N | 신규 배관 ID | (PK) |
|  |  | REQUEST_ID | BIGINT | N | 변경 요청 ID | (부모 ID) |
|  |  | SEQ_NO | INT | N | 순서 | 순서 |
|  |  | PIPE_UID | VARCHAR(40) | N | 배관 고유 번호 | 배관 고유 번호 |
|  |  | FROM_PERMIT_NO | VARCHAR(30) | Y | 출발 설비(비면 외부 유입) | 출발 설비(비면 외부 유입) |
|  |  | TO_PERMIT_NO | VARCHAR(30) | Y | 도착 설비(비면 외부 배출) | 도착 설비(비면 외부 배출) |
|  |  | FROM_LABEL | VARCHAR(200) | Y | 출발 쪽 표시 글자 | 출발 쪽 표시 글자 |
|  |  | TO_LABEL | VARCHAR(200) | Y | 도착 쪽 표시 글자 | 도착 쪽 표시 글자 |
|  |  | MATERIAL | VARCHAR(100) | Y | 물질명 | 물질명 |
|  |  | AMOUNT | DECIMAL(18,6) | Y | 유량 | 유량 |
|  |  | VIA_TEXT | VARCHAR(100) | Y | 경유 표시 | 경유 표시 |
|  |  | LABEL_CELL | VARCHAR(150) | Y | 문구를 적을 자리(시트!셀) | 이미 그려진 화살표 옆에 유량 문구만 적는 새 연결. 비면 유입원·유출처 상자로 그림 |
|  |  | BOX_EQUIPMENT_NO | VARCHAR(30) | Y | 상자를 놓은 설비 | 상자를 놓은 설비 |
|  |  | BOX_SIDE | VARCHAR(5) | Y | 상자 쪽(in/out) | 상자 쪽(in/out) |
|  |  | BOX_ROW | INT | Y | 상자 행 | 상자 행 |
|  |  | BOX_LANE | VARCHAR(20) | Y | 상자 칸 | 상자 칸 |
|  |  | BOX_TEXT_SHEET | VARCHAR(100) | Y | 상자 글자 시트명 | 상자 글자 시트명 |
|  |  | BOX_TEXT_ITEM_NO | VARCHAR(100) | Y | 상자 글자 인허가 번호 | 상자 글자 인허가 번호 |
|  |  | BOX_TEXT_PURPOSE | VARCHAR(200) | Y | 상자 글자 설비 목적 | 상자 글자 설비 목적 |
|  |  | WAITING_YN | CHAR(1) | N | 배치 대기 여부 | 배치 대기 여부 (Y: 엑셀로 올렸지만 아직 시트에 놓지 않음) |
| 신규 배관이 대체하는 기존 배관 | kip_request_pipe_replace | PIPE_REPLACE_ID | BIGINT | N | 대체 ID | (PK) |
|  |  | REQUEST_PIPE_ID | BIGINT | N | 신규 배관 ID | (부모 ID) |
|  |  | TARGET_PIPE_KEY | VARCHAR(150) | N | 기존 배관 열쇠 | 기존 배관 열쇠 |
|  |  | AMOUNT | DECIMAL(18,6) | Y | 옮기는 양(NULL = 전량) | 옮기는 양(NULL = 전량) |
|  |  | TO_STANDBY_YN | CHAR(1) | N | (필요시)로 바꿈 여부 | (필요시)로 바꿈 여부 |
| 변경 요청의 기존 배관 설정 | kip_request_pipe_setting | PIPE_SETTING_ID | BIGINT | N | 배관 설정 ID | (PK) |
|  |  | REQUEST_ID | BIGINT | N | 변경 요청 ID | (부모 ID) |
|  |  | PIPE_KEY | VARCHAR(150) | N | 배관 열쇠 | 배관 열쇠 |
|  |  | FIXED_AMOUNT | DECIMAL(18,6) | Y | 고정 유량 | 고정 유량 |
|  |  | STANDBY_YN | CHAR(1) | Y | (필요시) 표기 변경(NULL = 안 바꿈) | (필요시) 표기 변경(NULL = 안 바꿈) |
| 변경 요청의 기존 설비 설정 | kip_request_equipment_setting | EQUIPMENT_SETTING_ID | BIGINT | N | 설비 설정 ID | (PK) |
|  |  | REQUEST_ID | BIGINT | N | 변경 요청 ID | (부모 ID) |
|  |  | PERMIT_NO | VARCHAR(30) | N | 설비 번호 | 설비 번호 |
|  |  | KEEP_IN_YN | CHAR(1) | N | 총유입 유지 여부 | 총유입 유지 여부 |
|  |  | KEEP_OUT_YN | CHAR(1) | N | 총유출 유지 여부 | 총유출 유지 여부 |
|  |  | EDIT_NAME | VARCHAR(200) | Y | 고친 시설명 | 고친 시설명 |
|  |  | EDIT_ITEM_NO | VARCHAR(50) | Y | 고친 ItemNo | 고친 ItemNo |
|  |  | EDIT_CAPACITY | VARCHAR(50) | Y | 고친 용량 | 고친 용량 |
|  |  | EDIT_COUNT | VARCHAR(20) | Y | 고친 수량 | 고친 수량 |
|  |  | EDIT_WW_CODE | VARCHAR(30) | Y | 고친 폐수 배출 번호 | 설비 정보 창의 발생물질 번호(기존 설비) |
|  |  | EDIT_WASTE_CODE | VARCHAR(30) | Y | 고친 폐기물 배출 번호 | 설비 정보 창의 발생물질 번호(기존 설비) |
|  |  | EDIT_NOISE_CODE | VARCHAR(30) | Y | 고친 소음진동 배출 번호 | 설비 정보 창의 발생물질 번호(기존 설비) |
|  |  | EDIT_AIR_CODE | VARCHAR(30) | Y | 고친 대기 배출 번호 | 설비 정보 창의 발생물질 번호(기존 설비) |
|  |  | MOVE_FILE | VARCHAR(200) | Y | 옮긴 자리 파일 | 설비 정보 창의 위치 이동(기존 설비). 비면 원래 자리 |
|  |  | MOVE_SHEET | VARCHAR(100) | Y | 옮긴 자리 시트 | 설비 정보 창의 위치 이동(기존 설비). 비면 원래 자리 |
|  |  | MOVE_AFTER | VARCHAR(30) | Y | 옮긴 자리(이 설비 다음) | 설비 정보 창의 위치 이동(기존 설비). 비면 원래 자리 |
|  |  | MOVE_ZONE | VARCHAR(10) | Y | 옮긴 자리 구역 | 설비 정보 창의 위치 이동(기존 설비). 비면 원래 자리 |
|  |  | NO_BALANCE_YN | CHAR(1) | N | 물질수지 미계산 시설 지정 | Y: 지정, C: 지정 해제, N: 변경 없음(기본) |
|  |  | CLOSE_YN | CHAR(1) | N | 설비 폐쇄 요청 여부 | 기본 N |
| 변경 요청 확정 결과(배관) | kip_request_result_row | RESULT_ROW_ID | BIGINT | N | 결과 행 ID | (PK) |
|  |  | REQUEST_ID | BIGINT | N | 변경 요청 ID | (부모 ID) |
|  |  | SEQ_NO | INT | N | 순서 | 순서 |
|  |  | PIPE_KEY | VARCHAR(150) | N | 배관 열쇠 | 배관 열쇠 |
|  |  | PIPE_NAME | VARCHAR(500) | N | 배관 이름 | 배관 이름 |
|  |  | OLD_AMOUNT | DECIMAL(18,6) | Y | 바꾸기 전 유량 | 바꾸기 전 유량 |
|  |  | NEW_AMOUNT | DECIMAL(18,6) | Y | 바꾼 뒤 유량 | 바꾼 뒤 유량 |
|  |  | DIFF_AMOUNT | DECIMAL(18,6) | Y | 차이 | 차이 |
|  |  | RULE_TEXT | VARCHAR(500) | Y | 적용한 규칙 | 적용한 규칙 |
| 변경 요청 확정 결과(확인 항목) | kip_request_result_check | RESULT_CHECK_ID | BIGINT | N | 확인 항목 ID | (PK) |
|  |  | REQUEST_ID | BIGINT | N | 변경 요청 ID | (부모 ID) |
|  |  | SEQ_NO | INT | N | 순서 | 순서 |
|  |  | CHECK_TEXT | VARCHAR(1000) | N | 확인 항목 글자 | 확인 항목 글자 |
| 변경 요청의 공정도 메모 | kip_request_memo | REQUEST_MEMO_ID | BIGINT | N | 메모 ID | (PK) |
|  |  | REQUEST_ID | BIGINT | N | 변경 요청 ID | (부모 ID) |
|  |  | SEQ_NO | INT | N | 순서 | 순서 |
|  |  | MEMO_UID | VARCHAR(40) | N | 메모 고유값 | (화면 내부 값) |
|  |  | FILE_NAME | VARCHAR(255) | N | 공정도 파일 이름 | 메모를 적은 공정 |
|  |  | SHEET_NAME | VARCHAR(100) | N | 시트 이름 | 메모를 적은 시트 |
|  |  | CELL_REF | VARCHAR(10) | N | 글자를 적는 칸 | 적을 칸 |
|  |  | MEMO_TEXT | VARCHAR(500) | N | 메모 글자 | 글자 |
|  |  | PERMIT_NO | VARCHAR(30) | Y | 폐쇄 메모일 때 그 설비의 인허가 관리번호 | 설비 폐쇄 때 적은 메모 |
| 시나리오에서 고른 설비 | kip_request_scope_equipment | SCOPE_EQUIPMENT_ID | BIGINT | N | 선택 설비 ID | (PK) |
|  |  | REQUEST_ID | BIGINT | N | 변경 요청 ID | (부모 ID) |
|  |  | SEQ_NO | INT | N | 순서 | 순서 |
|  |  | PERMIT_NO | VARCHAR(30) | N | 설비 번호 | 설비 번호 |
| 시나리오·확정 이력의 댓글 | kip_request_comment | COMMENT_ID | BIGINT | N | 댓글 ID | (PK) |
|  |  | REQUEST_ID | BIGINT | N | 변경 요청 ID | (부모 ID) |
|  |  | COMMENT_TEXT | VARCHAR(1000) | N | 댓글 내용 | 댓글 내용 |
| 확정 설계의 배관 유량 | kip_design_pipe_amount | DESIGN_AMOUNT_ID | BIGINT | N | 확정 유량 ID | (PK) |
|  |  | PIPE_KEY | VARCHAR(150) | N | 배관 열쇠 | 배관 열쇠 |
|  |  | AMOUNT | DECIMAL(18,6) | Y | 확정 유량 | 확정 유량 |
|  |  | STANDBY_YN | CHAR(1) | Y | (필요시) 표기(NULL = 원본대로) | (필요시) 표기(NULL = 원본대로) |
|  |  | REQUEST_ID | BIGINT | Y | 마지막으로 바꾼 변경 요청 ID | 마지막으로 바꾼 변경 요청 ID |
| 확정 설계의 신규 배관 | kip_design_pipe | DESIGN_PIPE_ID | BIGINT | N | 확정 배관 ID | (PK) |
|  |  | PIPE_KEY | VARCHAR(150) | N | 배관 열쇠 | 배관 열쇠 |
|  |  | REQUEST_ID | BIGINT | N | 확정한 변경 요청 ID | (부모 ID) |
|  |  | FROM_PERMIT_NO | VARCHAR(30) | Y | 출발 설비(비면 외부 유입) | 출발 설비(비면 외부 유입) |
|  |  | TO_PERMIT_NO | VARCHAR(30) | Y | 도착 설비(비면 외부 배출) | 도착 설비(비면 외부 배출) |
|  |  | FROM_LABEL | VARCHAR(200) | Y | 출발 쪽 표시 글자 | 출발 쪽 표시 글자 |
|  |  | TO_LABEL | VARCHAR(200) | Y | 도착 쪽 표시 글자 | 도착 쪽 표시 글자 |
|  |  | MATERIAL | VARCHAR(100) | Y | 물질명 | 물질명 |
|  |  | AMOUNT | DECIMAL(18,6) | Y | 유량 | 유량 |
|  |  | VIA_TEXT | VARCHAR(100) | Y | 경유 표시 | 경유 표시 |
|  |  | LABEL_CELL | VARCHAR(150) | Y | 문구를 적을 자리(시트!셀) | 이미 그려진 화살표 옆에 유량 문구만 적는 새 연결. 비면 유입원·유출처 상자로 그림 |
|  |  | BOX_EQUIPMENT_NO | VARCHAR(30) | Y | 상자를 놓은 설비 | 상자를 놓은 설비 |
|  |  | BOX_SIDE | VARCHAR(5) | Y | 상자 쪽(in/out) | 상자 쪽(in/out) |
|  |  | BOX_ROW | INT | Y | 상자 행 | 상자 행 |
|  |  | BOX_LANE | VARCHAR(20) | Y | 상자 칸 | 상자 칸 |
|  |  | BOX_TEXT_SHEET | VARCHAR(100) | Y | 상자 글자 시트명 | 상자 글자 시트명 |
|  |  | BOX_TEXT_ITEM_NO | VARCHAR(100) | Y | 상자 글자 인허가 번호 | 상자 글자 인허가 번호 |
|  |  | BOX_TEXT_PURPOSE | VARCHAR(200) | Y | 상자 글자 설비 목적 | 상자 글자 설비 목적 |
| 확정 설계의 신규 설비 | kip_design_equipment | DESIGN_EQUIPMENT_ID | BIGINT | N | 확정 설비 ID | (PK) |
|  |  | REQUEST_ID | BIGINT | N | 확정한 변경 요청 ID | (부모 ID) |
|  |  | PERMIT_NO | VARCHAR(30) | N | 인허가 관리번호 | 인허가 관리번호 |
|  |  | FACILITY_NAME | VARCHAR(200) | Y | 시설명 | 시설명 |
|  |  | PERMIT_NAME | VARCHAR(200) | Y | 인허가 명칭 | 인허가 명칭 |
|  |  | ITEM_NO | VARCHAR(50) | Y | ItemNo(???? = 인허가 전) | ItemNo(???? = 인허가 전) |
|  |  | CAPACITY | VARCHAR(50) | Y | 용량 | 용량 |
|  |  | COUNT_TEXT | VARCHAR(20) | Y | 수량 | 수량 |
|  |  | INFLOW_LIMIT | DECIMAL(18,6) | Y | 유입 한도(톤/일) | 유입 한도(톤/일) |
|  |  | SHEET_NAME | VARCHAR(100) | Y | 시트 이름 | 시트 이름 |
|  |  | PLACE_FILE | VARCHAR(200) | Y | 넣은 자리 파일 | 넣은 자리 파일 |
|  |  | PLACE_SHEET | VARCHAR(100) | Y | 넣은 자리 시트 | 넣은 자리 시트 |
|  |  | PLACE_AFTER | VARCHAR(30) | Y | 넣은 자리(이 설비 다음) | 넣은 자리(이 설비 다음) |
|  |  | PLACE_ZONE | VARCHAR(10) | Y | 넣은 자리 구역 | 넣은 자리 구역 |
|  |  | BOX_COLOR | VARCHAR(20) | Y | 상자 색 | 상자 색 |
|  |  | EXTRA_KIND1 | VARCHAR(20) | Y | 추가 발생물질 1 | 추가 발생물질 1 |
|  |  | EXTRA_KIND2 | VARCHAR(20) | Y | 추가 발생물질 2 | 추가 발생물질 2 |
|  |  | WW_CODE | VARCHAR(30) | Y | 폐수 번호 | 폐수 번호 |
|  |  | WASTE_CODE | VARCHAR(30) | Y | 폐기물 번호 | 폐기물 번호 |
|  |  | NOISE_CODE | VARCHAR(30) | Y | 소음진동 번호 | 소음진동 번호 |
|  |  | AIR_CODE | VARCHAR(30) | Y | 대기 번호 | 대기 번호 |
|  |  | WW_YN | CHAR(1) | N | 폐수 배출 여부 | Y: 폐수 칸을 그린다, N: 폐수를 배출하지 않는 설비. 기본 Y |
| 확정 설계의 설비 정보 수정 | kip_design_equipment_edit | DESIGN_EDIT_ID | BIGINT | N | 설비 수정 ID | (PK) |
|  |  | PERMIT_NO | VARCHAR(30) | N | 설비 번호 | 설비 번호 |
|  |  | EDIT_NAME | VARCHAR(200) | Y | 고친 시설명 | 고친 시설명 |
|  |  | EDIT_ITEM_NO | VARCHAR(50) | Y | 고친 ItemNo | 고친 ItemNo |
|  |  | EDIT_CAPACITY | VARCHAR(50) | Y | 고친 용량 | 고친 용량 |
|  |  | EDIT_COUNT | VARCHAR(20) | Y | 고친 수량 | 고친 수량 |
|  |  | EDIT_WW_CODE | VARCHAR(30) | Y | 고친 폐수 배출 번호 | 설비 정보 창의 발생물질 번호(기존 설비) |
|  |  | EDIT_WASTE_CODE | VARCHAR(30) | Y | 고친 폐기물 배출 번호 | 설비 정보 창의 발생물질 번호(기존 설비) |
|  |  | EDIT_NOISE_CODE | VARCHAR(30) | Y | 고친 소음진동 배출 번호 | 설비 정보 창의 발생물질 번호(기존 설비) |
|  |  | EDIT_AIR_CODE | VARCHAR(30) | Y | 고친 대기 배출 번호 | 설비 정보 창의 발생물질 번호(기존 설비) |
|  |  | MOVE_FILE | VARCHAR(200) | Y | 옮긴 자리 파일 | 설비 정보 창의 위치 이동(기존 설비). 비면 원래 자리 |
|  |  | MOVE_SHEET | VARCHAR(100) | Y | 옮긴 자리 시트 | 설비 정보 창의 위치 이동(기존 설비). 비면 원래 자리 |
|  |  | MOVE_AFTER | VARCHAR(30) | Y | 옮긴 자리(이 설비 다음) | 설비 정보 창의 위치 이동(기존 설비). 비면 원래 자리 |
|  |  | MOVE_ZONE | VARCHAR(10) | Y | 옮긴 자리 구역 | 설비 정보 창의 위치 이동(기존 설비). 비면 원래 자리 |
|  |  | REQUEST_ID | BIGINT | Y | 마지막으로 바꾼 변경 요청 ID | 마지막으로 바꾼 변경 요청 ID |
|  |  | NO_BALANCE_YN | CHAR(1) | N | 물질수지 미계산 시설 여부(확정) | 기본 N |
|  |  | CLOSED_YN | CHAR(1) | N | 폐쇄된 설비 여부(확정) | 기본 N |

## API 목록

| 메서드 | 경로 | 설명 | 권한 |
|---|---|---|---|
| GET | `/kip-api/sync` | 판 번호(마스터·공정도·확정 설계·변경 요청별)와 내 권한 | 로그인 |
| GET | `/kip-api/master` | 설비 마스터 전체 | 로그인 |
| POST | `/kip-api/master` | 마스터 엑셀 불러오기(전체 교체) | ADMIN, MANAGER |
| GET | `/kip-api/flowsheets` | 공정도 원본 전체(배치 제외) | 로그인 |
| GET | `/kip-api/flowsheets/files/{fileId}/layouts` | 파일 한 개의 시트 배치 | 로그인 |
| POST | `/kip-api/flowsheets/files` | ① 공정도 엑셀 올리기 시작 | ADMIN, MANAGER |
| POST | `/kip-api/flowsheets/files/{fileId}/sheets` | ② 시트 한 장 저장 | ADMIN, MANAGER |
| POST | `/kip-api/flowsheets/files/{fileId}/original-chunks?index=&total=` | ③ 원본 엑셀 조각(4MB) 올리기. 마지막 조각에서 완성 | ADMIN, MANAGER |
| GET | `/kip-api/flowsheets/files/{fileId}/original` | 원본 엑셀 내려받기(파일 그대로 응답) | 로그인 |
| GET | `/kip-api/changes` | 변경 요청 전체와 확정 설계 | 로그인 |
| PUT | `/kip-api/changes/requests/{requestUid}` | 작성 중인 변경 요청 저장 | ADMIN, MANAGER, USER |
| POST | `/kip-api/changes/requests/{requestUid}/confirm` | 변경 요청 확정 | ADMIN, MANAGER, USER |
| DELETE | `/kip-api/changes/requests/{requestUid}` | 작성 중인 변경 요청 삭제 | ADMIN |
| POST | `/kip-api/changes/requests/{requestUid}/delete-confirmed` | 확정된 변경 요청 삭제. 화면이 나머지 확정 요청만으로 다시 만든 확정 설계를 함께 보내고, 서버는 확정 설계가 줄어들기만 했는지 확인한다. 다른 확정 요청의 결과가 달라지면 400, 판 번호가 다르면 409 | ADMIN |

응답은 모두 core 의 `ApiResponse<T>` 다. 원본 엑셀 내려받기 한 곳만 파일 그 자체를 돌려준다.

## 메뉴 등록 요청 정보

| 메뉴 코드 | 메뉴명 | 상위 | URL | 정렬 |
|---|---|---|---|---|
| `KIP_MGMT` | 통합공정도 물질수지 관리 | (최상위, 맨 아래) | 없음(그룹) | 80 |
| `KIP_SHEET` | 시트 카드 | `KIP_MGMT` | `/kip/index.html?tab=cards` | 1 |
| `KIP_CHANGES` | 설비 변경 | `KIP_MGMT` | `/kip/index.html?tab=changes` | 2 |
| `KIP_SCENARIO` | 시나리오 생성 | `KIP_MGMT` | `/kip/index.html?tab=scenario` | 3 |
| `KIP_HISTORY` | 이력관리 | `KIP_MGMT` | `/kip/index.html?tab=history` | 4 |

- 메뉴 구성은 2026-12-30 사용자 요구로 화면 안의 탭과 같게 바꿨다(그 전 2026-12-10 구성: 시트 내용 / 시트 간 대조 / 변경 요청). 예전 구성으로 등록된 곳은 `03_menu.sql` 을 다시 실행하면 이름·주소가 예전 값 그대로인 것만 새 구성으로 바뀌고, `KIP_CHECK`(시트 간 대조)는 지우지 않고 감춘다.
- 플랫폼 화면 안에서는 옆 메뉴로 오가므로 화면 안의 탭 단추를 두지 않는다. `/kip/index.html` 만 따로 열었을 때는 탭 단추가 보인다.
- 처음 메뉴 구성은 2026-12-10 담당자 결정이다. `03_menu.sql` 이 `core_menu`, `core_role_menu` 에 넣는다(module-kims 의 `02_menu.sql` 과 같은 방식. 이미 있으면 넣지 않고, 지우는 문장은 없다).
- 네 메뉴는 같은 화면(`/kip/index.html`)을 탭만 달리해 연다. "설비 마스터"는 화면 위쪽 단추로 연다.
- 메뉴 노출은 우선 `ROLE_ADMIN` 만 넣었다. 권한 정리가 끝나지 않았기 때문이다. 다른 역할은 "접근 권한" 화면에서 체크해 추가한다.
- API Prefix: `/kip-api`

## 권한 코드 목록

core 에 권한 코드(`hasAuthority`) 체계가 아직 쓰이지 않아 다른 모듈(`module-common`)처럼 **역할**로 확인한다.
아래는 권한 코드 체계가 정리될 때 옮길 이름이다.

| 권한 코드(제안) | 내용 | 지금 적용한 역할 |
|---|---|---|
| `KIP_READ` | 조회, 엑셀 내려받기 | 로그인한 모든 사용자 |
| `KIP_WRITE` | 변경 요청 작성·확정 | ROLE_ADMIN, ROLE_MANAGER, ROLE_USER |
| `KIP_IMPORT` | 마스터·공정도 엑셀 불러오기(모든 사용자의 기준 데이터가 바뀐다) | ROLE_ADMIN, ROLE_MANAGER |
| `KIP_DELETE` | 변경 요청 삭제(작성 중·확정 모두) | ROLE_ADMIN |

역할 기준은 표준 프롬프트의 기본값(관리자 전체 / 일반 사용자 등록·조회 / 삭제는 관리자만)을 따랐다.
엑셀 불러오기를 ADMIN·MANAGER 로 좁힌 것은 구현하면서 정한 것이므로 담당자 확인이 필요하다.

## SQL 실행 순서

| 순서 | 파일 | 설명 |
|---|---|---|
| 1 | `01_schema.sql` | `kip_*` 테이블 32개. 여러 번 실행해도 된다. 나중에 더한 컬럼도 이 파일 끝에 있어, 예전 판을 실행한 DB 는 이 파일을 다시 실행하면 빠진 컬럼만 채워진다 |
| 2 | `02_seed_data.sql` | 넣는 데이터 없음(안내만 있다). 실행하지 않아도 된다 |
| 3 | `03_menu.sql` | 플랫폼 메뉴 4개(그룹 1 + 세부 3)와 관리자 노출. 여러 번 실행해도 된다 |

```bash
mysql -u platform_user --default-character-set=utf8mb4 platform_db < 01_schema.sql
```

초기 데이터는 배포 뒤 화면에서 넣는다(ADMIN 또는 MANAGER):

1. 설비 마스터 탭 → "마스터 엑셀 불러오기" → `전체 목록.xlsx`
2. 공정도 원본 탭 → "공정도 엑셀 불러오기" → 통합공정도 엑셀 15개(한 번에 여러 개 선택 가능)

## 나중에 넓힐 곳

### 기존 설비의 발생물질 수정 (2026-12-10 담당자: "그런 경우도 생길 수 있으니 수정의 여지는 남겨 둘 것")

지금은 원본 엑셀에 번호가 적힌 칸만, 종류(폐수·폐기물·소음진동·대기)마다 첫 칸 하나씩 번호를 고친다.
아래 세 경우는 아직 만들지 않았고, 필요해지면 이렇게 넓힌다.

| 경우 | 지금 | 넓힐 때 고칠 곳 |
|---|---|---|
| 번호 없는 발생물질에 번호 넣기 | 보기만 | 화면: `sheet-editor.js` `emissionsOf` 의 `x.field` 조건(번호가 있어야 함)을 풀고, 엑셀: `xlsx-writer.js` `textChanges` 에서 번호를 적을 칸(이름 칸 아래 또는 같은 칸 줄바꿈)을 정한다. 컬럼은 그대로 쓴다 |
| 같은 종류의 두 번째 칸 | 첫 칸만 | `EDIT_*_CODE` 가 종류마다 1개라 담을 수 없다. `kip_request_equipment_setting` · `kip_design_equipment_edit` 에 둘째 칸용 컬럼(예: `EDIT_WASTE_CODE2`)을 더하고 `emissionsOf` 에서 둘째 칸에 그 항목을 붙인다 |
| 기존 설비에 발생물질 넣기·빼기 | 신규 설비만 | 원본 시트의 상자 모양(칸 수)이 바뀌는 일이라 인허가 양식 수정에 해당한다. 담당자 결정 뒤, 신규 설비처럼 배출 여부(Y/N) 컬럼과 엑셀 칸 그리기·지우기를 더한다 |

컬럼을 더할 때는 `01_schema.sql` 의 CREATE TABLE 과 파일 끝 "나중에 더한 컬럼" 두 군데에 적는다(메타·JSON 컬럼은 쓰지 않는다).

## 운영 반영 시 필요한 설정

### 운영자가 넣을 두 줄 (이 브랜치에는 들어 있지 않다)

```groovy
// settings.gradle
include 'module-kip'

// app/build.gradle 의 dependencies
implementation project(':module-kip')
```

### 플랫폼 화면(app 의 index.html)에 추가 필요

플랫폼 화면은 모듈마다 정해 둔 주소(`/kims/`, `/safety/`, `/steam/`, `/cckb/`)로 시작하는 메뉴만 화면 안에 연다.
`/kip/` 도 같은 방식으로 `app/src/main/resources/static/index.html` 에 추가해야 메뉴를 눌렀을 때 화면이 열린다
(cckb 와 같은 7곳: 메뉴명 보관 변수, 유효 페이지 확인, 메뉴명 수집, 메뉴 그리기 2곳, 이동 처리, `navigateToKipPage` 함수).
이것이 없으면 메뉴는 보이지만 눌러도 화면이 열리지 않는다. 주소 `/kip/index.html` 을 직접 넣으면 열린다.

### 플랫폼 app 설정에 추가 필요

| 설정 키 | 기본값 | 설명 |
|---|---|---|
| `kip.upload-dir` | `${user.home}/kip-uploads` | 공정도 원본 엑셀 보관 폴더. 넣지 않아도 기본값으로 동작한다. **백업 대상에 넣어야 한다**(이 폴더가 없어지면 엑셀 내려받기가 안 된다. 엑셀을 다시 불러오면 복구된다) |

### 리버스 프록시

바꿀 것 없다. 원본 엑셀은 4MB 조각으로, 시트 데이터는 시트 한 장씩 보내므로 `client_max_body_size 10M` 안에 들어온다.

### 알아 둘 것

- **app 1대 전제**: 저장·확정 직렬화(`KipWriteGuard`)가 JVM 안 잠금이다. app 을 여러 대로 늘리면 DB 잠금으로 바꿔야 한다.
- **지움 표시 행이 쌓인다**: 공정도 엑셀을 다시 불러올 때마다 이전 파일의 행(15개 전부면 약 20만 행)이 `DELETED_YN='Y'` 로 남는다. 물리 삭제를 하지 않는 표준 때문이며, 정리가 필요하면 운영자가 따로 판단한다.
- **설비 마스터 열 고정**: 마스터 엑셀의 열 제목이 바뀌면 `kip_master_equipment` 에 컬럼을 추가(ALTER)하고 Entity·화면(`server.js` 의 `MASTER_FIELDS`)을 함께 고쳐야 한다. 모르는 열이 있으면 화면이 저장 전에 알려 준다.

## core 에 추가로 필요한 기능

| 항목 | 현재 상태 | 필요 사항 |
|---|---|---|
| `CurrentUserProvider` | core 에 없음 | 표준은 `com.company.core.security.CurrentUserProvider` 로 사용자 ID(BIGINT)를 얻도록 하지만 core 에 없다. 지금은 컨트롤러가 받은 `Authentication#getName()`(로그인 ID)을 서비스로 넘겨 `CREATED_BY` 등에 글자로 저장한다(2026-12-09 담당자 결정, module-safety 와 같은 방식). **core 에 `CurrentUserProvider` 추가 필요** — 추가되면 BIGINT 로 정리한다. |
| 화면 공개 경로 | 모듈이 `KipPageSecurityConfig` 로 직접 선언 | **표준은 SecurityConfig 생성을 금지**한다. core 를 고칠 수 없어 module-safety·module-kims 와 같은 예외로 뒀다(2026-12-09 담당자 결정). core `SecurityConfig` 의 공개 경로 목록에 `.requestMatchers("/kip/**").permitAll()` 한 줄이 들어가면 `module-kip/.../config/KipPageSecurityConfig.java` 를 지운다. 지금 그냥 지우면 화면이 401 로 뜨지 않는다. |
| 권한 코드 | 역할(`hasAnyRole`)로 확인 | core 권한 코드 체계가 정리되면 위 "권한 코드 목록"의 이름으로 옮긴다. |

## 자체 검수 체크리스트 결과

| 번호 | 검수 항목 | 결과 | 비고 |
|---|---|---|---|
| 1 | User/Auth/Role/Menu/Security 클래스 미생성 | 실패(예외) | `KipPageSecurityConfig` 1개. 화면 공개 경로용, 담당자 결정에 따른 예외 |
| 2 | SecurityConfig, JwtProvider, AuthController 미생성 | 실패(예외) | 위와 같음. JwtProvider·AuthController 는 없음 |
| 3 | application.yml, application.properties 미생성 | 통과 |  |
| 4 | Dockerfile, docker-compose.yml, Nginx 설정 미생성 | 통과 |  |
| 5 | SpringBootApplication main class 미생성 | 통과 |  |
| 6 | API URL /{모듈명}-api/** 규칙 준수 | 통과 | `/kip-api/sync, master, flowsheets, changes` |
| 7 | 금지 URL(/api, /admin, /auth 등) 미사용 | 통과 | 화면은 플랫폼의 기존 로그인 토큰만 읽는다 |
| 8 | Entity에 @Setter 없음 | 통과 |  |
| 9 | Entity에 @Data 없음 | 통과 |  |
| 10 | Service에서 entity.setXxx() 미사용 | 통과 | `item.setRequestId` 2곳은 Entity 가 아니라 요청 DTO |
| 11 | 모든 Entity 컬럼에 @Column(name="UPPER_SNAKE_CASE") | 통과 |  |
| 12 | 모든 업무 테이블에 공통 컬럼 포함 | 통과 | 사용자 컬럼은 BIGINT 가 아니라 VARCHAR(50) 로그인 ID (담당자 결정) |
| 13 | DELETED_YN 기반 소프트 삭제 | 통과 | 부모와 함께 지울 때는 Repository 의 일괄 UPDATE 로 지움 표시 |
| 14 | 모든 테이블·컬럼에 COMMENT 존재 | 통과 | 로컬 시험 DB 에서 COMMENT 없는 컬럼 0개 확인 |
| 15 | SQL에 DROP TABLE 없음 | 통과 |  |
| 16 | SQL에 TRUNCATE TABLE 없음 | 통과 |  |
| 17 | SQL에 무조건 DELETE 없음 | 통과 |  |
| 18 | SQL에 ALTER TABLE DROP COLUMN 없음 | 통과 |  |
| 19 | core 테이블(core_user 등)에 FK 미생성 | 통과 | FK 자체를 만들지 않았다(부모 ID 컬럼 + 인덱스). `03_menu.sql` 은 담당자 결정으로 `core_menu`·`core_role_menu` 에 행만 넣는다 |
| 20 | Controller 응답이 ApiResponse<T> | 통과(예외 1) | 원본 엑셀 내려받기만 파일 그대로 응답 |
| 21 | Entity 직접 반환 없음 | 통과 |  |
| 22 | RuntimeException/IllegalArgumentException 직접 throw 없음 | 통과 |  |
| 23 | ddl-auto 미의존, SQL DDL 제공 | 통과 |  |
| 24 | core 모듈 미수정 | 통과 |  |
| 25 | app 모듈 미수정 | 통과 | 등록 두 줄은 커밋하지 않았다 |
| 26 | README에 메뉴/권한 등록 정보 작성 | 통과 | 메뉴는 `03_menu.sql` 로 등록 |
| 27 | core 추가 필요 사항 README 명시 | 통과 |  |
| 28 | 메타(EAV) 테이블 없음 | 통과 |  |
| 29 | 입력 항목 1개 = 실제 컬럼 1개 (4-1 매핑표 대조) | 통과 | DDL·Entity·매핑표를 같은 정의에서 만들어 냈다. 달라진 3곳은 위에 적음 |
| 30 | 런타임 동적 SQL·런타임 DDL 없음 | 통과 |  |
| 31 | 등록/수정 메뉴마다 대응 업무 테이블 존재 | 통과 |  |
| 32 | 금지 식별자 없음 (table_name, column_name, attr_value, data_json, field1, tb_table) | 통과 |  |

- 실제 생성된 CREATE TABLE: 위 "생성 테이블 목록"의 29개
- 총 업무 테이블 수: 31
- 4-1 매핑표와 DDL 컬럼 일치 여부: 일치 (같은 정의에서 생성)
