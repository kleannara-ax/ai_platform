package com.company.module.kip.service;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.EntityNotFoundException;
import com.company.core.common.exception.ErrorCode;
import com.company.module.kip.dto.request.KipRequestCommentCreateRequest;
import com.company.module.kip.dto.response.KipRequestCommentResponse;
import com.company.module.kip.entity.KipChangeRequest;
import com.company.module.kip.entity.KipRequestComment;
import com.company.module.kip.repository.KipChangeRequestRepository;
import com.company.module.kip.repository.KipRequestCommentRepository;
import com.company.module.kip.service.support.KipYn;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** 시나리오·확정 이력의 댓글. 댓글은 변경 요청의 내용·판 번호를 바꾸지 않는다. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class KipCommentService {

    private final KipRequestCommentRepository commentRepository;
    private final KipChangeRequestRepository requestRepository;

    /** 지워지지 않은 요청에 달린 댓글 전체 */
    public List<KipRequestCommentResponse> getComments() {
        Map<Long, String> uidById = new HashMap<>();
        for (KipChangeRequest r : requestRepository.findByDeletedYnOrderByRequestIdAsc(KipYn.N)) {
            uidById.put(r.getRequestId(), r.getRequestUid());
        }
        List<KipRequestCommentResponse> out = new ArrayList<>();
        for (KipRequestComment c : commentRepository.findByDeletedYnOrderByCommentIdAsc(KipYn.N)) {
            String uid = uidById.get(c.getRequestId());
            if (uid != null) {
                out.add(KipRequestCommentResponse.from(c, uid));
            }
        }
        return out;
    }

    /** 댓글 등록: 임시저장한 시나리오와 확정한 변경에만 단다 */
    @Transactional
    public KipRequestCommentResponse addComment(String requestUid, KipRequestCommentCreateRequest request, String user) {
        KipChangeRequest found = requestRepository.findFirstByRequestUidOrderByRequestIdDesc(requestUid)
                .filter(r -> KipYn.N.equals(r.getDeletedYn()))
                .orElseThrow(() -> new EntityNotFoundException("변경 요청", requestUid));
        if (KipChangeService.DRAFT.equals(found.getStatus())) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "작업 중인 변경에는 댓글을 달 수 없습니다. 시나리오로 저장한 뒤 달아 주세요.");
        }
        KipRequestComment saved = commentRepository.save(KipRequestComment.builder()
                .requestId(found.getRequestId()).commentText(request.getCommentText().trim()).createdBy(user).build());
        return KipRequestCommentResponse.from(saved, requestUid);
    }

    /** 댓글 삭제(지움 표시): 쓴 사람 본인이나 관리자만 */
    @Transactional
    public void deleteComment(Long commentId, String user, boolean admin) {
        KipRequestComment found = commentRepository.findById(commentId)
                .filter(c -> KipYn.N.equals(c.getDeletedYn()))
                .orElseThrow(() -> new EntityNotFoundException("댓글", String.valueOf(commentId)));
        if (!admin && !user.equals(found.getCreatedBy())) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "내가 쓴 댓글만 지울 수 있습니다.");
        }
        found.delete(user);
    }
}
