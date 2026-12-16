package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

/** 이력 댓글 등록 요청 */
@Getter
@Setter
public class KipRequestCommentCreateRequest {

    /** 댓글 내용 */
    @NotBlank
    @Size(max = 1000)
    private String commentText;
}
