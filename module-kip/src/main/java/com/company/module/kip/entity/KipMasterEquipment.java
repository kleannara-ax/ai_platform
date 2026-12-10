package com.company.module.kip.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;


/** 설비 마스터 (kip_master_equipment) */
@Entity
@Table(name = "kip_master_equipment")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipMasterEquipment extends KipBaseEntity {

    /** 설비 마스터 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "MASTER_EQUIPMENT_ID")
    private Long masterEquipmentId;

    /** 불러오기 ID */
    @Column(name = "MASTER_IMPORT_ID", nullable = false, updatable = false)
    private Long masterImportId;

    /** 엑셀 행 순서 */
    @Column(name = "SORT_NO", nullable = false)
    private Integer sortNo;

    /** 인허가 관리번호 */
    @Column(name = "PERMIT_NO", nullable = false, length = 30)
    private String permitNo;

    /** 사업장 ItemNo. */
    @Column(name = "ITEM_NO", length = 50)
    private String itemNo;

    /** 중분류번호 */
    @Column(name = "MID_CLASS_NO", length = 20)
    private String midClassNo;

    /** 대분류번호 */
    @Column(name = "MAIN_CLASS_NO", length = 20)
    private String mainClassNo;

    /** 공정분류 */
    @Column(name = "PROCESS_CLASS", length = 50)
    private String processClass;

    /** 시설명 */
    @Column(name = "FACILITY_NAME", length = 200)
    private String facilityName;

    /** 인허가 명칭 */
    @Column(name = "PERMIT_NAME", length = 200)
    private String permitName;

    /** 인허가 대분류 */
    @Column(name = "PERMIT_MAIN_CLASS", length = 50)
    private String permitMainClass;

    /** 수질 */
    @Column(name = "WATER", length = 20)
    private String water;

    /** 비점 */
    @Column(name = "NONPOINT", length = 20)
    private String nonpoint;

    /** 대기 */
    @Column(name = "AIR", length = 20)
    private String air;

    /** 소음진동 */
    @Column(name = "NOISE", length = 20)
    private String noise;

    /** 토양 */
    @Column(name = "SOIL", length = 20)
    private String soil;

    /** 폐기물 */
    @Column(name = "WASTE", length = 20)
    private String waste;

    /** 일지작성대상 */
    @Column(name = "LOG_TARGET", length = 20)
    private String logTarget;

    /** 기록보존대상1 */
    @Column(name = "RECORD_TARGET1", length = 50)
    private String recordTarget1;

    /** 수집방법1 */
    @Column(name = "COLLECT_METHOD1", length = 100)
    private String collectMethod1;

    /** 기록보존대상2 */
    @Column(name = "RECORD_TARGET2", length = 50)
    private String recordTarget2;

    /** 수집방법2 */
    @Column(name = "COLLECT_METHOD2", length = 100)
    private String collectMethod2;

    /** 기록보존대상3 */
    @Column(name = "RECORD_TARGET3", length = 50)
    private String recordTarget3;

    /** 수집방법3 */
    @Column(name = "COLLECT_METHOD3", length = 100)
    private String collectMethod3;

    /** 용량 */
    @Column(name = "CAPACITY", length = 50)
    private String capacity;

    /** 용량단위 */
    @Column(name = "CAPACITY_UNIT", length = 30)
    private String capacityUnit;

    /** 수량 */
    @Column(name = "QUANTITY", length = 20)
    private String quantity;

    /** 운전온도(℃) */
    @Column(name = "OPER_TEMP", length = 50)
    private String operTemp;

    /** 운전압력(kPa) */
    @Column(name = "OPER_PRESSURE", length = 50)
    private String operPressure;

    /** 일일 가동시간(시간/일) */
    @Column(name = "DAILY_HOURS", length = 20)
    private String dailyHours;

    /** 연간 가동일수(일/년) */
    @Column(name = "YEARLY_DAYS", length = 20)
    private String yearlyDays;

    /** 용도 */
    @Column(name = "PURPOSE", length = 300)
    private String purpose;

    /** 폐기물종류 */
    @Column(name = "WASTE_KIND", length = 100)
    private String wasteKind;

    /** 폐기물량 (톤/일) */
    @Column(name = "WASTE_AMOUNT", length = 50)
    private String wasteAmount;

    /** 폐기물 이동처 */
    @Column(name = "WASTE_DEST", length = 200)
    private String wasteDest;

    /** 폐수 종류 */
    @Column(name = "WW_KIND", length = 100)
    private String wwKind;

    /** 폐수량 (톤/일) */
    @Column(name = "WW_AMOUNT", length = 50)
    private String wwAmount;

    /** 폐수 이동처 */
    @Column(name = "WW_DEST", length = 200)
    private String wwDest;

    /** P&ID No. */
    @Column(name = "PID_NO", length = 100)
    private String pidNo;

    /** 폐쇄여부 */
    @Column(name = "CLOSED", length = 20)
    private String closed;

    /** 서류상 현존 */
    @Column(name = "EXISTS_ON_PAPER", length = 20)
    private String existsOnPaper;

    @Builder
    private KipMasterEquipment(Long masterImportId, Integer sortNo, String permitNo, String itemNo, String midClassNo, String mainClassNo, String processClass, String facilityName, String permitName, String permitMainClass, String water, String nonpoint, String air, String noise, String soil, String waste, String logTarget, String recordTarget1, String collectMethod1, String recordTarget2, String collectMethod2, String recordTarget3, String collectMethod3, String capacity, String capacityUnit, String quantity, String operTemp, String operPressure, String dailyHours, String yearlyDays, String purpose, String wasteKind, String wasteAmount, String wasteDest, String wwKind, String wwAmount, String wwDest, String pidNo, String closed, String existsOnPaper, String createdBy) {
        this.masterImportId = masterImportId;
        this.sortNo = sortNo;
        this.permitNo = permitNo;
        this.itemNo = itemNo;
        this.midClassNo = midClassNo;
        this.mainClassNo = mainClassNo;
        this.processClass = processClass;
        this.facilityName = facilityName;
        this.permitName = permitName;
        this.permitMainClass = permitMainClass;
        this.water = water;
        this.nonpoint = nonpoint;
        this.air = air;
        this.noise = noise;
        this.soil = soil;
        this.waste = waste;
        this.logTarget = logTarget;
        this.recordTarget1 = recordTarget1;
        this.collectMethod1 = collectMethod1;
        this.recordTarget2 = recordTarget2;
        this.collectMethod2 = collectMethod2;
        this.recordTarget3 = recordTarget3;
        this.collectMethod3 = collectMethod3;
        this.capacity = capacity;
        this.capacityUnit = capacityUnit;
        this.quantity = quantity;
        this.operTemp = operTemp;
        this.operPressure = operPressure;
        this.dailyHours = dailyHours;
        this.yearlyDays = yearlyDays;
        this.purpose = purpose;
        this.wasteKind = wasteKind;
        this.wasteAmount = wasteAmount;
        this.wasteDest = wasteDest;
        this.wwKind = wwKind;
        this.wwAmount = wwAmount;
        this.wwDest = wwDest;
        this.pidNo = pidNo;
        this.closed = closed;
        this.existsOnPaper = existsOnPaper;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer sortNo, String permitNo, String itemNo, String midClassNo, String mainClassNo, String processClass, String facilityName, String permitName, String permitMainClass, String water, String nonpoint, String air, String noise, String soil, String waste, String logTarget, String recordTarget1, String collectMethod1, String recordTarget2, String collectMethod2, String recordTarget3, String collectMethod3, String capacity, String capacityUnit, String quantity, String operTemp, String operPressure, String dailyHours, String yearlyDays, String purpose, String wasteKind, String wasteAmount, String wasteDest, String wwKind, String wwAmount, String wwDest, String pidNo, String closed, String existsOnPaper, String updatedBy) {
        this.sortNo = sortNo;
        this.permitNo = permitNo;
        this.itemNo = itemNo;
        this.midClassNo = midClassNo;
        this.mainClassNo = mainClassNo;
        this.processClass = processClass;
        this.facilityName = facilityName;
        this.permitName = permitName;
        this.permitMainClass = permitMainClass;
        this.water = water;
        this.nonpoint = nonpoint;
        this.air = air;
        this.noise = noise;
        this.soil = soil;
        this.waste = waste;
        this.logTarget = logTarget;
        this.recordTarget1 = recordTarget1;
        this.collectMethod1 = collectMethod1;
        this.recordTarget2 = recordTarget2;
        this.collectMethod2 = collectMethod2;
        this.recordTarget3 = recordTarget3;
        this.collectMethod3 = collectMethod3;
        this.capacity = capacity;
        this.capacityUnit = capacityUnit;
        this.quantity = quantity;
        this.operTemp = operTemp;
        this.operPressure = operPressure;
        this.dailyHours = dailyHours;
        this.yearlyDays = yearlyDays;
        this.purpose = purpose;
        this.wasteKind = wasteKind;
        this.wasteAmount = wasteAmount;
        this.wasteDest = wasteDest;
        this.wwKind = wwKind;
        this.wwAmount = wwAmount;
        this.wwDest = wwDest;
        this.pidNo = pidNo;
        this.closed = closed;
        this.existsOnPaper = existsOnPaper;
        markUpdated(updatedBy);
    }

    /** 소프트 삭제 */
    public void delete(String deletedBy) {
        markDeleted(deletedBy);
    }

    /** 삭제 취소 */
    public void restore(String updatedBy) {
        markRestored(updatedBy);
    }
}
