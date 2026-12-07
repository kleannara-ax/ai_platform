package com.company.module.security_log.repository;

import com.company.module.security_log.entity.SecLogDlpAiMailLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SecLogDlpAiMailLogRepository extends JpaRepository<SecLogDlpAiMailLog, Long> {

    List<SecLogDlpAiMailLog> findByTargetYmAndDeletedYnOrderByTryAtAsc(String targetYm, String deletedYn);

    List<SecLogDlpAiMailLog> findTop300ByDeletedYnOrderByTryAtDescAiMailLogIdDesc(String deletedYn);

    List<SecLogDlpAiMailLog> findTop300ByMailRuleIdAndDeletedYnOrderByTryAtDescAiMailLogIdDesc(Long mailRuleId, String deletedYn);

    long countByMailRuleIdAndSendStatusAndDeletedYn(Long mailRuleId, String sendStatus, String deletedYn);
}
