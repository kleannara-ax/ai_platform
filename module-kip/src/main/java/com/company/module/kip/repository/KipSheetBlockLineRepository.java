package com.company.module.kip.repository;

import com.company.module.kip.entity.KipSheetBlockLine;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

/** 설비 블록의 줄 */
public interface KipSheetBlockLineRepository extends JpaRepository<KipSheetBlockLine, Long> {

    /** 삭제되지 않은 전체 */
    List<KipSheetBlockLine> findByDeletedYnOrderByBlockLineIdAsc(String deletedYn);

    List<KipSheetBlockLine> findByBlockIdInAndDeletedYnOrderByBlockLineIdAsc(Collection<Long> blockIds, String deletedYn);

    /** 부모가 지워질 때 함께 소프트 삭제 */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update KipSheetBlockLine e set e.deletedYn = 'Y', e.deletedAt = :at, e.deletedBy = :by where e.blockId in :ids and e.deletedYn = 'N'")
    int softDeleteByBlockIdIn(@Param("ids") Collection<Long> ids, @Param("at") LocalDateTime at, @Param("by") String by);
}
