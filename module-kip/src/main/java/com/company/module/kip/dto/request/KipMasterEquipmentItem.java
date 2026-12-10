package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;


/** 설비 마스터 — 저장 요청 항목 */
@Getter
@Setter
public class KipMasterEquipmentItem {

    /** 엑셀 행 순서 */
    @NotNull
    private Integer sortNo;

    /** 인허가 관리번호 */
    @NotNull
    @Size(max = 30)
    private String permitNo;

    /** 사업장 ItemNo. */
    @Size(max = 50)
    private String itemNo;

    /** 중분류번호 */
    @Size(max = 20)
    private String midClassNo;

    /** 대분류번호 */
    @Size(max = 20)
    private String mainClassNo;

    /** 공정분류 */
    @Size(max = 50)
    private String processClass;

    /** 시설명 */
    @Size(max = 200)
    private String facilityName;

    /** 인허가 명칭 */
    @Size(max = 200)
    private String permitName;

    /** 인허가 대분류 */
    @Size(max = 50)
    private String permitMainClass;

    /** 수질 */
    @Size(max = 20)
    private String water;

    /** 비점 */
    @Size(max = 20)
    private String nonpoint;

    /** 대기 */
    @Size(max = 20)
    private String air;

    /** 소음진동 */
    @Size(max = 20)
    private String noise;

    /** 토양 */
    @Size(max = 20)
    private String soil;

    /** 폐기물 */
    @Size(max = 20)
    private String waste;

    /** 일지작성대상 */
    @Size(max = 20)
    private String logTarget;

    /** 기록보존대상1 */
    @Size(max = 50)
    private String recordTarget1;

    /** 수집방법1 */
    @Size(max = 100)
    private String collectMethod1;

    /** 기록보존대상2 */
    @Size(max = 50)
    private String recordTarget2;

    /** 수집방법2 */
    @Size(max = 100)
    private String collectMethod2;

    /** 기록보존대상3 */
    @Size(max = 50)
    private String recordTarget3;

    /** 수집방법3 */
    @Size(max = 100)
    private String collectMethod3;

    /** 용량 */
    @Size(max = 50)
    private String capacity;

    /** 용량단위 */
    @Size(max = 30)
    private String capacityUnit;

    /** 수량 */
    @Size(max = 20)
    private String quantity;

    /** 운전온도(℃) */
    @Size(max = 50)
    private String operTemp;

    /** 운전압력(kPa) */
    @Size(max = 50)
    private String operPressure;

    /** 일일 가동시간(시간/일) */
    @Size(max = 20)
    private String dailyHours;

    /** 연간 가동일수(일/년) */
    @Size(max = 20)
    private String yearlyDays;

    /** 용도 */
    @Size(max = 300)
    private String purpose;

    /** 폐기물종류 */
    @Size(max = 100)
    private String wasteKind;

    /** 폐기물량 (톤/일) */
    @Size(max = 50)
    private String wasteAmount;

    /** 폐기물 이동처 */
    @Size(max = 200)
    private String wasteDest;

    /** 폐수 종류 */
    @Size(max = 100)
    private String wwKind;

    /** 폐수량 (톤/일) */
    @Size(max = 50)
    private String wwAmount;

    /** 폐수 이동처 */
    @Size(max = 200)
    private String wwDest;

    /** P&ID No. */
    @Size(max = 100)
    private String pidNo;

    /** 폐쇄여부 */
    @Size(max = 20)
    private String closed;

    /** 서류상 현존 */
    @Size(max = 20)
    private String existsOnPaper;

}
