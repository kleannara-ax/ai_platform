package com.company.module.steamenergy.service.excel;

import com.company.module.steamenergy.dto.SteamMoveSummaryExcelRequest;
import com.company.module.steamenergy.dto.SteamMoveSummaryExcelRequest.Boiler;
import com.company.module.steamenergy.dto.SteamMoveSummaryExcelRequest.Model;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.FormulaEvaluator;
import org.apache.poi.ss.usermodel.HorizontalAlignment;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.SheetVisibility;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.util.CellReference;
import org.apache.poi.ss.util.CellUtil;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;

/**
 * "6. ○○년 에너지 회계비용 실적" 워크북의 연료비 요약 시트를 운영 최적화 › 연료비 요약 값으로 채운다.
 *
 * <p>에너지 회계비용 › 연료비 요약이 내려받는 것과 같은 서식이고, 월별 시트 하나를 본으로 써서 그 한 장만 내보낸다.
 * 다른 시트를 읽어 오던 <b>입력 칸만</b> 값으로 바꾸고, 계산 칸은 서식의 수식을 그대로 둔다.
 */
public final class MoveSummaryWorkbookWriter {

    private static final Pattern SUMMARY_SHEET = Pattern.compile("연료비 요약\\(\\d+월\\)");
    /** 본으로 쓸 시트인지 확인하는 칸 — 행이 밀린 서식에 값을 잘못 넣지 않게 한다. */
    private static final Map<String, String> ANCHORS = Map.of(
            "A7", "제지 2호기", "B20", "LNG 보일러", "B26", "공정 LNG 연료비", "A35", "제지2", "A54", "초지5",
            "A66", "PS", "A86", "제지 소계", "B94", "LNG 보일러", "A146", "제지 소계", "A156", "제지 소계");

    private static final int[] MACHINE_ROWS = {7, 8, 10, 11, 12};
    private static final int[] STEAM_ROWS = {35, 36, 38, 39, 40};
    private static final int[] LNG_ROWS = {49, 50, 52, 53, 54};
    private static final int BOILER_FIRST_ROW = 20;
    private static final int PLAN_BOILER_FIRST_ROW = 94;
    private static final int LAST_ROW = 160;
    private static final Pattern DIVIDES_BY_CELL = Pattern.compile("/[A-Z]+\\d+");

    private MoveSummaryWorkbookWriter() {
    }

    /** @param workbook {@link MoveSummaryTemplate#open} 으로 연 서식 */
    public static void write(Workbook workbook, SteamMoveSummaryExcelRequest request, MoveSummaryPlan plan) {
        Sheet sheet = keepOneSummarySheet(workbook, request.month());
        blankHiddenRows(sheet);
        unshareFormulas(sheet);
        writeLabels(sheet, request);
        writeModel(sheet, request.compare(), "B", "D", "C", "C", "C", "D", "E", "E");
        writeModel(sheet, request.current(), "E", "G", "I", "I", "F", "G", "H", "K");
        blankUnknownDeltas(sheet, request.current(), request.compare());


        // 소계 원단위 — 서식은 배분비율의 소계 줄을 읽는다. 같은 뜻(사용량 합 ÷ 생산량 합)의 식으로 바꾼다.
        formula(sheet, "C37", "SUM(D35:D36)/B37");
        formula(sheet, "I37", "SUM(J35:J36)/H37");
        formula(sheet, "C41", "SUM(D38:D40)/B41");
        formula(sheet, "I41", "SUM(J38:J40)/H41");
        // 사업계획대비 LNG 표의 당월 값 — 서식은 배분비율에서 읽는다. 위쪽 LNG 표의 당월 값을 가리키게 한다.
        formula(sheet, "I156", "J51");
        formula(sheet, "J156", "K51");
        formula(sheet, "I157", "J55");
        writePlan(sheet, plan);

        guardDivisions(sheet);
        workbook.setForceFormulaRecalculation(true);
        evaluate(workbook, sheet);
    }

