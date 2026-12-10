package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;

/** 공정도 유량 문구 — 저장 요청 항목 */
@Getter
@Setter
public class KipSheetFlowItem {

    /** 셀 위치 */
    @NotNull
    @Size(max = 10)
    private String cellRef;

    /** 엑셀에 적힌 글자 */
    @NotNull
    @Size(max = 300)
    private String flowText;

    /** 물질명 */
    @Size(max = 100)
    private String material;

    /** 유량 */
    private BigDecimal amount;

    /** 단위 */
    @Size(max = 20)
    private String unit;

    /** 덧붙인 말 */
    @Size(max = 300)
    private String remark;

    /** 분류(in/out/treat/internal/note/unknown) */
    @NotNull
    @Size(max = 10)
    private String dir;

    /** 분류 근거 */
    @Size(max = 100)
    private String method;

    /** 문구가 딸린 설비 번호 */
    @Size(max = 30)
    private String ownerPermitNo;

    /** 문구가 딸린 설비의 셀 위치 */
    @Size(max = 10)
    private String ownerCellRef;

    /** (필요시) 여부 */
    @NotNull
    @Size(max = 1)
    private String standbyYn;

    /** 취소선 여부 */
    @NotNull
    @Size(max = 1)
    private String strikeYn;

    /** 글자 색 */
    @Size(max = 7)
    private String fontColor;

    /** 폐쇄 표시 여부 */
    @NotNull
    @Size(max = 1)
    private String closedYn;

    /** 중복 문구 여부 */
    @NotNull
    @Size(max = 1)
    private String duplicateYn;

    /** 유입 줄기 구분 */
    @Size(max = 20)
    private String inStream;

    /** 합류 여부 */
    @NotNull
    @Size(max = 1)
    private String joinsYn;

    /** 지나가는 문구 여부 */
    @NotNull
    @Size(max = 1)
    private String passingYn;

    /** 위쪽 방향 여부 */
    @NotNull
    @Size(max = 1)
    private String upwardYn;

    /** 상대(유입원·유출처) 상자 있음 여부 */
    @NotNull
    @Size(max = 1)
    private String otherYn;

    /** 상대 공정번호 */
    @Size(max = 30)
    private String otherCode;

    /** 상대 명칭 */
    @Size(max = 200)
    private String otherName;

    /** 상대 표시 글자 */
    @Size(max = 200)
    private String otherLabel;

    /** 상대 상자 취소선 여부 */
    @NotNull
    @Size(max = 1)
    private String otherStrikeYn;

}
