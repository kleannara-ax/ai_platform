package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipMasterEquipment;
import lombok.Builder;
import lombok.Getter;


/** 설비 마스터 — 응답 */
@Getter
@Builder
public class KipMasterEquipmentResponse {

    private Long masterEquipmentId;
    private Long masterImportId;
    private Integer sortNo;
    private String permitNo;
    private String itemNo;
    private String midClassNo;
    private String mainClassNo;
    private String processClass;
    private String facilityName;
    private String permitName;
    private String permitMainClass;
    private String water;
    private String nonpoint;
    private String air;
    private String noise;
    private String soil;
    private String waste;
    private String logTarget;
    private String recordTarget1;
    private String collectMethod1;
    private String recordTarget2;
    private String collectMethod2;
    private String recordTarget3;
    private String collectMethod3;
    private String capacity;
    private String capacityUnit;
    private String quantity;
    private String operTemp;
    private String operPressure;
    private String dailyHours;
    private String yearlyDays;
    private String purpose;
    private String wasteKind;
    private String wasteAmount;
    private String wasteDest;
    private String wwKind;
    private String wwAmount;
    private String wwDest;
    private String pidNo;
    private String closed;
    private String existsOnPaper;

    public static KipMasterEquipmentResponse from(KipMasterEquipment e) {
        return KipMasterEquipmentResponse.builder()
                .masterEquipmentId(e.getMasterEquipmentId())
                .masterImportId(e.getMasterImportId())
                .sortNo(e.getSortNo())
                .permitNo(e.getPermitNo())
                .itemNo(e.getItemNo())
                .midClassNo(e.getMidClassNo())
                .mainClassNo(e.getMainClassNo())
                .processClass(e.getProcessClass())
                .facilityName(e.getFacilityName())
                .permitName(e.getPermitName())
                .permitMainClass(e.getPermitMainClass())
                .water(e.getWater())
                .nonpoint(e.getNonpoint())
                .air(e.getAir())
                .noise(e.getNoise())
                .soil(e.getSoil())
                .waste(e.getWaste())
                .logTarget(e.getLogTarget())
                .recordTarget1(e.getRecordTarget1())
                .collectMethod1(e.getCollectMethod1())
                .recordTarget2(e.getRecordTarget2())
                .collectMethod2(e.getCollectMethod2())
                .recordTarget3(e.getRecordTarget3())
                .collectMethod3(e.getCollectMethod3())
                .capacity(e.getCapacity())
                .capacityUnit(e.getCapacityUnit())
                .quantity(e.getQuantity())
                .operTemp(e.getOperTemp())
                .operPressure(e.getOperPressure())
                .dailyHours(e.getDailyHours())
                .yearlyDays(e.getYearlyDays())
                .purpose(e.getPurpose())
                .wasteKind(e.getWasteKind())
                .wasteAmount(e.getWasteAmount())
                .wasteDest(e.getWasteDest())
                .wwKind(e.getWwKind())
                .wwAmount(e.getWwAmount())
                .wwDest(e.getWwDest())
                .pidNo(e.getPidNo())
                .closed(e.getClosed())
                .existsOnPaper(e.getExistsOnPaper())
                .build();
    }
}
