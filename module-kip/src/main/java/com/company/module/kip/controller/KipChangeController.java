package com.company.module.kip.controller;

import com.company.core.common.response.ApiResponse;
import com.company.module.kip.dto.request.KipChangeRequestSaveRequest;
import com.company.module.kip.dto.request.KipConfirmRequest;
import com.company.module.kip.dto.request.KipConfirmedDeleteRequest;
import com.company.module.kip.dto.request.KipRequestCommentCreateRequest;
import com.company.module.kip.dto.response.KipChangesResponse;
import com.company.module.kip.dto.response.KipRequestCommentResponse;
import com.company.module.kip.service.KipCommentService;
import com.company.module.kip.dto.response.KipSaveResultResponse;
import com.company.module.kip.service.KipChangeService;
import com.company.module.kip.service.support.KipWriteGuard;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** 변경 요청과 확정 설계 */
@RestController
@RequestMapping("/kip-api/changes")
@RequiredArgsConstructor
public class KipChangeController {

    private final KipChangeService changeService;
    private final KipWriteGuard writeGuard;
    private final KipCommentService commentService;

    /** 변경 요청 전체와 확정 설계 */
    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<KipChangesResponse>> getChanges() {
        return ResponseEntity.ok(ApiResponse.success(changeService.getChanges()));
    }

    /** 작성 중인 변경 요청 저장 */
    @PutMapping("/requests/{requestUid}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'USER')")
    public ResponseEntity<ApiResponse<KipSaveResultResponse>> saveDraft(
            @PathVariable String requestUid, @Valid @RequestBody KipChangeRequestSaveRequest request, Authentication authentication) {
        String user = authentication.getName();
        return ResponseEntity.ok(ApiResponse.success(writeGuard.run(() -> changeService.saveDraft(requestUid, request, user))));
    }

    /** 변경 요청 확정 */
    @PostMapping("/requests/{requestUid}/confirm")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'USER')")
    public ResponseEntity<ApiResponse<KipSaveResultResponse>> confirm(
            @PathVariable String requestUid, @Valid @RequestBody KipConfirmRequest request, Authentication authentication) {
        String user = authentication.getName();
        return ResponseEntity.ok(ApiResponse.success(writeGuard.run(() -> changeService.confirm(requestUid, request, user))));
    }

    /** 확정된 변경 요청 삭제: 확정 설계에서 이 요청이 만든 부분도 함께 되돌린다 (관리자만) */
    @PostMapping("/requests/{requestUid}/delete-confirmed")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<KipSaveResultResponse>> deleteConfirmed(
            @PathVariable String requestUid, @Valid @RequestBody KipConfirmedDeleteRequest request, Authentication authentication) {
        String user = authentication.getName();
        return ResponseEntity.ok(ApiResponse.success(writeGuard.run(() -> changeService.deleteConfirmed(requestUid, request, user))));
    }

    /** 작성 중인 변경 요청 삭제 (관리자만) */
    @DeleteMapping("/requests/{requestUid}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ApiResponse<KipSaveResultResponse>> deleteDraft(@PathVariable String requestUid, Authentication authentication) {
        String user = authentication.getName();
        return ResponseEntity.ok(ApiResponse.success(writeGuard.run(() -> changeService.deleteDraft(requestUid, user))));
    }

    /** 시나리오·확정 이력의 댓글 전체 */
    @GetMapping("/comments")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<List<KipRequestCommentResponse>>> getComments() {
        return ResponseEntity.ok(ApiResponse.success(commentService.getComments()));
    }

    /** 이력에 댓글 등록 */
    @PostMapping("/requests/{requestUid}/comments")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'USER')")
    public ResponseEntity<ApiResponse<KipRequestCommentResponse>> addComment(
            @PathVariable String requestUid, @Valid @RequestBody KipRequestCommentCreateRequest request, Authentication authentication) {
        return ResponseEntity.ok(ApiResponse.success(commentService.addComment(requestUid, request, authentication.getName())));
    }

    /** 댓글 삭제: 쓴 사람 본인이나 관리자 */
    @DeleteMapping("/comments/{commentId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'USER')")
    public ResponseEntity<ApiResponse<Void>> deleteComment(@PathVariable Long commentId, Authentication authentication) {
        boolean admin = authentication.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
        commentService.deleteComment(commentId, authentication.getName(), admin);
        return ResponseEntity.ok(ApiResponse.success(null));
    }
}
