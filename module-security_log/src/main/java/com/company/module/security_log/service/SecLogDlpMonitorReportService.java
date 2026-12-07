package com.company.module.security_log.service;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.ErrorCode;
import com.company.module.security_log.dto.DlpKakaoOutsideEventResponse;
import com.company.module.security_log.dto.DlpLeakUploadResponse;
import com.company.module.security_log.dto.DlpReportDataResponse;
import com.company.module.security_log.dto.DlpReportSaveRequest;
import com.company.module.security_log.dto.DlpUsbUnregEventResponse;
import com.company.module.security_log.entity.SecLogDlpKakaoApproval;
import com.company.module.security_log.entity.SecLogDlpLeakEvent;
import com.company.module.security_log.entity.SecLogDlpLeakUpload;
import com.company.module.security_log.entity.SecLogDlpPrivacyiRow;
import com.company.module.security_log.entity.SecLogDlpReport;
import com.company.module.security_log.entity.SecLogDlpReportItem;
import com.company.module.security_log.repository.SecLogDlpLeakEventRepository;
import com.company.module.security_log.repository.SecLogDlpLeakUploadRepository;
import com.company.module.security_log.repository.SecLogDlpPrivacyiRowRepository;
import com.company.module.security_log.repository.SecLogDlpReportItemRepository;
import com.company.module.security_log.repository.SecLogDlpReportRepository;
import com.company.module.security_log.support.SecLogTime;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * DLP 모니터링 보고서 자료 (회사 보고서 양식 8장 기준)
 * <ul>
 *   <li>3. Removable Drive: 채널·서브 채널이 USB·이동식·Removable 인 유출 로그 → 차단 / 허용(등록된·등록 안 된 외장하드)</li>
 *   <li>4. PC 카카오톡: 사용 부서 현황 = 카카오톡 사용자 현황(승인 대장) 최신 기준(보고서 만든 날), 미승인 사용자 = 채널·서브 채널·내용·상세 내용·파일·정책에 '카카오'·'kakao' 가 들어간 유출 로그</li>
 *   <li>5·6. Privacy-I 재설치 / 장기 미접속: Privacy-I Agent 현황 파일 1개 (재설치 = 설치 일시가 그 달, 장기 미접속 = 미접속일 7일 이상)</li>
 *   <li>7·8. 생성형 AI: 유출 로그 상세 내용 맨 앞 'URL: 주소' → {@link GenAiCatalog#fromDetail} (보고서 열 때마다 다시 판정, 예전 달도 적용)</li>
 *   <li>사람이 적는 칸(승인여부·검토 결과·사전승인·사유·조치·부서 인원·보안 위험도·표지 정보)은 sec_log_dlp_report(_item) 에 저장</li>
 * </ul>
 * 조회: ADMIN, MANAGER, USER / 저장·목록 파일 올리기: ADMIN, MANAGER
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SecLogDlpMonitorReportService {

    public static final String S_USB = "USB_UNREG";
    public static final String S_KAKAO = "KAKAO_USER";
    public static final String S_HEAD = "DEPT_HEADCOUNT";
    /** 02 사용 부서 현황 순서 (마우스로 끌어 바꾼 순서): 사업부 = ITEM_KEY 사업부, 부서 = ITEM_KEY '사업부|부서', VALUE1 = 순번. 다음 달에도 이어서 사용 */
    public static final String S_DIV_ORDER = "KAKAO_DIV_ORDER";
    public static final String S_DEPT_ORDER = "KAKAO_DEPT_ORDER";
    public static final String S_REINSTALL = "PI_REINSTALL";
    public static final String S_OFFLINE = "PI_OFFLINE";
    public static final String S_AI = "AI_USER";
    /** 생성형 AI 보안 위험도 키워드 (표지) - ITEM_KEY '중'/'하', VALUE2 쉼표 구분 키워드. '상' = 표지 회사 식별 단어. 그 달까지 마지막 저장 값을 이어서 씀 */
    public static final String S_RISK_KW = "RISK_KEYWORD";
    static final List<String> RISK_KW_KEYS = List.of("중", "하");
    public static final String KIND_REINSTALL = "REINSTALL";
    public static final String KIND_OFFLINE = "OFFLINE";
    /** Privacy-I Agent 현황 파일 1개 = 재설치(설치 일시) + 장기 미접속(미접속일) 함께 */
    public static final String KIND_AGENT = "AGENT";
    /** Agent 현황 파일 정보 (보고서 항목 테이블에 1행: VALUE1 = 읽은 인원, VALUE2 = 파일 이름) */
    public static final String S_AGENT = "PI_AGENT";
    public static final String AGENT_KEY = "FILE";

    public static final List<String> APPROVAL = List.of("승인", "미승인");
    public static final List<String> OFFLINE_ACTIONS = List.of("활성화 완료", "휴직", "퇴사", "미조치", "보류");
    /** 예전 '조치완료' = 지금 '활성화 완료' (화면·PPT 에는 새 이름으로 보이고, 다음 저장 때 새 이름으로 저장) */
    public static final String OFFLINE_OLD_DONE = "조치완료";
    public static final String OFFLINE_DONE = "활성화 완료";
    /** 예전 조치 구분 값 - 새로 고를 수 없음, 이미 저장된 값은 그대로 두고 '(예전 값)'으로 보여 줌
     *  '휴직 및 퇴사' → 휴직 및 퇴사 칸, '미조치 및 보류' → 미조치 및 보류 칸에 셈 */
    public static final List<String> OFFLINE_LEGACY = List.of("휴직 및 퇴사", "미조치 및 보류", OFFLINE_OLD_DONE);
    public static final List<String> RISKS = List.of("상", "중", "하");
    private static final Set<String> SECTIONS = Set.of(S_USB, S_KAKAO, S_HEAD, S_REINSTALL, S_OFFLINE, S_AI, S_DIV_ORDER, S_DEPT_ORDER, S_RISK_KW);

    private static final int TOP = 10;
    private static final int LONG_OFFLINE_DAYS = 7;
    private static final long MAX_LIST_FILE = 20L * 1024 * 1024;
    private static final int MAX_LIST_ROWS = 20_000;
    /** Privacy-I 목록 머리글 행을 찾는 범위 (위쪽 부서별 요약 표 포함) */
    private static final int HEADER_SCAN_ROWS = 300;
    private static final DateTimeFormatter DT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");
    private static final Pattern REMOVABLE = Pattern.compile("(?i)usb|이동식|외장|removable|media");
    /** 카카오톡 사용 판정: 내용에 이 글자가 있어야 함 (띄어쓰기 무시) */
    static final String KAKAO_CONTENT = "네트워크(카카오톡)";
    /** 카카오톡 사용 판정: 대응 행동에 이 글자가 있어야 함 (허용(정책)·허용(예외) 등 모두) */
    static final String KAKAO_ACTION = "허용";
    private static final Pattern FILE_SIZE_SUFFIX = Pattern.compile("\\s*\\([0-9.,]+\\s*[KMGT]?B\\)\\s*$", Pattern.CASE_INSENSITIVE);
    /** 처음 '중' 키워드 (저장한 적이 없을 때 표지에 미리 채움) */
    private static final Pattern WORK_WORDS = Pattern.compile(
            "보고|계획|기획|매출|실적|예산|정산|마감|견적|계약|발주|제안|회의|업무|프로젝트|설계|사양|품의|결재|고객|거래|단가|원가|재고|인사|급여|교육|점검|분석|현황|자료|양식|명단|리스트|report|plan|budget|sales|contract|invoice|project|spec|meeting",
            Pattern.CASE_INSENSITIVE);

    private final SecLogDlpLeakUploadRepository uploadRepository;
    private final SecLogDlpLeakEventRepository eventRepository;
    private final SecLogDlpReportRepository reportRepository;
    private final SecLogDlpReportItemRepository itemRepository;
    private final SecLogDlpPrivacyiRowRepository privacyiRepository;
    private final ExcelTextConverter excelTextConverter;
    private final SecLogDlpKakaoApprovalService approvalService;

    // ================================================================== 조회

    public DlpReportDataResponse getData(String targetYm) {
        validateYm(targetYm);
        List<SecLogDlpLeakUpload> ups = uploadRepository.findByTargetYmAndDeletedYnOrderByLeakUploadIdDesc(targetYm, SecLogConstants.DELETED_N);
        SecLogDlpLeakUpload up = ups.isEmpty() ? null : ups.get(0);
        List<SecLogDlpLeakEvent> events = up == null ? List.of()
                : eventRepository.findByLeakUploadIdAndDeletedYnOrderByRowNoAsc(up.getLeakUploadId(), SecLogConstants.DELETED_N);
        Map<String, SecLogDlpReportItem> items = new HashMap<>();
        itemRepository.findByTargetYmAndDeletedYn(targetYm, SecLogConstants.DELETED_N)
                .forEach(i -> items.put(i.getSection() + "|" + i.getItemKey(), i));
        DlpReportDataResponse.Cover cover = cover(targetYm);
        return DlpReportDataResponse.builder()
                .targetYm(targetYm)
                .lastSavedAt(lastSavedAt(targetYm, items.values()))
                .upload(up == null ? null : DlpLeakUploadResponse.from(up))
                .cover(cover)
                .usb(usb(events, items))
                .kakao(kakao(targetYm, events, items))
                .reinstall(privacyi(targetYm, KIND_REINSTALL, items))
                .offline(privacyi(targetYm, KIND_OFFLINE, items))
                .ai(ai(events, items, cover))
                .aiCatalogSize(GenAiCatalog.size())
                .build();
    }

    /** 그 달 마지막 저장 시각 = 표지·입력 항목의 수정(없으면 등록) 시각 중 가장 늦은 것 */
    private java.time.LocalDateTime lastSavedAt(String ym, java.util.Collection<SecLogDlpReportItem> items) {
        java.time.LocalDateTime last = null;
        for (SecLogDlpReportItem i : items) {
            last = later(last, i.getUpdatedAt() != null ? i.getUpdatedAt() : i.getCreatedAt());
        }
        SecLogDlpReport r = reportRepository.findByTargetYmAndDeletedYn(ym, SecLogConstants.DELETED_N).orElse(null);
        if (r != null) {
            last = later(last, r.getUpdatedAt() != null ? r.getUpdatedAt() : r.getCreatedAt());
        }
        return last;
    }

    private static java.time.LocalDateTime later(java.time.LocalDateTime a, java.time.LocalDateTime b) {
        return a == null ? b : b == null || a.isAfter(b) ? a : b;
    }

    private DlpReportDataResponse.Cover cover(String ym) {
        YearMonth y = YearMonth.parse(ym, DateTimeFormatter.ofPattern("yyyyMM"));
        String period = String.format("%d. %02d. 01 ~ %d. %02d. %02d", y.getYear(), y.getMonthValue(), y.getYear(), y.getMonthValue(), y.lengthOfMonth());
        SecLogDlpReport r = reportRepository.findByTargetYmAndDeletedYn(ym, SecLogConstants.DELETED_N).orElse(null);
        boolean carried = false;
        if (r == null) {
            r = reportRepository.findFirstByTargetYmLessThanAndDeletedYnOrderByTargetYmDesc(ym, SecLogConstants.DELETED_N).orElse(null);
            carried = r != null;
        }
        return DlpReportDataResponse.Cover.builder()
                .reportPeriod(period)
                .reportType(r != null && r.getReportType() != null ? r.getReportType() : "월간 정기 보고")
                .targetSystem(r != null && r.getTargetSystem() != null ? r.getTargetSystem() : "DLP (Privacy-I)")
                .writerDept(r != null ? r.getWriterDept() : null)
                .companyKeywords(r != null ? r.getCompanyKeywords() : null)
                .midKeywords(riskKeywords(ym, "중"))
                .lowKeywords(riskKeywords(ym, "하"))
                .carriedOver(carried)
                .build();
    }

    /** 처음 '중' 키워드 = 기본 업무 단어 */
    static String defaultMidKeywords() {
        return String.join(", ", WORK_WORDS.pattern().split("\\|"));
    }

    /** 보안 위험도 키워드 '중'/'하' - 그 달까지 마지막으로 저장한 값 (한 번도 저장 안 했으면 중 = 기본 업무 단어, 하 = 빈 값) */
    private String riskKeywords(String ym, String level) {
        for (SecLogDlpReportItem i : itemRepository.findBySectionAndTargetYmLessThanEqualAndDeletedYnOrderByTargetYmDesc(S_RISK_KW, ym, SecLogConstants.DELETED_N)) {
            if (level.equals(i.getItemKey())) {
                return i.getValue2() == null ? "" : i.getValue2();
            }
        }
        return "중".equals(level) ? defaultMidKeywords() : "";
    }

    // ---- 3. Removable Drive
    private DlpReportDataResponse.Usb usb(List<SecLogDlpLeakEvent> events, Map<String, SecLogDlpReportItem> items) {
        long blocked = 0;
        long reg = 0;
        long unreg = 0;
        Map<String, long[]> cnt = new LinkedHashMap<>();
        Map<String, String[]> info = new HashMap<>();
        for (SecLogDlpLeakEvent e : events) {
            if (!REMOVABLE.matcher(nz(e.getChannel()) + " " + nz(e.getSubChannel())).find()) {
                continue;
            }
            if (nz(e.getActionName()).contains("차단")) {
                blocked++;
                continue;
            }
            if (isUnregistered(e.getMediaRegistered())) {
                unreg++;
                String k = userKey(e.getUserId(), e.getUserName());
                cnt.computeIfAbsent(k, x -> new long[1])[0]++;
                info.putIfAbsent(k, new String[]{e.getDeptName(), e.getUserName(), e.getUserId()});
            } else {
                reg++;
            }
        }
        List<DlpReportDataResponse.PersonRow> users = persons(S_USB, cnt, info, items);
        return DlpReportDataResponse.Usb.builder()
                .blocked(blocked).allowedRegistered(reg).allowedUnregistered(unreg).total(blocked + reg + unreg)
                .unregUsers(users).unregTotalCount(unreg).build();
    }

    /** 01 '등록 안 된 외장하드로 업로드' 근거 로그 — 화면에 보내는 최대 건수 */
    public static final int USB_UNREG_LIMIT = 500;

    /**
     * 01 '등록 안 된 외장하드로 업로드' 카드의 근거 로그 (카드 숫자와 같은 기준, 최근 발생 순 최대 500건)
     * - 기준 파일 = 그 달 가장 최근에 올린 유출 로그 1개 (보고서와 같음)
     */
    public DlpUsbUnregEventResponse getUsbUnregEvents(String targetYm) {
        validateYm(targetYm);
        List<SecLogDlpLeakUpload> ups = uploadRepository.findByTargetYmAndDeletedYnOrderByLeakUploadIdDesc(targetYm, SecLogConstants.DELETED_N);
        if (ups.isEmpty()) {
            return DlpUsbUnregEventResponse.builder().targetYm(targetYm).total(0).limit(USB_UNREG_LIMIT).rows(List.of()).build();
        }
        SecLogDlpLeakUpload up = ups.get(0);
        List<SecLogDlpLeakEvent> hit = new ArrayList<>();
        for (SecLogDlpLeakEvent e : eventRepository.findByLeakUploadIdAndDeletedYnOrderByRowNoAsc(up.getLeakUploadId(), SecLogConstants.DELETED_N)) {
            if (REMOVABLE.matcher(nz(e.getChannel()) + " " + nz(e.getSubChannel())).find()
                    && !nz(e.getActionName()).contains("차단") && isUnregistered(e.getMediaRegistered())) {
                hit.add(e);
            }
        }
        hit.sort(Comparator.comparing(SecLogDlpLeakEvent::getOccurredAt, Comparator.nullsLast(Comparator.reverseOrder()))
                .thenComparing(SecLogDlpLeakEvent::getRowNo, Comparator.nullsLast(Comparator.naturalOrder())));
        List<DlpUsbUnregEventResponse.Row> rows = hit.stream().limit(USB_UNREG_LIMIT)
                .map(e -> DlpUsbUnregEventResponse.Row.builder().rowNo(e.getRowNo()).occurredAt(e.getOccurredAt())
                        .occurredAtText(e.getOccurredAtText()).deptName(e.getDeptName()).userName(e.getUserName())
                        .userId(e.getUserId()).computerName(e.getComputerName()).fileList(e.getFileList())
                        .fileSizeText(e.getFileSizeText()).subChannel(e.getSubChannel()).build())
                .toList();
        return DlpUsbUnregEventResponse.builder().targetYm(targetYm).fileName(up.getOriginalFileName())
                .total(hit.size()).limit(USB_UNREG_LIMIT).rows(rows).build();
    }

    public static final int KAKAO_OUT_LIMIT = 500;

    /**
     * 보고서 02 미승인 사용자 '승인 기간 밖 사용 N일' 근거 로그 (승인 기간 밖 로그만, 발생 순 최대 500건)
     * - 기준 = 보고서와 같음: 그 달 가장 최근 유출 로그 1개 + 대응 행동 '허용' + 내용 '네트워크(카카오톡)'
     * - 사람 = 보고서 02 의 itemKey (아이디, 없으면 이름), 부서·이름 = 그 사람의 첫 로그 값
     * - 승인 기간 밖 = 승인 대장(부서+이름, '신청중')의 어느 신청 기간에도 들지 않는 날 (발생 일시가 없는 로그는 판정 못 해 뺌)
     */
    public DlpKakaoOutsideEventResponse getKakaoOutsideEvents(String targetYm, String itemKey) {
        validateYm(targetYm);
        if (!StringUtils.hasText(itemKey)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "사용자를 지정해 주세요.");
        }
        String key = itemKey.trim();
        List<SecLogDlpLeakUpload> ups = uploadRepository.findByTargetYmAndDeletedYnOrderByLeakUploadIdDesc(targetYm, SecLogConstants.DELETED_N);
        if (ups.isEmpty()) {
            return DlpKakaoOutsideEventResponse.builder().targetYm(targetYm).itemKey(key).limit(KAKAO_OUT_LIMIT).rows(List.of()).build();
        }
        SecLogDlpLeakUpload up = ups.get(0);
        List<SecLogDlpLeakEvent> used = new ArrayList<>();
        for (SecLogDlpLeakEvent e : eventRepository.findByLeakUploadIdAndDeletedYnOrderByRowNoAsc(up.getLeakUploadId(), SecLogConstants.DELETED_N)) {
            if (isKakao(e) && key.equals(userKey(e.getUserId(), e.getUserName()))) {
                used.add(e);
            }
        }
        String dept = used.isEmpty() ? null : used.get(0).getDeptName();
        String name = used.isEmpty() ? null : used.get(0).getUserName();
        List<SecLogDlpKakaoApproval> mine = used.isEmpty() ? List.of()
                : SecLogDlpKakaoApprovalService.sameDeptName(approvalService.active(), dept, name);
        List<SecLogDlpLeakEvent> out = mine.isEmpty() ? List.of() : used.stream()
                .filter(e -> e.getOccurredAt() != null && !SecLogDlpKakaoApprovalService.inAnyPeriod(mine, e.getOccurredAt().toLocalDate()))
                .sorted(Comparator.comparing(SecLogDlpLeakEvent::getOccurredAt)
                        .thenComparing(SecLogDlpLeakEvent::getRowNo, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
        String period = mine.stream().max(Comparator.comparing(SecLogDlpKakaoApproval::getEndDate))
                .map(a -> a.getStartDate() + " ~ " + a.getEndDate()).orElse(null);
        int days = (int) out.stream().map(e -> e.getOccurredAt().toLocalDate()).distinct().count();
        List<DlpKakaoOutsideEventResponse.Row> rows = out.stream().limit(KAKAO_OUT_LIMIT)
                .map(e -> DlpKakaoOutsideEventResponse.Row.builder().rowNo(e.getRowNo()).occurredAt(e.getOccurredAt())
                        .occurredAtText(e.getOccurredAtText()).computerName(e.getComputerName()).actionName(e.getActionName())
                        .content(e.getContent()).fileList(e.getFileList()).build())
                .toList();
        return DlpKakaoOutsideEventResponse.builder().targetYm(targetYm).fileName(up.getOriginalFileName()).itemKey(key)
                .deptName(dept).userName(name).period(period).days(days).total(out.size()).limit(KAKAO_OUT_LIMIT).rows(rows).build();
    }

    static boolean isUnregistered(String media) {
        String m = nz(media).replace(" ", "");
        return m.contains("등록안") || m.contains("미등록") || m.equalsIgnoreCase("n") || m.toLowerCase(Locale.ROOT).contains("unregist");
    }

    // ---- 4. PC 카카오톡
    private DlpReportDataResponse.Kakao kakao(String ym, List<SecLogDlpLeakEvent> events, Map<String, SecLogDlpReportItem> items) {
        Map<String, long[]> cnt = new LinkedHashMap<>();
        Map<String, String[]> info = new HashMap<>();
        Map<String, Set<java.time.LocalDate>> days = new HashMap<>();
        // 사람별·날짜별 로그 수 ('건 수' = 승인 기간 밖 날의 로그 수 계산용)
        Map<String, Map<java.time.LocalDate, long[]>> dayCnt = new HashMap<>();
        long ev = 0;
        for (SecLogDlpLeakEvent e : events) {
            if (!isKakao(e)) {
                continue;
            }
            ev++;
            String k = userKey(e.getUserId(), e.getUserName());
            cnt.computeIfAbsent(k, x -> new long[1])[0]++;
            info.putIfAbsent(k, new String[]{e.getDeptName(), e.getUserName(), e.getUserId()});
            if (e.getOccurredAt() != null) {
                days.computeIfAbsent(k, x -> new java.util.TreeSet<>()).add(e.getOccurredAt().toLocalDate());
                dayCnt.computeIfAbsent(k, x -> new HashMap<>()).computeIfAbsent(e.getOccurredAt().toLocalDate(), x -> new long[1])[0]++;
            }
        }
        // 사용 부서 현황: 카카오톡 사용자 현황(승인 대장) 기준 — 보고서를 만든 날의 최신 대장으로 사용 중 인원
        java.time.LocalDate basis = SecLogTime.today();
        Map<String, Integer> head = headcounts(ym);
        List<DlpReportDataResponse.DeptRow> depts = new ArrayList<>();
        long headTotal = 0;
        long ledgerUsers = 0;
        Set<String> headCounted = new java.util.HashSet<>();
        // 담당자가 마우스로 바꾼 순서가 있으면 그 순서 (그 달까지 가장 최근에 저장한 달 기준), 없는 항목은 뒤에 기본 순서(인원 많은 순)
        Map<String, Integer> divOrder = savedOrder(S_DIV_ORDER, ym);
        Map<String, Integer> deptOrder = savedOrder(S_DEPT_ORDER, ym);
        for (Map.Entry<String, Map<String, Long>> dv : ordered(approvalService.activeByDivisionDept(basis), x -> x, divOrder).entrySet()) {
            for (Map.Entry<String, Long> en : ordered(dv.getValue(), x -> dv.getKey() + "|" + x, deptOrder).entrySet()) {
                Integer h = head.get(en.getKey());
                // 부서 인원은 부서 이름으로 저장 → 다른 사업부에 같은 이름 부서가 있어도 합계에는 1번만
                if (h != null && headCounted.add(en.getKey())) {
                    headTotal += h;
                }
                ledgerUsers += en.getValue();
                depts.add(DlpReportDataResponse.DeptRow.builder().divisionName(dv.getKey()).deptName(en.getKey())
                        .userCount(en.getValue()).headcount(h).build());
            }
        }
        // 사전승인: 직접 입력한 값이 있으면 그 값, 없으면 승인 대장(부서+이름, '신청중')으로 자동 판정
        List<SecLogDlpKakaoApproval> ledger = approvalService.active();
        YearMonth y = YearMonth.parse(ym, DateTimeFormatter.ofPattern("yyyyMM"));
        List<DlpReportDataResponse.PersonRow> users = persons(S_KAKAO, cnt, info, items).stream().map(p -> {
            SecLogDlpKakaoApprovalService.Match m = SecLogDlpKakaoApprovalService.match(ledger, p.getDeptName(), p.getUserName(),
                    new ArrayList<>(days.getOrDefault(p.getItemKey(), Set.of())), y);
            boolean manual = p.getManual1() != null;
            // 건 수 = 승인 기간 밖 날의 로그 수 ('승인 기간 밖 사용 N일' 펼쳐 보기 줄 수와 같음)
            //         대장에 없음·다른 부서로만 있음·대장상 승인·날짜 없는 로그만 있음 → 그 달 전체 로그 수
            List<SecLogDlpKakaoApproval> mine = SecLogDlpKakaoApprovalService.sameDeptName(ledger, p.getDeptName(), p.getUserName());
            long outCnt = 0;
            if (!mine.isEmpty()) {
                for (Map.Entry<java.time.LocalDate, long[]> d : dayCnt.getOrDefault(p.getItemKey(), Map.of()).entrySet()) {
                    if (!SecLogDlpKakaoApprovalService.inAnyPeriod(mine, d.getKey())) {
                        outCnt += d.getValue()[0];
                    }
                }
            }
            return DlpReportDataResponse.PersonRow.builder().itemKey(p.getItemKey()).deptName(p.getDeptName())
                    .userName(p.getUserName()).userId(p.getUserId()).count(outCnt > 0 ? outCnt : p.getCount())
                    .value1(manual ? p.getManual1() : m.approval())
                    .value2(p.getManual2() != null ? p.getManual2() : m.reason())
                    .manual1(p.getManual1()).manual2(p.getManual2())
                    .autoApproval(m.approval()).autoReason(m.reason()).autoNote(m.note())
                    .source(manual ? "MANUAL" : m.check() ? "CHECK" : "LEDGER").needConfirm(m.confirm()).build();
        }).toList();
        int allUsers = users.size();
        // 목록 = 승인 기간 밖 사용(대장에 없음·기간 밖·확인 필요) + 담당자가 직접 고른 사람 (직접 '승인'으로 바꿔도 그 달 화면엔 남김)
        users = users.stream().filter(u -> !"승인".equals(u.getAutoApproval()) || u.getManual1() != null)
                .sorted(Comparator.comparingLong(DlpReportDataResponse.PersonRow::getCount).reversed()
                        .thenComparing(u -> nz(u.getDeptName())).thenComparing(u -> nz(u.getUserName())))
                .toList();
        long unapproved = users.stream().filter(u -> !"승인".equals(u.getValue1())).count();
        return DlpReportDataResponse.Kakao.builder()
                .depts(depts).orderSaved(!divOrder.isEmpty() || !deptOrder.isEmpty()).userTotal(ledgerUsers).basisDate(basis).headcountTotal(headTotal)
                .users(users).allUserCount(allUsers).unapprovedCount(unapproved).eventCount(ev).build();
    }

    /**
     * PC 카카오톡 사용 = 대응 행동에 '허용' + 내용에 '네트워크(카카오톡)' (둘 다, 띄어쓰기 무시).
     * 차단된 전송 시도나 파일·정책 이름에만 '카카오'가 있는 로그는 사용으로 세지 않음.
     */
    static boolean isKakao(SecLogDlpLeakEvent e) {
        return noSpace(e.getActionName()).contains(KAKAO_ACTION) && noSpace(e.getContent()).contains(KAKAO_CONTENT);
    }

    private static String noSpace(String v) {
        return v == null ? "" : v.replaceAll("\\s+", "");
    }

    /** 부서 인원 (그 달 값, 없으면 가장 최근 달 값) */
    /** 저장된 순서: 그 달까지 순서를 저장한 가장 최근 달 1개의 값만 사용 (항목 → 순번) */
    private Map<String, Integer> savedOrder(String section, String ym) {
        List<SecLogDlpReportItem> all = itemRepository.findBySectionAndTargetYmLessThanEqualAndDeletedYnOrderByTargetYmDesc(section, ym, SecLogConstants.DELETED_N);
        Map<String, Integer> m = new HashMap<>();
        if (all.isEmpty()) {
            return m;
        }
        String latest = all.get(0).getTargetYm();
        for (SecLogDlpReportItem i : all) {
            if (!latest.equals(i.getTargetYm())) {
                break;
            }
            try {
                m.put(i.getItemKey(), Integer.parseInt(nz(i.getValue1()).trim()));
            } catch (NumberFormatException ignore) {
                // 숫자가 아닌 값은 무시
            }
        }
        return m;
    }

    /** 순번이 저장된 항목 먼저(순번 순), 없는 항목은 뒤에 원래 순서대로 (안정 정렬) */
    private static <V> Map<String, V> ordered(Map<String, V> src, java.util.function.Function<String, String> keyOf, Map<String, Integer> order) {
        if (order.isEmpty()) {
            return src;
        }
        List<String> keys = new ArrayList<>(src.keySet());
        keys.sort(Comparator.comparingInt(x -> order.getOrDefault(keyOf.apply(x), Integer.MAX_VALUE)));
        Map<String, V> out = new LinkedHashMap<>();
        keys.forEach(x -> out.put(x, src.get(x)));
        return out;
    }

    private Map<String, Integer> headcounts(String ym) {
        Map<String, Integer> m = new HashMap<>();
        for (SecLogDlpReportItem i : itemRepository.findBySectionAndTargetYmLessThanEqualAndDeletedYnOrderByTargetYmDesc(S_HEAD, ym, SecLogConstants.DELETED_N)) {
            if (!m.containsKey(i.getItemKey()) && StringUtils.hasText(i.getValue1())) {
                try {
                    m.put(i.getItemKey(), Integer.parseInt(i.getValue1().trim()));
                } catch (NumberFormatException ignore) {
                    // 숫자가 아닌 값은 무시
                }
            }
        }
        return m;
    }

    private static List<DlpReportDataResponse.PersonRow> persons(String section, Map<String, long[]> cnt, Map<String, String[]> info,
                                                                 Map<String, SecLogDlpReportItem> items) {
        List<DlpReportDataResponse.PersonRow> out = new ArrayList<>();
        cnt.forEach((k, c) -> {
            String[] i = info.get(k);
            SecLogDlpReportItem it = items.get(section + "|" + k);
            out.add(DlpReportDataResponse.PersonRow.builder().itemKey(k).deptName(i[0]).userName(i[1]).userId(i[2]).count(c[0])
                    .value1(it == null ? null : it.getValue1()).value2(it == null ? null : it.getValue2())
                    .manual1(it == null ? null : it.getValue1()).manual2(it == null ? null : it.getValue2()).build());
        });
        out.sort(Comparator.comparingLong(DlpReportDataResponse.PersonRow::getCount).reversed()
                .thenComparing(p -> nz(p.getDeptName())).thenComparing(p -> nz(p.getUserName())));
        return out;
    }

    // ---- 5·6. Privacy-I
    private DlpReportDataResponse.PrivacyiList privacyi(String ym, String kind, Map<String, SecLogDlpReportItem> items) {
        List<SecLogDlpPrivacyiRow> rows = privacyiRepository.findByTargetYmAndKindAndDeletedYnOrderByRowNoAsc(ym, kind, SecLogConstants.DELETED_N);
        String section = KIND_REINSTALL.equals(kind) ? S_REINSTALL : S_OFFLINE;
        if (KIND_OFFLINE.equals(kind)) {
            rows = new ArrayList<>(rows);
            rows.sort(Comparator.comparing((SecLogDlpPrivacyiRow r) -> r.getOfflineDays() == null ? -1 : r.getOfflineDays()).reversed()
                    .thenComparing(SecLogDlpPrivacyiRow::getRowNo));
        }
        List<DlpReportDataResponse.PiRow> out = new ArrayList<>();
        long longOff = 0;
        long done = 0;
        long leaveQuit = 0;
        long pending = 0;
        int rank = 0;
        for (SecLogDlpPrivacyiRow r : rows) {
            String key = "R" + r.getRowNo() + "|" + nz(r.getUserId()) + "|" + nz(r.getUserName());
            SecLogDlpReportItem it = items.get(section + "|" + key);
            String v1 = it == null ? null : it.getValue1();
            if (KIND_OFFLINE.equals(kind) && OFFLINE_OLD_DONE.equals(v1)) {
                v1 = OFFLINE_DONE;
            }
            out.add(DlpReportDataResponse.PiRow.builder().itemKey(key).rank(++rank).rowNo(r.getRowNo())
                    .deptName(r.getDeptName()).userName(r.getUserName()).userId(r.getUserId())
                    .eventAt(r.getEventAt() != null ? r.getEventAt().format(DT) : r.getEventAtText())
                    .offlineDays(r.getOfflineDays()).value1(v1).value2(it == null ? null : it.getValue2()).build());
            if (KIND_OFFLINE.equals(kind)) {
                if (r.getOfflineDays() == null || r.getOfflineDays() >= LONG_OFFLINE_DAYS) {
                    longOff++;
                }
                if (OFFLINE_DONE.equals(v1)) {
                    done++;
                } else if ("휴직".equals(v1) || "퇴사".equals(v1) || "휴직 및 퇴사".equals(v1)) {
                    leaveQuit++;
                } else {
                    pending++; // 미조치 / 보류 / 예전 값 '미조치 및 보류' / 아직 안 고름
                }
            }
        }
        return DlpReportDataResponse.PrivacyiList.builder()
                .fileName(!rows.isEmpty() ? rows.get(0).getFileName()
                        : items.containsKey(S_AGENT + "|" + AGENT_KEY) ? items.get(S_AGENT + "|" + AGENT_KEY).getValue2() : null).rows(out)
                .longOffline(longOff).actionDone(done).leaveQuit(leaveQuit).pending(pending).build();
    }

    // ---- 7·8. 생성형 AI
    private DlpReportDataResponse.Ai ai(List<SecLogDlpLeakEvent> events, Map<String, SecLogDlpReportItem> items, DlpReportDataResponse.Cover cover) {
        Map<String, Long> svc = new LinkedHashMap<>();
        Map<String, Map<String, Long>> dept = new LinkedHashMap<>();
        Map<String, long[]> userCnt = new LinkedHashMap<>();
        Map<String, String[]> info = new HashMap<>();
        Map<String, Set<String>> userFiles = new HashMap<>();
        Map<String, Map<String, Long>> userSvc = new HashMap<>();
        long ev = 0;
        for (SecLogDlpLeakEvent e : events) {
            String s = GenAiCatalog.fromDetail(e.getDetail()); // 올릴 때 저장한 AI_SERVICE 대신 매번 다시 판정
            if (s == null) {
                continue;
            }
            ev++;
            svc.merge(s, 1L, Long::sum);
            dept.computeIfAbsent(e.getDeptName() == null ? "(부서 없음)" : e.getDeptName(), x -> new LinkedHashMap<>()).merge(s, 1L, Long::sum);
            String k = userKey(e.getUserId(), e.getUserName());
            userCnt.computeIfAbsent(k, x -> new long[1])[0]++;
            info.putIfAbsent(k, new String[]{e.getDeptName(), e.getUserName(), e.getUserId()});
            userFiles.computeIfAbsent(k, x -> new LinkedHashSet<>()).addAll(fileNames(e.getFileList()));
            userSvc.computeIfAbsent(k, x -> new LinkedHashMap<>()).merge(s, 1L, Long::sum);
        }
        List<DlpReportDataResponse.CountRow> services = new ArrayList<>();
        svc.entrySet().stream().sorted(Map.Entry.<String, Long>comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey()))
                .forEach(en -> services.add(DlpReportDataResponse.CountRow.builder().rank(services.size() + 1).name(en.getKey()).count(en.getValue()).build()));
        List<DlpReportDataResponse.AiDeptRow> depts = new ArrayList<>();
        dept.entrySet().stream()
                .sorted(Comparator.comparingLong((Map.Entry<String, Map<String, Long>> en) -> -sum(en.getValue())).thenComparing(Map.Entry::getKey))
                .limit(TOP)
                .forEach(en -> depts.add(DlpReportDataResponse.AiDeptRow.builder().rank(depts.size() + 1).deptName(en.getKey())
                        .count(sum(en.getValue())).mainService(top(en.getValue())).build()));
        RiskKw kw = new RiskKw(keywords(cover.getCompanyKeywords()), keywords(cover.getMidKeywords()), keywords(cover.getLowKeywords()));
        // 순위: 건 수 많은 순 → 같으면 보안 위험도 높은 순(상 > 중 > 하, 직접 고른 값 우선) → 같으면 사람 구분 값 순, 10명에서 자름
        Map<String, Integer> riskRank = new HashMap<>();
        for (String k : userCnt.keySet()) {
            SecLogDlpReportItem it = items.get(S_AI + "|" + k);
            String manual = it == null ? null : it.getValue1();
            String r = manual != null && RISKS.contains(manual) ? manual
                    : suggestRisk(new ArrayList<>(userFiles.getOrDefault(k, Set.of())), kw)[0];
            riskRank.put(k, RISKS.indexOf(r));
        }
        List<DlpReportDataResponse.AiUserRow> users = new ArrayList<>();
        userCnt.entrySet().stream()
                .sorted(Comparator.comparingLong((Map.Entry<String, long[]> en) -> -en.getValue()[0])
                        .thenComparingInt(en -> riskRank.getOrDefault(en.getKey(), RISKS.size()))
                        .thenComparing(Map.Entry::getKey))
                .limit(TOP)
                .forEach(en -> {
                    String k = en.getKey();
                    String[] i = info.get(k);
                    List<String> files = new ArrayList<>(userFiles.getOrDefault(k, Set.of()));
                    String[] sug = suggestRisk(files, kw);
                    SecLogDlpReportItem it = items.get(S_AI + "|" + k);
                    String manual = it == null ? null : it.getValue1();
                    boolean isManual = manual != null && RISKS.contains(manual);
                    List<String> svcs = userSvc.getOrDefault(k, Map.of()).entrySet().stream()
                            .sorted(Map.Entry.<String, Long>comparingByValue().reversed()).map(Map.Entry::getKey).toList();
                    users.add(DlpReportDataResponse.AiUserRow.builder().itemKey(k).deptName(i[0]).userName(i[1]).userId(i[2])
                            .count(en.getValue()[0]).risk(isManual ? manual : sug[0]).riskSuggested(sug[0]).riskReason(sug[1])
                            .riskManual(isManual).files(files).filesByRisk(byRisk(files, kw)).services(svcs).build());
                });
        return DlpReportDataResponse.Ai.builder().eventCount(ev).services(services).depts(depts).users(users).build();
    }

    /** 보안 위험도 키워드 (상 = 표지 회사 식별 단어, 중·하 = 표지 위험도 키워드) */
    record RiskKw(List<String> high, List<String> mid, List<String> low) {
    }

    /**
     * 보안 위험도 자동 제안 (파일 이름에 키워드가 들어 있는지, 확장자는 보지 않음, 영어 대소문자 무시)
     * 상 키워드 → 중 키워드 → 하 키워드 순으로 보고 높은 쪽 우선, 어느 키워드에도 안 걸리면 '하' (키워드 없음 = 개인 파일로 봄)
     */
    static String[] suggestRisk(List<String> files, RiskKw kw) {
        String[][] lv = {{"상"}, {"중"}, {"하"}};
        List<List<String>> lists = List.of(kw.high(), kw.mid(), kw.low());
        for (int n = 0; n < 3; n++) {
            for (String f : files) {
                String w = hit(f, lists.get(n));
                if (w != null) {
                    return new String[]{lv[n][0], "파일 이름에 " + lv[n][0] + " 키워드 '" + w + "' (" + f + ")"};
                }
            }
        }
        return new String[]{"하", files.isEmpty() ? "파일 정보 없음" : "키워드 없음 - 개인 파일로 봄 (" + files.get(0) + ")"};
    }

    /** 파일 순서 = 보안 위험도 근거 먼저: 상 키워드 → 중 키워드 → 하 키워드 → 키워드 없음 (같은 묶음 안은 올린 순서) - PPT 06·메일 {주요파일} 용 */
    static List<String> byRisk(List<String> files, RiskKw kw) {
        List<String> out = new ArrayList<>(files);
        out.sort(Comparator.comparingInt(f -> hit(f, kw.high()) != null ? 0 : hit(f, kw.mid()) != null ? 1 : hit(f, kw.low()) != null ? 2 : 3));
        return out;
    }

    private static String hit(String f, List<String> words) {
        String lf = f.toLowerCase(Locale.ROOT);
        for (String w : words) {
            if (lf.contains(w.toLowerCase(Locale.ROOT))) {
                return w;
            }
        }
        return null;
    }

    /** 파일 목록 → 파일 이름들 (크기 표기 제거) */
    static List<String> fileNames(String fileList) {
        List<String> out = new ArrayList<>();
        if (!StringUtils.hasText(fileList)) {
            return out;
        }
        for (String p : fileList.split("[,;\\n]")) {
            String n = FILE_SIZE_SUFFIX.matcher(p.trim()).replaceAll("").trim();
            if (!n.isEmpty()) {
                out.add(n);
            }
        }
        if (out.isEmpty()) {
            out.add(fileList.trim());
        }
        return out;
    }

    private static List<String> keywords(String v) {
        List<String> out = new ArrayList<>();
        if (StringUtils.hasText(v)) {
            for (String p : v.split("[,\\n]")) {
                if (!p.trim().isEmpty()) {
                    out.add(p.trim());
                }
            }
        }
        return out;
    }

    private static long sum(Map<String, Long> m) {
        return m.values().stream().mapToLong(Long::longValue).sum();
    }

    private static String top(Map<String, Long> m) {
        return m.entrySet().stream().max(Map.Entry.<String, Long>comparingByValue().thenComparing(Map.Entry.comparingByKey(Comparator.reverseOrder())))
                .map(Map.Entry::getKey).orElse(null);
    }

    // ================================================================== 저장

    @Transactional
    public void save(String targetYm, DlpReportSaveRequest req, Long userId) {
        validateYm(targetYm);
        if (req.getCover() != null) {
            DlpReportSaveRequest.Cover c = req.getCover();
            SecLogDlpReport r = reportRepository.findByTargetYmAndDeletedYn(targetYm, SecLogConstants.DELETED_N).orElse(null);
            if (r == null) {
                reportRepository.save(SecLogDlpReport.builder().targetYm(targetYm).reportType(blank(c.getReportType()))
                        .targetSystem(blank(c.getTargetSystem())).writerDept(blank(c.getWriterDept()))
                        .companyKeywords(blank(c.getCompanyKeywords())).createdBy(userId).build());
            } else {
                r.update(blank(c.getReportType()), blank(c.getTargetSystem()), blank(c.getWriterDept()), blank(c.getCompanyKeywords()), userId);
            }
        }
        if (req.getItems() == null) {
            return;
        }
        for (DlpReportSaveRequest.Item i : req.getItems()) {
            String section = i.getSection().trim().toUpperCase(Locale.ROOT);
            if (!SECTIONS.contains(section)) {
                throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "알 수 없는 보고서 항목입니다: " + i.getSection());
            }
            String v1 = blank(i.getValue1());
            String v2 = blank(i.getValue2());
            String key = i.getItemKey().trim();
            if (S_RISK_KW.equals(section) && (!RISK_KW_KEYS.contains(key) || v1 != null)) {
                throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "보안 위험도 키워드는 '중' 또는 '하' 칸만 저장할 수 있습니다.");
            }
            SecLogDlpReportItem it = itemRepository.findByTargetYmAndSectionAndItemKey(targetYm, section, key).orElse(null);
            // 예전 값('휴직 및 퇴사'·'미조치 및 보류'·'조치완료')은 이미 저장된 같은 값을 그대로 다시 보낼 때만 허용 (다른 칸 저장 시 오류 방지, 새로 고를 수는 없음)
            boolean keepLegacy = S_OFFLINE.equals(section) && v1 != null && OFFLINE_LEGACY.contains(v1) && it != null && v1.equals(it.getValue1());
            if (!keepLegacy) {
                checkValue(section, v1);
            }
            if (it == null) {
                // 위험도 키워드는 비워도 저장 (그 달부터 '없음'으로 이어짐 - 기본 업무 단어로 되돌아가지 않게)
                if (v1 == null && v2 == null && !S_RISK_KW.equals(section)) {
                    continue;
                }
                itemRepository.save(SecLogDlpReportItem.builder().targetYm(targetYm).section(section).itemKey(key)
                        .value1(v1).value2(v2).createdBy(userId).build());
            } else if (!eq(it.getValue1(), v1) || !eq(it.getValue2(), v2)) {
                it.changeValues(v1, v2, userId);
            }
        }
    }

    private static void checkValue(String section, String v1) {
        if (v1 == null) {
            return;
        }
        switch (section) {
            case S_USB, S_KAKAO -> {
                if (!APPROVAL.contains(v1)) {
                    throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "승인 여부는 '승인' 또는 '미승인' 입니다.");
                }
            }
            case S_OFFLINE -> {
                if (!OFFLINE_ACTIONS.contains(v1)) {
                    throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "조치 구분은 활성화 완료 / 휴직 / 퇴사 / 미조치 / 보류 중 하나입니다.");
                }
            }
            case S_AI -> {
                if (!RISKS.contains(v1)) {
                    throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "보안 위험도는 상 / 중 / 하 중 하나입니다.");
                }
            }
            case S_DIV_ORDER, S_DEPT_ORDER -> {
                if (!v1.matches("^\\d{1,6}$")) {
                    throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "순서 값이 올바르지 않습니다.");
                }
            }
            case S_HEAD -> {
                if (!v1.matches("^\\d{1,6}$")) {
                    throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "부서 인원은 숫자로 입력하세요.");
                }
            }
            default -> {
                // 재설치: 선택 값 없음
            }
        }
    }

    // ================================================================== Privacy-I 목록 파일

    /**
     * 목록 파일 올리기 결과
     * @param saved   저장한 인원 (장기 미접속은 미접속일 7일 이상만)
     * @param total   파일에서 읽은 인원
     * @param shortCount   뺀 인원 - 장기 미접속: 미접속일 7일 미만 / 재설치: 설치 일시가 그 달이 아님
     * @param unknownCount 판단할 수 없어 뺀 인원 - 장기 미접속: 미접속일·최종 오프라인 일시 모두 없음 / 재설치: 설치 일시 없음
     */
    public record PiUploadResult(int saved, int total, int shortCount, int unknownCount) {
    }

    /** Privacy-I Agent 현황 파일 올리기 결과 (재설치 + 장기 미접속) */
    public record AgentUploadResult(String fileName, PiUploadResult reinstall, PiUploadResult offline) {
    }

    /**
     * 목록 파일 올리기 (같은 달·같은 종류는 이전 목록을 소프트 삭제 후 교체)
     * - Privacy-I 'Agent List' 엑셀 그대로 올림: 위쪽 부서별 요약 표 아래의 '사용자 이름' 머리글 행을 찾아 그 아래를 읽음
     * - 재설치: '설치 일시'가 그 달인 사람만 저장
     * - 장기 미접속: '미접속일' 열이 7일 이상인 사람만 저장 (비어 있으면 최종 오프라인 일시로 계산)
     */
    @Transactional
    public PiUploadResult uploadPrivacyi(String targetYm, String kind, MultipartFile file, Long userId) {
        validateYm(targetYm);
        String k = kind == null ? "" : kind.trim().toUpperCase(Locale.ROOT);
        if (!KIND_REINSTALL.equals(k) && !KIND_OFFLINE.equals(k)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "목록 종류는 REINSTALL(재설치) 또는 OFFLINE(장기 미접속) 입니다.");
        }
        return importKind(readPiFile(file), targetYm, k, userId);
    }

    /**
     * Privacy-I Agent 현황 파일 1개로 재설치·장기 미접속 목록을 함께 반영 (DLP 모니터링 ② 단계)
     * - 재설치 = 설치 일시가 그 달인 사람, 장기 미접속 = 미접속일 7일 이상인 사람
     */
    @Transactional
    public AgentUploadResult uploadAgent(String targetYm, MultipartFile file, Long userId) {
        validateYm(targetYm);
        PiFile f = readPiFile(file);
        PiUploadResult re = importKind(f, targetYm, KIND_REINSTALL, userId);
        PiUploadResult off = importKind(f, targetYm, KIND_OFFLINE, userId);
        String total = String.valueOf(off.total());
        SecLogDlpReportItem it = itemRepository.findByTargetYmAndSectionAndItemKey(targetYm, S_AGENT, AGENT_KEY).orElse(null);
        if (it == null) {
            itemRepository.save(SecLogDlpReportItem.builder().targetYm(targetYm).section(S_AGENT).itemKey(AGENT_KEY)
                    .value1(total).value2(cut(f.name(), 1000)).createdBy(userId).build());
        } else {
            it.changeValues(total, cut(f.name(), 1000), userId);
        }
        return new AgentUploadResult(f.name(), re, off);
    }

    /** 올린 목록 파일 (이름 + 시트별 행) */
    private record PiFile(String name, List<List<ExcelTextConverter.SheetRow>> tables) {
    }

    private PiFile readPiFile(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "올릴 목록 파일이 없습니다.");
        }
        if (file.getSize() > MAX_LIST_FILE) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "목록 파일은 최대 20MB 까지 올릴 수 있습니다.");
        }
        String name = StringUtils.getFilename(StringUtils.cleanPath(nz(file.getOriginalFilename())).replace('\\', '/'));
        String ext = nz(StringUtils.getFilenameExtension(name)).toLowerCase(Locale.ROOT);
        if (!Set.of("xlsx", "xls", "csv", "tsv", "txt").contains(ext) || name.length() > 255) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "목록 파일은 엑셀(.xlsx, .xls) 또는 CSV(.csv) 파일만 올릴 수 있습니다.");
        }
        byte[] content;
        try {
            content = file.getBytes();
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "목록 파일을 읽을 수 없습니다.");
        }
        List<List<ExcelTextConverter.SheetRow>> tables = new ArrayList<>();
        if (ExcelTextConverter.isExcel(name)) {
            excelTextConverter.readAllSheets(content).forEach(sh -> tables.add(sh.rows()));
        } else {
            tables.add(SecLogDlpLeakService.csvRows(content));
        }
        return new PiFile(name, tables);
    }

    /** 종류 1개 반영 (머리글 행을 찾아 그 아래를 읽고, 이 달·이 종류 목록 교체) */
    private PiUploadResult importKind(PiFile f, String targetYm, String k, Long userId) {
        LocalDateTime base = baseTime(targetYm);
        for (List<ExcelTextConverter.SheetRow> rows : f.tables()) {
            // 머리글 행 찾기 (위쪽 부서별 요약 표가 길어도 찾도록 앞쪽 300행까지)
            for (int h = 0; h < Math.min(HEADER_SCAN_ROWS, rows.size()); h++) {
                Map<String, Integer> col = piColumns(rows.get(h).cells(), k);
                if (col.containsKey("user")) {
                    int[] cnt = new int[3];
                    List<SecLogDlpPrivacyiRow> out = toPiRows(rows, h, col, targetYm, k, f.name(), base, userId, cnt);
                    privacyiRepository.softDelete(targetYm, k, userId, SecLogTime.now());
                    privacyiRepository.saveAll(out);
                    return new PiUploadResult(out.size(), cnt[0], cnt[1], cnt[2]);
                }
            }
        }
        throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE,
                "Privacy-I 목록 형식이 아닙니다. 머리글에 '사용자 이름'(또는 이름·성명) 열이 있어야 합니다.");
    }

    private static Map<String, Integer> piColumns(List<String> header, String kind) {
        Map<String, Integer> col = new LinkedHashMap<>();
        for (int c = 0; c < header.size(); c++) {
            String h = nz(header.get(c)).replaceAll("[\\s_\\-]", "").toLowerCase(Locale.ROOT);
            if (h.isEmpty()) {
                continue;
            }
            if (!col.containsKey("dept") && (h.contains("부서"))) {
                col.put("dept", c);
            } else if (!col.containsKey("user") && (h.equals("사용자이름") || h.equals("사용자명") || h.equals("이름") || h.equals("성명") || h.equals("사용자"))) {
                col.put("user", c);
            } else if (!col.containsKey("id") && (h.contains("아이디") || h.equals("사용자id") || h.equals("id") || h.equals("계정") || h.equals("사번"))) {
                col.put("id", c);
            } else if (!col.containsKey("days") && (h.contains("미접속일") || h.contains("미접속일수") || h.contains("경과일") || h.contains("오프라인일수"))) {
                col.put("days", c);
            } else if (!col.containsKey("at") && (KIND_REINSTALL.equals(kind)
                    ? (h.contains("설치") && (h.contains("일시") || h.contains("일자") || h.contains("시간") || h.contains("날짜")))
                    : (h.contains("오프라인") || h.contains("최종접속") || h.contains("마지막접속") || h.contains("최근접속")))) {
                col.put("at", c);
            }
        }
        if (!col.containsKey("at")) {
            for (int c = 0; c < header.size(); c++) {
                String h = nz(header.get(c)).replaceAll("\\s", "");
                if (h.contains("일시") || h.contains("일자") || h.contains("날짜")) {
                    col.put("at", c);
                    break;
                }
            }
        }
        return col;
    }

    /** cnt[0] = 읽은 인원, cnt[1] = 기준 밖이라 뺀 인원 (7일 미만 / 설치 일시가 그 달 아님), cnt[2] = 날짜를 알 수 없어 뺀 인원 */
    private static List<SecLogDlpPrivacyiRow> toPiRows(List<ExcelTextConverter.SheetRow> rows, int h, Map<String, Integer> col,
                                                       String ym, String kind, String fileName, LocalDateTime base, Long userId,
                                                       int[] cnt) {
        List<SecLogDlpPrivacyiRow> out = new ArrayList<>();
        for (int i = h + 1; i < rows.size(); i++) {
            List<String> cells = rows.get(i).cells();
            String user = cell(cells, col.get("user"));
            String id = cell(cells, col.get("id"));
            if (user == null && id == null) {
                continue;
            }
            cnt[0]++;
            if (cnt[0] > MAX_LIST_ROWS) {
                throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "목록은 최대 20,000행까지 올릴 수 있습니다.");
            }
            String atText = cell(cells, col.get("at"));
            LocalDateTime at = SecLogPiiDownloadService.parseDateTime(atText);
            Integer days = null;
            if (KIND_REINSTALL.equals(kind)) {
                // 재설치 = 설치 일시가 그 달인 사람
                if (at == null) {
                    cnt[2]++;
                    continue;
                }
                if (!YearMonth.from(at).equals(YearMonth.parse(ym, DateTimeFormatter.ofPattern("yyyyMM")))) {
                    cnt[1]++;
                    continue;
                }
            }
            if (KIND_OFFLINE.equals(kind)) {
                days = toInt(cell(cells, col.get("days")));
                if (days == null && at != null) {
                    days = (int) Math.max(0, Duration.between(at, base).toDays());
                }
                // 장기 미접속 = 미접속일 7일 이상만
                if (days == null) {
                    cnt[2]++;
                    continue;
                }
                if (days < LONG_OFFLINE_DAYS) {
                    cnt[1]++;
                    continue;
                }
            }
            out.add(SecLogDlpPrivacyiRow.builder().targetYm(ym).kind(kind).fileName(fileName).rowNo(rows.get(i).rowNo())
                    .deptName(cut(cell(cells, col.get("dept")), 200)).userName(cut(user, 200)).userId(cut(id, 200))
                    .eventAt(at).eventAtText(cut(atText, 50)).offlineDays(days).createdBy(userId).build());
        }
        return out;
    }

    /** 미접속일 계산 기준: 그 달 말일 끝 (지금이 더 이르면 지금) */
    private static LocalDateTime baseTime(String ym) {
        YearMonth y = YearMonth.parse(ym, DateTimeFormatter.ofPattern("yyyyMM"));
        LocalDateTime end = y.atEndOfMonth().atTime(23, 59, 59);
        LocalDateTime now = SecLogTime.now();
        return now.isBefore(end) ? now : end;
    }

    // ================================================================== 공통

    private static void validateYm(String ym) {
        if (ym == null || !ym.matches("^\\d{4}(0[1-9]|1[0-2])$")) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "대상 연월은 YYYYMM 형식입니다.");
        }
    }

    static String userKey(String id, String name) {
        return StringUtils.hasText(id) ? id.trim() : StringUtils.hasText(name) ? name.trim() : "(사용자 없음)";
    }

    private static String cell(List<String> cells, Integer c) {
        if (c == null || c >= cells.size() || cells.get(c) == null) {
            return null;
        }
        String v = cells.get(c).trim();
        return v.isEmpty() ? null : v;
    }

    private static Integer toInt(String v) {
        if (v == null) {
            return null;
        }
        Matcher m = Pattern.compile("\\d{1,6}").matcher(v.replace(",", ""));
        return m.find() ? Integer.parseInt(m.group()) : null;
    }

    private static String nz(String v) {
        return v == null ? "" : v;
    }

    private static String blank(String v) {
        return StringUtils.hasText(v) ? v.trim() : null;
    }

    private static boolean eq(String a, String b) {
        return a == null ? b == null : a.equals(b);
    }

    private static String cut(String v, int max) {
        return v == null ? null : v.length() <= max ? v : v.substring(0, max);
    }
}
