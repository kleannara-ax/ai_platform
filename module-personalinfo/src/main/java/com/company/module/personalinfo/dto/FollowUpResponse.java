package com.company.module.personalinfo.dto;

import lombok.Builder;
import lombok.Getter;

import java.time.LocalDate;
import java.util.List;

/**
 * 보안팀 확인 필요 상태 (계약 1건).
 * <ul>
 *   <li>만료 서류: 종료했거나 만료 알림 기간(만료임박·만료)에 들어간 계약은 만료 점검 체크리스트·확약서·파기 확인서 3종을 받아야 한다</li>
 *   <li>조치 지연: 점검 결과 '조치 필요' 중 조치 예정일이 지났는데 조치 완료가 아닌 점검</li>
 *   <li>재위탁 동의서 누락: 재위탁 Y 인데 재위탁 동의서 파일이 없음</li>
 *   <li>파기 지연: 파기 확인서의 파기 완료일이 파기 기한(계약 종료 기준일 + 5일, 표준 개인정보 보호지침 제10조)보다 늦음</li>
 *   <li>확인서 회신 지연: 회신 기한(계약 종료 기준일 + 30일)이 지났는데 파기 확인서를 받지 못함</li>
 *   <li>위수탁 계약서 미등록: 개인정보처리 Y 인데 위수탁 계약서 파일이 없음</li>
 *   <li>개인정보처리 N: 위수탁 계약서·만료 파기 확인서·정기 점검 이력·재위탁 동의서·정기 파기확인 면제 (만료 서류는 점검 체크리스트·확약서 2종) → 남은 항목이 없으면 확인완료</li>
 *   <li>정기 파기확인 미수취: 정기 파기확인(월/분기/반기) 계약에서 기간 종료 + 20일이 지났는데 그 기간 파기 확인서를 받지 못함</li>
 * </ul>
 */
@Getter
@Builder
public class FollowUpResponse {

    /** 개인정보처리 위탁 여부 (Y/N) */
    private String personalInfoYn;
    /** 위수탁 계약서 미등록 (개인정보처리 Y 인데 위수탁 계약서 파일 없음) */
    private boolean contractDocMissing;
    /** 확인완료 (개인정보처리 N 이고 확인 필요 항목 없음) */
    private boolean confirmed;
    /** 받아야 하는 만료 서류 수 (Y 3종 / N 2종: 점검 체크리스트·확약서) */
    private int expiryDocsTotal;
    /** 만료 서류를 받아야 하는 계약인지 (종료 / 만료임박 / 만료) */
    private boolean expiryDocsNeeded;
    /** 받은 만료 서류 수 (0~expiryDocsTotal) */
    private int expiryDocsReceived;
    /** 받아야 하는데 아직 못 받은 서류 이름 */
    private List<String> missingDocs;
    /** 만료 서류 미수취 (expiryDocsNeeded 이고 3종 중 빠진 것이 있음) */
    private boolean expiryDocsMissing;

    /** 조치 지연 점검 건수 */
    private int actionOverdueCount;
    /** 조치 지연 점검 (상세 화면에서만 채움) */
    private List<OverdueInspection> overdueInspections;

    /** 재위탁 동의서 누락 */
    private boolean consentMissing;

    /** 파기 완료일이 파기 기한보다 늦음 */
    private boolean destructionLate;
    /** 파기 확인서의 파기 완료일 (최근 파일) */
    private LocalDate destructionDate;
    /** 파기 기한 (계약 종료 기준일 + 파기 기한 일수, 기본 5일) */
    private LocalDate destructionDeadline;
    /** 파기 지연 사유 (최근 파기 확인서에 입력한 값) */
    private String destructionDelayReason;
    /** 파기 확인서 회신 기한 (계약 종료 기준일 + 회신 기한 일수, 기본 30일) */
    private LocalDate confirmReplyDeadline;
    /** 회신 기한이 지났는데 파기 확인서를 받지 못함 */
    private boolean confirmReplyOverdue;
    /** 계약 종료 기준일 (종료 처리일, 없으면 원계약 종료일) */
    private LocalDate endBaseDate;
    /** 파기 기한 일수 (설정값) */
    private int destructionDays;
    /** 파기 확인서 회신 기한 일수 (설정값) */
    private int confirmReplyDays;
    /** 받았지만 서류 일자(서명일·파기 완료일)를 입력하지 않은 서류 */
    private List<String> documentDateMissing;

    // ── 정기 파기확인 (월/분기/반기) ──
    /** 정기 파기 확인서 미수취 기간 수 (관리 시작 후 수취 기한이 지난 기간) */
    private int periodicDestructionOverdueCount;
    /** 미수취 기간 (오래된 기간 먼저) */
    private List<PeriodRef> periodicDestructionOverdue;
    /** 가장 최근에 받은 정기 파기 확인서의 기간 이름 */
    private String periodicDestructionLastLabel;
    /** 정기 파기 확인서를 받은 기간 이름 (최근 기간 먼저, 중복 없음) */
    private List<String> periodicDestructionReceivedLabels;
    /** 정기 파기 확인서 수취 기한 일수 (기간 종료 + N일, 설정값) */
    private int periodicDestructionReplyDays;

    @Getter
    @Builder
    public static class PeriodRef {
        private String key;
        private String label;
        private LocalDate endDate;
        private LocalDate dueDate;
    }

    @Getter
    @Builder
    public static class OverdueInspection {
        private Long inspectionId;
        private LocalDate inspectionDate;
        private LocalDate actionDueDate;
        private long overdueDays;
        private int nCount;
    }
}
