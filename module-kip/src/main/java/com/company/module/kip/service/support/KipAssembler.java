package com.company.module.kip.service.support;

import com.company.module.kip.dto.request.KipChangeRequestItem;
import com.company.module.kip.dto.request.KipDesignEquipmentEditItem;
import com.company.module.kip.dto.request.KipDesignEquipmentItem;
import com.company.module.kip.dto.request.KipDesignPipeAmountItem;
import com.company.module.kip.dto.request.KipDesignPipeItem;
import com.company.module.kip.dto.request.KipFlowsheetFileItem;
import com.company.module.kip.dto.request.KipFlowsheetSheetItem;
import com.company.module.kip.dto.request.KipMasterEquipmentItem;
import com.company.module.kip.dto.request.KipMasterImportItem;
import com.company.module.kip.dto.request.KipRequestEquipmentItem;
import com.company.module.kip.dto.request.KipRequestEquipmentSettingItem;
import com.company.module.kip.dto.request.KipRequestPipeItem;
import com.company.module.kip.dto.request.KipRequestPipeReplaceItem;
import com.company.module.kip.dto.request.KipRequestPipeSettingItem;
import com.company.module.kip.dto.request.KipRequestResultCheckItem;
import com.company.module.kip.dto.request.KipRequestResultRowItem;
import com.company.module.kip.dto.request.KipSheetBlockItem;
import com.company.module.kip.dto.request.KipSheetBlockLineItem;
import com.company.module.kip.dto.request.KipSheetBlockPermitItem;
import com.company.module.kip.dto.request.KipSheetCellRunItem;
import com.company.module.kip.dto.request.KipSheetColItem;
import com.company.module.kip.dto.request.KipSheetConnectorItem;
import com.company.module.kip.dto.request.KipSheetDashedItem;
import com.company.module.kip.dto.request.KipSheetFlowItem;
import com.company.module.kip.dto.request.KipSheetFlowOtherItem;
import com.company.module.kip.dto.request.KipSheetRefBoxItem;
import com.company.module.kip.dto.request.KipSheetRowItem;
import com.company.module.kip.dto.request.KipSheetStyleItem;
import com.company.module.kip.dto.request.KipSheetTextItem;
import com.company.module.kip.entity.KipChangeRequest;
import com.company.module.kip.entity.KipDesignEquipment;
import com.company.module.kip.entity.KipDesignEquipmentEdit;
import com.company.module.kip.entity.KipDesignPipe;
import com.company.module.kip.entity.KipDesignPipeAmount;
import com.company.module.kip.entity.KipFlowsheetFile;
import com.company.module.kip.entity.KipFlowsheetSheet;
import com.company.module.kip.entity.KipMasterEquipment;
import com.company.module.kip.entity.KipMasterImport;
import com.company.module.kip.entity.KipRequestEquipment;
import com.company.module.kip.entity.KipRequestEquipmentSetting;
import com.company.module.kip.entity.KipRequestPipe;
import com.company.module.kip.entity.KipRequestPipeReplace;
import com.company.module.kip.entity.KipRequestPipeSetting;
import com.company.module.kip.entity.KipRequestResultCheck;
import com.company.module.kip.entity.KipRequestResultRow;
import com.company.module.kip.entity.KipSheetBlock;
import com.company.module.kip.entity.KipSheetBlockLine;
import com.company.module.kip.entity.KipSheetBlockPermit;
import com.company.module.kip.entity.KipSheetCellRun;
import com.company.module.kip.entity.KipSheetCol;
import com.company.module.kip.entity.KipSheetConnector;
import com.company.module.kip.entity.KipSheetDashed;
import com.company.module.kip.entity.KipSheetFlow;
import com.company.module.kip.entity.KipSheetFlowOther;
import com.company.module.kip.entity.KipSheetRefBox;
import com.company.module.kip.entity.KipSheetRow;
import com.company.module.kip.entity.KipSheetStyle;
import com.company.module.kip.entity.KipSheetText;

/**
 * 저장 요청 항목 → Entity 변환.
 * Entity 에는 Setter 가 없으므로 생성은 Builder, 수정은 update() 로만 한다.
 */
public final class KipAssembler {

    private KipAssembler() {
    }

    public static KipFlowsheetFile toKipFlowsheetFile(KipFlowsheetFileItem r, String user) {
        return KipFlowsheetFile.builder()
                .fileName(r.getFileName())
                .storedName(r.getStoredName())
                .fileSize(r.getFileSize())
                .importedAt(r.getImportedAt())
                .sortNo(r.getSortNo())
                .createdBy(user)
                .build();
    }

