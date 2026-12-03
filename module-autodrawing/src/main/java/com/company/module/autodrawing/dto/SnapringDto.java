package com.company.module.autodrawing.dto;

import lombok.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** 자동도면 스냅링 요청/응답 DTO */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SnapringDto {

    @NotNull
    private Integer snapringSeq;
    @NotBlank @Size(max = 10)
    private String sectionCode;
    @NotNull
    private BigDecimal grooveDiameter;
    @NotNull
    private BigDecimal grooveWidth;
    private BigDecimal leftOffset;
    private BigDecimal rightOffset;

    public static SnapringDto from(com.company.module.autodrawing.entity.AutodrawingSnapring e) {
        return SnapringDto.builder()
                .snapringSeq(e.getSnapringSeq())
                .sectionCode(e.getSectionCode())
                .grooveDiameter(e.getGrooveDiameter())
                .grooveWidth(e.getGrooveWidth())
                .leftOffset(e.getLeftOffset())
                .rightOffset(e.getRightOffset())
                .build();
    }
}
