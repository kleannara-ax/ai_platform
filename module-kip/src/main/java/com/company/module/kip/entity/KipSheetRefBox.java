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


/** 시트 유입원·유출처 상자 자리 (kip_sheet_ref_box) */
@Entity
@Table(name = "kip_sheet_ref_box")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipSheetRefBox extends KipBaseEntity {

    /** 상자 자리 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "REF_BOX_ID")
    private Long refBoxId;

    /** 시트 ID */
    @Column(name = "SHEET_ID", nullable = false, updatable = false)
    private Long sheetId;

    /** 쪽(left/final 등) */
    @Column(name = "SIDE", nullable = false, length = 10)
    private String side;

    /** 열 번호 */
    @Column(name = "COL_NO", nullable = false)
    private Integer colNo;

    /** 시작 행 */
    @Column(name = "ROW_FROM", nullable = false)
    private Integer rowFrom;

    /** 끝 행 */
    @Column(name = "ROW_TO", nullable = false)
    private Integer rowTo;

    @Builder
    private KipSheetRefBox(Long sheetId, String side, Integer colNo, Integer rowFrom, Integer rowTo, String createdBy) {
        this.sheetId = sheetId;
        this.side = side;
        this.colNo = colNo;
        this.rowFrom = rowFrom;
        this.rowTo = rowTo;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(String side, Integer colNo, Integer rowFrom, Integer rowTo, String updatedBy) {
        this.side = side;
        this.colNo = colNo;
        this.rowFrom = rowFrom;
        this.rowTo = rowTo;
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
