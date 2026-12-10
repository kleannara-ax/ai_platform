package com.company.module.kip.dto.request;

import jakarta.validation.Valid;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

/** 신규 배관 저장 요청 (대체하는 기존 배관 포함) */
@Getter
@Setter
public class KipRequestPipeSaveRequest extends KipRequestPipeItem {

    @Valid
    private List<KipRequestPipeReplaceItem> replaces;
}
