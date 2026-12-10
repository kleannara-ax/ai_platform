package com.company.module.kip.repository;

import com.company.module.kip.entity.KipRequestEquipmentSetting;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

/** 변경 요청의 기존 설비 설정 */
public interface KipRequestEquipmentSettingRepository extends JpaRepository<KipRequestEquipmentSetting, Long> {

    /** 삭제되지 않은 전체 */
    List<KipRequestEquipmentSetting> findByDeletedYnOrderByEquipmentSettingIdAsc(String deletedYn);

    List<KipRequestEquipmentSetting> findByRequestIdInAndDeletedYnOrderByEquipmentSettingIdAsc(Collection<Long> requestIds, String deletedYn);

    /** 부모가 지워질 때 함께 소프트 삭제 */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("update KipRequestEquipmentSetting e set e.deletedYn = 'Y', e.deletedAt = :at, e.deletedBy = :by where e.requestId in :ids and e.deletedYn = 'N'")
    int softDeleteByRequestIdIn(@Param("ids") Collection<Long> ids, @Param("at") LocalDateTime at, @Param("by") String by);
}
