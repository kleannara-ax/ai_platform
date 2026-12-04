package com.company.module.security_log.service;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.ErrorCode;
import com.company.module.security_log.dto.DlpAiMailPreviewResponse;
import com.company.module.security_log.dto.DlpAiMailSendRequest;
import com.company.module.security_log.dto.DlpReportDataResponse;
import com.company.module.security_log.entity.SecLogDlpAiMailLog;
import com.company.module.security_log.entity.SecLogDlpMailRule;
import com.company.module.security_log.entity.SecLogDlpUserMailAddr;
import com.company.module.security_log.repository.SecLogDlpAiMailLogRepository;
import com.company.module.security_log.repository.SecLogDlpUserMailAddrRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.locks.ReentrantLock;
import java.util.regex.Pattern;

/**
 * DLP 관리 &gt; 메일 알림 관리 - '생성형 AI 위험도 상 알림' (수동 전용)
 * <ul>
 *   <li>대상: 고른 달의 DLP 보고서 06 생성형 AI 업로드 파일 내역(이용 빈도 상위 10명) 중 보안 위험도 '상'
 *       (직접 지정 값 우선, 없으면 자동 제안 값 - 보고서 화면과 같은 계산)</li>
 *   <li>받는 사람: 본인 1명당 1통 - 창에서 직접 고친 주소 → 저장된 주소(sec_log_dlp_user_mail_addr) → 아이디@회사 메일 도메인(첫 번째, 아이디에 @ 있으면 그대로)</li>
 *   <li>직접 고친 주소는 보낼 때 사람별로 저장 (다음 달 창에 자동으로 채움), 자동 주소와 같으면 저장 안 함</li>
 *   <li>회사 밖 주소·아이디 없음은 보내지 않음 · 참조는 규칙의 참조 칸</li>
 *   <li>자동 발송 없음 · 같은 사람에게 다시 보내기 가능 (보낼 때마다 기록 1행)</li>
 * </ul>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SecLogDlpAiMailService {

    private static final Pattern EMAIL = Pattern.compile("^[A-Za-z0-9._%+\\-]+@[A-Za-z0-9.\\-]+\\.[A-Za-z]{2,}$");
    private static final String HIGH = "상";
    private static final int MAX_FILES = 5;

    private final SecLogDlpMonitorReportService reportService;
    private final SecLogDlpMailRuleService ruleService;
    private final SecLogDlpMailServerService mailServer;
    private final SecLogDlpAiMailLogRepository logRepository;
    private final SecLogDlpUserMailAddrRepository addrRepository;
    private final ReentrantLock sendLock = new ReentrantLock();

    /** 보내기 전 미리보기 (대상자·주소·채운 제목·본문·이 달 보낸 횟수) */
    @Transactional(readOnly = true)
    public DlpAiMailPreviewResponse preview(String targetYm) {
        SecLogDlpMailRule r = ruleService.aiRule();
        DlpReportDataResponse d = reportService.getData(targetYm);
        List<DlpReportDataResponse.AiUserRow> top = d.getAi() == null ? List.of() : d.getAi().getUsers();
        Map<String, List<SecLogDlpAiMailLog>> logs = new HashMap<>();
        logRepository.findByTargetYmAndDeletedYnOrderByTryAtAsc(targetYm, SecLogConstants.DELETED_N)
                .forEach(l -> logs.computeIfAbsent(l.getUserKey(), k -> new ArrayList<>()).add(l));
        List<String> domains = mailServer.effectiveDomains();
        Map<String, String> saved = new HashMap<>();
        List<String> keys = top.stream().map(DlpReportDataResponse.AiUserRow::getItemKey).toList();
        if (!keys.isEmpty()) {
            addrRepository.findByUserKeyInAndDeletedYn(keys, SecLogConstants.DELETED_N).forEach(a -> saved.put(a.getUserKey(), a.getMailAddr()));
        }
        List<DlpAiMailPreviewResponse.Target> targets = new ArrayList<>();
        for (DlpReportDataResponse.AiUserRow u : top) {
            if (!HIGH.equals(u.getRisk())) {
                continue;
            }
            String[] auto = address(u.getUserId(), domains);
            String savedAddr = saved.get(u.getItemKey());
            // 저장된 주소가 있으면 먼저 (그 사이 회사 도메인이 바뀌었으면 검사에 걸려 이유 표시)
            String[] addr = savedAddr != null ? check(savedAddr, domains) : auto;
            Map<String, String> v = values(targetYm, u);
            List<SecLogDlpAiMailLog> ls = logs.getOrDefault(u.getItemKey(), List.of());
            int sent = (int) ls.stream().filter(l -> SecLogDlpAiMailLog.SENT.equals(l.getSendStatus())).count();
            LocalDateTime lastSent = ls.stream().filter(l -> SecLogDlpAiMailLog.SENT.equals(l.getSendStatus()))
                    .map(SecLogDlpAiMailLog::getTryAt).reduce((a, b) -> b).orElse(null);
            targets.add(DlpAiMailPreviewResponse.Target.builder()
                    .userKey(u.getItemKey()).deptName(u.getDeptName()).userName(u.getUserName()).userId(u.getUserId())
                    .count(u.getCount()).risk(u.getRisk()).riskManual(u.isRiskManual()).riskReason(SecLogDlpLeakReportService.riskWhy(u))
                    .toAddr(addr[0]).addrError(addr[1]).autoAddr(auto[0]).autoError(auto[1]).savedAddr(savedAddr != null)
                    .subject(r == null ? null : SecLogDlpMailRuleService.cut(fill(r.getSubjectTpl(), v), 500))
                    .body(r == null ? null : SecLogDlpMailRuleService.cut(fill(r.getBodyTpl(), v), 4000))
                    .sentCount(sent).lastSentAt(lastSent)
                    .lastStatus(ls.isEmpty() ? null : ls.get(ls.size() - 1).getSendStatus())
                    .build());
        }
        return DlpAiMailPreviewResponse.builder()
                .targetYm(targetYm).ruleReady(r != null).ruleOn(r != null && "Y".equals(r.getUseYn()))
                .mailRuleId(r == null ? null : r.getMailRuleId()).ruleName(r == null ? null : r.getRuleName())
                .smtpReady(mailServer.ready()).allowedDomains(domains).ccAddrs(r == null ? null : r.getCcAddrs())
                .topCount(top.size()).targets(targets).build();
    }

    /**
     * 고른 사람에게 보내기 (보내는 순간 다시 계산 - 그 사이 위험도가 '상'이 아니게 된 사람은 건너뜀)
     * @return 결과 한 줄 (예: '보냄 2명 · 실패 1명 (…)')
     */
    @Transactional
    public String send(DlpAiMailSendRequest q, Long userId) {
        if (!sendLock.tryLock()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "다른 메일을 보내는 중입니다. 잠시 뒤 다시 눌러 주세요.");
        }
        try {
            SecLogDlpMailRule r = ruleService.aiRule();
            if (r == null) {
                throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "'생성형 AI 위험도 상 알림' 규칙이 없습니다. (22_dlp_ai_mail.sql 적용 필요)");
            }
            if (!"Y".equals(r.getUseYn())) {
                throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "'" + r.getRuleName() + "' 규칙이 꺼져 있어 보낼 수 없습니다. DLP 관리 > 메일 알림 관리에서 켠 뒤 다시 보내 주세요.");
            }
            JavaMailSender sender = mailServer.sender();
            if (sender == null) {
                throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "메일 서버가 설정되지 않았습니다. DLP 관리 > 메일 알림 관리 > 메일 서버 설정에서 먼저 저장해 주세요.");
            }
            DlpAiMailPreviewResponse p = preview(q.getTargetYm());
            Map<String, DlpAiMailPreviewResponse.Target> byKey = new LinkedHashMap<>();
            p.getTargets().forEach(t -> byKey.put(t.getUserKey(), t));
            List<String> outsideCc = ruleService.outsideAddrs(r.getCcAddrs());
            List<String> domains = mailServer.effectiveDomains();
            Map<String, String> typed = q.getToAddrs() == null ? Map.of() : q.getToAddrs();
            int ok = 0;
            int fail = 0;
            int skip = 0;
            String lastErr = null;
            for (String key : q.getUserKeys().stream().distinct().toList()) {
                DlpAiMailPreviewResponse.Target t = byKey.get(key);
                if (t == null) {
                    skip++;
                    continue;
                }
                String to = t.getToAddr();
                String err = null;
                String in = typed.get(key);
                if (StringUtils.hasText(in)) {
                    // 창에서 직접 입력한 주소: 형식·회사 도메인 검사 후 사람별로 저장 (자동 주소와 같으면 저장 안 함)
                    String[] c = check(in.trim(), domains);
                    if (c[0] == null) {
                        to = null;
                        err = c[1];
                    } else {
                        to = c[0];
                        saveAddr(t, to, userId);
                    }
                } else if (to == null) {
                    err = t.getAddrError();
                }
                if (err != null) {
                    // 주소 문제 - 보내지 않고 실패로 기록
                } else if (!outsideCc.isEmpty()) {
                    err = "참조에 회사 밖 주소라 보내지 않음: " + String.join(", ", outsideCc);
                } else {
                    err = ruleService.send(sender, to, r.getCcAddrs(), t.getSubject(), t.getBody());
                }
                logRepository.save(SecLogDlpAiMailLog.builder()
                        .mailRuleId(r.getMailRuleId()).targetYm(q.getTargetYm()).userKey(t.getUserKey()).userId(t.getUserId())
                        .deptName(t.getDeptName()).userName(t.getUserName()).risk(t.getRisk())
                        .toAddr(to == null ? (StringUtils.hasText(in) ? cutAddr(in.trim()) : "(주소 없음)") : to).ccAddrs(r.getCcAddrs())
                        .subject(t.getSubject()).body(t.getBody())
                        .error(err == null ? null : SecLogDlpMailRuleService.cut(err, 1000)).createdBy(userId).build());
                if (err == null) {
                    ok++;
                } else {
                    fail++;
                    lastErr = err;
                }
            }
            String result = "[" + q.getTargetYm().substring(0, 4) + "-" + q.getTargetYm().substring(4) + "] 보냄 " + ok + "명"
                    + (fail > 0 ? " · 실패 " + fail + "명 (" + SecLogDlpMailRuleService.cut(lastErr, 200) + ")" : "")
                    + (skip > 0 ? " · 건너뜀 " + skip + "명 (위험도 '상' 아님·상위 10명 밖)" : "");
            r.recordRun(SecLogDlpMailRuleService.cut("[메일 보내기] " + result, 500));
            log.info("[security_log] 생성형 AI 위험도 상 알림: {}", result);
            return result;
        } finally {
            sendLock.unlock();
        }
    }

    /** 저장된 주소 지우기 (소프트 삭제 → 다음부터 자동 주소, 없으면 빈 칸) */
    @Transactional
    public void deleteAddr(String userKey, Long userId) {
        SecLogDlpUserMailAddr a = StringUtils.hasText(userKey) ? addrRepository.findByUserKey(userKey.trim()).orElse(null) : null;
        if (a == null || !"N".equals(a.getDeletedYn())) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "저장된 주소가 없습니다.");
        }
        a.delete(userId);
        log.info("[security_log] 사람별 메일 주소 지움: {} ({})", userKey, a.getMailAddr());
    }

    /** [0] 주소, [1] 만들 수 없는 이유 */
    static String[] address(String userId, List<String> domains) {
        if (!StringUtils.hasText(userId)) {
            return new String[]{null, "아이디가 없어 주소를 만들 수 없음"};
        }
        String id = userId.trim();
        String a;
        if (id.contains("@")) {
            a = id;
        } else if (domains.isEmpty()) {
            return new String[]{null, "회사 메일 도메인 미설정 (메일 서버 설정에서 입력)"};
        } else {
            a = id + "@" + domains.get(0);
        }
        return check(a, domains);
    }

    /** 주소 검사 (형식 · 회사 메일 도메인) - [0] 주소, [1] 안 되는 이유 */
    static String[] check(String a, List<String> domains) {
        if (a.length() > 200 || !EMAIL.matcher(a).matches()) {
            return new String[]{null, "메일 주소 형식이 아님: " + cutAddr(a)};
        }
        if (domains.isEmpty()) {
            return new String[]{null, "회사 메일 도메인 미설정 (메일 서버 설정에서 입력)"};
        }
        if (!domains.contains(a.substring(a.lastIndexOf('@') + 1).toLowerCase(Locale.ROOT))) {
            return new String[]{null, "회사 밖 주소라 보내지 않음: " + a + " (회사 메일 @" + String.join(", @", domains) + " 만 가능)"};
        }
        return new String[]{a, null};
    }

    private static String cutAddr(String a) {
        return SecLogDlpMailRuleService.cut(a, 200);
    }

    /** 직접 입력한 주소 저장 (자동 주소와 같으면 저장해 둔 값을 지워 자동으로 돌아감) */
    private void saveAddr(DlpAiMailPreviewResponse.Target t, String to, Long userId) {
        SecLogDlpUserMailAddr a = addrRepository.findByUserKey(t.getUserKey()).orElse(null);
        if (to.equalsIgnoreCase(String.valueOf(t.getAutoAddr()))) {
            if (a != null && "N".equals(a.getDeletedYn())) {
                a.delete(userId);
            }
            return;
        }
        if (a == null) {
            addrRepository.save(SecLogDlpUserMailAddr.builder().userKey(t.getUserKey()).userId(t.getUserId())
                    .deptName(t.getDeptName()).userName(t.getUserName()).mailAddr(to).createdBy(userId).build());
        } else {
            a.change(to, t.getUserId(), t.getDeptName(), t.getUserName(), userId);
        }
    }

    private static Map<String, String> values(String ym, DlpReportDataResponse.AiUserRow u) {
        Map<String, String> v = new HashMap<>();
        v.put("{대상월}", ym.substring(0, 4) + "년 " + ym.substring(4) + "월");
        v.put("{부서}", nz(u.getDeptName()));
        v.put("{이름}", nz(u.getUserName()));
        v.put("{아이디}", nz(u.getUserId()));
        v.put("{건수}", String.valueOf(u.getCount()));
        v.put("{위험도}", nz(u.getRisk()));
        v.put("{판정이유}", nz(SecLogDlpLeakReportService.riskWhy(u)));
        List<String> files = u.getFiles() == null ? List.of() : u.getFiles();
        String f = String.join(", ", files.subList(0, Math.min(MAX_FILES, files.size())))
                + (files.size() > MAX_FILES ? " 외 " + (files.size() - MAX_FILES) + "개" : "");
        v.put("{주요파일}", nz(f));
        v.put("{사용서비스}", nz(u.getServices() == null ? null : String.join(", ", u.getServices())));
        return v;
    }

    private static String fill(String t, Map<String, String> v) {
        String s = t == null ? "" : t;
        for (Map.Entry<String, String> e : v.entrySet()) {
            s = s.replace(e.getKey(), e.getValue());
        }
        return s;
    }

    private static String nz(String v) {
        return StringUtils.hasText(v) ? v : "-";
    }
}
