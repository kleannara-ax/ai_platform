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


/** 설비 블록의 줄 (kip_sheet_block_line) */
@Entity
@Table(name = "kip_sheet_block_line")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipSheetBlockLine extends KipBaseEntity {

    /** 줄 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "BLOCK_LINE_ID")
    private Long blockLineId;

    /** 블록 ID */
    @Column(name = "BLOCK_ID", nullable = false, updatable = false)
    private Long blockId;

    /** 줄 순서 */
    @Column(name = "LINE_NO", nullable = false)
    private Integer lineNo;

    /** 줄 글자 */
    @Column(name = "LINE_TEXT", nullable = false, length = 300)
    private String lineText;

    @Builder
    private KipSheetBlockLine(Long blockId, Integer lineNo, String lineText, String createdBy) {
        this.blockId = blockId;
        this.lineNo = lineNo;
        this.lineText = lineText;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer lineNo, String lineText, String updatedBy) {
        this.lineNo = lineNo;
        this.lineText = lineText;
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
