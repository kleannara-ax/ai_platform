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


/** 시트 행 높이 (kip_sheet_row) */
@Entity
@Table(name = "kip_sheet_row")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipSheetRow extends KipBaseEntity {

    /** 행 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "SHEET_ROW_ID")
    private Long sheetRowId;

    /** 시트 ID */
    @Column(name = "SHEET_ID", nullable = false, updatable = false)
    private Long sheetId;

    /** 행 번호 */
    @Column(name = "ROW_NO", nullable = false)
    private Integer rowNo;

    /** 높이(px) */
    @Column(name = "HEIGHT_PX", nullable = false)
    private Integer heightPx;

    @Builder
    private KipSheetRow(Long sheetId, Integer rowNo, Integer heightPx, String createdBy) {
        this.sheetId = sheetId;
        this.rowNo = rowNo;
        this.heightPx = heightPx;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer rowNo, Integer heightPx, String updatedBy) {
        this.rowNo = rowNo;
        this.heightPx = heightPx;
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
