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

    /** 마지막으로 바꾼 변경 요청 ID */
    @Column(name = "REQUEST_ID")
    private Long requestId;

    @Builder
    private KipDesignEquipmentEdit(String permitNo, String editName, String editItemNo, String editCapacity, String editCount, Long requestId, String createdBy) {
        this.permitNo = permitNo;
        this.editName = editName;
        this.editItemNo = editItemNo;
        this.editCapacity = editCapacity;
        this.editCount = editCount;
        this.requestId = requestId;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(String permitNo, String editName, String editItemNo, String editCapacity, String editCount, Long requestId, String updatedBy) {
        this.permitNo = permitNo;
        this.editName = editName;
        this.editItemNo = editItemNo;
        this.editCapacity = editCapacity;
        this.editCount = editCount;
        this.requestId = requestId;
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
