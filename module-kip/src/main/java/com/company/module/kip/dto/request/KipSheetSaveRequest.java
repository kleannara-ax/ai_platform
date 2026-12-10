package com.company.module.kip.dto.request;

import jakarta.validation.Valid;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

/** 공정도 시트 한 장 저장 요청 (해석 결과 + 배치) */
@Getter
@Setter
public class KipSheetSaveRequest extends KipFlowsheetSheetItem {

    @Valid
    private List<KipSheetBlockSaveRequest> blocks;

    @Valid
    private List<KipSheetFlowSaveRequest> flows;

    @Valid
    private List<KipSheetDashedItem> dashed;

    @Valid
    private List<KipSheetColItem> cols;

    @Valid
    private List<KipSheetRowItem> rows;

    @Valid
    private List<KipSheetStyleItem> styles;

    @Valid
    private List<KipSheetCellRunItem> cellRuns;

    @Valid
    private List<KipSheetTextItem> texts;

    @Valid
    private List<KipSheetConnectorItem> connectors;

    @Valid
    private List<KipSheetRefBoxItem> refBoxes;
}