    public static void apply(KipFlowsheetFile e, KipFlowsheetFileItem r, String user) {
        e.update(r.getFileName(), r.getStoredName(), r.getFileSize(), r.getImportedAt(), r.getSortNo(), user);
    }

    public static KipFlowsheetSheet toKipFlowsheetSheet(KipFlowsheetSheetItem r, Long fileId, String user) {
        return KipFlowsheetSheet.builder()
                .fileId(fileId)
                .sheetName(r.getSheetName())
                .sortNo(r.getSortNo())
                .hiddenYn(r.getHiddenYn())
                .formatType(r.getFormatType())
                .headerRow(r.getHeaderRow())
                .emitCol(r.getEmitCol())
                .preventCol(r.getPreventCol())
                .finalCol(r.getFinalCol())
                .cellCount(r.getCellCount())
                .refCount(r.getRefCount())
                .arrowCount(r.getArrowCount())
                .closedBoxCount(r.getClosedBoxCount())
                .defaultRowHeight(r.getDefaultRowHeight())
                .maxCol(r.getMaxCol())
                .maxRow(r.getMaxRow())
                .printColFrom(r.getPrintColFrom())
                .printRowFrom(r.getPrintRowFrom())
                .printColTo(r.getPrintColTo())
                .printRowTo(r.getPrintRowTo())
                .createdBy(user)
                .build();
    }

    public static void apply(KipFlowsheetSheet e, KipFlowsheetSheetItem r, String user) {
        e.update(r.getSheetName(), r.getSortNo(), r.getHiddenYn(), r.getFormatType(), r.getHeaderRow(), r.getEmitCol(), r.getPreventCol(), r.getFinalCol(), r.getCellCount(), r.getRefCount(), r.getArrowCount(), r.getClosedBoxCount(), r.getDefaultRowHeight(), r.getMaxCol(), r.getMaxRow(), r.getPrintColFrom(), r.getPrintRowFrom(), r.getPrintColTo(), r.getPrintRowTo(), user);
    }

    public static KipSheetBlock toKipSheetBlock(KipSheetBlockItem r, Long sheetId, String user) {
        return KipSheetBlock.builder()
                .sheetId(sheetId)
                .permitNo(r.getPermitNo())
                .zone(r.getZone())
                .cellRef(r.getCellRef())
                .strikeYn(r.getStrikeYn())
                .fillColor(r.getFillColor())
                .note(r.getNote())
                .createdBy(user)
                .build();
    }

    public static void apply(KipSheetBlock e, KipSheetBlockItem r, String user) {
        e.update(r.getPermitNo(), r.getZone(), r.getCellRef(), r.getStrikeYn(), r.getFillColor(), r.getNote(), user);
    }

    public static KipSheetBlockLine toKipSheetBlockLine(KipSheetBlockLineItem r, Long blockId, String user) {
        return KipSheetBlockLine.builder()
                .blockId(blockId)
                .lineNo(r.getLineNo())
                .lineText(r.getLineText())
                .createdBy(user)
                .build();
    }

    public static void apply(KipSheetBlockLine e, KipSheetBlockLineItem r, String user) {
        e.update(r.getLineNo(), r.getLineText(), user);
    }

    public static KipSheetBlockPermit toKipSheetBlockPermit(KipSheetBlockPermitItem r, Long blockId, String user) {
        return KipSheetBlockPermit.builder()
                .blockId(blockId)
                .seqNo(r.getSeqNo())
                .permitNo(r.getPermitNo())
                .createdBy(user)
                .build();
    }

    public static void apply(KipSheetBlockPermit e, KipSheetBlockPermitItem r, String user) {
        e.update(r.getSeqNo(), r.getPermitNo(), user);
    }

    public static KipSheetFlow toKipSheetFlow(KipSheetFlowItem r, Long sheetId, String user) {
        return KipSheetFlow.builder()
                .sheetId(sheetId)
                .cellRef(r.getCellRef())
                .flowText(r.getFlowText())
                .material(r.getMaterial())
                .amount(r.getAmount())
                .unit(r.getUnit())
                .remark(r.getRemark())
                .dir(r.getDir())
                .method(r.getMethod())
                .ownerPermitNo(r.getOwnerPermitNo())
                .ownerCellRef(r.getOwnerCellRef())
                .standbyYn(r.getStandbyYn())
                .strikeYn(r.getStrikeYn())
                .fontColor(r.getFontColor())
                .closedYn(r.getClosedYn())
                .duplicateYn(r.getDuplicateYn())
                .inStream(r.getInStream())
                .joinsYn(r.getJoinsYn())
                .passingYn(r.getPassingYn())
                .upwardYn(r.getUpwardYn())
                .otherYn(r.getOtherYn())
                .otherCode(r.getOtherCode())
                .otherName(r.getOtherName())
                .otherLabel(r.getOtherLabel())
                .otherStrikeYn(r.getOtherStrikeYn())
                .createdBy(user)
                .build();
    }

