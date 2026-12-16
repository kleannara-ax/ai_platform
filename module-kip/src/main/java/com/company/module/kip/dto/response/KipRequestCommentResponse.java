package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipRequestComment;
import lombok.Builder;
import lombok.Getter;

import java.time.LocalDateTime;

/** 이력 댓글 — 응답 */
@Getter
@Builder
public class KipRequestCommentResponse {

    private Long commentId;
    /** 댓글이 달린 변경 요청(시나리오) */
    private String requestUid;
    private String commentText;
    private String createdBy;
    private LocalDateTime createdAt;

    public static KipRequestCommentResponse from(KipRequestComment e, String requestUid) {
        return KipRequestCommentResponse.builder()
                .commentId(e.getCommentId())
                .requestUid(requestUid)
                .commentText(e.getCommentText())
                .createdBy(e.getCreatedBy())
                .createdAt(e.getCreatedAt())
                .build();
    }
}
