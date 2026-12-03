package com.company.module.autodrawing.dto;

import lombok.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** 자동도면 키홈 요청/응답 DTO */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class KeywayDto {

    @NotNull
    private Integer keywaySeq;
    @NotBlank @Size(max = 10)
    private String sectionCode;
    @NotNull
    private BigDecimal keywayLength;
    private BigDecimal leftOffset;
    private BigDecimal rightOffset;
    @NotNull
    private BigDecimal keyWidth;
    @NotNull
    private BigDecimal keywayDepth;
    @Size(max = 10)
    private String direction;
    @Size(max = 20)
    private String shape;

    public static KeywayDto from(com.company.module.autodrawing.entity.AutodrawingKeyway e) {
        return KeywayDto.builder()
                .keywaySeq(e.getKeywaySeq())
                .sectionCode(e.getSectionCode())
                .keywayLength(e.getKeywayLength())
                .leftOffset(e.getLeftOffset())
                .rightOffset(e.getRightOffset())
                .keyWidth(e.getKeyWidth())
                .keywayDepth(e.getKeywayDepth())
                .direction(e.getDirection())
                .shape(e.getShape())
                .build();
    }
}