    public static void apply(KipSheetFlow e, KipSheetFlowItem r, String user) {
        e.update(r.getCellRef(), r.getFlowText(), r.getMaterial(), r.getAmount(), r.getUnit(), r.getRemark(), r.getDir(), r.getMethod(), r.getOwnerPermitNo(), r.getOwnerCellRef(), r.getStandbyYn(), r.getStrikeYn(), r.getFontColor(), r.getClosedYn(), r.getDuplicateYn(), r.getInStream(), r.getJoinsYn(), r.getPassingYn(), r.getUpwardYn(), r.getOtherYn(), r.getOtherCode(), r.getOtherName(), r.getOtherLabel(), r.getOtherStrikeYn(), user);
    }

    public static KipSheetFlowOther toKipSheetFlowOther(KipSheetFlowOtherItem r, Long flowId, String user) {
        return KipSheetFlowOther.builder()
                .flowId(flowId)
                .seqNo(r.getSeqNo())
                .permitNo(r.getPermitNo())
                .itemNo(r.getItemNo())
                .createdBy(user)
                .build();
    }

    public static void apply(KipSheetFlowOther e, KipSheetFlowOtherItem r, String user) {
        e.update(r.getSeqNo(), r.getPermitNo(), r.getItemNo(), user);
    }

    public static KipSheetDashed toKipSheetDashed(KipSheetDashedItem r, Long sheetId, String user) {
        return KipSheetDashed.builder()
                .sheetId(sheetId)
                .groupNo(r.getGroupNo())
                .seqNo(r.getSeqNo())
                .itemKind(r.getItemKind())
                .cellRef(r.getCellRef())
                .permitNo(r.getPermitNo())
                .nearText(r.getNearText())
                .amountYn(r.getAmountYn())
                .strikeYn(r.getStrikeYn())
                .createdBy(user)
                .build();
    }

    public static void apply(KipSheetDashed e, KipSheetDashedItem r, String user) {
        e.update(r.getGroupNo(), r.getSeqNo(), r.getItemKind(), r.getCellRef(), r.getPermitNo(), r.getNearText(), r.getAmountYn(), r.getStrikeYn(), user);
    }

    public static KipSheetCol toKipSheetCol(KipSheetColItem r, Long sheetId, String user) {
        return KipSheetCol.builder()
                .sheetId(sheetId)
                .colNo(r.getColNo())
                .widthPx(r.getWidthPx())
                .createdBy(user)
                .build();
    }

    public static void apply(KipSheetCol e, KipSheetColItem r, String user) {
        e.update(r.getColNo(), r.getWidthPx(), user);
    }

    public static KipSheetRow toKipSheetRow(KipSheetRowItem r, Long sheetId, String user) {
        return KipSheetRow.builder()
                .sheetId(sheetId)
                .rowNo(r.getRowNo())
                .heightPx(r.getHeightPx())
                .createdBy(user)
                .build();
    }

    public static void apply(KipSheetRow e, KipSheetRowItem r, String user) {
        e.update(r.getRowNo(), r.getHeightPx(), user);
    }

    public static KipSheetStyle toKipSheetStyle(KipSheetStyleItem r, Long sheetId, String user) {
        return KipSheetStyle.builder()
                .sheetId(sheetId)
                .styleNo(r.getStyleNo())
                .fillColor(r.getFillColor())
                .borderMask(r.getBorderMask())
                .fontSizePx(r.getFontSizePx())
                .boldYn(r.getBoldYn())
                .align(r.getAlign())
                .strikeYn(r.getStrikeYn())
                .fontColor(r.getFontColor())
                .shrinkYn(r.getShrinkYn())
                .createdBy(user)
                .build();
    }

    public static void apply(KipSheetStyle e, KipSheetStyleItem r, String user) {
        e.update(r.getStyleNo(), r.getFillColor(), r.getBorderMask(), r.getFontSizePx(), r.getBoldYn(), r.getAlign(), r.getStrikeYn(), r.getFontColor(), r.getShrinkYn(), user);
    }

