package com.company.module.fire.nav.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.SQLRestriction;

import java.math.BigDecimal;

/** 길 안내 방 — 이름·종류·이름 위치 (외곽선은 NavRoomPoint) */
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "fire_nav_room")
@SQLRestriction("DELETED_YN = 'N'")
public class NavRoom extends NavBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "NAV_ROOM_ID")
    private Long navRoomId;

    @Column(name = "NAV_FLOOR_ID", nullable = false)
    private Long navFloorId;

    @Column(name = "ROOM_NAME", nullable = false, length = 100)
    private String roomName;

    @Column(name = "ROOM_TYPE", nullable = false, length = 30)
    private String roomType;

    @Column(name = "LABEL_X", precision = 9, scale = 4) private BigDecimal labelX;
    @Column(name = "LABEL_Y", precision = 9, scale = 4) private BigDecimal labelY;

    @Column(name = "SEARCHABLE_YN", nullable = false, length = 1)
    private String searchableYn;

    public static NavRoom create(Long navFloorId, Long userId) {
        NavRoom r = new NavRoom();
        r.navFloorId = navFloorId;
        r.markCreatedBy(userId);
        return r;
    }

    public void update(String roomName, String roomType, BigDecimal labelX, BigDecimal labelY, boolean searchable, Long userId) {
        this.roomName = roomName;
        this.roomType = roomType;
        this.labelX = labelX;
        this.labelY = labelY;
        this.searchableYn = searchable ? "Y" : "N";
        if (navRoomId != null) markUpdatedBy(userId);
    }
}
