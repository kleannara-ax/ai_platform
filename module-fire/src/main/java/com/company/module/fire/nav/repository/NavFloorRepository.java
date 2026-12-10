package com.company.module.fire.nav.repository;

import com.company.module.fire.nav.entity.NavFloor;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

/** 기본 조회는 삭제되지 않은 행만 본다 (엔티티의 @SQLRestriction). */
public interface NavFloorRepository extends JpaRepository<NavFloor, Long> {

    List<NavFloor> findAllByBuildingIdOrderByElevationMAsc(Long buildingId);

    Optional<NavFloor> findByBuildingIdAndFloorId(Long buildingId, Long floorId);

    @Query(value = "SELECT * FROM fire_nav_floor WHERE BUILDING_ID = :buildingId AND FLOOR_ID = :floorId", nativeQuery = true)
    Optional<NavFloor> findAnyByBuildingIdAndFloorId(@Param("buildingId") Long buildingId, @Param("floorId") Long floorId);

    @Query("SELECT f.buildingId AS buildingId, COUNT(f) AS floorCount FROM NavFloor f GROUP BY f.buildingId")
    List<BuildingFloorCount> countFloorsByBuilding();

    interface BuildingFloorCount { Long getBuildingId(); long getFloorCount(); }
}
