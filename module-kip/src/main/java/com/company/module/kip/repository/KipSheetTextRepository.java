package com.company.module.kip.repository;

import com.company.module.kip.entity.KipSheetText;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

/** 시트 칸 글자 */
public interface KipSheetTextRepository extends JpaRepository<KipSheetText, Long> {

    /** 삭제되지 않은 전체 */
    List<KipSheetText> findByDeletedYnOrderBySheetTextIdAsc(String deletedYn);

    List<KipSheetText> findBySheetIdInAndDeletedYnOrderBySheetTextIdAsc(Collection<Long> sheetIds, String deletedYn);

    /** 부모가 지워질 때 함께 소프트 삭제 */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update KipSheetText e set e.deletedYn = 'Y', e.deletedAt = :at, e.deletedBy = :by where e.sheetId in :ids and e.deletedYn = 'N'")
    int softDeleteBySheetIdIn(@Param("ids") Collection<Long> ids, @Param("at") LocalDateTime at, @Param("by") String by);
}
