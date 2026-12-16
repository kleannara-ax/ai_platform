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

/** 시나리오에서 고른 설비 (kip_request_scope_equipment) */
@Entity
@Table(name = "kip_request_scope_equipment")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipRequestScopeEquipment extends KipBaseEntity {

    /** 선택 설비 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "SCOPE_EQUIPMENT_ID")
    private Long scopeEquipmentId;

    /** 변경 요청 ID */
    @Column(name = "REQUEST_ID", nullable = false, updatable = false)
    private Long requestId;

    /** 순서 */
    @Column(name = "SEQ_NO", nullable = false)
    private Integer seqNo;

    /** 설비 번호 */
    @Column(name = "PERMIT_NO", nullable = false, length = 30)
    private String permitNo;

    @Builder
    private KipRequestScopeEquipment(Long requestId, Integer seqNo, String permitNo, String createdBy) {
        this.requestId = requestId;
        this.seqNo = seqNo;
        this.permitNo = permitNo;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer seqNo, String permitNo, String updatedBy) {
        this.seqNo = seqNo;
        this.permitNo = permitNo;
        markUpdated(updatedBy);
    }

    /** 소프트 삭제 */
    public void delete(String deletedBy) {
        markDeleted(deletedBy);
    }
}