    /** 연료비 요약 시트 한 장만 남긴다. 숨기지 않은 마지막 달이 가장 최근에 다듬은 양식이다. */
    private static Sheet keepOneSummarySheet(Workbook workbook, int month) {
        Sheet base = null;
        for (int i = 0; i < workbook.getNumberOfSheets(); i += 1) {
            Sheet sheet = workbook.getSheetAt(i);
            if (!SUMMARY_SHEET.matcher(sheet.getSheetName().trim()).matches() || !matchesForm(sheet)) continue;
            if (base == null || workbook.getSheetVisibility(i) == SheetVisibility.VISIBLE) base = sheet;
        }
        if (base == null) throw new IllegalArgumentException("에너지 회계비용 서식에서 연료비 요약 시트를 찾지 못했습니다.");
        for (int i = workbook.getNumberOfSheets() - 1; i >= 0; i -= 1) {
            if (workbook.getSheetAt(i) != base) workbook.removeSheetAt(i);
        }
        workbook.setSheetName(0, "연료비 요약(" + month + "월)");
        workbook.setSheetVisibility(0, SheetVisibility.VISIBLE);
        workbook.setActiveSheet(0);
        workbook.setFirstVisibleTab(0);
        base.setSelected(true);
        return base;
    }

    /**
     * 여러 칸이 함께 쓰는 공유 수식을 칸마다의 수식으로 푼다.
     * 공유 수식의 첫 칸을 비우면 POI 가 범위를 잘못 줄여, Excel 이 파일을 열지 못한다.
     */
    private static void unshareFormulas(Sheet sheet) {
        Map<Cell, String> formulas = new LinkedHashMap<>();
        for (Row row : sheet) {
            for (Cell cell : row) {
                if (cell.getCellType() == CellType.FORMULA) formulas.put(cell, cell.getCellFormula());
            }
        }
        formulas.keySet().forEach(Cell::setBlank);
        formulas.forEach(Cell::setCellFormula);
    }

    private static boolean matchesForm(Sheet sheet) {
        return ANCHORS.entrySet().stream().allMatch(anchor -> {
            Cell cell = cell(sheet, anchor.getKey());
            return cell.getCellType() == CellType.STRING && cell.getStringCellValue().trim().equals(anchor.getValue());
        });
    }

    private static void writeLabels(Sheet sheet, SteamMoveSummaryExcelRequest r) {
        String cur = "%02d년 %d월".formatted(r.year() % 100, r.month());
        String cmp = "%02d년 %d월".formatted(r.compareYear() % 100, r.compareMonth());
        String curTitle = cur + " (운영 최적화)";
        String cmpTitle = cmp + " (실적)";
        for (String ref : List.of("B5", "C18", "B33")) text(sheet, ref, cmpTitle);
        for (String ref : List.of("E5", "F18", "H33", "E84", "F92", "H144", "G154")) text(sheet, ref, curTitle);
        // 사업계획 시트의 월을 찾는 칸이라 "12월" 꼴이어야 한다
        for (String ref : List.of("B84", "C92", "B144", "B154")) text(sheet, ref, r.month() + "월");
        for (String ref : List.of("F83", "G91")) text(sheet, ref, "운영 최적화");
        for (String ref : List.of("N5", "M84")) text(sheet, ref, r.month() + "월 손익분석결과");
        text(sheet, "A61", "경영실적 보고용 자료 (연료비 평가분석 보고 - " + r.month() + "월 운영 최적화)");
        text(sheet, "B63", cur + " 운영 최적화");
        text(sheet, "F63", cmp + " 실적");
        text(sheet, "O63", cur + " 운영 최적화 (" + cmp + " 원단위 동일 기준)");

        boolean previousMonth = r.year() * 12 + r.month() - 1 == r.compareYear() * 12 + r.compareMonth();
        if (previousMonth) return;
        for (String ref : List.of("A2", "H5", "A16", "I18", "A31", "A45")) {
            Cell cell = cell(sheet, ref);
            cell.setCellValue(cell.getStringCellValue().replace("전월대비", "비교 월 대비"));
        }
    }

    private static void writeModel(Sheet sheet, Model m, String production, String fuel, String steamUnit, String lngUnit,
                                   String usage, String price, String cost, String lngPrice) {
        for (int i = 0; i < 5; i += 1) {
            number(sheet, production + MACHINE_ROWS[i], m.production().get(i));
            number(sheet, fuel + MACHINE_ROWS[i], m.fuel().get(i));
            number(sheet, steamUnit + STEAM_ROWS[i], m.steamUnit().get(i));
            number(sheet, lngUnit + LNG_ROWS[i], m.lngUnit().get(i));
            Boiler boiler = m.boilers().get(i);
            number(sheet, usage + (BOILER_FIRST_ROW + i), boiler.usage());
            number(sheet, price + (BOILER_FIRST_ROW + i), boiler.price());
            number(sheet, cost + (BOILER_FIRST_ROW + i), boiler.cost());
        }
        number(sheet, cost + 26, m.procLngCost());
        number(sheet, lngPrice + 49, m.lngPrice());
    }

