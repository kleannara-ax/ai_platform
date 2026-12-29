package com.company.module.steamenergy.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.SQLRestriction;

import java.time.LocalDateTime;
import java.time.ZoneId;

/**
 * 유동상 소각재 반출 업체 — 업체가 바뀐 달의 칸별 이름. 다음 변경이 있을 때까지 뒤 달에도 이어진다.
 * 한 번도 바꾸지 않은 칸은 행이 없고 서식의 기본 이름을 쓴다.
 *
 * <p>화면: 유동상 운영내역 › 세부 운영내역 › SRF 소각재 (unit-fluidized-detail.html)
 * <p>Table: steam_fluidized_ash_vendor
 * <p>PK: ASH_VENDOR_ID, UNIQUE: (YEAR_NO, MONTH_NO, SHEET_ROW_NO)
 */
@Entity
@Table(name = "steam_fluidized_ash_vendor")
@SQLRestriction("DELETED_YN = 'N'")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Builder
@AllArgsConstructor(access = AccessLevel.PRIVATE)
public class SteamFluidizedAshVendor {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ASH_VENDOR_ID")
    private Long ashVendorId;

    @Column(name = "YEAR_NO", nullable = false)
    private Integer yearNo;

    @Column(name = "MONTH_NO", nullable = false)
    private Integer monthNo;

    /** 서식 행 번호 — 비산재 50~57, 바닥재 59~62 */
    @Column(name = "SHEET_ROW_NO", nullable = false)
    private Integer sheetRowNo;

    /** 업체명. null 이면 이 달부터 쓰지 않는 칸 */
    @Column(name = "VENDOR_NAME", length = 100)
    private String vendorName;

    @Column(name = "CREATED_AT", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "UPDATED_AT")
    private LocalDateTime updatedAt;

    @Column(name = "CREATED_BY")
    private Long createdBy;

    @Column(name = "UPDATED_BY")
    private Long updatedBy;

    @Column(name = "DELETED_YN", nullable = false, length = 1)
    private String deletedYn;

    @Column(name = "DELETED_AT")
    private LocalDateTime deletedAt;

    @Column(name = "DELETED_BY")
    private Long deletedBy;

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");

    @PrePersist
    protected void onCreate() {
        this.createdAt = LocalDateTime.now(KST);
        if (this.deletedYn == null) this.deletedYn = "N";
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now(KST);
    }

    public void rename(String vendorName) {
        this.vendorName = vendorName;
    }
}
