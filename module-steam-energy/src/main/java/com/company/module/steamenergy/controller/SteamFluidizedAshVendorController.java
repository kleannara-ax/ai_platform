package com.company.module.steamenergy.controller;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.ErrorCode;
import com.company.core.common.response.ApiResponse;
import com.company.module.steamenergy.dto.SteamFluidizedAshVendorRequest;
import com.company.module.steamenergy.dto.SteamFluidizedAshVendorSnapshot;
import com.company.module.steamenergy.service.SteamFluidizedAshVendorService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.YearMonth;
import java.util.Map;

/**
 * 유동상 소각재 반출 업체 REST API — 바꾼 달부터 적용.
 * 조회 응답은 그 달의 칸별 이름(행 번호 → 이름, 빈 문자열 = 쓰지 않는 칸), 변경 응답은 그 칸의 바꾸기 전 상태(되돌리기용)
 *
 * <p>URL Prefix: /steam-energy-api/fluidized-ash-vendors
 */
@RestController
@RequestMapping("/steam-energy-api/fluidized-ash-vendors")
@RequiredArgsConstructor
public class SteamFluidizedAshVendorController {

    private final SteamFluidizedAshVendorService service;

    @GetMapping
    public ResponseEntity<ApiResponse<Map<Integer, String>>> names(@RequestParam int year, @RequestParam int month) {
        if (month < 1 || month > 12) throw new BusinessException(ErrorCode.INVALID_INPUT, "월이 올바르지 않습니다: " + month);
        return ResponseEntity.ok(ApiResponse.success(service.namesOf(YearMonth.of(year, month))));
    }

    @PostMapping("/rename")
    @PreAuthorize("@coreMenuService.hasMenuAccessByAuth(authentication.authorities, 'STEAM_ENERGY_MGMT')")
    public ResponseEntity<ApiResponse<SteamFluidizedAshVendorSnapshot>> rename(@Valid @RequestBody SteamFluidizedAshVendorRequest request) {
        return ResponseEntity.ok(ApiResponse.success(service.rename(monthOf(request), rowOf(request), request.getVendorName())));
    }

    @PostMapping("/add")
    @PreAuthorize("@coreMenuService.hasMenuAccessByAuth(authentication.authorities, 'STEAM_ENERGY_MGMT')")
    public ResponseEntity<ApiResponse<SteamFluidizedAshVendorSnapshot>> add(@Valid @RequestBody SteamFluidizedAshVendorRequest request) {
        SteamFluidizedAshVendorService.Kind kind = kindOf(request);
        return ResponseEntity.ok(ApiResponse.success(service.add(monthOf(request), kind, request.getVendorName(), request.getSheetRowNo())));
    }

    @PostMapping("/remove")
    @PreAuthorize("@coreMenuService.hasMenuAccessByAuth(authentication.authorities, 'STEAM_ENERGY_MGMT')")
    public ResponseEntity<ApiResponse<SteamFluidizedAshVendorSnapshot>> remove(@Valid @RequestBody SteamFluidizedAshVendorRequest request) {
        return ResponseEntity.ok(ApiResponse.success(service.remove(monthOf(request), rowOf(request))));
    }

    /** 되돌리기 · 다시 실행 — 위 세 가지가 돌려준 상태를 그대로 받아 되돌리고, 되돌리기 직전 상태를 돌려준다 */
    @PostMapping("/restore")
    @PreAuthorize("@coreMenuService.hasMenuAccessByAuth(authentication.authorities, 'STEAM_ENERGY_MGMT')")
    public ResponseEntity<ApiResponse<SteamFluidizedAshVendorSnapshot>> restore(@Valid @RequestBody SteamFluidizedAshVendorSnapshot snapshot) {
        return ResponseEntity.ok(ApiResponse.success(service.restore(snapshot)));
    }

    private static YearMonth monthOf(SteamFluidizedAshVendorRequest request) {
        return YearMonth.of(request.getYearNo(), request.getMonthNo());
    }

    private static SteamFluidizedAshVendorService.Kind kindOf(SteamFluidizedAshVendorRequest request) {
        for (SteamFluidizedAshVendorService.Kind kind : SteamFluidizedAshVendorService.Kind.values()) {
            if (kind.name().equals(request.getAshKind())) return kind;
        }
        throw new BusinessException(ErrorCode.INVALID_INPUT, "업체 구분이 올바르지 않습니다: " + request.getAshKind());
    }

    private static int rowOf(SteamFluidizedAshVendorRequest request) {
        Integer row = request.getSheetRowNo();
        if (row == null || !SteamFluidizedAshVendorService.isVendorRow(row)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "업체를 바꿀 수 있는 행이 아닙니다: " + row);
        }
        return row;
    }
}
