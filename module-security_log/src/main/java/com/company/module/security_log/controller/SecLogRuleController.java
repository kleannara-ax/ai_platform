package com.company.module.security_log.controller;

import com.company.core.common.response.ApiResponse;
import com.company.module.security_log.dto.RuleResponse;
import com.company.module.security_log.dto.RulesetUseRequest;
import com.company.module.security_log.dto.RuleSaveRequest;
import com.company.module.security_log.dto.RuleTestRequest;
import com.company.module.security_log.dto.RuleTestResponse;
import com.company.module.security_log.dto.RuleUseYnRequest;
import com.company.module.security_log.entity.LogType;
import com.company.module.security_log.service.SecLogRuleService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * 탐지 룰셋 편집 API
 * - 조회: ADMIN, MANAGER, USER
 * - 등록/수정/사용여부/테스트/삭제: ADMIN (정보보안팀 관리자)
 */
@RestController
@RequestMapping("/security_log-api/rules")
@RequiredArgsConstructor
public class SecLogRuleController {

    private final SecLogRuleService ruleService;

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'SECURITY_MANAGER', 'MANAGER', 'USER')")
    public ResponseEntity<ApiResponse<Page<RuleResponse>>> getList(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) LogType logType,
            @RequestParam(required = false) String useYn,
            @RequestParam(required = false) String scope,
            @RequestParam(required = false) Long systemId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {

        return ResponseEntity.ok(ApiResponse.success(ruleService.getList(q, logType, useYn, scope, systemId, page, size)));
    }

    /** 시스템별 룰셋 현황 (공통 룰셋 / 시스템 전용 룰셋 사용 여부, 룰 수) */
    @GetMapping("/rulesets")
    @PreAuthorize("hasAnyRole('ADMIN', 'SECURITY_MANAGER', 'MANAGER', 'USER')")
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> getRulesets() {
        return ResponseEntity.ok(ApiResponse.success(ruleService.getRulesets()));
    }

    /** 시스템의 룰셋 사용/미사용 (commonRuleYn, systemRuleYn 중 보낸 값만 변경) */
    @PatchMapping("/rulesets/{systemId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'SECURITY_MANAGER')")
    public ResponseEntity<ApiResponse<Map<String, Object>>> changeRuleset(@PathVariable Long systemId,
                                                                          @Valid @RequestBody RulesetUseRequest request,
                                                                          @AuthenticationPrincipal(expression = "userId") Long userId) {
        return ResponseEntity.ok(ApiResponse.success(
                ruleService.changeRuleset(systemId, request.getCommonRuleYn(), request.getSystemRuleYn(), userId)));
    }

    @GetMapping("/{ruleId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'SECURITY_MANAGER', 'MANAGER', 'USER')")
    public ResponseEntity<ApiResponse<RuleResponse>> getDetail(@PathVariable Long ruleId) {
        return ResponseEntity.ok(ApiResponse.success(ruleService.getDetail(ruleId)));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'SECURITY_MANAGER')")
    public ResponseEntity<ApiResponse<RuleResponse>> create(@Valid @RequestBody RuleSaveRequest request,
                                                            @AuthenticationPrincipal(expression = "userId") Long userId) {
        return ResponseEntity.ok(ApiResponse.created(ruleService.create(request, userId)));
    }

    @PutMapping("/{ruleId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'SECURITY_MANAGER')")
    public ResponseEntity<ApiResponse<RuleResponse>> update(@PathVariable Long ruleId,
                                                            @Valid @RequestBody RuleSaveRequest request,
                                                            @AuthenticationPrincipal(expression = "userId") Long userId) {
        return ResponseEntity.ok(ApiResponse.success(ruleService.update(ruleId, request, userId)));
    }

    @PatchMapping("/{ruleId}/use-yn")
    @PreAuthorize("hasAnyRole('ADMIN', 'SECURITY_MANAGER')")
    public ResponseEntity<ApiResponse<RuleResponse>> changeUseYn(@PathVariable Long ruleId,
                                                                 @Valid @RequestBody RuleUseYnRequest request,
                                                                 @AuthenticationPrincipal(expression = "userId") Long userId) {
        return ResponseEntity.ok(ApiResponse.success(ruleService.changeUseYn(ruleId, request.getUseYn(), userId)));
    }

    @DeleteMapping("/{ruleId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'SECURITY_MANAGER')")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Long ruleId,
                                                    @AuthenticationPrincipal(expression = "userId") Long userId) {
        ruleService.delete(ruleId, userId);
        return ResponseEntity.ok(ApiResponse.success());
    }

    /** 패턴 사전 테스트 (저장하지 않음) */
    @PostMapping("/test")
    @PreAuthorize("hasAnyRole('ADMIN', 'SECURITY_MANAGER')")
    public ResponseEntity<ApiResponse<RuleTestResponse>> test(@Valid @RequestBody RuleTestRequest request) {
        return ResponseEntity.ok(ApiResponse.success(ruleService.test(request)));
    }
}
