package com.company.module.kip.repository;

import com.company.module.kip.entity.KipChangeRequest;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

/** 변경 요청 */
public interface KipChangeRequestRepository extends JpaRepository<KipChangeRequest, Long> {

    /** 삭제되지 않은 전체 */
    List<KipChangeRequest> findByDeletedYnOrderByRequestIdAsc(String deletedYn);

    java.util.Optional<KipChangeRequest> findFirstByRequestUidOrderByRequestIdDesc(String requestUid);

    long countByStatusAndDeletedYn(String status, String deletedYn);

    long countByStatus(String status);

    /** 가장 큰 시나리오 번호를 가진 요청(지운 것도 포함: 번호를 다시 쓰지 않는다) */
    java.util.Optional<KipChangeRequest> findFirstByScenarioNoIsNotNullOrderByScenarioNoDesc();
}
