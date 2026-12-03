package com.company.module.autodrawing.dto;

import lombok.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** 자동도면 편집기 주석 요청/응답 DTO */
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AnnotationDto {

    @NotNull
    private Integer annotationSeq;
    @NotBlank @Size(max = 20)
    private String annotationType;
    @NotNull
    private Double posX;
    @NotNull
    private Double posY;
    @Size(max = 20)
    private String color;
    private BigDecimal fontSize;
    private Boolean locked;
    @Size(max = 20)
    private String confidence;
    @Size(max = 5)
    private String datumLetter;
    @Size(max = 10)
    private String datumSide;
    private Double extLineEndX;
    private Double extLineEndY;
    private Boolean narrowFace;
    @Size(max = 30)
    private String symbolType;
    @Size(max = 30)
    private String toleranceValue;
    @Size(max = 5)
    private String datumRef;
    @Size(max = 10)
    private String leaderSide;
    private Double leaderX;
    private Double leaderY;
    private Boolean leaderElbow;
    private Boolean datumEnabled;
    @Size(max = 5)
    private String attachedDatumLetter;
    @Size(max = 30)
    private String stackSymbolType;
    @Size(max = 30)
    private String stackValue;
    @Size(max = 5)
    private String stackDatum;
    @Size(max = 20)
    private String sfGrade;
    @Size(max = 10)
    private String sfValueType;
    @Size(max = 20)
    private String sfValue;
    private Integer sfTriangles;
    private Double sfRotation;

    public static AnnotationDto from(com.company.module.autodrawing.entity.AutodrawingAnnotation e) {
        return AnnotationDto.builder()
                .annotationSeq(e.getAnnotationSeq())
                .annotationType(e.getAnnotationType())
                .posX(e.getPosX())
                .posY(e.getPosY())
                .color(e.getColor())
                .fontSize(e.getFontSize())
                .locked("Y".equals(e.getLockedYn()))
                .confidence(e.getConfidence())
                .datumLetter(e.getDatumLetter())
                .datumSide(e.getDatumSide())
                .extLineEndX(e.getExtLineEndX())
                .extLineEndY(e.getExtLineEndY())
                .narrowFace("Y".equals(e.getNarrowFaceYn()))
                .symbolType(e.getSymbolType())
                .toleranceValue(e.getToleranceValue())
                .datumRef(e.getDatumRef())
                .leaderSide(e.getLeaderSide())
                .leaderX(e.getLeaderX())
                .leaderY(e.getLeaderY())
                .leaderElbow("Y".equals(e.getLeaderElbowYn()))
                .datumEnabled("Y".equals(e.getDatumEnabledYn()))
                .attachedDatumLetter(e.getAttachedDatumLetter())
                .stackSymbolType(e.getStackSymbolType())
                .stackValue(e.getStackValue())
                .stackDatum(e.getStackDatum())
                .sfGrade(e.getSfGrade())
                .sfValueType(e.getSfValueType())
                .sfValue(e.getSfValue())
                .sfTriangles(e.getSfTriangles())
                .sfRotation(e.getSfRotation())
                .build();
    }
}
