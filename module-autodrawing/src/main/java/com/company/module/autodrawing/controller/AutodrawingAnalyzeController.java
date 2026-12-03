package com.company.module.autodrawing.controller;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.ErrorCode;
import com.company.core.common.response.ApiResponse;
import com.company.module.autodrawing.service.VisionAnalyzeService;
import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

/**
 * 자동도면 손도면 이미지 분석 API
 *
 * <pre>
 * POST /autodrawing-api/analyze   (multipart: image)
 * </pre>
 *
 * <p>접근 권한: AUTODRAWING_MGMT 메뉴가 매핑된 역할만 호출 가능 (02_seed_data.sql 참고).</p>
 */
@Slf4j
@RestController
@PreAuthorize("@coreMenuService.hasMenuAccessByAuth(authentication.authorities, 'AUTODRAWING_MGMT')")
@RequestMapping("/autodrawing-api")
@RequiredArgsConstructor
public class AutodrawingAnalyzeController {

    private final VisionAnalyzeService visionService;

    @PostMapping("/analyze")
    public ResponseEntity<ApiResponse<JsonNode>> analyze(
            @RequestParam("image") MultipartFile image,
            @AuthenticationPrincipal(expression = "userId") Long userId) {

        if (image == null || image.isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "이미지 파일이 필요합니다.");
        }
        log.info("[AutoDrawing] 도면 분석 요청 (user: {}, file: {}, size: {})",
                userId, image.getOriginalFilename(), image.getSize());
        try {
            JsonNode result = visionService.analyze(
                    image.getBytes(), image.getContentType(), image.getOriginalFilename());
            return ResponseEntity.ok(ApiResponse.success(result));
        } catch (IOException e) {
            log.error("[AutoDrawing] 분석 오류: {}", e.getMessage(), e);
            throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR,
                    e.getMessage() != null ? e.getMessage() : "분석 중 오류가 발생했습니다.");
        }
    }
}
