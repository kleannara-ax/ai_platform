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


/** 확정 설계의 설비 정보 수정 (kip_design_equipment_edit) */
@Entity
@Table(name = "kip_design_equipment_edit")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipDesignEquipmentEdit extends KipBaseEntity {

    /** 설비 수정 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "DESIGN_EDIT_ID")
    private Long designEditId;

    /** 설비 번호 */
    @Column(name = "PERMIT_NO", nullable = false, length = 30)
    private String permitNo;

    /** 고친 시설명 */
    @Column(name = "EDIT_NAME", length = 200)
    private String editName;

    /** 고친 ItemNo */
    @Column(name = "EDIT_ITEM_NO", length = 50)
    private String editItemNo;

    /** 고친 용량 */
    @Column(name = "EDIT_CAPACITY", length = 50)
    private String editCapacity;

    /** 고친 수량 */
    @Column(name = "EDIT_COUNT", length = 20)
    private String editCount;

    /** 고친 폐수 배출 번호 */
    @Column(name = "EDIT_WW_CODE", length = 30)
    private String editWwCode;

    /** 고친 폐기물 배출 번호 */
    @Column(name = "EDIT_WASTE_CODE", length = 30)
    private String editWasteCode;

    /** 고친 소음진동 배출 번호 */
    @Column(name = "EDIT_NOISE_CODE", length = 30)
    private String editNoiseCode;

    /** 고친 대기 배출 번호 */
    @Column(name = "EDIT_AIR_CODE", length = 30)
    private String editAirCode;

    /** 옮긴 자리 파일 */
    @Column(name = "MOVE_FILE", length = 200)
    private String moveFile;

    /** 옮긴 자리 시트 */
    @Column(name = "MOVE_SHEET", length = 100)
    private String moveSheet;

    /** 옮긴 자리(이 설비 다음) */
    @Column(name = "MOVE_AFTER", length = 30)
    private String moveAfter;

    /** 옮긴 자리 구역 */
    @Column(name = "MOVE_ZONE", length = 10)
    private String moveZone;

    /** 마지막으로 바꾼 변경 요청 ID */
    @Column(name = "REQUEST_ID")
    private Long requestId;

    /** 물질수지 미계산 시설 여부(확정) */
    @Column(name = "NO_BALANCE_YN", nullable = false, length = 1)
    private String noBalanceYn;

    /** 폐쇄된 설비 여부(확정) */
    @Column(name = "CLOSED_YN", nullable = false, length = 1)
    private String closedYn;

    @Builder
    private KipDesignEquipmentEdit(String permitNo, String editName, String editItemNo, String editCapacity, String editCount, String editWwCode, String editWasteCode, String editNoiseCode, String editAirCode, String moveFile, String moveSheet, String moveAfter, String moveZone, Long requestId, String noBalanceYn, String closedYn, String createdBy) {
        this.permitNo = permitNo;
        this.editName = editName;
        this.editItemNo = editItemNo;
        this.editCapacity = editCapacity;
        this.editCount = editCount;
        this.editWwCode = editWwCode;
        this.editWasteCode = editWasteCode;
        this.editNoiseCode = editNoiseCode;
        this.editAirCode = editAirCode;
        this.moveFile = moveFile;
        this.moveSheet = moveSheet;
        this.moveAfter = moveAfter;
        this.moveZone = moveZone;
        this.requestId = requestId;
        this.noBalanceYn = noBalanceYn;
        this.closedYn = closedYn;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(String permitNo, String editName, String editItemNo, String editCapacity, String editCount, String editWwCode, String editWasteCode, String editNoiseCode, String editAirCode, String moveFile, String moveSheet, String moveAfter, String moveZone, Long requestId, String noBalanceYn, String closedYn, String updatedBy) {
        this.permitNo = permitNo;
        this.editName = editName;
        this.editItemNo = editItemNo;
        this.editCapacity = editCapacity;
        this.editCount = editCount;
        this.editWwCode = editWwCode;
        this.editWasteCode = editWasteCode;
        this.editNoiseCode = editNoiseCode;
        this.editAirCode = editAirCode;
        this.moveFile = moveFile;
        this.moveSheet = moveSheet;
        this.moveAfter = moveAfter;
        this.moveZone = moveZone;
        this.requestId = requestId;
        this.noBalanceYn = noBalanceYn;
        this.closedYn = closedYn;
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
