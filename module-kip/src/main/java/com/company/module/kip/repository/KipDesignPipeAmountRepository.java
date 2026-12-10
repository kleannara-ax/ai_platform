package com.company.module.kip.repository;

import com.company.module.kip.entity.KipDesignPipeAmount;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

/** 확정 설계의 배관 유량 */
public interface KipDesignPipeAmountRepository extends JpaRepository<KipDesignPipeAmount, Long> {

    /** 삭제되지 않은 전체 */
    List<KipDesignPipeAmount> findByDeletedYnOrderByDesignAmountIdAsc(String deletedYn);
}
