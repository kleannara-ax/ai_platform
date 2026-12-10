package com.company.module.kip.repository;

import com.company.module.kip.entity.KipFlowsheetSheet;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

/** 공정도 시트 */
public interface KipFlowsheetSheetRepository extends JpaRepository<KipFlowsheetSheet, Long> {

    /** 삭제되지 않은 전체 */
    List<KipFlowsheetSheet> findByDeletedYnOrderBySheetIdAsc(String deletedYn);

    List<KipFlowsheetSheet> findByFileIdInAndDeletedYnOrderBySheetIdAsc(Collection<Long> fileIds, String deletedYn);

    /** 부모가 지워질 때 함께 소프트 삭제 */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update KipFlowsheetSheet e set e.deletedYn = 'Y', e.deletedAt = :at, e.deletedBy = :by where e.fileId in :ids and e.deletedYn = 'N'")
    int softDeleteByFileIdIn(@Param("ids") Collection<Long> ids, @Param("at") LocalDateTime at, @Param("by") String by);
}
