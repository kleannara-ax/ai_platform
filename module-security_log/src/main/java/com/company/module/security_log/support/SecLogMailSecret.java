package com.company.module.security_log.support;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.ErrorCode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * 메일 서버 로그인 비밀번호 암호화 (AES-256-GCM)
 * - 키 = 서버 환경 변수 SECLOG_MAIL_SECRET_KEY (16자 이상, SHA-256 으로 256비트 키를 만듦)
 * - 저장 값 = "v1:" + Base64(IV 12바이트 + 암호문)
 * - 키가 없으면 암호화(저장) 불가, 키가 바뀌면 복호화 실패 → 화면에서 비밀번호를 다시 넣어야 함
 */
@Slf4j
@Component
public class SecLogMailSecret {

    private static final String PREFIX = "v1:";
    private static final int IV_LEN = 12;
    private static final int TAG_BITS = 128;
    private static final int MIN_KEY_LEN = 16;

    private final SecureRandom random = new SecureRandom();

    @Value("${SECLOG_MAIL_SECRET_KEY:}")
    private String rawKey;

    /** 암호화 키 설정 여부 (16자 이상) */
    public boolean ready() {
        return rawKey != null && rawKey.trim().length() >= MIN_KEY_LEN;
    }

    public String encrypt(String plain) {
        if (!ready()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE,
                    "비밀번호를 저장하려면 서버 환경 변수 SECLOG_MAIL_SECRET_KEY(16자 이상)가 필요합니다. 플랫폼팀에 설정을 요청해 주세요.");
        }
        try {
            byte[] iv = new byte[IV_LEN];
            random.nextBytes(iv);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, key(), new GCMParameterSpec(TAG_BITS, iv));
            byte[] ct = c.doFinal(plain.getBytes(StandardCharsets.UTF_8));
            byte[] out = new byte[iv.length + ct.length];
            System.arraycopy(iv, 0, out, 0, iv.length);
            System.arraycopy(ct, 0, out, iv.length, ct.length);
            return PREFIX + Base64.getEncoder().encodeToString(out);
        } catch (Exception e) {
            throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR, "비밀번호 암호화에 실패했습니다.");
        }
    }

    /** 복호화 (키 없음·키 바뀜·값 손상이면 null) */
    public String decrypt(String enc) {
        if (enc == null || !enc.startsWith(PREFIX) || !ready()) {
            return null;
        }
        try {
            byte[] all = Base64.getDecoder().decode(enc.substring(PREFIX.length()));
            if (all.length <= IV_LEN) {
                return null;
            }
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(TAG_BITS, all, 0, IV_LEN));
            return new String(c.doFinal(all, IV_LEN, all.length - IV_LEN), StandardCharsets.UTF_8);
        } catch (Exception e) {
            log.warn("[security_log] 메일 서버 비밀번호 복호화 실패 (SECLOG_MAIL_SECRET_KEY 가 바뀌었을 수 있음)");
            return null;
        }
    }

    private SecretKeySpec key() throws Exception {
        byte[] k = MessageDigest.getInstance("SHA-256").digest(rawKey.trim().getBytes(StandardCharsets.UTF_8));
        return new SecretKeySpec(k, "AES");
    }
}
