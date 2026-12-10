package com.company.module.fire.nav.service;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.ErrorCode;
import com.company.module.fire.entity.Building;
import com.company.module.fire.entity.Floor;
import com.company.module.fire.nav.dto.NavModel;
import com.company.module.fire.nav.entity.*;
import com.company.module.fire.nav.repository.*;
import com.company.module.fire.repository.BuildingRepository;
import com.company.module.fire.repository.FloorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * 길 안내 모델 조회·저장.
 * 저장은 건물 하나를 통째로 받는다: 요청에 있는 항목은 만들거나 고치고, 요청에 없는 기존 항목은 삭제 표시한다.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class NavModelService {

    private static final Set<String> WALL_TYPES = Set.of("EXTERIOR", "INTERIOR", "GLASS", "RAILING");
    private static final Set<String> ROOM_TYPES = Set.of("ROOM", "CORRIDOR", "TOILET", "STAIR", "MACHINE", "OUTDOOR", "OUTLINE");
    private static final Set<String> DOOR_TYPES = Set.of("SINGLE", "DOUBLE", "OPENING", "EMERGENCY");
    private static final Set<String> FURNITURE_TYPES = Set.of("TABLE", "ROUND_TABLE", "DESK", "CHAIR", "SOFA", "CABINET",
            "SHELF", "PARTITION", "COUNTER", "BED", "PLANT", "MACHINE", "BOX");
    private static final Set<String> NODE_TYPES = Set.of("PATH", "DOOR", "STAIR", "ENTRANCE", "GATE");
    private static final Set<String> EDGE_TYPES = Set.of("WALK", "STAIR", "OUTDOOR", "LINK");
    private static final Set<String> STAIR_SHAPES = Set.of("STRAIGHT", "STRAIGHT_LANDING", "L_TURN", "U_TURN", "SPIRAL");

    private final BuildingRepository buildingRepository;
    private final FloorRepository floorRepository;
    private final NavFloorRepository floorRepo;
    private final NavWallRepository wallRepo;
    private final NavRoomRepository roomRepo;
    private final NavRoomPointRepository pointRepo;
    private final NavDoorRepository doorRepo;
    private final NavFurnitureRepository furnitureRepo;
    private final NavStairRepository stairRepo;
    private final NavNodeRepository nodeRepo;
    private final NavEdgeRepository edgeRepo;

    // ───────────────────────── 조회 ─────────────────────────

    public List<NavModel.BuildingSummary> listBuildings() {
        Map<Long, String> names = buildingRepository.findAll().stream()
                .collect(Collectors.toMap(Building::getBuildingId, Building::getBuildingName, (a, b) -> a));
        return floorRepo.countFloorsByBuilding().stream()
                .map(c -> new NavModel.BuildingSummary(c.getBuildingId(), names.getOrDefault(c.getBuildingId(), ""), c.getFloorCount()))
                .sorted(Comparator.comparing(NavModel.BuildingSummary::buildingName))
                .toList();
    }

    public NavModel.Building getBuildingModel(Long buildingId) {
        Building building = buildingRepository.findById(buildingId)
                .orElseThrow(() -> new BusinessException(ErrorCode.RESOURCE_NOT_FOUND, "건물을 찾을 수 없습니다."));
        List<NavFloor> floors = floorRepo.findAllByBuildingIdOrderByElevationMAsc(buildingId);
        Map<Long, String> floorNames = floorRepository.findAll().stream()
                .collect(Collectors.toMap(Floor::getFloorId, Floor::getFloorName, (a, b) -> a));
        Map<Long, Long> floorIdOfNav = floors.stream().collect(Collectors.toMap(NavFloor::getNavFloorId, NavFloor::getFloorId));
        Set<Long> navIds = floorIdOfNav.keySet();
        if (navIds.isEmpty()) {
            return new NavModel.Building(buildingId, building.getBuildingName(), List.of(), List.of(), List.of());
        }

        Map<Long, List<NavWall>> walls = group(wallRepo.findAllByNavFloorIdIn(navIds), NavWall::getNavFloorId);
        List<NavRoom> roomList = roomRepo.findAllByNavFloorIdIn(navIds);
        Map<Long, List<NavRoom>> rooms = group(roomList, NavRoom::getNavFloorId);
        Map<Long, List<NavRoomPoint>> points = roomList.isEmpty() ? Map.of()
                : group(pointRepo.findAllByNavRoomIdInOrderByNavRoomIdAscPointSeqAsc(roomList.stream().map(NavRoom::getNavRoomId).toList()), NavRoomPoint::getNavRoomId);
        Map<Long, List<NavDoor>> doors = group(doorRepo.findAllByNavFloorIdIn(navIds), NavDoor::getNavFloorId);
        Map<Long, List<NavFurniture>> furniture = group(furnitureRepo.findAllByNavFloorIdIn(navIds), NavFurniture::getNavFloorId);
        List<NavNode> nodeList = nodeRepo.findAllByNavFloorIdIn(navIds);
        Map<Long, List<NavNode>> nodes = group(nodeList, NavNode::getNavFloorId);
        List<NavStair> stairs = stairRepo.findAllTouching(navIds);
        List<NavEdge> edges = nodeList.isEmpty() ? List.of() : edgeRepo.findAllTouching(nodeList.stream().map(NavNode::getNavNodeId).toList());

        List<NavModel.Floor> floorDtos = floors.stream().map(f -> new NavModel.Floor(
                f.getNavFloorId(), f.getFloorId(), floorNames.getOrDefault(f.getFloorId(), ""), f.getPlanImagePath(),
                f.getWidthM(), f.getDepthM(), f.getFloorHeightM(), f.getElevationM(),
                f.getOffsetXM(), f.getOffsetZM(), f.getSiteXM(), f.getSiteZM(), f.getSiteRotationDeg(), f.getNote(),
                walls.getOrDefault(f.getNavFloorId(), List.of()).stream().map(w -> new NavModel.Wall(w.getNavWallId(),
                        w.getX1(), w.getY1(), w.getX2(), w.getY2(), w.getThicknessM(), w.getHeightM(), w.getWallType())).toList(),
                rooms.getOrDefault(f.getNavFloorId(), List.of()).stream().map(r -> new NavModel.Room(r.getNavRoomId(),
                        r.getRoomName(), r.getRoomType(), r.getLabelX(), r.getLabelY(), "Y".equals(r.getSearchableYn()),
                        points.getOrDefault(r.getNavRoomId(), List.of()).stream().map(p -> new NavModel.Point(p.getX(), p.getY())).toList())).toList(),
                doors.getOrDefault(f.getNavFloorId(), List.of()).stream().map(d -> new NavModel.Door(d.getNavDoorId(),
                        d.getX(), d.getY(), d.getWidthM(), d.getAngleDeg(), d.getDoorType(), "Y".equals(d.getEntranceYn()), d.getEntranceName())).toList(),
                nodes.getOrDefault(f.getNavFloorId(), List.of()).stream().map(n -> new NavModel.Node(n.getNavNodeId(),
                        n.getX(), n.getY(), n.getNodeType(), n.getNodeName(), n.getNavStairId(), n.getStairEnd())).toList(),
                furniture.getOrDefault(f.getNavFloorId(), List.of()).stream().map(u -> new NavModel.Furniture(u.getNavFurnitureId(),
                        u.getFurnitureType(), u.getFurnitureName(), u.getX(), u.getY(), u.getWidthM(), u.getDepthM(),
                        u.getHeightM(), u.getAngleDeg())).toList()
        )).toList();
        List<NavModel.Stair> stairDtos = stairs.stream().map(s -> new NavModel.Stair(s.getNavStairId(), s.getStairName(),
                floorIdOfNav.get(s.getLowerNavFloorId()), floorIdOfNav.get(s.getUpperNavFloorId()), s.getShape(),
                s.getStartX(), s.getStartY(), s.getAngleDeg(), s.getFlightWidthM(), s.getRunLengthM(), s.getStepCount(),
                s.getLandingDepthM(), s.getTurnDir(), s.getGapM(), s.getUpperX(), s.getUpperY())).toList();
        List<NavModel.Edge> edgeDtos = edges.stream().map(e -> new NavModel.Edge(e.getNavEdgeId(), e.getFromNodeId(),
                e.getToNodeId(), e.getEdgeType(), "Y".equals(e.getOneWayYn()))).toList();
        return new NavModel.Building(buildingId, building.getBuildingName(), floorDtos, stairDtos, edgeDtos);
    }

    // ───────────────────────── 저장 ─────────────────────────

    @Transactional
    public NavModel.Building saveBuildingModel(Long buildingId, NavModel.Building req, Long userId) {
        buildingRepository.findById(buildingId)
                .orElseThrow(() -> new BusinessException(ErrorCode.RESOURCE_NOT_FOUND, "건물을 찾을 수 없습니다."));
        List<NavModel.Floor> reqFloors = req.floors() == null ? List.of() : req.floors();

        // 1) 층: floorId 기준으로 만들거나 고친다 (요청에 없는 층은 그대로 둔다)
        Map<Long, NavFloor> navByFloorId = new HashMap<>();
        for (NavFloor f : floorRepo.findAllByBuildingIdOrderByElevationMAsc(buildingId)) navByFloorId.put(f.getFloorId(), f);
        for (NavModel.Floor rf : reqFloors) {
            if (rf.floorId() == null) throw invalid("층 ID 가 없는 층이 있습니다.");
            NavFloor f = navByFloorId.get(rf.floorId());
            if (f == null) {
                f = floorRepo.findAnyByBuildingIdAndFloorId(buildingId, rf.floorId()).orElse(null);
                if (f != null && f.isDeleted()) throw invalid("삭제된 층 모델이 있습니다. 관리자에게 문의하세요.");
                if (f == null) f = floorRepo.save(NavFloor.create(buildingId, rf.floorId(), userId));
                navByFloorId.put(rf.floorId(), f);
            }
            f.update(trim(rf.planImagePath(), 300), positive(rf.widthM(), "가로 길이"), positive(rf.depthM(), "세로 길이"),
                    positive(rf.floorHeightM(), "층고"), nz(rf.elevationM()), nz(rf.offsetXM()), nz(rf.offsetZM()), nz(rf.siteXM()), nz(rf.siteZM()),
                    nz(rf.siteRotationDeg()), trim(rf.note(), 500), userId);
        }
        Set<Long> navIds = navByFloorId.values().stream().map(NavFloor::getNavFloorId).collect(Collectors.toSet());

        // 2) 층별 벽·방·문
        for (NavModel.Floor rf : reqFloors) {
            Long navId = navByFloorId.get(rf.floorId()).getNavFloorId();
            saveWalls(navId, rf.walls(), userId);
            saveRooms(navId, rf.rooms(), userId);
            saveDoors(navId, rf.doors(), userId);
            // 집기 목록이 아예 없는 요청(옛 화면)은 기존 집기를 건드리지 않는다
            if (rf.furniture() != null) saveFurniture(navId, rf.furniture(), userId);
        }

        // 3) 계단 (임시 번호 → 실제 번호)
        Map<Long, Long> stairIdMap = new HashMap<>();
        Map<Long, NavStair> existingStairs = byId(stairRepo.findAllTouching(navIds), NavStair::getNavStairId);
        Set<Long> keptStairs = new HashSet<>();
        for (NavModel.Stair rs : nvl(req.stairs())) {
            NavFloor lower = navByFloorId.get(rs.lowerFloorId()), upper = navByFloorId.get(rs.upperFloorId());
            if (lower == null || upper == null) throw invalid("계단의 아래층·위층이 이 건물 모델에 없습니다.");
            if (lower == upper) throw invalid("계단의 아래층과 위층이 같습니다.");
            NavStair s = rs.id() != null && rs.id() > 0 ? existingStairs.get(rs.id()) : null;
            if (s == null) s = NavStair.create(userId);
            int steps = rs.stepCount() == null ? 24 : rs.stepCount();
            if (steps < 2 || steps > 200) throw invalid("계단 단 수는 2~200 이어야 합니다.");
            String shape = pick(rs.shape(), STAIR_SHAPES, "U_TURN", "계단 모양");
            s.update(trim(rs.stairName(), 100), lower.getNavFloorId(), upper.getNavFloorId(), shape,
                    pct(rs.startX()), pct(rs.startY()), nz(rs.angleDeg()), positive(rs.flightWidthM(), "계단 폭"),
                    positive(rs.runLengthM(), "계단 길이"), steps, positive(rs.landingDepthM(), "참 깊이"),
                    "RIGHT".equals(rs.turnDir()) ? "RIGHT" : "LEFT", nz(rs.gapM()),
                    rs.upperX() == null || rs.upperY() == null ? null : linkPct(rs.upperX()),
                    rs.upperX() == null || rs.upperY() == null ? null : linkPct(rs.upperY()), userId);
            s = stairRepo.save(s);
            keptStairs.add(s.getNavStairId());
            if (rs.id() != null) stairIdMap.put(rs.id(), s.getNavStairId());
        }
        existingStairs.values().stream().filter(s -> !keptStairs.contains(s.getNavStairId())).forEach(s -> s.delete(userId));

        // 4) 통로 점 (임시 번호 → 실제 번호)
        Map<Long, Long> nodeIdMap = new HashMap<>();
        Map<Long, NavNode> existingNodes = byId(nodeRepo.findAllByNavFloorIdIn(navIds), NavNode::getNavNodeId);
        Set<Long> keptNodes = new HashSet<>();
        for (NavModel.Floor rf : reqFloors) {
            Long navId = navByFloorId.get(rf.floorId()).getNavFloorId();
            for (NavModel.Node rn : nvl(rf.nodes())) {
                NavNode n = rn.id() != null && rn.id() > 0 ? existingNodes.get(rn.id()) : null;
                if (n == null) n = NavNode.create(navId, userId);
                Long stairId = rn.stairId() == null ? null : stairIdMap.getOrDefault(rn.stairId(), keptStairs.contains(rn.stairId()) ? rn.stairId() : null);
                n.update(navId, pct(rn.x()), pct(rn.y()), pick(rn.nodeType(), NODE_TYPES, "PATH", "통로 점 종류"),
                        trim(rn.nodeName(), 100), stairId, stairId == null ? null : ("TOP".equals(rn.stairEnd()) ? "TOP" : "BOTTOM"), userId);
                n = nodeRepo.save(n);
                keptNodes.add(n.getNavNodeId());
                if (rn.id() != null) nodeIdMap.put(rn.id(), n.getNavNodeId());
            }
        }
        // 요청에 실린 층의 점만 정리한다 (다른 층 점은 그대로)
        Set<Long> reqNavIds = reqFloors.stream().map(rf -> navByFloorId.get(rf.floorId()).getNavFloorId()).collect(Collectors.toSet());
        existingNodes.values().stream()
                .filter(n -> reqNavIds.contains(n.getNavFloorId()) && !keptNodes.contains(n.getNavNodeId()))
                .forEach(n -> n.delete(userId));

        // 5) 통로 선: (시작, 끝) 쌍 기준
        Set<Long> allNodeIds = new HashSet<>(keptNodes);
        existingNodes.values().stream().filter(n -> !n.isDeleted()).forEach(n -> allNodeIds.add(n.getNavNodeId()));
        Map<String, NavEdge> existingEdges = new HashMap<>();
        if (!existingNodes.isEmpty()) {
            for (NavEdge e : edgeRepo.findAllTouching(existingNodes.keySet())) existingEdges.put(e.getFromNodeId() + ">" + e.getToNodeId(), e);
        }
        Set<String> keptEdges = new HashSet<>();
        for (NavModel.Edge re : nvl(req.edges())) {
            Long from = resolveNode(re.fromNodeId(), nodeIdMap, allNodeIds), to = resolveNode(re.toNodeId(), nodeIdMap, allNodeIds);
            if (from == null || to == null) throw invalid("통로 선이 없는 통로 점을 가리킵니다.");
            if (from.equals(to)) continue;
            String key = from + ">" + to;
            if (keptEdges.contains(key)) continue;
            String type = pick(re.edgeType(), EDGE_TYPES, "WALK", "통로 선 종류");
            boolean oneWay = Boolean.TRUE.equals(re.oneWay());
            NavEdge e = existingEdges.get(key);
            if (e == null) e = edgeRepo.save(NavEdge.create(from, to, type, oneWay, userId));
            else e.update(type, oneWay, userId);
            keptEdges.add(key);
        }
        existingEdges.forEach((key, e) -> { if (!keptEdges.contains(key)) e.delete(userId); });
        // 삭제한 점에 붙은 선도 지운다
        Set<Long> removedNodes = existingNodes.values().stream().filter(NavNode::isDeleted).map(NavNode::getNavNodeId).collect(Collectors.toSet());
        existingEdges.values().stream().filter(e -> removedNodes.contains(e.getFromNodeId()) || removedNodes.contains(e.getToNodeId()))
                .forEach(e -> { if (!e.isDeleted()) e.delete(userId); });

        floorRepo.flush();
        return getBuildingModel(buildingId);
    }

    private void saveWalls(Long navId, List<NavModel.Wall> reqs, Long userId) {
        Map<Long, NavWall> existing = byId(wallRepo.findAllByNavFloorIdIn(List.of(navId)), NavWall::getNavWallId);
        Set<Long> kept = new HashSet<>();
        for (NavModel.Wall r : nvl(reqs)) {
            NavWall w = r.id() != null ? existing.get(r.id()) : null;
            if (w == null) w = NavWall.create(navId, userId);
            w.update(pct(r.x1()), pct(r.y1()), pct(r.x2()), pct(r.y2()), positive(r.thicknessM(), "벽 두께"),
                    r.heightM() == null ? null : positive(r.heightM(), "벽 높이"), pick(r.wallType(), WALL_TYPES, "INTERIOR", "벽 종류"), userId);
            kept.add(wallRepo.save(w).getNavWallId());
        }
        existing.values().stream().filter(w -> !kept.contains(w.getNavWallId())).forEach(w -> w.delete(userId));
    }

    private void saveRooms(Long navId, List<NavModel.Room> reqs, Long userId) {
        Map<Long, NavRoom> existing = byId(roomRepo.findAllByNavFloorIdIn(List.of(navId)), NavRoom::getNavRoomId);
        Set<Long> kept = new HashSet<>();
        for (NavModel.Room r : nvl(reqs)) {
            String name = trim(r.roomName(), 100);
            if (name == null || name.isBlank()) throw invalid("이름이 없는 방이 있습니다.");
            NavRoom room = r.id() != null ? existing.get(r.id()) : null;
            if (room == null) room = NavRoom.create(navId, userId);
            room.update(name, pick(r.roomType(), ROOM_TYPES, "ROOM", "방 종류"),
                    r.labelX() == null ? null : pct(r.labelX()), r.labelY() == null ? null : pct(r.labelY()),
                    !Boolean.FALSE.equals(r.searchable()), userId);
            room = roomRepo.save(room);
            kept.add(room.getNavRoomId());
            // 꼭짓점은 통째로 새로 쓴다
            for (NavRoomPoint p : pointRepo.findAllByNavRoomIdInOrderByNavRoomIdAscPointSeqAsc(List.of(room.getNavRoomId()))) p.delete(userId);
            int seq = 1;
            for (NavModel.Point p : nvl(r.points())) pointRepo.save(NavRoomPoint.create(room.getNavRoomId(), seq++, pct(p.x()), pct(p.y()), userId));
        }
        for (NavRoom room : existing.values()) {
            if (kept.contains(room.getNavRoomId())) continue;
            room.delete(userId);
            for (NavRoomPoint p : pointRepo.findAllByNavRoomIdInOrderByNavRoomIdAscPointSeqAsc(List.of(room.getNavRoomId()))) p.delete(userId);
        }
    }

    private void saveDoors(Long navId, List<NavModel.Door> reqs, Long userId) {
        Map<Long, NavDoor> existing = byId(doorRepo.findAllByNavFloorIdIn(List.of(navId)), NavDoor::getNavDoorId);
        Set<Long> kept = new HashSet<>();
        for (NavModel.Door r : nvl(reqs)) {
            NavDoor d = r.id() != null ? existing.get(r.id()) : null;
            if (d == null) d = NavDoor.create(navId, userId);
            d.update(pct(r.x()), pct(r.y()), positive(r.widthM(), "문 폭"), nz(r.angleDeg()),
                    pick(r.doorType(), DOOR_TYPES, "SINGLE", "문 종류"), Boolean.TRUE.equals(r.entrance()), trim(r.entranceName(), 100), userId);
            kept.add(doorRepo.save(d).getNavDoorId());
        }
        existing.values().stream().filter(d -> !kept.contains(d.getNavDoorId())).forEach(d -> d.delete(userId));
    }

    private void saveFurniture(Long navId, List<NavModel.Furniture> reqs, Long userId) {
        Map<Long, NavFurniture> existing = byId(furnitureRepo.findAllByNavFloorIdIn(List.of(navId)), NavFurniture::getNavFurnitureId);
        Set<Long> kept = new HashSet<>();
        for (NavModel.Furniture r : reqs) {
            NavFurniture u = r.id() != null ? existing.get(r.id()) : null;
            if (u == null) u = NavFurniture.create(navId, userId);
            u.update(pick(r.furnitureType(), FURNITURE_TYPES, "BOX", "집기 종류"), trim(r.furnitureName(), 100),
                    pct(r.x()), pct(r.y()), positive(r.widthM(), "집기 가로"), positive(r.depthM(), "집기 세로"),
                    positive(r.heightM(), "집기 높이"), nz(r.angleDeg()), userId);
            kept.add(furnitureRepo.save(u).getNavFurnitureId());
        }
        existing.values().stream().filter(u -> !kept.contains(u.getNavFurnitureId())).forEach(u -> u.delete(userId));
    }

    // ───────────────────────── 도우미 ─────────────────────────

    private static Long resolveNode(Long id, Map<Long, Long> map, Set<Long> valid) {
        if (id == null) return null;
        if (map.containsKey(id)) return map.get(id);
        return valid.contains(id) ? id : null;
    }

    private static <T> Map<Long, List<T>> group(List<T> list, Function<T, Long> key) {
        return list.stream().collect(Collectors.groupingBy(key));
    }

    private static <T> Map<Long, T> byId(List<T> list, Function<T, Long> key) {
        Map<Long, T> map = new LinkedHashMap<>();
        for (T t : list) map.put(key.apply(t), t);
        return map;
    }

    private static <T> List<T> nvl(List<T> list) {
        return list == null ? List.of() : list;
    }

    private static BusinessException invalid(String message) {
        return new BusinessException(ErrorCode.INVALID_INPUT, message);
    }

    private static String pick(String value, Set<String> allowed, String fallback, String label) {
        if (value == null || value.isBlank()) return fallback;
        String v = value.trim().toUpperCase(Locale.ROOT);
        if (!allowed.contains(v)) throw invalid(label + " 값이 올바르지 않습니다: " + value);
        return v;
    }

    /** % 좌표 — 평면도 밖으로 조금 나가는 것은 허용 (-20 ~ 120) */
    private static BigDecimal pct(BigDecimal v) {
        if (v == null) throw invalid("좌표가 비어 있습니다.");
        if (v.compareTo(new BigDecimal("-20")) < 0 || v.compareTo(new BigDecimal("120")) > 0) throw invalid("좌표는 -20 ~ 120 % 범위여야 합니다.");
        return v.setScale(4, java.math.RoundingMode.HALF_UP);
    }

    /** 계단 연동 좌표 — 위층 평면도가 아래층보다 작으면 평면도 밖(0~100 % 밖)에 놓일 수 있어 넓게 받는다 */
    private static BigDecimal linkPct(BigDecimal v) {
        if (v.compareTo(new BigDecimal("-900")) < 0 || v.compareTo(new BigDecimal("1000")) > 0) throw invalid("계단 연동 좌표가 범위를 벗어났습니다.");
        return v.setScale(4, java.math.RoundingMode.HALF_UP);
    }

    private static BigDecimal positive(BigDecimal v, String label) {
        if (v == null || v.signum() <= 0) throw invalid(label + "은(는) 0 보다 커야 합니다.");
        return v;
    }

    private static BigDecimal nz(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v;
    }

    private static String trim(String v, int max) {
        if (v == null) return null;
        String t = v.trim();
        if (t.isEmpty()) return null;
        return t.length() > max ? t.substring(0, max) : t;
    }
}
