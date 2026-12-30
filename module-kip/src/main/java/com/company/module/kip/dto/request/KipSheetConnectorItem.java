package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;


/** 시트 연결선(화살표) — 저장 요청 항목 */
@Getter
@Setter
public class KipSheetConnectorItem {

    /** 엑셀 안 순서 */
    @NotNull
    private Integer seqNo;

    /** 시작 열 */
    @NotNull
    private Integer fromCol;

    /** 시작 열 안 위치(px) */
    @NotNull
    private Integer fromColOff;

    /** 시작 행 */
    @NotNull
    private Integer fromRow;

    /** 시작 행 안 위치(px) */
    @NotNull
    private Integer fromRowOff;

    /** 끝 열 */
    @NotNull
    private Integer toCol;

    /** 끝 열 안 위치(px) */
    @NotNull
    private Integer toColOff;

    /** 끝 행 */
    @NotNull
    private Integer toRow;

    /** 끝 행 안 위치(px) */
    @NotNull
    private Integer toRowOff;

    /** 시작 쪽 화살촉 여부 */
    @NotNull
    @Size(max = 1)
    private String arrowStartYn;

    /** 끝 쪽 화살촉 여부 */
    @NotNull
    @Size(max = 1)
    private String arrowEndYn;

    /** 점선 여부 */
    @NotNull
    @Size(max = 1)
    private String dashedYn;

    /** 좌우 뒤집힘 여부 */
    @NotNull
    @Size(max = 1)
    private String flipHYn;

    /** 상하 뒤집힘 여부 */
    @NotNull
    @Size(max = 1)
    private String flipVYn;

    /** 꺾인 선 여부 */
    @NotNull
    @Size(max = 1)
    private String bentYn;

    /** 교차 구간 반원(원호 도형) 여부. 보내지 않으면 N */
    @Size(max = 1)
    private String arcYn;

}
