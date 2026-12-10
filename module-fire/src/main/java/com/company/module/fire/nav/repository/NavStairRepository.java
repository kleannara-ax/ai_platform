package com.company.module.fire.nav.repository;

import com.company.module.fire.nav.entity.NavStair;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

/** 기본 조회는 삭제되지 않은 행만 본다 (엔티티의 @SQLRestriction). */
public interface NavStairRepository extends JpaRepository<NavStair, Long> {

    @Query("SELECT s FROM NavStair s WHERE s.lowerNavFloorId IN :ids OR s.upperNavFloorId IN :ids")
    List<NavStair> findAllTouching(@Param("ids") Collection<Long> navFloorIds);
}
