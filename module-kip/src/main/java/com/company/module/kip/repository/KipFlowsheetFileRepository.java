package com.company.module.kip.repository;

import com.company.module.kip.entity.KipFlowsheetFile;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

/** 공정도 엑셀 파일 */
public interface KipFlowsheetFileRepository extends JpaRepository<KipFlowsheetFile, Long> {

    /** 삭제되지 않은 전체 */
    List<KipFlowsheetFile> findByDeletedYnOrderByFileIdAsc(String deletedYn);

    List<KipFlowsheetFile> findByFileNameAndDeletedYn(String fileName, String deletedYn);
}
