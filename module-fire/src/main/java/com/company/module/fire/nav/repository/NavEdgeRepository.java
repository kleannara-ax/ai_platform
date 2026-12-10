package com.company.module.fire.nav.repository;

import com.company.module.fire.nav.entity.NavEdge;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

/** 기본 조회는 삭제되지 않은 행만 본다 (엔티티의 @SQLRestriction). */
public interface NavEdgeRepository extends JpaRepository<NavEdge, Long> {

    @Query("SELECT e FROM NavEdge e WHERE e.fromNodeId IN :ids OR e.toNodeId IN :ids")
    List<NavEdge> findAllTouching(@Param("ids") Collection<Long> nodeIds);
}
