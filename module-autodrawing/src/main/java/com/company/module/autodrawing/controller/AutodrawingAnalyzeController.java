package com.company.module.autodrawing.controller;

import com.company.core.common.response.ApiResponse;
import com.company.module.autodrawing.dto.AnalyzeResponse;
import com.company.module.autodrawing.service.VisionAnalyzeService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/**
 * 자동도면 손도면 이미지 분석 API
 *
 * <pre>
 * POST /autodrawing-api/analyze   (multipart: image)
 * </pre>
 *
 * <p>접근 권한: AUTODRAWING_MGMT 메뉴가 매핑된 역할만 호출 가능 (02_seed_data.sql 참고).</p>
 * <p>Controller 는 Service 만 호출한다. 입력 검사/예외 변환은 VisionAnalyzeService 가 담당한다.</p>
 */
@Slf4j
@RestController
@PreAuthorize("@coreMenuService.hasMenuAccessByAuth(authentication.authorities, 'AUTODRAWING_MGMT')")
@RequestMapping("/autodrawing-api")
@RequiredArgsConstructor
public class AutodrawingAnalyzeController {

    private final VisionAnalyzeService visionService;

    @PostMapping("/analyze")
    public ResponseEntity<ApiResponse<AnalyzeResponse>> analyze(
            @RequestParam("image") MultipartFile image,
            @AuthenticationPrincipal(expression = "userId") Long userId) {
        log.info("[AutoDrawing] 도면 분석 요청 (user: {}, file: {}, size: {})",
                userId, image.getOriginalFilename(), image.getSize());
        return ResponseEntity.ok(ApiResponse.success(visionService.analyze(image)));
    }
}
