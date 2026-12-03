package com.company.module.autodrawing.controller;

import com.company.core.common.response.ApiResponse;
import com.company.module.autodrawing.dto.ProjectResponse;
import com.company.module.autodrawing.dto.ProjectSaveRequest;
import com.company.module.autodrawing.service.AutodrawingProjectService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * 자동도면 프로젝트 API
 *
 * <pre>
 * GET    /autodrawing-api/projects?teamId=        팀별 목록 (입력값 포함)
 * GET    /autodrawing-api/projects/{uuid}?teamId= 단건
 * PUT    /autodrawing-api/projects/{uuid}?teamId= 저장 (없으면 생성, 있으면 덮어쓰기)
 * DELETE /autodrawing-api/projects/{uuid}?teamId= 삭제 (소프트 삭제)
 * </pre>
 *
 * <p>인증은 플랫폼 core(JWT)에서 처리한다. 로그인 사용자 ID는 core 인증 정보에서 읽는다.</p>
 * <p>접근 권한: core_role_menu 에 AUTODRAWING_MGMT 메뉴가 매핑된 역할만 호출 가능
 * (기존 core 의 CoreMenuService.hasMenuAccessByAuth 사용, 02_seed_data.sql 참고).</p>
 */
@RestController
@PreAuthorize("@coreMenuService.hasMenuAccessByAuth(authentication.authorities, 'AUTODRAWING_MGMT')")
@RequestMapping("/autodrawing-api/projects")
@RequiredArgsConstructor
public class AutodrawingProjectController {

    private static final String DEFAULT_TEAM = "default";

    private final AutodrawingProjectService projectService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<ProjectResponse>>> getList(
            @RequestParam(defaultValue = DEFAULT_TEAM) String teamId) {
        return ResponseEntity.ok(ApiResponse.success(projectService.getList(teamId)));
    }

    @GetMapping("/{projectUuid}")
    public ResponseEntity<ApiResponse<ProjectResponse>> get(
            @PathVariable String projectUuid,
            @RequestParam(defaultValue = DEFAULT_TEAM) String teamId) {
        return ResponseEntity.ok(ApiResponse.success(projectService.get(projectUuid, teamId)));
    }

    @PutMapping("/{projectUuid}")
    public ResponseEntity<ApiResponse<ProjectResponse>> save(
            @PathVariable String projectUuid,
            @RequestParam(defaultValue = DEFAULT_TEAM) String teamId,
            @Valid @RequestBody ProjectSaveRequest request,
            @AuthenticationPrincipal(expression = "userId") Long userId) {
        return ResponseEntity.ok(ApiResponse.success(projectService.save(projectUuid, teamId, request, userId)));
    }

    @DeleteMapping("/{projectUuid}")
    public ResponseEntity<ApiResponse<Void>> delete(
            @PathVariable String projectUuid,
            @RequestParam(defaultValue = DEFAULT_TEAM) String teamId,
            @AuthenticationPrincipal(expression = "userId") Long userId) {
        projectService.delete(projectUuid, teamId, userId);
        return ResponseEntity.ok(ApiResponse.success());
    }
}
