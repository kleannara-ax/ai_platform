package com.company.module.kip.controller;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.ErrorCode;
import com.company.core.common.response.ApiResponse;
import com.company.module.kip.dto.request.KipFlowsheetFileCreateRequest;
import com.company.module.kip.dto.request.KipSheetSaveRequest;
import com.company.module.kip.dto.response.KipFlowsheetDataResponse;
import com.company.module.kip.dto.response.KipFlowsheetFileResponse;
import com.company.module.kip.dto.response.KipFlowsheetSheetResponse;
import com.company.module.kip.dto.response.KipSheetLayoutResponse;
import com.company.module.kip.service.KipFlowsheetService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

/** 공정도 원본 (엑셀에서 읽은 설비 블록·유량 문구·시트 배치) */
@RestController
@RequestMapping("/kip-api/flowsheets")
@RequiredArgsConstructor
public class KipFlowsheetController {

    private final KipFlowsheetService flowsheetService;

    /** 공정도 원본 전체 (배치 제외) */
    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<KipFlowsheetDataResponse>> getData() {
        return ResponseEntity.ok(ApiResponse.success(flowsheetService.getData()));
    }

    /** 파일 한 개에 든 시트들의 배치 */
    @GetMapping("/files/{fileId}/layouts")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<ApiResponse<List<KipSheetLayoutResponse>>> getLayouts(@PathVariable Long fileId) {
        return ResponseEntity.ok(ApiResponse.success(flowsheetService.getLayouts(fileId)));
    }

    /** ① 엑셀 올리기 시작 */
    @PostMapping("/files")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<ApiResponse<KipFlowsheetFileResponse>> createFile(
            @Valid @RequestBody KipFlowsheetFileCreateRequest request, Authentication authentication) {
        return ResponseEntity.ok(ApiResponse.created(flowsheetService.createFile(request, authentication.getName())));
    }

    /** ② 시트 한 장 저장 */
    @PostMapping("/files/{fileId}/sheets")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<ApiResponse<KipFlowsheetSheetResponse>> saveSheet(
            @PathVariable Long fileId, @Valid @RequestBody KipSheetSaveRequest request, Authentication authentication) {
        return ResponseEntity.ok(ApiResponse.created(flowsheetService.saveSheet(fileId, request, authentication.getName())));
    }

    /** ③ 원본 엑셀 조각 올리기 (마지막 조각에서 파일이 완성된다) */
    @PostMapping("/files/{fileId}/original-chunks")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<ApiResponse<KipFlowsheetFileResponse>> uploadOriginalChunk(
            @PathVariable Long fileId, @RequestParam int index, @RequestParam int total,
            @RequestParam("chunk") MultipartFile chunk, Authentication authentication) {
        byte[] bytes;
        try {
            bytes = chunk.getBytes();
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "원본 파일 조각을 읽지 못했습니다.");
        }
        return ResponseEntity.ok(ApiResponse.success(
                flowsheetService.appendOriginalChunk(fileId, index, total, bytes, authentication.getName())));
    }

    /**
     * 원본 엑셀 내려받기 (엑셀 내려받기 기능이 이 파일을 복사해 바뀐 시트만 고친다).
     * 파일 그 자체를 돌려주므로 ApiResponse 로 감싸지 않는다.
     */
    @GetMapping("/files/{fileId}/original")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Resource> downloadOriginal(@PathVariable Long fileId) {
        Resource resource = flowsheetService.loadOriginal(fileId);
        ContentDisposition disposition = ContentDisposition.attachment()
                .filename(flowsheetService.originalFileName(fileId), StandardCharsets.UTF_8).build();
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .body(resource);
    }
}
