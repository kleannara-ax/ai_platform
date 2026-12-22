package com.company.module.dailyreport.service;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.EntityNotFoundException;
import com.company.core.common.exception.ErrorCode;
import com.company.module.dailyreport.dto.*;
import com.company.module.dailyreport.entity.*;
import com.company.module.dailyreport.repository.*;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * 세부공장일보 핵심 비즈니스 로직
 * - 4개 표: 주요 생산 지표 현황 / 제지 재공품 및 야적현황 / 에너지 원단위 / 보일러 운영 현황
 * - 특이사항 + 이미지 첨부
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class DailyReportService {

    private final DailyReportRepository reportRepository;
    private final DailyReportTableRepository tableRepository;
    private final DailyReportCellRepository cellRepository;
    private final DailyReportRemarkRepository remarkRepository;
    private final DailyReportImageRepository imageRepository;
    private final CellOwnershipSyncService cellOwnershipSyncService;
    private final CellAuthRepository cellAuthRepository;
    private final DailyBatchJobRepository batchJobRepository;
    private final EntityManager entityManager;

    /** ★★ "저장" 버튼이 활성화되는 구간(2026-08, 시간대 방식으로 변경) — 이 구간
     *  [SAVE_WINDOW_START, SAVE_WINDOW_END) 안에서만 "저장" 버튼 + daily_batchjob을
     *  전혀 참조하지 않는 기존 흐름이 유지된다. 이 구간을 벗어난 나머지 모든
     *  시간(자정을 넘나드는 새벽 포함)은 "수정" 버튼 + daily_batchjob 재업로드
     *  요청 흐름이 활성화된다. */
    private static final java.time.LocalTime SAVE_WINDOW_START_TIME = java.time.LocalTime.of(5, 0, 0);
    /** ★★ 저장 구간 종료 시각(배타적, exclusive) — 08:09:59는 "저장", 08:10:00부터는 "수정"
     *  (2026-08 8:05→8:10으로 조정) */
    private static final java.time.LocalTime SAVE_WINDOW_END_TIME = java.time.LocalTime.of(8, 10, 0);

    /** ★★ 특이사항(사업부별 5행) 전용 가상 표 코드 — daily_report_cell_auth의
     *  TABLE_CODE로도 그대로 사용되어 셀과 동일한 방식으로 담당자를 배정한다. */
    public static final String SPECIAL_NOTE_TABLE_CODE = "TBL_SPECIAL_NOTE";

    /** ★★ 사고 통계 페이지(표5~8) 하단에 추가되는 특이사항 표 2종 전용 가상 표 코드
     *  (2026-09 신규) — TBL_SPECIAL_NOTE와 완전히 독립된 별도의 줄바꿈/글자수
     *  예산 및 CellAuth 담당자 배정을 갖는다. */
    public static final String SAFETY_AMOUNT_NOTE_TABLE_CODE = "TBL_SAFETY_AMOUNT_NOTE";
    public static final String SAFETY_TREND_NOTE_TABLE_CODE = "TBL_SAFETY_TREND_NOTE";

    /** 사업부 코드 → 한글 라벨, 화면에 표시할 고정 5행 순서 그대로 */
    public static final Map<String, String> SPECIAL_NOTE_CATEGORIES = new LinkedHashMap<>();
    static {
        SPECIAL_NOTE_CATEGORIES.put("PAPER", "제지");
        SPECIAL_NOTE_CATEGORIES.put("TISSUE", "화장지");
        SPECIAL_NOTE_CATEGORIES.put("PAD", "패드");
        SPECIAL_NOTE_CATEGORIES.put("SAFETY", "사고/안전사고");
        SPECIAL_NOTE_CATEGORIES.put("ETC", "기타");
    }

    /**
     * ★★ 2026-10 추가 — 특이사항 "사고/안전사고"(SAFETY) 행 안내 문구용
     * 사고통계 표5(발생건수)/표6(손실금액)의 "합계" 행(ROW_INDEX) / "당월 소계" 열
     * (COL_INDEX) 좌표. DefaultCellTemplate.addSafetyIncidentTable()의
     * SAFETY_INCIDENT_TOTAL_ROW(9)/SAFETY_INCIDENT_SUBTOTAL_COL(17)과 반드시
     * 동일해야 한다(값 자체를 공식으로 재계산하지 않고 이미 저장되어 있는
     * R10 셀 값을 그대로 읽어오는 방식이므로, 좌표가 어긋나면 엉뚱한 셀을 읽게 된다).
     */
    private static final int SAFETY_SUMMARY_ROW_INDEX = 9;
    private static final int SAFETY_SUMMARY_COL_INDEX = 17;

    /**
     * ★★ 2026-10 추가(안내 문구 PS/HL 세분화) — 사고통계 표5/6의 엑셀 기준
     * R3행(=rowIndex 2, "제지" 행 = "PS" 구분) / R4~R8행(=rowIndex 3~7,
     * "화장지초지/화장지가공/생리대/기저귀/6호기" 5개 행 = "HL" 구분) 좌표.
     * DefaultCellTemplate.addSafetyIncidentTable()의 행 배치(enclosing
     * addSafetyIncidentCountCells/AmountCells)와 반드시 동일해야 한다.
     * COL_INDEX는 위 SAFETY_SUMMARY_COL_INDEX(17, 당월 소계열)를 그대로 재사용.
     */
    private static final int SAFETY_PS_ROW_INDEX = 2;
    private static final List<Integer> SAFETY_HL_ROW_INDEXES = List.of(3, 4, 5, 6, 7);

    /**
     * ★★ 2026-10 추가(안내 문구 에너지 세분화) — 사고통계 표5/6의 엑셀 기준
     * R9행(=rowIndex 8, "에너지" 행) 좌표. CellService.SAFETY_INCIDENT_CONTRIB_ROW_END(8)와
     * 동일한 행으로, 기존에는 합계(R10) 계산의 재료로만 쓰이고 안내 문구에
     * 별도로 노출되지 않았으나, 이번 요청으로 PS/HL과 동일한 방식(합산이 아닌
     * 해당 행 소계 값 그대로 사용)으로 안내 문구에 추가한다.
     * COL_INDEX는 위 SAFETY_SUMMARY_COL_INDEX(17, 당월 소계열)를 그대로 재사용.
     */
    private static final int SAFETY_ENERGY_ROW_INDEX = 8;

    /**
     * ★★ 2026-10 추가(안내 문구 DB 영구 저장) — 특이사항 SAFETY 행의 content 컬럼에
     * "고정문구 스냅샷 + 줄바꿈 + 사용자가 직접 입력한 순수 텍스트" 형태로 함께
     * 저장할 때, 맨 앞에 붙는 고정문구 부분을 식별/분리하기 위한 패턴.
     * buildSafetySummaryText()가 만드는 문자열은 항상 "<"로 시작해 ">"로 끝나고
     * 그 사이에 ">" 문자가 절대 나오지 않으므로(숫자/쉼표/한글만 포함), 이 정규식
     * 하나로 안전하게 식별할 수 있다.
     * ★★ 2026-11 추가 — 고정문구 바로 아래 "강제 빈 줄 1개"를 CSS가 아니라 DB
     *   저장값 자체에 포함시키도록 변경되어(사용자 입장에서 엔터를 2번 친 것과
     *   동일한 결과물이 PPT 캡처/다른 조회 화면 등 textarea 바깥 어디서
     *   렌더링되어도 그대로 보존되어야 하므로), 신규 저장분은 고정문구 뒤에
     *   줄바꿈이 2개(\n\n) 붙는다. 다만 이 기능 배포 이전에 저장된 기존 레코드는
     *   줄바꿈이 1개(\n)뿐이므로, 두 경우 모두 안전하게 식별/제거할 수 있도록
     *   뒤따르는 줄바꿈을 0~2개까지 허용한다(과거 데이터 호환).
     */
    private static final java.util.regex.Pattern SAFETY_SUMMARY_PREFIX_PATTERN =
            java.util.regex.Pattern.compile("^<[^>\\n]*>\\n{0,2}");

    /** ★★ 사고 금액 특이사항표(TBL_SAFETY_AMOUNT_NOTE) 카테고리 — 제지/화장지/패드 3행
     *  (2026-09 신규). TBL_SPECIAL_NOTE의 PAPER/TISSUE/PAD와 같은 코드값을 재사용하지만,
     *  모든 조회/검증/이어받기 로직이 TABLE_CODE로 먼저 스코프되므로 값이 서로 섞이지 않는다. */
    public static final Map<String, String> SAFETY_AMOUNT_NOTE_CATEGORIES = new LinkedHashMap<>();
    static {
        SAFETY_AMOUNT_NOTE_CATEGORIES.put("PAPER", "제지");
        SAFETY_AMOUNT_NOTE_CATEGORIES.put("TISSUE", "화장지");
        SAFETY_AMOUNT_NOTE_CATEGORIES.put("PAD", "패드");
    }

    /** ★★ 안전사고 발생추이 특이사항표(TBL_SAFETY_TREND_NOTE) 카테고리 — 분할 없는 단일 행
     *  (2026-09 신규). */
    public static final Map<String, String> SAFETY_TREND_NOTE_CATEGORIES = new LinkedHashMap<>();
    static {
        SAFETY_TREND_NOTE_CATEGORIES.put("ALL", "전체");
    }

    /**
     * ★★ 특이사항류(TBL_SPECIAL_NOTE 및 사고 통계 특이사항표) 분량 제한 스펙을
     *  표코드별로 묶어 관리한다 (2026-09 일반화). 각 표는 독립적인 카테고리 그룹과
     *  줄바꿈/글자수 "공유 총량"(같은 표 안의 행들끼리만 합산)을 가지며, 서로의
     *  예산에 전혀 영향을 주지 않는다.
     */
    private record SpecialNoteSpec(Map<String, String> categories, int maxTotalNewlines,
                                    int maxTotalChars, int maxLineLength) {
    }

    /** ★★ 특이사항 분량 제한 (2026-07 추가, 2026-08 줄바꿈 21→17 조정, 2026-08 17→15 재조정,
     *  2026-09 15→13 재조정, 2026-10 13→12 재조정, 2026-11 12→11 재조정)
     *  - 줄바꿈/전체 글자수는 같은 표 안의 사업부 행 전체를 합산한 "공유 총량"이다
     *    (한 사업부가 많이 쓰면 다른 사업부가 쓸 수 있는 여유가 줄어든다).
     *  - 한 줄(개행으로 구분되는 한 문단) 글자수는 각 행 자신만의 독립된 제한이다.
     *  - TBL_SPECIAL_NOTE(5행)의 줄바꿈 총량은 원래 분리되기 전 하나의 자유서술 칸
     *    기준 21회였으나, 5개 사업부(제지/화장지/패드/사고안전사고/기타) 행으로 나뉘며
     *    행 사이 구분선이 4곳(5개 항목 사이 간격) 생겨 그만큼 공간을 차지하므로 21에서
     *    4를 뺀 17을 사용했다가, 이후 15로 재조정되었으나, 5개 행이 모두 채워지는
     *    최악의 경우(구분선 4 + 각 행 기본 1줄×5) 22줄 포맷을 2줄 초과하는 문제가
     *    확인되어 13으로 재조정했다.
     *    (22줄 = 줄바꿈 수 + 5개 행 기본 1줄 + 구분선 4곳 → 최대 안전 줄바꿈 수 = 22-5-4=13)
     *  - ★ 2026-10 추가, DB 영구 저장 개편(사고/안전사고 안내 문구) 반영 — SAFETY 행
     *    textarea 위에 파란 고정문구 줄이 항상 1줄 추가로 차지하게 되면서, 같은 22줄
     *    한도를 유지하려면 그만큼 사람이 쓸 수 있는 줄바꿈 여유를 1 더 줄여야 한다.
     *    (22줄 = 줄바꿈 수 + 5개 행 기본 1줄 + 구분선 4곳 + SAFETY 고정문구 1줄
     *     → 최대 안전 줄바꿈 수 = 22-5-4-1=12)
     *  - ★ 2026-11 추가 — SAFETY 행 고정문구 아래를 한 칸(빈 줄) 강제로 띄우도록
     *    변경되어, 고정문구가 차지하는 줄 수가 1줄(문구)에서 2줄(문구+강제 빈 줄)로
     *    늘었다. 같은 22줄 한도를 유지하려면 줄바꿈 여유를 1 더 줄여야 한다 (12 → 11).
     *    (22줄 = 줄바꿈 수 + 5개 행 기본 1줄 + 구분선 4곳 + SAFETY 고정문구 2줄(문구+빈 줄)
     *     → 최대 안전 줄바꿈 수 = 22-5-4-2=11)
     *    전체 글자수 한도도 같은 "(줄바꿈 수 + 행수)×67자" 공식을 유지하도록 함께
     *    재계산했다: (11+5)×67 = 1072. (레이아웃 붕괴 방지라는 관점에서는 한 줄
     *    67자 제한만으로도 세로 줄 수는 이미 통제되므로 이 글자수 한도 자체가
     *    필수 안전장치는 아니지만, 설계 공식/화면 카운터 표시의 일관성을 위해
     *    줄바꿈 조정과 함께 맞춘다.)
     *  - 사고 금액 특이사항표(TBL_SAFETY_AMOUNT_NOTE, 3행)/안전사고 발생추이
     *    특이사항표(TBL_SAFETY_TREND_NOTE, 1행)는 줄바꿈 한도(9회/6회)는 유지한 채,
     *    글자수 한도만 2026-09 사용자 요청에 따라 486자/702자로 재지정했다
     *    ((줄바꿈+행수)×67자 공식에서 벗어난 별도 지정값).
     *  - 2026-09: 사용자가 표9/10의 실제 한 줄 제한은 67자가 아니라 78자라고 정정함에
     *    따라, 이 두 표(TBL_SAFETY_AMOUNT_NOTE/TBL_SAFETY_TREND_NOTE)만 원래 표
     *    (TBL_SPECIAL_NOTE)와 별도로 SAFETY_NOTE_MAX_LINE_LENGTH(78)을 사용하도록
     *    분리했다. 프론트(safety-stats.html)도 78로 맞춰 textarea 칸 폭까지 함께
     *    좁혔다(sectionMaxWidth). TBL_SPECIAL_NOTE(index.html)는 기존 67자를 유지한다.
     *  - 2026-09-16: 표9/10 한 줄 제한을 78→130자로, 전체 글자수 한도를
     *    표9(TBL_SAFETY_AMOUNT_NOTE) 486→1170자, 표10(TBL_SAFETY_TREND_NOTE)
     *    702→780자로 재조정(사용자 요청). 줄바꿈 총량(9회/6회)은 변경 없음.
     *    (표9/10은 SAFETY 고정문구 기능과 무관한 별도 표이므로 이번 2026-10
     *    재조정 대상에서 제외된다.)
     *  프론트(index.html/safety-stats.html)에서도 동일한 상수로 실시간 검증을 하지만,
     *  프론트 검증은 우회 가능하므로(직접 API 호출 등) 여기 서버 측에서 반드시 재검증한다. */
    private static final int SPECIAL_NOTE_MAX_LINE_LENGTH = 67;
    private static final int SAFETY_NOTE_MAX_LINE_LENGTH = 130;
    private static final Map<String, SpecialNoteSpec> SPECIAL_NOTE_SPECS = new LinkedHashMap<>();
    static {
        SPECIAL_NOTE_SPECS.put(SPECIAL_NOTE_TABLE_CODE,
                new SpecialNoteSpec(SPECIAL_NOTE_CATEGORIES, 11, 1072, SPECIAL_NOTE_MAX_LINE_LENGTH));
        SPECIAL_NOTE_SPECS.put(SAFETY_AMOUNT_NOTE_TABLE_CODE,
                new SpecialNoteSpec(SAFETY_AMOUNT_NOTE_CATEGORIES, 9, 1170, SAFETY_NOTE_MAX_LINE_LENGTH));
        SPECIAL_NOTE_SPECS.put(SAFETY_TREND_NOTE_TABLE_CODE,
                new SpecialNoteSpec(SAFETY_TREND_NOTE_CATEGORIES, 6, 780, SAFETY_NOTE_MAX_LINE_LENGTH));
    }

    /** tableCode에 해당하는 분량 제한 스펙을 반환한다 (등록되지 않은 코드면 예외). */
    private SpecialNoteSpec specialNoteSpec(String tableCode) {
        SpecialNoteSpec spec = SPECIAL_NOTE_SPECS.get(tableCode);
        if (spec == null) {
            throw new BusinessException(ErrorCode.INVALID_INPUT,
                    "올바르지 않은 특이사항 표 코드입니다: " + tableCode);
        }
        return spec;
    }

    // ─────────────────────────────────────────────
    // 일보 CRUD
    // ─────────────────────────────────────────────

    /**
     * 일보 목록 조회 (기간·상태 필터 + 페이징)
     */
    public Page<DailyReportResponse> getReportList(LocalDate startDate, LocalDate endDate,
                                                    String status, int page, int size) {
        Pageable pageable = PageRequest.of(page, size);
        return reportRepository.findByConditions(startDate, endDate, status, pageable)
                .map(DailyReportResponse::from);
    }

    /**
     * 일보 상세 조회 (표 + 셀 + 특이사항 + 이미지 포함)
     */
    public DailyReportResponse getReport(Long reportId) {
        DailyReport report = reportRepository.findById(reportId)
                .orElseThrow(() -> new EntityNotFoundException("일보를 찾을 수 없습니다. ID: " + reportId));
        return DailyReportResponse.fromWithDetails(report);
    }

    /**
     * 날짜별 일보 조회 — 해당 날짜에 일보가 없으면 자동 생성 (DRAFT 상태)
     *
     * 세부공장일보는 매일 입력하는 문서이므로, 사용자가 해당 날짜 페이지를
     * 열었을 때 빈 일보가 자동으로 준비되어야 한다.
     */
    @Transactional
    public DailyReportResponse getReportByDate(LocalDate reportDate, Long userId) {
        return reportRepository.findByReportDate(reportDate)
                .map(report -> {
                    // 기존 일보가 있지만 셀이 비어 있는 경우 기본 셀 보충
                    // (이전 버전에서 테이블만 생성하고 셀을 누락한 데이터 보완)
                    boolean cellsMissing = report.getTables().stream()
                            .anyMatch(t -> t.getCells().isEmpty());
                    // ★★ 이 기능 배포 이전에 생성된 일보처럼 표 자체가 통째로 누락된
                    // 경우(예: 안전사고 표4개 신규 추가)도 함께 보충 대상인지 미리 확인
                    Set<String> existingCodes = report.getTables().stream()
                            .map(DailyReportTable::getTableCode).collect(Collectors.toSet());
                    boolean tablesMissing = java.util.Arrays.stream(TABLE_DEFINITIONS)
                            .anyMatch(def -> !existingCodes.contains(def[0]));
                    if (cellsMissing || tablesMissing) {
                        // ★ 값 이어받기: 보충되는 표에도 직전 일보의 값을 초기값으로 반영
                        Map<String, String> previousValues = findPreviousCellValues(reportDate);
                        if (cellsMissing) {
                            for (DailyReportTable table : report.getTables()) {
                                if (table.getCells().isEmpty()) {
                                    DefaultCellTemplate.populateDefaultCells(table, reportDate, historicalValueLookup(), historicalYearlyValueLookup());
                                    applyCarriedOverValues(table, previousValues);
                                    // ★ 하드코딩 제거: 생성 즉시 현재 활성 CellAuth 담당자를 반영
                                    cellOwnershipSyncService.applyCurrentOwnersToNewTable(table);
                                }
                            }
                        }
                        if (tablesMissing) {
                            addMissingTablesToExistingReport(report, previousValues);
                            // ★★ 2026-12 추가: 표 보충(백필) 시점에도 SAFETY 고정문구를 함께
                            // 재계산해 저장한다. 단, "오늘 이후(미래)" 날짜 리포트에 한정한다.
                            // 과거 날짜 리포트는 저장 시점 스냅샷을 그대로 보존해야 한다는
                            // 기존 설계 원칙(조회로 과거 기록이 바뀌면 안 됨, 위 주석 참고)을
                            // 깨지 않기 위해 과거 리포트는 이 재계산 대상에서 제외한다.
                            if (!reportDate.isBefore(LocalDate.now())) {
                                resyncSafetySummarySnapshotForReport(report.getReportId());
                            }
                        }
                    }
                    // ★★ 2026-08 추가(2026-09 사고 통계 특이사항표 2종 포함으로 확장):
                    // 이 기능 배포 이전에 만들어진 일보 등, 특이사항류 표의 행이
                    // 누락된 경우 보충한다 (기존에 이미 입력된 행은 건드리지 않음)
                    ensureAllDefaultRemarks(report, reportDate);
                    return DailyReportResponse.fromWithDetails(report);
                })
                .orElseGet(() -> {
                    // 자동 생성: 해당 날짜 일보 + 4개 기본 표 + 기본 셀
                    DailyReport report = DailyReport.builder()
                            .reportDate(reportDate)
                            .title(reportDate + " 세부공장일보")
                            .status("DRAFT")
                            .createdBy(userId)
                            .build();
                    // ★ 값 이어받기: 직전 일보의 DATA 셀 값을 새 표의 초기값으로 반영
                    Map<String, String> previousValues = findPreviousCellValues(reportDate);
                    createDefaultTables(report, previousValues);
                    // ★★ 2026-08 추가(2026-09 사고 통계 특이사항표 2종 포함으로 확장):
                    // 특이사항류도 셀과 동일하게 직전 일보의 사업부별 내용을 이어받아
                    // 행을 미리 만들어둔다
                    ensureAllDefaultRemarks(report, reportDate);
                    reportRepository.save(report);
                    // ★★ 2026-10 추가, 월경계 스냅샷 반영 버그 수정 — SAFETY 행의 content는
                    // 바로 위 ensureAllDefaultRemarks()에서 "직전 일보의 content를 그대로"
                    // 이어받는데(findPreviousRemarkValues), 이 이어받기 로직에는 셀 쪽
                    // findPreviousCellValues()와 달리 월 경계 체크가 없다. 그 결과, 직전
                    // 일보가 전달이었다면(=월이 바뀌었다면) 셀(표5/6)은 정상적으로 0으로
                    // 리셋되었음에도 특이사항 고정문구에는 전달 숫자가 그대로 복사되어
                    // 남아있는 상태가 된다. 신규 리포트 생성 "이 시점" 한 번만 방금
                    // 생성된(= 월경계면 이미 리셋된) 표5/6 셀 기준으로 고정문구를 다시
                    // 계산해 즉시 바로잡는다 — 사용자가 입력한 자유 텍스트는 보존되고
                    // 고정문구 부분만 교체되며(resyncSafetySummarySnapshotForReport 참고),
                    // 같은 영속성 컨텍스트의 remark 인스턴스를 그대로 수정하므로 바로 아래
                    // DailyReportResponse.fromWithDetails(report) 응답에도 즉시 반영된다.
                    // ※ 반드시 "신규 생성 시 1회"로 한정한다 — 위쪽 기존 리포트 조회
                    //   분기(cellsMissing/tablesMissing 보충)에는 의도적으로 추가하지
                    //   않는다. 그쪽에 추가하면 과거 날짜 리포트를 "열람(조회)"할 때마다
                    //   매번 재계산되어, 과거 스냅샷은 저장 시점 그대로 보존되어야 한다는
                    //   기존 설계 원칙(조회로 과거 기록이 바뀌면 안 됨)이 깨진다.
                    resyncSafetySummarySnapshotForReport(report.getReportId());
                    return DailyReportResponse.fromWithDetails(report);
                });
    }

    /**
     * ★★ 2026-09 신규 — 특이사항류 표 3종(TBL_SPECIAL_NOTE, TBL_SAFETY_AMOUNT_NOTE,
     * TBL_SAFETY_TREND_NOTE) 전체에 대해 {@link #ensureDefaultRemarks}를 반복 적용한다.
     * 각 표는 독립된 tableCode+카테고리 그룹을 가지므로 서로의 행/이어받기 값에
     * 전혀 영향을 주지 않는다.
     */
    private void ensureAllDefaultRemarks(DailyReport report, LocalDate reportDate) {
        for (Map.Entry<String, SpecialNoteSpec> entry : SPECIAL_NOTE_SPECS.entrySet()) {
            String tableCode = entry.getKey();
            Map<String, String> categories = entry.getValue().categories();
            boolean missing = categories.keySet().stream()
                    .anyMatch(cat -> report.getRemarks().stream()
                            .noneMatch(r -> tableCode.equals(r.getTableCode()) && cat.equals(r.getCategory())));
            if (missing) {
                Map<String, String> previousValues = findPreviousRemarkValues(reportDate, tableCode);
                ensureDefaultRemarks(report, tableCode, categories, previousValues);
            }
        }
    }

    /**
     * 일보 생성 (표 4개 기본 구조 자동 생성)
     */
    @Transactional
    public DailyReportResponse createReport(DailyReportRequest request, Long userId) {
        // 중복 날짜 검증
        if (reportRepository.existsByReportDate(request.getReportDate())) {
            throw new BusinessException(ErrorCode.DUPLICATE_RESOURCE,
                    "해당 날짜의 일보가 이미 존재합니다: " + request.getReportDate());
        }

        String title = request.getTitle() != null
                ? request.getTitle()
                : request.getReportDate() + " 세부공장일보";

        DailyReport report = DailyReport.builder()
                .reportDate(request.getReportDate())
                .title(title)
                .status("DRAFT")
                .createdBy(userId)
                .build();

        // 4개 기본 표 구조 생성 (★ 값 이어받기: 직전 일보의 DATA 셀 값을 초기값으로 반영)
        Map<String, String> previousValues = findPreviousCellValues(request.getReportDate());
        createDefaultTables(report, previousValues);

        // ★★ 2026-08 추가(2026-09 사고 통계 특이사항표 2종 포함으로 확장): 특이사항류도
        // 셀과 동일하게 직전 일보의 사업부별 내용을 이어받아 행을 미리 만들어둔다
        ensureAllDefaultRemarks(report, request.getReportDate());

        reportRepository.save(report);
        // ★★ 2026-10 추가, 월경계 스냅샷 반영 버그 수정 — getReportByDate()의 신규 생성
        // 분기와 동일한 이유로, 이 API로 직접 신규 리포트를 생성하는 경우에도 생성
        // 시점에 1회 SAFETY 고정문구 스냅샷을 방금 생성된(=월경계면 이미 리셋된)
        // 표5/6 셀 기준으로 재계산해 즉시 바로잡는다. 자세한 설명은
        // getReportByDate()의 동일 호출부 주석 참고.
        resyncSafetySummarySnapshotForReport(report.getReportId());
        return DailyReportResponse.fromWithDetails(report);
    }

    /**
     * 일보 상태 변경 (DRAFT → SUBMITTED → CONFIRMED)
     */
    @Transactional
    public DailyReportResponse updateReportStatus(Long reportId, String status, Long userId) {
        DailyReport report = reportRepository.findById(reportId)
                .orElseThrow(() -> new EntityNotFoundException("일보를 찾을 수 없습니다. ID: " + reportId));

        validateStatusTransition(report.getStatus(), status);
        report.updateStatus(status, userId);

        // CONFIRMED 상태 → 전체 셀 잠금
        if ("CONFIRMED".equals(status)) {
            cellRepository.lockAllCellsByReportId(reportId);
        }

        return DailyReportResponse.from(report);
    }

    /**
     * 일보 삭제 (DRAFT 상태만 삭제 가능)
     */
    @Transactional
    public void deleteReport(Long reportId) {
        DailyReport report = reportRepository.findById(reportId)
                .orElseThrow(() -> new EntityNotFoundException("일보를 찾을 수 없습니다. ID: " + reportId));

        if (!"DRAFT".equals(report.getStatus())) {
            throw new BusinessException(ErrorCode.INVALID_INPUT,
                    "DRAFT 상태의 일보만 삭제할 수 있습니다. 현재 상태: " + report.getStatus());
        }

        reportRepository.delete(report);
    }

    /**
     * ★★ 롤링(월 이동) 헤더/읽기전용 셀 일괄 재계산 (2026-07 추가)
     *
     * 배경: 표1~4의 월 헤더/과거 컬럼(HEADER, READONLY 타입 셀)은 일보가
     * "처음 생성되는 시점"에 {@link DefaultCellTemplate#populateDefaultCells}로
     * 한 번 계산되어 DB에 고정 저장된다. 이후 그 일보를 다시 열람할 때는
     * (셀이 이미 존재하는 한) 절대 재계산하지 않는다. 따라서 롤링 계산 로직이
     * 수정/배포된 뒤에도, 그 배포 "이전"에 미리 생성해 둔 미래 날짜 일보들은
     * 예전 로직으로 계산된 값이 DB에 그대로 남아 화면에 표시된다 — 코드 재배포
     * 만으로는 기존 레코드가 갱신되지 않는다 (신규 생성되는 일보부터만 반영).
     *
     * 이 메서드는 그 문제를 해결하기 위해, 지정한 날짜 범위의 모든 일보에 대해
     * DefaultCellTemplate을 "메모리상 임시 표"에 다시 실행해 최신 로직으로
     * HEADER/READONLY 셀 값을 계산한 뒤, 좌표(EXCEL_COORD) 기준으로 매칭되는
     * 기존 DB 셀의 cellValue만 덮어쓴다.
     *
     * ★ 안전장치: DATA 타입 셀(사용자가 실제로 입력한 값)은 이 메서드가 절대
     *   조회·수정하지 않는다 — 임시 표에서 나온 DATA 셀은 애초에 무시하고,
     *   DB 쪽 매칭 대상도 HEADER/READONLY로만 필터링한다.
     * ★ 표 구조(행/열 수, 좌표 배치)가 바뀌지 않았다는 전제하에 동작한다 —
     *   좌표가 안 맞으면(신규 좌표가 옛 표에 없거나 그 반대) 해당 셀은 그냥
     *   건너뛴다(추가/삭제하지 않고 값 갱신만 수행).
     *
     * @param startDate 갱신 대상 시작일(포함, null이면 하한 없음)
     * @param endDate   갱신 대상 종료일(포함, null이면 상한 없음)
     * @return 실제로 값이 변경된 셀 개수 (검증/로그용)
     */
    @Transactional
    public int refreshRollingHeaders(LocalDate startDate, LocalDate endDate) {
        List<DailyReport> targets = reportRepository.findByReportDateRangeOrAll(startDate, endDate);
        int updatedCount = 0;

        for (DailyReport report : targets) {
            for (DailyReportTable table : report.getTables()) {
                updatedCount += refreshTableRollingHeaders(table, report.getReportDate());
            }
        }
        return updatedCount;
    }

    /**
     * ★★ 롤링 헤더 재계산 — 표 1개 단위 (2026-08 추가, {@link #refreshRollingHeaders}의
     * 내부 로직을 추출하여 재사용 가능하게 분리).
     *
     * {@link #refreshRollingHeaders}(전체 배치, 관리자 수동 실행용)뿐 아니라
     * {@link CellService#saveCells}의 "저장 시 자동 재계산"에서도 호출된다 —
     * 실측(라이브 입력) 컬럼이 저장될 때마다, 이미 만들어져 있는 미래 일보 중
     * 이 저장으로 실제 영향받는 표들만 개별적으로 즉시 재계산하는 데 사용되어,
     * 전체 배치처럼 모든 일보×모든 표를 매번 훑지 않고도 항상 최신 상태를
     * 유지할 수 있게 한다.
     *
     * @param table 재계산 대상 표 엔티티 (영속 상태 — 변경 시 트랜잭션 커밋 시 자동 반영)
     * @param reportDate 이 표가 속한 일보의 날짜 (롤링 월 계산 기준)
     * @return 실제로 값이 변경된 셀 개수
     */
    @Transactional
    public int refreshTableRollingHeaders(DailyReportTable table, LocalDate reportDate) {
        // 최신 로직으로 헤더/읽기전용 셀을 다시 계산할 "메모리 전용" 임시 표
        // (영속화하지 않음 — DB에는 절대 저장되지 않고 값 비교용으로만 사용)
        DailyReportTable freshTable = DailyReportTable.builder()
                .tableCode(table.getTableCode())
                .tableName(table.getTableName())
                .sortOrder(table.getSortOrder())
                .rowCount(table.getRowCount())
                .colCount(table.getColCount())
                .build();
        DefaultCellTemplate.populateDefaultCells(freshTable, reportDate, historicalValueLookup(), historicalYearlyValueLookup());

        // 좌표(EXCEL_COORD) → 새로 계산된 값, HEADER/READONLY만 대상
        Map<String, String> freshValuesByCoord = new LinkedHashMap<>();
        for (DailyReportCell freshCell : freshTable.getCells()) {
            if ("HEADER".equals(freshCell.getCellType()) || "READONLY".equals(freshCell.getCellType())) {
                if (freshCell.getExcelCoord() != null) {
                    freshValuesByCoord.put(freshCell.getExcelCoord(), freshCell.getCellValue());
                }
            }
        }

        int updatedCount = 0;
        for (DailyReportCell dbCell : table.getCells()) {
            // ★ DATA 셀은 절대 건드리지 않는다 (사용자 실입력값 보호)
            if (!"HEADER".equals(dbCell.getCellType()) && !"READONLY".equals(dbCell.getCellType())) {
                continue;
            }
            String coord = dbCell.getExcelCoord();
            if (coord == null || !freshValuesByCoord.containsKey(coord)) {
                continue; // 좌표 불일치(표 구조 변경 등) — 안전하게 건너뜀
            }
            String newValue = freshValuesByCoord.get(coord);
            if (!Objects.equals(dbCell.getCellValue(), newValue)) {
                dbCell.carryOverValue(newValue); // 값만 교체, 편집자/시각 기록 안 건드림
                updatedCount++;
            }
        }
        return updatedCount;
    }

    // ─────────────────────────────────────────────
    // 표별 셀 데이터 조회
    // ─────────────────────────────────────────────

    /**
     * 특정 표의 셀 데이터 조회 (사용자별 편집 가능 여부 미포함)
     */
    public ReportTableResponse getTableData(Long reportId, String tableCode) {
        DailyReportTable table = tableRepository
                .findByDailyReport_ReportIdAndTableCode(reportId, tableCode)
                .orElseThrow(() -> new EntityNotFoundException(
                        "표를 찾을 수 없습니다. reportId=" + reportId + ", tableCode=" + tableCode));
        return ReportTableResponse.from(table);
    }

    // ─────────────────────────────────────────────
    // 특이사항 CRUD (★★ 2026-07 개편: 사업부별 5행 + CellAuth 기반 담당자 배정)
    // ─────────────────────────────────────────────

    /**
     * 특이사항 목록 조회 (사용자 미지정 — 편집 가능 여부 없이 원본만 반환)
     */
    public List<RemarkResponse> getRemarks(Long reportId) {
        return remarkRepository.findByDailyReport_ReportIdOrderBySortOrderAsc(reportId)
                .stream()
                .map(RemarkResponse::from)
                .toList();
    }

    /**
     * 특이사항 목록 조회 (사용자 기준, 기존 TBL_SPECIAL_NOTE 전용 — 하위 호환 유지)
     */
    public List<RemarkResponse> getRemarksForUser(Long reportId, Long userId) {
        return getRemarksForUser(reportId, userId, SPECIAL_NOTE_TABLE_CODE);
    }

    /**
     * ★★ 2026-09 일반화 — 특이사항류 표(tableCode)별 목록 조회 (사용자 기준) — 각 행에 대해:
     * - editable: 이 사용자가 이 행을 편집할 수 있는지 (CellAuth 기반, 셀과 동일 원칙:
     *   담당자가 배정되지 않은 행은 아무도 편집 불가)
     * - ownerNames: 이 행의 담당자 이름 (쉼표 구분)
     * - savedByName: 마지막으로 저장(작성/수정)한 사람의 이름
     *
     * ★ tableCode로 CellAuth 조회 + 응답 필터링을 모두 스코프하므로, 사고 통계
     * 특이사항표가 TBL_SPECIAL_NOTE와 같은 카테고리 코드(PAPER/TISSUE/PAD)를
     * 재사용해도 담당자 배정/저장 데이터가 서로 섞이지 않는다.
     */
    public List<RemarkResponse> getRemarksForUser(Long reportId, Long userId, String tableCode) {
        Map<String, String> categories = specialNoteSpec(tableCode).categories();

        // ★★ 2026-10 추가, 2026-10 DB 영구 저장 개편 — TBL_SPECIAL_NOTE(특이사항)의
        // SAFETY(사고/안전사고) 행에만 쓰이는 안내 문구.
        // - 리포트 날짜가 "오늘 이후(오늘/미래)"이면 숫자가 계속 바뀔 수 있으므로
        //   항상 실시간 재계산(buildSafetySummaryText)해서 보여준다.
        // - 리포트 날짜가 "어제 이전(과거)"이면 그 날짜에 저장된 DB 스냅샷(사용자
        //   저장 시점의 값, content 컬럼 맨 앞에 함께 저장되어 있음)을 그대로
        //   보여준다 — 나중에 표5/6 데이터가 바뀌어도 과거 조회 화면은 저장 당시
        //   숫자를 그대로 유지해야 하기 때문.
        // 다른 표(TBL_SAFETY_AMOUNT_NOTE 등)나 다른 카테고리에는 영향 없음.
        boolean useLiveSafetySummary = SPECIAL_NOTE_TABLE_CODE.equals(tableCode)
                && !isPastReportDateForSafetySummary(reportId);
        String liveSafetySummaryText = useLiveSafetySummary
                ? buildSafetySummaryText(reportId)
                : null;

        List<DailyReportRemark> remarks =
                remarkRepository.findByDailyReport_ReportIdAndTableCodeOrderBySortOrderAsc(reportId, tableCode);

        // 이 표(tableCode)의 활성 CellAuth 전체 조회 → 카테고리코드별 담당자 매핑
        List<CellAuth> auths =
                cellAuthRepository.findByTableCodeAndIsActiveTrue(tableCode);
        Map<String, List<Long>> categoryToUserIds = new LinkedHashMap<>();
        for (CellAuth auth : auths) {
            for (String coord : auth.getCellCoordList()) {
                String normalized = coord == null ? null : coord.trim().toUpperCase();
                if (normalized == null || normalized.isEmpty()) continue;
                categoryToUserIds.computeIfAbsent(normalized, k -> new ArrayList<>()).add(auth.getUserId());
            }
        }

        // ★★ 2026-12 추가 — "저장 이력 없음" 개선: 현재 리포트의 행이 이어받기
        // 상태(createdBy == null)인 경우, 그 내용을 실제로 마지막까지 사람이
        // 직접 저장한 과거 조상 행(탐색은 아래 findSavedAncestorInfo 참고)을
        // 미리 찾아 category별로 캐싱한다. 조상 행의 작성자 ID도 이름 조회
        // 대상에 포함해야 하므로, 아래 allUserIds 수집보다 먼저 조회한다.
        DailyReport reportForAncestorLookup = remarks.isEmpty() ? null : remarks.get(0).getDailyReport();
        LocalDate currentReportDate = reportForAncestorLookup != null
                ? reportForAncestorLookup.getReportDate()
                : reportRepository.findById(reportId).map(DailyReport::getReportDate).orElse(null);
        Map<String, DailyReportRemark> ancestorByCategory = new LinkedHashMap<>();

        // 등장하는 모든 userId(담당자 + 작성자 + 수정자 + 조상 작성자)의 이름을 일괄 조회
        Set<Long> allUserIds = new LinkedHashSet<>();
        categoryToUserIds.values().forEach(allUserIds::addAll);
        for (DailyReportRemark r : remarks) {
            if (r.getCreatedBy() != null) allUserIds.add(r.getCreatedBy());
            if (r.getUpdatedBy() != null) allUserIds.add(r.getUpdatedBy());
        }
        if (currentReportDate != null) {
            for (DailyReportRemark r : remarks) {
                if (r.getCreatedBy() == null) {
                    findSavedAncestor(tableCode, r.getCategory(), currentReportDate)
                            .ifPresent(ancestor -> {
                                ancestorByCategory.put(r.getCategory(), ancestor);
                                if (ancestor.getCreatedBy() != null) allUserIds.add(ancestor.getCreatedBy());
                                if (ancestor.getUpdatedBy() != null) allUserIds.add(ancestor.getUpdatedBy());
                            });
                }
            }
        }
        Map<Long, String> userNameMap = resolveUserNames(allUserIds);

        Map<String, DailyReportRemark> byCategory = remarks.stream()
                .collect(Collectors.toMap(DailyReportRemark::getCategory, r -> r,
                        (a, b) -> a, LinkedHashMap::new));

        List<RemarkResponse> result = new ArrayList<>();
        for (Map.Entry<String, String> catEntry : categories.entrySet()) {
            String category = catEntry.getKey();
            List<Long> ownerIds = categoryToUserIds.getOrDefault(category, List.of());
            String ownerNames = ownerIds.stream()
                    .map(userNameMap::get)
                    .filter(Objects::nonNull)
                    .distinct()
                    .collect(Collectors.joining(", "));
            boolean editable = userId != null && ownerIds.contains(userId);

            boolean isSafetyRow = "SAFETY".equals(category);
            DailyReportRemark existing = byCategory.get(category);

            // ★★ 2026-10 추가, DB 영구 저장 개편 — SAFETY 행의 DB content는
            // "<고정문구>\n사용자텍스트" 형태로 저장되어 있을 수 있다. 화면/프론트
            // 호환을 위해 응답 content는 항상 "사용자가 직접 입력한 순수 텍스트"만
            // 돌려주고, 고정문구는 safetySummaryText로 분리해서 내려준다.
            String rawContent = existing != null ? existing.getContent() : "";
            String storedSnapshot = isSafetyRow ? extractSafetySummarySnapshot(rawContent) : null;
            String pureContent = isSafetyRow ? stripSafetySummaryPrefix(rawContent) : rawContent;
            String safetySummaryTextForRow = isSafetyRow
                    ? (useLiveSafetySummary ? liveSafetySummaryText : storedSnapshot)
                    : null;

            RemarkResponse.RemarkResponseBuilder builder = RemarkResponse.builder()
                    .tableCode(tableCode)
                    .category(category)
                    .editable(editable)
                    .ownerNames(ownerNames.isBlank() ? null : ownerNames)
                    .safetySummaryText(safetySummaryTextForRow);

            if (existing != null) {
                Long lastEditorId = existing.getUpdatedBy() != null ? existing.getUpdatedBy() : existing.getCreatedBy();
                LocalDateTime savedAt = existing.getUpdatedAt() != null ? existing.getUpdatedAt() : existing.getCreatedAt();
                // ★★ 2026-12 추가 — "저장 이력 없음" 개선: 이 행 자체가 아직 사람이
                // 직접 저장한 적 없는 이어받기 상태(createdBy == null)라면, 위에서
                // 미리 찾아둔 조상 행(이 내용을 실제로 마지막까지 저장한 사람/시각)을
                // 대신 사용한다. 조상도 없으면(레거시 데이터 등) 그대로 "저장 이력
                // 없음"을 유지한다(기존 동작 보존).
                if (lastEditorId == null) {
                    DailyReportRemark ancestor = ancestorByCategory.get(category);
                    if (ancestor != null) {
                        lastEditorId = ancestor.getUpdatedBy() != null ? ancestor.getUpdatedBy() : ancestor.getCreatedBy();
                        savedAt = ancestor.getUpdatedAt() != null ? ancestor.getUpdatedAt() : ancestor.getCreatedAt();
                    }
                }
                builder.remarkId(existing.getRemarkId())
                        .content(pureContent)
                        .sortOrder(existing.getSortOrder())
                        .createdBy(existing.getCreatedBy())
                        .updatedBy(existing.getUpdatedBy())
                        .createdAt(existing.getCreatedAt())
                        .updatedAt(existing.getUpdatedAt())
                        .savedByName(userNameMap.get(lastEditorId))
                        .savedAt(savedAt);
            } else {
                builder.content("");
            }
            result.add(builder.build());
        }

        return result;
    }

    /**
     * ★★ 2026-12 추가 — "저장 이력 없음" 개선: 주어진 tableCode+category 조합에
     * 대해, beforeDate보다 과거 날짜 중 CREATED_BY가 실제로 채워진(=사람이 직접
     * 저장한) 가장 최근 조상 remark 행을 찾는다. 레포지토리 메서드는 Pageable로
     * LIMIT 1을 적용한 List를 반환하므로, 여기서 Optional로 감싸 호출부를
     * 단순화한다. 조상이 없으면(레거시 데이터, 최초 생성 등) Optional.empty().
     */
    private Optional<DailyReportRemark> findSavedAncestor(String tableCode, String category, LocalDate beforeDate) {
        List<DailyReportRemark> results = remarkRepository.findLastDirectlySavedAncestor(
                tableCode, category, beforeDate, PageRequest.of(0, 1));
        return results.isEmpty() ? Optional.empty() : Optional.of(results.get(0));
    }

    /**
     * ★★ 2026-10 추가, DB 영구 저장 개편 — 이 reportId의 날짜가 "오늘보다 이전
     * (과거)"인지 판정한다. true(과거)면 실시간 재계산 대신 DB에 저장된 스냅샷을
     * 사용해야 한다. 리포트가 존재하지 않으면 과거로 취급하지 않는다(= 실시간
     * 계산 경로로 안전하게 폴백, null 반환으로 자연 처리됨).
     */
    private boolean isPastReportDateForSafetySummary(Long reportId) {
        DailyReport report = reportRepository.findById(reportId).orElse(null);
        if (report == null || report.getReportDate() == null) {
            return false;
        }
        return report.getReportDate().isBefore(LocalDate.now());
    }

    /**
     * ★★ 2026-10 추가, DB 영구 저장 개편 — DB content 맨 앞에 저장된 고정문구
     * 스냅샷("<...>")만 추출한다. 없으면 null.
     */
    private String extractSafetySummarySnapshot(String rawContent) {
        if (rawContent == null) {
            return null;
        }
        var matcher = SAFETY_SUMMARY_PREFIX_PATTERN.matcher(rawContent);
        if (!matcher.find()) {
            return null;
        }
        String matched = matcher.group(); // "<...>", "<...>\n" 또는 "<...>\n\n"
        // 뒤따르는 줄바꿈(0~2개)을 전부 제거하고 "<...>" 고정문구 자체만 반환한다.
        int gt = matched.lastIndexOf('>');
        return gt >= 0 ? matched.substring(0, gt + 1) : matched;
    }

    /**
     * ★★ 2026-10 추가, DB 영구 저장 개편 — DB content에서 맨 앞의 고정문구
     * 스냅샷("<...>" + 뒤따르는 줄바꿈 0~2개)을 제거하고, 사용자가 실제로 입력한
     * 순수 텍스트만 남긴다. 고정문구가 없으면(과거에 저장된 레코드, 다른
     * 카테고리 등) 원본을 그대로 반환한다.
     * ★★ 2026-11 추가 — 신규 저장분(줄바꿈 2개)과 과거 저장분(줄바꿈 1개) 모두
     *   SAFETY_SUMMARY_PREFIX_PATTERN이 한 번에 흡수하므로 이 메서드는 그대로
     *   둘 다 올바르게 처리한다(별도 분기 불필요).
     */
    private String stripSafetySummaryPrefix(String rawContent) {
        if (rawContent == null) {
            return "";
        }
        return SAFETY_SUMMARY_PREFIX_PATTERN.matcher(rawContent).replaceFirst("");
    }

    /**
     * ★★ 2026-10 추가, DB 영구 저장 개편 — 사용자가 입력한 순수 텍스트(userContent)
     * 앞에, "그 reportId 날짜 기준"으로 계산한 고정문구 스냅샷을 붙여 DB에 저장할
     * 최종 content 문자열을 만든다. 표5/6이 아직 없는 등 고정문구를 계산할 수
     * 없으면(null) 순수 텍스트만 그대로 저장한다(기존 동작과 동일).
     * SAFETY 카테고리가 아니면 호출하지 않는다 — 호출측에서 분기한다.
     * ★★ 2026-11 추가 — 고정문구와 사용자 텍스트 사이에 "강제 빈 줄 1개"가
     *   들어가야 한다는 요구사항에 따라, 구분자를 줄바꿈 1개("\n")에서 2개
     *   ("\n\n")로 변경한다. 이렇게 DB 저장값 자체에 빈 줄을 포함시켜야,
     *   입력 화면(textarea)뿐 아니라 PPT 캡처·다른 조회 화면 등 content를
     *   그대로 렌더링하는 모든 곳에서 빈 줄이 동일하게 보존된다(순수 CSS
     *   margin만으로는 입력 화면 바깥에서 간격이 재현되지 않는 문제가 있었음).
     *   사용자 텍스트가 비어 있으면(아직 아무도 안 썼음) 고정문구만 저장하고
     *   불필요한 꼬리 빈 줄은 붙이지 않는다(기존 동작 유지).
     */
    private String composeSafetyContentForStorage(Long reportId, String userContent) {
        String safeUserContent = userContent == null ? "" : userContent;
        String summary = buildSafetySummaryText(reportId);
        if (summary == null) {
            return safeUserContent;
        }
        return safeUserContent.isEmpty() ? summary : summary + "\n\n" + safeUserContent;
    }

    /**
     * ★★ 2026-10 추가, 2026-10 개발서버 테스트 중 PS/HL 세분화 요청으로 확장,
     * 이후 에너지 항목 추가 + "누계" 단어 제거(글자수 절약) 요청으로 재수정.
     * 특이사항 "사고/안전사고" 행에 표시할 안내 문구 계산.
     * "<{m}월 사고실적 : {n_1}건, 손실금액 : {n_2}백만원
     *   (PS {n_1_ps}건 {n_2_ps}백만원, HL {n_1_hl}건 {n_2_hl}백만원,
     *    에너지 {n_1_e}건 {n_2_e}백만원)>" 형태.
     * - m: 이 리포트(reportId)의 REPORT_DATE 기준 월
     * - n_1: 사고통계 표5(TBL_SAFETY_INCIDENT_COUNT) 합계 행(R10, rowIndex=9,
     *        colIndex=17)의 "당월" 소계 값
     * - n_2: 사고통계 표6(TBL_SAFETY_INCIDENT_AMOUNT)의 동일 좌표 값
     * - n_1_ps/n_2_ps: 표5/6의 R3행(rowIndex=2, "제지"행) 소계 값 그대로 (합산 아님)
     * - n_1_hl/n_2_hl: 표5/6의 R4~R8행(rowIndex=3~7) 소계 값을 합산한 값
     * - n_1_e/n_2_e: 표5/6의 R9행(rowIndex=8, "에너지"행) 소계 값 그대로 (합산 아님,
     *   PS와 동일한 방식)
     * 총합계(n_1/n_2) 셀이 둘 중 하나라도 아직 없으면(표5/6이 생성되지 않은 과거
     * 일보 등) null을 반환해 안내 문구 자체를 표시하지 않는다(화면에서 null이면
     * 숨김 처리). PS/HL/에너지 개별 셀이 비어 있으면 0으로 간주한다. 단위는 사용자
     * 확인에 따라 별도 환산 없이 셀에 저장된 숫자를 그대로 사용한다.
     */
    private String buildSafetySummaryText(Long reportId) {
        DailyReport report = reportRepository.findById(reportId).orElse(null);
        if (report == null) {
            return null;
        }
        int month = report.getReportDate().getMonthValue();

        List<Integer> neededRows = new ArrayList<>();
        neededRows.add(SAFETY_SUMMARY_ROW_INDEX);
        neededRows.add(SAFETY_PS_ROW_INDEX);
        neededRows.addAll(SAFETY_HL_ROW_INDEXES);
        neededRows.add(SAFETY_ENERGY_ROW_INDEX);

        Map<Integer, String> countRows = fetchSafetyIncidentRowValues(
                reportId, "TBL_SAFETY_INCIDENT_COUNT", neededRows);
        Map<Integer, String> amountRows = fetchSafetyIncidentRowValues(
                reportId, "TBL_SAFETY_INCIDENT_AMOUNT", neededRows);

        String countTotalRaw = countRows.get(SAFETY_SUMMARY_ROW_INDEX);
        String amountTotalRaw = amountRows.get(SAFETY_SUMMARY_ROW_INDEX);
        if (countTotalRaw == null || amountTotalRaw == null) {
            return null;
        }

        // 저장 규칙상 소계/합계가 0이면 "-"로 저장되며(CellService.formatSafetyIncidentSum),
        // 그 달에 아직 아무 입력도 없어 재계산이 한 번도 일어나지 않은 경우엔 DATA 셀
        // 초기값인 빈 문자열("") 상태일 수도 있다 — 두 경우 모두 "0건"/"0백만원"으로
        // 자연스럽게 표시되도록 환원한다.
        String countDisplay = toDisplayZeroOrValue(countTotalRaw);
        String amountDisplay = toDisplayZeroOrValue(amountTotalRaw);

        // PS(제지, R3행)는 합산이 아니라 해당 행의 소계 값을 그대로 사용
        String countPsDisplay = toDisplayZeroOrValue(countRows.get(SAFETY_PS_ROW_INDEX));
        String amountPsDisplay = toDisplayZeroOrValue(amountRows.get(SAFETY_PS_ROW_INDEX));

        // HL(화장지초지/화장지가공/생리대/기저귀/6호기, R4~R8행)은 5개 행의 소계 값을 합산
        String countHlDisplay = sumSafetyIncidentRows(countRows, SAFETY_HL_ROW_INDEXES);
        String amountHlDisplay = sumSafetyIncidentRows(amountRows, SAFETY_HL_ROW_INDEXES);

        // 에너지(R9행)는 PS와 동일하게 합산이 아니라 해당 행의 소계 값을 그대로 사용
        String countEnergyDisplay = toDisplayZeroOrValue(countRows.get(SAFETY_ENERGY_ROW_INDEX));
        String amountEnergyDisplay = toDisplayZeroOrValue(amountRows.get(SAFETY_ENERGY_ROW_INDEX));

        return String.format(
                "<%d월 사고실적 : %s건, 손실금액 : %s백만원 (PS %s건 %s백만원, HL %s건 %s백만원, 에너지 %s건 %s백만원)>",
                month, countDisplay, amountDisplay,
                countPsDisplay, amountPsDisplay, countHlDisplay, amountHlDisplay,
                countEnergyDisplay, amountEnergyDisplay);
    }

    /**
     * ★★ 2026-10 추가 — 사고통계 표(tableCode)의 "당월 소계"열(COL_INDEX=17,
     * SAFETY_SUMMARY_COL_INDEX)에서 주어진 rowIndexes에 해당하는 셀 값들을
     * 쿼리 1회로 일괄 조회해 rowIndex→원본 셀값(String) 맵으로 반환한다.
     * (존재하지 않는 rowIndex는 맵에 포함되지 않음 — 호출측이 getOrDefault/get으로
     * null 처리한다.)
     */
    private Map<Integer, String> fetchSafetyIncidentRowValues(Long reportId, String tableCode,
                                                                List<Integer> rowIndexes) {
        List<DailyReportCell> cells = cellRepository.findByReportIdAndTableCodeAndColIndexAndRowIndexIn(
                reportId, tableCode, SAFETY_SUMMARY_COL_INDEX, rowIndexes);
        Map<Integer, String> result = new HashMap<>();
        for (DailyReportCell c : cells) {
            result.put(c.getRowIndex(), c.getCellValue());
        }
        return result;
    }

    /** rowValues 맵에서 targetRows에 해당하는 값들을 숫자로 해석해 합산하고, 표시용 문자열로 변환 */
    private String sumSafetyIncidentRows(Map<Integer, String> rowValues, List<Integer> targetRows) {
        double sum = 0;
        for (Integer row : targetRows) {
            sum += parseSafetyIncidentNumberOrZero(rowValues.get(row));
        }
        return formatSafetyIncidentSumForDisplay(sum);
    }

    /** "-" 또는 빈 문자열(공백 포함)이면 "0"으로, 그 외에는 trim된 원본 값을 그대로 반환. null도 "0"으로 간주. */
    private String toDisplayZeroOrValue(String value) {
        if (value == null) {
            return "0";
        }
        String trimmed = value.trim();
        return (trimmed.isEmpty() || "-".equals(trimmed)) ? "0" : trimmed;
    }

    /**
     * 숫자로 해석 불가능하거나(빈 값, "-", null 등) 데이터가 없는 경우 0으로 간주.
     * CellService.parseSafetyIncidentNumberOrZero()와 동일한 규칙(천 단위 콤마 제거 포함).
     */
    private double parseSafetyIncidentNumberOrZero(String raw) {
        if (raw == null) {
            return 0;
        }
        String cleaned = raw.replace(",", "").trim();
        if (cleaned.isEmpty() || "-".equals(cleaned)) {
            return 0;
        }
        try {
            return Double.parseDouble(cleaned);
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /**
     * 안내 문구 전용 합계 표시 형식 — 소수점 1자리까지 계산한 뒤 ".0"으로 끝나면
     * 정수 표기로 정리한다(CellService.formatSafetyIncidentSum과 동일 계산 규칙).
     * 단, 이 메서드는 셀에 저장되는 값이 아니라 안내 줄에 표시되는 값이므로,
     * 합계가 0이어도 "-"가 아니라 "0"으로 표시한다(toDisplayZeroOrValue와 동일 원칙).
     */
    private String formatSafetyIncidentSumForDisplay(double sum) {
        BigDecimal bd = BigDecimal.valueOf(sum).setScale(1, RoundingMode.HALF_UP);
        String s = bd.toPlainString();
        String trimmed = s.endsWith(".0") ? s.substring(0, s.length() - 2) : s;
        return ("0".equals(trimmed) || "-0".equals(trimmed)) ? "0" : trimmed;
    }

    /**
     * 특이사항 추가 (사업부 1행 신규 작성)
     * - CellAuth 기반 권한 검증: 이 사용자가 이 표(tableCode)의 이 카테고리(category)에
     *   배정된 담당자여야 한다 (셀과 동일 원칙 — 담당자 미배정 행은 아무도 편집 불가).
     * - ★★ 2026-08: 이 기능 배포 이후에는 일보 생성 시 각 특이사항류 표의 행이 항상
     *   미리 만들어져 있으므로(ensureAllDefaultRemarks), 이 메서드는 그 이전에
     *   만들어진 레거시 일보에 행이 누락된 경우에만 실제로 호출된다. 정상적으로
     *   새 값이 저장되었으므로 값 전파도 함께 수행한다.
     * - ★★ 2026-09: request.tableCode가 비어 있으면(기존 프론트 호환) TBL_SPECIAL_NOTE로 간주한다.
     */
    @Transactional
    public RemarkResponse addRemark(Long reportId, RemarkRequest request, Long userId) {
        DailyReport report = reportRepository.findById(reportId)
                .orElseThrow(() -> new EntityNotFoundException("일보를 찾을 수 없습니다. ID: " + reportId));

        String tableCode = request.getTableCode() != null && !request.getTableCode().isBlank()
                ? request.getTableCode() : SPECIAL_NOTE_TABLE_CODE;

        validateReportEditable(report);
        validateRemarkEditableDate(report, tableCode);
        validateSpecialNoteCategory(tableCode, request.getCategory());
        validateRemarkOwnership(tableCode, request.getCategory(), userId);
        // ★★ 분량 제한 검증은 항상 "사용자가 직접 입력한 순수 텍스트" 기준으로
        // 수행한다(고정문구는 사람이 입력하는 분량이 아니므로 제외) — request.getContent()는
        // 프론트가 textarea 값 그대로 보낸 순수 텍스트다.
        validateSpecialNoteLimits(reportId, tableCode, request.getCategory(), request.getContent());

        boolean isSafetyRow = SPECIAL_NOTE_TABLE_CODE.equals(tableCode) && "SAFETY".equals(request.getCategory());
        // ★★ 2026-10 추가, DB 영구 저장 개편 — "사고/안전사고" 행은 사용자가 입력한
        // 순수 텍스트 앞에 "이 리포트(reportId) 날짜 기준" 고정문구 스냅샷을 붙여
        // DB에 저장한다. 그 외 행(PAPER/TISSUE/PAD/ETC, 다른 표)은 기존과 동일하게
        // 순수 텍스트 그대로 저장한다.
        String contentToStore = isSafetyRow
                ? composeSafetyContentForStorage(reportId, request.getContent())
                : request.getContent();

        int sortOrder = request.getSortOrder() != null
                ? request.getSortOrder()
                : (int) remarkRepository.findByDailyReport_ReportIdAndTableCodeOrderBySortOrderAsc(reportId, tableCode).size() + 1;

        DailyReportRemark remark = DailyReportRemark.builder()
                .tableCode(tableCode)
                .category(request.getCategory())
                .content(contentToStore)
                .sortOrder(sortOrder)
                .createdBy(userId)
                .build();

        report.addRemark(remark);
        remarkRepository.save(remark);

        // ★★ 값 전파: 이 저장으로 미래에 이미 만들어져 있는 일보의 이어받기
        // 특이사항 값도 최신화 (★ SAFETY 행도 포함해 "그대로"(고정문구+텍스트) 전파되며,
        // propagateRemarkForward 내부에서 전파 대상 미래 일보 각각의 날짜 기준으로
        // 고정문구를 다시 계산해 갱신한다 — 아래 propagateRemarkForward 참조)
        propagateRemarkForward(report.getReportDate(), tableCode, request.getCategory(), request.getContent());

        return toRemarkResponseWithPureContent(remark);
    }

    /**
     * 특이사항 수정
     * - updatedBy를 기록하여 "누가 마지막으로 저장했는지" 추적한다.
     * - createdBy가 null(이어받기 상태, 아직 아무도 직접 입력한 적 없음)이면
     *   이번이 최초로 사람이 손대는 시점이므로 작성자로도 기록한다
     *   ({@link DailyReportRemark#updateContent}).
     *
     * ★★ 값 전파 안전장치(2026-08): 프론트가 "저장" 클릭 시 편집 가능한 특이사항
     * 행을 전부 다시 전송하므로(변경 여부와 무관), 실제로 내용/카테고리가 바뀌지
     * 않았다면 여기서 그대로 종료한다 — 그렇지 않으면 사용자가 건드리지 않은
     * (이어받기 상태인) 행까지 매 저장마다 "touched"로 바뀌어 값 전파가
     * 무력화된다(셀은 dirtyCoords로 변경된 셀만 전송하므로 이 문제가 없지만,
     * 특이사항은 매번 전체를 재전송하는 구조라 서버에서 별도로 방어해야 한다).
     */
    @Transactional
    public RemarkResponse updateRemark(Long remarkId, RemarkRequest request, Long userId) {
        DailyReportRemark remark = remarkRepository.findById(remarkId)
                .orElseThrow(() -> new EntityNotFoundException("특이사항을 찾을 수 없습니다. ID: " + remarkId));

        String tableCode = remark.getTableCode();
        Long reportId = remark.getDailyReport().getReportId();
        boolean isSafetyRow = SPECIAL_NOTE_TABLE_CODE.equals(tableCode) && "SAFETY".equals(remark.getCategory());

        validateReportEditable(remark.getDailyReport());
        validateRemarkEditableDate(remark.getDailyReport(), tableCode);
        validateRemarkOwnership(tableCode, remark.getCategory(), userId);

        // ★★ 2026-10 추가, DB 영구 저장 개편 — SAFETY 행은 DB content(고정문구+텍스트)가
        // 아니라 "사용자가 직접 입력한 순수 텍스트"끼리 비교해야 "실제로 안 바꿨다"를
        // 올바르게 판정할 수 있다(그렇지 않으면 고정문구 숫자가 저장 시점마다 달라
        // 항상 true로 떨어져 unchanged 최적화/값 전파 가드가 무력화된다).
        String existingPureContent = isSafetyRow ? stripSafetySummaryPrefix(remark.getContent()) : remark.getContent();
        boolean unchanged = Objects.equals(existingPureContent, request.getContent())
                && Objects.equals(remark.getCategory(), request.getCategory());
        if (unchanged) {
            return toRemarkResponseWithPureContent(remark);
        }

        validateSpecialNoteLimits(reportId, remark.getRemarkId(),
                tableCode, remark.getCategory(), request.getContent());

        // ★★ SAFETY 행은 "이 리포트(reportId) 날짜 기준"으로 고정문구 스냅샷을 다시
        // 계산해 사용자 텍스트 앞에 붙여 저장한다. 그 외 행은 순수 텍스트 그대로 저장.
        String contentToStore = isSafetyRow
                ? composeSafetyContentForStorage(reportId, request.getContent())
                : request.getContent();
        remark.updateContent(contentToStore, request.getCategory(), userId);

        // ★★ 값 전파: 이 저장으로 미래에 이미 만들어져 있는 일보의 이어받기
        // 특이사항 값도 최신화 (SAFETY 행도 포함 — propagateRemarkForward 내부에서
        // 전파 대상 미래 일보 각각의 날짜 기준으로 고정문구를 다시 계산한다)
        propagateRemarkForward(remark.getDailyReport().getReportDate(), tableCode, remark.getCategory(), request.getContent());

        return toRemarkResponseWithPureContent(remark);
    }

    /**
     * ★★ 2026-10 추가, DB 영구 저장 개편 — 사고통계 페이지(safety-stats.html)에서
     * 표5/6(TBL_SAFETY_INCIDENT_COUNT/AMOUNT) 셀을 저장할 때, "그 reportId(=그
     * 날짜) 하나"의 특이사항 SAFETY 행에 저장된 고정문구 스냅샷만 즉시 재계산해
     * 갱신한다. 사용자가 직접 입력한 순수 텍스트는 그대로 보존하고 맨 앞 고정문구
     * 부분만 최신값으로 교체한다 — 요청사항(같은 날짜의 사고통계를 고치면 같은
     * 날짜의 입력페이지 특이사항도 그 날짜 것만 갱신)에 따라, 다른 날짜/미래
     * 일보로의 전파는 전혀 하지 않는다(값 전파(propagateXxxForward)와는 무관한
     * 별개의 단일 리포트 스코프 동작).
     * SAFETY 행 자체가 아직 없거나(레거시 일보) 표5/6 데이터가 없어 고정문구를
     * 계산할 수 없으면 조용히 아무 것도 하지 않는다.
     */
    @Transactional
    public void resyncSafetySummarySnapshotForReport(Long reportId) {
        DailyReportRemark remark = remarkRepository
                .findByDailyReport_ReportIdAndTableCodeAndCategory(reportId, SPECIAL_NOTE_TABLE_CODE, "SAFETY")
                .orElse(null);
        if (remark == null) {
            return; // 레거시 일보 등 SAFETY 행 자체가 없으면 대상 아님
        }
        String pureContent = stripSafetySummaryPrefix(remark.getContent());
        String newContent = composeSafetyContentForStorage(reportId, pureContent);
        if (!Objects.equals(remark.getContent(), newContent)) {
            // ★ carryOverContent 사용 — 이 자동 재계산은 "사람이 직접 입력"한 것이
            // 아니므로 CREATED_BY/UPDATED_BY(편집자 도장)를 절대 찍지 않는다.
            remark.carryOverContent(newContent);
        }
    }

    /**
     * ★★ 2026-10 추가, DB 영구 저장 개편 — addRemark/updateRemark가 즉시 반환하는
     * RemarkResponse의 content를 "사용자가 입력한 순수 텍스트"로, safetySummaryText를
     * "방금 저장에 사용된 고정문구 스냅샷"으로 분리해 내려준다(SAFETY 행이 아니면
     * 기존과 동일하게 동작). 프론트는 이 응답의 content/remarkId만 사용하므로
     * (safetySummaryText는 다음 조회 시 getRemarksForUser()가 다시 계산해 내려줌),
     * 여기서는 저장 직후 화면 불일치를 막기 위한 최소한의 일관성만 보장한다.
     */
    private RemarkResponse toRemarkResponseWithPureContent(DailyReportRemark remark) {
        RemarkResponse base = RemarkResponse.from(remark);
        boolean isSafetyRow = SPECIAL_NOTE_TABLE_CODE.equals(remark.getTableCode())
                && "SAFETY".equals(remark.getCategory());
        if (!isSafetyRow) {
            return base;
        }
        return base.toBuilder()
                .content(stripSafetySummaryPrefix(remark.getContent()))
                .safetySummaryText(extractSafetySummarySnapshot(remark.getContent()))
                .build();
    }

    /**
     * 특이사항 삭제
     */
    @Transactional
    public void deleteRemark(Long remarkId, Long userId) {
        DailyReportRemark remark = remarkRepository.findById(remarkId)
                .orElseThrow(() -> new EntityNotFoundException("특이사항을 찾을 수 없습니다. ID: " + remarkId));

        validateReportEditable(remark.getDailyReport());
        validateRemarkEditableDate(remark.getDailyReport(), remark.getTableCode());
        validateRemarkOwnership(remark.getTableCode(), remark.getCategory(), userId);
        remarkRepository.delete(remark);
    }

    /**
     * ★★ 2026-09 일반화: tableCode에 등록된 카테고리 목록 중 하나인지 검증
     */
    private void validateSpecialNoteCategory(String tableCode, String category) {
        Map<String, String> categories = specialNoteSpec(tableCode).categories();
        if (category == null || !categories.containsKey(category)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT,
                    "올바르지 않은 구분입니다: " + category);
        }
    }

    /**
     * ★★ 특이사항 분량 제한 검증 (신규 작성) — tableCode 스펙(줄바꿈/글자수 한도)을
     * 사용해 같은 표 안의 행 전체(자신 포함) 합계가 한도를 넘지 않는지 확인한다.
     * 다른 표(tableCode가 다른)의 내용은 전혀 합산 대상이 아니다.
     */
    private void validateSpecialNoteLimits(Long reportId, String tableCode, String category, String content) {
        validateSpecialNoteLimits(reportId, null, tableCode, category, content);
    }

    /**
     * ★★ 특이사항 분량 제한 검증 (수정) — excludeRemarkId: 수정 대상 자신의 기존
     * 레코드는 합산에서 제외하고 새 content로 교체하여 계산한다.
     */
    private void validateSpecialNoteLimits(Long reportId, Long excludeRemarkId, String tableCode,
                                            String category, String content) {
        SpecialNoteSpec spec = specialNoteSpec(tableCode);
        String safeContent = content == null ? "" : content;

        // 1) 한 줄(개행 기준) 길이 제한 — 자신이 입력한 내용만 검사
        for (String line : safeContent.split("\n", -1)) {
            if (line.length() > spec.maxLineLength()) {
                throw new BusinessException(ErrorCode.INVALID_INPUT,
                        String.format("한 줄에 입력 가능한 최대 글자수는 %d자입니다. %d/%d",
                                spec.maxLineLength(), line.length(), spec.maxLineLength()));
            }
        }

        // 2) 같은 표(tableCode)의 행 전체 합산 — 다른 행의 기존 저장 내용 + 이번에 저장하려는 내용
        List<DailyReportRemark> remarks =
                remarkRepository.findByDailyReport_ReportIdAndTableCodeOrderBySortOrderAsc(reportId, tableCode);

        int totalNewlines = 0;
        int totalChars = 0;
        for (DailyReportRemark r : remarks) {
            if (excludeRemarkId != null && excludeRemarkId.equals(r.getRemarkId())) continue;
            String cat = r.getCategory();
            if (category != null && category.equals(cat)) {
                // 같은 카테고리(자기 자신 행) 기존 내용은 새 content로 대체되므로 건너뛴다
                continue;
            }
            // ★★ 2026-10 추가, DB 영구 저장 개편 — SAFETY 행의 DB content는 고정문구
            // 스냅샷이 앞에 붙어 있을 수 있다. 분량 제한은 "사람이 입력하는 분량"만
            // 대상으로 해야 하므로, 다른 행(SAFETY 포함)을 합산할 때도 고정문구는
            // 반드시 제외하고 순수 텍스트만 합산한다.
            boolean otherRowIsSafety = SPECIAL_NOTE_TABLE_CODE.equals(tableCode) && "SAFETY".equals(cat);
            String rawOther = r.getContent() == null ? "" : r.getContent();
            String c = otherRowIsSafety ? stripSafetySummaryPrefix(rawOther) : rawOther;
            totalNewlines += countNewlines(c);
            totalChars += c.length();
        }
        // 자기 자신(이번에 저장할 content)을 합산
        totalNewlines += countNewlines(safeContent);
        totalChars += safeContent.length();

        if (totalNewlines > spec.maxTotalNewlines()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT,
                    String.format("줄바꿈 %d회를 모두 사용했습니다.", spec.maxTotalNewlines()));
        }
        if (totalChars > spec.maxTotalChars()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT,
                    String.format("글자수 %d자 이상 기재할 수 없습니다.", spec.maxTotalChars()));
        }
    }

    private int countNewlines(String s) {
        if (s == null || s.isEmpty()) return 0;
        int count = 0;
        for (int i = 0; i < s.length(); i++) {
            if (s.charAt(i) == '\n') count++;
        }
        return count;
    }

    /**
     * ★★ 셀과 동일한 원칙: 이 표(tableCode)의 이 카테고리(category) 행에 대해
     * 활성 CellAuth로 배정된 담당자만 편집 가능. 담당자가 아예 배정되지 않은
     * 행은 아무도 편집할 수 없다.
     */
    private void validateRemarkOwnership(String tableCode, String category, Long userId) {
        List<CellAuth> auths = cellAuthRepository
                .findAllByUserIdAndTableCodeAndIsActiveTrue(userId, tableCode);
        boolean isOwner = auths.stream().anyMatch(auth -> auth.coversCoord(category));
        if (!isOwner) {
            throw new BusinessException(ErrorCode.ACCESS_DENIED,
                    "해당 특이사항 항목에 대한 편집 권한이 없습니다: " + category);
        }
    }

    /**
     * userId 목록에 해당하는 core_user.USER_NAME(없으면 LOGIN_ID)을 일괄 조회
     * - Architecture Rule #4: core 모듈 Entity를 직접 import하지 않고 native query 사용
     * - ★ package-private(2026-08): 같은 패키지의 CellService가 셀 hover
     *   "최종 저장자" 표시 기능에서 재사용하기 위해 접근 범위를 열어둠
     *   (private → default). 외부 모듈에는 노출되지 않는다.
     */
    @SuppressWarnings("unchecked")
    Map<Long, String> resolveUserNames(Set<Long> userIds) {
        if (userIds == null || userIds.isEmpty()) {
            // ★★ 버그 수정(2026-09) — Map.of()(불변 맵)는 get(null)을 호출하면
            // (내부적으로 Objects.requireNonNull(key)를 먼저 실행하기 때문에)
            // 무조건 NullPointerException을 던진다. 담당자가 아직 배정되지 않고
            // 아무도 저장한 적 없는 이어받기 상태의 특이사항 행(createdBy/updatedBy
            // 모두 null)에 대해 getRemarksForUser()가 userNameMap.get(lastEditorId)
            // (lastEditorId가 null일 수 있음)를 호출하면서 이 문제가 발생했다
            // (TBL_SAFETY_AMOUNT_NOTE/TBL_SAFETY_TREND_NOTE처럼 신규 생성되어
            // 아직 아무도 손대지 않은 표에서 재현됨). HashMap은 null 키 조회 시
            // 안전하게 null을 반환하므로 이를 대신 사용한다.
            return new HashMap<>();
        }
        List<Object[]> rows = entityManager.createNativeQuery(
                        "SELECT user_id, COALESCE(NULLIF(TRIM(user_name), ''), login_id) AS user_name " +
                        "FROM core_user WHERE user_id IN (:ids)")
                .setParameter("ids", userIds)
                .getResultList();

        return rows.stream().collect(Collectors.toMap(
                row -> ((Number) row[0]).longValue(),
                row -> (String) row[1],
                (a, b) -> a
        ));
    }

    // ─────────────────────────────────────────────
    // 이미지 관리
    // ─────────────────────────────────────────────

    /**
     * 이미지 목록 조회
     */
    public List<ImageResponse> getImages(Long reportId) {
        return imageRepository.findByDailyReport_ReportIdOrderBySortOrderAsc(reportId)
                .stream()
                .map(ImageResponse::from)
                .toList();
    }

    /**
     * 일보에 등록된 이미지 개수 (업로드 개수 제한 검증용)
     */
    public long countImages(Long reportId) {
        return imageRepository.countByDailyReport_ReportId(reportId);
    }

    /**
     * ★ 다운로드 전용 — reportId + imageId가 모두 일치하는 이미지 메타 조회
     * (다른 일보의 이미지를 imageId만으로 조회하는 것을 방지)
     */
    public ImageResponse getImageForDownload(Long reportId, Long imageId) {
        DailyReportImage image = imageRepository
                .findByImageIdAndDailyReport_ReportId(imageId, reportId)
                .orElseThrow(() -> new EntityNotFoundException("이미지를 찾을 수 없습니다. ID: " + imageId));
        return ImageResponse.from(image);
    }

    /** 일보당 최대 첨부 이미지 개수 (프론트엔드 MAX_UPLOAD_IMAGES와 동일하게 서버에서도 강제) */
    private static final int MAX_IMAGES_PER_REPORT = 8;

    /**
     * 이미지 메타 저장
     * - ★ 실제 파일 바이너리는 ImageController가 로컬 디스크에 먼저 저장한 뒤,
     *   그 결과(storedPath 등)를 파라미터로 넘겨 이 메서드가 DB 메타 레코드만 생성한다.
     */
    @Transactional
    public ImageResponse addImage(Long reportId, String originalName, String storedPath,
                                  Long fileSize, String contentType, String description,
                                  String tableCode, Long userId) {
        DailyReport report = reportRepository.findById(reportId)
                .orElseThrow(() -> new EntityNotFoundException("일보를 찾을 수 없습니다. ID: " + reportId));

        validateReportEditable(report);
        validateImageEditableDate(report);

        long currentCount = imageRepository.countByDailyReport_ReportId(reportId);
        if (currentCount >= MAX_IMAGES_PER_REPORT) {
            throw new BusinessException(ErrorCode.INVALID_INPUT,
                    String.format("이미지는 일보당 최대 %d장까지 등록할 수 있습니다.", MAX_IMAGES_PER_REPORT));
        }

        int sortOrder = (int) currentCount + 1;

        DailyReportImage image = DailyReportImage.builder()
                .originalName(originalName)
                .storedPath(storedPath)
                .fileSize(fileSize)
                .contentType(contentType)
                .description(description)
                .tableCode(tableCode)
                .sortOrder(sortOrder)
                .uploadedBy(userId)
                .build();

        report.addImage(image);
        imageRepository.save(image);
        return ImageResponse.from(image);
    }

    /**
     * 이미지 설명 수정
     */
    @Transactional
    public ImageResponse updateImageDescription(Long imageId, String description) {
        DailyReportImage image = imageRepository.findById(imageId)
                .orElseThrow(() -> new EntityNotFoundException("이미지를 찾을 수 없습니다. ID: " + imageId));

        validateReportEditable(image.getDailyReport());
        validateImageEditableDate(image.getDailyReport());
        image.updateDescription(description);
        return ImageResponse.from(image);
    }

    /**
     * 이미지 삭제
     * - DB 메타 레코드를 삭제하고, 실제 파일도 함께 지울 수 있도록 storedPath를 반환한다.
     *   (물리 파일 삭제는 ImageController가 이 값을 받아 처리 — 파일시스템 접근은
     *   컨트롤러/전용 헬퍼에서만 하도록 서비스 계층 책임을 분리)
     */
    @Transactional
    public String deleteImage(Long imageId) {
        DailyReportImage image = imageRepository.findById(imageId)
                .orElseThrow(() -> new EntityNotFoundException("이미지를 찾을 수 없습니다. ID: " + imageId));

        validateReportEditable(image.getDailyReport());
        validateImageEditableDate(image.getDailyReport());
        String storedPath = image.getStoredPath();
        imageRepository.delete(image);
        return storedPath;
    }

    // ─────────────────────────────────────────────
    // 내부 헬퍼 메서드
    // ─────────────────────────────────────────────

    /**
     * 8개 기본 표 정의 (표코드/표명/행수/열수) — sortOrder는 배열 순서(index+1)로 결정된다.
     * HTML 원본 기준:
     *   1. 주요 생산 지표 현황 — 10행 15열
     *   2. 제지 재공품 및 야적현황 — 10행 13열
     *   3. 에너지 원단위 — 8행 6열
     *   4. 보일러 운영 현황 — 7행 8열
     * PPT(일일현황보고) 기준 — "세부공장일보 사고 통계" 메뉴 전용 4개 표:
     *   5. 안전사고 발생건수 — 10행 18열
     *   6. 안전사고 손실금액 — 10행 18열
     *   7. 안전사고 연도별 추이 — 14행 12열
     *   8. 안전사고 월별 추이 — 14행 19열
     */
    private static final String[][] TABLE_DEFINITIONS = {
            {"TBL_PRODUCTION_INDEX",       "주요 생산 지표 현황",       "10", "15"},
            {"TBL_INVENTORY",              "제지 재공품 및 야적현황",   "10", "13"},
            {"TBL_ENERGY",                 "에너지 원단위",             "8",  "6"},
            {"TBL_BOILER",                 "보일러 운영 현황",          "7",  "8"},
            {"TBL_SAFETY_INCIDENT_COUNT",  "안전사고 발생건수",         "10", "18"},
            {"TBL_SAFETY_INCIDENT_AMOUNT", "안전사고 손실금액",         "10", "18"},
            {"TBL_SAFETY_YEARLY_TREND",    "안전사고 연도별 추이",      "14", "12"},
            {"TBL_SAFETY_MONTHLY_TREND",   "안전사고 월별 추이",        "14", "19"},
    };

    /** 8개 기본 표 구조 생성 (신규 일보 자동 생성 시) */
    private void createDefaultTables(DailyReport report, Map<String, String> previousValues) {
        // ★★★ 2026-12 — 표5/6(사고통계)만 "표 단위" 이어받기 값으로 override.
        // 표1~4/7/8의 previousValues는 전혀 손대지 않는다(기존 findPreviousCellValues
        // 결과 그대로 사용) — 표5/6 key만 덮어쓰거나(override) 새로 추가한다.
        Map<String, String> effectiveValues = mergeWithSafetyIncidentCarryOver(
                previousValues, report.getReportDate());
        for (int i = 0; i < TABLE_DEFINITIONS.length; i++) {
            DailyReportTable table = buildDefaultTable(TABLE_DEFINITIONS[i], i + 1);
            report.addTable(table);
            populateAndSyncNewTable(table, report.getReportDate(), effectiveValues);
        }
    }

    /**
     * ★★★ 2026-12 신규 — previousValues(표1~4/7/8 포함 기존 일보 단위 이어받기
     * 결과) 맵에서 표5/6(TBL_SAFETY_INCIDENT_COUNT/AMOUNT) 관련 key만
     * findPreviousCellValuesForSafetyIncident()의 "표 단위" 결과로 교체한다.
     *
     * - 원본 previousValues 맵 자체는 변경하지 않고 새 맵을 반환한다(불변성 유지,
     *   호출측이 같은 previousValues를 다른 곳에서 재사용해도 안전).
     * - 표1~4/7/8 key는 100% 원본 그대로 유지된다.
     */
    private Map<String, String> mergeWithSafetyIncidentCarryOver(
            Map<String, String> previousValues, LocalDate reportDate) {
        Map<String, String> merged = new LinkedHashMap<>(previousValues);
        for (String tableCode : SAFETY_INCIDENT_LATEST_VALUE_TABLE_CODES) {
            merged.keySet().removeIf(key -> key.startsWith(tableCode + ":"));
        }
        merged.putAll(findPreviousCellValuesForSafetyIncident(reportDate));
        return merged;
    }

    /**
     * ★★★ 2026-12 신규 — 사고통계(표5/6) 전용 "표 단위" 값 이어받기.
     *
     * 표1~4/7/8(및 기존 findPreviousCellValues 전체 흐름)은 이 메서드를 전혀
     * 거치지 않는다 — 기존 코드는 1바이트도 수정하지 않았다. populateAndSyncNewTable()
     * 호출 직후, 표5/6 2개 표에 한해서만 이 메서드의 결과로 해당 2개 표코드의
     * carry-over 값을 덮어쓴다(override).
     *
     * [일보 단위 → 표 단위 전환] 기존 findPreviousCellValues()는 daily_report
     * 테이블만 보고 "REPORT_DATE가 가장 가까운 직전 일보" 1건을 확정한 뒤 그
     * 일보 안에 표가 있는지 찾는다 — 그 일보에 하필 표5/6이 아직 없으면(구
     * 일보에 표가 뒤늦게 백필된 경우 등) 더 과거로 재탐색하지 않고 그대로
     * 누락된다(2026-12 운영 확인: 12/30·12/31 공란 버그의 근본 원인). 이
     * 메서드는 daily_report_table을 직접 기준으로 "이 tableCode의 표가 실제로
     * 존재하는 가장 가까운 과거 표" 1건을 바로 찾아 이 결함을 제거한다.
     *
     * [REPORT_DATE 최근접 → LAST_EDITED_AT 최근접 전환] "같은 월 내 전파"
     * 설계(표5/6은 '가장 마지막에 수정한 값'이 항상 이김, 날짜 순서 무관)에
     * 따라, 찾아낸 직전 표가 reportDate와 같은 YearMonth에 속한다면
     * REPORT_DATE가 아니라 그 표 안에서 "LAST_EDITED_AT이 가장 최근인 DATA
     * 셀의 입력 시각"을 기준으로 소스를 재확정한다 — 생성 순서가 뒤섞여도
     * (예: 12/19가 12/27보다 먼저 생성) 항상 "가장 최근에 사람이 수정한 값"을
     * 이어받도록 보장한다. 월이 다르면(직전 표가 reportDate의 전월 이전)
     * 기존 월 경계 리셋 정책(MONTH_RESET_LIVE_COORDS)을 그대로 적용한다.
     *
     * @return key = "tableCode:excelCoord", value = 이어받을 값. 표가 전혀
     *         존재하지 않으면 빈 맵.
     */
    private Map<String, String> findPreviousCellValuesForSafetyIncident(LocalDate reportDate) {
        Map<String, String> result = new LinkedHashMap<>();
        for (String tableCode : SAFETY_INCIDENT_LATEST_VALUE_TABLE_CODES) {
            DailyReportTable sourceTable = tableRepository
                    .findTopByTableCodeAndDailyReport_ReportDateLessThanOrderByDailyReport_ReportDateDesc(
                            tableCode, reportDate)
                    .orElse(null);
            if (sourceTable == null) {
                continue; // 이 tableCode의 표가 과거에 전혀 존재하지 않음 — 이어받을 값 없음
            }

            boolean sameMonth = YearMonth.from(sourceTable.getDailyReport().getReportDate())
                    .equals(YearMonth.from(reportDate));
            if (sameMonth) {
                // ★ 같은 월이면 "그 달에서 LAST_EDITED_AT이 가장 최근인 표"를
                //   한번 더 찾아 소스를 교체한다(생성 순서 역전 방어).
                DailyReportTable latestEditedTable = findLatestEditedSafetyIncidentTableInMonth(
                        tableCode, reportDate, YearMonth.from(reportDate));
                if (latestEditedTable != null) {
                    sourceTable = latestEditedTable;
                }
            }

            boolean monthChanged = !YearMonth.from(sourceTable.getDailyReport().getReportDate())
                    .equals(YearMonth.from(reportDate));
            for (DailyReportCell cell : sourceTable.getCells()) {
                if (!"DATA".equals(cell.getCellType())) {
                    continue;
                }
                if (cell.getCellValue() == null || cell.getCellValue().isBlank()) {
                    continue;
                }
                if (cell.getExcelCoord() == null) {
                    continue;
                }
                if (monthChanged && DefaultCellTemplate.MONTH_RESET_LIVE_COORDS
                        .contains(DefaultCellTemplate.monthResetKey(tableCode, cell.getColIndex()))) {
                    continue; // 월이 바뀌었고 "당월" 라이브 컬럼이면 이어받지 않음(0으로 시작)
                }
                result.put(carryOverKey(tableCode, cell.getExcelCoord()), cell.getCellValue());
            }
        }
        return result;
    }

    /**
     * ★★★ 2026-12 신규 — targetMonth(YearMonth) 범위 내에서, tableCode의 표 중
     * "DATA 셀의 LAST_EDITED_AT이 가장 최근인" 표를 찾는다(reportDate 미포함,
     * 그보다 이전 날짜만 대상 — 아직 생성되지 않은 미래 자신은 제외).
     *
     * [판단 기준] 표 전체에서 하나라도 사람이 직접 입력한 흔적(LAST_EDITOR_ID
     * 존재)이 있는 DATA 셀의 LAST_EDITED_AT 중 최댓값을 그 표의 "최종 수정
     * 시각"으로 간주한다. 아무도 직접 입력한 적 없는(이어받기만 된) 표는
     * LAST_EDITED_AT이 전부 null이므로 비교 대상에서 제외된다 — 이 경우
     * REPORT_DATE 최근접 결과(호출측의 sourceTable)를 그대로 사용한다.
     *
     * @return 가장 최근에 수정된 표. 비교 가능한 표가 하나도 없으면 null
     *         (호출측이 기존 REPORT_DATE 최근접 결과를 유지).
     */
    private DailyReportTable findLatestEditedSafetyIncidentTableInMonth(
            String tableCode, LocalDate reportDate, YearMonth targetMonth) {
        List<DailyReportTable> candidates = tableRepository.findSameMonthTablesAfterDate(
                tableCode, targetMonth.atDay(1).minusDays(1), targetMonth.atDay(1), reportDate.minusDays(1));
        DailyReportTable best = null;
        LocalDateTime bestEditedAt = null;
        for (DailyReportTable candidate : candidates) {
            for (DailyReportCell cell : candidate.getCells()) {
                if (!"DATA".equals(cell.getCellType()) || cell.getLastEditedAt() == null) {
                    continue;
                }
                if (bestEditedAt == null || cell.getLastEditedAt().isAfter(bestEditedAt)) {
                    bestEditedAt = cell.getLastEditedAt();
                    best = candidate;
                }
            }
        }
        return best;
    }

    /**
     * ★★ 기존 일보(이 기능 배포 이전에 이미 생성되어 있던 report row)에 표 자체가
     *   통째로 누락되어 있으면(예: 신규 표4개 추가 배포 이전에 만들어진 과거/미래 일보)
     *   보충 생성한다. {@code cellsMissing}(표는 있는데 셀만 빈 경우) 케이스와 달리
     *   이 케이스는 report.getTables()에 해당 tableCode 자체가 없는 경우를 다룬다.
     *
     * @return 실제로 표가 추가되었으면 true (호출측에서 저장 필요 여부 판단용)
     */
    private boolean addMissingTablesToExistingReport(DailyReport report, Map<String, String> previousValues) {
        Set<String> existingCodes = report.getTables().stream()
                .map(DailyReportTable::getTableCode)
                .collect(Collectors.toSet());
        // ★★★ 2026-12 — createDefaultTables()와 동일하게, 표5/6만 "표 단위"
        // 이어받기 값으로 override한다(표1~4/7/8 previousValues는 무수정).
        Map<String, String> effectiveValues = mergeWithSafetyIncidentCarryOver(
                previousValues, report.getReportDate());
        boolean added = false;
        for (int i = 0; i < TABLE_DEFINITIONS.length; i++) {
            String code = TABLE_DEFINITIONS[i][0];
            if (existingCodes.contains(code)) {
                continue;
            }
            DailyReportTable table = buildDefaultTable(TABLE_DEFINITIONS[i], i + 1);
            report.addTable(table);
            populateAndSyncNewTable(table, report.getReportDate(), effectiveValues);
            added = true;
        }
        return added;
    }

    private DailyReportTable buildDefaultTable(String[] def, int sortOrder) {
        return DailyReportTable.builder()
                .tableCode(def[0])
                .tableName(def[1])
                .sortOrder(sortOrder)
                .rowCount(Integer.parseInt(def[2]))
                .colCount(Integer.parseInt(def[3]))
                .build();
    }

    /** 표 1개에 기본 셀 생성 + 값 이어받기 + 담당자(OWNER) 동기화를 공통 수행 */
    private void populateAndSyncNewTable(DailyReportTable table, LocalDate reportDate,
                                          Map<String, String> previousValues) {
        // 기본 셀(HEADER + READONLY + DATA) 생성 — 프론트엔드 표 렌더링에 필수
        // ★ 담당자(OWNER_IDS/OWNER_NAMES)는 하드코딩하지 않음 — 항상 NULL로 시작
        // ★ 표1/표2 "진짜 값 롤링" — 과거 달의 월말 실측값을 DB에서 조회하는
        //   콜백(historicalValueLookup)을 넘긴다 (커트오프 이전 달은 템플릿
        //   내부에서 실측 조회를 시도하지 않고 하드코딩 샘플로 대체하므로
        //   이 콜백은 호출되지 않음)
        DefaultCellTemplate.populateDefaultCells(table, reportDate, historicalValueLookup(), historicalYearlyValueLookup());
        // ★ 값 이어받기: 직전 일보에 입력되어 있던 DATA 셀 값을 새 표의 초기값으로 반영
        applyCarriedOverValues(table, previousValues);
        // ★ 생성 즉시 현재 활성 CellAuth 담당자를 반영 (코드 수정/재배포 불필요)
        cellOwnershipSyncService.applyCurrentOwnersToNewTable(table);
    }

    /**
     * ★ 표1/표2 롤링 과거 컬럼의 실측(월말 대표값=누적값) 조회 콜백 생성.
     *
     * - {@link DefaultCellTemplate}이 커트오프(2026-07-22) 이후 달에 대해서만
     *   이 콜백을 호출한다 — 커트오프 이전 달은 이 메서드에 도달하지 않는다.
     * - "그 달의 월말 대표값"은 해당 연월 범위 내에서 가장 최근 날짜에 기록된
     *   실측(라이브 DATA 컬럼) 값으로 정의한다(사용자 확인: 월말값=그 달의
     *   누적/대표값). 조회 시작일은 커트오프 날짜로 하한을 두어, 월초가
     *   커트오프보다 이르더라도 커트오프 이전 데이터는 절대 사용하지 않는다.
     *
     * ★★ 2026-12 추가 — 사고통계(표5/6, SAFETY_INCIDENT_AUTOSUM_TABLE_CODES)는
     * 위 "빈 값은 건너뛰고 직전 유효값 사용" 정책을 적용하지 않는다. 사고통계
     * "당월" 입력 컬럼은 측정 누락이 아니라 그때그때 사람이 확정한 최신 집계
     * 상태 그 자체이므로, 그 달 범위 내에서 "날짜가 가장 최근인 셀"을 값이
     * 비어 있어도 그대로 그 달의 대표값으로 사용해야 한다(운영 확인된 버그:
     * 담당자가 월말에 값을 빈 값으로 정정했는데 그 이전 날짜의 과거값이 전월
     * 헤더에 잘못 표시됨). {@link CellService#SAFETY_INCIDENT_AUTOSUM_TABLE_CODES}와
     * 동일한 표코드 집합이어야 한다.
     */
    private DefaultCellTemplate.HistoricalValueLookup historicalValueLookup() {
        return (tableCode, rowIndex, liveColIndex, targetMonth) -> {
            LocalDate monthStart = targetMonth.atDay(1);
            LocalDate monthEnd = targetMonth.atEndOfMonth();
            LocalDate rangeStart = monthStart.isBefore(DefaultCellTemplate.FEATURE_CUTOFF_DATE)
                    ? DefaultCellTemplate.FEATURE_CUTOFF_DATE
                    : monthStart;
            if (rangeStart.isAfter(monthEnd)) {
                return null; // 이론상 도달 불가 (호출측이 커트오프 이전 달을 걸러냄)
            }
            if (SAFETY_INCIDENT_LATEST_VALUE_TABLE_CODES.contains(tableCode)) {
                List<DailyReportCell> candidates = cellRepository.findMonthlyValueCandidatesIncludingBlank(
                        tableCode, rowIndex, liveColIndex, rangeStart, monthEnd);
                return candidates.isEmpty() ? null : candidates.get(0).getCellValue();
            }
            List<DailyReportCell> candidates = cellRepository.findMonthlyValueCandidates(
                    tableCode, rowIndex, liveColIndex, rangeStart, monthEnd);
            return candidates.isEmpty() ? null : candidates.get(0).getCellValue();
        };
    }

    /**
     * ★ 표7(안전사고 연도별 추이) 롤링 과거 컬럼의 실측(연말 대표값=연간 누적값)
     *   조회 콜백 생성.
     *
     * - 표5/6과 마찬가지로 신규 기능이라 FEATURE_CUTOFF_DATE 커트오프를 두지 않고
     *   항상 조회를 시도한다.
     * - "그 연도의 대표값"은 해당 연도(1/1~12/31) 범위 내에서 가장 최근 날짜에
     *   기록된 실측(라이브 DATA 컬럼) 값으로 정의한다 (표1/표2의 월말 대표값과
     *   동일한 원리를 연 단위로 적용).
     */
    private DefaultCellTemplate.HistoricalYearlyValueLookup historicalYearlyValueLookup() {
        return (tableCode, rowIndex, liveColIndex, targetYear) -> {
            List<DailyReportCell> candidates = cellRepository.findYearlyValueCandidates(
                    tableCode, rowIndex, liveColIndex, targetYear);
            return candidates.isEmpty() ? null : candidates.get(0).getCellValue();
        };
    }

    /**
     * ★ 값 이어받기(carry-over) — 주어진 날짜 이전(과거)의 가장 최근 일보에서
     *   모든 표의 DATA 셀 값을 (tableCode + excelCoord) 키로 모아 반환한다.
     *
     * - HEADER/READONLY 셀은 대상이 아니며, DefaultCellTemplate이 자체적으로
     *   고정값을 채우므로 여기서는 조회조차 하지 않는다 (findEditableCellsByTableId는
     *   cellType='DATA' 조건이 있어 자동으로 제외됨 — 단, 이 메서드는 표 단위가
     *   아니라 일보 전체 단위 조회이므로 findDataCellsByTableCode가 아닌
     *   report.getTables() 순회로 직접 필터링한다).
     * - 빈 값("")이나 null인 셀은 이어받을 필요가 없으므로 맵에서 제외한다.
     * - ★★ 2026-10 추가: 직전 일보와 월(YearMonth)이 다를 경우, 사고통계
     *   "당월" 컬럼(DefaultCellTemplate.MONTH_RESET_LIVE_COORDS)은 이어받기
     *   대상에서 제외한다. 표1/표2의 "실측 누적" 컬럼과 달리 표5/6/8의 "당월"
     *   컬럼은 그 달의 신규 집계이므로, 새 달이 시작되면 항상 빈 값(0)으로
     *   시작해야 한다. (과거월 헤더의 실측 조회(historicalValueLookup 등)는
     *   이 맵과 무관한 별도 메커니즘이라 영향받지 않는다.)
     *
     * @return key = "tableCode:excelCoord", value = 직전 일보에 입력된 값
     */
    private Map<String, String> findPreviousCellValues(LocalDate reportDate) {
        Optional<DailyReport> previous = reportRepository
                .findTopByReportDateLessThanOrderByReportDateDesc(reportDate);
        if (previous.isEmpty()) {
            return Map.of();
        }

        boolean monthChanged = !YearMonth.from(reportDate)
                .equals(YearMonth.from(previous.get().getReportDate()));

        return previous.get().getTables().stream()
                .flatMap(table -> table.getCells().stream()
                        .filter(cell -> "DATA".equals(cell.getCellType()))
                        .filter(cell -> cell.getCellValue() != null && !cell.getCellValue().isBlank())
                        .filter(cell -> cell.getExcelCoord() != null)
                        .filter(cell -> !monthChanged || !DefaultCellTemplate.MONTH_RESET_LIVE_COORDS
                                .contains(DefaultCellTemplate.monthResetKey(table.getTableCode(), cell.getColIndex())))
                        .map(cell -> Map.entry(
                                carryOverKey(table.getTableCode(), cell.getExcelCoord()),
                                cell.getCellValue())))
                // 동일 키가 중복될 경우(이론상 발생하지 않아야 하나 방어적으로) 나중 값 우선
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue,
                        (existing, replacement) -> replacement));
    }

    /**
     * ★ 값 이어받기 — 새로 생성된 표의 DATA 셀 중, previousValues 맵에 대응하는
     *   값이 있는 셀에 한해 초기값을 채워 넣는다.
     *
     * - DefaultCellTemplate이 생성한 직후의 셀은 항상 cellValue=""(빈 값)이므로,
     *   "이미 값이 있는 셀을 덮어쓸 위험"은 이 호출 시점에는 없다. 그래도 향후
     *   호출 순서가 바뀔 가능성에 대비해 방어적으로 빈 값인 셀만 채운다.
     * - HEADER/READONLY 셀은 cellType이 DATA가 아니므로 자동으로 건너뛴다.
     * - 수정자(LAST_EDITOR_ID)/수정일시(LAST_EDITED_AT)는 절대 건드리지 않는다
     *   (carryOverValue()가 값만 변경) — 오늘 아직 누구도 입력하지 않았다는
     *   사실은 그대로 유지된다.
     */
    private void applyCarriedOverValues(DailyReportTable table, Map<String, String> previousValues) {
        if (previousValues.isEmpty()) {
            return;
        }
        for (DailyReportCell cell : table.getCells()) {
            if (!"DATA".equals(cell.getCellType())) {
                continue;
            }
            if (cell.getCellValue() != null && !cell.getCellValue().isBlank()) {
                continue; // 이미 값이 있으면 덮어쓰지 않음
            }
            String key = carryOverKey(table.getTableCode(), cell.getExcelCoord());
            String previousValue = previousValues.get(key);
            if (previousValue != null) {
                cell.carryOverValue(previousValue);
            }
        }
    }

    private String carryOverKey(String tableCode, String excelCoord) {
        return tableCode + ":" + excelCoord;
    }

    // ─────────────────────────────────────────────
    // 특이사항 값 이어받기 / 값 전파 (2026-08 추가, 셀과 동일한 2단계 원리)
    // ─────────────────────────────────────────────

    /**
     * ★ 값 이어받기(carry-over) — 주어진 날짜 이전(과거)의 가장 최근 일보에서
     *   사업부(category)별 특이사항 내용을 모아 반환한다. {@link #findPreviousCellValues}와
     *   동일한 원리이며, 셀과 마찬가지로 "누가 입력했는지(사람/이어받기)"와 무관하게
     *   비어있지 않은 내용은 모두 이어받기 후보가 된다.
     *
     * ★★ 2026-09: tableCode로 스코프 — 사고 통계 특이사항표(TBL_SAFETY_AMOUNT_NOTE 등)가
     * TBL_SPECIAL_NOTE와 카테고리 코드(PAPER/TISSUE/PAD)를 재사용하므로, tableCode
     * 없이 조회하면 서로 다른 표의 값이 뒤섞인다.
     *
     * @return key = 사업부/카테고리 코드, value = 직전 일보에 입력된 내용
     */
    private Map<String, String> findPreviousRemarkValues(LocalDate reportDate, String tableCode) {
        Optional<DailyReport> previous = reportRepository
                .findTopByReportDateLessThanOrderByReportDateDesc(reportDate);
        if (previous.isEmpty()) {
            return Map.of();
        }
        return remarkRepository.findByDailyReport_ReportIdAndTableCodeOrderBySortOrderAsc(
                        previous.get().getReportId(), tableCode)
                .stream()
                .filter(r -> r.getContent() != null && !r.getContent().isBlank())
                .collect(Collectors.toMap(DailyReportRemark::getCategory, DailyReportRemark::getContent,
                        (existing, replacement) -> replacement));
    }

    /**
     * ★ 값 이어받기 — 셀의 {@link #createDefaultTables}/{@link #applyCarriedOverValues}와
     *   동일한 원리를 특이사항 5개 사업부 행에 적용한다. 이미 존재하는 카테고리 행은
     *   건드리지 않고(기존 입력 보존), 아직 없는 카테고리 행만 새로 만들어 직전 일보의
     *   내용을 초기값으로 반영한다. CREATED_BY는 null로 두어 "이어받기 상태, 아직 사람이
     *   직접 입력한 적 없음"을 표시한다(셀의 LAST_EDITOR_ID null과 동일한 의미).
     *
     * - 신규 일보 생성 시(모든 카테고리 누락) 5개 행이 전부 새로 만들어진다.
     * - 이 기능 배포 이전에 만들어진 기존 일보를 다시 열었을 때는 누락된 카테고리만
     *   보충한다(이미 사람이 입력해 둔 다른 카테고리 행은 그대로 유지).
     */
    private void ensureDefaultRemarks(DailyReport report, String tableCode, Map<String, String> categories,
                                       Map<String, String> previousValues) {
        Set<String> existingCategories = report.getRemarks().stream()
                .filter(r -> tableCode.equals(r.getTableCode()))
                .map(DailyReportRemark::getCategory)
                .collect(Collectors.toSet());
        int sortOrder = report.getRemarks().size();
        for (String category : categories.keySet()) {
            if (existingCategories.contains(category)) {
                continue;
            }
            sortOrder++;
            DailyReportRemark remark = DailyReportRemark.builder()
                    .tableCode(tableCode)
                    .category(category)
                    .content(previousValues.getOrDefault(category, ""))
                    .sortOrder(sortOrder)
                    .createdBy(null) // ★ 이어받기 상태 — 아직 사람이 직접 입력한 적 없음
                    .build();
            report.addRemark(remark);
        }
    }

    /**
     * ★★ 2026-09: tableCode별 SpecialNoteSpec.categories() 정의 순서 기준 카테고리
     * 코드의 고정 정렬 순서(1부터 시작). tableCode마다 카테고리 집합이 다르므로
     * (예: TBL_SAFETY_TREND_NOTE는 ALL 하나뿐) 반드시 tableCode를 받아야 한다.
     */
    private int sortOrderOfCategory(String tableCode, String category) {
        Map<String, String> categories = specialNoteSpec(tableCode).categories();
        int i = 1;
        for (String c : categories.keySet()) {
            if (c.equals(category)) {
                return i;
            }
            i++;
        }
        return categories.size() + 1; // 이론상 도달 불가 (category는 항상 유효한 값)
    }

    /**
     * ★★ 값 전파(forward propagation, 2026-08 추가) — {@link CellService#propagateValueForward}와
     * 완전히 동일한 원리를 특이사항에 적용한다. 특이사항을 저장할 때마다 그 날짜
     * "다음"에 이미 존재하는 일보들을 날짜 순서대로 순회하며, 동일 사업부(category)
     * 행이 아직 사람이 직접 입력한 적 없는(CREATED_BY가 null인, 즉 이어받기 상태
     * 그대로인) 상태라면 방금 저장한 내용으로 갱신하고 계속 다음 날짜로 전파한다.
     *
     * 어느 미래 일보에서든 그 행에 사람이 이미 직접 내용을 입력해 둔 경우
     * (CREATED_BY != null)라면 — 예: 특정 날짜에 특이사항을 미리 입력해 둔 경우 —
     * 그 값은 의도적인 사전 입력/오버라이드이므로 그 시점에서 전파를 멈추고 절대
     * 덮어쓰지 않는다.
     *
     * ※ 이 기능 배포 이전에 만들어진 미래 일보는 해당 사업부 행 자체가 없을 수
     *   있으므로, 없으면 이어받기 상태의 새 행을 만들어 전파를 계속한다.
     * ※ {@link DailyReportRemark#carryOverContent}를 사용하므로 CREATED_BY/UPDATED_BY는
     *   변경되지 않는다 — 여전히 "이어받은 값일 뿐 아직 아무도 직접 입력하지 않았다"는
     *   상태가 그대로 유지된다.
     * ※ 무한 루프/과도한 조회 방지를 위해 최대 366일(약 1년)까지만 전파한다.
     */
    private void propagateRemarkForward(LocalDate fromDate, String tableCode, String category, String newContent) {
        // ★★ 2026-10 추가, DB 영구 저장 개편 — SAFETY 행은 전파되는 미래 일보마다
        // "그 미래 일보 자신의 날짜" 기준으로 고정문구 스냅샷을 다시 계산해
        // newContent(순수 텍스트) 앞에 붙여 저장해야 한다(날짜가 다르면 월이 다를 수
        // 있고, 표5/6 값도 다르므로 같은 스냅샷을 그대로 복사하면 안 된다).
        boolean isSafetyRow = SPECIAL_NOTE_TABLE_CODE.equals(tableCode) && "SAFETY".equals(category);

        LocalDate cursor = fromDate;
        for (int hop = 0; hop < 366; hop++) {
            DailyReport nextReport = reportRepository
                    .findTopByReportDateGreaterThanOrderByReportDateAsc(cursor)
                    .orElse(null);
            if (nextReport == null) {
                break; // 더 이상 미래에 생성된 일보가 없음
            }
            cursor = nextReport.getReportDate();

            String contentForThisHop = isSafetyRow
                    ? composeSafetyContentForStorage(nextReport.getReportId(), newContent)
                    : newContent;

            DailyReportRemark nextRemark = remarkRepository
                    .findByDailyReport_ReportIdAndTableCodeAndCategory(nextReport.getReportId(), tableCode, category)
                    .orElse(null);

            if (nextRemark == null) {
                // 이 기능 배포 이전에 만들어진 미래 일보 등, 해당 사업부 행이 아직 없는
                // 경우 — 이어받기 상태의 새 행을 만들어 전파를 계속한다.
                DailyReportRemark created = DailyReportRemark.builder()
                        .tableCode(tableCode)
                        .category(category)
                        .content(contentForThisHop)
                        .sortOrder(sortOrderOfCategory(tableCode, category))
                        .createdBy(null)
                        .build();
                nextReport.addRemark(created);
                remarkRepository.save(created);
                continue; // 이 행도 여전히 "이어받기 상태" — 계속 다음 날짜로 전파
            }

            if (nextRemark.getCreatedBy() != null) {
                break; // 이미 사람이 직접 입력해 둔 값 — 의도적 오버라이드이므로 전파 중단
            }

            if (!Objects.equals(nextRemark.getContent(), contentForThisHop)) {
                nextRemark.carryOverContent(contentForThisHop);
            }
            // 이 행은 여전히 "이어받기 상태" — 계속 다음 날짜로 전파
        }
    }

    /**
     * 상태 전환 유효성 검증
     */
    private void validateStatusTransition(String currentStatus, String newStatus) {
        boolean valid = switch (currentStatus) {
            case "DRAFT" -> "SUBMITTED".equals(newStatus);
            case "SUBMITTED" -> "CONFIRMED".equals(newStatus) || "DRAFT".equals(newStatus);
            case "CONFIRMED" -> false; // 확정 후 변경 불가
            default -> false;
        };

        if (!valid) {
            throw new BusinessException(ErrorCode.INVALID_INPUT,
                    "잘못된 상태 전환입니다: " + currentStatus + " → " + newStatus);
        }
    }

    /**
     * 일보가 편집 가능 상태인지 검증 (CONFIRMED이면 수정 불가)
     */
    private void validateReportEditable(DailyReport report) {
        if ("CONFIRMED".equals(report.getStatus())) {
            throw new BusinessException(ErrorCode.INVALID_INPUT,
                    "확정된 일보는 수정할 수 없습니다.");
        }
    }

    /**
     * ★★ 이미지 첨부(업로드/삭제/설명수정)는 "어제 이후(어제/오늘/미래 전체)" 날짜의
     * 일보에서만 허용한다 — 셀 편집 가능 기간(CellService.isCellEditableForUser)과
     * 동일한 기준(2026-08: 미래 전역 편집 허용으로 확장). 그 이전(어제보다 이전)의
     * 과거 일보의 이미지는 화면에는 계속 표시되지만(조회+다운로드는 항상 가능)
     * 추가/삭제/설명수정은 서버에서 거부한다.
     */
    private void validateImageEditableDate(DailyReport report) {
        if (!isEditableReportDate(report.getReportDate())) {
            throw new BusinessException(ErrorCode.ACCESS_DENIED,
                    "이미지는 어제 이후(어제/오늘/미래) 날짜의 일보에서만 등록/삭제할 수 있습니다. 그 이전 과거 날짜는 다운로드만 가능합니다.");
        }
    }

    /**
     * ★★★★★★ 사고통계 페이지(표9/10 특이사항) 표코드 — 2026-09 "과거/현재/미래
     * 전부 수정 가능" 정책 적용 대상. TBL_SPECIAL_NOTE(표1~4 특이사항)는
     * 기존 날짜 제한 정책을 그대로 유지한다.
     */
    private static final Set<String> SAFETY_STATS_NOTE_TABLE_CODES = Set.of(
            SAFETY_AMOUNT_NOTE_TABLE_CODE,
            SAFETY_TREND_NOTE_TABLE_CODE
    );

    /**
     * ★★ 2026-12 추가 — 사고통계 발생건수/손실금액 표(표5/6). 전월/전전월 롤링
     * 헤더 "월 대표값" 조회 시, 표1/표2와 달리 빈 값을 건너뛰지 않고 그 달의
     * "가장 최근 날짜" 셀을 값이 비어 있어도 그대로 사용한다(historicalValueLookup
     * 참고). {@link com.company.module.dailyreport.service.CellService}의
     * SAFETY_INCIDENT_AUTOSUM_TABLE_CODES와 반드시 동일하게 유지해야 한다.
     */
    private static final Set<String> SAFETY_INCIDENT_LATEST_VALUE_TABLE_CODES = Set.of(
            "TBL_SAFETY_INCIDENT_COUNT",
            "TBL_SAFETY_INCIDENT_AMOUNT"
    );

    /**
     * ★★ 특이사항(등록/수정/삭제)도 셀·이미지와 동일하게 "어제 이후(어제/오늘/미래
     * 전체)" 날짜의 일보에서만 허용한다. 그 이전 과거 일보의 특이사항은 조회는
     * 항상 가능하지만 등록/수정/삭제는 서버에서 거부한다.
     * (하위 호환 오버로드 — TBL_SPECIAL_NOTE 등 일반 특이사항 전용, 날짜 제한 적용)
     */
    private void validateRemarkEditableDate(DailyReport report) {
        if (!isEditableReportDate(report.getReportDate())) {
            throw new BusinessException(ErrorCode.ACCESS_DENIED,
                    "특이사항은 어제 이후(어제/오늘/미래) 날짜의 일보에서만 등록/수정할 수 있습니다.");
        }
    }

    /**
     * ★★★★★★ 2026-09: tableCode를 받아 사고통계 특이사항표(표9/10,
     * SAFETY_STATS_NOTE_TABLE_CODES)인 경우에는 날짜 제한을 완전히 건너뛴다
     * (과거/현재/미래 전부 수정 가능). 그 외(TBL_SPECIAL_NOTE 등)는 기존
     * 날짜 제한 정책을 그대로 적용한다.
     */
    private void validateRemarkEditableDate(DailyReport report, String tableCode) {
        if (SAFETY_STATS_NOTE_TABLE_CODES.contains(tableCode)) {
            return;
        }
        validateRemarkEditableDate(report);
    }

    /**
     * 어제 이후(어제/오늘/미래 전체) + 매월 말일 날짜인지 판정
     * (CellService.isCellEditableForUser와 동일한 기준 — 어제보다 이전의
     * 과거는 그 달의 말일이 아닌 한 차단하고, 미래는 제한하지 않는다)
     */
    private boolean isEditableReportDate(LocalDate date) {
        if (date == null) return false;
        LocalDate yesterday = LocalDate.now().minusDays(1);
        if (!date.isBefore(yesterday)) {
            return true;
        }
        return isLastDayOfMonth(date);
    }

    /**
     * ★ 매월 말일 판정 (2026-08 추가) — CellService.isLastDayOfMonth와 동일한
     * 기준으로 독립 계산한다.
     */
    private boolean isLastDayOfMonth(LocalDate date) {
        return date != null && date.getDayOfMonth() == date.lengthOfMonth();
    }

    // ─────────────────────────────────────────────
    // ★★ 게시판(공장일보/세부공장일보) 재업로드 요청 (2026-08 신규)
    // ─────────────────────────────────────────────

    /**
     * "수정" 흐름(저장 구간 05:00:00~08:09:59 이외의 모든 시간)에서 값을 저장했을 때,
     * 사용자가 선택한 게시판 구분에 따라 daily_batchjob에 재업로드 요청 행을 1건
     * INSERT한다.
     *
     * ★★ 서버 측 시간 재검증(2026-08): 프론트엔드가 저장 구간 여부를 자체 판단해
     * "저장" 버튼일 때는 이 API를 호출조차 하지 않지만, 클라이언트 시계 조작/오차로
     * 인해 저장 구간(05:00:00~08:09:59) 중에 이 API가 호출되는 것을 서버에서도
     * 한 번 더 차단한다 — 저장 구간에는 daily_batchjob을 절대 참조/적재하지 않아야
     * 하기 때문이다.
     *
     * ※ 이 메서드는 요청 등록만 담당하며, 실제 게시판 갱신은 별도 PC에서
     *   동작하는 배치 시스템이 이 테이블을 5초 주기로 폴링하여 처리한다.
     *   CREATE_YN/RESULT_VALUE 등 처리 결과 필드는 그 배치 시스템만 갱신하므로
     *   이 메서드는 항상 CREATE_YN='N'(대기 상태)으로만 INSERT한다.
     *
     * @param reportId  대상 일보 ID (BATCH_DATE 산출용)
     * @param batchType "1"(공장일보) / "2"(세부공장일보) / "3"(모두)
     * @param userId    요청자 (core_user FK)
     */
    @Transactional
    public void requestBatchJob(Long reportId, String batchType, Long userId) {
        if (isWithinSaveWindow()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT,
                    "저장 시간대(05:00~08:09:59)에는 게시판 재업로드 요청을 등록할 수 없습니다.");
        }

        DailyReport report = reportRepository.findById(reportId)
                .orElseThrow(() -> new EntityNotFoundException("일보를 찾을 수 없습니다. ID: " + reportId));

        // ★ 2026-08: BATCH_DATE는 daily_report.REPORT_DATE와 동일한 DATE 타입으로
        //   통일되어 있으므로, 문자열 변환 없이 report.getReportDate()(LocalDate)를 그대로 사용한다.
        DailyBatchJob job = DailyBatchJob.builder()
                .batchDate(report.getReportDate())
                .batchType(batchType)
                .createdBy(userId)
                .build();
        batchJobRepository.save(job);
    }

    /**
     * ★★ 현재 서버 시각(Asia/Seoul)이 "저장" 구간(05:00:00~08:09:59, 시작 포함/종료
     * 배타) 안에 있는지 여부. true면 "저장" 버튼 + 기존 흐름(daily_batchjob 미참조),
     * false면 "수정" 버튼 + daily_batchjob 재업로드 요청 흐름이 활성화된다.
     *
     * 자정을 넘나드는 새벽 시간(00:00:00~04:59:59)도 저장 구간 밖이므로 "수정"으로
     * 판정된다 — 하루를 "저장 구간"과 "그 외 나머지 전체 시간(수정 구간)" 두 구간으로
     * 나누는 것이며, "그 외 나머지"가 자정을 사이에 두고 이어져 있을 뿐이다.
     */
    private boolean isWithinSaveWindow() {
        java.time.LocalTime now = java.time.LocalTime.now();
        return !now.isBefore(SAVE_WINDOW_START_TIME) && now.isBefore(SAVE_WINDOW_END_TIME);
    }

    /**
     * ★★ 현재 서버 시각이 "수정" 흐름(=저장 구간 밖)인지 여부. 프론트엔드가 별도로
     * 자체 시각을 판단해 버튼 라벨을 전환하지만, 참고/검증용으로 서버에도 동일 기준을
     * 노출한다.
     */
    public boolean isAfterBatchJobCutoff() {
        return !isWithinSaveWindow();
    }
}
