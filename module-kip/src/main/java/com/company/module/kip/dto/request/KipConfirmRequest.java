package com.company.module.kip.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

/**
 * 변경 요청 확정 요청.
 * designVersion 은 화면이 계산에 쓴 확정 설계의 판 번호다. 서버 값과 다르면 그 사이 다른 요청이 확정된 것이므로 확정하지 않는다.
 */
@Getter
@Setter
public class KipConfirmRequest {

    @NotNull
    @Valid
    private KipChangeRequestSaveRequest request;

    @NotNull
    private Long designVersion;

    @NotNull
    @Valid
    private KipDesignSaveRequest design;
}
