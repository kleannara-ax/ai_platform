package com.company.module.autodrawing.dto;

import com.company.module.autodrawing.entity.AutodrawingProject;
import lombok.Builder;
import lombok.Getter;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/**
 * 자동도면 프로젝트 응답 (기본정보 + 자식 테이블 입력값)
 */
@Getter
@Builder
public class ProjectResponse {

    private String projectUuid;
    private String teamId;
    private String projectName;
    private String drawingType;
    private String shaftType;
    private BigDecimal hollowOuterDiameter;
    private BigDecimal hollowBoreDiameter;
    private BigDecimal totalLength;
    private String partName;
    private String partNo;
    private String material;
    private String paperSize;
    private String drawingScale;
    private String projectionMethod;
    private String unit;
    private String quantity;
    private String remarks;
    private String surfaceFinish;
    private BigDecimal noteFontSize;
    private boolean legacyMigrated;
    private LocalDateTime createdAt;
    private Long createdBy;
    private LocalDateTime updatedAt;
    private Long updatedBy;

    private List<SectionDto> sections;
    private List<TapDto> taps;
    private List<KeywayDto> keyways;
    private List<SnapringDto> snaprings;
    private List<BearingDto> bearings;
    private List<ThroughHoleDto> throughHoles;
    private List<ChainGearDto> chainGears;
    private List<NoteDto> notes;
    private List<AnnotationDto> annotations;

    public static ProjectResponse from(AutodrawingProject p, ProjectChildren c) {
        return ProjectResponse.builder()
                .projectUuid(p.getProjectUuid())
                .teamId(p.getTeamId())
                .projectName(p.getProjectName())
                .drawingType(p.getDrawingType())
                .shaftType(p.getShaftType())
                .hollowOuterDiameter(p.getHollowOuterDiameter())
                .hollowBoreDiameter(p.getHollowBoreDiameter())
                .totalLength(p.getTotalLength())
                .partName(p.getPartName())
                .partNo(p.getPartNo())
                .material(p.getMaterial())
                .paperSize(p.getPaperSize())
                .drawingScale(p.getDrawingScale())
                .projectionMethod(p.getProjectionMethod())
                .unit(p.getUnit())
                .quantity(p.getQuantity())
                .remarks(p.getRemarks())
                .surfaceFinish(p.getSurfaceFinish())
                .noteFontSize(p.getNoteFontSize())
                .legacyMigrated(p.isLegacyMigrated())
                .createdAt(p.getCreatedAt())
                .createdBy(p.getCreatedBy())
                .updatedAt(p.getUpdatedAt())
                .updatedBy(p.getUpdatedBy())
                .sections(c.sections())
                .taps(c.taps())
                .keyways(c.keyways())
                .snaprings(c.snaprings())
                .bearings(c.bearings())
                .throughHoles(c.throughHoles())
                .chainGears(c.chainGears())
                .notes(c.notes())
                .annotations(c.annotations())
                .build();
    }

    /** 자식 테이블 DTO 묶음 (서비스에서 일괄 조회 후 전달) */
    public record ProjectChildren(List<SectionDto> sections, List<TapDto> taps, List<KeywayDto> keyways,
                                  List<SnapringDto> snaprings, List<BearingDto> bearings,
                                  List<ThroughHoleDto> throughHoles, List<ChainGearDto> chainGears,
                                  List<NoteDto> notes, List<AnnotationDto> annotations) {
    }
}