    public static KipSheetCellRun toKipSheetCellRun(KipSheetCellRunItem r, Long sheetId, String user) {
        return KipSheetCellRun.builder()
                .sheetId(sheetId)
                .rowNo(r.getRowNo())
                .colFrom(r.getColFrom())
                .colTo(r.getColTo())
                .styleNo(r.getStyleNo())
                .createdBy(user)
                .build();
    }

    public static void apply(KipSheetCellRun e, KipSheetCellRunItem r, String user) {
        e.update(r.getRowNo(), r.getColFrom(), r.getColTo(), r.getStyleNo(), user);
    }

    public static KipSheetText toKipSheetText(KipSheetTextItem r, Long sheetId, String user) {
        return KipSheetText.builder()
                .sheetId(sheetId)
                .rowNo(r.getRowNo())
                .colNo(r.getColNo())
                .cellText(r.getCellText())
                .styleNo(r.getStyleNo())
                .colSpan(r.getColSpan())
                .rowSpan(r.getRowSpan())
                .createdBy(user)
                .build();
    }

    public static void apply(KipSheetText e, KipSheetTextItem r, String user) {
        e.update(r.getRowNo(), r.getColNo(), r.getCellText(), r.getStyleNo(), r.getColSpan(), r.getRowSpan(), user);
    }

    public static KipSheetConnector toKipSheetConnector(KipSheetConnectorItem r, Long sheetId, String user) {
        return KipSheetConnector.builder()
                .sheetId(sheetId)
                .seqNo(r.getSeqNo())
                .fromCol(r.getFromCol())
                .fromColOff(r.getFromColOff())
                .fromRow(r.getFromRow())
                .fromRowOff(r.getFromRowOff())
                .toCol(r.getToCol())
                .toColOff(r.getToColOff())
                .toRow(r.getToRow())
                .toRowOff(r.getToRowOff())
                .arrowStartYn(r.getArrowStartYn())
                .arrowEndYn(r.getArrowEndYn())
                .dashedYn(r.getDashedYn())
                .flipHYn(r.getFlipHYn())
                .flipVYn(r.getFlipVYn())
                .bentYn(r.getBentYn())
                .arcYn(r.getArcYn())
                .createdBy(user)
                .build();
    }

    public static void apply(KipSheetConnector e, KipSheetConnectorItem r, String user) {
        e.update(r.getSeqNo(), r.getFromCol(), r.getFromColOff(), r.getFromRow(), r.getFromRowOff(), r.getToCol(), r.getToColOff(), r.getToRow(), r.getToRowOff(), r.getArrowStartYn(), r.getArrowEndYn(), r.getDashedYn(), r.getFlipHYn(), r.getFlipVYn(), r.getBentYn(), r.getArcYn(), user);
    }

    public static KipSheetRefBox toKipSheetRefBox(KipSheetRefBoxItem r, Long sheetId, String user) {
        return KipSheetRefBox.builder()
                .sheetId(sheetId)
                .side(r.getSide())
                .colNo(r.getColNo())
                .rowFrom(r.getRowFrom())
                .rowTo(r.getRowTo())
                .createdBy(user)
                .build();
    }

    public static void apply(KipSheetRefBox e, KipSheetRefBoxItem r, String user) {
        e.update(r.getSide(), r.getColNo(), r.getRowFrom(), r.getRowTo(), user);
    }

    public static KipMasterImport toKipMasterImport(KipMasterImportItem r, String user) {
        return KipMasterImport.builder()
                .fileName(r.getFileName())
                .sheetName(r.getSheetName())
                .importedAt(r.getImportedAt())
                .rowCount(r.getRowCount())
                .createdBy(user)
                .build();
    }

    public static void apply(KipMasterImport e, KipMasterImportItem r, String user) {
        e.update(r.getFileName(), r.getSheetName(), r.getImportedAt(), r.getRowCount(), user);
    }

