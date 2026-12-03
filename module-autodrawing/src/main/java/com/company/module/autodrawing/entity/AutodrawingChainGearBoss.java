package com.company.module.autodrawing.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * 자동도면 체인기어 보스 (autodrawing_chain_gear_boss)
 *
 * <p>상태 변경은 생성(Builder)과 소프트 삭제(delete)로만 한다.
 * 프로젝트 저장 시 기존 행은 소프트 삭제하고 새 입력값으로 다시 생성한다.</p>
 */
@Entity
@Table(name = "autodrawing_chain_gear_boss")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AutodrawingChainGearBoss extends AutodrawingBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "BOSS_ID")
    private Long bossId;

    @Column(name = "CHAIN_GEAR_ID", nullable = false)
    private Long chainGearId;

    @Column(name = "BOSS_SEQ", nullable = false)
    private Integer bossSeq;

    @Column(name = "OUTER_DIAMETER", nullable = false, precision = 10, scale = 2)
    private BigDecimal outerDiameter;

    @Column(name = "THICKNESS", nullable = false, precision = 10, scale = 2)
    private BigDecimal thickness;

    @Column(name = "FILLET_YN", nullable = false, length = 1, columnDefinition = "CHAR(1)")
    private String filletYn;

    @Column(name = "FILLET_SIDE", length = 10)
    private String filletSide;

    @Column(name = "FILLET_VALUE", precision = 10, scale = 2)
    private BigDecimal filletValue;

    @Builder
    private AutodrawingChainGearBoss(Long chainGearId, Integer bossSeq, BigDecimal outerDiameter, BigDecimal thickness, String filletYn, String filletSide, BigDecimal filletValue, Long createdBy) {
        this.chainGearId = chainGearId;
        this.bossSeq = bossSeq;
        this.outerDiameter = outerDiameter;
        this.thickness = thickness;
        this.filletYn = filletYn;
        this.filletSide = filletSide;
        this.filletValue = filletValue;
        markCreatedBy(createdBy);
    }
}
