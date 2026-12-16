package com.company.module.kip.repository;

import com.company.module.kip.entity.KipRequestScopeEquipment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

/** 시나리오에서 고른 설비 */
public interface KipRequestScopeEquipmentRepository extends JpaRepository<KipRequestScopeEquipment, Long> {

    List<KipRequestScopeEquipment> findByRequestIdInAndDeletedYnOrderByScopeEquipmentIdAsc(Collection<Long> requestIds, String deletedYn);

    /** 부모가 지워질 때 함께 소프트 삭제 */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update KipRequestScopeEquipment e set e.deletedYn = 'Y', e.deletedAt = :at, e.deletedBy = :by where e.requestId in :ids and e.deletedYn = 'N'")
    int softDeleteByRequestIdIn(@Param("ids") Collection<Long> ids, @Param("at") LocalDateTime at, @Param("by") String by);
}
