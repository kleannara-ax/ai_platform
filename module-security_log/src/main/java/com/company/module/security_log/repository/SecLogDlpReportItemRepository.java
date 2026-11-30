package com.company.module.security_log.repository;

import com.company.module.security_log.entity.SecLogDlpReportItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SecLogDlpReportItemRepository extends JpaRepository<SecLogDlpReportItem, Long> {

    List<SecLogDlpReportItem> findByTargetYmAndDeletedYn(String targetYm, String deletedYn);

    Optional<SecLogDlpReportItem> findByTargetYmAndSectionAndItemKey(String targetYm, String section, String itemKey);

    /** 구분·대상(부서 이름 등)으로 모든 달 값 조회 - 부서 이름 변경 시 부서 인원 이어 쓰기 */
    List<SecLogDlpReportItem> findBySectionAndItemKeyAndDeletedYn(String section, String itemKey, String deletedYn);

    /** 그 달까지의 값 (최근 달 순) - 부서 인원처럼 다음 달에도 이어서 쓰는 값 */
    List<SecLogDlpReportItem> findBySectionAndTargetYmLessThanEqualAndDeletedYnOrderByTargetYmDesc(String section, String targetYm, String deletedYn);
}
