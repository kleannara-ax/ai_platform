package com.company.module.fire.nav.dto;

import java.math.BigDecimal;
import java.util.List;

/**
 * 길 안내 모델 — 조회 응답과 저장 요청이 같은 모양이다 (편집기가 받은 그대로 고쳐서 돌려보낸다).
 *
 * <p>좌표 X·Y 는 그 층 평면도 기준 % (소화기 좌표와 같다).
 * <p>저장 때 새로 만든 계단·통로 점은 id 에 음수 임시 번호를 넣는다. 통로 선·계단 끝 점은 그 임시 번호로 가리킬 수 있다.
 *    서버가 실제 번호로 바꿔 저장하고, 요청에 없는 기존 항목은 삭제 표시한다.
 */
public final class NavModel {

    private NavModel() {
    }

    /** 건물 하나의 모델 */
    public record Building(Long buildingId, String buildingName, List<Floor> floors, List<Stair> stairs, List<Edge> edges) {
    }

    /** 층 하나 — 실제 크기와 그 층의 벽·방·문·통로 점 */
    public record Floor(Long navFloorId, Long floorId, String floorName, String planImagePath,
                        BigDecimal widthM, BigDecimal depthM, BigDecimal floorHeightM, BigDecimal elevationM,
                        BigDecimal offsetXM, BigDecimal offsetZM, BigDecimal siteXM, BigDecimal siteZM, BigDecimal siteRotationDeg, String note,
                        List<Wall> walls, List<Room> rooms, List<Door> doors, List<Node> nodes,
                        List<Furniture> furniture) {
    }

    /** 집기 — 위치는 평면도 %, 크기(가로·세로·높이)는 실제 m, angleDeg 는 평면도 기준 시계 방향 */
    public record Furniture(Long id, String furnitureType, String furnitureName, BigDecimal x, BigDecimal y,
                            BigDecimal widthM, BigDecimal depthM, BigDecimal heightM, BigDecimal angleDeg) {
    }

    public record Wall(Long id, BigDecimal x1, BigDecimal y1, BigDecimal x2, BigDecimal y2,
                       BigDecimal thicknessM, BigDecimal heightM, String wallType) {
    }

    public record Room(Long id, String roomName, String roomType, BigDecimal labelX, BigDecimal labelY,
                       Boolean searchable, List<Point> points) {
    }

    public record Point(BigDecimal x, BigDecimal y) {
    }

    public record Door(Long id, BigDecimal x, BigDecimal y, BigDecimal widthM, BigDecimal angleDeg, String doorType,
                       Boolean entrance, String entranceName) {
    }

    /**
     * 계단 — 아래층·위층은 층 마스터 ID(floorId)로 가리킨다.
     * upperX·upperY 는 같은 첫 단 위치를 위층 평면도에서 본 좌표(%) — 두 층을 이 계단으로 맞물릴 때 쓴다 (없으면 null)
     */
    public record Stair(Long id, String stairName, Long lowerFloorId, Long upperFloorId, String shape,
                        BigDecimal startX, BigDecimal startY, BigDecimal angleDeg, BigDecimal flightWidthM,
                        BigDecimal runLengthM, Integer stepCount, BigDecimal landingDepthM, String turnDir,
                        BigDecimal gapM, BigDecimal upperX, BigDecimal upperY) {
    }

    /** 통로 점 — 계단 끝이면 stairId(임시 번호 가능)와 stairEnd(BOTTOM/TOP) */
    public record Node(Long id, BigDecimal x, BigDecimal y, String nodeType, String nodeName, Long stairId, String stairEnd) {
    }

    public record Edge(Long id, Long fromNodeId, Long toNodeId, String edgeType, Boolean oneWay) {
    }

    /** 모델이 있는 건물 목록 한 줄 */
    public record BuildingSummary(Long buildingId, String buildingName, long floorCount) {
    }
}
