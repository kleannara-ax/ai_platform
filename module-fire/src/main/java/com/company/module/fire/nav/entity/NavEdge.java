package com.company.module.fire.nav.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.SQLRestriction;

/** 두 통로 점을 잇는 걸을 수 있는 길 */
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Entity
@Table(name = "fire_nav_edge")
@SQLRestriction("DELETED_YN = 'N'")
public class NavEdge extends NavBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "NAV_EDGE_ID")
    private Long navEdgeId;

    @Column(name = "FROM_NODE_ID", nullable = false)
    private Long fromNodeId;

    @Column(name = "TO_NODE_ID", nullable = false)
    private Long toNodeId;

    @Column(name = "EDGE_TYPE", nullable = false, length = 20)
    private String edgeType;

    @Column(name = "ONE_WAY_YN", nullable = false, length = 1)
    private String oneWayYn;

    public static NavEdge create(Long fromNodeId, Long toNodeId, String edgeType, boolean oneWay, Long userId) {
        NavEdge e = new NavEdge();
        e.fromNodeId = fromNodeId;
        e.toNodeId = toNodeId;
        e.edgeType = edgeType;
        e.oneWayYn = oneWay ? "Y" : "N";
        e.markCreatedBy(userId);
        return e;
    }

    public void update(String edgeType, boolean oneWay, Long userId) {
        this.edgeType = edgeType;
        this.oneWayYn = oneWay ? "Y" : "N";
        markUpdatedBy(userId);
    }
}
