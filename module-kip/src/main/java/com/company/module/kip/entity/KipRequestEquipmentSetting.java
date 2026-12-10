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


/** 변경 요청의 기존 설비 설정 (kip_request_equipment_setting) */
@Entity
@Table(name = "kip_request_equipment_setting")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipRequestEquipmentSetting extends KipBaseEntity {

    /** 설비 설정 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "EQUIPMENT_SETTING_ID")
    private Long equipmentSettingId;

    /** 변경 요청 ID */
    @Column(name = "REQUEST_ID", nullable = false, updatable = false)
    private Long requestId;

    /** 설비 번호 */
    @Column(name = "PERMIT_NO", nullable = false, length = 30)
    private String permitNo;

    /** 총유입 유지 여부 */
    @Column(name = "KEEP_IN_YN", nullable = false, length = 1)
    private String keepInYn;

    /** 총유출 유지 여부 */
    @Column(name = "KEEP_OUT_YN", nullable = false, length = 1)
    private String keepOutYn;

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

    @Builder
    private KipRequestEquipmentSetting(Long requestId, String permitNo, String keepInYn, String keepOutYn, String editName, String editItemNo, String editCapacity, String editCount, String createdBy) {
        this.requestId = requestId;
        this.permitNo = permitNo;
        this.keepInYn = keepInYn;
        this.keepOutYn = keepOutYn;
        this.editName = editName;
        this.editItemNo = editItemNo;
        this.editCapacity = editCapacity;
        this.editCount = editCount;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(String permitNo, String keepInYn, String keepOutYn, String editName, String editItemNo, String editCapacity, String editCount, String updatedBy) {
        this.permitNo = permitNo;
        this.keepInYn = keepInYn;
        this.keepOutYn = keepOutYn;
        this.editName = editName;
        this.editItemNo = editItemNo;
        this.editCapacity = editCapacity;
        this.editCount = editCount;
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
