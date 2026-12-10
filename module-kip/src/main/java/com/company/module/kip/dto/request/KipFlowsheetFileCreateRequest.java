package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

/** 공정도 엑셀 올리기 시작 요청 */
@Getter
@Setter
public class KipFlowsheetFileCreateRequest {

    /** 엑셀 파일 이름 */
    @NotBlank
    @Size(max = 200)
    private String fileName;

    /** 숨김 시트 이름 (내용은 읽지 않고 이름만 남긴다) */
    private List<@Size(max = 100) String> hiddenSheets;
}
