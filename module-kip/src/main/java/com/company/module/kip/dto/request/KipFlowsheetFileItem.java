package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/** 공정도 엑셀 파일 — 저장 요청 항목 */
@Getter
@Setter
public class KipFlowsheetFileItem {

    /** 엑셀 파일 이름 */
    @NotNull
    @Size(max = 200)
    private String fileName;

    /** 서버에 보관한 원본 파일 이름(빈 값이면 올리는 중) */
    @NotNull
    @Size(max = 200)
    private String storedName;

    /** 파일 크기(바이트) */
    @NotNull
    private Long fileSize;

    /** 읽은 일시 */
    @NotNull
    private LocalDateTime importedAt;

    /** 표시 순서 */
    @NotNull
    private Integer sortNo;

}
