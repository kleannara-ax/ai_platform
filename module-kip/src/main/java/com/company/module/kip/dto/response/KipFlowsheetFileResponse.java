package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipFlowsheetFile;
import lombok.Builder;
import lombok.Getter;

import java.time.LocalDateTime;

/** 공정도 엑셀 파일 — 응답 */
@Getter
@Builder
public class KipFlowsheetFileResponse {

    private Long fileId;
    private String fileName;
    private String storedName;
    private Long fileSize;
    private LocalDateTime importedAt;
    private Integer sortNo;
    private LocalDateTime createdAt;
    private String createdBy;
    private LocalDateTime updatedAt;
    private String updatedBy;

    public static KipFlowsheetFileResponse from(KipFlowsheetFile e) {
        return KipFlowsheetFileResponse.builder()
                .fileId(e.getFileId())
                .fileName(e.getFileName())
                .storedName(e.getStoredName())
                .fileSize(e.getFileSize())
                .importedAt(e.getImportedAt())
                .sortNo(e.getSortNo())
                .createdAt(e.getCreatedAt())
                .createdBy(e.getCreatedBy())
                .updatedAt(e.getUpdatedAt())
                .updatedBy(e.getUpdatedBy())
                .build();
    }
}
