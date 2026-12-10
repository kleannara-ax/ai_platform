package com.company.module.kip.repository;

import com.company.module.kip.entity.KipSheetFlowOther;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

/** 유량 문구의 상대 설비 */
public interface KipSheetFlowOtherRepository extends JpaRepository<KipSheetFlowOther, Long> {

    /** 삭제되지 않은 전체 */
    List<KipSheetFlowOther> findByDeletedYnOrderByFlowOtherIdAsc(String deletedYn);

    List<KipSheetFlowOther> findByFlowIdInAndDeletedYnOrderByFlowOtherIdAsc(Collection<Long> flowIds, String deletedYn);

    /** 부모가 지워질 때 함께 소프트 삭제 */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update KipSheetFlowOther e set e.deletedYn = 'Y', e.deletedAt = :at, e.deletedBy = :by where e.flowId in :ids and e.deletedYn = 'N'")
    int softDeleteByFlowIdIn(@Param("ids") Collection<Long> ids, @Param("at") LocalDateTime at, @Param("by") String by);
}
