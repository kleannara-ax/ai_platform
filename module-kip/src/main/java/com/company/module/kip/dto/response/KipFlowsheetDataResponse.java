package com.company.module.kip.dto.response;

import lombok.Builder;
import lombok.Getter;

import java.util.List;

/** 공정도 원본 전체 (배치 제외). 자식은 부모 ID 로 화면에서 묶는다. */
@Getter
@Builder
public class KipFlowsheetDataResponse {

    private String flowsheetVersion;
    private List<KipFlowsheetFileResponse> files;
    private List<KipFlowsheetSheetResponse> sheets;
    private List<KipSheetBlockResponse> blocks;
    private List<KipSheetBlockLineResponse> blockLines;
    private List<KipSheetBlockPermitResponse> blockPermits;
    private List<KipSheetFlowResponse> flows;
    private List<KipSheetFlowOtherResponse> flowOthers;
    private List<KipSheetDashedResponse> dashed;
    /** 엑셀에서 숨긴 행(높이 0). 화면은 이 행에 적힌 설비·유량을 쓰지 않는다. */
    private List<KipSheetRowResponse> hiddenRows;
}
