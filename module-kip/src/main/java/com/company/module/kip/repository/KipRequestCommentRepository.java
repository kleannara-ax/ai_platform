package com.company.module.kip.repository;

import com.company.module.kip.entity.KipRequestComment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

/** 시나리오·확정 이력의 댓글 */
public interface KipRequestCommentRepository extends JpaRepository<KipRequestComment, Long> {

    /** 삭제되지 않은 전체(작성 순) */
    List<KipRequestComment> findByDeletedYnOrderByCommentIdAsc(String deletedYn);
}