    public static KipMasterEquipment toKipMasterEquipment(KipMasterEquipmentItem r, Long masterImportId, String user) {
        return KipMasterEquipment.builder()
                .masterImportId(masterImportId)
                .sortNo(r.getSortNo())
                .permitNo(r.getPermitNo())
                .itemNo(r.getItemNo())
                .midClassNo(r.getMidClassNo())
                .mainClassNo(r.getMainClassNo())
                .processClass(r.getProcessClass())
                .facilityName(r.getFacilityName())
                .permitName(r.getPermitName())
                .permitMainClass(r.getPermitMainClass())
                .water(r.getWater())
                .nonpoint(r.getNonpoint())
                .air(r.getAir())
                .noise(r.getNoise())
                .soil(r.getSoil())
                .waste(r.getWaste())
                .logTarget(r.getLogTarget())
                .recordTarget1(r.getRecordTarget1())
                .collectMethod1(r.getCollectMethod1())
                .recordTarget2(r.getRecordTarget2())
                .collectMethod2(r.getCollectMethod2())
                .recordTarget3(r.getRecordTarget3())
                .collectMethod3(r.getCollectMethod3())
                .capacity(r.getCapacity())
                .capacityUnit(r.getCapacityUnit())
                .quantity(r.getQuantity())
                .operTemp(r.getOperTemp())
                .operPressure(r.getOperPressure())
                .dailyHours(r.getDailyHours())
                .yearlyDays(r.getYearlyDays())
                .purpose(r.getPurpose())
                .wasteKind(r.getWasteKind())
                .wasteAmount(r.getWasteAmount())
                .wasteDest(r.getWasteDest())
                .wwKind(r.getWwKind())
                .wwAmount(r.getWwAmount())
                .wwDest(r.getWwDest())
                .pidNo(r.getPidNo())
                .closed(r.getClosed())
                .existsOnPaper(r.getExistsOnPaper())
                .createdBy(user)
                .build();
    }

    public static void apply(KipMasterEquipment e, KipMasterEquipmentItem r, String user) {
        e.update(r.getSortNo(), r.getPermitNo(), r.getItemNo(), r.getMidClassNo(), r.getMainClassNo(), r.getProcessClass(), r.getFacilityName(), r.getPermitName(), r.getPermitMainClass(), r.getWater(), r.getNonpoint(), r.getAir(), r.getNoise(), r.getSoil(), r.getWaste(), r.getLogTarget(), r.getRecordTarget1(), r.getCollectMethod1(), r.getRecordTarget2(), r.getCollectMethod2(), r.getRecordTarget3(), r.getCollectMethod3(), r.getCapacity(), r.getCapacityUnit(), r.getQuantity(), r.getOperTemp(), r.getOperPressure(), r.getDailyHours(), r.getYearlyDays(), r.getPurpose(), r.getWasteKind(), r.getWasteAmount(), r.getWasteDest(), r.getWwKind(), r.getWwAmount(), r.getWwDest(), r.getPidNo(), r.getClosed(), r.getExistsOnPaper(), user);
    }

    public static KipChangeRequest toKipChangeRequest(KipChangeRequestItem r, String user) {
        return KipChangeRequest.builder()
                .requestUid(r.getRequestUid())
                .title(r.getTitle())
                .status(r.getStatus())
                .autoRatioYn(r.getAutoRatioYn())
                .autoAskedYn(r.getAutoAskedYn())
                .confirmedAt(r.getConfirmedAt())
                .confirmedBy(r.getConfirmedBy())
                .versionNo(r.getVersionNo())
                .createdBy(user)
                .build();
    }

    public static void apply(KipChangeRequest e, KipChangeRequestItem r, String user) {
        e.update(r.getRequestUid(), r.getTitle(), r.getStatus(), r.getAutoRatioYn(), r.getAutoAskedYn(), r.getConfirmedAt(), r.getConfirmedBy(), r.getVersionNo(), e.getScenarioNo(), e.getSourceUid(), user);
    }

    public static KipRequestEquipment toKipRequestEquipment(KipRequestEquipmentItem r, Long requestId, String user) {
        return KipRequestEquipment.builder()
                .requestId(requestId)
                .seqNo(r.getSeqNo())
                .permitNo(r.getPermitNo())
                .wwYn(ynOr(r.getWwYn(), KipYn.Y))
                .facilityName(r.getFacilityName())
                .permitName(r.getPermitName())
                .itemNo(r.getItemNo())
                .capacity(r.getCapacity())
                .countText(r.getCountText())
                .inflowLimit(r.getInflowLimit())
                .sheetName(r.getSheetName())
                .placeFile(r.getPlaceFile())
                .placeSheet(r.getPlaceSheet())
                .placeAfter(r.getPlaceAfter())
                .placeZone(r.getPlaceZone())
                .boxColor(r.getBoxColor())
                .extraKind1(r.getExtraKind1())
                .extraKind2(r.getExtraKind2())
                .wwCode(r.getWwCode())
                .wasteCode(r.getWasteCode())
                .noiseCode(r.getNoiseCode())
                .airCode(r.getAirCode())
                .waitingYn(KipYn.Y.equals(r.getWaitingYn()) ? KipYn.Y : KipYn.N)
                .createdBy(user)
                .build();
    }

