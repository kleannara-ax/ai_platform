package com.company.module.fire.nav.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.SQLRestriction;

import java.math.BigDecimal;

/** 길 안내 층 모델 — 건물·층별 실제 크기와 실외 배치도 위 위치 */
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "fire_nav_floor")
@SQLRestriction("DELETED_YN = 'N'")
public class NavFloor extends NavBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "NAV_FLOOR_ID")
    private Long navFloorId;

    @Column(name = "BUILDING_ID", nullable = false)
    private Long buildingId;

    @Column(name = "FLOOR_ID", nullable = false)
    private Long floorId;

    @Column(name = "PLAN_IMAGE_PATH", length = 300)
    private String planImagePath;

    @Column(name = "WIDTH_M", nullable = false, precision = 8, scale = 2)
    private BigDecimal widthM;

    @Column(name = "DEPTH_M", nullable = false, precision = 8, scale = 2)
    private BigDecimal depthM;

    @Column(name = "FLOOR_HEIGHT_M", nullable = false, precision = 6, scale = 2)
    private BigDecimal floorHeightM;

    @Column(name = "ELEVATION_M", nullable = false, precision = 8, scale = 2)
    private BigDecimal elevationM;

    /** 건물 기준 이 층 평면도 중심 위치(m) — 층마다 평면도가 담은 범위가 달라 위아래 층을 맞출 때 쓴다 */
    @Column(name = "OFFSET_X_M", nullable = false, precision = 9, scale = 2)
    private BigDecimal offsetXM;

    @Column(name = "OFFSET_Z_M", nullable = false, precision = 9, scale = 2)
    private BigDecimal offsetZM;

    @Column(name = "SITE_X_M", nullable = false, precision = 9, scale = 2)
    private BigDecimal siteXM;

    @Column(name = "SITE_Z_M", nullable = false, precision = 9, scale = 2)
    private BigDecimal siteZM;

    @Column(name = "SITE_ROTATION_DEG", nullable = false, precision = 6, scale = 2)
    private BigDecimal siteRotationDeg;

    @Column(name = "NOTE", length = 500)
    private String note;

    public static NavFloor create(Long buildingId, Long floorId, Long userId) {
        NavFloor f = new NavFloor();
        f.buildingId = buildingId;
        f.floorId = floorId;
        f.widthM = new BigDecimal("20");
        f.depthM = new BigDecimal("12");
        f.floorHeightM = new BigDecimal("4");
        f.elevationM = BigDecimal.ZERO;
        f.offsetXM = BigDecimal.ZERO;
        f.offsetZM = BigDecimal.ZERO;
        f.siteXM = BigDecimal.ZERO;
        f.siteZM = BigDecimal.ZERO;
        f.siteRotationDeg = BigDecimal.ZERO;
        f.markCreatedBy(userId);
        return f;
    }

    public void update(String planImagePath, BigDecimal widthM, BigDecimal depthM, BigDecimal floorHeightM,
                       BigDecimal elevationM, BigDecimal offsetXM, BigDecimal offsetZM, BigDecimal siteXM, BigDecimal siteZM, BigDecimal siteRotationDeg,
                       String note, Long userId) {
        this.planImagePath = planImagePath;
        this.widthM = widthM;
        this.depthM = depthM;
        this.floorHeightM = floorHeightM;
        this.elevationM = elevationM;
        this.offsetXM = offsetXM;
        this.offsetZM = offsetZM;
        this.siteXM = siteXM;
        this.siteZM = siteZM;
        this.siteRotationDeg = siteRotationDeg;
        this.note = note;
        markUpdatedBy(userId);
    }
}
