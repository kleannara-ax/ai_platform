package com.company.module.dailyreport.repository;

import com.company.module.dailyreport.entity.DailyReportTable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface DailyReportTableRepository extends JpaRepository<DailyReportTable, Long> {

    /** 일보 ID로 모든 표 조회 (정렬 순서) */
    List<DailyReportTable> findByDailyReport_ReportIdOrderBySortOrderAsc(Long reportId);

    /** 일보 ID + 표 코드로 단건 조회 */
    Optional<DailyReportTable> findByDailyReport_ReportIdAndTableCode(Long reportId, String tableCode);

    /** 일보 ID에 속한 표 개수 */
    long countByDailyReport_ReportId(Long reportId);

    /** 일보 ID + 표 코드 존재 여부 */
    boolean existsByDailyReport_ReportIdAndTableCode(Long reportId, String tableCode);

    /**
     * ★ 존재하는 모든 표 코드(TABLE_CODE) 목록 (중복 제거)
     * - CellOwnershipSyncService.syncAllTables()가 마이그레이션/전체 재동기화 시 사용
     */
    @Query("SELECT DISTINCT t.tableCode FROM DailyReportTable t")
    List<String> findDistinctTableCodes();

    /**
     * ★★★ 2026-12 신규 — 사고통계(표5/6) 전용 "표 단위" 직전 표 조회.
     *
     * 기존 값 이어받기(findPreviousCellValues)는 "REPORT_DATE가 가장 가까운
     * 직전 일보(daily_report) 1건"을 먼저 찾은 뒤 그 일보가 가진 표만 본다 —
     * 그 일보에 하필 이 tableCode의 표가 아직 생성되어 있지 않으면(예: 구(舊)
     * 일보에 표5/6이 나중에 백필되는 경우) 더 과거로 재탐색하지 않고 그대로
     * 누락되는 구조적 결함이 있다(2026-12 운영 확인: 12/30·12/31 공란 버그).
     *
     * 이 쿼리는 daily_report를 매개로 삼지 않고 daily_report_table을 직접
     * 기준으로 삼아 "이 tableCode의 표가 실제로 존재하는, REPORT_DATE가
     * reportDate보다 작은 것 중 가장 가까운 표" 1건을 바로 찾는다 — 표5/6
     * 전용이며, 표1~4(세부공장일보 입력 페이지)는 이 메서드를 전혀 사용하지
     * 않는다(기존 findPreviousCellValues/findTopByReportDateLessThan...을
     * 그대로 사용).
     */
    Optional<DailyReportTable> findTopByTableCodeAndDailyReport_ReportDateLessThanOrderByDailyReport_ReportDateDesc(
            String tableCode, java.time.LocalDate reportDate);

    /**
     * ★★★ 2026-12 신규 — 사고통계(표5/6) 전용. 같은 YearMonth(연월) 범위 내에서
     * 이 tableCode의 표가 존재하는 모든 일보를 REPORT_DATE 오름차순으로 조회.
     *
     * "같은 월 내 전파"(요구사항 1) 구현에 사용 — 수정된 report_date보다 미래이고
     * 같은 달에 속하는 모든 표5/6 표를 한 번에 가져와 일괄 갱신 대상으로 삼는다.
     * 표1~4는 이 메서드를 사용하지 않는다.
     */
    @org.springframework.data.jpa.repository.Query(
            "SELECT t FROM DailyReportTable t " +
            "WHERE t.tableCode = :tableCode " +
            "AND t.dailyReport.reportDate > :afterDate " +
            "AND t.dailyReport.reportDate >= :monthStart AND t.dailyReport.reportDate <= :monthEnd " +
            "ORDER BY t.dailyReport.reportDate ASC")
    List<DailyReportTable> findSameMonthTablesAfterDate(
            @org.springframework.data.repository.query.Param("tableCode") String tableCode,
            @org.springframework.data.repository.query.Param("afterDate") java.time.LocalDate afterDate,
            @org.springframework.data.repository.query.Param("monthStart") java.time.LocalDate monthStart,
            @org.springframework.data.repository.query.Param("monthEnd") java.time.LocalDate monthEnd);
}
