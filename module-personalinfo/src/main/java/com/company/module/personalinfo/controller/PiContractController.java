package com.company.module.personalinfo.controller;

import com.company.core.common.response.ApiResponse;
import com.company.core.common.response.PageResponse;
import com.company.module.personalinfo.dto.ContactHistoryResponse;
import com.company.module.personalinfo.dto.ContractDetailResponse;
import com.company.module.personalinfo.dto.ContractFlagUpdateRequest;
import com.company.module.personalinfo.dto.ContractSaveRequest;
import com.company.module.personalinfo.dto.ContractSearchCondition;
import com.company.module.personalinfo.dto.ContractSummaryResponse;
import com.company.module.personalinfo.dto.ContractTerminateRequest;
import com.company.module.personalinfo.dto.DashboardResponse;
import com.company.module.personalinfo.dto.PermissionResponse;
import com.company.module.personalinfo.service.PiAccessScope;
import com.company.module.personalinfo.service.PiAccessScopeResolver;
import com.company.module.personalinfo.service.PiAuthorization;
import com.company.module.personalinfo.service.PiServiceCodes;
import com.company.module.personalinfo.dto.ServiceCodeResponse;
import com.company.module.personalinfo.service.PiContractExcelService;
import com.company.module.personalinfo.service.PiContractService;
import com.company.module.personalinfo.service.PiRoles;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * 개인정보 위수탁 계약 API.
 *
 * <p>로그인 사용자 ID 는 core 인증 객체(CustomUserDetails.userId)에서 받는다.
 * (core 에 CurrentUserProvider 가 없어 module-dailyreport 와 같은 방식 사용 — README 참고)
 */
@RestController
@RequestMapping("/personalinfo-api")
@RequiredArgsConstructor
public class PiContractController {

    private final PiContractService contractService;
    private final PiContractExcelService excelService;
    private final PiAccessScopeResolver accessScope;
    private final PiAuthorization piAuth;
    private final PiServiceCodes serviceCodes;
    private final com.company.module.personalinfo.service.PiAccessLogService accessLog;

    /** 현재 사용자 권한 (화면 버튼 노출용) */
    @GetMapping("/me/permissions")
    public ResponseEntity<ApiResponse<PermissionResponse>> myPermissions(Authentication authentication) {
        PiAccessScope scope = accessScope.current();
        List<ServiceCodeResponse> all = serviceCodes.list();
        // 계약 등록 시 고를 수 있는 서비스구분 = login_id 가 담당자로 등록된 서비스 (관리자도 같은 기준)
        List<ServiceCodeResponse> mine = accessScope.myServiceCodes();
        return ResponseEntity.ok(ApiResponse.success(piAuth.permissionsOf(authentication).toBuilder()
                .allDepartments(scope.all())
                .deptName(scope.all() ? null : scope.deptName())
                .serviceCodes(all)
                .myServiceCodes(mine)
                .build()));
    }

    /** 서비스구분 선택 목록 (공통코드 PI_SERVICE_LIST) */
    @GetMapping("/service-codes")
    @PreAuthorize(PiRoles.CAN_READ)
    public ResponseEntity<ApiResponse<List<ServiceCodeResponse>>> serviceCodes() {
        return ResponseEntity.ok(ApiResponse.success(serviceCodes.list()));
    }

    /** 목록 상단 요약 (baseYear: 기준 연도, 없으면 올해) */
    @GetMapping("/dashboard")
    @PreAuthorize(PiRoles.CAN_READ)
    public ResponseEntity<ApiResponse<DashboardResponse>> dashboard(
            @RequestParam(value = "baseYear", required = false) Integer baseYear) {
        return ResponseEntity.ok(ApiResponse.success(contractService.dashboard(baseYear)));
    }

    /** 계약 목록 (검색 + 페이징) */
    @GetMapping("/contracts")
    @PreAuthorize(PiRoles.CAN_READ)
    public ResponseEntity<ApiResponse<PageResponse<ContractSummaryResponse>>> getList(
            @ModelAttribute ContractSearchCondition condition,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            @RequestParam(required = false) String sort) {
        return ResponseEntity.ok(ApiResponse.success(
                PageResponse.of(contractService.search(condition, page, size, sort))));
    }

    /** 계약 목록 엑셀 다운로드 (검색 조건 적용) */
    @GetMapping("/contracts/excel")
    @PreAuthorize(PiRoles.CAN_READ)
    public ResponseEntity<byte[]> downloadExcel(@ModelAttribute ContractSearchCondition condition,
                                                @RequestParam(required = false) String sort,
                                                @RequestParam(required = false) String reason) {
        return PiDownloads.of(excelService.export(condition, sort, reason));
    }

    /** 미수취 만료 서류 독촉 메일 발송 여부 변경 {"remindYn":"Y|N"} */
    @org.springframework.web.bind.annotation.PatchMapping("/contracts/{contractId}/expiry-docs-remind")
    @PreAuthorize(PiRoles.CAN_WRITE)
    public ResponseEntity<ApiResponse<ContractDetailResponse>> changeExpiryDocsRemind(
            @PathVariable Long contractId,
            @RequestBody java.util.Map<String, String> body,
            @AuthenticationPrincipal(expression = "userId") Long currentUserId) {
        return ResponseEntity.ok(ApiResponse.success(contractService.changeExpiryDocsRemind(
                contractId, body == null ? null : body.get("remindYn"), currentUserId)));
    }