    public static void apply(KipRequestEquipment e, KipRequestEquipmentItem r, String user) {
        e.update(r.getSeqNo(), r.getPermitNo(), r.getFacilityName(), r.getPermitName(), r.getItemNo(), r.getCapacity(), r.getCountText(), r.getInflowLimit(), r.getSheetName(), r.getPlaceFile(), r.getPlaceSheet(), r.getPlaceAfter(), r.getPlaceZone(), r.getBoxColor(), r.getExtraKind1(), r.getExtraKind2(), r.getWwCode(), r.getWasteCode(), r.getNoiseCode(), r.getAirCode(), ynOr(r.getWwYn(), KipYn.Y), KipYn.Y.equals(r.getWaitingYn()) ? KipYn.Y : KipYn.N, user);
    }

    public static KipRequestPipe toKipRequestPipe(KipRequestPipeItem r, Long requestId, String user) {
        return KipRequestPipe.builder()
                .requestId(requestId)
                .seqNo(r.getSeqNo())
                .pipeUid(r.getPipeUid())
                .fromPermitNo(r.getFromPermitNo())
                .toPermitNo(r.getToPermitNo())
                .fromLabel(r.getFromLabel())
                .toLabel(r.getToLabel())
                .material(r.getMaterial())
                .amount(r.getAmount())
                .viaText(r.getViaText())
                .labelCell(r.getLabelCell())
                .boxEquipmentNo(r.getBoxEquipmentNo())
                .boxSide(r.getBoxSide())
                .boxRow(r.getBoxRow())
                .boxLane(r.getBoxLane())
                .boxTextSheet(r.getBoxTextSheet())
                .boxTextItemNo(r.getBoxTextItemNo())
                .boxTextPurpose(r.getBoxTextPurpose())
                .waitingYn(KipYn.Y.equals(r.getWaitingYn()) ? KipYn.Y : KipYn.N)
                .createdBy(user)
                .build();
    }

    public static void apply(KipRequestPipe e, KipRequestPipeItem r, String user) {
        e.update(r.getSeqNo(), r.getPipeUid(), r.getFromPermitNo(), r.getToPermitNo(), r.getFromLabel(), r.getToLabel(), r.getMaterial(), r.getAmount(), r.getViaText(), r.getLabelCell(), r.getBoxEquipmentNo(), r.getBoxSide(), r.getBoxRow(), r.getBoxLane(), r.getBoxTextSheet(), r.getBoxTextItemNo(), r.getBoxTextPurpose(), KipYn.Y.equals(r.getWaitingYn()) ? KipYn.Y : KipYn.N, user);
    }

    public static KipRequestPipeReplace toKipRequestPipeReplace(KipRequestPipeReplaceItem r, Long requestPipeId, String user) {
        return KipRequestPipeReplace.builder()
                .requestPipeId(requestPipeId)
                .targetPipeKey(r.getTargetPipeKey())
                .amount(r.getAmount())
                .toStandbyYn(r.getToStandbyYn())
                .createdBy(user)
                .build();
    }

    public static void apply(KipRequestPipeReplace e, KipRequestPipeReplaceItem r, String user) {
        e.update(r.getTargetPipeKey(), r.getAmount(), r.getToStandbyYn(), user);
    }

    public static KipRequestPipeSetting toKipRequestPipeSetting(KipRequestPipeSettingItem r, Long requestId, String user) {
        return KipRequestPipeSetting.builder()
                .requestId(requestId)
                .pipeKey(r.getPipeKey())
                .fixedAmount(r.getFixedAmount())
                .standbyYn(r.getStandbyYn())
                .createdBy(user)
                .build();
    }

    public static void apply(KipRequestPipeSetting e, KipRequestPipeSettingItem r, String user) {
        e.update(r.getPipeKey(), r.getFixedAmount(), r.getStandbyYn(), user);
    }

    public static KipRequestEquipmentSetting toKipRequestEquipmentSetting(KipRequestEquipmentSettingItem r, Long requestId, String user) {
        return KipRequestEquipmentSetting.builder()
                .requestId(requestId)
                .permitNo(r.getPermitNo())
                .keepInYn(r.getKeepInYn())
                .keepOutYn(r.getKeepOutYn())
                .noBalanceYn(ynOr(r.getNoBalanceYn(), KipYn.N))
                .closeYn(ynOr(r.getCloseYn(), KipYn.N))
                .editName(r.getEditName())
                .editItemNo(r.getEditItemNo())
                .editCapacity(r.getEditCapacity())
                .editCount(r.getEditCount())
                .editWwCode(r.getEditWwCode())
                .editWasteCode(r.getEditWasteCode())
                .editNoiseCode(r.getEditNoiseCode())
                .editAirCode(r.getEditAirCode())
                .moveFile(r.getMoveFile())
                .moveSheet(r.getMoveSheet())
                .moveAfter(r.getMoveAfter())
                .moveZone(r.getMoveZone())
                .createdBy(user)
                .build();
    }

