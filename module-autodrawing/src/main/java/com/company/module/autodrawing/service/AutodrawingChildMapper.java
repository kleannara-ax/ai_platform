package com.company.module.autodrawing.service;

import com.company.module.autodrawing.entity.AutodrawingAnnotation;
import com.company.module.autodrawing.entity.AutodrawingBearing;
import com.company.module.autodrawing.entity.AutodrawingChainGear;
import com.company.module.autodrawing.entity.AutodrawingChainGearBoss;
import com.company.module.autodrawing.entity.AutodrawingKeyway;
import com.company.module.autodrawing.entity.AutodrawingNote;
import com.company.module.autodrawing.entity.AutodrawingSection;
import com.company.module.autodrawing.entity.AutodrawingSnapring;
import com.company.module.autodrawing.entity.AutodrawingTap;
import com.company.module.autodrawing.entity.AutodrawingThroughHole;
import com.company.module.autodrawing.dto.AnnotationDto;
import com.company.module.autodrawing.dto.BearingDto;
import com.company.module.autodrawing.dto.ChainGearBossDto;
import com.company.module.autodrawing.dto.ChainGearDto;
import com.company.module.autodrawing.dto.KeywayDto;
import com.company.module.autodrawing.dto.NoteDto;
import com.company.module.autodrawing.dto.SectionDto;
import com.company.module.autodrawing.dto.SnapringDto;
import com.company.module.autodrawing.dto.TapDto;
import com.company.module.autodrawing.dto.ThroughHoleDto;
import org.springframework.stereotype.Component;

/**
 * 자식 테이블 DTO → Entity 변환 (Builder 사용, setter/BeanUtils 미사용)
 */
@Component
public class AutodrawingChildMapper {

    /** 축 구간 DTO → Entity */
    public AutodrawingSection toSection(Long projectId, SectionDto d, Long userId) {
        return AutodrawingSection.builder()
                .projectId(projectId)
                .sectionSeq(d.getSectionSeq())
                .sectionCode(d.getSectionCode())
                .sectionLength(d.getSectionLength())
                .diameter(d.getDiameter())
                .diameterEnd(d.getDiameterEnd())
                .profile(defaultIfBlank(d.getProfile(), "CYLINDER"))
                .chamferLeft(d.getChamferLeft())
                .chamferRight(d.getChamferRight())
                .diameterConf(d.getDiameterConf())
                .lengthConf(d.getLengthConf())
                .createdBy(userId)
                .build();
    }

    /** TAP DTO → Entity */
    public AutodrawingTap toTap(Long projectId, TapDto d, Long userId) {
        return AutodrawingTap.builder()
                .projectId(projectId)
                .side(d.getSide())
                .sectionCode(d.getSectionCode())
                .threadType(defaultIfBlank(d.getThreadType(), "coarse"))
                .threadDesignation(d.getThreadDesignation())
                .threadPitch(d.getThreadPitch())
                .tapDepth(d.getTapDepth())
                .counterboreYn(yn(d.getCounterbore()))
                .counterboreDiameter(d.getCounterboreDiameter())
                .counterboreDepth(d.getCounterboreDepth())
                .createdBy(userId)
                .build();
    }

    /** 키홈 DTO → Entity */
    public AutodrawingKeyway toKeyway(Long projectId, KeywayDto d, Long userId) {
        return AutodrawingKeyway.builder()
                .projectId(projectId)
                .keywaySeq(d.getKeywaySeq())
                .sectionCode(d.getSectionCode())
                .keywayLength(d.getKeywayLength())
                .leftOffset(d.getLeftOffset())
                .rightOffset(d.getRightOffset())
                .keyWidth(d.getKeyWidth())
                .keywayDepth(d.getKeywayDepth())
                .direction(defaultIfBlank(d.getDirection(), "side"))
                .shape(defaultIfBlank(d.getShape(), "obround"))
                .createdBy(userId)
                .build();
    }

    /** 스냅링 DTO → Entity */
    public AutodrawingSnapring toSnapring(Long projectId, SnapringDto d, Long userId) {
        return AutodrawingSnapring.builder()
                .projectId(projectId)
                .snapringSeq(d.getSnapringSeq())
                .sectionCode(d.getSectionCode())
                .grooveDiameter(d.getGrooveDiameter())
                .grooveWidth(d.getGrooveWidth())
                .leftOffset(d.getLeftOffset())
                .rightOffset(d.getRightOffset())
                .createdBy(userId)
                .build();
    }

