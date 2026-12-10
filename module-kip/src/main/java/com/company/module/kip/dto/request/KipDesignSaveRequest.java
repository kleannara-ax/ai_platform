package com.company.module.kip.dto.request;

import jakarta.validation.Valid;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

/** 확정 설계 전체 (인허가 기준과 달라진 부분) */
@Getter
@Setter
public class KipDesignSaveRequest {

    @Valid
    private List<KipDesignPipeAmountItem> amounts;

    @Valid
    private List<KipDesignPipeSaveRequest> pipes;

    @Valid
    private List<KipDesignEquipmentSaveRequest> equipment;

    @Valid
    private List<KipDesignEquipmentEditItem> edits;
}
