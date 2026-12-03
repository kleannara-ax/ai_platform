package com.company.module.autodrawing.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * 자동도면 관통홀 (autodrawing_through_hole)
 *
 * <p>상태 변경은 생성(Builder)과 소프트 삭제(delete)로만 한다.
 * 프로젝트 저장 시 기존 행은 소프트 삭제하고 새 입력값으로 다시 생성한다.</p>
 */
@Entity
@Table(name = "autodrawing_through_hole")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AutodrawingThroughHole extends AutodrawingBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "THROUGH_HOLE_ID")
    private Long throughHoleId;

    @Column(name = "PROJECT_ID", nullable = false)
    private Long projectId;

    @Column(name = "HOLE_SEQ", nullable = false)
    private Integer holeSeq;

    @Column(name = "SECTION_CODE", nullable = false, length = 10)
    private String sectionCode;

    @Column(name = "DIAMETER", nullable = false, precision = 10, scale = 2)
    private BigDecimal diameter;

    @Column(name = "OFFSET_FROM_LEFT", precision = 10, scale = 2)
    private BigDecimal offsetFromLeft;

    @Builder
    private AutodrawingThroughHole(Long projectId, Integer holeSeq, String sectionCode, BigDecimal diameter, BigDecimal offsetFromLeft, Long createdBy) {
        this.projectId = projectId;
        this.holeSeq = holeSeq;
        this.sectionCode = sectionCode;
        this.diameter = diameter;
        this.offsetFromLeft = offsetFromLeft;
        markCreatedBy(createdBy);
    }
}
