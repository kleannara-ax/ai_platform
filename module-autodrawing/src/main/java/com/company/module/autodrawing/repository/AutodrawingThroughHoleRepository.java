package com.company.module.autodrawing.repository;

import com.company.module.autodrawing.entity.AutodrawingThroughHole;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface AutodrawingThroughHoleRepository extends JpaRepository<AutodrawingThroughHole, Long> {

    List<AutodrawingThroughHole> findByProjectIdAndDeletedYn(Long projectId, String deletedYn);

    List<AutodrawingThroughHole> findByProjectIdInAndDeletedYn(Collection<Long> projectIds, String deletedYn);
}
