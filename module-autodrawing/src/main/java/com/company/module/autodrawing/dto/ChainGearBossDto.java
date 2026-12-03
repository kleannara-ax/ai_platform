package com.company.module.autodrawing.dto;

import lombok.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** 자동도면 체인기어 보스 요청/응답 DTO */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChainGearBossDto {

    @NotNull
    private Integer bossSeq;
    @NotNull
    private BigDecimal outerDiameter;
    @NotNull
    private BigDecimal thickness;
    private Boolean fillet;
    @Size(max = 10)
    private String filletSide;
    private BigDecimal filletValue;

    public static ChainGearBossDto from(com.company.module.autodrawing.entity.AutodrawingChainGearBoss e) {
        return ChainGearBossDto.builder()
                .bossSeq(e.getBossSeq())
                .outerDiameter(e.getOuterDiameter())
                .thickness(e.getThickness())
                .fillet("Y".equals(e.getFilletYn()))
                .filletSide(e.getFilletSide())
                .filletValue(e.getFilletValue())
                .build();
    }
}
