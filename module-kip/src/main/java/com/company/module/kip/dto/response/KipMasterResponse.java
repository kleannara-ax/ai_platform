package com.company.module.kip.dto.response;

import lombok.Builder;
import lombok.Getter;

import java.util.List;

/** 설비 마스터 전체 */
@Getter
@Builder
public class KipMasterResponse {

    /** 불러온 엑셀 정보 (아직 불러온 적이 없으면 없음) */
    private KipMasterImportResponse source;

    private List<KipMasterEquipmentResponse> rows;
}
