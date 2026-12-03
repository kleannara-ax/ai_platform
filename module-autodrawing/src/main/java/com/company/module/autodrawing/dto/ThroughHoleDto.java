package com.company.module.autodrawing.dto;

import lombok.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** 자동도면 관통홀 요청/응답 DTO */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ThroughHoleDto {

    @NotNull
    private Integer holeSeq;
    @NotBlank @Size(max = 10)
    private String sectionCode;
    @NotNull
    private BigDecimal diameter;
    private BigDecimal offsetFromLeft;

    public static ThroughHoleDto from(com.company.module.autodrawing.entity.AutodrawingThroughHole e) {
        return ThroughHoleDto.builder()
                .holeSeq(e.getHoleSeq())
                .sectionCode(e.getSectionCode())
                .diameter(e.getDiameter())
                .offsetFromLeft(e.getOffsetFromLeft())
                .build();
    }
}
