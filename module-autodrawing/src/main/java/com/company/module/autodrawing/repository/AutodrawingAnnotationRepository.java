package com.company.module.autodrawing.repository;

import com.company.module.autodrawing.entity.AutodrawingAnnotation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface AutodrawingAnnotationRepository extends JpaRepository<AutodrawingAnnotation, Long> {

    List<AutodrawingAnnotation> findByProjectIdAndDeletedYn(Long projectId, String deletedYn);

    List<AutodrawingAnnotation> findByProjectIdInAndDeletedYn(Collection<Long> projectIds, String deletedYn);
}
