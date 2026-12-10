package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipMasterImport;
import lombok.Builder;
import lombok.Getter;

import java.time.LocalDateTime;

/** 설비 마스터 엑셀 불러오기 기록 — 응답 */
@Getter
@Builder
public class KipMasterImportResponse {

    private Long masterImportId;
    private String fileName;
    private String sheetName;
    private LocalDateTime importedAt;
    private Integer rowCount;
    private LocalDateTime createdAt;
    private String createdBy;
    private LocalDateTime updatedAt;
    private String updatedBy;

    public static KipMasterImportResponse from(KipMasterImport e) {
        return KipMasterImportResponse.builder()
                .masterImportId(e.getMasterImportId())
                .fileName(e.getFileName())
                .sheetName(e.getSheetName())
                .importedAt(e.getImportedAt())
                .rowCount(e.getRowCount())
                .createdAt(e.getCreatedAt())
                .createdBy(e.getCreatedBy())
                .updatedAt(e.getUpdatedAt())
                .updatedBy(e.getUpdatedBy())
                .build();
    }
}
