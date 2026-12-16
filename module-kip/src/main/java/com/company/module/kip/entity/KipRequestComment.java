package com.company.module.kip.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

/** 시나리오·확정 이력에 남긴 댓글 (kip_request_comment). 작성자는 CREATED_BY, 작성 일시는 CREATED_AT 이다. */
@Entity
@Table(name = "kip_request_comment")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipRequestComment extends KipBaseEntity {

    /** 댓글 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "COMMENT_ID")
    private Long commentId;

    /** 변경 요청 ID */
    @Column(name = "REQUEST_ID", nullable = false, updatable = false)
    private Long requestId;

    /** 댓글 내용 */
    @Column(name = "COMMENT_TEXT", nullable = false, length = 1000)
    private String commentText;

    @Builder
    private KipRequestComment(Long requestId, String commentText, String createdBy) {
        this.requestId = requestId;
        this.commentText = commentText;
        markCreated(createdBy);
    }

    /** 소프트 삭제 */
    public void delete(String deletedBy) {
        markDeleted(deletedBy);
    }
}
