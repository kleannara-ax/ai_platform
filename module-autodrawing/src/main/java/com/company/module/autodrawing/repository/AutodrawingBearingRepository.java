package com.company.module.autodrawing.repository;

import com.company.module.autodrawing.entity.AutodrawingBearing;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface AutodrawingBearingRepository extends JpaRepository<AutodrawingBearing, Long> {

    List<AutodrawingBearing> findByProjectIdAndDeletedYn(Long projectId, String deletedYn);

    List<AutodrawingBearing> findByProjectIdInAndDeletedYn(Collection<Long> projectIds, String deletedYn);
}
