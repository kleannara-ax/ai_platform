package com.company.module.fire.nav.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.SQLRestriction;

import java.math.BigDecimal;

/** 길 안내 집기 — 테이블·의자·캐비닛처럼 층에 놓는 물건. 위치는 평면도 %, 크기는 실제 m */
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "fire_nav_furniture")
@SQLRestriction("DELETED_YN = 'N'")
public class NavFurniture extends NavBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "NAV_FURNITURE_ID")
    private Long navFurnitureId;

    @Column(name = "NAV_FLOOR_ID", nullable = false)
    private Long navFloorId;

    @Column(name = "FURNITURE_TYPE", nullable = false, length = 20)
    private String furnitureType;

    @Column(name = "FURNITURE_NAME", length = 100)
    private String furnitureName;

    @Column(name = "X", nullable = false, precision = 9, scale = 4) private BigDecimal x;
    @Column(name = "Y", nullable = false, precision = 9, scale = 4) private BigDecimal y;

    @Column(name = "WIDTH_M", nullable = false, precision = 5, scale = 2)
    private BigDecimal widthM;

    @Column(name = "DEPTH_M", nullable = false, precision = 5, scale = 2)
    private BigDecimal depthM;

    @Column(name = "HEIGHT_M", nullable = false, precision = 5, scale = 2)
    private BigDecimal heightM;

    @Column(name = "ANGLE_DEG", nullable = false, precision = 6, scale = 2)
    private BigDecimal angleDeg;

    public static NavFurniture create(Long navFloorId, Long userId) {
        NavFurniture f = new NavFurniture();
        f.navFloorId = navFloorId;
        f.markCreatedBy(userId);
        return f;
    }

    public void update(String furnitureType, String furnitureName, BigDecimal x, BigDecimal y, BigDecimal widthM,
                       BigDecimal depthM, BigDecimal heightM, BigDecimal angleDeg, Long userId) {
        this.furnitureType = furnitureType;
        this.furnitureName = furnitureName;
        this.x = x; this.y = y;
        this.widthM = widthM;
        this.depthM = depthM;
        this.heightM = heightM;
        this.angleDeg = angleDeg;
        if (navFurnitureId != null) markUpdatedBy(userId);
    }
}
