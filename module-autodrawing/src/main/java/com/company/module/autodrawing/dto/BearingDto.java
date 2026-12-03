package com.company.module.autodrawing.dto;

import lombok.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** 자동도면 베어링 요청/응답 DTO */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class BearingDto {

    @NotNull
    private Integer bearingSeq;
    @NotBlank @Size(max = 10)
    private String sectionCode;
    @Size(max = 20)
    private String designation;
    @NotNull
    private BigDecimal boreDiameter;
    @NotNull
    private BigDecimal outerDiameter;
    @NotNull
    private BigDecimal bearingWidth;
    private BigDecimal filletR;
    private BigDecimal leftOffset;
    private BigDecimal rightOffset;
    private Boolean forcedFit;

    public static BearingDto from(com.company.module.autodrawing.entity.AutodrawingBearing e) {
        return BearingDto.builder()
                .bearingSeq(e.getBearingSeq())
                .sectionCode(e.getSectionCode())
                .designation(e.getDesignation())
                .boreDiameter(e.getBoreDiameter())
                .outerDiameter(e.getOuterDiameter())
                .bearingWidth(e.getBearingWidth())
                .filletR(e.getFilletR())
                .leftOffset(e.getLeftOffset())
                .rightOffset(e.getRightOffset())
                .forcedFit("Y".equals(e.getForcedFitYn()))
                .build();
    }
}
