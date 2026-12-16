package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

/** 변경 요청의 신규 설비 — 저장 요청 항목 */
@Getter
@Setter
public class KipRequestEquipmentItem {

    /** 순서 */
    @NotNull
    private Integer seqNo;

    /** 인허가 관리번호 */
    @Size(max = 30)
    private String permitNo;

    /** 시설명 */
    @Size(max = 200)
    private String facilityName;

    /** 인허가 명칭 */
    @Size(max = 200)
    private String permitName;

    /** ItemNo(???? = 인허가 전) */
    @Size(max = 50)
    private String itemNo;

    /** 용량 */
    @Size(max = 50)
    private String capacity;

    /** 수량 */
    @Size(max = 20)
    private String countText;

    /** 유입 한도(톤/일) */
    private BigDecimal inflowLimit;

    /** 시트 이름 */
    @Size(max = 100)
    private String sheetName;

    /** 넣은 자리 파일 */
    @Size(max = 200)
    private String placeFile;

    /** 넣은 자리 시트 */
    @Size(max = 100)
    private String placeSheet;

    /** 넣은 자리(이 설비 다음) */
    @Size(max = 30)
    private String placeAfter;

    /** 넣은 자리 구역 */
    @Size(max = 10)
    private String placeZone;

    /** 상자 색 */
    @Size(max = 20)
    private String boxColor;

    /** 추가 발생물질 1 */
    @Size(max = 20)
    private String extraKind1;

    /** 추가 발생물질 2 */
    @Size(max = 20)
    private String extraKind2;

    /** 폐수 번호 */
    @Size(max = 30)
    private String wwCode;

    /** 폐기물 번호 */
    @Size(max = 30)
    private String wasteCode;

    /** 소음진동 번호 */
    @Size(max = 30)
    private String noiseCode;

    /** 대기 번호 */
    @Size(max = 30)
    private String airCode;

    /** 폐수 배출 여부 (Y: 폐수 칸을 그린다, N: 폐수를 배출하지 않는 설비). 비우면 Y */
    @Size(max = 1)
    private String wwYn;

    /** 배치 대기 여부 (Y: 엑셀로 올렸지만 아직 시트에 놓지 않음). 비우면 N */
    @Size(max = 1)
    private String waitingYn;

}
