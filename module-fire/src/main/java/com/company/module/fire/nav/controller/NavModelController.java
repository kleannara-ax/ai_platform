package com.company.module.fire.nav.controller;

import com.company.core.common.response.ApiResponse;
import com.company.module.fire.nav.dto.NavModel;
import com.company.module.fire.nav.service.NavModelService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * 3D 길 안내 모델 API.
 * 조회는 로그인한 사용자 누구나, 저장은 FIRE_PERM 에 등록된 사람만.
 */
@RestController
@RequestMapping("/fire-api/nav")
@RequiredArgsConstructor
public class NavModelController {

    private final NavModelService navModelService;

    /** GET /fire-api/nav/buildings — 모델이 있는 건물 목록 */
    @GetMapping("/buildings")
    public ResponseEntity<ApiResponse<List<NavModel.BuildingSummary>>> buildings() {
        return ResponseEntity.ok(ApiResponse.success(navModelService.listBuildings()));
    }

    /** GET /fire-api/nav/buildings/{buildingId}/model — 건물 모델 전체 (층·벽·방·문·계단·통로) */
    @GetMapping("/buildings/{buildingId}/model")
    public ResponseEntity<ApiResponse<NavModel.Building>> model(@PathVariable Long buildingId) {
        return ResponseEntity.ok(ApiResponse.success(navModelService.getBuildingModel(buildingId)));
    }

    /** PUT /fire-api/nav/buildings/{buildingId}/model — 건물 모델 통째로 저장 (편집기) */
    @PutMapping("/buildings/{buildingId}/model")
    @PreAuthorize("@navPermissionService.hasFireAdmin(authentication)")
    public ResponseEntity<ApiResponse<NavModel.Building>> save(
            @PathVariable Long buildingId,
            @RequestBody NavModel.Building request,
            @AuthenticationPrincipal(expression = "userId") Long userId) {
        return ResponseEntity.ok(ApiResponse.success(navModelService.saveBuildingModel(buildingId, request, userId)));
    }
}
