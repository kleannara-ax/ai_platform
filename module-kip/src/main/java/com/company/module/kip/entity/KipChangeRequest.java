package com.company.module.kip.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

/** 변경 요청 (kip_change_request) */
@Entity
@Table(name = "kip_change_request")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipChangeRequest extends KipBaseEntity {

    /** 변경 요청 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "REQUEST_ID")
    private Long requestId;

    /** 화면에서 만든 고유 번호 */
    @Column(name = "REQUEST_UID", nullable = false, length = 40)
    private String requestUid;

    /** 제목 */
    @Column(name = "TITLE", nullable = false, length = 200)
    private String title;

    /** 상태(draft/confirmed) */
    @Column(name = "STATUS", nullable = false, length = 20)
    private String status;

    /** 비율별 분배 사용 여부 */
    @Column(name = "AUTO_RATIO_YN", nullable = false, length = 1)
    private String autoRatioYn;

    /** 비율별 분배 동의 여부 */
    @Column(name = "AUTO_ASKED_YN", nullable = false, length = 1)
    private String autoAskedYn;

    /** 확정 일시 */
    @Column(name = "CONFIRMED_AT")
    private LocalDateTime confirmedAt;

    /** 확정한 사용자 로그인 ID */
    @Column(name = "CONFIRMED_BY", length = 50)
    private String confirmedBy;

    /** 저장 횟수(동시 수정 덮어쓰기 방지) */
    @Column(name = "VERSION_NO", nullable = false)
    private Long versionNo;

    @Builder
    private KipChangeRequest(String requestUid, String title, String status, String autoRatioYn, String autoAskedYn, LocalDateTime confirmedAt, String confirmedBy, Long versionNo, String createdBy) {
        this.requestUid = requestUid;
        this.title = title;
        this.status = status;
        this.autoRatioYn = autoRatioYn;
        this.autoAskedYn = autoAskedYn;
        this.confirmedAt = confirmedAt;
        this.confirmedBy = confirmedBy;
        this.versionNo = versionNo;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(String requestUid, String title, String status, String autoRatioYn, String autoAskedYn, LocalDateTime confirmedAt, String confirmedBy, Long versionNo, String updatedBy) {
        this.requestUid = requestUid;
        this.title = title;
        this.status = status;
        this.autoRatioYn = autoRatioYn;
        this.autoAskedYn = autoAskedYn;
        this.confirmedAt = confirmedAt;
        this.confirmedBy = confirmedBy;
        this.versionNo = versionNo;
        markUpdated(updatedBy);
    }

    /** 소프트 삭제 */
    public void delete(String deletedBy) {
        markDeleted(deletedBy);
    }

    /** 삭제 취소 */
    public void restore(String updatedBy) {
        markRestored(updatedBy);
    }
}
