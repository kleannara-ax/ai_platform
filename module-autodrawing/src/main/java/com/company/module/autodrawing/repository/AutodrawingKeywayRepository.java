package com.company.module.autodrawing.repository;

import com.company.module.autodrawing.entity.AutodrawingKeyway;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface AutodrawingKeywayRepository extends JpaRepository<AutodrawingKeyway, Long> {

    List<AutodrawingKeyway> findByProjectIdAndDeletedYn(Long projectId, String deletedYn);

    List<AutodrawingKeyway> findByProjectIdInAndDeletedYn(Collection<Long> projectIds, String deletedYn);
}
