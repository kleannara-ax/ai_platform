package com.company.module.autodrawing.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * 자동도면 축 구간 (autodrawing_section)
 *
 * <p>상태 변경은 생성(Builder)과 소프트 삭제(delete)로만 한다.
 * 프로젝트 저장 시 기존 행은 소프트 삭제하고 새 입력값으로 다시 생성한다.</p>
 */
@Entity
@Table(name = "autodrawing_section")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AutodrawingSection extends AutodrawingBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "SECTION_ID")
    private Long sectionId;

    @Column(name = "PROJECT_ID", nullable = false)
    private Long projectId;

    @Column(name = "SECTION_SEQ", nullable = false)
    private Integer sectionSeq;

    @Column(name = "SECTION_CODE", nullable = false, length = 10)
    private String sectionCode;

    @Column(name = "SECTION_LENGTH", nullable = false, precision = 10, scale = 2)
    private BigDecimal sectionLength;

    @Column(name = "DIAMETER", precision = 10, scale = 2)
    private BigDecimal diameter;

    @Column(name = "DIAMETER_END", precision = 10, scale = 2)
    private BigDecimal diameterEnd;

    @Column(name = "PROFILE", nullable = false, length = 20)
    private String profile;

    @Column(name = "CHAMFER_LEFT", precision = 10, scale = 2)
    private BigDecimal chamferLeft;

    @Column(name = "CHAMFER_RIGHT", precision = 10, scale = 2)
    private BigDecimal chamferRight;

    @Column(name = "DIAMETER_CONF", length = 20)
    private String diameterConf;

    @Column(name = "LENGTH_CONF", length = 20)
    private String lengthConf;

    @Builder
    private AutodrawingSection(Long projectId, Integer sectionSeq, String sectionCode, BigDecimal sectionLength, BigDecimal diameter, BigDecimal diameterEnd, String profile, BigDecimal chamferLeft, BigDecimal chamferRight, String diameterConf, String lengthConf, Long createdBy) {
        this.projectId = projectId;
        this.sectionSeq = sectionSeq;
        this.sectionCode = sectionCode;
        this.sectionLength = sectionLength;
        this.diameter = diameter;
        this.diameterEnd = diameterEnd;
        this.profile = profile;
        this.chamferLeft = chamferLeft;
        this.chamferRight = chamferRight;
        this.diameterConf = diameterConf;
        this.lengthConf = lengthConf;
        markCreatedBy(createdBy);
    }
}
