package com.company.module.autodrawing.repository;

import com.company.module.autodrawing.entity.AutodrawingProject;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AutodrawingProjectRepository extends JpaRepository<AutodrawingProject, Long> {

    Optional<AutodrawingProject> findByProjectUuid(String projectUuid);

    Optional<AutodrawingProject> findByProjectUuidAndDeletedYn(String projectUuid, String deletedYn);

    List<AutodrawingProject> findByTeamIdAndDeletedYnOrderByProjectIdDesc(String teamId, String deletedYn);
}