    /** 한쪽 달의 값을 모르면 증감도 모른다 (화면의 "—") — 빈칸을 0 으로 보고 뺀 값이 나오지 않게 비운다. */
    private static void blankUnknownDeltas(Sheet sheet, Model cur, Model cmp) {
        for (int i = 0; i < 5; i += 1) {
            Boiler c = cur.boilers().get(i);
            Boiler p = cmp.boilers().get(i);
            int row = BOILER_FIRST_ROW + i;
            if (c.price() == null || p.price() == null) blank(sheet, row, "J", "L");
            if (c.cost() == null || p.cost() == null) blank(sheet, row, "K");

            boolean productionKnown = cur.production().get(i) != null && cmp.production().get(i) != null;
            boolean fuelKnown = cur.fuel().get(i) != null && cmp.fuel().get(i) != null;
            if (!fuelKnown) blank(sheet, MACHINE_ROWS[i], "I");
            if (!fuelKnown || !productionKnown) blank(sheet, MACHINE_ROWS[i], "H", "J");
            blankUnknownEffects(sheet, STEAM_ROWS[i], productionKnown, cur.steamUnit().get(i), cmp.steamUnit().get(i));
            blankUnknownEffects(sheet, LNG_ROWS[i], productionKnown, cur.lngUnit().get(i), cmp.lngUnit().get(i));
        }
        formula(sheet, "I13", "G13-D13");   // 호기별 증감을 비울 수 있으므로 소계끼리 뺀다 (서식은 SUM(I10:I12) — 값은 같다)
        blankUnknownTotals(sheet, cur, cmp, 9, 86, 0, 2);
        blankUnknownTotals(sheet, cur, cmp, 13, 87, 2, 5);
        blankUnknownTotals(sheet, cur, cmp, 14, 88, 0, 5);
    }

    /** 생산계획이 없는 달처럼 그 묶음의 값이 하나도 없으면 소계의 증감도 비운다. */
    private static void blankUnknownTotals(Sheet sheet, Model cur, Model cmp, int row, int planRow, int from, int to) {
        boolean current = anyKnown(cur.production(), from, to) && anyKnown(cur.fuel(), from, to);
        boolean compare = anyKnown(cmp.production(), from, to) && anyKnown(cmp.fuel(), from, to);
        if (!current || !compare) blank(sheet, row, "H", "I", "J");
        if (!current) blank(sheet, planRow, "H", "I", "J");
    }

    private static boolean anyKnown(List<Double> values, int from, int to) {
        return values.subList(from, to).stream().anyMatch(Objects::nonNull);
    }

    private static void blankUnknownEffects(Sheet sheet, int row, boolean productionKnown, Double current, Double compare) {
        if (!productionKnown || current == null || compare == null) blank(sheet, row, "N");
        if (current == null || compare == null) blank(sheet, row, "O");
        if (current == null) blank(sheet, row, "P", "Q");
    }