    /** 계약 상세 (첨부파일/점검 이력/알림 이력 포함) */
    @GetMapping("/contracts/{contractId}")
    @PreAuthorize(PiRoles.CAN_READ)
    public ResponseEntity<ApiResponse<ContractDetailResponse>> getDetail(@PathVariable Long contractId) {
        ContractDetailResponse d = contractService.getDetail(contractId);
        accessLog.record(com.company.module.personalinfo.entity.AccessActionType.VIEW_CONTRACT,
                d.getContractId(), d.getVendorName(), d.getContractName(), null, null, null, null);
        return ResponseEntity.ok(ApiResponse.success(d));
    }

    /** 계약 등록 */
    @PostMapping("/contracts")
    @PreAuthorize(PiRoles.CAN_WRITE)
    public ResponseEntity<ApiResponse<ContractDetailResponse>> create(
            @Valid @RequestBody ContractSaveRequest request,
            @AuthenticationPrincipal(expression = "userId") Long currentUserId,
            @AuthenticationPrincipal(expression = "userDisplayName") String currentUserName) {
        return ResponseEntity.ok(ApiResponse.created(contractService.create(request, currentUserId, currentUserName)));
    }

    /** 계약 수정 */
    @PutMapping("/contracts/{contractId}")
    @PreAuthorize(PiRoles.CAN_WRITE)
    public ResponseEntity<ApiResponse<ContractDetailResponse>> update(
            @PathVariable Long contractId,
            @Valid @RequestBody ContractSaveRequest request,
            @AuthenticationPrincipal(expression = "userId") Long currentUserId,
            @AuthenticationPrincipal(expression = "userDisplayName") String currentUserName) {
        return ResponseEntity.ok(ApiResponse.success(contractService.update(contractId, request, currentUserId, currentUserName)));
    }

    /** 정기 파기확인 현황 (year 없으면 최근 연도) */
    @GetMapping("/contracts/{contractId}/periodic-destruction")
    @PreAuthorize(PiRoles.CAN_READ)
    public ResponseEntity<ApiResponse<com.company.module.personalinfo.dto.PeriodicDestructionResponse>> periodicDestruction(
            @PathVariable Long contractId,
            @org.springframework.web.bind.annotation.RequestParam(value = "year", required = false) Integer year) {
        return ResponseEntity.ok(ApiResponse.success(contractService.getPeriodicDestruction(contractId, year)));
    }

    /** 같은 업체의 계약 목록 (이 계약 포함, 업체명 정규화 기준) */
    @GetMapping("/contracts/{contractId}/same-vendor")
    @PreAuthorize(PiRoles.CAN_READ)
    public ResponseEntity<ApiResponse<List<ContractSummaryResponse>>> sameVendor(@PathVariable Long contractId) {
        return ResponseEntity.ok(ApiResponse.success(contractService.getSameVendorContracts(contractId)));
    }

    /** 업체명으로 그 업체의 계약 목록 (등록 화면에서 같은 업체 계약 안내용) */
    @GetMapping("/vendor-contracts")
    @PreAuthorize(PiRoles.CAN_READ)
    public ResponseEntity<ApiResponse<List<ContractSummaryResponse>>> vendorContracts(@RequestParam("vendorName") String vendorName) {
        return ResponseEntity.ok(ApiResponse.success(contractService.findVendorContracts(vendorName)));
    }

    @GetMapping("/contracts/{contractId}/contact-history")
    @PreAuthorize(PiRoles.CAN_READ)
    public ResponseEntity<ApiResponse<List<ContactHistoryResponse>>> contactHistory(
            @PathVariable Long contractId,
            @RequestParam(defaultValue = "true") boolean vendorWide) {
        return ResponseEntity.ok(ApiResponse.success(contractService.getContactHistory(contractId, vendorWide)));
    }

    /** 목록 화면에서 ISMS 인증 여부 / 재위탁 여부 Y/N 바로 변경 (보낸 항목만 변경) */
    @PatchMapping("/contracts/{contractId}/flags")
    @PreAuthorize(PiRoles.CAN_WRITE)
    public ResponseEntity<ApiResponse<ContractSummaryResponse>> updateFlags(
            @PathVariable Long contractId,
            @Valid @RequestBody ContractFlagUpdateRequest request,
            @AuthenticationPrincipal(expression = "userId") Long currentUserId) {
        return ResponseEntity.ok(ApiResponse.success(contractService.updateFlags(contractId, request, currentUserId)));
    }

    /** 계약 종료 처리 */
    @PostMapping("/contracts/{contractId}/terminate")
    @PreAuthorize(PiRoles.CAN_WRITE)
    public ResponseEntity<ApiResponse<ContractDetailResponse>> terminate(
            @PathVariable Long contractId,
            @Valid @RequestBody(required = false) ContractTerminateRequest request,
            @AuthenticationPrincipal(expression = "userId") Long currentUserId) {
        return ResponseEntity.ok(ApiResponse.success(contractService.terminate(contractId, request, currentUserId)));
    }

    /** 계약 종료 취소 */
    @PostMapping("/contracts/{contractId}/reopen")
    @PreAuthorize(PiRoles.CAN_WRITE)
    public ResponseEntity<ApiResponse<ContractDetailResponse>> reopen(
            @PathVariable Long contractId,
            @AuthenticationPrincipal(expression = "userId") Long currentUserId) {
        return ResponseEntity.ok(ApiResponse.success(contractService.reopen(contractId, currentUserId)));
    }

    /** 계약 삭제 (소프트 삭제, 관리자 전용) */
    @DeleteMapping("/contracts/{contractId}")
    @PreAuthorize(PiRoles.CAN_DELETE)
    public ResponseEntity<ApiResponse<Void>> delete(
            @PathVariable Long contractId,
            @AuthenticationPrincipal(expression = "userId") Long currentUserId) {
        contractService.delete(contractId, currentUserId);
        return ResponseEntity.ok(ApiResponse.success());
    }
}
