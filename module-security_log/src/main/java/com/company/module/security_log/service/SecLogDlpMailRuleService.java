package com.company.module.security_log.service;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.EntityNotFoundException;
import com.company.core.common.exception.ErrorCode;
import com.company.module.security_log.dto.DlpMailRuleResponse;
import com.company.module.security_log.dto.DlpMailRuleSaveRequest;
import com.company.module.security_log.dto.DlpMailSendLogResponse;
import com.company.module.security_log.entity.SecLogDlpAiMailLog;
import com.company.module.security_log.entity.SecLogDlpKakaoApproval;
import com.company.module.security_log.entity.SecLogDlpMailRule;
import com.company.module.security_log.entity.SecLogDlpMailRuleCond;
import com.company.module.security_log.entity.SecLogDlpMailSendLog;
import com.company.module.security_log.repository.SecLogDlpAiMailLogRepository;
import com.company.module.security_log.repository.SecLogDlpMailRuleCondRepository;
import com.company.module.security_log.repository.SecLogDlpMailRuleRepository;
import com.company.module.security_log.repository.SecLogDlpMailSendLogRepository;
import com.company.module.security_log.support.SecLogTime;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.locks.ReentrantLock;
import java.util.regex.Pattern;

/**
 * DLP 관리 &gt; 메일 알림 관리 - 메일 알림 규칙 (규칙 여러 개, 화면 [규칙 추가]에서 대상 종류를 골라 직접 만듦)
 * <p>대상 종류 (24_dlp_mail_rule_cond.sql): 자동 = 카카오톡 승인 종료(KAKAO_END) / 시작(KAKAO_START),
 * 직접 [메일 보내기] = 카카오톡 미승인(KAKAO_UNAPPROVED) / USB 미등록(USB_UNREG) / 장기 미접속(PI_OFFLINE) / 생성형 AI 위험도(AI_RISK)
 * - 직접 보내는 종류는 {@link SecLogDlpAiMailService} 에서 대상 월·대상자를 골라 보냄. 아래는 자동 종류 설명</p>
 * <ul>
 *   <li>규칙마다: 보내는 날 = 신청 종료일 + N일, 매일 보내는 시각, 받는 사람·참조, 제목·본문(자리표시)</li>
 *   <li>대상: 같은 사람(부서+이름)의 최신 '신청중' 건 중 오늘 ≥ 보내는 날 이고, 보내는 날 ≥ 규칙의 보내기 시작일 (퇴사 처리한 사람은 제외)</li>
 *   <li>신청 종료일이 같은 사람은 메일 1통에 모두 담아 보냄 (본문의 '사람마다' 자리표시가 들어간 줄은 사람 수만큼 반복)</li>
 *   <li>규칙 1개 x 승인 건 1개당 한 번만 보냄 (SENT), 실패(FAIL)는 다음 실행 때 다시 시도</li>
 *   <li>메일 서버(SMTP)는 관리자가 화면(메일 서버 설정)에서 등록 ({@link SecLogDlpMailServerService}),
 *       화면 값이 없으면 서버 환경 변수 SPRING_MAIL_HOST 등 - 둘 다 없으면 보내지 않고 '대기'로 둠</li>
 *   <li>받는 사람·참조는 회사 메일만 (화면의 회사 메일 도메인, 없으면 환경 변수 SECLOG_MAIL_ALLOWED_DOMAINS) - 저장할 때 막고, 보낼 때 한 번 더 막음.
 *       도메인을 넣지 않으면 규칙은 저장되지만 아무 데도 보내지 않음('대기')</li>
 *   <li>받는 사람이 없으면 규칙을 켤 수 없음 (꺼진 상태로만 저장)</li>
 * </ul>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SecLogDlpMailRuleService {

    private static final Pattern EMAIL = Pattern.compile("^[A-Za-z0-9._%+\\-]+@[A-Za-z0-9.\\-]+\\.[A-Za-z]{2,}$");
    private static final int MAX_ADDRS = 20;
    private static final int MAX_RULES = 20;
    /** 생성형 AI 위험도 상 알림 규칙 (22_dlp_ai_mail.sql, 수동 전용 - 자동 실행·[지금 보내기] 없음, 보고서 06 / [메일 보내기]에서 보냄) */
    public static final String AI_HIGH = "AI_HIGH";

    // ---- 대상 종류 (24_dlp_mail_rule_cond.sql TARGET_KIND)
    public static final String K_END = "KAKAO_END";
    public static final String K_START = "KAKAO_START";
    public static final String K_UNAPP = "KAKAO_UNAPPROVED";
    public static final String K_USB = "USB_UNREG";
    public static final String K_OFF = "PI_OFFLINE";
    public static final String K_AI = "AI_RISK";
    static final List<String> KINDS = List.of(K_END, K_START, K_UNAPP, K_USB, K_OFF, K_AI);
    static final String TO_SELF = "SELF";
    static final String TO_FIXED = "FIXED";
    static final List<String> RISK_OPTS = List.of("상", "중", "하");
    /** 장기 미접속 조치 구분 (미선택 = 아직 안 고름) */
    static final List<String> OFF_OPTS = List.of("활성화 완료", "휴직", "퇴사", "미조치", "보류", "미선택");
    /** USB 미등록 승인 여부 (미선택 = 아직 안 고름) */
    static final List<String> USB_OPTS = List.of("미승인", "미선택", "승인");
    private static final String COND_TABLE_SQL =
            "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'sec_log_dlp_mail_rule_cond'";

    /** 규칙 조건 (조건 행이 없으면 예전 방식: AI_HIGH = 생성형 AI 위험도 '상' 본인, 그 밖 = 카카오톡 승인 종료) */
    record Cond(String kind, String toMode, Integer minCount, Integer minDays, String riskLevels, String actionFilter) {
        boolean manual() {
            return manualKind(kind);
        }

        boolean self() {
            return manual() && !TO_FIXED.equals(toMode);
        }

        List<String> list(String v) {
            return v == null ? List.of() : Arrays.stream(v.split(",")).map(String::trim).filter(StringUtils::hasText).toList();
        }
    }

    static boolean manualKind(String k) {
        return !K_END.equals(k) && !K_START.equals(k);
    }

    static String kindName(String k) {
        return switch (k) {
            case K_START -> "카카오톡 승인 시작";
            case K_UNAPP -> "카카오톡 미승인 사용자 (보고서 02)";
            case K_USB -> "USB 미등록 사용 (보고서 01)";
            case K_OFF -> "Privacy-I 장기 미접속 (보고서 04)";
            case K_AI -> "생성형 AI 위험도 (보고서 06)";
            default -> "카카오톡 승인 종료";
        };
    }

    /** 제목·본문 자리표시 (화면 안내 순서) */
    private static final Map<String, String> PLACEHOLDERS = new LinkedHashMap<>();
    /** 카카오톡 승인 시작 규칙 자리표시 (신청 시작일이 같은 사람 = 1통) */
    private static final Map<String, String> PLACEHOLDERS_START = new LinkedHashMap<>();
    /** 직접 보내는 종류의 자리표시 (1명당 1통) */
    static final Map<String, String> UNAPP_PLACEHOLDERS = new LinkedHashMap<>();
    static final Map<String, String> USB_PLACEHOLDERS = new LinkedHashMap<>();
    static final Map<String, String> OFF_PLACEHOLDERS = new LinkedHashMap<>();

    /** 생성형 AI 위험도 상 알림 자리표시 (1명당 1통) */
    static final Map<String, String> AI_PLACEHOLDERS = new LinkedHashMap<>();

    static {
        AI_PLACEHOLDERS.put("{대상월}", "대상 월 (예: 2026년 10월)");
        AI_PLACEHOLDERS.put("{부서}", "부서");
        AI_PLACEHOLDERS.put("{이름}", "이름");
        AI_PLACEHOLDERS.put("{아이디}", "아이디");
        AI_PLACEHOLDERS.put("{건수}", "생성형 AI 업로드 건 수");
        AI_PLACEHOLDERS.put("{위험도}", "보안 위험도 (상)");
        AI_PLACEHOLDERS.put("{판정이유}", "판정 이유 (보고서 06 과 같은 문구)");
        AI_PLACEHOLDERS.put("{주요파일}", "주요 업로드 파일 이름 (최대 5개)");
        AI_PLACEHOLDERS.put("{사용서비스}", "사용한 생성형 AI 서비스");
    }

    static {
        PLACEHOLDERS.put("{번호}", "순번 (사람마다)");
        PLACEHOLDERS.put("{사업부}", "사업부 (사람마다)");
        PLACEHOLDERS.put("{부서}", "부서 (사람마다)");
        PLACEHOLDERS.put("{이름}", "이름 (사람마다)");
        PLACEHOLDERS.put("{신청시작일}", "신청 시작일 (사람마다)");
        PLACEHOLDERS.put("{문서번호}", "전자결재 문서번호 (사람마다)");
        PLACEHOLDERS.put("{사유}", "사유 (사람마다)");
        PLACEHOLDERS.put("{신청종료일}", "신청 종료일");
        PLACEHOLDERS.put("{보내는날}", "보내는 날 (신청 종료일 + N일)");
        PLACEHOLDERS.put("{인원수}", "이 메일에 담긴 인원 수");

        PLACEHOLDERS_START.put("{번호}", "순번 (사람마다)");
        PLACEHOLDERS_START.put("{사업부}", "사업부 (사람마다)");
        PLACEHOLDERS_START.put("{부서}", "부서 (사람마다)");
        PLACEHOLDERS_START.put("{이름}", "이름 (사람마다)");
        PLACEHOLDERS_START.put("{신청종료일}", "신청 종료일 (사람마다)");
        PLACEHOLDERS_START.put("{문서번호}", "전자결재 문서번호 (사람마다)");
        PLACEHOLDERS_START.put("{사유}", "사유 (사람마다)");
        PLACEHOLDERS_START.put("{신청시작일}", "신청 시작일");
        PLACEHOLDERS_START.put("{보내는날}", "보내는 날 (신청 시작일 + N일)");
        PLACEHOLDERS_START.put("{인원수}", "이 메일에 담긴 인원 수");

        for (Map<String, String> m : List.of(UNAPP_PLACEHOLDERS, USB_PLACEHOLDERS, OFF_PLACEHOLDERS)) {
            m.put("{대상월}", "대상 월 (예: 2026년 10월)");
            m.put("{부서}", "부서");
            m.put("{이름}", "이름");
            m.put("{아이디}", "아이디");
        }
        UNAPP_PLACEHOLDERS.put("{건수}", "승인 기간 밖 로그 수 (보고서 02 건 수)");
        UNAPP_PLACEHOLDERS.put("{사전승인}", "사전승인 (미승인)");
        UNAPP_PLACEHOLDERS.put("{사유}", "사유 (보고서 02 입력 값)");
        USB_PLACEHOLDERS.put("{건수}", "미등록 USB 사용 건 수");
        USB_PLACEHOLDERS.put("{승인여부}", "승인 여부 (보고서 01, 미선택 포함)");
        USB_PLACEHOLDERS.put("{검토결과}", "검토 결과 (보고서 01 입력 값)");
        OFF_PLACEHOLDERS.put("{미접속일}", "미접속 일수");
        OFF_PLACEHOLDERS.put("{최종오프라인}", "최종 오프라인 일시");
        OFF_PLACEHOLDERS.put("{조치구분}", "조치 구분 (보고서 04, 미선택 포함)");
        OFF_PLACEHOLDERS.put("{조치내용}", "조치 내용 (보고서 04 입력 값)");
    }

    private final SecLogDlpKakaoApprovalService approvalService;
    private final SecLogDlpMailRuleRepository ruleRepository;
    private final SecLogDlpMailSendLogRepository logRepository;
    /** 메일 서버 설정 (화면 값 우선, 없으면 서버 환경 변수) */
    private final SecLogDlpMailServerService mailServer;
    private final ReentrantLock runLock = new ReentrantLock();
    private final SecLogDlpAiMailLogRepository aiLogRepository;
    private final SecLogDlpMailRuleCondRepository condRepository;
    @PersistenceContext
    private EntityManager em;
    /** 24_dlp_mail_rule_cond.sql 적용 여부 (한 번 있으면 기억, 없으면 매번 다시 확인) */
    private volatile boolean condTable;

    static boolean isAi(SecLogDlpMailRule r) {
        return AI_HIGH.equals(r.getRuleKey());
    }

    /** 24_dlp_mail_rule_cond.sql 적용 여부 (없으면 '카카오톡 승인 종료' 규칙만 만들 수 있음) */
    boolean condReady() {
        if (!condTable) {
            try {
                condTable = ((Number) em.createNativeQuery(COND_TABLE_SQL).getSingleResult()).longValue() > 0;
            } catch (Exception e) {
                log.warn("[security_log] 메일 알림 규칙 조건 표 확인 실패: {}", e.getMessage());
            }
        }
        return condTable;
    }

    /** 규칙 조건 (조건 행 → 없으면 예전 방식: AI_HIGH = 생성형 AI 위험도 '상' 본인, 그 밖 = 카카오톡 승인 종료) */
    Cond cond(SecLogDlpMailRule r) {
        if (condReady()) {
            SecLogDlpMailRuleCond c = condRepository.findByMailRuleId(r.getMailRuleId())
                    .filter(x -> SecLogConstants.DELETED_N.equals(x.getDeletedYn())).orElse(null);
            if (c != null && KINDS.contains(c.getTargetKind())) {
                return new Cond(c.getTargetKind(), c.getToMode(), c.getMinCount(), c.getMinDays(), c.getRiskLevels(), c.getActionFilter());
            }
        }
        return isAi(r) ? new Cond(K_AI, TO_SELF, 1, null, "상", null) : new Cond(K_END, TO_FIXED, null, null, null, null);
    }

    /** 직접 보내는 규칙 1개 (없으면 404, 자동 규칙이면 400) */
    SecLogDlpMailRule manualRule(Long id) {
        SecLogDlpMailRule r = rule(id);
        if (!cond(r).manual()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "'" + r.getRuleName() + "' 규칙은 자동으로 보내는 규칙입니다. [지금 보내기]를 써 주세요.");
        }
        return r;
    }

    /** 조건 한 줄 (목록 '조건' 칸) */
    static String condText(Cond c, int offsetDays) {
        int n = c.minCount() == null ? 1 : c.minCount();
        return switch (c.kind()) {
            case K_START -> offsetText("신청 시작일", offsetDays);
            case K_UNAPP -> "미승인 · 건 수 " + n + "건 이상";
            case K_USB -> "승인 여부 " + String.join("·", c.list(c.actionFilter())) + " · 건 수 " + n + "건 이상";
            case K_OFF -> "미접속 " + (c.minDays() == null ? 7 : c.minDays()) + "일 이상 · 조치 " + String.join("·", c.list(c.actionFilter()));
            case K_AI -> "위험도 " + String.join("·", c.list(c.riskLevels())) + " · 건 수 " + n + "건 이상";
            default -> offsetText(offsetDays);
        };
    }

    /** 대상 종류별 자리표시 */
    static Map<String, String> placeholders(String kind) {
        return switch (kind) {
            case K_START -> PLACEHOLDERS_START;
            case K_UNAPP -> UNAPP_PLACEHOLDERS;
            case K_USB -> USB_PLACEHOLDERS;
            case K_OFF -> OFF_PLACEHOLDERS;
            case K_AI -> AI_PLACEHOLDERS;
            default -> PLACEHOLDERS;
        };
    }

    /** 회사 메일 도메인 목록 (소문자, 앞의 @ 뺌) - 화면 값, 없으면 환경 변수 SECLOG_MAIL_ALLOWED_DOMAINS */
    public List<String> allowedDomains() {
        return mailServer.effectiveDomains();
    }

    /** 회사 밖 주소 (주소의 @ 뒤가 회사 도메인과 똑같지 않으면 회사 밖, 도메인 미설정이면 전부) */
    List<String> outsideAddrs(String... lists) {
        List<String> domains = allowedDomains();
        List<String> out = new ArrayList<>();
        for (String v : lists) {
            if (!StringUtils.hasText(v)) {
                continue;
            }
            for (String a : split(v)) {
                if (!domains.contains(a.substring(a.lastIndexOf('@') + 1).toLowerCase(Locale.ROOT))) {
                    out.add(a);
                }
            }
        }
        return out;
    }

    public boolean smtpReady() {
        return mailServer.ready();
    }

    // ================================================================== 조회

    @Transactional(readOnly = true)
    public DlpMailRuleResponse getRules() {
        LocalDate today = SecLogTime.today();
        List<SecLogDlpKakaoApproval> latest = latestApprovals();
        List<DlpMailRuleResponse.Rule> rules = new ArrayList<>();
        for (SecLogDlpMailRule r : activeRules()) {
            Cond c = cond(r);
            long pending = 0;
            long sent;
            long fail;
            if (c.manual()) {
                sent = aiLogRepository.countByMailRuleIdAndSendStatusAndDeletedYn(r.getMailRuleId(), SecLogDlpAiMailLog.SENT, SecLogConstants.DELETED_N);
                fail = aiLogRepository.countByMailRuleIdAndSendStatusAndDeletedYn(r.getMailRuleId(), SecLogDlpAiMailLog.FAIL, SecLogConstants.DELETED_N);
            } else {
                Map<Long, SecLogDlpMailSendLog> logs = logsByApproval(r.getMailRuleId());
                pending = due(r, latest, today, K_START.equals(c.kind())).stream().filter(a -> !isSent(logs.get(a.getKakaoApprovalId()))).count();
                sent = logs.values().stream().filter(this::isSent).count();
                fail = logs.values().stream().filter(l -> SecLogDlpMailSendLog.FAIL.equals(l.getSendStatus())).count();
            }
            String ct = condText(c, r.getOffsetDays());
            rules.add(DlpMailRuleResponse.Rule.builder()
                    .mailRuleId(r.getMailRuleId()).basic(r.getRuleKey() != null).aiHigh(isAi(r))
                    .kind(c.kind()).kindName(kindName(c.kind())).manual(c.manual()).toMode(c.manual() ? (c.self() ? TO_SELF : TO_FIXED) : TO_FIXED)
                    .minCount(c.minCount()).minDays(c.minDays()).riskLevels(c.riskLevels()).actionFilter(c.actionFilter()).condText(ct)
                    .ruleName(r.getRuleName()).offsetDays(r.getOffsetDays()).offsetText(ct).sendTime(r.getSendTime())
                    .toAddrs(r.getToAddrs()).ccAddrs(r.getCcAddrs()).subjectTpl(r.getSubjectTpl()).bodyTpl(r.getBodyTpl())
                    .useYn(r.getUseYn()).startDate(r.getStartDate()).lastRunAt(r.getLastRunAt()).lastRunResult(r.getLastRunResult())
                    .pendingCount(pending).sentCount(sent).failCount(fail).build());
        }
        List<DlpMailRuleResponse.Placeholder> ph = new ArrayList<>();
        PLACEHOLDERS.forEach((k, v) -> ph.add(DlpMailRuleResponse.Placeholder.builder().key(k).desc(v).build()));
        List<DlpMailRuleResponse.Placeholder> aiPh = new ArrayList<>();
        AI_PLACEHOLDERS.forEach((k, v) -> aiPh.add(DlpMailRuleResponse.Placeholder.builder().key(k).desc(v).build()));
        Map<String, List<DlpMailRuleResponse.Placeholder>> kph = new LinkedHashMap<>();
        List<DlpMailRuleResponse.Kind> kinds = new ArrayList<>();
        for (String k : KINDS) {
            List<DlpMailRuleResponse.Placeholder> l = new ArrayList<>();
            placeholders(k).forEach((key, v) -> l.add(DlpMailRuleResponse.Placeholder.builder().key(key).desc(v).build()));
            kph.put(k, l);
            kinds.add(DlpMailRuleResponse.Kind.builder().key(k).name(kindName(k)).manual(manualKind(k)).build());
        }
        return DlpMailRuleResponse.builder().smtpReady(smtpReady()).allowedDomains(allowedDomains())
                .fromAddr(mailServer.fromAddr()).placeholders(ph).aiPlaceholders(aiPh).kindPlaceholders(kph).kinds(kinds)
                .condReady(condReady()).rules(rules).build();
    }

    /** 보낸 기록 (최근 300건, ruleId 가 있으면 그 규칙만) */
    @Transactional(readOnly = true)
    public List<DlpMailSendLogResponse> getLogs(Long ruleId) {
        Map<Long, String> names = new HashMap<>();
        ruleRepository.findAll().forEach(r -> names.put(r.getMailRuleId(), r.getRuleName()));
        List<DlpMailSendLogResponse> out = new ArrayList<>();
        // 직접 보내는 규칙(대상 월 기준)은 sec_log_dlp_ai_mail_log, 자동 규칙은 sec_log_dlp_mail_send_log
        boolean manualRule = ruleId != null && ruleRepository.findById(ruleId).map(r -> cond(r).manual()).orElse(false);
        if (!manualRule) {
            List<SecLogDlpMailSendLog> list = ruleId == null
                    ? logRepository.findTop300ByDeletedYnOrderByLastTryAtDescMailSendLogIdDesc(SecLogConstants.DELETED_N)
                    : logRepository.findTop300ByMailRuleIdAndDeletedYnOrderByLastTryAtDescMailSendLogIdDesc(ruleId, SecLogConstants.DELETED_N);
            list.forEach(l -> out.add(DlpMailSendLogResponse.from(l, names.get(l.getMailRuleId()))));
        }
        if (ruleId == null || manualRule) {
            (ruleId == null ? aiLogRepository.findTop300ByDeletedYnOrderByTryAtDescAiMailLogIdDesc(SecLogConstants.DELETED_N)
                    : aiLogRepository.findTop300ByMailRuleIdAndDeletedYnOrderByTryAtDescAiMailLogIdDesc(ruleId, SecLogConstants.DELETED_N))
                    .forEach(l -> out.add(DlpMailSendLogResponse.fromAi(l, names.get(l.getMailRuleId()))));
        }
        out.sort(java.util.Comparator.comparing(DlpMailSendLogResponse::getLastTryAt, java.util.Comparator.nullsLast(java.util.Comparator.reverseOrder())));
        return out.size() > 300 ? out.subList(0, 300) : out;
    }

    static String offsetText(int d) {
        return offsetText("신청 종료일", d);
    }

    static String offsetText(String base, int d) {
        return d == 0 ? base + " 당일" : d > 0 ? base + " + " + d + "일" : base + " " + (-d) + "일 전";
    }

    // ================================================================== 등록 · 수정 · 삭제

    @Transactional
    public Long create(DlpMailRuleSaveRequest q, Long userId) {
        if (activeRules().size() >= MAX_RULES) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "메일 알림 규칙은 " + MAX_RULES + "개까지 만들 수 있습니다.");
        }
        String kind = StringUtils.hasText(q.getTargetKind()) ? q.getTargetKind().trim() : K_END;
        Cond c = reqCond(q, kind);
        boolean ready = condReady();
        if (!K_END.equals(kind) && !ready) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE,
                    "'" + kindName(kind) + "' 규칙을 만들려면 DB에 24_dlp_mail_rule_cond.sql 을 먼저 적용해야 합니다. (지금은 '카카오톡 승인 종료' 규칙만 만들 수 있습니다)");
        }
        String use = "N".equals(q.getUseYn()) ? "N" : "Y";
        SecLogDlpMailRule r = SecLogDlpMailRule.builder()
                .ruleName(q.getRuleName().trim())
                .offsetDays(c.manual() ? 0 : q.getOffsetDays()).sendTime(c.manual() ? "00:00" : q.getSendTime())
                .toAddrs(toAddrs(c, q.getToAddrs(), use)).ccAddrs(addrs(q.getCcAddrs(), "참조", false))
                .subjectTpl(q.getSubjectTpl().trim()).bodyTpl(q.getBodyTpl()).useYn(use)
                .startDate(SecLogTime.today()).createdBy(userId).build();
        Long id = ruleRepository.save(r).getMailRuleId();
        if (ready) {
            saveCond(id, c, userId);
        }
        return id;
    }

    /**
     * 규칙 수정 - 대상 종류는 바꿀 수 없음 (보낸 기록 기준이 달라짐)
     * targetKind 를 보내지 않으면(활성화 토글) 조건은 그대로 두고 규칙 칸만 저장
     */
    @Transactional
    public void update(Long id, DlpMailRuleSaveRequest q, Long userId) {
        SecLogDlpMailRule r = rule(id);
        Cond c = cond(r);
        boolean condIn = StringUtils.hasText(q.getTargetKind());
        if (condIn) {
            if (!c.kind().equals(q.getTargetKind().trim())) {
                throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "대상 종류는 바꿀 수 없습니다. 다른 대상이 필요하면 [규칙 추가]로 새 규칙을 만들어 주세요.");
            }
            c = reqCond(q, c.kind());
        }
        String use = "N".equals(q.getUseYn()) ? "N" : "Y";
        if (c.manual()) {
            // 직접 보내는 규칙: 보내는 날·시각은 쓰지 않음 · 켜짐 = [메일 보내기] 가능, 꺼짐 = 막음 (켜도 자동 발송 없음)
            r.update(q.getRuleName().trim(), r.getOffsetDays(), r.getSendTime(), toAddrs(c, q.getToAddrs(), use),
                    addrs(q.getCcAddrs(), "참조", false), q.getSubjectTpl().trim(), q.getBodyTpl(), use, userId);
        } else {
            r.update(q.getRuleName().trim(), q.getOffsetDays(), q.getSendTime(), toAddrs(c, q.getToAddrs(), use),
                    addrs(q.getCcAddrs(), "참조", false), q.getSubjectTpl().trim(), q.getBodyTpl(), use, userId);
        }
        if (condIn && condReady()) {
            saveCond(id, c, userId);
        }
    }

    @Transactional
    public void delete(Long id, Long userId) {
        SecLogDlpMailRule r = rule(id);
        if (isAi(r)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "'" + r.getRuleName() + "' 규칙은 보고서 06 [메일 보내기]에 쓰여 삭제할 수 없습니다.");
        }
        r.delete(userId);
        if (condReady()) {
            condRepository.findByMailRuleId(id).filter(x -> SecLogConstants.DELETED_N.equals(x.getDeletedYn())).ifPresent(x -> x.delete(userId));
        }
    }

    /** 받는 사람 칸: 본인에게 보내는 규칙은 빈 글자, 그 밖은 회사 메일 검사 (켜진 규칙은 비우면 안 됨) */
    private String toAddrs(Cond c, String v, String use) {
        return c.self() ? "" : nb(addrs(v, "받는 사람", "Y".equals(use)));
    }

    /** 요청 → 조건 (종류별로 쓰는 칸만 검사·저장, 나머지는 null) */
    private Cond reqCond(DlpMailRuleSaveRequest q, String kind) {
        if (!KINDS.contains(kind)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "대상 종류를 골라 주세요.");
        }
        if (!manualKind(kind)) {
            return new Cond(kind, TO_FIXED, null, null, null, null);
        }
        String to = TO_FIXED.equals(q.getToMode()) ? TO_FIXED : TO_SELF;
        Integer minCount = null;
        Integer minDays = null;
        String risk = null;
        String act = null;
        switch (kind) {
            case K_UNAPP -> minCount = num(q.getMinCount(), 1, 1, 100000, "건 수");
            case K_USB -> {
                minCount = num(q.getMinCount(), 1, 1, 100000, "건 수");
                act = pick(q.getActionFilter(), USB_OPTS, "승인 여부");
            }
            case K_OFF -> {
                minDays = num(q.getMinDays(), 7, 0, 3650, "미접속 일수");
                act = pick(q.getActionFilter(), OFF_OPTS, "조치 구분");
            }
            default -> {
                minCount = num(q.getMinCount(), 1, 1, 100000, "건 수");
                risk = pick(q.getRiskLevels(), RISK_OPTS, "보안 위험도");
            }
        }
        return new Cond(kind, to, minCount, minDays, risk, act);
    }

    private static int num(Integer v, int def, int min, int max, String label) {
        int n = v == null ? def : v;
        if (n < min || n > max) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, label + "은(는) " + min + "~" + max + " 사이로 입력해 주세요.");
        }
        return n;
    }

    /** 쉼표 목록 검사 (보기 순서로 정리, 1개 이상) */
    private static String pick(String v, List<String> opts, String label) {
        List<String> in = v == null ? List.of() : Arrays.stream(v.split(",")).map(String::trim).filter(StringUtils::hasText).toList();
        for (String x : in) {
            if (!opts.contains(x)) {
                throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, label + " 값이 올바르지 않습니다: " + x + " (" + String.join(" / ", opts) + ")");
            }
        }
        List<String> out = opts.stream().filter(in::contains).toList();
        if (out.isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, label + "을(를) 1개 이상 골라 주세요.");
        }
        return String.join(",", out);
    }

    private void saveCond(Long ruleId, Cond c, Long userId) {
        SecLogDlpMailRuleCond x = condRepository.findByMailRuleId(ruleId).orElse(null);
        if (x == null) {
            condRepository.save(SecLogDlpMailRuleCond.builder().mailRuleId(ruleId).targetKind(c.kind()).toMode(c.manual() ? c.toMode() : TO_FIXED)
                    .minCount(c.minCount()).minDays(c.minDays()).riskLevels(c.riskLevels()).actionFilter(c.actionFilter()).createdBy(userId).build());
        } else {
            x.change(c.manual() ? c.toMode() : TO_FIXED, c.minCount(), c.minDays(), c.riskLevels(), c.actionFilter(), userId);
        }
    }

    /** 생성형 AI 위험도 상 알림 규칙 (없으면 null - 22_dlp_ai_mail.sql 미적용) */
    SecLogDlpMailRule aiRule() {
        return activeRules().stream().filter(SecLogDlpMailRuleService::isAi).findFirst().orElse(null);
    }

    private SecLogDlpMailRule rule(Long id) {
        return ruleRepository.findByMailRuleIdAndDeletedYn(id, SecLogConstants.DELETED_N)
                .orElseThrow(() -> new EntityNotFoundException(ErrorCode.RESOURCE_NOT_FOUND));
    }

    private List<SecLogDlpMailRule> activeRules() {
        return ruleRepository.findByDeletedYnOrderByMailRuleIdAsc(SecLogConstants.DELETED_N);
    }

    /** 받는 사람 칸은 비어 있어도 NOT NULL 이라 빈 글자로 저장 */
    private static String nb(String v) {
        return v == null ? "" : v;
    }

    /**
     * 주소 목록 검사 (형식 · 개수 · 회사 메일만)
     * @param required true = 비어 있으면 안 됨 (켜진 규칙의 받는 사람)
     */
    String addrs(String v, String label, boolean required) {
        List<String> list = new ArrayList<>();
        if (StringUtils.hasText(v)) {
            for (String p : v.split("[,;\\s]+")) {
                String t = p.trim();
                if (t.isEmpty()) {
                    continue;
                }
                if (!EMAIL.matcher(t).matches()) {
                    throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, label + " 메일 주소 형식이 올바르지 않습니다: " + t);
                }
                if (!list.contains(t)) {
                    list.add(t);
                }
            }
        }
        if (required && list.isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE,
                    label + "이(가) 없으면 규칙을 켤 수 없습니다. " + label + "을(를) 넣거나 규칙을 끈 뒤 저장해 주세요.");
        }
        List<String> domains = allowedDomains();
        if (!domains.isEmpty()) {
            for (String t : list) {
                if (!domains.contains(t.substring(t.lastIndexOf('@') + 1).toLowerCase(Locale.ROOT))) {
                    throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE,
                            label + "에 회사 밖 주소는 넣을 수 없습니다: " + t + " (회사 메일 @" + String.join(", @", domains) + " 만 가능)");
                }
            }
        }
        if (list.size() > MAX_ADDRS) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, label + "은(는) " + MAX_ADDRS + "개까지 입력할 수 있습니다.");
        }
        return list.isEmpty() ? null : String.join(", ", list);
    }

    // ================================================================== 대상

    /** 같은 사람(부서+이름) 중 최신 '신청중' 건 (종료일이 가장 늦은 건, 같으면 나중 등록) - 퇴사 처리한 사람은 뺌 */
    private List<SecLogDlpKakaoApproval> latestApprovals() {
        Map<String, SecLogDlpKakaoApproval> latest = new HashMap<>();
        for (SecLogDlpKakaoApproval a : approvalService.mailTargets()) {
            latest.merge(SecLogDlpKakaoApprovalService.personKey(a.getDeptName(), a.getUserName()), a, (x, y) -> {
                int c = x.getEndDate().compareTo(y.getEndDate());
                return c > 0 || (c == 0 && x.getKakaoApprovalId() > y.getKakaoApprovalId()) ? x : y;
            });
        }
        return new ArrayList<>(latest.values());
    }

    /** 규칙 기준 오늘 보낼 차례인 건 (이미 보낸 건 포함 - 호출하는 쪽에서 거름) · start = 신청 시작일 기준 (아니면 종료일) */
    private static List<SecLogDlpKakaoApproval> due(SecLogDlpMailRule r, List<SecLogDlpKakaoApproval> latest, LocalDate today, boolean start) {
        return latest.stream()
                .filter(a -> {
                    LocalDate send = base(a, start).plusDays(r.getOffsetDays());
                    return !today.isBefore(send) && !send.isBefore(r.getStartDate());
                })
                .sorted((x, y) -> base(x, start).compareTo(base(y, start)) != 0 ? base(x, start).compareTo(base(y, start))
                        : x.getKakaoApprovalId().compareTo(y.getKakaoApprovalId()))
                .toList();
    }

    private static LocalDate base(SecLogDlpKakaoApproval a, boolean start) {
        return start ? a.getStartDate() : a.getEndDate();
    }

    private Map<Long, SecLogDlpMailSendLog> logsByApproval(Long ruleId) {
        Map<Long, SecLogDlpMailSendLog> m = new HashMap<>();
        logRepository.findByMailRuleIdAndDeletedYn(ruleId, SecLogConstants.DELETED_N).forEach(l -> m.put(l.getKakaoApprovalId(), l));
        return m;
    }

    private boolean isSent(SecLogDlpMailSendLog l) {
        return l != null && SecLogDlpMailSendLog.SENT.equals(l.getSendStatus());
    }

    /** 사람마다 값이 다른 자리표시 (이 자리표시가 들어간 줄은 사람 수만큼 반복) */
    private static final List<String> PERSON_KEYS = List.of("{번호}", "{사업부}", "{부서}", "{이름}", "{신청시작일}", "{문서번호}", "{사유}");
    /** 카카오톡 승인 시작 규칙: 신청 종료일이 사람마다 다름 (신청 시작일이 같은 사람 = 1통) */
    private static final List<String> PERSON_KEYS_START = List.of("{번호}", "{사업부}", "{부서}", "{이름}", "{신청종료일}", "{문서번호}", "{사유}");

    private static String nz(String v) {
        return StringUtils.hasText(v) ? v : "-";
    }

    private static Map<String, String> personValues(SecLogDlpKakaoApproval a, int no) {
        Map<String, String> v = new LinkedHashMap<>();
        v.put("{번호}", String.valueOf(no));
        v.put("{사업부}", nz(a.getDivisionName()));
        v.put("{부서}", nz(a.getDeptName()));
        v.put("{이름}", nz(a.getUserName()));
        v.put("{신청시작일}", String.valueOf(a.getStartDate()));
        v.put("{신청종료일}", String.valueOf(a.getEndDate()));
        v.put("{문서번호}", nz(a.getApprovalDocNo()));
        v.put("{사유}", nz(a.getReason()));
        return v;
    }

    private static String fillGroupKeys(String t, List<SecLogDlpKakaoApproval> group, int offset, boolean start) {
        LocalDate b = base(group.get(0), start);
        return t.replace(start ? "{신청시작일}" : "{신청종료일}", String.valueOf(b))
                .replace("{보내는날}", String.valueOf(b.plusDays(offset)))
                .replace("{인원수}", String.valueOf(group.size()));
    }

    private static String fillMap(String t, Map<String, String> v) {
        String out = t;
        for (Map.Entry<String, String> e : v.entrySet()) {
            out = out.replace(e.getKey(), e.getValue());
        }
        return out;
    }

    /**
     * 메일 본문 채우기 (신청 종료일이 같은 사람 묶음)
     * - '사람마다' 자리표시가 들어간 줄(이어진 줄은 한 덩어리)은 사람 수만큼 반복, 여러 줄 덩어리는 사람 사이에 빈 줄
     * - 나머지 줄은 한 번만 ({신청종료일} {보내는날} {인원수} 채움)
     */
    static String fillBody(String tpl, List<SecLogDlpKakaoApproval> group, int offset, boolean start) {
        List<String> personKeys = start ? PERSON_KEYS_START : PERSON_KEYS;
        String[] lines = (tpl == null ? "" : tpl.replace("\r\n", "\n")).split("\n", -1);
        List<String> out = new ArrayList<>();
        int i = 0;
        while (i < lines.length) {
            if (personKeys.stream().noneMatch(lines[i]::contains)) {
                out.add(fillGroupKeys(lines[i], group, offset, start));
                i++;
                continue;
            }
            int j = i;
            while (j < lines.length && personKeys.stream().anyMatch(lines[j]::contains)) {
                j++;
            }
            List<String> block = Arrays.asList(lines).subList(i, j);
            for (int k = 0; k < group.size(); k++) {
                if (k > 0 && block.size() > 1) {
                    out.add("");
                }
                Map<String, String> v = personValues(group.get(k), k + 1);
                for (String b : block) {
                    out.add(fillMap(fillGroupKeys(b, group, offset, start), v));
                }
            }
            i = j;
        }
        return String.join("\n", out);
    }

    /** 메일 제목 채우기 - '사람마다' 자리표시는 첫 사람 값, {이름} 은 여러 명이면 '김철수 외 2명' */
    static String fillSubject(String tpl, List<SecLogDlpKakaoApproval> group, int offset, boolean start) {
        Map<String, String> v = personValues(group.get(0), 1);
        if (group.size() > 1) {
            v.put("{이름}", v.get("{이름}") + " 외 " + (group.size() - 1) + "명");
        }
        return fillMap(fillGroupKeys(tpl == null ? "" : tpl, group, offset, start), v).replaceAll("[\\r\\n]+", " ");
    }

    // ================================================================== 실행

    /** 자동 실행 대상 규칙 ID (사용 중 + 오늘 보내는 시각이 지났고 그 시각 이후 실행 기록 없음) */
    @Transactional(readOnly = true)
    public List<Long> dueRuleIds() {
        LocalDateTime now = SecLogTime.now();
        List<Long> ids = new ArrayList<>();
        for (SecLogDlpMailRule r : activeRules()) {
            if (!"Y".equals(r.getUseYn()) || cond(r).manual()) {
                continue;
            }
            LocalDateTime at = now.toLocalDate().atTime(LocalTime.parse(r.getSendTime()));
            if (!now.isBefore(at) && (r.getLastRunAt() == null || r.getLastRunAt().isBefore(at))) {
                ids.add(r.getMailRuleId());
            }
        }
        return ids;
    }

    /**
     * 규칙 1개 실행 (자동 + 관리자 [지금 보내기])
     * @param manual true = 관리자가 누름 (사용 안 함이어도 실행)
     * @return 실행 결과 한 줄
     */
    @Transactional
    public String run(Long ruleId, boolean manual, Long userId) {
        if (!runLock.tryLock()) {
            return "이미 실행 중";
        }
        try {
            SecLogDlpMailRule r = rule(ruleId);
            Cond c = cond(r);
            if (c.manual()) {
                return "'" + r.getRuleName() + "' 규칙은 [메일 보내기]에서 대상 월·대상자를 골라 보냅니다.";
            }
            boolean start = K_START.equals(c.kind());
            if (!manual && !"Y".equals(r.getUseYn())) {
                return "사용 안 함 - 실행 안 함";
            }
            Map<Long, SecLogDlpMailSendLog> logs = logsByApproval(ruleId);
            List<SecLogDlpKakaoApproval> targets = due(r, latestApprovals(), SecLogTime.today(), start).stream()
                    .filter(a -> !isSent(logs.get(a.getKakaoApprovalId()))).toList();
            JavaMailSender sender = mailServer.sender();
            String result;
            if (targets.isEmpty()) {
                result = "보낼 대상 없음";
            } else if (!StringUtils.hasText(r.getToAddrs())) {
                result = "받는 사람 없음 - " + targets.size() + "명 대기 (규칙 수정에서 받는 사람을 넣어야 보냄)";
            } else if (allowedDomains().isEmpty()) {
                result = "회사 도메인 미설정 - " + targets.size() + "명 대기 (메일 서버 설정에서 회사 메일 도메인 입력 필요)";
            } else if (sender == null) {
                result = "메일 서버 미설정 - " + targets.size() + "명 대기 (DLP 관리 > 메일 알림 관리 > 메일 서버 설정 필요)";
            } else {
                // 신청 종료일(시작 규칙은 시작일)이 같은 사람 = 메일 1통
                Map<LocalDate, List<SecLogDlpKakaoApproval>> groups = new java.util.TreeMap<>();
                targets.forEach(a -> groups.computeIfAbsent(base(a, start), k -> new ArrayList<>()).add(a));
                int okMail = 0;
                int okPeople = 0;
                int failMail = 0;
                int failPeople = 0;
                String lastErr = null;
                // 보낼 때 한 번 더: 회사 밖 주소가 하나라도 있으면 그 메일은 보내지 않음 (실패로 기록)
                List<String> outside = outsideAddrs(r.getToAddrs(), r.getCcAddrs());
                for (List<SecLogDlpKakaoApproval> group : groups.values()) {
                    group.sort(java.util.Comparator.comparing((SecLogDlpKakaoApproval a) -> nz(a.getDeptName()))
                            .thenComparing(a -> nz(a.getUserName())).thenComparing(SecLogDlpKakaoApproval::getKakaoApprovalId));
                    String subject = cut(fillSubject(r.getSubjectTpl(), group, r.getOffsetDays(), start), 500);
                    String body = cut(fillBody(r.getBodyTpl(), group, r.getOffsetDays(), start), 4000);
                    String err = outside.isEmpty() ? send(sender, r.getToAddrs(), r.getCcAddrs(), subject, body)
                            : cut("회사 밖 주소라 보내지 않음: " + String.join(", ", outside), 1000);
                    for (SecLogDlpKakaoApproval a : group) {
                        SecLogDlpMailSendLog l = logs.get(a.getKakaoApprovalId());
                        boolean isNew = l == null;
                        if (isNew) {
                            l = SecLogDlpMailSendLog.builder().mailRuleId(ruleId).kakaoApprovalId(a.getKakaoApprovalId()).createdBy(userId).build();
                        }
                        // 제목·본문·받는 사람을 채운 뒤 저장 (NOT NULL 칸), 같은 메일에 담긴 사람은 같은 제목·본문
                        l.recordTry(a.getDeptName(), a.getUserName(), a.getEndDate(), r.getToAddrs(), r.getCcAddrs(), subject, body, err, userId);
                        if (isNew) {
                            logRepository.save(l);
                        }
                    }
                    if (err == null) {
                        okMail++;
                        okPeople += group.size();
                    } else {
                        failMail++;
                        failPeople += group.size();
                        lastErr = err;
                    }
                }
                result = "보냄 " + okMail + "통 (" + okPeople + "명)"
                        + (failMail > 0 ? " · 실패 " + failMail + "통 (" + failPeople + "명, 다음 실행 때 다시 시도: " + cut(lastErr, 200) + ")" : "");
            }
            r.recordRun(cut((manual ? "[지금 보내기] " : "[자동] ") + result, 500));
            log.info("[security_log] 메일 알림 규칙 '{}' {}: {}", r.getRuleName(), manual ? "수동" : "자동", result);
            return r.getLastRunResult();
        } finally {
            runLock.unlock();
        }
    }

    String send(JavaMailSender sender, String to, String cc, String subject, String body) {
        try {
            MimeMessage m = sender.createMimeMessage();
            MimeMessageHelper h = new MimeMessageHelper(m, false, StandardCharsets.UTF_8.name());
            String fromAddr = mailServer.fromAddr();
            if (StringUtils.hasText(fromAddr)) {
                h.setFrom(new InternetAddress(fromAddr, mailServer.fromName(), StandardCharsets.UTF_8.name()));
            }
            h.setTo(split(to));
            if (StringUtils.hasText(cc)) {
                h.setCc(split(cc));
            }
            h.setSubject(subject);
            h.setText(body, false);
            sender.send(m);
            return null;
        } catch (Exception e) {
            log.warn("[security_log] 메일 알림 실패: {}", e.getMessage());
            Throwable c = e;
            while (c.getCause() != null && c.getCause() != c) {
                c = c.getCause();
            }
            return cut(e.getClass().getSimpleName() + ": " + (c.getMessage() == null ? e.getMessage() : c.getMessage()), 1000);
        }
    }

    private static String[] split(String v) {
        return Arrays.stream(v.split("\\s*,\\s*")).filter(StringUtils::hasText).toArray(String[]::new);
    }

    static String cut(String v, int max) {
        return v == null ? "" : v.length() > max ? v.substring(0, max) : v;
    }
}
