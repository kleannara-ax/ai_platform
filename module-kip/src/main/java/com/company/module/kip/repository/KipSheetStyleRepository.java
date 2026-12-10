package com.company.module.kip.repository;

import com.company.module.kip.entity.KipSheetStyle;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

/** 시트 칸 모양 종류 */
public interface KipSheetStyleRepository extends JpaRepository<KipSheetStyle, Long> {

    /** 삭제되지 않은 전체 */
    List<KipSheetStyle> findByDeletedYnOrderBySheetStyleIdAsc(String deletedYn);

    List<KipSheetStyle> findBySheetIdInAndDeletedYnOrderBySheetStyleIdAsc(Collection<Long> sheetIds, String deletedYn);

    /** 부모가 지워질 때 함께 소프트 삭제 */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update KipSheetStyle e set e.deletedYn = 'Y', e.deletedAt = :at, e.deletedBy = :by where e.sheetId in :ids and e.deletedYn = 'N'")
    int softDeleteBySheetIdIn(@Param("ids") Collection<Long> ids, @Param("at") LocalDateTime at, @Param("by") String by);
}
