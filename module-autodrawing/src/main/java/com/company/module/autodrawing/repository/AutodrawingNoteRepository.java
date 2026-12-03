package com.company.module.autodrawing.repository;

import com.company.module.autodrawing.entity.AutodrawingNote;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface AutodrawingNoteRepository extends JpaRepository<AutodrawingNote, Long> {

    List<AutodrawingNote> findByProjectIdAndDeletedYn(Long projectId, String deletedYn);

    List<AutodrawingNote> findByProjectIdInAndDeletedYn(Collection<Long> projectIds, String deletedYn);
}
