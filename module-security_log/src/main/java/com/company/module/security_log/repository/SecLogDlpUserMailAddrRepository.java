package com.company.module.security_log.repository;

import com.company.module.security_log.entity.SecLogDlpUserMailAddr;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface SecLogDlpUserMailAddrRepository extends JpaRepository<SecLogDlpUserMailAddr, Long> {

    /** USER_KEY 는 UK 라 삭제된 행도 찾아서 다시 씀 */
    Optional<SecLogDlpUserMailAddr> findByUserKey(String userKey);

    List<SecLogDlpUserMailAddr> findByUserKeyInAndDeletedYn(Collection<String> userKeys, String deletedYn);
}
