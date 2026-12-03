package com.company.module.autodrawing.dto;

import lombok.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** 자동도면 TAP 요청/응답 DTO */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TapDto {

    @NotBlank @Size(max = 10)
    private String side;
    @NotBlank @Size(max = 10)
    private String sectionCode;
    @Size(max = 10)
    private String threadType;
    @NotBlank @Size(max = 20)
    private String threadDesignation;
    @NotNull
    private BigDecimal threadPitch;
    private BigDecimal tapDepth;
    private Boolean counterbore;
    private BigDecimal counterboreDiameter;
    private BigDecimal counterboreDepth;

    public static TapDto from(com.company.module.autodrawing.entity.AutodrawingTap e) {
        return TapDto.builder()
                .side(e.getSide())
                .sectionCode(e.getSectionCode())
                .threadType(e.getThreadType())
                .threadDesignation(e.getThreadDesignation())
                .threadPitch(e.getThreadPitch())
                .tapDepth(e.getTapDepth())
                .counterbore("Y".equals(e.getCounterboreYn()))
                .counterboreDiameter(e.getCounterboreDiameter())
                .counterboreDepth(e.getCounterboreDepth())
                .build();
    }
}
