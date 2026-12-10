package com.company.module.kip.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

/**
 * 확정된 변경 요청 삭제 요청.
 * design 은 이 요청을 뺀 나머지 확정 요청만으로 화면이 다시 만든 확정 설계다.
 * designVersion 이 서버 값과 다르면 그 사이 확정 설계가 바뀐 것이므로 삭제하지 않는다.
 */
@Getter
@Setter
public class KipConfirmedDeleteRequest {

    @NotNull
    private Long designVersion;

    @NotNull
    @Valid
    private KipDesignSaveRequest design;
}
