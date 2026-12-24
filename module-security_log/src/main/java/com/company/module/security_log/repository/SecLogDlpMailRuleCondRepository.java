package com.company.module.security_log.repository;

import com.company.module.security_log.entity.SecLogDlpMailRuleCond;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SecLogDlpMailRuleCondRepository extends JpaRepository<SecLogDlpMailRuleCond, Long> {

    /** MAIL_RULE_ID 는 UK 라 삭제된 행도 찾음 */
    Optional<SecLogDlpMailRuleCond> findByMailRuleId(Long mailRuleId);

    List<SecLogDlpMailRuleCond> findByDeletedYn(String deletedYn);
}
