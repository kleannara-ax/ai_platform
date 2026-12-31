package com.company.module.personalinfo.dto;

import lombok.Builder;
import lombok.Getter;

import java.time.LocalDate;
import java.util.List;

/** 목록 상단 요약 카드 */
@Getter
@Builder
public class DashboardResponse {

    private long totalCount;
    private long activeCount;
    private long expiringCount;
    private long expiredCount;
    private long terminatedCount;
    private long noEndDateCount;
    private long ismsScopeCount;
    private long subcontractCount;
    /** 올해 점검 완료 계약 수 */
    private long inspectedThisYearCount;
    /** 최근 점검 결과가 '조치 필요' 인 계약 수 */
    private long needActionCount;
    /** 미종료 계약 중 올해 미점검 (개인정보처리 N 제외) */
    private long notInspectedThisYearCount;
    private int year;
    /** 만료 임박 상위 목록 */
    private List<ContractSummaryResponse> expiringSoon;

    // ── 기준 연도 요약 (상단 카드) ──
    /** 기준 연도 */
    private int baseYear;
    /** 기준일: 오늘을 기준 연도 안으로 맞춘 날 (지난 연도 12/31, 올해 오늘). 이날 계약기간 안이면 계약중, 밖이면 종료 */
    private LocalDate refDate;
    /** 선택 가능한 연도 (최근 연도부터) */
    private List<Integer> availableYears;
    /** 기준 연도 대상 계약 수 (= 계약중 + 종료). 12/31 에 끝난 계약은 다음 해 종료로 잡힌다 */
    private long yearTotalCount;
    /** 기준 연도 계약중 */
    private long yearActiveCount;
    /** 기준 연도 계약중 중 수탁사 정기 점검 완료 */
    private long yearActiveInspectedCount;
    /** 기준 연도 계약중 중 수탁사 정기 점검 미완료 (개인정보처리 N 계약은 점검 면제라 제외) */
    private long yearActiveNotInspectedCount;
    /** 기준일에 계약기간이 끝난 계약 (종료 처리일 또는 원계약 종료일 기준) */
    private long yearEndedCount;
    /** 종료 중 계약종결 체크(계약변경·만료 점검) 업로드 */
    private long yearEndedTermCheckCount;
    /** 종료 중 계약종결 체크 미업로드 */
    private long yearEndedTermMissingCount;

    // ── 보안팀 확인 필요 (기준 연도와 상관없이 현재 기준, 볼 수 있는 계약만) ──
    /** 만료 서류(만료 점검 체크리스트·확약서·파기 확인서) 미수취 계약 */
    private long expiryDocsMissingCount;
    /** 조치 예정일이 지난 점검이 있는 계약 */
    private long actionOverdueCount;
    /** 재위탁 동의서 누락 계약 */
    private long consentMissingCount;
    /** 파기 완료일이 허용 기한보다 늦은 계약 */
    private long destructionLateCount;
    /** 정기 파기 확인서 미수취 기간이 있는 계약 (월/분기/반기, 기간 종료 + 20일 지남) */
    private long periodicDestructionMissingCount;
    /** 위수탁 계약서 미등록 계약 수 (개인정보처리 Y 인데 계약서 파일 없음) */
    private long contractDocMissingCount;
}
