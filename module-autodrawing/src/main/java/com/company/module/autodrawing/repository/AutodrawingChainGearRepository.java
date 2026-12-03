package com.company.module.autodrawing.repository;

import com.company.module.autodrawing.entity.AutodrawingChainGear;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface AutodrawingChainGearRepository extends JpaRepository<AutodrawingChainGear, Long> {

    List<AutodrawingChainGear> findByProjectIdAndDeletedYn(Long projectId, String deletedYn);

    List<AutodrawingChainGear> findByProjectIdInAndDeletedYn(Collection<Long> projectIds, String deletedYn);
}
