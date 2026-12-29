package com.company.module.steamenergy.repository;

import com.company.module.steamenergy.entity.SteamFluidizedAshVendor;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

/**
 * 유동상 소각재 반출 업체 Repository
 *
 * <p>Table: steam_fluidized_ash_vendor
 */
public interface SteamFluidizedAshVendorRepository extends JpaRepository<SteamFluidizedAshVendor, Long> {

    /** 변경 이력 전체 — 오래된 달부터 (칸 12개라 수십 행 수준) */
    @Query("select e from SteamFluidizedAshVendor e order by e.yearNo asc, e.monthNo asc, e.sheetRowNo asc")
    List<SteamFluidizedAshVendor> findHistory();
}
