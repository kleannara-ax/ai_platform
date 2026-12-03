package com.company.module.autodrawing.dto;

import lombok.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** 자동도면 축 구간 요청/응답 DTO */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SectionDto {

    @NotNull
    private Integer sectionSeq;
    @NotBlank @Size(max = 10)
    private String sectionCode;
    @NotNull
    private BigDecimal sectionLength;
    private BigDecimal diameter;
    private BigDecimal diameterEnd;
    @Size(max = 20)
    private String profile;
    private BigDecimal chamferLeft;
    private BigDecimal chamferRight;
    @Size(max = 20)
    private String diameterConf;
    @Size(max = 20)
    private String lengthConf;

    public static SectionDto from(com.company.module.autodrawing.entity.AutodrawingSection e) {
        return SectionDto.builder()
                .sectionSeq(e.getSectionSeq())
                .sectionCode(e.getSectionCode())
                .sectionLength(e.getSectionLength())
                .diameter(e.getDiameter())
                .diameterEnd(e.getDiameterEnd())
                .profile(e.getProfile())
                .chamferLeft(e.getChamferLeft())
                .chamferRight(e.getChamferRight())
                .diameterConf(e.getDiameterConf())
                .lengthConf(e.getLengthConf())
                .build();
    }
}
