package com.company.module.fire.nav.repository;

import com.company.module.fire.nav.entity.NavFurniture;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

/** 기본 조회는 삭제되지 않은 행만 본다 (엔티티의 @SQLRestriction). */
public interface NavFurnitureRepository extends JpaRepository<NavFurniture, Long> {

    List<NavFurniture> findAllByNavFloorIdIn(Collection<Long> navFloorIds);
}
