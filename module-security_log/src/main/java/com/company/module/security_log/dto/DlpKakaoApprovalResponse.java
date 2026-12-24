package com.company.module.security_log.dto;

import lombok.Builder;
import lombok.Getter;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 카카오톡 사용 승인 대장 목록
 * - state (오늘 기준 계산): ACTIVE 사용 중 / EXPIRING 7일 내 만료 / EXPIRED 만료 / BEFORE 시작 전 / RETIRED 퇴사 (신청 상태 '퇴사' - 날짜와 상관없음)
 * - latestYn: 같은 사람(부서+이름) 신청 중 종료일이 가장 늦은 건 = Y
 */
@Getter
@Builder
public class DlpKakaoApprovalResponse {

    private LocalDate today;
    private long activeCount;
    private long expiringCount;
    private long expiredCount;
    private long beforeCount;
    private long retiredCount;
    /** 사업부·부서가 '사업부·부서 관리'에 없는 줄 수 */
    private long orgErrorCount;
    private List<Row> rows;

    @Getter
    @Builder
    public static class Row {
        private Long kakaoApprovalId;
        private String divisionName;
        private String deptName;
        private String userName;
        private LocalDate startDate;
        private LocalDate endDate;
        private String applyStatus;
        private String approvalDocNo;
        private String reason;
        private String state;
        private String stateLabel;
        /** 종료일까지 남은 날 (만료면 음수) */
        private long daysLeft;
        /** 연장 등록됨(EXTENDED)일 때 빈 날 없이 이어지는 다음 기간의 시작일 */
        private LocalDate nextStartDate;
        private String latestYn;
        /** 신청 상태 '퇴사' 줄 */
        private boolean retired;
        /** 사업부·부서 관리에 없을 때 설명 (정상이면 null) */
        private String orgError;
        /** 문제 칸: DIVISION / DEPT */
        private String orgErrorAt;
        private LocalDateTime createdAt;
        private LocalDateTime updatedAt;
    }
}
