package com.company.module.fire.nav.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.SQLRestriction;

import java.math.BigDecimal;

/**
 * 길 안내 계단 — 아래층과 위층을 잇는 실제 계단.
 * 단 높이 = (위층 바닥 높이 - 아래층 바닥 높이) / 단 수. 3D 에서 한 단씩 쌓고, 1인칭 안내에서 실제로 오른다.
 */
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "fire_nav_stair")
@SQLRestriction("DELETED_YN = 'N'")
public class NavStair extends NavBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "NAV_STAIR_ID")
    private Long navStairId;

    @Column(name = "STAIR_NAME", length = 100)
    private String stairName;

    @Column(name = "LOWER_NAV_FLOOR_ID", nullable = false)
    private Long lowerNavFloorId;

    @Column(name = "UPPER_NAV_FLOOR_ID", nullable = false)
    private Long upperNavFloorId;

    @Column(name = "SHAPE", nullable = false, length = 20)
    private String shape;

    @Column(name = "START_X", nullable = false, precision = 9, scale = 4) private BigDecimal startX;
    @Column(name = "START_Y", nullable = false, precision = 9, scale = 4) private BigDecimal startY;

    @Column(name = "ANGLE_DEG", nullable = false, precision = 6, scale = 2)
    private BigDecimal angleDeg;

    @Column(name = "FLIGHT_WIDTH_M", nullable = false, precision = 5, scale = 2)
    private BigDecimal flightWidthM;

    @Column(name = "RUN_LENGTH_M", nullable = false, precision = 6, scale = 2)
    private BigDecimal runLengthM;

    @Column(name = "STEP_COUNT", nullable = false)
    private Integer stepCount;

    @Column(name = "LANDING_DEPTH_M", nullable = false, precision = 5, scale = 2)
    private BigDecimal landingDepthM;

    @Column(name = "TURN_DIR", nullable = false, length = 10)
    private String turnDir;

    @Column(name = "GAP_M", nullable = false, precision = 5, scale = 2)
    private BigDecimal gapM;

    /** 위층 평면도에서 본 이 계단 첫 단 위치(%) — 두 층 평면도를 이 계단으로 맞물리는 기준. 없으면 연동 안 함 */
    @Column(name = "UPPER_X", precision = 9, scale = 4) private BigDecimal upperX;
    @Column(name = "UPPER_Y", precision = 9, scale = 4) private BigDecimal upperY;

    public static NavStair create(Long userId) {
        NavStair s = new NavStair();
        s.markCreatedBy(userId);
        return s;
    }

    public void update(String stairName, Long lowerNavFloorId, Long upperNavFloorId, String shape,
                       BigDecimal startX, BigDecimal startY, BigDecimal angleDeg, BigDecimal flightWidthM,
                       BigDecimal runLengthM, Integer stepCount, BigDecimal landingDepthM, String turnDir,
                       BigDecimal gapM, BigDecimal upperX, BigDecimal upperY, Long userId) {
        this.stairName = stairName;
        this.lowerNavFloorId = lowerNavFloorId;
        this.upperNavFloorId = upperNavFloorId;
        this.shape = shape;
        this.startX = startX; this.startY = startY;
        this.upperX = upperX; this.upperY = upperY;
        this.angleDeg = angleDeg;
        this.flightWidthM = flightWidthM;
        this.runLengthM = runLengthM;
        this.stepCount = stepCount;
        this.landingDepthM = landingDepthM;
        this.turnDir = turnDir;
        this.gapM = gapM;
        if (navStairId != null) markUpdatedBy(userId);
    }
}
