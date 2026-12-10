package com.company.module.kip.repository;

import com.company.module.kip.entity.KipDesignEquipmentEdit;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

/** 확정 설계의 설비 정보 수정 */
public interface KipDesignEquipmentEditRepository extends JpaRepository<KipDesignEquipmentEdit, Long> {

    /** 삭제되지 않은 전체 */
    List<KipDesignEquipmentEdit> findByDeletedYnOrderByDesignEditIdAsc(String deletedYn);
}
