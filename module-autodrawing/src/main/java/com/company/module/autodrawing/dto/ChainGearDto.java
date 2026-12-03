package com.company.module.autodrawing.dto;

import lombok.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import jakarta.validation.Valid;
import java.util.List;
import java.math.BigDecimal;

/** 자동도면 체인기어 요청/응답 DTO */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ChainGearDto {

    @NotNull
    private Integer gearSeq;
    @NotBlank @Size(max = 10)
    private String sectionCode;
    @Size(max = 20)
    private String placement;
    @Size(max = 10)
    private String sectionLeft;
    @Size(max = 10)
    private String sectionRight;
    @Size(max = 10)
    private String side;
    @NotBlank @Size(max = 20)
    private String chainSpec;
    @NotNull
    private Integer teeth;
    @NotNull
    private BigDecimal outerDiameter;
    @NotNull
    private BigDecimal boreDiameter;
    @NotNull
    private BigDecimal gearWidth;
    @Size(max = 20)
    private String bossDirection;
    private Boolean auxView;
    private Boolean key;
    private BigDecimal keyWidth;
    private BigDecimal keyHeight;
    private BigDecimal keyDepth;
    @Valid
    private List<ChainGearBossDto> bosses;

    public static ChainGearDto from(com.company.module.autodrawing.entity.AutodrawingChainGear e, List<ChainGearBossDto> bosses) {
        return ChainGearDto.builder()
                .gearSeq(e.getGearSeq())
                .sectionCode(e.getSectionCode())
                .placement(e.getPlacement())
                .sectionLeft(e.getSectionLeft())
                .sectionRight(e.getSectionRight())
                .side(e.getSide())
                .chainSpec(e.getChainSpec())
                .teeth(e.getTeeth())
                .outerDiameter(e.getOuterDiameter())
                .boreDiameter(e.getBoreDiameter())
                .gearWidth(e.getGearWidth())
                .bossDirection(e.getBossDirection())
                .auxView("Y".equals(e.getAuxViewYn()))
                .key("Y".equals(e.getKeyYn()))
                .keyWidth(e.getKeyWidth())
                .keyHeight(e.getKeyHeight())
                .keyDepth(e.getKeyDepth())
                .bosses(bosses)
                .build();
    }
}
