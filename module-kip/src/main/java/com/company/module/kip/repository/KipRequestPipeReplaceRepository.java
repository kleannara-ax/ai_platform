package com.company.module.kip.repository;

import com.company.module.kip.entity.KipRequestPipeReplace;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

/** 신규 배관이 대체하는 기존 배관 */
public interface KipRequestPipeReplaceRepository extends JpaRepository<KipRequestPipeReplace, Long> {

    /** 삭제되지 않은 전체 */
    List<KipRequestPipeReplace> findByDeletedYnOrderByPipeReplaceIdAsc(String deletedYn);

    List<KipRequestPipeReplace> findByRequestPipeIdInAndDeletedYnOrderByPipeReplaceIdAsc(Collection<Long> requestPipeIds, String deletedYn);

    /** 부모가 지워질 때 함께 소프트 삭제 */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update KipRequestPipeReplace e set e.deletedYn = 'Y', e.deletedAt = :at, e.deletedBy = :by where e.requestPipeId in :ids and e.deletedYn = 'N'")
    int softDeleteByRequestPipeIdIn(@Param("ids") Collection<Long> ids, @Param("at") LocalDateTime at, @Param("by") String by);
}
