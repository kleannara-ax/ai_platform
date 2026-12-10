package com.company.module.kip.controller;

import com.company.core.common.response.ApiResponse;
import com.company.module.kip.dto.response.KipSyncResponse;
import com.company.module.kip.service.KipSyncService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Set;
import java.util.stream.Collectors;

/** 자동 갱신용 판 번호 조회 */
@RestController
@RequestMapping("/kip-api/sync")
@RequiredArgsConstructor
public class KipSyncController {

    private final KipSyncService syncService;

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<KipSyncResponse>> getSync(Authentication authentication) {
        Set<String> roles = authentication.getAuthorities().stream().map(GrantedAuthority::getAuthority).collect(Collectors.toSet());
        return ResponseEntity.ok(ApiResponse.success(syncService.getSync(authentication.getName(), roles)));
    }
}
