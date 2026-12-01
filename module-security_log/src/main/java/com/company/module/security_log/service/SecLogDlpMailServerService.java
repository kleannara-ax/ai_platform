package com.company.module.security_log.service;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.ErrorCode;
import com.company.module.security_log.dto.DlpMailServerResponse;
import com.company.module.security_log.dto.DlpMailServerSaveRequest;
import com.company.module.security_log.entity.SecLogDlpMailServer;
import com.company.module.security_log.repository.SecLogDlpMailServerRepository;
import com.company.module.security_log.support.SecLogMailSecret;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Properties;
import java.util.regex.Pattern;

/**
 * DLP 관리 &gt; 메일 알림 관리 &gt; 메일 서버 설정 (관리자가 화면에서 등록·변경)
 * <ul>
 *   <li>화면에 저장한 값이 있으면 그 값으로 보냄 (서버 재시작·환경 변수 수정 없이 바로 적용)</li>
 *   <li>화면 값이 없으면 예전처럼 서버 환경 변수 (SPRING_MAIL_*, SECLOG_MAIL_FROM, SECLOG_MAIL_ALLOWED_DOMAINS)</li>
 *   <li>로그인 비밀번호는 암호화해서 저장 ({@link SecLogMailSecret}, 키 = SECLOG_MAIL_SECRET_KEY), 화면에는 다시 보내지 않음</li>
 *   <li>회사 메일 도메인도 화면 값 우선 (비우면 환경 변수 값)</li>
 * </ul>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SecLogDlpMailServerService {

    public static final String CONFIG_KEY = "DEFAULT";
    public static final String SRC_SCREEN = "SCREEN";
    public static final String SRC_ENV = "ENV";
    public static final String SRC_NONE = "NONE";
    private static final String DEFAULT_FROM_NAME = "DLP 모니터링";

    private static final Pattern EMAIL = Pattern.compile("^[A-Za-z0-9._%+\\-]+@[A-Za-z0-9.\\-]+\\.[A-Za-z]{2,}$");
    private static final Pattern DOMAIN = Pattern.compile("^[a-z0-9\\-]+(\\.[a-z0-9\\-]+)+$");
    private static final int MAX_DOMAINS = 20;

    private final SecLogDlpMailServerRepository repository;
    private final SecLogMailSecret secret;
    /** 서버 환경 변수(SPRING_MAIL_HOST 등)로 만들어진 메일 발송기 (없으면 null) */
    private final ObjectProvider<JavaMailSender> envMailSender;

    @Value("${SECLOG_MAIL_FROM:${spring.mail.username:}}")
    private String envFromAddr;

    @Value("${SECLOG_MAIL_ALLOWED_DOMAINS:}")
    private String envDomainsRaw;

    /** 화면 설정으로 만든 발송기 (설정이 바뀌면 다시 만듦) */
    private volatile JavaMailSenderImpl cached;
    private volatile String cachedSig;

    // ================================================================== 지금 쓰는 값 (메일 알림 규칙 발송에서 사용)

    private Optional<SecLogDlpMailServer> saved() {
        return repository.findByConfigKeyAndDeletedYn(CONFIG_KEY, SecLogConstants.DELETED_N);
    }

    /** 지금 메일을 보낼 발송기 (화면 값 → 환경 변수 → 없음 null) */
    @Transactional(readOnly = true)
    public JavaMailSender sender() {
        Optional<SecLogDlpMailServer> s = saved();
        if (s.isPresent()) {
            return screenSender(s.get());
        }
        return envMailSender.getIfAvailable();
    }

    /** 보내는 주소 (화면 값 → SECLOG_MAIL_FROM → SMTP 계정) */
    @Transactional(readOnly = true)
    public String fromAddr() {
        return saved().map(SecLogDlpMailServer::getFromAddr).orElse(StringUtils.hasText(envFromAddr) ? envFromAddr : null);
    }

    /** 보내는 사람 이름 */
    @Transactional(readOnly = true)
    public String fromName() {
        return saved().map(s -> StringUtils.hasText(s.getFromName()) ? s.getFromName() : DEFAULT_FROM_NAME).orElse(DEFAULT_FROM_NAME);
    }

    /** 회사 메일 도메인 (화면 값이 있으면 화면 값, 없으면 환경 변수) */
    @Transactional(readOnly = true)
    public List<String> effectiveDomains() {
        String screen = saved().map(SecLogDlpMailServer::getAllowedDomains).orElse(null);
        return StringUtils.hasText(screen) ? parseDomains(screen) : parseDomains(envDomainsRaw);
    }

    /** 지금 보낼 수 있는지 */
    @Transactional(readOnly = true)
    public boolean ready() {
        return sender() != null;
    }

    /** 지금 쓰는 메일 서버 설정이 어디서 왔는지 */
    @Transactional(readOnly = true)
    public String source() {
        return saved().isPresent() ? SRC_SCREEN : envMailSender.getIfAvailable() != null ? SRC_ENV : SRC_NONE;
    }

    // ================================================================== 관리자 화면

    @Transactional(readOnly = true)
    public DlpMailServerResponse get() {
        Optional<SecLogDlpMailServer> o = saved();
        String screenDomains = o.map(SecLogDlpMailServer::getAllowedDomains).orElse(null);
        List<String> eff = effectiveDomains();
        String domSrc = StringUtils.hasText(screenDomains) ? SRC_SCREEN : !eff.isEmpty() ? SRC_ENV : SRC_NONE;
        DlpMailServerResponse.DlpMailServerResponseBuilder b = DlpMailServerResponse.builder()
                .secretKeyReady(secret.ready()).effectiveDomains(eff).domainSource(domSrc).source(source());
        if (o.isEmpty()) {
            boolean env = envMailSender.getIfAvailable() != null;
            return b.saved(false).ready(env)
                    .notReadyReason(env ? null : "메일 서버 정보 없음 - 아래에 입력하고 [저장]")
                    .fromAddr(StringUtils.hasText(envFromAddr) ? envFromAddr : null).build();
        }
        SecLogDlpMailServer s = o.get();
        boolean pwSaved = StringUtils.hasText(s.getSmtpPasswordEnc());
        boolean pwUsable = pwSaved && secret.decrypt(s.getSmtpPasswordEnc()) != null;
        String reason = notReadyReason(s, pwSaved, pwUsable);
        return b.saved(true).ready(reason == null).notReadyReason(reason)
                .smtpHost(s.getSmtpHost()).smtpPort(s.getSmtpPort()).securityType(s.getSecurityType()).authYn(s.getAuthYn())
                .smtpUsername(s.getSmtpUsername()).passwordSaved(pwSaved).passwordUsable(pwUsable)
                .fromAddr(s.getFromAddr()).fromName(s.getFromName()).timeoutSec(s.getTimeoutSec())
                .allowedDomains(s.getAllowedDomains()).lastTestAt(s.getLastTestAt()).lastTestResult(s.getLastTestResult())
                .updatedAt(s.getUpdatedAt() != null ? s.getUpdatedAt() : s.getCreatedAt()).build();
    }

    private String notReadyReason(SecLogDlpMailServer s, boolean pwSaved, boolean pwUsable) {
        if (!"Y".equals(s.getAuthYn())) {
            return null;
        }
        if (!pwSaved) {
            return "로그인을 쓰는데 비밀번호가 저장돼 있지 않음 - 비밀번호를 넣고 [저장]";
        }
        if (!secret.ready()) {
            return "비밀번호 암호화 키(서버 환경 변수 SECLOG_MAIL_SECRET_KEY)가 없어 비밀번호를 쓸 수 없음 - 플랫폼팀에 설정 요청";
        }
        if (!pwUsable) {
            return "저장된 비밀번호를 풀 수 없음 (암호화 키가 바뀐 것으로 보임) - 비밀번호를 다시 넣고 [저장]";
        }
        return null;
    }

    /** 저장 (비밀번호를 비우면 기존 비밀번호 그대로) */
    @Transactional
    public void save(DlpMailServerSaveRequest req, Long userId) {
        Clean c = clean(req);
        SecLogDlpMailServer s = saved().orElse(null);
        String newEnc = null;
        if ("Y".equals(c.authYn) && StringUtils.hasText(req.getSmtpPassword())) {
            newEnc = secret.encrypt(req.getSmtpPassword());
        }
        if ("Y".equals(c.authYn) && newEnc == null && (s == null || !StringUtils.hasText(s.getSmtpPasswordEnc()))) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "로그인을 쓰려면 비밀번호를 입력해 주세요. (로그인 없이 보내는 서버면 '로그인 사용'을 끄세요)");
        }
        if (s == null) {
            repository.save(SecLogDlpMailServer.builder().configKey(CONFIG_KEY).smtpHost(c.host).smtpPort(c.port)
                    .securityType(c.security).authYn(c.authYn).smtpUsername(c.username).smtpPasswordEnc(newEnc)
                    .fromAddr(c.from).fromName(c.fromName).timeoutSec(c.timeout).allowedDomains(c.domains).createdBy(userId).build());
        } else {
            s.update(c.host, c.port, c.security, c.authYn, c.username, newEnc, c.from, c.fromName, c.timeout, c.domains, userId);
        }
        cached = null;
        cachedSig = null;
        log.info("[security_log] 메일 서버 설정 저장 (host={}, port={}, security={}, auth={}, by={})", c.host, c.port, c.security, c.authYn, userId);
    }

    /** [연결 확인] 화면의 지금 입력값으로 접속·로그인만 확인 (메일은 보내지 않음, 저장하지 않음) */
    @Transactional
    public String testConnection(DlpMailServerSaveRequest req, Long userId) {
        Clean c = clean(req);
        String result;
        try {
            build(c, password(req, c)).testConnection();
            result = "연결 확인 성공 - " + c.host + ":" + c.port + " (" + secText(c.security) + ", " + ("Y".equals(c.authYn) ? "로그인 " + c.username : "로그인 없음") + ")";
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            result = "연결 확인 실패 - " + reason(e);
        }
        record(result);
        return result;
    }

    /** [테스트 메일 보내기] 화면의 지금 입력값으로 회사 메일 1곳에 시험 메일 (저장하지 않음) */
    @Transactional
    public String sendTest(DlpMailServerSaveRequest req, Long userId) {
        Clean c = clean(req);
        String to = req.getTestTo() == null ? "" : req.getTestTo().trim();
        if (!EMAIL.matcher(to).matches()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "테스트 메일 받는 주소를 메일 형식으로 1개 입력해 주세요.");
        }
        List<String> doms = StringUtils.hasText(c.domains) ? parseDomains(c.domains) : effectiveDomains();
        if (doms.isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "회사 메일 도메인을 먼저 입력해 주세요. (테스트 메일도 회사 메일로만 보냄)");
        }
        if (!doms.contains(to.substring(to.lastIndexOf('@') + 1).toLowerCase(Locale.ROOT))) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "테스트 메일도 회사 메일로만 보낼 수 있습니다. (@" + String.join(", @", doms) + ")");
        }
        String result;
        try {
            JavaMailSenderImpl sender = build(c, password(req, c));
            MimeMessage m = sender.createMimeMessage();
            MimeMessageHelper h = new MimeMessageHelper(m, false, StandardCharsets.UTF_8.name());
            h.setFrom(new InternetAddress(c.from, StringUtils.hasText(c.fromName) ? c.fromName : DEFAULT_FROM_NAME, StandardCharsets.UTF_8.name()));
            h.setTo(to);
            h.setSubject("[DLP 모니터링] 메일 서버 테스트 메일");
            h.setText("DLP 관리 > 메일 알림 관리 > 메일 서버 설정에서 보낸 테스트 메일입니다.\n\n"
                    + "메일 서버: " + c.host + ":" + c.port + " (" + secText(c.security) + ")\n"
                    + "보낸 시각: " + LocalDateTime.now(com.company.module.security_log.support.SecLogTime.ZONE).withNano(0).toString().replace('T', ' ') + "\n\n"
                    + "이 메일이 보이면 메일 알림을 보낼 수 있습니다.", false);
            sender.send(m);
            result = "테스트 메일 보냄 - " + to;
        } catch (BusinessException e) {
            throw e;
        } catch (Exception e) {
            result = "테스트 메일 실패 - " + reason(e);
        }
        record(result);
        log.info("[security_log] 메일 서버 테스트 메일 by={}: {}", userId, result);
        return result;
    }

    private void record(String result) {
        saved().ifPresent(s -> s.recordTest(cut(result, 1000)));
    }

    // ================================================================== 내부

    /** 화면 입력값 정리·검사 */
    private Clean clean(DlpMailServerSaveRequest req) {
        Clean c = new Clean();
        c.host = req.getSmtpHost().trim();
        c.port = req.getSmtpPort();
        c.security = req.getSecurityType();
        c.authYn = req.getAuthYn();
        c.username = StringUtils.hasText(req.getSmtpUsername()) ? req.getSmtpUsername().trim() : null;
        if ("Y".equals(c.authYn) && c.username == null) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "로그인을 쓰려면 로그인 계정을 입력해 주세요.");
        }
        c.from = req.getFromAddr().trim();
        if (!EMAIL.matcher(c.from).matches()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "보내는 주소를 메일 형식으로 입력해 주세요. (예: dlp-alert@company.co.kr)");
        }
        c.fromName = StringUtils.hasText(req.getFromName()) ? req.getFromName().trim() : null;
        c.timeout = req.getTimeoutSec();
        List<String> doms = parseDomains(req.getAllowedDomains());
        if (StringUtils.hasText(req.getAllowedDomains())) {
            for (String p : req.getAllowedDomains().split("[,;\\s]+")) {
                String d = p.trim().toLowerCase(Locale.ROOT).replaceFirst("^@", "");
                if (!d.isEmpty() && !DOMAIN.matcher(d).matches()) {
                    throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "회사 메일 도메인 형식이 아닙니다: " + p + " (예: company.co.kr)");
                }
            }
        }
        if (doms.size() > MAX_DOMAINS) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "회사 메일 도메인은 " + MAX_DOMAINS + "개까지 입력할 수 있습니다.");
        }
        c.domains = doms.isEmpty() ? null : String.join(", ", doms);
        return c;
    }

    /** 연결 확인·테스트에 쓸 비밀번호 (입력값 → 저장된 값) */
    private String password(DlpMailServerSaveRequest req, Clean c) {
        if (!"Y".equals(c.authYn)) {
            return null;
        }
        if (StringUtils.hasText(req.getSmtpPassword())) {
            return req.getSmtpPassword();
        }
        String enc = saved().map(SecLogDlpMailServer::getSmtpPasswordEnc).orElse(null);
        if (!StringUtils.hasText(enc)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "로그인을 쓰려면 비밀번호를 입력해 주세요.");
        }
        String pw = secret.decrypt(enc);
        if (pw == null) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE,
                    secret.ready() ? "저장된 비밀번호를 풀 수 없습니다 (암호화 키가 바뀐 것으로 보임). 비밀번호를 다시 입력해 주세요."
                            : "비밀번호 암호화 키(SECLOG_MAIL_SECRET_KEY)가 없어 저장된 비밀번호를 쓸 수 없습니다. 비밀번호를 입력해 주세요.");
        }
        return pw;
    }

    /** 저장된 화면 설정 → 발송기 (설정이 같으면 다시 쓰고, 바뀌면 새로 만듦) */
    private JavaMailSender screenSender(SecLogDlpMailServer s) {
        String sig = s.getMailServerId() + "|" + s.getUpdatedAt() + "|" + s.getSmtpPasswordEnc();
        JavaMailSenderImpl c = cached;
        if (c != null && sig.equals(cachedSig)) {
            return c;
        }
        String pw = null;
        if ("Y".equals(s.getAuthYn())) {
            pw = secret.decrypt(s.getSmtpPasswordEnc());
            if (pw == null) {
                return null;
            }
        }
        Clean x = new Clean();
        x.host = s.getSmtpHost();
        x.port = s.getSmtpPort();
        x.security = s.getSecurityType();
        x.authYn = s.getAuthYn();
        x.username = s.getSmtpUsername();
        x.timeout = s.getTimeoutSec();
        c = build(x, pw);
        cached = c;
        cachedSig = sig;
        return c;
    }

    private static JavaMailSenderImpl build(Clean c, String password) {
        JavaMailSenderImpl s = new JavaMailSenderImpl();
        s.setHost(c.host);
        s.setPort(c.port);
        s.setDefaultEncoding(StandardCharsets.UTF_8.name());
        boolean auth = "Y".equals(c.authYn);
        if (auth) {
            s.setUsername(c.username);
            s.setPassword(password);
        }
        String ms = String.valueOf(c.timeout * 1000L);
        Properties p = s.getJavaMailProperties();
        p.put("mail.transport.protocol", "smtp");
        p.put("mail.smtp.auth", String.valueOf(auth));
        p.put("mail.smtp.connectiontimeout", ms);
        p.put("mail.smtp.timeout", ms);
        p.put("mail.smtp.writetimeout", ms);
        if ("STARTTLS".equals(c.security)) {
            p.put("mail.smtp.starttls.enable", "true");
            p.put("mail.smtp.starttls.required", "true");
        } else if ("SSL".equals(c.security)) {
            p.put("mail.smtp.ssl.enable", "true");
        } else {
            p.put("mail.smtp.starttls.enable", "false");
        }
        return s;
    }

    static List<String> parseDomains(String raw) {
        List<String> out = new ArrayList<>();
        if (StringUtils.hasText(raw)) {
            for (String p : raw.split("[,;\\s]+")) {
                String d = p.trim().toLowerCase(Locale.ROOT).replaceFirst("^@", "");
                if (!d.isEmpty() && !out.contains(d)) {
                    out.add(d);
                }
            }
        }
        return out;
    }

    private static String secText(String security) {
        return "SSL".equals(security) ? "SSL" : "STARTTLS".equals(security) ? "STARTTLS" : "암호화 없음";
    }

    /** 실패 사유 한 줄 (가장 안쪽 원인, 비밀번호는 담기지 않음) */
    private static String reason(Exception e) {
        Throwable c = e;
        while (c.getCause() != null && c.getCause() != c) {
            c = c.getCause();
        }
        String msg = c.getMessage() == null ? e.getMessage() : c.getMessage();
        String hint = "";
        String low = (c.getClass().getSimpleName() + " " + msg).toLowerCase(Locale.ROOT);
        if (low.contains("authentication") || low.contains("535") || low.contains("auth")) {
            hint = " (계정·비밀번호 또는 로그인 사용 여부 확인)";
        } else if (low.contains("connect") || low.contains("timed out") || low.contains("unknownhost") || low.contains("refused")) {
            hint = " (서버 주소·포트, 방화벽 확인)";
        } else if (low.contains("ssl") || low.contains("tls") || low.contains("handshake") || low.contains("starttls")) {
            hint = " (암호화 방식·포트 확인)";
        }
        return cut(c.getClass().getSimpleName() + ": " + msg, 700) + hint;
    }

    private static String cut(String v, int max) {
        return v == null ? "" : v.length() > max ? v.substring(0, max) : v;
    }

    private static class Clean {
        String host;
        Integer port;
        String security;
        String authYn;
        String username;
        String from;
        String fromName;
        Integer timeout;
        String domains;
    }
}
