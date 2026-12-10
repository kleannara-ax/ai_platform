package com.company.module.fire.nav.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.SQLRestriction;

import java.math.BigDecimal;

/** 길 안내 문 — 벽에 뚫린 출입 지점. ENTRANCE_YN='Y' 면 건물 출입구(출발점 목록) */
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "fire_nav_door")
@SQLRestriction("DELETED_YN = 'N'")
public class NavDoor extends NavBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "NAV_DOOR_ID")
    private Long navDoorId;

    @Column(name = "NAV_FLOOR_ID", nullable = false)
    private Long navFloorId;

    @Column(name = "X", nullable = false, precision = 9, scale = 4) private BigDecimal x;
    @Column(name = "Y", nullable = false, precision = 9, scale = 4) private BigDecimal y;

    @Column(name = "WIDTH_M", nullable = false, precision = 5, scale = 2)
    private BigDecimal widthM;

    @Column(name = "ANGLE_DEG", nullable = false, precision = 6, scale = 2)
    private BigDecimal angleDeg;

    @Column(name = "DOOR_TYPE", nullable = false, length = 20)
    private String doorType;

    @Column(name = "ENTRANCE_YN", nullable = false, length = 1)
    private String entranceYn;

    @Column(name = "ENTRANCE_NAME", length = 100)
    private String entranceName;

    public static NavDoor create(Long navFloorId, Long userId) {
        NavDoor d = new NavDoor();
        d.navFloorId = navFloorId;
        d.markCreatedBy(userId);
        return d;
    }

    public void update(BigDecimal x, BigDecimal y, BigDecimal widthM, BigDecimal angleDeg, String doorType,
                       boolean entrance, String entranceName, Long userId) {
        this.x = x; this.y = y;
        this.widthM = widthM;
        this.angleDeg = angleDeg;
        this.doorType = doorType;
        this.entranceYn = entrance ? "Y" : "N";
        this.entranceName = entranceName;
        if (navDoorId != null) markUpdatedBy(userId);
    }
}
