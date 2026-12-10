package com.company.module.fire.nav.repository;

import com.company.module.fire.nav.entity.NavRoomPoint;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

/** 기본 조회는 삭제되지 않은 행만 본다 (엔티티의 @SQLRestriction). */
public interface NavRoomPointRepository extends JpaRepository<NavRoomPoint, Long> {

    List<NavRoomPoint> findAllByNavRoomIdInOrderByNavRoomIdAscPointSeqAsc(Collection<Long> navRoomIds);
}
