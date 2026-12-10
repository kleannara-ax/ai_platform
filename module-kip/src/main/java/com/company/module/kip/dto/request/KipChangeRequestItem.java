package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 변경 요청 — 저장 요청 항목 */
@Getter
@Setter
public class KipChangeRequestItem {

    /** 화면에서 만든 고유 번호 */
    @NotNull
    @Size(max = 40)
    private String requestUid;

    /** 제목 */
    @NotNull
    @Size(max = 200)
    private String title;

    /** 상태(draft/confirmed) */
    @NotNull
    @Size(max = 20)
    private String status;

    /** 비율별 분배 사용 여부 */
    @NotNull
    @Size(max = 1)
    private String autoRatioYn;

    /** 비율별 분배 동의 여부 */
    @NotNull
    @Size(max = 1)
    private String autoAskedYn;

    /** 확정 일시 */
    private LocalDateTime confirmedAt;

    /** 확정한 사용자 로그인 ID */
    @Size(max = 50)
    private String confirmedBy;

    /** 저장 횟수(동시 수정 덮어쓰기 방지) */
    @NotNull
    private Long versionNo;

}
