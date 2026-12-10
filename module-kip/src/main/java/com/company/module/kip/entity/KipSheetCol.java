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


/** 시트 열 너비 (kip_sheet_col) */
@Entity
@Table(name = "kip_sheet_col")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipSheetCol extends KipBaseEntity {

    /** 열 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "SHEET_COL_ID")
    private Long sheetColId;

    /** 시트 ID */
    @Column(name = "SHEET_ID", nullable = false, updatable = false)
    private Long sheetId;

    /** 열 번호(0부터) */
    @Column(name = "COL_NO", nullable = false)
    private Integer colNo;

    /** 너비(px) */
    @Column(name = "WIDTH_PX", nullable = false)
    private Integer widthPx;

    @Builder
    private KipSheetCol(Long sheetId, Integer colNo, Integer widthPx, String createdBy) {
        this.sheetId = sheetId;
        this.colNo = colNo;
        this.widthPx = widthPx;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer colNo, Integer widthPx, String updatedBy) {
        this.colNo = colNo;
        this.widthPx = widthPx;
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
