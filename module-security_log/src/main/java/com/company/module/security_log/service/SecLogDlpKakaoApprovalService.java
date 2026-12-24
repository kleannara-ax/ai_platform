package com.company.module.security_log.service;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.EntityNotFoundException;
import com.company.core.common.exception.ErrorCode;
import com.company.module.security_log.dto.DlpKakaoApprovalResponse;
import com.company.module.security_log.dto.DlpKakaoApprovalSaveRequest;
import com.company.module.security_log.dto.DlpKakaoImportResponse;
import com.company.module.security_log.entity.SecLogDlpKakaoApproval;
import com.company.module.security_log.entity.SecLogDlpOrg;
import com.company.module.security_log.repository.SecLogDlpKakaoApprovalRepository;
import com.company.module.security_log.repository.SecLogDlpOrgRepository;
import com.company.module.security_log.support.SecLogTime;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.BorderStyle;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.DateUtil;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.FormulaEvaluator;
import org.apache.poi.ss.usermodel.HorizontalAlignment;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.VerticalAlignment;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.usermodel.WorkbookFactory;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * DLP 모니터링 - PC 카카오톡 사용 승인 대장 (전자결재 승인 건, 기존 엑셀 대장 대체)
 * <ul>
 *   <li>신청 상태: '신청중' / '퇴사' (수정에서 선택 - 한 줄을 바꾸면 같은 사람(부서+이름)의 줄 모두 같이 바뀜)</li>
 *   <li>'퇴사'인 사람: 대장 상태 = 퇴사, 사용 중 인원·메일 알림 대상에서 빠짐 (보고서 사전승인은 신청 기간대로 판정)</li>
 *   <li>상태(사용 중·7일 내 만료·만료·시작 전)·최신여부는 오늘 날짜로 계산</li>
 *   <li>사람 맞추기 = 부서 + 이름 (띄어쓰기·대소문자 무시, 괄호 안 표기는 있어도 없어도 같은 부서로 봄)</li>
 *   <li>등록·수정: ADMIN, MANAGER / 삭제: ADMIN / 조회·엑셀 내려받기: 전원</li>
 * </ul>
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SecLogDlpKakaoApprovalService {

    public static final int EXPIRING_DAYS = 7;

    private final SecLogDlpKakaoApprovalRepository repository;
    private final SecLogDlpOrgRepository orgRepository;

    // ================================================================== 조회

    public DlpKakaoApprovalResponse getList() {
        LocalDate today = SecLogTime.now().toLocalDate();
        List<SecLogDlpKakaoApproval> all = repository.findByDeletedYnOrderByEndDateDescKakaoApprovalIdDesc(SecLogConstants.DELETED_N);
        Map<String, Long> latest = latestIds(all);
        OrgIndex orgs = orgIndex();
        long[] c = new long[5];
        long orgErr = 0;
        Map<Long, LocalDate> next = nextStarts(all);
        List<DlpKakaoApprovalResponse.Row> rows = new ArrayList<>();
        for (SecLogDlpKakaoApproval a : all) {
            String st = listState(a, today);
            LocalDate nextStart = "EXPIRING".equals(st) ? next.get(a.getKakaoApprovalId()) : null;
            if (nextStart != null) {
                st = "EXTENDED"; // 7일 내 만료지만 빈 날 없이 이어지는 다음 기간이 등록됨 → 할 일 없음
            }
            switch (st) {
                case "ACTIVE", "EXTENDED" -> c[0]++;
                case "EXPIRING" -> c[1]++;
                case "EXPIRED" -> c[2]++;
                case "RETIRED" -> c[4]++;
                default -> c[3]++;
            }
            String[] oe = orgs.check(a.getDivisionName(), a.getDeptName());
            if (oe != null) {
                orgErr++;
            }
            rows.add(DlpKakaoApprovalResponse.Row.builder()
                    .kakaoApprovalId(a.getKakaoApprovalId()).divisionName(a.getDivisionName()).deptName(a.getDeptName())
                    .userName(a.getUserName()).startDate(a.getStartDate()).endDate(a.getEndDate()).applyStatus(a.getApplyStatus())
                    .approvalDocNo(a.getApprovalDocNo()).reason(a.getReason())
                    .state(st).stateLabel(stateLabel(st)).daysLeft(ChronoUnit.DAYS.between(today, a.getEndDate()))
                    .nextStartDate(nextStart)
                    .retired(a.isRetired())
                    .orgError(oe == null ? null : oe[1]).orgErrorAt(oe == null ? null : oe[0])
                    .latestYn(a.getKakaoApprovalId().equals(latest.get(personKey(a.getDeptName(), a.getUserName()))) ? "Y" : "N")
                    .createdAt(a.getCreatedAt()).updatedAt(a.getUpdatedAt())
                    .build());
        }
        return DlpKakaoApprovalResponse.builder().today(today)
                .activeCount(c[0]).expiringCount(c[1]).expiredCount(c[2]).beforeCount(c[3]).retiredCount(c[4]).orgErrorCount(orgErr).rows(rows).build();
    }

    /** 사업부·부서 관리 목록 (삭제 안 된 것, 이름 = 앞뒤 공백 뺀 그대로) */
    private OrgIndex orgIndex() {
        List<SecLogDlpOrg> list = orgRepository.findByDeletedYnOrderByOrgNameAsc(SecLogConstants.DELETED_N);
        Map<String, SecLogDlpOrg> divs = new HashMap<>();
        list.stream().filter(SecLogDlpOrg::isDivision).forEach(d -> divs.put(d.getOrgName().trim(), d));
        Map<Long, Map<String, SecLogDlpOrg>> depts = new HashMap<>();
        list.stream().filter(o -> !o.isDivision())
                .forEach(o -> depts.computeIfAbsent(o.getParentOrgId(), k -> new HashMap<>()).put(o.getOrgName().trim(), o));
        return new OrgIndex(divs, depts);
    }

    /** 대장 줄의 사업부·부서가 '사업부·부서 관리'에 있는지 */
    private record OrgIndex(Map<String, SecLogDlpOrg> divs, Map<Long, Map<String, SecLogDlpOrg>> depts) {
        /** @return null = 정상, [DIVISION|DEPT, 설명] = 문제 */
        String[] check(String div, String dept) {
            String dv = div == null ? "" : div.trim();
            String dp = dept == null ? "" : dept.trim();
            if (dv.isEmpty()) {
                return new String[]{"DIVISION", "사업부 비어 있음"};
            }
            SecLogDlpOrg d = divs.get(dv);
            if (d == null) {
                return new String[]{"DIVISION", "사업부·부서 관리에 없는 사업부"};
            }
            if (!"Y".equals(d.getUseYn())) {
                return new String[]{"DIVISION", "사용 안 함으로 바뀐 사업부"};
            }
            SecLogDlpOrg t = depts.getOrDefault(d.getOrgId(), Map.of()).get(dp);
            if (t == null) {
                return new String[]{"DEPT", "'" + dv + "' 아래에 없는 부서"};
            }
            if (!"Y".equals(t.getUseYn())) {
                return new String[]{"DEPT", "사용 안 함으로 바뀐 부서"};
            }
            return null;
        }
    }

    /**
     * 대장 전체 줄 ('신청중' + '퇴사') - 보고서 사전승인 판정에 씀 (퇴사 줄도 신청 기간대로 판정)
     */
    public List<SecLogDlpKakaoApproval> active() {
        return repository.findByDeletedYnOrderByEndDateDescKakaoApprovalIdDesc(SecLogConstants.DELETED_N);
    }

    /** 퇴사가 아닌 사람(부서+이름)의 줄 - 메일 알림 대상·사용 중 인원 계산에 씀 (퇴사 줄이 하나라도 있으면 그 사람 전체 제외) */
    public List<SecLogDlpKakaoApproval> mailTargets() {
        List<SecLogDlpKakaoApproval> all = repository.findByDeletedYnOrderByEndDateDescKakaoApprovalIdDesc(SecLogConstants.DELETED_N);
        java.util.Set<String> retired = new java.util.HashSet<>();
        all.stream().filter(SecLogDlpKakaoApproval::isRetired).forEach(a -> retired.add(personKey(a.getDeptName(), a.getUserName())));
        return all.stream().filter(a -> !a.isRetired())
                .filter(a -> !retired.contains(personKey(a.getDeptName(), a.getUserName()))).toList();
    }

    /**
     * 연장 등록 판정: 줄마다 '빈 날 없이 이어지는 다음 기간'의 시작일 (없으면 맵에 없음)
     * - 같은 사람(사업부+부서+이름, 등록 막기와 같은 기준 {@link #fullKey})의 퇴사 아닌 다른 줄 중 시작일 ≤ 이 줄 종료일 + 1일 이고 종료일 > 이 줄 종료일 인 줄
     * - 그런 줄이 여러 개면 시작일이 가장 이른 줄
     */
    static Map<Long, LocalDate> nextStarts(List<SecLogDlpKakaoApproval> all) {
        Map<String, List<SecLogDlpKakaoApproval>> byPerson = new HashMap<>();
        all.stream().filter(a -> !a.isRetired())
                .forEach(a -> byPerson.computeIfAbsent(fullKey(a.getDivisionName(), a.getDeptName(), a.getUserName()), k -> new ArrayList<>()).add(a));
        Map<Long, LocalDate> out = new HashMap<>();
        for (List<SecLogDlpKakaoApproval> list : byPerson.values()) {
            for (SecLogDlpKakaoApproval a : list) {
                LocalDate limit = a.getEndDate().plusDays(1);
                list.stream()
                        .filter(y -> !y.getKakaoApprovalId().equals(a.getKakaoApprovalId()))
                        .filter(y -> !y.getStartDate().isAfter(limit) && y.getEndDate().isAfter(a.getEndDate()))
                        .map(SecLogDlpKakaoApproval::getStartDate).min(Comparator.naturalOrder())
                        .ifPresent(d -> out.put(a.getKakaoApprovalId(), d));
            }
        }
        return out;
    }

    /** 대장 화면 상태: 신청 상태가 '퇴사'면 날짜와 상관없이 퇴사, 아니면 날짜로 계산 */
    static String listState(SecLogDlpKakaoApproval a, LocalDate today) {
        return a.isRetired() ? "RETIRED" : state(a, today);
    }


    /** 대장에 사업부가 비어 있을 때 묶는 이름 */
    public static final String NO_DIVISION = "(사업부 없음)";

    /**
     * 사업부 → 부서별 사용 중 인원 (카카오톡 사용자 현황 '부서별 사용 중 현황' 과 같은 기준)
     * - 사용 중 = today 기준 신청 기간 안 (7일 내 만료 포함), 같은 부서·이름 = 1명 (종료일이 가장 늦은 줄의 사업부)
     * - 신청 상태 '퇴사'인 사람은 뺌
     * @return 사업부 → (부서 → 인원). 사업부 = 소계 많은 순, 부서 = 인원 많은 순, 같으면 이름 순
     */
    public Map<String, Map<String, Long>> activeByDivisionDept(LocalDate today) {
        Map<String, SecLogDlpKakaoApproval> people = new HashMap<>();
        for (SecLogDlpKakaoApproval a : mailTargets()) {
            String st = state(a, today);
            if ("ACTIVE".equals(st) || "EXPIRING".equals(st)) {
                people.merge(personKey(a.getDeptName(), a.getUserName()), a,
                        (x, y) -> x.getEndDate().isAfter(y.getEndDate()) ? x : y);
            }
        }
        Map<String, Map<String, Long>> cnt = new HashMap<>();
        people.values().forEach(a -> cnt.computeIfAbsent(
                        StringUtils.hasText(a.getDivisionName()) ? a.getDivisionName().trim() : NO_DIVISION, x -> new HashMap<>())
                .merge(a.getDeptName(), 1L, Long::sum));
        Map<String, Map<String, Long>> out = new LinkedHashMap<>();
        cnt.entrySet().stream()
                .sorted(Comparator.comparingLong((Map.Entry<String, Map<String, Long>> e) -> sumOf(e.getValue())).reversed()
                        .thenComparing(Map.Entry::getKey))
                .forEach(e -> {
                    Map<String, Long> depts = new LinkedHashMap<>();
                    e.getValue().entrySet().stream()
                            .sorted(Map.Entry.<String, Long>comparingByValue().reversed().thenComparing(Map.Entry.comparingByKey()))
                            .forEach(d -> depts.put(d.getKey(), d.getValue()));
                    out.put(e.getKey(), depts);
                });
        return out;
    }

    private static long sumOf(Map<String, Long> m) {
        return m.values().stream().mapToLong(Long::longValue).sum();
    }

    static String state(SecLogDlpKakaoApproval a, LocalDate today) {
        if (today.isBefore(a.getStartDate())) {
            return "BEFORE";
        }
        if (today.isAfter(a.getEndDate())) {
            return "EXPIRED";
        }
        return ChronoUnit.DAYS.between(today, a.getEndDate()) <= EXPIRING_DAYS ? "EXPIRING" : "ACTIVE";
    }

    private static String stateLabel(String st) {
        return switch (st) {
            case "ACTIVE" -> "사용 중";
            case "EXPIRING" -> "7일 내 만료";
            case "EXTENDED" -> "연장 등록됨";
            case "EXPIRED" -> "만료";
            case "RETIRED" -> "퇴사";
            default -> "시작 전";
        };
    }

    /** 같은 사람(부서+이름) 중 종료일이 가장 늦은 건 (같으면 나중에 등록한 건) */
    private static Map<String, Long> latestIds(List<SecLogDlpKakaoApproval> all) {
        Map<String, SecLogDlpKakaoApproval> best = new HashMap<>();
        for (SecLogDlpKakaoApproval a : all) {
            best.merge(personKey(a.getDeptName(), a.getUserName()), a, (x, y) -> {
                int c = x.getEndDate().compareTo(y.getEndDate());
                return c > 0 || (c == 0 && x.getKakaoApprovalId() > y.getKakaoApprovalId()) ? x : y;
            });
        }
        Map<String, Long> out = new HashMap<>();
        best.forEach((k, v) -> out.put(k, v.getKakaoApprovalId()));
        return out;
    }

    // ================================================================== 사전승인 자동 판정

    /**
     * 판정 결과
     * @param approval 승인 / 미승인 / null(확인 필요)
     * @param reason   대장 사유 (승인일 때)
     * @param note     판정 근거 한 줄
     * @param check    확인 필요 (같은 이름이 다른 부서에만 있음)
     * @param confirm  담당자 확인 필요 (승인 기간 밖 사용 / 같은 이름이 다른 부서에만 있음)
     */
    public record Match(String approval, String reason, String note, boolean check, boolean confirm) {
    }

    /**
     * 카카오톡 사용자 1명의 사전승인 판정
     * - 부서+이름이 맞는 '신청중' 건 중 사용한 날(없으면 그 달)이 모두 신청 기간 안 → 승인
     * - 맞는 건이 있지만 기간 밖 사용 → 미승인 / 같은 이름이 다른 부서에만 있음 → 확인 필요 / 없음 → 미승인
     */
    public static Match match(List<SecLogDlpKakaoApproval> ledger, String dept, String name, List<LocalDate> usedDays, YearMonth ym) {
        if (!StringUtils.hasText(name)) {
            return new Match("미승인", null, "이름 없음 - 대장과 맞출 수 없음", false, false);
        }
        String n = norm(name);
        List<SecLogDlpKakaoApproval> sameName = ledger.stream().filter(a -> norm(a.getUserName()).equals(n)).toList();
        List<SecLogDlpKakaoApproval> mine = sameName.stream().filter(a -> sameDept(a.getDeptName(), dept)).toList();
        if (mine.isEmpty()) {
            if (!sameName.isEmpty()) {
                String others = String.join(", ", sameName.stream().map(SecLogDlpKakaoApproval::getDeptName).distinct().toList());
                return new Match(null, null, "확인 필요 - 대장에 같은 이름이 다른 부서(" + others + ")로 있음", true, true);
            }
            return new Match("미승인", null, "승인 대장에 없음", false, false);
        }
        List<LocalDate> days = usedDays.isEmpty() ? List.of(ym.atDay(1), ym.atEndOfMonth()) : usedDays;
        long outside = days.stream().filter(d -> mine.stream().noneMatch(a -> !d.isBefore(a.getStartDate()) && !d.isAfter(a.getEndDate()))).count();
        SecLogDlpKakaoApproval best = mine.stream().max(Comparator.comparing(SecLogDlpKakaoApproval::getEndDate)).get();
        String period = best.getStartDate() + " ~ " + best.getEndDate();
        if (outside == 0) {
            return new Match("승인", best.getReason(), "승인 대장 " + period, false, false);
        }
        return new Match("미승인", null, usedDays.isEmpty() ? "승인 기간이 그 달 전체를 덮지 않음 (대장 " + period + ")"
                : "승인 기간 밖 사용 " + outside + "일 (대장 " + period + ")", false, true);
    }

    /** 부서+이름이 맞는 대장 건 (match() 와 같은 기준 - 이름은 띄어쓰기·대소문자 무시, 부서는 괄호 표기 무시) */
    static List<SecLogDlpKakaoApproval> sameDeptName(List<SecLogDlpKakaoApproval> ledger, String dept, String name) {
        if (!StringUtils.hasText(name)) {
            return List.of();
        }
        String n = norm(name);
        return ledger.stream().filter(a -> norm(a.getUserName()).equals(n) && sameDept(a.getDeptName(), dept)).toList();
    }

    /** 그 날이 대장 건 중 하나의 신청 기간 안인지 */
    static boolean inAnyPeriod(List<SecLogDlpKakaoApproval> mine, LocalDate d) {
        return mine.stream().anyMatch(a -> !d.isBefore(a.getStartDate()) && !d.isAfter(a.getEndDate()));
    }

    static String personKey(String dept, String name) {
        return deptNorm(dept) + "|" + norm(name);
    }

    private static String norm(String v) {
        return v == null ? "" : v.replaceAll("\\s+", "").toLowerCase(Locale.ROOT);
    }

    /** 괄호 안 표기 제거 (예: SCM팀(PS) → scm팀) */
    private static String deptNorm(String v) {
        return norm(v == null ? null : v.replaceAll("\\(.*?\\)|\\[.*?\\]", ""));
    }

    static boolean sameDept(String a, String b) {
        String x = norm(a);
        String y = norm(b);
        if (x.isEmpty() || y.isEmpty()) {
            return false;
        }
        return x.equals(y) || deptNorm(a).equals(deptNorm(b));
    }

    // ================================================================== 등록 · 수정 · 삭제

    @Transactional
    public Long create(DlpKakaoApprovalSaveRequest r, Long userId) {
        checkPeriod(r.getStartDate(), r.getEndDate());
        LocalDate start = r.getStartDate();
        String reason = blank(r.getReason());
        // 신청서가 기존 종료일 전에 들어와 기간이 겹치면: 시작일을 기존 종료일 다음 날로 맞출 수 있는지 확인
        LocalDate adjusted = adjustableStart(r.getDivisionName(), r.getDeptName(), r.getUserName(), start, r.getEndDate());
        if (adjusted != null) {
            if (!Boolean.TRUE.equals(r.getAdjustStart())) {
                throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, String.format(
                        "'%s'%s 기존 승인이 %s까지라 신청서 시작일(%s)과 겹칩니다. 시작일을 %s%s 바꿔 등록할 수 있습니다.",
                        r.getUserName().trim(), josa(r.getUserName(), "은는"), adjusted.minusDays(1), start, adjusted, josa(adjusted.toString(), "으로")));
            }
            String note = "신청서 시작일 " + start + " (기존 승인 ~" + adjusted.minusDays(1) + josa(adjusted.minusDays(1).toString(), "과와") + " 겹쳐 " + adjusted + josa(adjusted.toString(), "으로") + " 맞춤)";
            reason = cutText(reason == null ? note : note + " · " + reason, 500);
            start = adjusted;
        }
        checkOverlap(null, r.getDivisionName(), r.getDeptName(), r.getUserName(), start, r.getEndDate());
        return repository.save(SecLogDlpKakaoApproval.builder()
                .divisionName(blank(r.getDivisionName())).deptName(r.getDeptName().trim()).userName(r.getUserName().trim())
                .startDate(start).endDate(r.getEndDate())
                .approvalDocNo(blank(r.getApprovalDocNo())).reason(reason).createdBy(userId).build()).getKakaoApprovalId();
    }

    @Transactional
    public void update(Long id, DlpKakaoApprovalSaveRequest r, Long userId) {
        checkPeriod(r.getStartDate(), r.getEndDate());
        SecLogDlpKakaoApproval base = find(id);
        // 사람(사업부·부서·이름)이나 신청 기간을 바꿀 때만 검사 (사유·문서번호·신청 상태만 바꾸는 수정은 그대로 - 이미 겹쳐 있는 예전 줄도 고칠 수 있게)
        boolean changed = !fullKey(base.getDivisionName(), base.getDeptName(), base.getUserName())
                .equals(fullKey(r.getDivisionName(), r.getDeptName(), r.getUserName()))
                || !base.getStartDate().equals(r.getStartDate()) || !base.getEndDate().equals(r.getEndDate());
        if (changed) {
            checkOverlap(id, r.getDivisionName(), r.getDeptName(), r.getUserName(), r.getStartDate(), r.getEndDate());
        }
        base.update(blank(r.getDivisionName()), r.getDeptName().trim(), r.getUserName().trim(), r.getStartDate(), r.getEndDate(),
                blank(r.getApprovalDocNo()), blank(r.getReason()), userId);
        // 신청 상태를 바꾸면 같은 사람(부서+이름)의 다른 줄도 모두 같은 상태로
        if (StringUtils.hasText(r.getApplyStatus())) {
            String key = personKey(base.getDeptName(), base.getUserName());
            for (SecLogDlpKakaoApproval a : repository.findByDeletedYnOrderByEndDateDescKakaoApprovalIdDesc(SecLogConstants.DELETED_N)) {
                if (key.equals(personKey(a.getDeptName(), a.getUserName()))) {
                    a.changeStatus(r.getApplyStatus(), userId);
                }
            }
        }
    }

    @Transactional
    public void delete(Long id, Long userId) {
        find(id).delete(userId);
    }

    // ================================================================== 엑셀 올리기

    private static final long MAX_IMPORT_SIZE = 5L * 1024 * 1024;
    private static final int MAX_IMPORT_ROWS = 5000;

    /**
     * 엑셀 한 번에 올리기 (첫 시트, 제목 줄 이름으로 열 찾기 - 순서 상관없음)
     * - 꼭 있어야 하는 열: 사업부 · 부서 · 이름 · 신청 시작일 · 신청 종료일 / 있으면 읽음: 신청 상태 · 전자결재 문서번호 · 사유 / No · 최신여부 등은 무시
     * - 사업부·부서는 엑셀에 적힌 그대로 저장 (관리 목록에 없으면 대장 화면에 오류 표시)
     * - 오류 줄이 하나라도 있으면 아무것도 저장하지 않고 오류 줄만 돌려줌
     * - 부서+이름+신청 시작일+종료일이 대장에 이미 있거나 파일 안에서 겹치면 건너뜀
     * - 신청 상태 '퇴사' 줄이 있으면 같은 사람(부서+이름)의 대장 줄 모두 '퇴사'
     */
    @Transactional
    public DlpKakaoImportResponse importExcel(MultipartFile file, Long userId) {
        if (file == null || file.isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "엑셀 파일을 선택해 주세요.");
        }
        String fileName = file.getOriginalFilename() == null ? "" : file.getOriginalFilename();
        if (!fileName.toLowerCase(Locale.ROOT).matches(".*\\.(xlsx|xls)$")) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "엑셀 파일(.xlsx, .xls)만 올릴 수 있습니다.");
        }
        if (file.getSize() > MAX_IMPORT_SIZE) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "엑셀 파일은 최대 5MB 까지 올릴 수 있습니다.");
        }
        List<ImportRow> parsed = new ArrayList<>();
        List<String> errors = new ArrayList<>();
        try (Workbook wb = WorkbookFactory.create(new ByteArrayInputStream(file.getBytes()))) {
            Sheet sh = wb.getSheetAt(0);
            DataFormatter fmt = new DataFormatter(Locale.KOREA);
            FormulaEvaluator ev = wb.getCreationHelper().createFormulaEvaluator();
            Row head = null;
            Map<String, Integer> col = new HashMap<>();
            for (int i = sh.getFirstRowNum(); i <= Math.min(sh.getLastRowNum(), sh.getFirstRowNum() + 10) && head == null; i++) {
                Row r = sh.getRow(i);
                if (r == null) {
                    continue;
                }
                Map<String, Integer> m = new HashMap<>();
                for (Cell c : r) {
                    String k = headKey(fmt.formatCellValue(c, ev));
                    if (k != null) {
                        m.putIfAbsent(k, c.getColumnIndex());
                    }
                }
                if (m.containsKey("name") && m.containsKey("dept")) {
                    head = r;
                    col = m;
                }
            }
            if (head == null) {
                throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE,
                        "제목 줄을 찾지 못했습니다. 첫 시트 위쪽에 '사업부 · 부서 · 이름 · 신청 시작일 · 신청 종료일' 제목이 있어야 합니다.");
            }
            List<String> missing = new ArrayList<>();
            Map<String, String> label = Map.of("div", "사업부", "dept", "부서", "name", "이름", "start", "신청 시작일", "end", "신청 종료일");
            for (String k : List.of("div", "dept", "name", "start", "end")) {
                if (!col.containsKey(k)) {
                    missing.add(label.get(k));
                }
            }
            if (!missing.isEmpty()) {
                throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "엑셀에 꼭 있어야 하는 열이 없습니다: " + String.join(", ", missing));
            }
            for (int i = head.getRowNum() + 1; i <= sh.getLastRowNum(); i++) {
                Row r = sh.getRow(i);
                if (r == null) {
                    continue;
                }
                String div = text(r, col.get("div"), fmt, ev);
                String dept = text(r, col.get("dept"), fmt, ev);
                String name = text(r, col.get("name"), fmt, ev);
                String startRaw = text(r, col.get("start"), fmt, ev);
                String endRaw = text(r, col.get("end"), fmt, ev);
                String status = text(r, col.get("status"), fmt, ev);
                String doc = text(r, col.get("doc"), fmt, ev);
                String reason = text(r, col.get("reason"), fmt, ev);
                if (div.isEmpty() && dept.isEmpty() && name.isEmpty() && startRaw.isEmpty() && endRaw.isEmpty()) {
                    continue;
                }
                if (parsed.size() + errors.size() >= MAX_IMPORT_ROWS) {
                    throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "한 번에 " + MAX_IMPORT_ROWS + "줄까지 올릴 수 있습니다.");
                }
                String at = (i + 1) + "행" + (name.isEmpty() ? "" : " (" + name + ")") + ": ";
                List<String> why = new ArrayList<>();
                if (div.isEmpty()) {
                    why.add("사업부 빈칸");
                }
                if (dept.isEmpty()) {
                    why.add("부서 빈칸");
                }
                if (name.isEmpty()) {
                    why.add("이름 빈칸");
                }
                LocalDate s = date(r, col.get("start"), startRaw);
                LocalDate e = date(r, col.get("end"), endRaw);
                if (startRaw.isEmpty()) {
                    why.add("신청 시작일 빈칸");
                } else if (s == null) {
                    why.add("신청 시작일 '" + startRaw + "' 날짜 아님");
                }
                if (endRaw.isEmpty()) {
                    why.add("신청 종료일 빈칸");
                } else if (e == null) {
                    why.add("신청 종료일 '" + endRaw + "' 날짜 아님");
                }
                if (s != null && e != null && e.isBefore(s)) {
                    why.add("신청 종료일이 시작일보다 앞");
                }
                String st = status.isEmpty() ? SecLogDlpKakaoApproval.STATUS_APPLY : status;
                if (!SecLogDlpKakaoApproval.STATUS_APPLY.equals(st) && !SecLogDlpKakaoApproval.STATUS_RETIRED.equals(st)) {
                    why.add("신청 상태 '" + status + "' (신청중·퇴사만 가능)");
                }
                if (div.length() > 200 || dept.length() > 200 || name.length() > 200) {
                    why.add("사업부·부서·이름은 200자까지");
                }
                if (doc.length() > 100) {
                    why.add("전자결재 문서번호는 100자까지");
                }
                if (reason.length() > 500) {
                    why.add("사유는 500자까지");
                }
                if (!why.isEmpty()) {
                    errors.add(at + String.join(", ", why));
                } else {
                    parsed.add(new ImportRow(i + 1, div, dept, name, s, e, st, blank(doc), blank(reason)));
                }
            }
        } catch (BusinessException ex) {
            throw ex;
        } catch (IOException | RuntimeException ex) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "엑셀 파일을 읽지 못했습니다. 암호가 걸려 있거나 손상된 파일인지 확인해 주세요.");
        }
        if (parsed.isEmpty() && errors.isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "제목 줄 아래에 올릴 줄이 없습니다.");
        }
        int total = parsed.size() + errors.size();
        if (!errors.isEmpty()) {
            return DlpKakaoImportResponse.builder().fileName(fileName).totalRows(total).saved(false)
                    .skippedRows(List.of()).errors(errors).build();
        }
        List<SecLogDlpKakaoApproval> all = repository.findByDeletedYnOrderByEndDateDescKakaoApprovalIdDesc(SecLogConstants.DELETED_N);
        Set<String> seen = new HashSet<>();
        all.forEach(a -> seen.add(dupKey(a.getDeptName(), a.getUserName(), a.getStartDate(), a.getEndDate())));
        List<String> skipped = new ArrayList<>();
        Set<String> retiredPeople = new HashSet<>();
        int saved = 0;
        for (ImportRow x : parsed) {
            if (SecLogDlpKakaoApproval.STATUS_RETIRED.equals(x.status())) {
                retiredPeople.add(personKey(x.dept(), x.name()));
            }
            if (!seen.add(dupKey(x.dept(), x.name(), x.start(), x.end()))) {
                skipped.add(x.rowNo() + "행 (" + x.name() + ")");
                continue;
            }
            repository.save(SecLogDlpKakaoApproval.builder().divisionName(x.div()).deptName(x.dept()).userName(x.name())
                    .startDate(x.start()).endDate(x.end()).applyStatus(x.status())
                    .approvalDocNo(x.doc()).reason(x.reason()).createdBy(userId).build());
            saved++;
        }
        int changed = 0;
        if (!retiredPeople.isEmpty()) {
            for (SecLogDlpKakaoApproval a : all) {
                if (retiredPeople.contains(personKey(a.getDeptName(), a.getUserName()))
                        && a.changeStatus(SecLogDlpKakaoApproval.STATUS_RETIRED, userId)) {
                    changed++;
                }
            }
        }
        return DlpKakaoImportResponse.builder().fileName(fileName).totalRows(total).saved(true).savedCount(saved)
                .skippedCount(skipped.size()).skippedRows(skipped).retiredChangedCount(changed).errors(List.of()).build();
    }

    private record ImportRow(int rowNo, String div, String dept, String name, LocalDate start, LocalDate end,
                             String status, String doc, String reason) {
    }

    private static String dupKey(String dept, String name, LocalDate s, LocalDate e) {
        return personKey(dept, name) + "|" + s + "|" + e;
    }

    /** 제목 → 열 이름 (모르는 제목은 null) */
    private static String headKey(String v) {
        String k = v == null ? "" : v.replaceAll("\\s+", "");
        return switch (k) {
            case "사업부", "사업부명" -> "div";
            case "부서", "부서명" -> "dept";
            case "이름", "성명" -> "name";
            case "신청시작일", "시작일" -> "start";
            case "신청종료일", "종료일" -> "end";
            case "신청상태" -> "status";
            case "전자결재문서번호", "문서번호" -> "doc";
            case "사유" -> "reason";
            default -> null;
        };
    }

    private static String text(Row r, Integer idx, DataFormatter fmt, FormulaEvaluator ev) {
        if (idx == null) {
            return "";
        }
        Cell c = r.getCell(idx);
        return c == null ? "" : fmt.formatCellValue(c, ev).replace('\u00a0', ' ').trim();
    }

    /** 날짜 칸: 엑셀 날짜 / 2026-01-01 / 20260101 / 2026.01.01 / 2026/1/1 */
    private static LocalDate date(Row r, Integer idx, String raw) {
        Cell c = idx == null ? null : r.getCell(idx);
        try {
            if (c != null && c.getCellType() == CellType.NUMERIC) {
                double v = c.getNumericCellValue();
                if (DateUtil.isCellDateFormatted(c) || (v > 20000 && v < 80000)) {
                    return DateUtil.getLocalDateTime(v).toLocalDate();
                }
            }
            String t = raw.replaceAll("\\s+", "").replaceAll("[./]", "-").replaceAll("-$", "");
            if (t.matches("\\d{8}")) {
                return LocalDate.of(Integer.parseInt(t.substring(0, 4)), Integer.parseInt(t.substring(4, 6)), Integer.parseInt(t.substring(6)));
            }
            if (t.matches("\\d{4}-\\d{1,2}-\\d{1,2}")) {
                String[] p = t.split("-");
                return LocalDate.of(Integer.parseInt(p[0]), Integer.parseInt(p[1]), Integer.parseInt(p[2]));
            }
        } catch (RuntimeException ex) {
            return null;
        }
        return null;
    }

    private SecLogDlpKakaoApproval find(Long id) {
        return repository.findByKakaoApprovalIdAndDeletedYn(id, SecLogConstants.DELETED_N)
                .orElseThrow(() -> new EntityNotFoundException(ErrorCode.RESOURCE_NOT_FOUND));
    }

    /** 같은 사람 = 사업부 + 부서 + 이름 모두 같음 (띄어쓰기·대소문자 무시) - 등록·수정 막기에 씀 */
    static String fullKey(String div, String dept, String name) {
        return norm(div) + "|" + norm(dept) + "|" + norm(name);
    }

    /**
     * 같은 사람(사업부·부서·이름)의 다른 승인 건(퇴사 줄 제외)과 신청 기간이 하루라도 겹치면 등록·수정 막기
     * - 겹침 = 기존 시작일 ≤ 새 종료일 이고 새 시작일 ≤ 기존 종료일
     * - 기존 종료일 다음 날 이후에 시작하는 다음 기간은 미리 등록 가능 (차단 요청 메일은 종료일이 가장 늦은 줄 기준이라 미리 연장한 사람에게 안 나감)
     * - 엑셀 올리기에는 적용하지 않음 (사용자 확정)
     * @param selfId 수정 중인 줄 ID (등록이면 null) - 자기 자신은 뺌
     */
    private void checkOverlap(Long selfId, String div, String dept, String name, LocalDate start, LocalDate end) {
        String key = fullKey(div, dept, name);
        repository.findByDeletedYnOrderByEndDateDescKakaoApprovalIdDesc(SecLogConstants.DELETED_N).stream()
                .filter(a -> selfId == null || !a.getKakaoApprovalId().equals(selfId))
                .filter(a -> !a.isRetired())
                .filter(a -> key.equals(fullKey(a.getDivisionName(), a.getDeptName(), a.getUserName())))
                .filter(a -> !a.getStartDate().isAfter(end) && !start.isAfter(a.getEndDate()))
                .findFirst() // 겹치는 건 중 종료일이 가장 늦은 건
                .ifPresent(a -> {
                    throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, String.format(
                            "'%s' (%s / %s)의 기존 승인 기간(%s ~ %s)과 겹쳐 %s할 수 없습니다. 다음 기간은 기존 종료일 다음 날(%s)부터 시작하도록 등록해 주세요.",
                            a.getUserName(), a.getDivisionName() == null ? "사업부 없음" : a.getDivisionName(), a.getDeptName(),
                            a.getStartDate(), a.getEndDate(), selfId == null ? "등록" : "이 내용으로 수정", a.getEndDate().plusDays(1)));
                });
    }

    /**
     * [등록] 시작일 자동 맞춤: 새 기간이 같은 사람(사업부·부서·이름, 퇴사 줄 제외)의 기존 기간과 겹칠 때
     * 겹치는 줄들의 가장 늦은 종료일 다음 날로 옮겨도 새 종료일을 넘지 않고, 그 뒤 다른 줄과도 겹치지 않으면 그 날짜
     * @return 맞춘 시작일 (겹치지 않거나 맞출 수 없으면 null → 그대로 / checkOverlap 이 막음)
     */
    private LocalDate adjustableStart(String div, String dept, String name, LocalDate start, LocalDate end) {
        String key = fullKey(div, dept, name);
        List<SecLogDlpKakaoApproval> same = repository.findByDeletedYnOrderByEndDateDescKakaoApprovalIdDesc(SecLogConstants.DELETED_N).stream()
                .filter(a -> !a.isRetired())
                .filter(a -> key.equals(fullKey(a.getDivisionName(), a.getDeptName(), a.getUserName())))
                .toList();
        LocalDate lastEnd = same.stream()
                .filter(a -> !a.getStartDate().isAfter(end) && !start.isAfter(a.getEndDate()))
                .map(SecLogDlpKakaoApproval::getEndDate).max(Comparator.naturalOrder()).orElse(null);
        if (lastEnd == null) {
            return null;
        }
        LocalDate s = lastEnd.plusDays(1);
        if (s.isAfter(end)) {
            return null; // 새 기간이 기존 기간 안에 다 들어감 → 맞출 수 없음 (중복 신청)
        }
        boolean clash = same.stream().anyMatch(a -> !a.getStartDate().isAfter(end) && !s.isAfter(a.getEndDate()));
        return clash ? null : s;
    }

    /** 조사: 마지막 글자 받침 기준(숫자는 읽는 소리 기준). type: 은는·이가·을를·과와·으로 → 조사만 돌려줌 */
    static String josa(String word, String type) {
        String s = word == null ? "" : word.trim();
        int jong = 0;
        if (!s.isEmpty()) {
            char c = s.charAt(s.length() - 1);
            if (c >= 0xAC00 && c <= 0xD7A3) jong = (c - 0xAC00) % 28;
            else if (c >= '0' && c <= '9') jong = new int[]{21, 8, 0, 16, 0, 0, 1, 8, 8, 0}[c - '0'];
        }
        if ("으로".equals(type)) return jong == 0 || jong == 8 ? "로" : "으로";
        if (type == null || type.length() != 2) return "";
        return String.valueOf(type.charAt(jong == 0 ? 1 : 0));
    }

    private static String cutText(String v, int max) {
        return v.length() > max ? v.substring(0, max) : v;
    }

    private static void checkPeriod(LocalDate s, LocalDate e) {
        if (s == null || e == null) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "신청 시작일과 종료일을 입력해 주세요.");
        }
        if (e.isBefore(s)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT_VALUE, "신청 종료일이 시작일보다 앞입니다.");
        }
    }

    // ================================================================== 엑셀 내려받기

    public record ExcelFile(String fileName, byte[] content) {
    }

    /**
     * 승인 대장 엑셀 내려받기 (화면과 같은 거르기·정렬)
     * - state: ACTIVE(현재 사용중 = 사용 중 + 7일 내 만료 + 연장 등록됨) / EXPIRING(7일 내 만료, 연장 등록한 줄은 빠짐) / EXPIRED / BEFORE / RETIRED (없으면 전체), latestOnly: 최신 건만, q: 사업부·부서·이름·문서번호 검색
     */
    public ExcelFile export(String state, boolean latestOnly, String q) {
        DlpKakaoApprovalResponse d = getList();
        String kw = q == null ? "" : q.trim().toLowerCase(Locale.ROOT);
        List<DlpKakaoApprovalResponse.Row> rows = d.getRows().stream()
                .filter(r -> !StringUtils.hasText(state) || state.equals(r.getState())
                        || ("ACTIVE".equals(state) && ("EXPIRING".equals(r.getState()) || "EXTENDED".equals(r.getState()))))
                .filter(r -> !latestOnly || "Y".equals(r.getLatestYn()))
                .filter(r -> kw.isEmpty() || java.util.stream.Stream.of(r.getDivisionName(), r.getDeptName(), r.getUserName(), r.getApprovalDocNo())
                        .anyMatch(v -> v != null && v.toLowerCase(Locale.ROOT).contains(kw)))
                .sorted(Comparator.comparing(DlpKakaoApprovalResponse.Row::getEndDate).reversed()
                        .thenComparing(DlpKakaoApprovalResponse.Row::getStartDate, Comparator.reverseOrder())
                        .thenComparing(DlpKakaoApprovalResponse.Row::getKakaoApprovalId, Comparator.reverseOrder()))
                .toList();
        String[] head = {"사업부", "부서", "이름", "신청 시작일", "신청 종료일", "신청 상태", "최신여부", "상태", "남은 일수", "전자결재 문서번호", "사유"};
        int[] width = {16, 18, 12, 13, 13, 10, 9, 12, 10, 20, 40};
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sh = wb.createSheet("카카오톡 사용 승인 대장");
            Font titleFont = font(wb, 14, true);
            Font headFont = font(wb, 10, true);
            Font bodyFont = font(wb, 10, false);
            CellStyle title = wb.createCellStyle();
            title.setFont(titleFont);
            CellStyle sub = wb.createCellStyle();
            sub.setFont(bodyFont);
            CellStyle hd = boxed(wb, headFont, HorizontalAlignment.CENTER);
            hd.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
            hd.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            CellStyle txt = boxed(wb, bodyFont, HorizontalAlignment.LEFT);
            CellStyle mid = boxed(wb, bodyFont, HorizontalAlignment.CENTER);

            sh.createRow(0).createCell(0).setCellValue("카카오톡 사용 승인 대장");
            sh.getRow(0).getCell(0).setCellStyle(title);
            StringBuilder cond = new StringBuilder("오늘(" + d.getToday() + ") 기준 · 신청 상태 '신청중'·'퇴사' · ")
                    .append(!StringUtils.hasText(state) ? "상태 전체" : "ACTIVE".equals(state) ? "현재 사용중 (사용 중 + 7일 내 만료 + 연장 등록됨)"
                            : "EXPIRING".equals(state) ? "7일 내 만료 (연장 등록한 줄 제외)" : stateLabel(state))
                    .append(latestOnly ? " · 최신 건만" : "");
            if (!kw.isEmpty()) {
                cond.append(" · 검색 '").append(q.trim()).append("'");
            }
            cond.append(" · ").append(rows.size()).append("건");
            sh.createRow(1).createCell(0).setCellValue(cond.toString());
            sh.getRow(1).getCell(0).setCellStyle(sub);

            Row hr = sh.createRow(3);
            for (int i = 0; i < head.length; i++) {
                Cell c = hr.createCell(i);
                c.setCellValue(head[i]);
                c.setCellStyle(hd);
                sh.setColumnWidth(i, width[i] * 256);
            }
            int n = 4;
            for (DlpKakaoApprovalResponse.Row r : rows) {
                Row x = sh.createRow(n++);
                String[] v = {nz(r.getDivisionName()), r.getDeptName(), r.getUserName(), String.valueOf(r.getStartDate()),
                        String.valueOf(r.getEndDate()), r.getApplyStatus(), r.getLatestYn(),
                        "EXTENDED".equals(r.getState()) ? r.getStateLabel() + " (다음 " + r.getNextStartDate() + "~)" : r.getStateLabel(),
                        r.isRetired() || r.getDaysLeft() < 0 ? "-" : r.getDaysLeft() + "일", nz(r.getApprovalDocNo()), nz(r.getReason())};
                for (int i = 0; i < v.length; i++) {
                    Cell c = x.createCell(i);
                    c.setCellValue(v[i]);
                    c.setCellStyle(i == 0 || i == 1 || i == 2 || i == 9 || i == 10 ? txt : mid);
                }
            }
            if (rows.isEmpty()) {
                sh.createRow(n).createCell(0).setCellValue("조건에 맞는 건 없음");
            }
            sh.createFreezePane(0, 4);
            sh.setAutoFilter(new CellRangeAddress(3, Math.max(3, n - 1), 0, head.length - 1));
            wb.write(out);
            return new ExcelFile("카카오톡_사용_승인_대장_" + d.getToday() + ".xlsx", out.toByteArray());
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR, "엑셀 파일을 만들지 못했습니다.");
        }
    }

    private static Font font(XSSFWorkbook wb, int size, boolean bold) {
        Font f = wb.createFont();
        f.setFontName("맑은 고딕");
        f.setFontHeightInPoints((short) size);
        f.setBold(bold);
        return f;
    }

    private static CellStyle boxed(XSSFWorkbook wb, Font f, HorizontalAlignment align) {
        CellStyle c = wb.createCellStyle();
        c.setFont(f);
        c.setAlignment(align);
        c.setVerticalAlignment(VerticalAlignment.CENTER);
        c.setBorderTop(BorderStyle.THIN);
        c.setBorderBottom(BorderStyle.THIN);
        c.setBorderLeft(BorderStyle.THIN);
        c.setBorderRight(BorderStyle.THIN);
        c.setWrapText(true);
        return c;
    }

    private static String nz(String v) {
        return v == null ? "" : v;
    }

    private static String blank(String v) {
        return StringUtils.hasText(v) ? v.trim() : null;
    }

}
