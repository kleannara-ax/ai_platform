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


/** 시트 칸 모양 종류 (kip_sheet_style) */
@Entity
@Table(name = "kip_sheet_style")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipSheetStyle extends KipBaseEntity {

    /** 모양 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "SHEET_STYLE_ID")
    private Long sheetStyleId;

    /** 시트 ID */
    @Column(name = "SHEET_ID", nullable = false, updatable = false)
    private Long sheetId;

    /** 시트 안 모양 번호 */
    @Column(name = "STYLE_NO", nullable = false)
    private Integer styleNo;

    /** 채우기 색 */
    @Column(name = "FILL_COLOR", length = 7)
    private String fillColor;

    /** 테두리(왼1 위2 오른4 아래8) */
    @Column(name = "BORDER_MASK", nullable = false)
    private Integer borderMask;

    /** 글자 크기(px) */
    @Column(name = "FONT_SIZE_PX", nullable = false)
    private Integer fontSizePx;

    /** 굵게 여부 */
    @Column(name = "BOLD_YN", nullable = false, length = 1)
    private String boldYn;

    /** 정렬(c/r/l) */
    @Column(name = "ALIGN", length = 1)
    private String align;

    /** 취소선 여부 */
    @Column(name = "STRIKE_YN", nullable = false, length = 1)
    private String strikeYn;

    /** 글자 색 */
    @Column(name = "FONT_COLOR", length = 7)
    private String fontColor;

    /** 셀에 맞춤 여부 */
    @Column(name = "SHRINK_YN", nullable = false, length = 1)
    private String shrinkYn;

    @Builder
    private KipSheetStyle(Long sheetId, Integer styleNo, String fillColor, Integer borderMask, Integer fontSizePx, String boldYn, String align, String strikeYn, String fontColor, String shrinkYn, String createdBy) {
        this.sheetId = sheetId;
        this.styleNo = styleNo;
        this.fillColor = fillColor;
        this.borderMask = borderMask;
        this.fontSizePx = fontSizePx;
        this.boldYn = boldYn;
        this.align = align;
        this.strikeYn = strikeYn;
        this.fontColor = fontColor;
        this.shrinkYn = shrinkYn;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer styleNo, String fillColor, Integer borderMask, Integer fontSizePx, String boldYn, String align, String strikeYn, String fontColor, String shrinkYn, String updatedBy) {
        this.styleNo = styleNo;
        this.fillColor = fillColor;
        this.borderMask = borderMask;
        this.fontSizePx = fontSizePx;
        this.boldYn = boldYn;
        this.align = align;
        this.strikeYn = strikeYn;
        this.fontColor = fontColor;
        this.shrinkYn = shrinkYn;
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
