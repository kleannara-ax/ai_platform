package com.company.module.autodrawing.repository;

import com.company.module.autodrawing.entity.AutodrawingTap;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface AutodrawingTapRepository extends JpaRepository<AutodrawingTap, Long> {

    List<AutodrawingTap> findByProjectIdAndDeletedYn(Long projectId, String deletedYn);

    List<AutodrawingTap> findByProjectIdInAndDeletedYn(Collection<Long> projectIds, String deletedYn);
}
