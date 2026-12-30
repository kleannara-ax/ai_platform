package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

/** 변경 요청의 신규 배관 — 저장 요청 항목 */
@Getter
@Setter
public class KipRequestPipeItem {

    /** 순서 */
    @NotNull
    private Integer seqNo;

    /** 배관 고유 번호 */
    @NotNull
    @Size(max = 40)
    private String pipeUid;

    /** 출발 설비(비면 외부 유입) */
    @Size(max = 30)
    private String fromPermitNo;

    /** 도착 설비(비면 외부 배출) */
    @Size(max = 30)
    private String toPermitNo;

    /** 출발 쪽 표시 글자 */
    @Size(max = 200)
    private String fromLabel;

    /** 도착 쪽 표시 글자 */
    @Size(max = 200)
    private String toLabel;

    /** 물질명 */
    @Size(max = 100)
    private String material;

    /** 유량 */
    private BigDecimal amount;

    /** 경유 표시 */
    @Size(max = 100)
    private String viaText;

    /** 문구를 적을 자리(시트!셀). 이미 그려진 화살표 옆에 유량 문구만 적는 연결 */
    @Size(max = 150)
    private String labelCell;

    /** 상자를 놓은 설비 */
    @Size(max = 30)
    private String boxEquipmentNo;

    /** 상자 쪽(in/out) */
    @Size(max = 5)
    private String boxSide;

    /** 상자 행 */
    private Integer boxRow;

    /** 상자 칸 */
    @Size(max = 20)
    private String boxLane;

    /** 상자 글자 시트명 */
    @Size(max = 100)
    private String boxTextSheet;

    /** 상자 글자 인허가 번호 */
    @Size(max = 100)
    private String boxTextItemNo;

    /** 상자 글자 설비 목적 */
    @Size(max = 200)
    private String boxTextPurpose;

    /** 배치 대기 여부 (Y: 엑셀로 올렸지만 아직 시트에 놓지 않음). 비우면 N */
    @Size(max = 1)
    private String waitingYn;

}