    /**
     * '2. 사업계획대비' 의 계획 칸 — 서식은 사업계획 · 회계비용계획 시트에서 읽지만, 그 시트에는 값이 없는 해에도
     * 서식에 남은 옛 해의 숫자가 들어 있다. 저장된 값으로 직접 채우고, 없는 달은 비운다.
     */
    private static void writePlan(Sheet sheet, MoveSummaryPlan plan) {
        number(sheet, "B86", plan.paperProduction());
        number(sheet, "B87", plan.tissueProduction());
        number(sheet, "D86", plan.paperFuel());
        number(sheet, "D87", plan.tissueFuel());
        for (int i = 0; i < 5; i += 1) {
            int row = PLAN_BOILER_FIRST_ROW + i;
            Double usage = plan.boilerUsage().get(i);
            Double cost = plan.boilerCost().get(i);
            number(sheet, "C" + row, usage);
            number(sheet, "E" + row, cost);
            if (usage == null) blank(sheet, row, "I");
            if (cost == null) blank(sheet, row, "K");
            if (usage == null || cost == null) blank(sheet, row, "D", "J", "L");
        }
        number(sheet, "E101", plan.procLngCost());
        number(sheet, "D146", plan.paperSteam());
        number(sheet, "D147", plan.tissueSteam());
        number(sheet, "D156", plan.paperLng());
        number(sheet, "D157", plan.tissueLng());
        number(sheet, "E156", plan.lngPrice());
        formula(sheet, "C157", "D157/B157");
        blank(sheet, 148, "D", "J", "O", "P");   // 기타 스팀량 — 합계에 들어가지 않는 참고 줄이고, 최적화 원단위에는 이미 들어 있다

        if (!plan.hasFuelPlan()) {
            blankRange(sheet, 86, 88, "B", "C", "H", "J", "M", "N", "O", "P");
            blankRange(sheet, 94, 99, "C", "D", "I", "J", "L");
            blankRange(sheet, 101, 101, "K");
            blankRange(sheet, 146, 149, "B", "C", "D", "E", "F", "G", "N", "O", "P", "Q");
            blankRange(sheet, 156, 158, "B", "C", "D", "E", "F", "L", "M", "N", "O");
            blankRange(sheet, 160, 160, "L", "M", "N", "O");
        }
        if (!plan.hasAccountingPlan()) {
            blankRange(sheet, 86, 88, "C", "D", "H", "I", "J", "M", "P");
            blankRange(sheet, 94, 99, "D", "E", "J", "K", "L");
            blankRange(sheet, 102, 102, "E", "K");
            blankRange(sheet, 146, 149, "E", "F", "G", "N", "P", "Q");
            blankRange(sheet, 160, 160, "L", "N", "O");
        }
        if (!plan.missing().isEmpty()) {
            text(sheet, "G80", "* " + plan.missing() + " 자료가 없어 그 값이 필요한 칸은 비어 있습니다.");
            CellUtil.setAlignment(cell(sheet, "G80"), HorizontalAlignment.LEFT);   // 가운데 정렬이면 앞글자가 옆 칸에 가린다
        }
    }

    /** 생산이 없는 호기 등으로 0 으로 나누는 칸 — 서식의 제지2 줄과 같이 IFERROR(식,0) 으로 감싼다. */
    private static void guardDivisions(Sheet sheet) {
        for (Row row : sheet) {
            if (row.getRowNum() >= LAST_ROW) break;
            for (Cell cell : row) {
                if (cell.getCellType() != CellType.FORMULA) continue;
                String f = cell.getCellFormula();
                if (!f.startsWith("IFERROR(") && DIVIDES_BY_CELL.matcher(f).find()) cell.setCellFormula("IFERROR(" + f + ",0)");
            }
        }
    }

    /** 수식을 다시 계산하지 않는 프로그램(미리보기 등)에서도 값이 보이게 계산 결과를 같이 저장한다. */
    private static void evaluate(Workbook workbook, Sheet sheet) {
        FormulaEvaluator evaluator = workbook.getCreationHelper().createFormulaEvaluator();
        for (Row row : sheet) {
            if (row.getRowNum() >= LAST_ROW) break;
            for (Cell cell : row) {
                if (cell.getCellType() == CellType.FORMULA) evaluator.evaluateFormulaCell(cell);
            }
        }
    }

    /** 서식의 숨긴 줄(106 ~ 140)은 쓰지 않는 옛 자료이고 외부 파일을 참조한다 — 내용만 비운다. */
    private static void blankHiddenRows(Sheet sheet) {
        for (Row row : sheet) {
            if (row.getRowNum() < LAST_ROW && row.getZeroHeight()) row.forEach(Cell::setBlank);
        }
    }

    private static void blank(Sheet sheet, int row, String... columns) {
        for (String column : columns) number(sheet, column + row, null);
    }

    private static void blankRange(Sheet sheet, int firstRow, int lastRow, String... columns) {
        for (int row = firstRow; row <= lastRow; row += 1) blank(sheet, row, columns);
    }

    private static Cell cell(Sheet sheet, String ref) {
        CellReference at = new CellReference(ref);
        Row row = sheet.getRow(at.getRow());
        if (row == null) row = sheet.createRow(at.getRow());
        return row.getCell(at.getCol(), Row.MissingCellPolicy.CREATE_NULL_AS_BLANK);
    }

    private static void number(Sheet sheet, String ref, Double value) {
        Cell cell = cell(sheet, ref);
        cell.setBlank();   // 수식을 지우고 모양은 남긴다
        if (value != null && Double.isFinite(value)) cell.setCellValue(value);
    }

    private static void text(Sheet sheet, String ref, String value) {
        Cell cell = cell(sheet, ref);
        cell.setBlank();
        cell.setCellValue(value);
    }

    private static void formula(Sheet sheet, String ref, String value) {
        Cell cell = cell(sheet, ref);
        cell.setBlank();
        cell.setCellFormula(value);
    }
}
