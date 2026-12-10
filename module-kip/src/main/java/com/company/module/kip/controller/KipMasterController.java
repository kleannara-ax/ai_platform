package com.company.module.kip.controller;

import com.company.core.common.response.ApiResponse;
import com.company.module.kip.dto.request.KipMasterImportRequest;
import com.company.module.kip.dto.response.KipMasterImportResponse;
import com.company.module.kip.dto.response.KipMasterResponse;
import com.company.module.kip.service.KipMasterService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** 설비 마스터 */
@RestController
@RequestMapping("/kip-api/master")
@RequiredArgsConstructor
public class KipMasterController {

    private final KipMasterService masterService;

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<KipMasterResponse>> get() {
        return ResponseEntity.ok(ApiResponse.success(masterService.get()));
    }

    /** 마스터 엑셀 불러오기 (전체 교체) */
    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<ApiResponse<KipMasterImportResponse>> importMaster(
            @Valid @RequestBody KipMasterImportRequest request, Authentication authentication) {
        return ResponseEntity.ok(ApiResponse.created(masterService.importMaster(request, authentication.getName())));
    }
}
