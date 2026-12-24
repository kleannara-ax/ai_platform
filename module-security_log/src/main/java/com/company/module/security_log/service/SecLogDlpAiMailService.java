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
 * DLP 관리 &gt; 메일 알림 관리 - 직접 보내는 메일 규칙 (수동 전용, 1명당 1통)
 * <p>대상 종류: 생성형 AI 위험도(보고서 06) / 카카오톡 미승인(보고서 02) / USB 미등록(보고서 01) / 장기 미접속(보고서 04).
 * 받는 사람 = 본인(SELF) 또는 규칙의 받는 사람 칸(FIXED). 아래는 기본 '생성형 AI 위험도 상 알림' 기준 설명</p>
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

    /** 미리보기 대상 1명 (대상 종류와 상관없이 같은 모양) */
    private record Person(String key, String dept, String name, String id, long count, String risk, boolean riskManual,
                          String riskReason, String detail, Map<String, String> values) {
    }

    /** 기본 '생성형 AI 위험도 상 알림' 미리보기 (보고서 06 · 예전 API) */
    @Transactional(readOnly = true)
    public DlpAiMailPreviewResponse preview(String targetYm) {
        return preview(null, targetYm);
    }

    /**
     * 보내기 전 미리보기 (대상자·주소·채운 제목·본문·이 달 보낸 횟수)
     * @param ruleId null = 기본 '생성형 AI 위험도 상 알림' 규칙, 아니면 직접 보내는 규칙 (자동 규칙이면 400)
     */
    @Transactional(readOnly = true)
    public DlpAiMailPreviewResponse preview(Long ruleId, String targetYm) {
        SecLogDlpMailRule r = ruleId == null ? ruleService.aiRule() : ruleService.manualRule(ruleId);
        SecLogDlpMailRuleService.Cond c = r == null ? new SecLogDlpMailRuleService.Cond(SecLogDlpMailRuleService.K_AI, "SELF", 1, null, HIGH, null)
                : ruleService.cond(r);
        DlpReportDataResponse d = reportService.getData(targetYm);
        int[] base = new int[1];
        List<Person> people = people(c, d, targetYm, base);
        Map<String, List<SecLogDlpAiMailLog>> logs = new HashMap<>();
        if (r != null) {
            logRepository.findByTargetYmAndDeletedYnOrderByTryAtAsc(targetYm, SecLogConstants.DELETED_N).stream()
                    .filter(l -> r.getMailRuleId().equals(l.getMailRuleId()))
                    .forEach(l -> logs.computeIfAbsent(l.getUserKey(), k -> new ArrayList<>()).add(l));
        }
        List<String> domains = mailServer.effectiveDomains();
        boolean self = c.self();
        String fixedTo = r == null || self ? null : r.getToAddrs();
        Map<String, String> saved = new HashMap<>();
        List<String> keys = people.stream().map(Person::key).toList();
        if (self && !keys.isEmpty()) {
            addrRepository.findByUserKeyInAndDeletedYn(keys, SecLogConstants.DELETED_N).forEach(a -> saved.put(a.getUserKey(), a.getMailAddr()));
        }
        List<DlpAiMailPreviewResponse.Target> targets = new ArrayList<>();
        for (Person u : people) {
            String[] auto;
            String[] addr;
            String savedAddr = null;
            if (self) {
                auto = address(u.id(), domains);
                savedAddr = saved.get(u.key());
                // 저장된 주소가 있으면 먼저 (그 사이 회사 도메인이 바뀌었으면 검사에 걸려 이유 표시)
                addr = savedAddr != null ? check(savedAddr, domains) : auto;
            } else {
                auto = StringUtils.hasText(fixedTo) ? new String[]{fixedTo, null} : new String[]{null, "받는 사람 없음 (규칙 [수정]에서 받는 사람 입력)"};
                addr = auto;
            }
            List<SecLogDlpAiMailLog> ls = logs.getOrDefault(u.key(), List.of());
            int sent = (int) ls.stream().filter(l -> SecLogDlpAiMailLog.SENT.equals(l.getSendStatus())).count();
            LocalDateTime lastSent = ls.stream().filter(l -> SecLogDlpAiMailLog.SENT.equals(l.getSendStatus()))
                    .map(SecLogDlpAiMailLog::getTryAt).reduce((a, b) -> b).orElse(null);
            targets.add(DlpAiMailPreviewResponse.Target.builder()
                    .userKey(u.key()).deptName(u.dept()).userName(u.name()).userId(u.id())
                    .count(u.count()).risk(u.risk()).riskManual(u.riskManual()).riskReason(u.riskReason()).detail(u.detail())
                    .toAddr(addr[0]).addrError(addr[1]).autoAddr(auto[0]).autoError(auto[1]).savedAddr(savedAddr != null)
                    .subject(r == null ? null : SecLogDlpMailRuleService.cut(fill(r.getSubjectTpl(), u.values()), 500))
                    .body(r == null ? null : SecLogDlpMailRuleService.cut(fill(r.getBodyTpl(), u.values()), 4000))
                    .sentCount(sent).lastSentAt(lastSent)
                    .lastStatus(ls.isEmpty() ? null : ls.get(ls.size() - 1).getSendStatus())
                    .build());
        }
        return DlpAiMailPreviewResponse.builder()
                .targetYm(targetYm).ruleReady(r != null).ruleOn(r != null && "Y".equals(r.getUseYn()))
                .mailRuleId(r == null ? null : r.getMailRuleId()).ruleName(r == null ? null : r.getRuleName())
                .smtpReady(mailServer.ready()).allowedDomains(domains).ccAddrs(r == null ? null : r.getCcAddrs())
                .topCount(base[0]).baseCount(base[0]).targets(targets)
                .kind(c.kind()).kindName(SecLogDlpMailRuleService.kindName(c.kind()))
                .condText(SecLogDlpMailRuleService.condText(c, 0)).toMode(self ? "SELF" : "FIXED").fixedTo(fixedTo)
                .build();
    }

    /** 대상 종류별 대상자 (보고서 화면과 같은 계산 결과에서 조건으로 거름) · base[0] = 거르기 전 인원 */
    private static List<Person> people(SecLogDlpMailRuleService.Cond c, DlpReportDataResponse d, String ym, int[] base) {
        List<Person> out = new ArrayList<>();
        java.util.Set<String> seen = new java.util.HashSet<>();
        int min = c.minCount() == null ? 1 : c.minCount();
        switch (c.kind()) {
            case SecLogDlpMailRuleService.K_UNAPP -> {
                List<DlpReportDataResponse.PersonRow> rows = d.getKakao() == null || d.getKakao().getUsers() == null ? List.of() : d.getKakao().getUsers();
                base[0] = rows.size();
                for (DlpReportDataResponse.PersonRow p : rows) {
                    String key = SecLogDlpMonitorReportService.userKey(p.getUserId(), p.getUserName());
                    if ("승인".equals(p.getValue1()) || p.getCount() < min || !seen.add(key)) {
                        continue;
                    }
                    Map<String, String> v = common(ym, p.getDeptName(), p.getUserName(), p.getUserId());
                    v.put("{건수}", String.valueOf(p.getCount()));
                    v.put("{사전승인}", nz(p.getValue1() == null ? "미승인" : p.getValue1()));
                    v.put("{사유}", nz(p.getValue2()));
                    out.add(new Person(key, p.getDeptName(), p.getUserName(), p.getUserId(), p.getCount(), null, false, null,
                            "사전승인 " + nz(p.getValue1() == null ? "미승인" : p.getValue1()) + (StringUtils.hasText(p.getValue2()) ? " · 사유 " + p.getValue2() : ""), v));
                }
            }
            case SecLogDlpMailRuleService.K_USB -> {
                List<DlpReportDataResponse.PersonRow> rows = d.getUsb() == null || d.getUsb().getUnregUsers() == null ? List.of() : d.getUsb().getUnregUsers();
                base[0] = rows.size();
                List<String> want = c.list(c.actionFilter());
                for (DlpReportDataResponse.PersonRow p : rows) {
                    String key = SecLogDlpMonitorReportService.userKey(p.getUserId(), p.getUserName());
                    String st = StringUtils.hasText(p.getValue1()) ? p.getValue1() : "미선택";
                    if (!want.contains(st) || p.getCount() < min || !seen.add(key)) {
                        continue;
                    }
                    Map<String, String> v = common(ym, p.getDeptName(), p.getUserName(), p.getUserId());
                    v.put("{건수}", String.valueOf(p.getCount()));
                    v.put("{승인여부}", st);
                    v.put("{검토결과}", nz(p.getValue2()));
                    out.add(new Person(key, p.getDeptName(), p.getUserName(), p.getUserId(), p.getCount(), null, false, null,
                            "승인 여부 " + st + (StringUtils.hasText(p.getValue2()) ? " · 검토 결과 " + p.getValue2() : ""), v));
                }
            }
            case SecLogDlpMailRuleService.K_OFF -> {
                List<DlpReportDataResponse.PiRow> rows = d.getOffline() == null || d.getOffline().getRows() == null ? List.of() : d.getOffline().getRows();
                base[0] = rows.size();
                int minDays = c.minDays() == null ? 7 : c.minDays();
                List<String> want = c.list(c.actionFilter());
                for (DlpReportDataResponse.PiRow p : rows) {
                    String key = SecLogDlpMonitorReportService.userKey(p.getUserId(), p.getUserName());
                    String act = StringUtils.hasText(p.getValue1()) ? p.getValue1() : "미선택";
                    if ((p.getOfflineDays() != null && p.getOfflineDays() < minDays) || !offMatch(act, want) || !seen.add(key)) {
                        continue;
                    }
                    String days = p.getOfflineDays() == null ? "-" : p.getOfflineDays() + "일";
                    Map<String, String> v = common(ym, p.getDeptName(), p.getUserName(), p.getUserId());
                    v.put("{미접속일}", days);
                    v.put("{최종오프라인}", nz(p.getEventAt()));
                    v.put("{조치구분}", act);
                    v.put("{조치내용}", nz(p.getValue2()));
                    out.add(new Person(key, p.getDeptName(), p.getUserName(), p.getUserId(), p.getOfflineDays() == null ? 0 : p.getOfflineDays(),
                            null, false, null, "미접속 " + days + " · 조치 " + act + (StringUtils.hasText(p.getValue2()) ? " · " + p.getValue2() : ""), v));
                }
            }
            default -> {
                List<DlpReportDataResponse.AiUserRow> top = d.getAi() == null || d.getAi().getUsers() == null ? List.of() : d.getAi().getUsers();
                base[0] = top.size();
                List<String> want = c.list(c.riskLevels());
                for (DlpReportDataResponse.AiUserRow u : top) {
                    if (!want.contains(u.getRisk()) || u.getCount() < min || !seen.add(u.getItemKey())) {
                        continue;
                    }
                    String why = SecLogDlpLeakReportService.riskWhy(u);
                    out.add(new Person(u.getItemKey(), u.getDeptName(), u.getUserName(), u.getUserId(), u.getCount(), u.getRisk(),
                            u.isRiskManual(), why, why, values(ym, u)));
                }
            }
        }
        return out;
    }

    /** 장기 미접속 조치 구분 거르기 - 예전 값 '미조치 및 보류' = 미조치 또는 보류, '휴직 및 퇴사' = 휴직 또는 퇴사 */
    private static boolean offMatch(String act, List<String> want) {
        if ("미조치 및 보류".equals(act)) {
            return want.contains("미조치") || want.contains("보류");
        }
        if ("휴직 및 퇴사".equals(act)) {
            return want.contains("휴직") || want.contains("퇴사");
        }
        return want.contains(act);
    }

    private static Map<String, String> common(String ym, String dept, String name, String id) {
        Map<String, String> v = new HashMap<>();
        v.put("{대상월}", ym.substring(0, 4) + "년 " + ym.substring(4) + "월");
        v.put("{부서}", nz(dept));
        v.put("{이름}", nz(name));
        v.put("{아이디}", nz(id));
        return v;
    }

    /** 기본 '생성형 AI 위험도 상 알림' 보내기 (예전 API) */
    @Transactional
    public String send(DlpAiMailSendRequest q, Long userId) {
        return send(null, q, userId);
    }

    /**
     * 고른 사람에게 1명당 1통 보내기 (보내는 순간 다시 계산 - 그 사이 조건에 맞지 않게 된 사람은 건너뜀)
     * @param ruleId null = 기본 '생성형 AI 위험도 상 알림' 규칙
     * @return 결과 한 줄 (예: '보냄 2명 · 실패 1명 (…)')
     */
    @Transactional
    public String send(Long ruleId, DlpAiMailSendRequest q, Long userId) {
        if (!sendLock.tryLock()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "다른 메일을 보내는 중입니다. 잠시 뒤 다시 눌러 주세요.");
        }
        try {
            SecLogDlpMailRule r = ruleId == null ? ruleService.aiRule() : ruleService.manualRule(ruleId);
            if (r == null) {
                throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "'생성형 AI 위험도 상 알림' 규칙이 없습니다. (삭제했거나 22_dlp_ai_mail.sql 미적용) 다른 생성형 AI 규칙은 DLP 관리 > 메일 알림 관리의 [메일 보내기]로 보내 주세요.");
            }
            if (!"Y".equals(r.getUseYn())) {
                throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "'" + r.getRuleName() + "' 규칙이 꺼져 있어 보낼 수 없습니다. DLP 관리 > 메일 알림 관리에서 켠 뒤 다시 보내 주세요.");
            }
            JavaMailSender sender = mailServer.sender();
            if (sender == null) {
                throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "메일 서버가 설정되지 않았습니다. DLP 관리 > 메일 알림 관리 > 메일 서버 설정에서 먼저 저장해 주세요.");
            }
            DlpAiMailPreviewResponse p = preview(r.getMailRuleId(), q.getTargetYm());
            boolean self = "SELF".equals(p.getToMode());
            Map<String, DlpAiMailPreviewResponse.Target> byKey = new LinkedHashMap<>();
            p.getTargets().forEach(t -> byKey.put(t.getUserKey(), t));
            List<String> outsideCc = ruleService.outsideAddrs(r.getCcAddrs());
            List<String> outsideTo = self ? List.of() : ruleService.outsideAddrs(r.getToAddrs());
            List<String> domains = mailServer.effectiveDomains();
            Map<String, String> typed = q.getToAddrs() == null || !self ? Map.of() : q.getToAddrs();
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
                    String[] ch = check(in.trim(), domains);
                    if (ch[0] == null) {
                        to = null;
                        err = ch[1];
                    } else {
                        to = ch[0];
                        saveAddr(t, to, userId);
                    }
                } else if (to == null) {
                    err = t.getAddrError();
                }
                if (err != null) {
                    // 주소 문제 - 보내지 않고 실패로 기록
                } else if (!outsideTo.isEmpty()) {
                    err = "받는 사람에 회사 밖 주소라 보내지 않음: " + String.join(", ", outsideTo);
                } else if (!outsideCc.isEmpty()) {
                    err = "참조에 회사 밖 주소라 보내지 않음: " + String.join(", ", outsideCc);
                } else {
                    err = ruleService.send(sender, to, r.getCcAddrs(), t.getSubject(), t.getBody());
                }
                logRepository.save(SecLogDlpAiMailLog.builder()
                        .mailRuleId(r.getMailRuleId()).targetYm(q.getTargetYm()).userKey(t.getUserKey()).userId(t.getUserId())
                        .deptName(t.getDeptName()).userName(t.getUserName()).risk(StringUtils.hasText(t.getRisk()) ? t.getRisk() : "-")
                        .toAddr(SecLogDlpMailRuleService.cut(to == null ? (StringUtils.hasText(in) ? cutAddr(in.trim()) : "(주소 없음)") : to, 300))
                        .ccAddrs(r.getCcAddrs()).subject(t.getSubject()).body(t.getBody())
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
                    + (skip > 0 ? " · 건너뜀 " + skip + "명 (조건에 맞지 않음)" : "");
            r.recordRun(SecLogDlpMailRuleService.cut("[메일 보내기] " + result, 500));
            log.info("[security_log] 메일 규칙 '{}' 직접 보내기: {}", r.getRuleName(), result);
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
        // 보안 위험도 근거 파일 먼저 (PPT 06 과 같은 순서), 최대 5개
        List<String> files = u.getFilesByRisk() != null ? u.getFilesByRisk() : u.getFiles() == null ? List.of() : u.getFiles();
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
