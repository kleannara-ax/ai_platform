package com.company.module.kip.repository;

import com.company.module.kip.entity.KipSheetBlockPermit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

/** 설비 블록의 범위 관리번호 */
public interface KipSheetBlockPermitRepository extends JpaRepository<KipSheetBlockPermit, Long> {

    /** 삭제되지 않은 전체 */
    List<KipSheetBlockPermit> findByDeletedYnOrderByBlockPermitIdAsc(String deletedYn);

    List<KipSheetBlockPermit> findByBlockIdInAndDeletedYnOrderByBlockPermitIdAsc(Collection<Long> blockIds, String deletedYn);

    /** 부모가 지워질 때 함께 소프트 삭제 */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update KipSheetBlockPermit e set e.deletedYn = 'Y', e.deletedAt = :at, e.deletedBy = :by where e.blockId in :ids and e.deletedYn = 'N'")
    int softDeleteByBlockIdIn(@Param("ids") Collection<Long> ids, @Param("at") LocalDateTime at, @Param("by") String by);
}
