package com.company.module.security_log.repository;

import com.company.module.security_log.entity.SecLogDlpMailServer;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface SecLogDlpMailServerRepository extends JpaRepository<SecLogDlpMailServer, Long> {

    Optional<SecLogDlpMailServer> findByConfigKeyAndDeletedYn(String configKey, String deletedYn);
}