    /** 베어링 DTO → Entity */
    public AutodrawingBearing toBearing(Long projectId, BearingDto d, Long userId) {
        return AutodrawingBearing.builder()
                .projectId(projectId)
                .bearingSeq(d.getBearingSeq())
                .sectionCode(d.getSectionCode())
                .designation(defaultIfBlank(d.getDesignation(), ""))
                .boreDiameter(d.getBoreDiameter())
                .outerDiameter(d.getOuterDiameter())
                .bearingWidth(d.getBearingWidth())
                .filletR(d.getFilletR())
                .leftOffset(d.getLeftOffset())
                .rightOffset(d.getRightOffset())
                .forcedFitYn(yn(d.getForcedFit()))
                .createdBy(userId)
                .build();
    }

    /** 관통홀 DTO → Entity */
    public AutodrawingThroughHole toThroughHole(Long projectId, ThroughHoleDto d, Long userId) {
        return AutodrawingThroughHole.builder()
                .projectId(projectId)
                .holeSeq(d.getHoleSeq())
                .sectionCode(d.getSectionCode())
                .diameter(d.getDiameter())
                .offsetFromLeft(d.getOffsetFromLeft())
                .createdBy(userId)
                .build();
    }

    /** 체인기어 DTO → Entity */
    public AutodrawingChainGear toChainGear(Long projectId, ChainGearDto d, Long userId) {
        return AutodrawingChainGear.builder()
                .projectId(projectId)
                .gearSeq(d.getGearSeq())
                .sectionCode(d.getSectionCode())
                .placement(d.getPlacement())
                .sectionLeft(d.getSectionLeft())
                .sectionRight(d.getSectionRight())
                .side(d.getSide())
                .chainSpec(d.getChainSpec())
                .teeth(d.getTeeth())
                .outerDiameter(d.getOuterDiameter())
                .boreDiameter(d.getBoreDiameter())
                .gearWidth(d.getGearWidth())
                .bossDirection(d.getBossDirection())
                .auxViewYn(yn(d.getAuxView()))
                .keyYn(yn(d.getKey()))
                .keyWidth(d.getKeyWidth())
                .keyHeight(d.getKeyHeight())
                .keyDepth(d.getKeyDepth())
                .createdBy(userId)
                .build();
    }

    /** 체인기어 보스 DTO → Entity */
    public AutodrawingChainGearBoss toChainGearBoss(Long chainGearId, ChainGearBossDto d, Long userId) {
        return AutodrawingChainGearBoss.builder()
                .chainGearId(chainGearId)
                .bossSeq(d.getBossSeq())
                .outerDiameter(d.getOuterDiameter())
                .thickness(d.getThickness())
                .filletYn(yn(d.getFillet()))
                .filletSide(d.getFilletSide())
                .filletValue(d.getFilletValue())
                .createdBy(userId)
                .build();
    }

    /** 노트(주기) DTO → Entity */
    public AutodrawingNote toNote(Long projectId, NoteDto d, Long userId) {
        return AutodrawingNote.builder()
                .projectId(projectId)
                .lineSeq(d.getLineSeq())
                .lineText(defaultIfBlank(d.getLineText(), ""))
                .createdBy(userId)
                .build();
    }

    /** 편집기 주석 DTO → Entity */
    public AutodrawingAnnotation toAnnotation(Long projectId, AnnotationDto d, Long userId) {
        return AutodrawingAnnotation.builder()
                .projectId(projectId)
                .annotationSeq(d.getAnnotationSeq())
                .annotationType(d.getAnnotationType())
                .posX(d.getPosX())
                .posY(d.getPosY())
                .color(d.getColor())
                .fontSize(d.getFontSize())
                .lockedYn(yn(d.getLocked()))
                .confidence(d.getConfidence())
                .datumLetter(d.getDatumLetter())
                .datumSide(d.getDatumSide())
                .extLineEndX(d.getExtLineEndX())
                .extLineEndY(d.getExtLineEndY())
                .narrowFaceYn(yn(d.getNarrowFace()))
                .symbolType(d.getSymbolType())
                .toleranceValue(d.getToleranceValue())
                .datumRef(d.getDatumRef())
                .leaderSide(d.getLeaderSide())
                .leaderX(d.getLeaderX())
                .leaderY(d.getLeaderY())
                .leaderElbowYn(yn(d.getLeaderElbow()))
                .datumEnabledYn(yn(d.getDatumEnabled()))
                .attachedDatumLetter(d.getAttachedDatumLetter())
                .stackSymbolType(d.getStackSymbolType())
                .stackValue(d.getStackValue())
                .stackDatum(d.getStackDatum())
                .sfGrade(d.getSfGrade())
                .sfValueType(d.getSfValueType())
                .sfValue(d.getSfValue())
                .sfTriangles(d.getSfTriangles())
                .sfRotation(d.getSfRotation())
                .createdBy(userId)
                .build();
    }

    private static String yn(Boolean value) {
        return Boolean.TRUE.equals(value) ? "Y" : "N";
    }

    private static String defaultIfBlank(String value, String defaultValue) {
        return (value == null || value.isBlank()) ? defaultValue : value;
    }
}
