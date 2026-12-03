package com.company.module.autodrawing.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * 자동도면 체인기어 (autodrawing_chain_gear)
 *
 * <p>상태 변경은 생성(Builder)과 소프트 삭제(delete)로만 한다.
 * 프로젝트 저장 시 기존 행은 소프트 삭제하고 새 입력값으로 다시 생성한다.</p>
 */
@Entity
@Table(name = "autodrawing_chain_gear")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AutodrawingChainGear extends AutodrawingBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "CHAIN_GEAR_ID")
    private Long chainGearId;

    @Column(name = "PROJECT_ID", nullable = false)
    private Long projectId;

    @Column(name = "GEAR_SEQ", nullable = false)
    private Integer gearSeq;

    @Column(name = "SECTION_CODE", nullable = false, length = 10)
    private String sectionCode;

    @Column(name = "PLACEMENT", length = 20)
    private String placement;

    @Column(name = "SECTION_LEFT", length = 10)
    private String sectionLeft;

    @Column(name = "SECTION_RIGHT", length = 10)
    private String sectionRight;

    @Column(name = "SIDE", length = 10)
    private String side;

    @Column(name = "CHAIN_SPEC", nullable = false, length = 20)
    private String chainSpec;

    @Column(name = "TEETH", nullable = false)
    private Integer teeth;

    @Column(name = "OUTER_DIAMETER", nullable = false, precision = 10, scale = 2)
    private BigDecimal outerDiameter;

    @Column(name = "BORE_DIAMETER", nullable = false, precision = 10, scale = 2)
    private BigDecimal boreDiameter;

    @Column(name = "GEAR_WIDTH", nullable = false, precision = 10, scale = 2)
    private BigDecimal gearWidth;

    @Column(name = "BOSS_DIRECTION", length = 20)
    private String bossDirection;

    @Column(name = "AUX_VIEW_YN", nullable = false, length = 1, columnDefinition = "CHAR(1)")
    private String auxViewYn;

    @Column(name = "KEY_YN", nullable = false, length = 1, columnDefinition = "CHAR(1)")
    private String keyYn;

    @Column(name = "KEY_WIDTH", precision = 10, scale = 2)
    private BigDecimal keyWidth;

    @Column(name = "KEY_HEIGHT", precision = 10, scale = 2)
    private BigDecimal keyHeight;

    @Column(name = "KEY_DEPTH", precision = 10, scale = 2)
    private BigDecimal keyDepth;

    @Builder
    private AutodrawingChainGear(Long projectId, Integer gearSeq, String sectionCode, String placement, String sectionLeft, String sectionRight, String side, String chainSpec, Integer teeth, BigDecimal outerDiameter, BigDecimal boreDiameter, BigDecimal gearWidth, String bossDirection, String auxViewYn, String keyYn, BigDecimal keyWidth, BigDecimal keyHeight, BigDecimal keyDepth, Long createdBy) {
        this.projectId = projectId;
        this.gearSeq = gearSeq;
        this.sectionCode = sectionCode;
        this.placement = placement;
        this.sectionLeft = sectionLeft;
        this.sectionRight = sectionRight;
        this.side = side;
        this.chainSpec = chainSpec;
        this.teeth = teeth;
        this.outerDiameter = outerDiameter;
        this.boreDiameter = boreDiameter;
        this.gearWidth = gearWidth;
        this.bossDirection = bossDirection;
        this.auxViewYn = auxViewYn;
        this.keyYn = keyYn;
        this.keyWidth = keyWidth;
        this.keyHeight = keyHeight;
        this.keyDepth = keyDepth;
        markCreatedBy(createdBy);
    }
}
