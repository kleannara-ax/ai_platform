package com.company.module.autodrawing.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * 자동도면 스냅링 (autodrawing_snapring)
 *
 * <p>상태 변경은 생성(Builder)과 소프트 삭제(delete)로만 한다.
 * 프로젝트 저장 시 기존 행은 소프트 삭제하고 새 입력값으로 다시 생성한다.</p>
 */
@Entity
@Table(name = "autodrawing_snapring")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AutodrawingSnapring extends AutodrawingBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "SNAPRING_ID")
    private Long snapringId;

    @Column(name = "PROJECT_ID", nullable = false)
    private Long projectId;

    @Column(name = "SNAPRING_SEQ", nullable = false)
    private Integer snapringSeq;

    @Column(name = "SECTION_CODE", nullable = false, length = 10)
    private String sectionCode;

    @Column(name = "GROOVE_DIAMETER", nullable = false, precision = 10, scale = 2)
    private BigDecimal grooveDiameter;

    @Column(name = "GROOVE_WIDTH", nullable = false, precision = 10, scale = 2)
    private BigDecimal grooveWidth;

    @Column(name = "LEFT_OFFSET", precision = 10, scale = 2)
    private BigDecimal leftOffset;

    @Column(name = "RIGHT_OFFSET", precision = 10, scale = 2)
    private BigDecimal rightOffset;

    @Builder
    private AutodrawingSnapring(Long projectId, Integer snapringSeq, String sectionCode, BigDecimal grooveDiameter, BigDecimal grooveWidth, BigDecimal leftOffset, BigDecimal rightOffset, Long createdBy) {
        this.projectId = projectId;
        this.snapringSeq = snapringSeq;
        this.sectionCode = sectionCode;
        this.grooveDiameter = grooveDiameter;
        this.grooveWidth = grooveWidth;
        this.leftOffset = leftOffset;
        this.rightOffset = rightOffset;
        markCreatedBy(createdBy);
    }
}
