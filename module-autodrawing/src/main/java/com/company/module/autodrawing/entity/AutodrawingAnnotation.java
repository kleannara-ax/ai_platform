package com.company.module.autodrawing.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * 자동도면 편집기 주석 (autodrawing_annotation)
 *
 * <p>상태 변경은 생성(Builder)과 소프트 삭제(delete)로만 한다.
 * 프로젝트 저장 시 기존 행은 소프트 삭제하고 새 입력값으로 다시 생성한다.</p>
 */
@Entity
@Table(name = "autodrawing_annotation")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AutodrawingAnnotation extends AutodrawingBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ANNOTATION_ID")
    private Long annotationId;

    @Column(name = "PROJECT_ID", nullable = false)
    private Long projectId;

    @Column(name = "ANNOTATION_SEQ", nullable = false)
    private Integer annotationSeq;

    @Column(name = "ANNOTATION_TYPE", nullable = false, length = 20)
    private String annotationType;

    @Column(name = "POS_X", nullable = false)
    private Double posX;

    @Column(name = "POS_Y", nullable = false)
    private Double posY;

    @Column(name = "COLOR", length = 20)
    private String color;

    @Column(name = "FONT_SIZE", precision = 5, scale = 1)
    private BigDecimal fontSize;

    @Column(name = "LOCKED_YN", nullable = false, length = 1, columnDefinition = "CHAR(1)")
    private String lockedYn;

    @Column(name = "CONFIDENCE", length = 20)
    private String confidence;

    @Column(name = "DATUM_LETTER", length = 5)
    private String datumLetter;

    @Column(name = "DATUM_SIDE", length = 10)
    private String datumSide;

    @Column(name = "EXT_LINE_END_X")
    private Double extLineEndX;

    @Column(name = "EXT_LINE_END_Y")
    private Double extLineEndY;

    @Column(name = "NARROW_FACE_YN", nullable = false, length = 1, columnDefinition = "CHAR(1)")
    private String narrowFaceYn;

    @Column(name = "SYMBOL_TYPE", length = 30)
    private String symbolType;

    @Column(name = "TOLERANCE_VALUE", length = 30)
    private String toleranceValue;

    @Column(name = "DATUM_REF", length = 5)
    private String datumRef;

    @Column(name = "LEADER_SIDE", length = 10)
    private String leaderSide;

    @Column(name = "LEADER_X")
    private Double leaderX;

    @Column(name = "LEADER_Y")
    private Double leaderY;

    @Column(name = "LEADER_ELBOW_YN", nullable = false, length = 1, columnDefinition = "CHAR(1)")
    private String leaderElbowYn;

    @Column(name = "DATUM_ENABLED_YN", nullable = false, length = 1, columnDefinition = "CHAR(1)")
    private String datumEnabledYn;

    @Column(name = "ATTACHED_DATUM_LETTER", length = 5)
    private String attachedDatumLetter;

    @Column(name = "STACK_SYMBOL_TYPE", length = 30)
    private String stackSymbolType;

    @Column(name = "STACK_VALUE", length = 30)
    private String stackValue;

    @Column(name = "STACK_DATUM", length = 5)
    private String stackDatum;

    @Column(name = "SF_GRADE", length = 20)
    private String sfGrade;

    @Column(name = "SF_VALUE_TYPE", length = 10)
    private String sfValueType;

    @Column(name = "SF_VALUE", length = 20)
    private String sfValue;

    @Column(name = "SF_TRIANGLES")
    private Integer sfTriangles;

    @Column(name = "SF_ROTATION")
    private Double sfRotation;

    @Builder
    private AutodrawingAnnotation(Long projectId, Integer annotationSeq, String annotationType, Double posX, Double posY, String color, BigDecimal fontSize, String lockedYn, String confidence, String datumLetter, String datumSide, Double extLineEndX, Double extLineEndY, String narrowFaceYn, String symbolType, String toleranceValue, String datumRef, String leaderSide, Double leaderX, Double leaderY, String leaderElbowYn, String datumEnabledYn, String attachedDatumLetter, String stackSymbolType, String stackValue, String stackDatum, String sfGrade, String sfValueType, String sfValue, Integer sfTriangles, Double sfRotation, Long createdBy) {
        this.projectId = projectId;
        this.annotationSeq = annotationSeq;
        this.annotationType = annotationType;
        this.posX = posX;
        this.posY = posY;
        this.color = color;
        this.fontSize = fontSize;
        this.lockedYn = lockedYn;
        this.confidence = confidence;
        this.datumLetter = datumLetter;
        this.datumSide = datumSide;
        this.extLineEndX = extLineEndX;
        this.extLineEndY = extLineEndY;
        this.narrowFaceYn = narrowFaceYn;
        this.symbolType = symbolType;
        this.toleranceValue = toleranceValue;
        this.datumRef = datumRef;
        this.leaderSide = leaderSide;
        this.leaderX = leaderX;
        this.leaderY = leaderY;
        this.leaderElbowYn = leaderElbowYn;
        this.datumEnabledYn = datumEnabledYn;
        this.attachedDatumLetter = attachedDatumLetter;
        this.stackSymbolType = stackSymbolType;
        this.stackValue = stackValue;
        this.stackDatum = stackDatum;
        this.sfGrade = sfGrade;
        this.sfValueType = sfValueType;
        this.sfValue = sfValue;
        this.sfTriangles = sfTriangles;
        this.sfRotation = sfRotation;
        markCreatedBy(createdBy);
    }
}
