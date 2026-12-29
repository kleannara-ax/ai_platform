package com.company.module.steamenergy.controller;

import com.company.core.common.response.ApiResponse;
import com.company.module.steamenergy.dto.SteamBulkSaveResponse;
import com.company.module.steamenergy.dto.SteamCombinedBoilerCostResponse;
import com.company.module.steamenergy.dto.SteamFuelDailyUsageBulkRequest;
import com.company.module.steamenergy.dto.SteamFuelDailyUsageResponse;
import com.company.module.steamenergy.dto.SteamFuelDailyUsageSaveRequest;
import com.company.module.steamenergy.service.SteamFuelDailyUsageService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * 유동상·소각로·복합·외부 일일 스팀 구매량 REST API
 *
 * <p>URL Prefix: /steam-energy-api/fuel-daily-usages
 */
@RestController
@RequestMapping("/steam-energy-api/fuel-daily-usages")
@RequiredArgsConstructor
public class SteamFuelDailyUsageController {

    private final SteamFuelDailyUsageService service;

    @GetMapping
    public ResponseEntity<ApiResponse<List<SteamFuelDailyUsageResponse>>> getList(
            @RequestParam int year, @RequestParam(required = false) Integer month) {
        return ResponseEntity.ok(ApiResponse.success(service.getList(year, month)));
    }

    /** 복합보일러 한 달 비용 — 구간(BSCⅠ·BSCⅡ·ASC)별 물량·단가와 보증량 미달분 */
    @GetMapping("/combined-cost")
    public ResponseEntity<ApiResponse<SteamCombinedBoilerCostResponse>> combinedCost(
            @RequestParam int year, @RequestParam int month) {
        return ResponseEntity.ok(ApiResponse.success(service.combinedCost(year, month)));
    }

    /** 복합보일러 단가를 단가 입력 값과 그 달 누계 물량으로 다시 넣는다 */
    @PostMapping("/combined-cost/apply")
    @PreAuthorize("@coreMenuService.hasMenuAccessByAuth(authentication.authorities, 'STEAM_ENERGY_MGMT')")
    public ResponseEntity<ApiResponse<SteamCombinedBoilerCostResponse>> applyCombinedCost(
            @RequestParam int year, @RequestParam int month) {
        service.applyCombinedUnitPrice(year, month);
        return ResponseEntity.ok(ApiResponse.success(service.combinedCost(year, month)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<SteamFuelDailyUsageResponse>> get(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(service.get(id)));
    }

    /** 일자 업서트 */
    @PostMapping
    @PreAuthorize("@coreMenuService.hasMenuAccessByAuth(authentication.authorities, 'STEAM_ENERGY_MGMT')")
    public ResponseEntity<ApiResponse<SteamFuelDailyUsageResponse>> save(
            @Valid @RequestBody SteamFuelDailyUsageSaveRequest request) {
        return ResponseEntity.ok(ApiResponse.created(service.save(request)));
    }

    @PutMapping("/month")
    @PreAuthorize("@coreMenuService.hasMenuAccessByAuth(authentication.authorities, 'STEAM_ENERGY_MGMT')")
    public ResponseEntity<ApiResponse<SteamBulkSaveResponse>> saveMonth(
            @Valid @RequestBody SteamFuelDailyUsageBulkRequest request) {
        return ResponseEntity.ok(ApiResponse.success(service.saveMonth(request)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("@coreMenuService.hasMenuAccessByAuth(authentication.authorities, 'STEAM_ENERGY_MGMT')")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Long id) {
        service.delete(id);
        return ResponseEntity.ok(ApiResponse.success());
    }
}
