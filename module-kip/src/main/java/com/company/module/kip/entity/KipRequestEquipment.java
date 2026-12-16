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

import java.math.BigDecimal;

/** 변경 요청의 신규 설비 (kip_request_equipment) */
@Entity
@Table(name = "kip_request_equipment")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipRequestEquipment extends KipBaseEntity {

    /** 신규 설비 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "REQUEST_EQUIPMENT_ID")
    private Long requestEquipmentId;

    /** 변경 요청 ID */
    @Column(name = "REQUEST_ID", nullable = false, updatable = false)
    private Long requestId;

    /** 순서 */
    @Column(name = "SEQ_NO", nullable = false)
    private Integer seqNo;

    /** 인허가 관리번호 */
    @Column(name = "PERMIT_NO", length = 30)
    private String permitNo;

    /** 시설명 */
    @Column(name = "FACILITY_NAME", length = 200)
    private String facilityName;

    /** 인허가 명칭 */
    @Column(name = "PERMIT_NAME", length = 200)
    private String permitName;

    /** ItemNo(???? = 인허가 전) */
    @Column(name = "ITEM_NO", length = 50)
    private String itemNo;

    /** 용량 */
    @Column(name = "CAPACITY", length = 50)
    private String capacity;

    /** 수량 */
    @Column(name = "COUNT_TEXT", length = 20)
    private String countText;

    /** 유입 한도(톤/일) */
    @Column(name = "INFLOW_LIMIT", precision = 18, scale = 6)
    private BigDecimal inflowLimit;

    /** 시트 이름 */
    @Column(name = "SHEET_NAME", length = 100)
    private String sheetName;

    /** 넣은 자리 파일 */
    @Column(name = "PLACE_FILE", length = 200)
    private String placeFile;

    /** 넣은 자리 시트 */
    @Column(name = "PLACE_SHEET", length = 100)
    private String placeSheet;

    /** 넣은 자리(이 설비 다음) */
    @Column(name = "PLACE_AFTER", length = 30)
    private String placeAfter;

    /** 넣은 자리 구역 */
    @Column(name = "PLACE_ZONE", length = 10)
    private String placeZone;

    /** 상자 색 */
    @Column(name = "BOX_COLOR", length = 20)
    private String boxColor;

    /** 추가 발생물질 1 */
    @Column(name = "EXTRA_KIND1", length = 20)
    private String extraKind1;

    /** 추가 발생물질 2 */
    @Column(name = "EXTRA_KIND2", length = 20)
    private String extraKind2;

    /** 폐수 번호 */
    @Column(name = "WW_CODE", length = 30)
    private String wwCode;

    /** 폐기물 번호 */
    @Column(name = "WASTE_CODE", length = 30)
    private String wasteCode;

    /** 소음진동 번호 */
    @Column(name = "NOISE_CODE", length = 30)
    private String noiseCode;

    /** 대기 번호 */
    @Column(name = "AIR_CODE", length = 30)
    private String airCode;

    /** 폐수 배출 여부 (Y: 폐수 칸을 그린다, N: 폐수를 배출하지 않는 설비) */
    @Column(name = "WW_YN", nullable = false, length = 1)
    private String wwYn;

    /** 배치 대기 여부 (Y: 엑셀로 올렸지만 아직 시트에 놓지 않음) */
    @Column(name = "WAITING_YN", nullable = false, length = 1)
    private String waitingYn;

    @Builder
    private KipRequestEquipment(Long requestId, Integer seqNo, String permitNo, String facilityName, String permitName, String itemNo, String capacity, String countText, BigDecimal inflowLimit, String sheetName, String placeFile, String placeSheet, String placeAfter, String placeZone, String boxColor, String extraKind1, String extraKind2, String wwCode, String wasteCode, String noiseCode, String airCode, String wwYn, String waitingYn, String createdBy) {
        this.requestId = requestId;
        this.seqNo = seqNo;
        this.permitNo = permitNo;
        this.facilityName = facilityName;
        this.permitName = permitName;
        this.itemNo = itemNo;
        this.capacity = capacity;
        this.countText = countText;
        this.inflowLimit = inflowLimit;
        this.sheetName = sheetName;
        this.placeFile = placeFile;
        this.placeSheet = placeSheet;
        this.placeAfter = placeAfter;
        this.placeZone = placeZone;
        this.boxColor = boxColor;
        this.extraKind1 = extraKind1;
        this.extraKind2 = extraKind2;
        this.wwCode = wwCode;
        this.wasteCode = wasteCode;
        this.noiseCode = noiseCode;
        this.airCode = airCode;
        this.wwYn = wwYn;
        this.waitingYn = waitingYn;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer seqNo, String permitNo, String facilityName, String permitName, String itemNo, String capacity, String countText, BigDecimal inflowLimit, String sheetName, String placeFile, String placeSheet, String placeAfter, String placeZone, String boxColor, String extraKind1, String extraKind2, String wwCode, String wasteCode, String noiseCode, String airCode, String wwYn, String waitingYn, String updatedBy) {
        this.seqNo = seqNo;
        this.permitNo = permitNo;
        this.facilityName = facilityName;
        this.permitName = permitName;
        this.itemNo = itemNo;
        this.capacity = capacity;
        this.countText = countText;
        this.inflowLimit = inflowLimit;
        this.sheetName = sheetName;
        this.placeFile = placeFile;
        this.placeSheet = placeSheet;
        this.placeAfter = placeAfter;
        this.placeZone = placeZone;
        this.boxColor = boxColor;
        this.extraKind1 = extraKind1;
        this.extraKind2 = extraKind2;
        this.wwCode = wwCode;
        this.wasteCode = wasteCode;
        this.noiseCode = noiseCode;
        this.airCode = airCode;
        this.wwYn = wwYn;
        this.waitingYn = waitingYn;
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
