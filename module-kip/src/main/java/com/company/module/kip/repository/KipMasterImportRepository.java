package com.company.module.kip.repository;

import com.company.module.kip.entity.KipMasterImport;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

/** 설비 마스터 엑셀 불러오기 기록 */
public interface KipMasterImportRepository extends JpaRepository<KipMasterImport, Long> {

    /** 삭제되지 않은 전체 */
    List<KipMasterImport> findByDeletedYnOrderByMasterImportIdAsc(String deletedYn);
}
