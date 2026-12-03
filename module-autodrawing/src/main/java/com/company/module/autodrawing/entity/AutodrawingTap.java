package com.company.module.autodrawing.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * 자동도면 TAP (autodrawing_tap)
 *
 * <p>상태 변경은 생성(Builder)과 소프트 삭제(delete)로만 한다.
 * 프로젝트 저장 시 기존 행은 소프트 삭제하고 새 입력값으로 다시 생성한다.</p>
 */
@Entity
@Table(name = "autodrawing_tap")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AutodrawingTap extends AutodrawingBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "TAP_ID")
    private Long tapId;

    @Column(name = "PROJECT_ID", nullable = false)
    private Long projectId;

    @Column(name = "SIDE", nullable = false, length = 10)
    private String side;

    @Column(name = "SECTION_CODE", nullable = false, length = 10)
    private String sectionCode;

    @Column(name = "THREAD_TYPE", nullable = false, length = 10)
    private String threadType;

    @Column(name = "THREAD_DESIGNATION", nullable = false, length = 20)
    private String threadDesignation;

    @Column(name = "THREAD_PITCH", nullable = false, precision = 6, scale = 3)
    private BigDecimal threadPitch;

    @Column(name = "TAP_DEPTH", precision = 10, scale = 2)
    private BigDecimal tapDepth;

    @Column(name = "COUNTERBORE_YN", nullable = false, length = 1, columnDefinition = "CHAR(1)")
    private String counterboreYn;

    @Column(name = "COUNTERBORE_DIAMETER", precision = 10, scale = 2)
    private BigDecimal counterboreDiameter;

    @Column(name = "COUNTERBORE_DEPTH", precision = 10, scale = 2)
    private BigDecimal counterboreDepth;

    @Builder
    private AutodrawingTap(Long projectId, String side, String sectionCode, String threadType, String threadDesignation, BigDecimal threadPitch, BigDecimal tapDepth, String counterboreYn, BigDecimal counterboreDiameter, BigDecimal counterboreDepth, Long createdBy) {
        this.projectId = projectId;
        this.side = side;
        this.sectionCode = sectionCode;
        this.threadType = threadType;
        this.threadDesignation = threadDesignation;
        this.threadPitch = threadPitch;
        this.tapDepth = tapDepth;
        this.counterboreYn = counterboreYn;
        this.counterboreDiameter = counterboreDiameter;
        this.counterboreDepth = counterboreDepth;
        markCreatedBy(createdBy);
    }
}
