package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;


/** 공정도 설비 블록 — 저장 요청 항목 */
@Getter
@Setter
public class KipSheetBlockItem {

    /** 인허가 관리번호 */
    @NotNull
    @Size(max = 30)
    private String permitNo;

    /** 구역 */
    @NotNull
    @Size(max = 10)
    private String zone;

    /** 셀 위치 */
    @NotNull
    @Size(max = 10)
    private String cellRef;

    /** 취소선(삭제 표시) 여부 */
    @NotNull
    @Size(max = 1)
    private String strikeYn;

    /** 채우기 색 */
    @Size(max = 7)
    private String fillColor;

    /** 덧붙인 말 */
    @Size(max = 100)
    private String note;

}
