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

/** 공정도 유량 문구 (kip_sheet_flow) */
@Entity
@Table(name = "kip_sheet_flow")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipSheetFlow extends KipBaseEntity {

    /** 유량 문구 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "FLOW_ID")
    private Long flowId;

    /** 시트 ID */
    @Column(name = "SHEET_ID", nullable = false, updatable = false)
    private Long sheetId;

    /** 셀 위치 */
    @Column(name = "CELL_REF", nullable = false, length = 10)
    private String cellRef;

    /** 엑셀에 적힌 글자 */
    @Column(name = "FLOW_TEXT", nullable = false, length = 300)
    private String flowText;

    /** 물질명 */
    @Column(name = "MATERIAL", length = 100)
    private String material;

    /** 유량 */
    @Column(name = "AMOUNT", precision = 18, scale = 6)
    private BigDecimal amount;

    /** 단위 */
    @Column(name = "UNIT", length = 20)
    private String unit;

    /** 덧붙인 말 */
    @Column(name = "REMARK", length = 300)
    private String remark;

    /** 분류(in/out/treat/internal/note/unknown) */
    @Column(name = "DIR", nullable = false, length = 10)
    private String dir;

    /** 분류 근거 */
    @Column(name = "METHOD", length = 100)
    private String method;

    /** 문구가 딸린 설비 번호 */
    @Column(name = "OWNER_PERMIT_NO", length = 30)
    private String ownerPermitNo;

    /** 문구가 딸린 설비의 셀 위치 */
    @Column(name = "OWNER_CELL_REF", length = 10)
    private String ownerCellRef;

    /** (필요시) 여부 */
    @Column(name = "STANDBY_YN", nullable = false, length = 1)
    private String standbyYn;

    /** 취소선 여부 */
    @Column(name = "STRIKE_YN", nullable = false, length = 1)
    private String strikeYn;

    /** 글자 색 */
    @Column(name = "FONT_COLOR", length = 7)
    private String fontColor;

    /** 폐쇄 표시 여부 */
    @Column(name = "CLOSED_YN", nullable = false, length = 1)
    private String closedYn;

    /** 중복 문구 여부 */
    @Column(name = "DUPLICATE_YN", nullable = false, length = 1)
    private String duplicateYn;

    /** 유입 줄기 구분 */
    @Column(name = "IN_STREAM", length = 20)
    private String inStream;

    /** 합류 여부 */
    @Column(name = "JOINS_YN", nullable = false, length = 1)
    private String joinsYn;

    /** 지나가는 문구 여부 */
    @Column(name = "PASSING_YN", nullable = false, length = 1)
    private String passingYn;

    /** 위쪽 방향 여부 */
    @Column(name = "UPWARD_YN", nullable = false, length = 1)
    private String upwardYn;

    /** 상대(유입원·유출처) 상자 있음 여부 */
    @Column(name = "OTHER_YN", nullable = false, length = 1)
    private String otherYn;

    /** 상대 공정번호 */
    @Column(name = "OTHER_CODE", length = 30)
    private String otherCode;

    /** 상대 명칭 */
    @Column(name = "OTHER_NAME", length = 200)
    private String otherName;

    /** 상대 표시 글자 */
    @Column(name = "OTHER_LABEL", length = 200)
    private String otherLabel;

    /** 상대 상자 취소선 여부 */
    @Column(name = "OTHER_STRIKE_YN", nullable = false, length = 1)
    private String otherStrikeYn;

    @Builder
    private KipSheetFlow(Long sheetId, String cellRef, String flowText, String material, BigDecimal amount, String unit, String remark, String dir, String method, String ownerPermitNo, String ownerCellRef, String standbyYn, String strikeYn, String fontColor, String closedYn, String duplicateYn, String inStream, String joinsYn, String passingYn, String upwardYn, String otherYn, String otherCode, String otherName, String otherLabel, String otherStrikeYn, String createdBy) {
        this.sheetId = sheetId;
        this.cellRef = cellRef;
        this.flowText = flowText;
        this.material = material;
        this.amount = amount;
        this.unit = unit;
        this.remark = remark;
        this.dir = dir;
        this.method = method;
        this.ownerPermitNo = ownerPermitNo;
        this.ownerCellRef = ownerCellRef;
        this.standbyYn = standbyYn;
        this.strikeYn = strikeYn;
        this.fontColor = fontColor;
        this.closedYn = closedYn;
        this.duplicateYn = duplicateYn;
        this.inStream = inStream;
        this.joinsYn = joinsYn;
        this.passingYn = passingYn;
        this.upwardYn = upwardYn;
        this.otherYn = otherYn;
        this.otherCode = otherCode;
        this.otherName = otherName;
        this.otherLabel = otherLabel;
        this.otherStrikeYn = otherStrikeYn;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(String cellRef, String flowText, String material, BigDecimal amount, String unit, String remark, String dir, String method, String ownerPermitNo, String ownerCellRef, String standbyYn, String strikeYn, String fontColor, String closedYn, String duplicateYn, String inStream, String joinsYn, String passingYn, String upwardYn, String otherYn, String otherCode, String otherName, String otherLabel, String otherStrikeYn, String updatedBy) {
        this.cellRef = cellRef;
        this.flowText = flowText;
        this.material = material;
        this.amount = amount;
        this.unit = unit;
        this.remark = remark;
        this.dir = dir;
        this.method = method;
        this.ownerPermitNo = ownerPermitNo;
        this.ownerCellRef = ownerCellRef;
        this.standbyYn = standbyYn;
        this.strikeYn = strikeYn;
        this.fontColor = fontColor;
        this.closedYn = closedYn;
        this.duplicateYn = duplicateYn;
        this.inStream = inStream;
        this.joinsYn = joinsYn;
        this.passingYn = passingYn;
        this.upwardYn = upwardYn;
        this.otherYn = otherYn;
        this.otherCode = otherCode;
        this.otherName = otherName;
        this.otherLabel = otherLabel;
        this.otherStrikeYn = otherStrikeYn;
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
