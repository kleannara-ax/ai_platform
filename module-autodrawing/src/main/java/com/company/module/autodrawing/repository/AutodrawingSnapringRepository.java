package com.company.module.autodrawing.repository;

import com.company.module.autodrawing.entity.AutodrawingSnapring;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface AutodrawingSnapringRepository extends JpaRepository<AutodrawingSnapring, Long> {

    List<AutodrawingSnapring> findByProjectIdAndDeletedYn(Long projectId, String deletedYn);

    List<AutodrawingSnapring> findByProjectIdInAndDeletedYn(Collection<Long> projectIds, String deletedYn);
}
