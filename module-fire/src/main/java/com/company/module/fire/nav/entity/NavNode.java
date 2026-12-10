package com.company.module.fire.nav.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.SQLRestriction;

import java.math.BigDecimal;

/** 길 찾기 연결망의 점 (복도 꺾이는 곳·문·계단 끝·출입구·정문) */
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "fire_nav_node")
@SQLRestriction("DELETED_YN = 'N'")
public class NavNode extends NavBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "NAV_NODE_ID")
    private Long navNodeId;

    @Column(name = "NAV_FLOOR_ID", nullable = false)
    private Long navFloorId;

    @Column(name = "X", nullable = false, precision = 9, scale = 4) private BigDecimal x;
    @Column(name = "Y", nullable = false, precision = 9, scale = 4) private BigDecimal y;

    @Column(name = "NODE_TYPE", nullable = false, length = 20)
    private String nodeType;

    @Column(name = "NODE_NAME", length = 100)
    private String nodeName;

    @Column(name = "NAV_DOOR_ID")
    private Long navDoorId;

    @Column(name = "NAV_STAIR_ID")
    private Long navStairId;

    @Column(name = "STAIR_END", length = 10)
    private String stairEnd;

    public static NavNode create(Long navFloorId, Long userId) {
        NavNode n = new NavNode();
        n.navFloorId = navFloorId;
        n.markCreatedBy(userId);
        return n;
    }

    public void update(Long navFloorId, BigDecimal x, BigDecimal y, String nodeType, String nodeName,
                       Long navStairId, String stairEnd, Long userId) {
        this.navFloorId = navFloorId;
        this.x = x; this.y = y;
        this.nodeType = nodeType;
        this.nodeName = nodeName;
        this.navStairId = navStairId;
        this.stairEnd = stairEnd;
        if (navNodeId != null) markUpdatedBy(userId);
    }
}
