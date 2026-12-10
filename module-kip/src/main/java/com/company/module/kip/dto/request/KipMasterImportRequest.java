package com.company.module.kip.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

/** 설비 마스터 엑셀 불러오기 요청 (마스터 전체를 교체한다) */
@Getter
@Setter
public class KipMasterImportRequest {

    /** 엑셀 파일 이름 */
    @NotBlank
    @Size(max = 200)
    private String fileName;

    /** 시트 이름 */
    @NotBlank
    @Size(max = 100)
    private String sheetName;

    /** 설비 목록 (엑셀 행 순서) */
    @NotNull
    @Valid
    private List<KipMasterEquipmentItem> rows;
}