    public static void apply(KipRequestEquipmentSetting e, KipRequestEquipmentSettingItem r, String user) {
        e.update(r.getPermitNo(), r.getKeepInYn(), r.getKeepOutYn(), r.getEditName(), r.getEditItemNo(), r.getEditCapacity(), r.getEditCount(), r.getEditWwCode(), r.getEditWasteCode(), r.getEditNoiseCode(), r.getEditAirCode(), r.getMoveFile(), r.getMoveSheet(), r.getMoveAfter(), r.getMoveZone(), ynOr(r.getNoBalanceYn(), KipYn.N), ynOr(r.getCloseYn(), KipYn.N), user);
    }

    public static KipRequestResultRow toKipRequestResultRow(KipRequestResultRowItem r, Long requestId, String user) {
        return KipRequestResultRow.builder()
                .requestId(requestId)
                .seqNo(r.getSeqNo())
                .pipeKey(r.getPipeKey())
                .pipeName(r.getPipeName())
                .oldAmount(r.getOldAmount())
                .newAmount(r.getNewAmount())
                .diffAmount(r.getDiffAmount())
                .ruleText(r.getRuleText())
                .createdBy(user)
                .build();
    }

    public static void apply(KipRequestResultRow e, KipRequestResultRowItem r, String user) {
        e.update(r.getSeqNo(), r.getPipeKey(), r.getPipeName(), r.getOldAmount(), r.getNewAmount(), r.getDiffAmount(), r.getRuleText(), user);
    }

    public static KipRequestResultCheck toKipRequestResultCheck(KipRequestResultCheckItem r, Long requestId, String user) {
        return KipRequestResultCheck.builder()
                .requestId(requestId)
                .seqNo(r.getSeqNo())
                .checkText(r.getCheckText())
                .createdBy(user)
                .build();
    }

    public static void apply(KipRequestResultCheck e, KipRequestResultCheckItem r, String user) {
        e.update(r.getSeqNo(), r.getCheckText(), user);
    }

    public static com.company.module.kip.entity.KipRequestMemo toKipRequestMemo(com.company.module.kip.dto.request.KipRequestMemoItem r, Long requestId, String user) {
        return com.company.module.kip.entity.KipRequestMemo.builder()
                .requestId(requestId)
                .seqNo(r.getSeqNo())
                .memoUid(r.getMemoUid())
                .fileName(r.getFileName())
                .sheetName(r.getSheetName())
                .cellRef(r.getCellRef())
                .memoText(r.getMemoText())
                .permitNo(r.getPermitNo())
                .createdBy(user)
                .build();
    }

    public static void apply(com.company.module.kip.entity.KipRequestMemo e, com.company.module.kip.dto.request.KipRequestMemoItem r, String user) {
        e.update(r.getSeqNo(), r.getMemoUid(), r.getFileName(), r.getSheetName(), r.getCellRef(), r.getMemoText(), r.getPermitNo(), user);
    }

    public static KipDesignPipeAmount toKipDesignPipeAmount(KipDesignPipeAmountItem r, String user) {
        return KipDesignPipeAmount.builder()
                .pipeKey(r.getPipeKey())
                .amount(r.getAmount())
                .standbyYn(r.getStandbyYn())
                .requestId(r.getRequestId())
                .createdBy(user)
                .build();
    }

    public static void apply(KipDesignPipeAmount e, KipDesignPipeAmountItem r, String user) {
        e.update(r.getPipeKey(), r.getAmount(), r.getStandbyYn(), r.getRequestId(), user);
    }

    public static KipDesignPipe toKipDesignPipe(KipDesignPipeItem r, Long requestId, String user) {
        return KipDesignPipe.builder()
                .requestId(requestId)
                .pipeKey(r.getPipeKey())
                .fromPermitNo(r.getFromPermitNo())
                .toPermitNo(r.getToPermitNo())
                .fromLabel(r.getFromLabel())
                .toLabel(r.getToLabel())
                .material(r.getMaterial())
                .amount(r.getAmount())
                .viaText(r.getViaText())
                .labelCell(r.getLabelCell())
                .boxEquipmentNo(r.getBoxEquipmentNo())
                .boxSide(r.getBoxSide())
                .boxRow(r.getBoxRow())
                .boxLane(r.getBoxLane())
                .boxTextSheet(r.getBoxTextSheet())
                .boxTextItemNo(r.getBoxTextItemNo())
                .boxTextPurpose(r.getBoxTextPurpose())
                .createdBy(user)
                .build();
    }

