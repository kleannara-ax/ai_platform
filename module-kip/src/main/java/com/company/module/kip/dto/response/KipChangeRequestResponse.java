package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipChangeRequest;
import lombok.Builder;
import lombok.Getter;

import java.time.LocalDateTime;

/** 변경 요청 — 응답 */
@Getter
@Builder
public class KipChangeRequestResponse {

    private Long requestId;
    private String requestUid;
    private String title;
    private String status;
    private String autoRatioYn;
    private String autoAskedYn;
    private LocalDateTime confirmedAt;
    private String confirmedBy;
    private Integer scenarioNo;
    private String sourceUid;
    private Long versionNo;
    private LocalDateTime createdAt;
    private String createdBy;
    private LocalDateTime updatedAt;
    private String updatedBy;

    public static KipChangeRequestResponse from(KipChangeRequest e) {
        return KipChangeRequestResponse.builder()
                .requestId(e.getRequestId())
                .requestUid(e.getRequestUid())
                .title(e.getTitle())
                .status(e.getStatus())
                .autoRatioYn(e.getAutoRatioYn())
                .autoAskedYn(e.getAutoAskedYn())
                .confirmedAt(e.getConfirmedAt())
                .confirmedBy(e.getConfirmedBy())
                .scenarioNo(e.getScenarioNo())
                .sourceUid(e.getSourceUid())
                .versionNo(e.getVersionNo())
                .createdAt(e.getCreatedAt())
                .createdBy(e.getCreatedBy())
                .updatedAt(e.getUpdatedAt())
                .updatedBy(e.getUpdatedBy())
                .build();
    }
}
