package com.company.module.autodrawing.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * 자동도면 프로젝트 (도면 기본정보) — autodrawing_project
 */
@Entity
@Table(name = "autodrawing_project")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AutodrawingProject extends AutodrawingBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "PROJECT_ID")
    private Long projectId;

    @Column(name = "PROJECT_UUID", nullable = false, length = 100, updatable = false)
    private String projectUuid;

    @Column(name = "TEAM_ID", nullable = false, length = 50, updatable = false)
    private String teamId;

    @Column(name = "PROJECT_NAME", nullable = false, length = 200)
    private String projectName;

    @Column(name = "DRAWING_TYPE", nullable = false, length = 30)
    private String drawingType;

    @Column(name = "SHAFT_TYPE", nullable = false, length = 20)
    private String shaftType;

    @Column(name = "HOLLOW_OUTER_DIAMETER", precision = 10, scale = 2)
    private BigDecimal hollowOuterDiameter;

    @Column(name = "HOLLOW_BORE_DIAMETER", precision = 10, scale = 2)
    private BigDecimal hollowBoreDiameter;

    @Column(name = "TOTAL_LENGTH", precision = 10, scale = 2)
    private BigDecimal totalLength;

    @Column(name = "PART_NAME", length = 200)
    private String partName;

    @Column(name = "PART_NO", length = 100)
    private String partNo;

    @Column(name = "MATERIAL", length = 100)
    private String material;

    @Column(name = "PAPER_SIZE", nullable = false, length = 10)
    private String paperSize;

    @Column(name = "DRAWING_SCALE", nullable = false, length = 20)
    private String drawingScale;

    @Column(name = "PROJECTION_METHOD", nullable = false, length = 20)
    private String projectionMethod;

    @Column(name = "UNIT", nullable = false, length = 10)
    private String unit;

    @Column(name = "QUANTITY", length = 50)
    private String quantity;

    @Column(name = "REMARKS", length = 500)
    private String remarks;

    @Column(name = "SURFACE_FINISH", length = 100)
    private String surfaceFinish;

    @Column(name = "NOTE_FONT_SIZE", precision = 5, scale = 1)
    private BigDecimal noteFontSize;

    @Column(name = "LEGACY_MIGRATED_YN", nullable = false, length = 1, columnDefinition = "CHAR(1)")
    private String legacyMigratedYn;

    @Builder
    private AutodrawingProject(String projectUuid, String teamId, String projectName, String drawingType,
                               String shaftType, BigDecimal hollowOuterDiameter, BigDecimal hollowBoreDiameter,
                               BigDecimal totalLength, String partName, String partNo, String material,
                               String paperSize, String drawingScale, String projectionMethod, String unit,
                               String quantity, String remarks, String surfaceFinish, BigDecimal noteFontSize,
                               Long createdBy) {
        this.projectUuid = projectUuid;
        this.teamId = teamId;
        this.projectName = projectName;
        this.drawingType = drawingType;
        this.shaftType = shaftType;
        this.hollowOuterDiameter = hollowOuterDiameter;
        this.hollowBoreDiameter = hollowBoreDiameter;
        this.totalLength = totalLength;
        this.partName = partName;
        this.partNo = partNo;
        this.material = material;
        this.paperSize = paperSize;
        this.drawingScale = drawingScale;
        this.projectionMethod = projectionMethod;
        this.unit = unit;
        this.quantity = quantity;
        this.remarks = remarks;
        this.surfaceFinish = surfaceFinish;
        this.noteFontSize = noteFontSize;
        this.legacyMigratedYn = "N";
        markCreatedBy(createdBy);
    }

    /**
     * 화면에서 다시 저장한 값으로 기본정보를 덮어쓴다.
     * (draft 는 같은 엔티티 타입으로 만든 임시 객체 — UUID/팀/이전 여부는 바꾸지 않는다)
     */
    public void overwriteWith(AutodrawingProject draft, Long userId) {
        this.projectName = draft.projectName;
        this.drawingType = draft.drawingType;
        this.shaftType = draft.shaftType;
        this.hollowOuterDiameter = draft.hollowOuterDiameter;
        this.hollowBoreDiameter = draft.hollowBoreDiameter;
        this.totalLength = draft.totalLength;
        this.partName = draft.partName;
        this.partNo = draft.partNo;
        this.material = draft.material;
        this.paperSize = draft.paperSize;
        this.drawingScale = draft.drawingScale;
        this.projectionMethod = draft.projectionMethod;
        this.unit = draft.unit;
        this.quantity = draft.quantity;
        this.remarks = draft.remarks;
        this.surfaceFinish = draft.surfaceFinish;
        this.noteFontSize = draft.noteFontSize;
        markUpdated(userId);
    }

    public boolean isLegacyMigrated() {
        return "Y".equals(this.legacyMigratedYn);
    }
}
