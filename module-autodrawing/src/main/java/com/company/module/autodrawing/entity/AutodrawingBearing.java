package com.company.module.autodrawing.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * 자동도면 베어링 (autodrawing_bearing)
 *
 * <p>상태 변경은 생성(Builder)과 소프트 삭제(delete)로만 한다.
 * 프로젝트 저장 시 기존 행은 소프트 삭제하고 새 입력값으로 다시 생성한다.</p>
 */
@Entity
@Table(name = "autodrawing_bearing")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AutodrawingBearing extends AutodrawingBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "BEARING_ID")
    private Long bearingId;

    @Column(name = "PROJECT_ID", nullable = false)
    private Long projectId;

    @Column(name = "BEARING_SEQ", nullable = false)
    private Integer bearingSeq;

    @Column(name = "SECTION_CODE", nullable = false, length = 10)
    private String sectionCode;

    @Column(name = "DESIGNATION", nullable = false, length = 20)
    private String designation;

    @Column(name = "BORE_DIAMETER", precision = 10, scale = 2)
    private BigDecimal boreDiameter;

    @Column(name = "OUTER_DIAMETER", nullable = false, precision = 10, scale = 2)
    private BigDecimal outerDiameter;

    @Column(name = "BEARING_WIDTH", nullable = false, precision = 10, scale = 2)
    private BigDecimal bearingWidth;

    @Column(name = "FILLET_R", precision = 10, scale = 2)
    private BigDecimal filletR;

    @Column(name = "LEFT_OFFSET", precision = 10, scale = 2)
    private BigDecimal leftOffset;

    @Column(name = "RIGHT_OFFSET", precision = 10, scale = 2)
    private BigDecimal rightOffset;

    @Column(name = "FORCED_FIT_YN", nullable = false, length = 1, columnDefinition = "CHAR(1)")
    private String forcedFitYn;

    @Builder
    private AutodrawingBearing(Long projectId, Integer bearingSeq, String sectionCode, String designation, BigDecimal boreDiameter, BigDecimal outerDiameter, BigDecimal bearingWidth, BigDecimal filletR, BigDecimal leftOffset, BigDecimal rightOffset, String forcedFitYn, Long createdBy) {
        this.projectId = projectId;
        this.bearingSeq = bearingSeq;
        this.sectionCode = sectionCode;
        this.designation = designation;
        this.boreDiameter = boreDiameter;
        this.outerDiameter = outerDiameter;
        this.bearingWidth = bearingWidth;
        this.filletR = filletR;
        this.leftOffset = leftOffset;
        this.rightOffset = rightOffset;
        this.forcedFitYn = forcedFitYn;
        markCreatedBy(createdBy);
    }
}
