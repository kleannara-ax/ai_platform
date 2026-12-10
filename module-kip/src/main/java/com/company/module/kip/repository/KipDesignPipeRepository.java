package com.company.module.kip.repository;

import com.company.module.kip.entity.KipDesignPipe;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

/** 확정 설계의 신규 배관 */
public interface KipDesignPipeRepository extends JpaRepository<KipDesignPipe, Long> {

    /** 삭제되지 않은 전체 */
    List<KipDesignPipe> findByDeletedYnOrderByDesignPipeIdAsc(String deletedYn);

    List<KipDesignPipe> findByRequestIdInAndDeletedYnOrderByDesignPipeIdAsc(Collection<Long> requestIds, String deletedYn);

    /** 부모가 지워질 때 함께 소프트 삭제 */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update KipDesignPipe e set e.deletedYn = 'Y', e.deletedAt = :at, e.deletedBy = :by where e.requestId in :ids and e.deletedYn = 'N'")
    int softDeleteByRequestIdIn(@Param("ids") Collection<Long> ids, @Param("at") LocalDateTime at, @Param("by") String by);
}
