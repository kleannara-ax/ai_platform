package com.company.module.fire.nav.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.SQLRestriction;

import java.math.BigDecimal;

/** 길 안내 벽 — 평면도 % 좌표의 선분 */
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "fire_nav_wall")
@SQLRestriction("DELETED_YN = 'N'")
public class NavWall extends NavBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "NAV_WALL_ID")
    private Long navWallId;

    @Column(name = "NAV_FLOOR_ID", nullable = false)
    private Long navFloorId;

    @Column(name = "X1", nullable = false, precision = 9, scale = 4) private BigDecimal x1;
    @Column(name = "Y1", nullable = false, precision = 9, scale = 4) private BigDecimal y1;
    @Column(name = "X2", nullable = false, precision = 9, scale = 4) private BigDecimal x2;
    @Column(name = "Y2", nullable = false, precision = 9, scale = 4) private BigDecimal y2;

    @Column(name = "THICKNESS_M", nullable = false, precision = 5, scale = 2)
    private BigDecimal thicknessM;

    @Column(name = "HEIGHT_M", precision = 6, scale = 2)
    private BigDecimal heightM;

    @Column(name = "WALL_TYPE", nullable = false, length = 20)
    private String wallType;

    public static NavWall create(Long navFloorId, Long userId) {
        NavWall w = new NavWall();
        w.navFloorId = navFloorId;
        w.markCreatedBy(userId);
        return w;
    }

    public void update(BigDecimal x1, BigDecimal y1, BigDecimal x2, BigDecimal y2, BigDecimal thicknessM,
                       BigDecimal heightM, String wallType, Long userId) {
        this.x1 = x1; this.y1 = y1; this.x2 = x2; this.y2 = y2;
        this.thicknessM = thicknessM;
        this.heightM = heightM;
        this.wallType = wallType;
        if (navWallId != null) markUpdatedBy(userId);
    }
}
