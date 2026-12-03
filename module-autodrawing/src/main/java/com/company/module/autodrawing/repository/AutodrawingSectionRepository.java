package com.company.module.autodrawing.repository;

import com.company.module.autodrawing.entity.AutodrawingSection;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface AutodrawingSectionRepository extends JpaRepository<AutodrawingSection, Long> {

    List<AutodrawingSection> findByProjectIdAndDeletedYn(Long projectId, String deletedYn);

    List<AutodrawingSection> findByProjectIdInAndDeletedYn(Collection<Long> projectIds, String deletedYn);
}
