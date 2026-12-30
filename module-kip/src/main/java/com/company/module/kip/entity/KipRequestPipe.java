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

/** 변경 요청의 신규 배관 (kip_request_pipe) */
@Entity
@Table(name = "kip_request_pipe")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipRequestPipe extends KipBaseEntity {

    /** 신규 배관 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "REQUEST_PIPE_ID")
    private Long requestPipeId;

    /** 변경 요청 ID */
    @Column(name = "REQUEST_ID", nullable = false, updatable = false)
    private Long requestId;

    /** 순서 */
    @Column(name = "SEQ_NO", nullable = false)
    private Integer seqNo;

    /** 배관 고유 번호 */
    @Column(name = "PIPE_UID", nullable = false, length = 40)
    private String pipeUid;

    /** 출발 설비(비면 외부 유입) */
    @Column(name = "FROM_PERMIT_NO", length = 30)
    private String fromPermitNo;

    /** 도착 설비(비면 외부 배출) */
    @Column(name = "TO_PERMIT_NO", length = 30)
    private String toPermitNo;

    /** 출발 쪽 표시 글자 */
    @Column(name = "FROM_LABEL", length = 200)
    private String fromLabel;

    /** 도착 쪽 표시 글자 */
    @Column(name = "TO_LABEL", length = 200)
    private String toLabel;

    /** 물질명 */
    @Column(name = "MATERIAL", length = 100)
    private String material;

    /** 유량 */
    @Column(name = "AMOUNT", precision = 18, scale = 6)
    private BigDecimal amount;

    /** 경유 표시 */
    @Column(name = "VIA_TEXT", length = 100)
    private String viaText;

    /** 문구를 적을 자리(시트!셀). 이미 그려진 화살표 옆에 유량 문구만 적는 연결 */
    @Column(name = "LABEL_CELL", length = 150)
    private String labelCell;

    /** 상자를 놓은 설비 */
    @Column(name = "BOX_EQUIPMENT_NO", length = 30)
    private String boxEquipmentNo;

    /** 상자 쪽(in/out) */
    @Column(name = "BOX_SIDE", length = 5)
    private String boxSide;

    /** 상자 행 */
    @Column(name = "BOX_ROW")
    private Integer boxRow;

    /** 상자 칸 */
    @Column(name = "BOX_LANE", length = 20)
    private String boxLane;

    /** 상자 글자 시트명 */
    @Column(name = "BOX_TEXT_SHEET", length = 100)
    private String boxTextSheet;

    /** 상자 글자 인허가 번호 */
    @Column(name = "BOX_TEXT_ITEM_NO", length = 100)
    private String boxTextItemNo;

    /** 상자 글자 설비 목적 */
    @Column(name = "BOX_TEXT_PURPOSE", length = 200)
    private String boxTextPurpose;

    /** 배치 대기 여부 (Y: 엑셀로 올렸지만 아직 시트에 놓지 않음) */
    @Column(name = "WAITING_YN", nullable = false, length = 1)
    private String waitingYn;

    @Builder
    private KipRequestPipe(Long requestId, Integer seqNo, String pipeUid, String fromPermitNo, String toPermitNo, String fromLabel, String toLabel, String material, BigDecimal amount, String viaText, String labelCell, String boxEquipmentNo, String boxSide, Integer boxRow, String boxLane, String boxTextSheet, String boxTextItemNo, String boxTextPurpose, String waitingYn, String createdBy) {
        this.requestId = requestId;
        this.seqNo = seqNo;
        this.pipeUid = pipeUid;
        this.fromPermitNo = fromPermitNo;
        this.toPermitNo = toPermitNo;
        this.fromLabel = fromLabel;
        this.toLabel = toLabel;
        this.material = material;
        this.amount = amount;
        this.viaText = viaText;
        this.labelCell = labelCell;
        this.boxEquipmentNo = boxEquipmentNo;
        this.boxSide = boxSide;
        this.boxRow = boxRow;
        this.boxLane = boxLane;
        this.boxTextSheet = boxTextSheet;
        this.boxTextItemNo = boxTextItemNo;
        this.boxTextPurpose = boxTextPurpose;
        this.waitingYn = waitingYn;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer seqNo, String pipeUid, String fromPermitNo, String toPermitNo, String fromLabel, String toLabel, String material, BigDecimal amount, String viaText, String labelCell, String boxEquipmentNo, String boxSide, Integer boxRow, String boxLane, String boxTextSheet, String boxTextItemNo, String boxTextPurpose, String waitingYn, String updatedBy) {
        this.seqNo = seqNo;
        this.pipeUid = pipeUid;
        this.fromPermitNo = fromPermitNo;
        this.toPermitNo = toPermitNo;
        this.fromLabel = fromLabel;
        this.toLabel = toLabel;
        this.material = material;
        this.amount = amount;
        this.viaText = viaText;
        this.labelCell = labelCell;
        this.boxEquipmentNo = boxEquipmentNo;
        this.boxSide = boxSide;
        this.boxRow = boxRow;
        this.boxLane = boxLane;
        this.boxTextSheet = boxTextSheet;
        this.boxTextItemNo = boxTextItemNo;
        this.boxTextPurpose = boxTextPurpose;
        this.waitingYn = waitingYn;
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
