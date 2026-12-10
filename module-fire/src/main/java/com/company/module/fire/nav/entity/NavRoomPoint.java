package com.company.module.fire.nav.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.SQLRestriction;

import java.math.BigDecimal;

/** 방 외곽선 꼭짓점 (방 저장 때 통째로 새로 쓴다) */
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "fire_nav_room_point")
@SQLRestriction("DELETED_YN = 'N'")
public class NavRoomPoint extends NavBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "NAV_ROOM_POINT_ID")
    private Long navRoomPointId;

    @Column(name = "NAV_ROOM_ID", nullable = false)
    private Long navRoomId;

    @Column(name = "POINT_SEQ", nullable = false)
    private Integer pointSeq;

    @Column(name = "X", nullable = false, precision = 9, scale = 4) private BigDecimal x;
    @Column(name = "Y", nullable = false, precision = 9, scale = 4) private BigDecimal y;

    public static NavRoomPoint create(Long navRoomId, int seq, BigDecimal x, BigDecimal y, Long userId) {
        NavRoomPoint p = new NavRoomPoint();
        p.navRoomId = navRoomId;
        p.pointSeq = seq;
        p.x = x;
        p.y = y;
        p.markCreatedBy(userId);
        return p;
    }
}
