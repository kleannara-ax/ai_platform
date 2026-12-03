package com.company.module.autodrawing.repository;

import com.company.module.autodrawing.entity.AutodrawingChainGearBoss;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface AutodrawingChainGearBossRepository extends JpaRepository<AutodrawingChainGearBoss, Long> {

    List<AutodrawingChainGearBoss> findByChainGearIdAndDeletedYn(Long chainGearId, String deletedYn);

    List<AutodrawingChainGearBoss> findByChainGearIdInAndDeletedYn(Collection<Long> chainGearIds, String deletedYn);
}
