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


/** 시트 연결선(화살표) (kip_sheet_connector) */
@Entity
@Table(name = "kip_sheet_connector")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipSheetConnector extends KipBaseEntity {

    /** 연결선 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "CONNECTOR_ID")
    private Long connectorId;

    /** 시트 ID */
    @Column(name = "SHEET_ID", nullable = false, updatable = false)
    private Long sheetId;

    /** 엑셀 안 순서 */
    @Column(name = "SEQ_NO", nullable = false)
    private Integer seqNo;

    /** 시작 열 */
    @Column(name = "FROM_COL", nullable = false)
    private Integer fromCol;

    /** 시작 열 안 위치(px) */
    @Column(name = "FROM_COL_OFF", nullable = false)
    private Integer fromColOff;

    /** 시작 행 */
    @Column(name = "FROM_ROW", nullable = false)
    private Integer fromRow;

    /** 시작 행 안 위치(px) */
    @Column(name = "FROM_ROW_OFF", nullable = false)
    private Integer fromRowOff;

    /** 끝 열 */
    @Column(name = "TO_COL", nullable = false)
    private Integer toCol;

    /** 끝 열 안 위치(px) */
    @Column(name = "TO_COL_OFF", nullable = false)
    private Integer toColOff;

    /** 끝 행 */
    @Column(name = "TO_ROW", nullable = false)
    private Integer toRow;

    /** 끝 행 안 위치(px) */
    @Column(name = "TO_ROW_OFF", nullable = false)
    private Integer toRowOff;

    /** 시작 쪽 화살촉 여부 */
    @Column(name = "ARROW_START_YN", nullable = false, length = 1)
    private String arrowStartYn;

    /** 끝 쪽 화살촉 여부 */
    @Column(name = "ARROW_END_YN", nullable = false, length = 1)
    private String arrowEndYn;

    /** 점선 여부 */
    @Column(name = "DASHED_YN", nullable = false, length = 1)
    private String dashedYn;

    /** 좌우 뒤집힘 여부 */
    @Column(name = "FLIP_H_YN", nullable = false, length = 1)
    private String flipHYn;

    /** 상하 뒤집힘 여부 */
    @Column(name = "FLIP_V_YN", nullable = false, length = 1)
    private String flipVYn;

    /** 꺾인 선 여부 */
    @Column(name = "BENT_YN", nullable = false, length = 1)
    private String bentYn;

    /** 교차 구간 반원(원호 도형) 여부 */
    @Column(name = "ARC_YN", nullable = false, length = 1)
    private String arcYn;

    @Builder
    private KipSheetConnector(Long sheetId, Integer seqNo, Integer fromCol, Integer fromColOff, Integer fromRow, Integer fromRowOff, Integer toCol, Integer toColOff, Integer toRow, Integer toRowOff, String arrowStartYn, String arrowEndYn, String dashedYn, String flipHYn, String flipVYn, String bentYn, String arcYn, String createdBy) {
        this.sheetId = sheetId;
        this.seqNo = seqNo;
        this.fromCol = fromCol;
        this.fromColOff = fromColOff;
        this.fromRow = fromRow;
        this.fromRowOff = fromRowOff;
        this.toCol = toCol;
        this.toColOff = toColOff;
        this.toRow = toRow;
        this.toRowOff = toRowOff;
        this.arrowStartYn = arrowStartYn;
        this.arrowEndYn = arrowEndYn;
        this.dashedYn = dashedYn;
        this.flipHYn = flipHYn;
        this.flipVYn = flipVYn;
        this.bentYn = bentYn;
        this.arcYn = arcYn == null ? "N" : arcYn;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer seqNo, Integer fromCol, Integer fromColOff, Integer fromRow, Integer fromRowOff, Integer toCol, Integer toColOff, Integer toRow, Integer toRowOff, String arrowStartYn, String arrowEndYn, String dashedYn, String flipHYn, String flipVYn, String bentYn, String arcYn, String updatedBy) {
        this.seqNo = seqNo;
        this.fromCol = fromCol;
        this.fromColOff = fromColOff;
        this.fromRow = fromRow;
        this.fromRowOff = fromRowOff;
        this.toCol = toCol;
        this.toColOff = toColOff;
        this.toRow = toRow;
        this.toRowOff = toRowOff;
        this.arrowStartYn = arrowStartYn;
        this.arrowEndYn = arrowEndYn;
        this.dashedYn = dashedYn;
        this.flipHYn = flipHYn;
        this.flipVYn = flipVYn;
        this.bentYn = bentYn;
        this.arcYn = arcYn == null ? "N" : arcYn;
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