    public static void apply(KipDesignPipe e, KipDesignPipeItem r, String user) {
        e.update(r.getPipeKey(), r.getFromPermitNo(), r.getToPermitNo(), r.getFromLabel(), r.getToLabel(), r.getMaterial(), r.getAmount(), r.getViaText(), r.getLabelCell(), r.getBoxEquipmentNo(), r.getBoxSide(), r.getBoxRow(), r.getBoxLane(), r.getBoxTextSheet(), r.getBoxTextItemNo(), r.getBoxTextPurpose(), user);
    }

    public static KipDesignEquipment toKipDesignEquipment(KipDesignEquipmentItem r, Long requestId, String user) {
        return KipDesignEquipment.builder()
                .requestId(requestId)
                .wwYn(ynOr(r.getWwYn(), KipYn.Y))
                .permitNo(r.getPermitNo())
                .facilityName(r.getFacilityName())
                .permitName(r.getPermitName())
                .itemNo(r.getItemNo())
                .capacity(r.getCapacity())
                .countText(r.getCountText())
                .inflowLimit(r.getInflowLimit())
                .sheetName(r.getSheetName())
                .placeFile(r.getPlaceFile())
                .placeSheet(r.getPlaceSheet())
                .placeAfter(r.getPlaceAfter())
                .placeZone(r.getPlaceZone())
                .boxColor(r.getBoxColor())
                .extraKind1(r.getExtraKind1())
                .extraKind2(r.getExtraKind2())
                .wwCode(r.getWwCode())
                .wasteCode(r.getWasteCode())
                .noiseCode(r.getNoiseCode())
                .airCode(r.getAirCode())
                .createdBy(user)
                .build();
    }

    public static void apply(KipDesignEquipment e, KipDesignEquipmentItem r, String user) {
        e.update(r.getPermitNo(), r.getFacilityName(), r.getPermitName(), r.getItemNo(), r.getCapacity(), r.getCountText(), r.getInflowLimit(), r.getSheetName(), r.getPlaceFile(), r.getPlaceSheet(), r.getPlaceAfter(), r.getPlaceZone(), r.getBoxColor(), r.getExtraKind1(), r.getExtraKind2(), r.getWwCode(), r.getWasteCode(), r.getNoiseCode(), r.getAirCode(), ynOr(r.getWwYn(), KipYn.Y), user);
    }

    public static KipDesignEquipmentEdit toKipDesignEquipmentEdit(KipDesignEquipmentEditItem r, String user) {
        return KipDesignEquipmentEdit.builder()
                .permitNo(r.getPermitNo())
                .noBalanceYn(ynOr(r.getNoBalanceYn(), KipYn.N))
                .closedYn(ynOr(r.getClosedYn(), KipYn.N))
                .editName(r.getEditName())
                .editItemNo(r.getEditItemNo())
                .editCapacity(r.getEditCapacity())
                .editCount(r.getEditCount())
                .editWwCode(r.getEditWwCode())
                .editWasteCode(r.getEditWasteCode())
                .editNoiseCode(r.getEditNoiseCode())
                .editAirCode(r.getEditAirCode())
                .moveFile(r.getMoveFile())
                .moveSheet(r.getMoveSheet())
                .moveAfter(r.getMoveAfter())
                .moveZone(r.getMoveZone())
                .requestId(r.getRequestId())
                .createdBy(user)
                .build();
    }

    public static void apply(KipDesignEquipmentEdit e, KipDesignEquipmentEditItem r, String user) {
        e.update(r.getPermitNo(), r.getEditName(), r.getEditItemNo(), r.getEditCapacity(), r.getEditCount(), r.getEditWwCode(), r.getEditWasteCode(), r.getEditNoiseCode(), r.getEditAirCode(), r.getMoveFile(), r.getMoveSheet(), r.getMoveAfter(), r.getMoveZone(), r.getRequestId(), ynOr(r.getNoBalanceYn(), KipYn.N), ynOr(r.getClosedYn(), KipYn.N), user);
    }

    /** Y/N 값이 비어 있으면 기본값을 쓴다 */
    public static String ynOr(String value, String fallback) {
        return value == null ? fallback : value;
    }

}
