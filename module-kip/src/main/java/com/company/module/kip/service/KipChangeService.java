package com.company.module.kip.service;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.EntityNotFoundException;
import com.company.core.common.exception.ErrorCode;
import com.company.module.kip.dto.request.KipChangeRequestSaveRequest;
import com.company.module.kip.dto.request.KipConfirmRequest;
import com.company.module.kip.dto.request.KipConfirmedDeleteRequest;
import com.company.module.kip.dto.request.KipDesignEquipmentEditItem;
import com.company.module.kip.dto.request.KipDesignEquipmentSaveRequest;
import com.company.module.kip.dto.request.KipDesignPipeAmountItem;
import com.company.module.kip.dto.request.KipDesignPipeSaveRequest;
import com.company.module.kip.dto.request.KipDesignSaveRequest;
import com.company.module.kip.dto.request.KipRequestPipeReplaceItem;
import com.company.module.kip.dto.request.KipRequestPipeSaveRequest;
import com.company.module.kip.dto.request.KipRequestScopeEquipmentItem;
import com.company.module.kip.dto.response.KipRequestScopeEquipmentResponse;
import com.company.module.kip.entity.KipRequestScopeEquipment;
import com.company.module.kip.repository.KipRequestScopeEquipmentRepository;
import com.company.module.kip.dto.response.KipChangeRequestDetailResponse;
import com.company.module.kip.dto.response.KipChangeRequestResponse;
import com.company.module.kip.dto.response.KipChangesResponse;
import com.company.module.kip.dto.response.KipDesignEquipmentEditResponse;
import com.company.module.kip.dto.response.KipDesignEquipmentResponse;
import com.company.module.kip.dto.response.KipDesignPipeAmountResponse;
import com.company.module.kip.dto.response.KipDesignPipeResponse;
import com.company.module.kip.dto.response.KipDesignResponse;
import com.company.module.kip.dto.response.KipRequestEquipmentResponse;
import com.company.module.kip.dto.response.KipRequestEquipmentSettingResponse;
import com.company.module.kip.dto.response.KipRequestPipeReplaceResponse;
import com.company.module.kip.dto.response.KipRequestPipeResponse;
import com.company.module.kip.dto.response.KipRequestPipeSettingResponse;
import com.company.module.kip.dto.response.KipRequestResultCheckResponse;
import com.company.module.kip.dto.response.KipRequestResultRowResponse;
import com.company.module.kip.dto.response.KipRequestStampResponse;
import com.company.module.kip.dto.response.KipSaveResultResponse;
import com.company.module.kip.entity.KipChangeRequest;
import com.company.module.kip.entity.KipDesignEquipment;
import com.company.module.kip.entity.KipDesignEquipmentEdit;
import com.company.module.kip.entity.KipDesignPipe;
import com.company.module.kip.entity.KipDesignPipeAmount;
import com.company.module.kip.entity.KipRequestEquipment;
import com.company.module.kip.entity.KipRequestEquipmentSetting;
import com.company.module.kip.entity.KipRequestPipe;
import com.company.module.kip.entity.KipRequestPipeReplace;
import com.company.module.kip.entity.KipRequestPipeSetting;
import com.company.module.kip.entity.KipRequestResultCheck;
import com.company.module.kip.entity.KipRequestResultRow;
import com.company.module.kip.repository.KipChangeRequestRepository;
import com.company.module.kip.repository.KipDesignEquipmentEditRepository;
import com.company.module.kip.repository.KipDesignEquipmentRepository;
import com.company.module.kip.repository.KipDesignPipeAmountRepository;
import com.company.module.kip.repository.KipDesignPipeRepository;
import com.company.module.kip.repository.KipRequestEquipmentRepository;
import com.company.module.kip.repository.KipRequestEquipmentSettingRepository;
import com.company.module.kip.repository.KipRequestPipeReplaceRepository;
import com.company.module.kip.repository.KipRequestPipeRepository;
import com.company.module.kip.repository.KipRequestPipeSettingRepository;
import com.company.module.kip.repository.KipRequestResultCheckRepository;
import com.company.module.kip.repository.KipRequestResultRowRepository;
import com.company.module.kip.service.support.KipAssembler;
import com.company.module.kip.service.support.KipYn;
import lombok.RequiredArgsConstructor;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.BiConsumer;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * 변경 요청과 확정 설계.
 *
 * <p>물질수지 재배분 계산은 화면이 한다(계산 규칙이 화면 코드에 있다). 서버는
 * <ul>
 *   <li>작성 중인 요청을 저장하고(판 번호로 덮어쓰기 방지),</li>
 *   <li>확정할 때 화면이 계산에 쓴 확정 설계가 최신인지 확인한 뒤 요청과 확정 설계를 함께 저장한다.</li>
 * </ul>
 * 저장·삭제·확정은 KipWriteGuard 로 한 번에 하나씩만 들어온다.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class KipChangeService {

    public static final String DRAFT = "draft";
    public static final String CONFIRMED = "confirmed";
    /** 임시저장한 시나리오: 저장한 뒤에는 고치지 않는 기록이다(불러오면 새 작업본이 만들어진다) */
    public static final String SCENARIO = "scenario";

    private final KipChangeRequestRepository requestRepository;
    private final KipRequestEquipmentRepository equipmentRepository;
    private final KipRequestPipeRepository pipeRepository;
    private final KipRequestPipeReplaceRepository pipeReplaceRepository;
    private final KipRequestPipeSettingRepository pipeSettingRepository;
    private final KipRequestEquipmentSettingRepository equipmentSettingRepository;
    private final KipRequestScopeEquipmentRepository scopeEquipmentRepository;
    private final KipRequestResultRowRepository resultRowRepository;
    private final KipRequestResultCheckRepository resultCheckRepository;
    private final com.company.module.kip.repository.KipRequestMemoRepository memoRepository;
    private final KipDesignPipeAmountRepository designAmountRepository;
    private final KipDesignPipeRepository designPipeRepository;
    private final KipDesignEquipmentRepository designEquipmentRepository;
    private final KipDesignEquipmentEditRepository designEditRepository;

    /* ---------- 조회 ---------- */

    /**
     * 확정 설계 판 번호 = 확정한 횟수 + 확정된 요청을 삭제한 횟수.
     * 확정할 때도, 확정된 요청을 삭제할 때도 1씩 늘어나므로 줄어들거나 같은 번호가 다시 나오지 않는다.
     */
    public long designVersion() {
        long confirmedAll = requestRepository.countByStatus(CONFIRMED);
        long confirmedLive = requestRepository.countByStatusAndDeletedYn(CONFIRMED, KipYn.N);
        return confirmedAll + (confirmedAll - confirmedLive);
    }

    public List<KipRequestStampResponse> stamps() {
        return requestRepository.findByDeletedYnOrderByRequestIdAsc(KipYn.N).stream().map(KipRequestStampResponse::from).toList();
    }

    public KipChangesResponse getChanges() {
        List<KipChangeRequest> requests = requestRepository.findByDeletedYnOrderByRequestIdAsc(KipYn.N);
        List<Long> ids = requests.stream().map(KipChangeRequest::getRequestId).toList();
        List<KipChangeRequestDetailResponse> details = new ArrayList<>();
        if (!ids.isEmpty()) {
            Map<Long, List<KipRequestEquipment>> equipment = by(equipmentRepository.findByRequestIdInAndDeletedYnOrderByRequestEquipmentIdAsc(ids, KipYn.N), KipRequestEquipment::getRequestId);
            List<KipRequestPipe> allPipes = pipeRepository.findByRequestIdInAndDeletedYnOrderByRequestPipeIdAsc(ids, KipYn.N);
            Map<Long, List<KipRequestPipe>> pipes = by(allPipes, KipRequestPipe::getRequestId);
            List<Long> pipeIds = allPipes.stream().map(KipRequestPipe::getRequestPipeId).toList();
            Map<Long, List<KipRequestPipeReplace>> replaces = pipeIds.isEmpty() ? Map.of()
                    : by(pipeReplaceRepository.findByRequestPipeIdInAndDeletedYnOrderByPipeReplaceIdAsc(pipeIds, KipYn.N), KipRequestPipeReplace::getRequestPipeId);
            Map<Long, List<KipRequestPipeSetting>> pipeSettings = by(pipeSettingRepository.findByRequestIdInAndDeletedYnOrderByPipeSettingIdAsc(ids, KipYn.N), KipRequestPipeSetting::getRequestId);
            Map<Long, List<KipRequestEquipmentSetting>> equipmentSettings = by(equipmentSettingRepository.findByRequestIdInAndDeletedYnOrderByEquipmentSettingIdAsc(ids, KipYn.N), KipRequestEquipmentSetting::getRequestId);
            Map<Long, List<KipRequestScopeEquipment>> scopeEquipment = by(scopeEquipmentRepository.findByRequestIdInAndDeletedYnOrderByScopeEquipmentIdAsc(ids, KipYn.N), KipRequestScopeEquipment::getRequestId);
            Map<Long, List<KipRequestResultRow>> resultRows = by(resultRowRepository.findByRequestIdInAndDeletedYnOrderByResultRowIdAsc(ids, KipYn.N), KipRequestResultRow::getRequestId);
            Map<Long, List<KipRequestResultCheck>> resultChecks = by(resultCheckRepository.findByRequestIdInAndDeletedYnOrderByResultCheckIdAsc(ids, KipYn.N), KipRequestResultCheck::getRequestId);
            Map<Long, List<com.company.module.kip.entity.KipRequestMemo>> memos = by(memoRepository.findByRequestIdInAndDeletedYnOrderByRequestMemoIdAsc(ids, KipYn.N), com.company.module.kip.entity.KipRequestMemo::getRequestId);
            for (KipChangeRequest r : requests) {
                Long id = r.getRequestId();
                List<KipRequestPipe> myPipes = pipes.getOrDefault(id, List.of());
                List<KipRequestPipeReplaceResponse> myReplaces = new ArrayList<>();
                for (KipRequestPipe p : myPipes) {
                    replaces.getOrDefault(p.getRequestPipeId(), List.of()).forEach(x -> myReplaces.add(KipRequestPipeReplaceResponse.from(x)));
                }
                details.add(KipChangeRequestDetailResponse.builder()
                        .request(KipChangeRequestResponse.from(r))
                        .equipment(equipment.getOrDefault(id, List.of()).stream().map(KipRequestEquipmentResponse::from).toList())
                        .pipes(myPipes.stream().map(KipRequestPipeResponse::from).toList())
                        .pipeReplaces(myReplaces)
                        .pipeSettings(pipeSettings.getOrDefault(id, List.of()).stream().map(KipRequestPipeSettingResponse::from).toList())
                        .equipmentSettings(equipmentSettings.getOrDefault(id, List.of()).stream().map(KipRequestEquipmentSettingResponse::from).toList())
                        .scopeEquipment(scopeEquipment.getOrDefault(id, List.of()).stream().map(KipRequestScopeEquipmentResponse::from).toList())
                        .resultRows(resultRows.getOrDefault(id, List.of()).stream().map(KipRequestResultRowResponse::from).toList())
                        .resultChecks(resultChecks.getOrDefault(id, List.of()).stream().map(KipRequestResultCheckResponse::from).toList())
                        .memos(memos.getOrDefault(id, List.of()).stream().map(com.company.module.kip.dto.response.KipRequestMemoResponse::from).toList())
                        .build());
            }
        }
        KipDesignResponse design = KipDesignResponse.builder()
                .amounts(designAmountRepository.findByDeletedYnOrderByDesignAmountIdAsc(KipYn.N).stream().map(KipDesignPipeAmountResponse::from).toList())
                .pipes(designPipeRepository.findByDeletedYnOrderByDesignPipeIdAsc(KipYn.N).stream().map(KipDesignPipeResponse::from).toList())
                .equipment(designEquipmentRepository.findByDeletedYnOrderByDesignEquipmentIdAsc(KipYn.N).stream().map(KipDesignEquipmentResponse::from).toList())
                .edits(designEditRepository.findByDeletedYnOrderByDesignEditIdAsc(KipYn.N).stream().map(KipDesignEquipmentEditResponse::from).toList())
                .build();
        return KipChangesResponse.builder().designVersion(designVersion()).requests(details).design(design).build();
    }

    private static <T> Map<Long, List<T>> by(List<T> list, Function<T, Long> key) {
        return list.stream().collect(Collectors.groupingBy(key));
    }

    /* ---------- 저장 ---------- */

    /** 작성 중인 변경 요청 저장 (없으면 새로 만든다) */
    @Transactional
    public KipSaveResultResponse saveDraft(String requestUid, KipChangeRequestSaveRequest request, String user) {
        KipChangeRequest saved = upsert(requestUid, request, false, user);
        return result(saved);
    }

    /** 변경 요청 확정: 요청과 확정 설계를 함께 저장한다 */
    @Transactional
    public KipSaveResultResponse confirm(String requestUid, KipConfirmRequest body, String user) {
        if (designVersion() != body.getDesignVersion()) {
            throw new BusinessException(ErrorCode.DUPLICATE_RESOURCE,
                    "다른 변경 요청이 먼저 확정되었습니다. 최신 확정 설계로 다시 계산한 뒤 확정해 주세요.");
        }
        KipChangeRequest saved = upsert(requestUid, body.getRequest(), true, user);
        saveDesign(body.getDesign(), saved, user);
        return result(saved);
    }

    private KipSaveResultResponse result(KipChangeRequest r) {
        return KipSaveResultResponse.builder()
                .requestUid(r.getRequestUid()).versionNo(r.getVersionNo()).status(r.getStatus()).designVersion(designVersion()).scenarioNo(r.getScenarioNo()).build();
    }

    private KipChangeRequest upsert(String requestUid, KipChangeRequestSaveRequest request, boolean confirm, String user) {
        KipChangeRequest found = requestRepository.findFirstByRequestUidOrderByRequestIdDesc(requestUid).orElse(null);
        boolean scenario = !confirm && SCENARIO.equals(request.getStatus());
        String status = confirm ? CONFIRMED : scenario ? SCENARIO : DRAFT;
        LocalDateTime confirmedAt = confirm ? LocalDateTime.now() : null;
        String confirmedBy = confirm ? user : null;
        KipChangeRequest entity;
        if (found == null) {
            entity = requestRepository.save(KipChangeRequest.builder()
                    .requestUid(requestUid).title(request.getTitle()).status(status)
                    .autoRatioYn(request.getAutoRatioYn()).autoAskedYn(request.getAutoAskedYn())
                    .confirmedAt(confirmedAt).confirmedBy(confirmedBy).versionNo(1L)
                    .scenarioNo(scenario ? nextScenarioNo() : null).sourceUid(request.getSourceUid()).createdBy(user).build());
        } else {
            if (KipYn.Y.equals(found.getDeletedYn())) {
                throw new EntityNotFoundException("다른 사람이 이 변경 요청을 삭제했습니다.");
            }
            if (CONFIRMED.equals(found.getStatus())) {
                throw new BusinessException(ErrorCode.DUPLICATE_RESOURCE, "이미 확정된 변경 요청입니다. 확정된 요청은 고칠 수 없습니다.");
            }
            if (SCENARIO.equals(found.getStatus())) {
                throw new BusinessException(ErrorCode.DUPLICATE_RESOURCE, "임시저장한 시나리오는 고칠 수 없습니다. 불러와서 새 작업본으로 이어서 수정해 주세요.");
            }
            if (!found.getVersionNo().equals(request.getVersionNo())) {
                throw new BusinessException(ErrorCode.DUPLICATE_RESOURCE, "다른 사람이 이 변경 요청을 먼저 고쳤습니다.");
            }
            found.update(requestUid, request.getTitle(), status, request.getAutoRatioYn(), request.getAutoAskedYn(),
                    confirmedAt, confirmedBy, found.getVersionNo() + 1, null, found.getSourceUid(), user);
            entity = found;
        }
        saveChildren(entity.getRequestId(), request, user);
        return entity;
    }

    /** 다음 시나리오 번호: 지금까지 쓴 가장 큰 번호 + 1 */
    private int nextScenarioNo() {
        return requestRepository.findFirstByScenarioNoIsNotNullOrderByScenarioNoDesc()
                .map(r -> r.getScenarioNo() + 1).orElse(1);
    }

    private void saveChildren(Long requestId, KipChangeRequestSaveRequest request, String user) {
        List<Long> key = List.of(requestId);
        reconcile(equipmentRepository.findByRequestIdInAndDeletedYnOrderByRequestEquipmentIdAsc(key, KipYn.N), orEmpty(request.getEquipment()),
                (e, r) -> KipAssembler.apply(e, r, user), r -> KipAssembler.toKipRequestEquipment(r, requestId, user), e -> e.delete(user), equipmentRepository);
        reconcile(pipeSettingRepository.findByRequestIdInAndDeletedYnOrderByPipeSettingIdAsc(key, KipYn.N), orEmpty(request.getPipeSettings()),
                (e, r) -> KipAssembler.apply(e, r, user), r -> KipAssembler.toKipRequestPipeSetting(r, requestId, user), e -> e.delete(user), pipeSettingRepository);
        reconcile(equipmentSettingRepository.findByRequestIdInAndDeletedYnOrderByEquipmentSettingIdAsc(key, KipYn.N), orEmpty(request.getEquipmentSettings()),
                (e, r) -> KipAssembler.apply(e, r, user), r -> KipAssembler.toKipRequestEquipmentSetting(r, requestId, user), e -> e.delete(user), equipmentSettingRepository);
        reconcile(scopeEquipmentRepository.findByRequestIdInAndDeletedYnOrderByScopeEquipmentIdAsc(key, KipYn.N), orEmpty(request.getScopeEquipment()),
                (KipRequestScopeEquipment e, KipRequestScopeEquipmentItem r) -> e.update(r.getSeqNo(), r.getPermitNo(), user),
                r -> KipRequestScopeEquipment.builder().requestId(requestId).seqNo(r.getSeqNo()).permitNo(r.getPermitNo()).createdBy(user).build(),
                e -> e.delete(user), scopeEquipmentRepository);
        reconcile(resultRowRepository.findByRequestIdInAndDeletedYnOrderByResultRowIdAsc(key, KipYn.N), orEmpty(request.getResultRows()),
                (e, r) -> KipAssembler.apply(e, r, user), r -> KipAssembler.toKipRequestResultRow(r, requestId, user), e -> e.delete(user), resultRowRepository);
        reconcile(resultCheckRepository.findByRequestIdInAndDeletedYnOrderByResultCheckIdAsc(key, KipYn.N), orEmpty(request.getResultChecks()),
                (e, r) -> KipAssembler.apply(e, r, user), r -> KipAssembler.toKipRequestResultCheck(r, requestId, user), e -> e.delete(user), resultCheckRepository);
        reconcile(memoRepository.findByRequestIdInAndDeletedYnOrderByRequestMemoIdAsc(key, KipYn.N), orEmpty(request.getMemos()),
                (com.company.module.kip.entity.KipRequestMemo e, com.company.module.kip.dto.request.KipRequestMemoItem r) -> KipAssembler.apply(e, r, user),
                r -> KipAssembler.toKipRequestMemo(r, requestId, user), e -> e.delete(user), memoRepository);

        // 신규 배관: 배관 행을 순서대로 맞춘 뒤, 각 배관의 "대체하는 기존 배관"을 다시 맞춘다
        List<KipRequestPipe> existing = pipeRepository.findByRequestIdInAndDeletedYnOrderByRequestPipeIdAsc(key, KipYn.N);
        List<KipRequestPipeSaveRequest> items = orEmpty(request.getPipes());
        for (int i = 0; i < Math.max(existing.size(), items.size()); i++) {
            if (i >= items.size()) {
                KipRequestPipe gone = existing.get(i);
                pipeReplaceRepository.findByRequestPipeIdInAndDeletedYnOrderByPipeReplaceIdAsc(List.of(gone.getRequestPipeId()), KipYn.N).forEach(x -> x.delete(user));
                gone.delete(user);
                continue;
            }
            KipRequestPipeSaveRequest item = items.get(i);
            KipRequestPipe pipe;
            if (i < existing.size()) {
                pipe = existing.get(i);
                KipAssembler.apply(pipe, item, user);
            } else {
                pipe = pipeRepository.save(KipAssembler.toKipRequestPipe(item, requestId, user));
            }
            Long pipeId = pipe.getRequestPipeId();
            reconcile(pipeReplaceRepository.findByRequestPipeIdInAndDeletedYnOrderByPipeReplaceIdAsc(List.of(pipeId), KipYn.N), orEmpty(item.getReplaces()),
                    (KipRequestPipeReplace e, KipRequestPipeReplaceItem r) -> KipAssembler.apply(e, r, user),
                    r -> KipAssembler.toKipRequestPipeReplace(r, pipeId, user), e -> e.delete(user), pipeReplaceRepository);
        }
    }

    /**
     * 저장된 행과 새 목록을 순서대로 맞춘다: 같은 자리는 고치고, 남는 새 항목은 추가하고, 남는 옛 행은 지움 표시한다.
     * (작성 중인 요청은 고칠 때마다 저장되므로, 매번 전부 지우고 다시 넣으면 지움 표시된 행이 끝없이 쌓인다)
     */
    private <E, I> void reconcile(List<E> existing, List<I> items, BiConsumer<E, I> updater, Function<I, E> creator,
                                  Consumer<E> deleter, JpaRepository<E, Long> repository) {
        for (int i = 0; i < items.size(); i++) {
            if (i < existing.size()) {
                updater.accept(existing.get(i), items.get(i));
            } else {
                repository.save(creator.apply(items.get(i)));
            }
        }
        for (int i = items.size(); i < existing.size(); i++) {
            deleter.accept(existing.get(i));
        }
    }

    private static <T> List<T> orEmpty(List<T> list) {
        return list == null ? List.of() : list;
    }

    /* ---------- 확정 설계 ---------- */

    private void saveDesign(KipDesignSaveRequest design, KipChangeRequest confirming, String user) {
        Long confirmingId = confirming.getRequestId();
        Map<String, Long> requestIdByUid = new HashMap<>();
        requestRepository.findByDeletedYnOrderByRequestIdAsc(KipYn.N).forEach(r -> requestIdByUid.put(r.getRequestUid(), r.getRequestId()));
        requestIdByUid.put(confirming.getRequestUid(), confirmingId);

        // 확정 유량: 값이 바뀐 배관만 고치고, 바꾼 요청을 남긴다
        Map<String, KipDesignPipeAmount> amounts = new HashMap<>();
        designAmountRepository.findByDeletedYnOrderByDesignAmountIdAsc(KipYn.N).forEach(a -> amounts.put(a.getPipeKey(), a));
        Set<String> seen = new HashSet<>();
        for (KipDesignPipeAmountItem item : orEmpty(design.getAmounts())) {
            seen.add(item.getPipeKey());
            KipDesignPipeAmount old = amounts.get(item.getPipeKey());
            item.setRequestId(confirmingId);
            if (old == null) {
                designAmountRepository.save(KipAssembler.toKipDesignPipeAmount(item, user));
            } else if (!same(old.getAmount(), item.getAmount()) || !java.util.Objects.equals(old.getStandbyYn(), item.getStandbyYn())) {
                KipAssembler.apply(old, item, user);
            }
        }
        amounts.forEach((k, v) -> { if (!seen.contains(k)) v.delete(user); });

        // 설비 정보 수정
        Map<String, KipDesignEquipmentEdit> edits = new HashMap<>();
        designEditRepository.findByDeletedYnOrderByDesignEditIdAsc(KipYn.N).forEach(e -> edits.put(e.getPermitNo(), e));
        Set<String> seenEdits = new HashSet<>();
        for (KipDesignEquipmentEditItem item : orEmpty(design.getEdits())) {
            seenEdits.add(item.getPermitNo());
            KipDesignEquipmentEdit old = edits.get(item.getPermitNo());
            item.setRequestId(confirmingId);
            if (old == null) {
                designEditRepository.save(KipAssembler.toKipDesignEquipmentEdit(item, user));
            } else if (!java.util.Objects.equals(old.getEditName(), item.getEditName()) || !java.util.Objects.equals(old.getEditItemNo(), item.getEditItemNo())
                    || !java.util.Objects.equals(old.getEditCapacity(), item.getEditCapacity()) || !java.util.Objects.equals(old.getEditCount(), item.getEditCount())
                    || !java.util.Objects.equals(old.getEditWwCode(), item.getEditWwCode())
                    || !java.util.Objects.equals(old.getEditWasteCode(), item.getEditWasteCode())
                    || !java.util.Objects.equals(old.getEditNoiseCode(), item.getEditNoiseCode())
                    || !java.util.Objects.equals(old.getEditAirCode(), item.getEditAirCode())
                    || !java.util.Objects.equals(old.getNoBalanceYn(), KipAssembler.ynOr(item.getNoBalanceYn(), KipYn.N)) || !java.util.Objects.equals(old.getClosedYn(), KipAssembler.ynOr(item.getClosedYn(), KipYn.N))) {
                KipAssembler.apply(old, item, user);
            }
        }
        edits.forEach((k, v) -> { if (!seenEdits.contains(k)) v.delete(user); });

        // 확정된 신규 배관
        Map<String, KipDesignPipe> pipes = new HashMap<>();
        designPipeRepository.findByDeletedYnOrderByDesignPipeIdAsc(KipYn.N).forEach(p -> pipes.put(p.getPipeKey(), p));
        Set<String> seenPipes = new HashSet<>();
        for (KipDesignPipeSaveRequest item : orEmpty(design.getPipes())) {
            seenPipes.add(item.getPipeKey());
            KipDesignPipe old = pipes.get(item.getPipeKey());
            if (old == null) {
                designPipeRepository.save(KipAssembler.toKipDesignPipe(item, requestIdOf(requestIdByUid, item.getRequestUid()), user));
            } else {
                KipAssembler.apply(old, item, user);
            }
        }
        pipes.forEach((k, v) -> { if (!seenPipes.contains(k)) v.delete(user); });

        // 확정된 신규 설비
        Map<String, KipDesignEquipment> equipment = new HashMap<>();
        designEquipmentRepository.findByDeletedYnOrderByDesignEquipmentIdAsc(KipYn.N).forEach(e -> equipment.put(e.getPermitNo(), e));
        Set<String> seenEquipment = new HashSet<>();
        for (KipDesignEquipmentSaveRequest item : orEmpty(design.getEquipment())) {
            seenEquipment.add(item.getPermitNo());
            KipDesignEquipment old = equipment.get(item.getPermitNo());
            if (old == null) {
                designEquipmentRepository.save(KipAssembler.toKipDesignEquipment(item, requestIdOf(requestIdByUid, item.getRequestUid()), user));
            } else {
                KipAssembler.apply(old, item, user);
            }
        }
        equipment.forEach((k, v) -> { if (!seenEquipment.contains(k)) v.delete(user); });
    }

    private static Long requestIdOf(Map<String, Long> requestIdByUid, String uid) {
        Long id = requestIdByUid.get(uid);
        if (id == null) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "확정 설계가 가리키는 변경 요청을 찾을 수 없습니다: " + uid);
        }
        return id;
    }

    private static boolean same(java.math.BigDecimal a, java.math.BigDecimal b) {
        return a == null ? b == null : b != null && a.compareTo(b) == 0;
    }

    /* ---------- 삭제 ---------- */

    /** 작성 중인 변경 요청 삭제 (지움 표시). 확정된 요청은 deleteConfirmed 로 지운다. */
    @Transactional
    public KipSaveResultResponse deleteDraft(String requestUid, String user) {
        KipChangeRequest found = requestRepository.findFirstByRequestUidOrderByRequestIdDesc(requestUid)
                .filter(r -> KipYn.N.equals(r.getDeletedYn()))
                .orElseThrow(() -> new EntityNotFoundException("변경 요청", requestUid));
        if (CONFIRMED.equals(found.getStatus())) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "확정된 변경 요청은 확정 설계를 함께 되돌려야 합니다. 화면을 새로 고친 뒤 다시 삭제해 주세요.");
        }
        return softDelete(found, user);
    }

    /**
     * 확정된 변경 요청 삭제: 요청을 지움 표시하고, 확정 설계에서 이 요청이 만든 부분을 걷어 낸다.
     * 화면이 나머지 확정 요청만으로 다시 만든 확정 설계를 보내고, 서버는 "줄어들기만 했는지" 확인한다.
     * 남는 유량·설비 수정 값이 지금과 달라지면(= 다른 확정 요청의 결과가 달라지면) 삭제하지 않는다.
     */
    @Transactional
    public KipSaveResultResponse deleteConfirmed(String requestUid, KipConfirmedDeleteRequest body, String user) {
        KipChangeRequest found = requestRepository.findFirstByRequestUidOrderByRequestIdDesc(requestUid)
                .filter(r -> KipYn.N.equals(r.getDeletedYn()))
                .orElseThrow(() -> new EntityNotFoundException("변경 요청", requestUid));
        if (!CONFIRMED.equals(found.getStatus())) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "확정된 변경 요청이 아닙니다.");
        }
        if (designVersion() != body.getDesignVersion()) {
            throw new BusinessException(ErrorCode.DUPLICATE_RESOURCE, "그 사이 확정 설계가 바뀌었습니다. 최신 내용을 확인한 뒤 다시 삭제해 주세요.");
        }
        shrinkDesign(body.getDesign(), found.getRequestId(), user);
        return softDelete(found, user);
    }

    /** 확정 설계를 보낸 내용만 남기고 줄인다. 새로 생기거나 값이 달라지는 항목이 있으면 막는다. */
    private void shrinkDesign(KipDesignSaveRequest design, Long deletingId, String user) {
        String changed = "이 요청을 삭제하면 다른 확정 요청의 결과가 달라져 삭제할 수 없습니다.";

        Map<String, KipDesignPipeAmountItem> keepAmounts = new HashMap<>();
        orEmpty(design.getAmounts()).forEach(a -> keepAmounts.put(a.getPipeKey(), a));
        Set<String> liveAmounts = new HashSet<>();
        for (KipDesignPipeAmount old : designAmountRepository.findByDeletedYnOrderByDesignAmountIdAsc(KipYn.N)) {
            liveAmounts.add(old.getPipeKey());
            KipDesignPipeAmountItem item = keepAmounts.get(old.getPipeKey());
            if (item == null) {
                old.delete(user);
            } else if (!same(old.getAmount(), item.getAmount()) || !java.util.Objects.equals(old.getStandbyYn(), item.getStandbyYn())) {
                throw new BusinessException(ErrorCode.INVALID_INPUT, changed);
            }
        }
        if (!liveAmounts.containsAll(keepAmounts.keySet())) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, changed);
        }

        Map<String, KipDesignEquipmentEditItem> keepEdits = new HashMap<>();
        orEmpty(design.getEdits()).forEach(e -> keepEdits.put(e.getPermitNo(), e));
        Set<String> liveEdits = new HashSet<>();
        for (KipDesignEquipmentEdit old : designEditRepository.findByDeletedYnOrderByDesignEditIdAsc(KipYn.N)) {
            liveEdits.add(old.getPermitNo());
            KipDesignEquipmentEditItem item = keepEdits.get(old.getPermitNo());
            if (item == null) {
                old.delete(user);
            } else if (!java.util.Objects.equals(old.getEditName(), item.getEditName()) || !java.util.Objects.equals(old.getEditItemNo(), item.getEditItemNo())
                    || !java.util.Objects.equals(old.getEditCapacity(), item.getEditCapacity()) || !java.util.Objects.equals(old.getEditCount(), item.getEditCount())
                    || !java.util.Objects.equals(old.getEditWwCode(), item.getEditWwCode())
                    || !java.util.Objects.equals(old.getEditWasteCode(), item.getEditWasteCode())
                    || !java.util.Objects.equals(old.getEditNoiseCode(), item.getEditNoiseCode())
                    || !java.util.Objects.equals(old.getEditAirCode(), item.getEditAirCode())
                    || !java.util.Objects.equals(old.getNoBalanceYn(), KipAssembler.ynOr(item.getNoBalanceYn(), KipYn.N)) || !java.util.Objects.equals(old.getClosedYn(), KipAssembler.ynOr(item.getClosedYn(), KipYn.N))) {
                throw new BusinessException(ErrorCode.INVALID_INPUT, changed);
            }
        }
        if (!liveEdits.containsAll(keepEdits.keySet())) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, changed);
        }

        // 신규 배관·설비: 삭제하는 요청이 만든 것은 반드시 빠져야 하고, 없던 것이 생기면 안 된다
        Set<String> keepPipes = new HashSet<>();
        orEmpty(design.getPipes()).forEach(p -> keepPipes.add(p.getPipeKey()));
        Set<String> livePipes = new HashSet<>();
        for (KipDesignPipe old : designPipeRepository.findByDeletedYnOrderByDesignPipeIdAsc(KipYn.N)) {
            livePipes.add(old.getPipeKey());
            boolean mine = deletingId.equals(old.getRequestId());
            if (mine && keepPipes.contains(old.getPipeKey())) {
                throw new BusinessException(ErrorCode.INVALID_INPUT, changed);
            }
            if (mine || !keepPipes.contains(old.getPipeKey())) {
                old.delete(user);
            }
        }
        if (!livePipes.containsAll(keepPipes)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, changed);
        }

        Set<String> keepEquipment = new HashSet<>();
        orEmpty(design.getEquipment()).forEach(e -> keepEquipment.add(e.getPermitNo()));
        Set<String> liveEquipment = new HashSet<>();
        for (KipDesignEquipment old : designEquipmentRepository.findByDeletedYnOrderByDesignEquipmentIdAsc(KipYn.N)) {
            liveEquipment.add(old.getPermitNo());
            boolean mine = deletingId.equals(old.getRequestId());
            if (mine && keepEquipment.contains(old.getPermitNo())) {
                throw new BusinessException(ErrorCode.INVALID_INPUT, changed);
            }
            if (mine || !keepEquipment.contains(old.getPermitNo())) {
                old.delete(user);
            }
        }
        if (!liveEquipment.containsAll(keepEquipment)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, changed);
        }
    }

    private KipSaveResultResponse softDelete(KipChangeRequest found, String user) {
        String requestUid = found.getRequestUid();
        LocalDateTime now = LocalDateTime.now();
        List<Long> key = List.of(found.getRequestId());
        List<Long> pipeIds = pipeRepository.findByRequestIdInAndDeletedYnOrderByRequestPipeIdAsc(key, KipYn.N).stream().map(KipRequestPipe::getRequestPipeId).toList();
        if (!pipeIds.isEmpty()) {
            pipeReplaceRepository.softDeleteByRequestPipeIdIn(pipeIds, now, user);
        }
        pipeRepository.softDeleteByRequestIdIn(key, now, user);
        equipmentRepository.softDeleteByRequestIdIn(key, now, user);
        pipeSettingRepository.softDeleteByRequestIdIn(key, now, user);
        equipmentSettingRepository.softDeleteByRequestIdIn(key, now, user);
        scopeEquipmentRepository.softDeleteByRequestIdIn(key, now, user);
        resultRowRepository.softDeleteByRequestIdIn(key, now, user);
        resultCheckRepository.softDeleteByRequestIdIn(key, now, user);
        memoRepository.softDeleteByRequestIdIn(key, now, user);
        KipChangeRequest live = requestRepository.findById(found.getRequestId())
                .orElseThrow(() -> new EntityNotFoundException("변경 요청", requestUid));
        live.delete(user);
        return result(live);
    }
}
