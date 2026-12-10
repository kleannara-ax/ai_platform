package com.company.module.kip.dto.response;

import lombok.Builder;
import lombok.Getter;

import java.util.List;

/** 확정 설계 (인허가 기준과 달라진 부분) */
@Getter
@Builder
public class KipDesignResponse {

    private List<KipDesignPipeAmountResponse> amounts;
    private List<KipDesignPipeResponse> pipes;
    private List<KipDesignEquipmentResponse> equipment;
    private List<KipDesignEquipmentEditResponse> edits;
}
