package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 설비 마스터 엑셀 불러오기 기록 — 저장 요청 항목 */
@Getter
@Setter
public class KipMasterImportItem {

    /** 엑셀 파일 이름 */
    @NotNull
    @Size(max = 200)
    private String fileName;

    /** 시트 이름 */
    @NotNull
    @Size(max = 100)
    private String sheetName;

    /** 읽은 일시 */
    @NotNull
    private LocalDateTime importedAt;

    /** 설비 건수 */
    @NotNull
    private Integer rowCount;

}
