package com.company.module.steamenergy.service;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.ErrorCode;
import com.company.module.steamenergy.dto.SteamFluidizedAshVendorSnapshot;
import com.company.module.steamenergy.dto.SteamFluidizedAshVendorSnapshot.Name;
import com.company.module.steamenergy.dto.SteamFluidizedAshVendorSnapshot.Price;
import com.company.module.steamenergy.entity.SteamFluidizedAshVendor;
import com.company.module.steamenergy.repository.SteamFluidizedAshVendorRepository;
import com.company.module.steamenergy.service.table.FluidizedDetailFields;
import com.company.module.steamenergy.service.table.SteamFluidizedDetailDailyAdapter;
import com.company.module.steamenergy.service.table.SteamFluidizedDetailMonthAdapter;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;
import java.util.stream.Stream;

/**
 * 유동상 소각재 반출 · 슬러지 위탁 업체 — 세부 운영내역 서식의 비산재 8칸 · 바닥재 4칸 · 슬러지위탁 11칸에 그 달의 업체 이름을 붙인다.
 *
 * <p>바꾼 이름은 그 달부터 다음 변경이 있을 때까지 이어지고, 지난달은 그대로 둔다.
 * 칸에 다른 업체를 넣거나 칸을 비울 때, 뒤 달에 옛 업체의 반출량이 이미 있으면 그 달부터는 옛 이름을 지킨다.
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class SteamFluidizedAshVendorService {

    /** 구분 — 엑셀 · 화면의 항목 이름 앞부분과 서식 행 범위 */
    public enum Kind {
        FLY("비산재", "비산재(반출)-", 50, 57), BOTTOM("바닥재", "바닥재(반출)-", 59, 62), SLUDGE("슬러지위탁", "슬러지위탁 - ", 81, 91);

        public final String label;
        /** 항목 이름에서 업체명 앞에 붙는 글자 */
        public final String prefix;
        public final int firstRow;
        public final int lastRow;

        Kind(String label, String prefix, int firstRow, int lastRow) {
            this.label = label;
            this.prefix = prefix;
            this.firstRow = firstRow;
            this.lastRow = lastRow;
        }

        public int slots() { return lastRow - firstRow + 1; }

        public boolean contains(int row) { return row >= firstRow && row <= lastRow; }

        static Kind of(int row) {
            for (Kind kind : values()) if (kind.contains(row)) return kind;
            throw new BusinessException(ErrorCode.INVALID_INPUT, "업체를 바꿀 수 있는 행이 아닙니다: " + row);
        }
    }

    /** 서식의 기본 업체 이름 (sheet-metadata/fluidized-detail.json 의 B50~B62 · B81~B91 과 같다) */
    static final Map<Integer, String> DEFAULT_NAMES = new TreeMap<>(Map.ofEntries(
            Map.entry(50, "조은"), Map.entry(51, "씨엠디기술단"), Map.entry(52, "대광소재"), Map.entry(53, "아이케이"),
            Map.entry(54, "연경기초소재"), Map.entry(55, "느티나무"), Map.entry(56, "모두그린"), Map.entry(57, "주영이엔티"),
            Map.entry(59, "하이콘코리아"), Map.entry(60, "제이에이그린"), Map.entry(61, "새롬산업"), Map.entry(62, "삼영에스엔알"),
            Map.entry(81, "에덴녹화"), Map.entry(82, "에코비트"), Map.entry(83, "신기산업"), Map.entry(84, "진들농산"),
            Map.entry(85, "보림씨에스"), Map.entry(86, "삼화그린웰"), Map.entry(87, "제이농장"), Map.entry(88, "오대오바이오"),
            Map.entry(89, "관동녹화"), Map.entry(90, "원진영농"), Map.entry(91, "산우리")));

    private final SteamFluidizedAshVendorRepository repository;
    private final SteamFluidizedDetailDailyAdapter daily;
    private final SteamFluidizedDetailMonthAdapter monthly;

    // ── 읽기 ─────────────────────────────────────────────────────────

    /** 그 달의 칸별 업체 이름 (서식 행 번호 → 이름). 쓰지 않는 칸은 빈 문자열 */
    public Map<Integer, String> namesOf(YearMonth month) {
        return namesOf(repository.findHistory(), month);
    }

    private static Map<Integer, String> namesOf(List<SteamFluidizedAshVendor> history, YearMonth month) {
        Map<Integer, String> names = new TreeMap<>(DEFAULT_NAMES);
        for (SteamFluidizedAshVendor change : history) {
            if (monthOf(change).isAfter(month) || !names.containsKey(change.getSheetRowNo())) continue;
            names.put(change.getSheetRowNo(), change.getVendorName() == null ? "" : change.getVendorName());
        }
        return names;
    }

    public static boolean isVendorRow(int row) {
        return DEFAULT_NAMES.containsKey(row);
    }

    /** 화면 · 엑셀에 적는 항목 이름. 쓰지 않는 칸은 빈 문자열 */
    public static String itemLabel(int row, String name) {
        return name == null || name.isBlank() ? "" : Kind.of(row).prefix + name;
    }

    // ── 바꾸기 ───────────────────────────────────────────────────────

    /** 같은 칸의 이름만 바꾼다 (반출량 · 단가는 그대로, 뒤 달에도 이어진다) */
    @Transactional
    public SteamFluidizedAshVendorSnapshot rename(YearMonth month, int row, String rawName) {
        String name = requireName(rawName);
        Map<Integer, String> names = namesOf(month);
        Kind kind = Kind.of(row);
        if (names.get(row).isEmpty()) throw new BusinessException(ErrorCode.INVALID_INPUT, "삭제된 업체입니다. 업체 추가로 넣어 주세요.");
        requireNotUsed(names, kind, row, name);
        SteamFluidizedAshVendorSnapshot before = snapshot(row, List.of());
        put(month, row, name);
        return before;
    }

    /** 업체를 뺀다 — 이 달에 반출량이 있으면 빼지 않는다 */
    @Transactional
    public SteamFluidizedAshVendorSnapshot remove(YearMonth month, int row) {
        Map<Integer, String> names = namesOf(month);
        String name = names.get(row);
        Kind.of(row);
        SteamFluidizedAshVendorSnapshot before = snapshot(row, List.of());
        if (name.isEmpty()) return before;
        if (monthsWithQuantity(month.getYear(), row).contains(month)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT,
                    "'" + name + "'은(는) " + month.getMonthValue() + "월에 입력한 수량이 있어 삭제할 수 없습니다. 수량을 먼저 지워 주세요.");
        }
        change(month, row, name, "");
        return before;
    }

    /**
     * 업체를 넣는다. 빈 칸이 있으면 그 칸을 쓴다.
     * 빈 칸이 없으면 이 달에 반출량이 없는 칸(row 로 받은 칸)을 바꿔 쓴다. 옛 업체의 단가는 비운다.
     */
    @Transactional
    public SteamFluidizedAshVendorSnapshot add(YearMonth month, Kind kind, String rawName, Integer replaceRow) {
        String name = requireName(rawName);
        Map<Integer, String> names = namesOf(month);
        requireNotUsed(names, kind, 0, name);
        Integer target = null;
        for (Map.Entry<Integer, String> slot : names.entrySet()) {
            if (kind.contains(slot.getKey()) && slot.getValue().isEmpty()
                    && !monthsWithQuantity(month.getYear(), slot.getKey()).contains(month)) {
                target = slot.getKey();
                break;
            }
        }
        if (target == null && replaceRow != null && kind.contains(replaceRow)) {
            if (monthsWithQuantity(month.getYear(), replaceRow).contains(month)) {
                throw new BusinessException(ErrorCode.INVALID_INPUT, "'" + names.get(replaceRow) + "'은(는) 이 달에 입력한 수량이 있어 바꿀 수 없습니다.");
            }
            target = replaceRow;
        }
        if (target == null) {
            throw new BusinessException(ErrorCode.INVALID_INPUT,
                    kind.label + " 업체는 " + kind.slots() + "곳까지 넣을 수 있습니다. 쓰지 않는 업체를 먼저 삭제해 주세요.");
        }
        List<Name> namesBefore = snapshot(target, List.of()).names();
        YearMonth until = change(month, target, names.get(target), name);
        return new SteamFluidizedAshVendorSnapshot(target, namesBefore, clearPrices(month, until, target));
    }

    /** 바꾸기 전 상태로 되돌린다. 되돌리기 직전 상태를 돌려주므로, 그것을 다시 넣으면 다시 실행이 된다 */
    @Transactional
    public SteamFluidizedAshVendorSnapshot restore(SteamFluidizedAshVendorSnapshot saved) {
        int row = saved.sheetRowNo();
        Kind.of(row);
        SteamFluidizedAshVendorSnapshot before = snapshot(row, saved.prices());
        List<SteamFluidizedAshVendor> history = repository.findHistory().stream().filter(e -> e.getSheetRowNo() == row).toList();
        List<SteamFluidizedAshVendor> restored = saved.names().stream().map(n -> SteamFluidizedAshVendor.builder()
                .yearNo(n.yearNo()).monthNo(n.monthNo()).sheetRowNo(row).vendorName(n.vendorName()).build()).toList();
        requireUsedMonthsKeepVendor(row, history, restored);

        Set<YearMonth> months = new HashSet<>();
        saved.names().forEach(n -> {
            YearMonth month = YearMonth.of(n.yearNo(), n.monthNo());
            months.add(month);
            put(month, row, n.vendorName());
        });
        history.stream().filter(e -> !months.contains(monthOf(e))).forEach(repository::delete);

        String field = FluidizedDetailFields.PRICE_ROWS.get(row);
        for (Price price : saved.prices()) {
            for (Map<String, Object> stored : monthly.load(price.yearNo(), null)) {
                if (price.monthNo().equals(stored.get("monthNo"))) savePrice(price.yearNo(), stored, field, price.unitPrice());
            }
        }
        log.info("[STEAM-ENERGY] 유동상 업체 변경 되돌리기 {}행", row);
        return before;
    }

    /** 이미 수량을 넣은 달의 업체가 없어지는 되돌리기는 막는다 */
    private void requireUsedMonthsKeepVendor(int row, List<SteamFluidizedAshVendor> now, List<SteamFluidizedAshVendor> restored) {
        int first = Stream.concat(now.stream(), restored.stream()).mapToInt(SteamFluidizedAshVendor::getYearNo).min().orElse(LocalDate.now().getYear());
        for (int year = first; year <= LocalDate.now().getYear() + 1; year += 1) {
            for (YearMonth used : monthsWithQuantity(year, row)) {
                if (namesOf(restored, used).get(row).isEmpty() && !namesOf(now, used).get(row).isEmpty()) {
                    throw new BusinessException(ErrorCode.INVALID_INPUT, "'" + namesOf(now, used).get(row) + "'은(는) " + used.getYear() + "년 "
                            + used.getMonthValue() + "월에 입력한 수량이 있어 되돌릴 수 없습니다. 수량을 먼저 지워 주세요.");
                }
            }
        }
    }

    /** 그 칸의 이름 이력과, 받은 달들의 지금 단가 */
    private SteamFluidizedAshVendorSnapshot snapshot(int row, List<Price> months) {
        String field = FluidizedDetailFields.PRICE_ROWS.get(row);
        List<Price> prices = months.stream().map(p -> new Price(p.yearNo(), p.monthNo(), monthly.load(p.yearNo(), null).stream()
                .filter(stored -> p.monthNo().equals(stored.get("monthNo")))
                .map(stored -> (BigDecimal) stored.get(field)).filter(Objects::nonNull).findFirst().orElse(null))).toList();
        return new SteamFluidizedAshVendorSnapshot(row, repository.findHistory().stream().filter(e -> e.getSheetRowNo() == row)
                .map(e -> new Name(e.getYearNo(), e.getMonthNo(), e.getVendorName())).toList(), prices);
    }

    /** 올린 파일에 적힌 업체로 그 달의 이름을 맞춘다 (행 번호 → 이름, 빈 문자열 = 파일에 없는 업체) */
    @Transactional
    public void adopt(YearMonth month, Map<Integer, String> fileNames) {
        Map<Integer, String> names = namesOf(month);
        fileNames.forEach((row, name) -> {
            if (!name.equals(names.get(row))) change(month, row, names.get(row), name);
        });
    }

    /** 칸의 주인이 바뀐다. 뒤 달에 옛 업체의 반출량이 있으면 그 달부터 옛 이름을 지킨다. 새 이름이 끝나는 달(없으면 null)을 돌려준다. */
    private YearMonth change(YearMonth month, int row, String before, String after) {
        YearMonth next = repository.findHistory().stream()
                .filter(e -> e.getSheetRowNo() == row && monthOf(e).isAfter(month))
                .map(SteamFluidizedAshVendorService::monthOf).findFirst().orElse(null);
        YearMonth keepFrom = null;
        int lastYear = next != null ? next.getYear() : Math.max(month.getYear(), LocalDate.now().getYear()) + 1;
        for (int year = month.getYear(); year <= lastYear && keepFrom == null; year += 1) {
            for (YearMonth used : monthsWithQuantity(year, row)) {
                if (!used.isAfter(month) || (next != null && !used.isBefore(next))) continue;
                if (keepFrom == null || used.isBefore(keepFrom)) keepFrom = used;
            }
        }
        put(month, row, after);
        if (keepFrom != null) put(keepFrom, row, before);
        log.info("[STEAM-ENERGY] 유동상 업체 변경 {} {}행: {} → {}{}", month, row, before, after,
                keepFrom == null ? "" : " (" + keepFrom + "부터는 그대로)");
        return keepFrom != null ? keepFrom : next;
    }

    private void put(YearMonth month, int row, String name) {
        String stored = name == null || name.isBlank() ? null : name;
        for (SteamFluidizedAshVendor change : repository.findHistory()) {
            if (change.getSheetRowNo() == row && monthOf(change).equals(month)) {
                change.rename(stored);
                return;
            }
        }
        repository.save(SteamFluidizedAshVendor.builder()
                .yearNo(month.getYear()).monthNo(month.getMonthValue()).sheetRowNo(row).vendorName(stored).build());
    }

    private Set<YearMonth> monthsWithQuantity(int year, int row) {
        String field = FluidizedDetailFields.DAY_ROWS.get(row);
        Set<YearMonth> months = new HashSet<>();
        for (Map<String, Object> day : daily.load(year, null)) {
            if (day.get(field) instanceof BigDecimal quantity && quantity.signum() != 0) months.add(YearMonth.from((LocalDate) day.get("usageDate")));
        }
        return months;
    }

    /** 새 업체가 쓰는 달의 옛 단가를 비우고, 비운 단가를 돌려준다 */
    private List<Price> clearPrices(YearMonth from, YearMonth until, int row) {
        String field = FluidizedDetailFields.PRICE_ROWS.get(row);
        int lastYear = until != null ? until.getYear() : Math.max(from.getYear(), LocalDate.now().getYear()) + 1;
        List<Price> cleared = new ArrayList<>();
        for (int year = from.getYear(); year <= lastYear; year += 1) {
            for (Map<String, Object> price : monthly.load(year, null)) {
                YearMonth month = YearMonth.of(year, (Integer) price.get("monthNo"));
                if (month.isBefore(from) || (until != null && !month.isBefore(until)) || price.get(field) == null) continue;
                cleared.add(new Price(year, month.getMonthValue(), (BigDecimal) price.get(field)));
                savePrice(year, price, field, null);
            }
        }
        return cleared;
    }

    private void savePrice(int year, Map<String, Object> stored, String field, BigDecimal value) {
        Map<String, Object> changed = new LinkedHashMap<>(stored);
        changed.put(field, value);
        monthly.saveBulk(year, (Integer) stored.get("monthNo"), List.of(changed), false);
    }

    // ── 파일의 업체를 칸에 붙이기 ────────────────────────────────────

    /** 파일의 업체 한 줄 — 시트 행 번호(0-based)와 이름, 그 달 반출량이 있는지 */
    public record FileVendor(int sheetRow, String name, boolean hasQuantity) {}

    /**
     * 파일의 업체를 칸에 붙인다 (서식 행 번호 → 파일의 줄). 이름이 같으면 그 칸, 새 이름이면 파일에서 빠진 업체의 칸을 쓴다.
     * 칸보다 업체가 많으면 반출량이 없는 줄부터 뺀다.
     */
    public static Map<Integer, FileVendor> assign(Kind kind, Map<Integer, String> current, List<FileVendor> fileVendors) {
        List<FileVendor> vendors = new ArrayList<>(fileVendors);
        for (int i = vendors.size() - 1; i >= 0 && vendors.size() > kind.slots(); i -= 1) {
            if (!vendors.get(i).hasQuantity()) vendors.remove(i);
        }
        if (vendors.size() > kind.slots()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "파일의 " + kind.label + " 업체가 " + vendors.size()
                    + "곳입니다. " + kind.slots() + "곳까지 넣을 수 있습니다.");
        }
        Map<Integer, FileVendor> assigned = new TreeMap<>();
        List<FileVendor> unknown = new ArrayList<>();
        for (FileVendor vendor : vendors) {
            Integer same = null;
            for (int row = kind.firstRow; row <= kind.lastRow; row += 1) {
                if (!assigned.containsKey(row) && sameName(current.get(row), vendor.name())) { same = row; break; }
            }
            if (same != null) assigned.put(same, vendor);
            else unknown.add(vendor);
        }
        for (FileVendor vendor : unknown) {
            int samePlace = kind.firstRow + fileVendors.indexOf(vendor);
            Integer free = samePlace <= kind.lastRow && !assigned.containsKey(samePlace) ? samePlace : null;
            for (int row = kind.firstRow; free == null; row += 1) if (!assigned.containsKey(row)) free = row;
            assigned.put(free, vendor);
        }
        return assigned;
    }

    private static boolean sameName(String a, String b) {
        return a != null && b != null && !a.isBlank() && a.replaceAll("\\s+", "").equalsIgnoreCase(b.replaceAll("\\s+", ""));
    }

    private static void requireNotUsed(Map<Integer, String> names, Kind kind, int exceptRow, String name) {
        names.forEach((row, used) -> {
            if (row != exceptRow && kind.contains(row) && sameName(used, name)) {
                throw new BusinessException(ErrorCode.INVALID_INPUT, "이미 있는 " + kind.label + " 업체입니다: " + used);
            }
        });
    }

    private static String requireName(String name) {
        String text = name == null ? "" : name.trim();
        if (text.isEmpty()) throw new BusinessException(ErrorCode.INVALID_INPUT, "업체명을 입력해 주세요.");
        return text;
    }

    private static YearMonth monthOf(SteamFluidizedAshVendor change) {
        return YearMonth.of(change.getYearNo(), change.getMonthNo());
    }
}
