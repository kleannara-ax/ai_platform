package com.company.module.steamenergy.service.excel;

import com.company.module.steamenergy.dto.SteamMoveSummaryExcelRequest;
import com.company.module.steamenergy.dto.SteamMoveSummaryExcelRequest.Boiler;
import com.company.module.steamenergy.dto.SteamMoveSummaryExcelRequest.Model;
import com.company.module.steamenergy.legacy.SteamPoiConfig;
import com.company.module.steamenergy.legacy.service.OriginalWorkbookFiles;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.ss.util.CellReference;
import org.apache.poi.xssf.usermodel.XSSFCell;
import org.junit.jupiter.api.Assumptions;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** 운영 최적화 › 연료비 요약 엑셀 — 서식 워크북이 있을 때만 돈다. */
class MoveSummaryWorkbookWriterTest {

    private static JsonNode october;

    @BeforeAll
    static void load() throws IOException {
        SteamPoiConfig.applyLimits();
        october = new ObjectMapper().readTree(Path.of("src/test/js/fixtures/fuel-summary-2025-10.json").toFile());
    }

    @Test
    @DisplayName("10월 시트의 입력값을 넣으면 계산 칸이 원본과 모두 같다")
    void reproducesOriginalSheet() throws IOException {
        try (Workbook workbook = open()) {
            MoveSummaryWorkbookWriter.write(workbook, request(2025, 10, 2025, 9, model("E", "G", "I", "I", "F", "G", "H", "K")),
                    originalPlan());
            Sheet sheet = workbook.getSheet("연료비 요약(10월)");
            assertEquals(1, workbook.getNumberOfSheets());

            List<String> problems = new ArrayList<>();
            int compared = 0;
            for (Iterator<Map.Entry<String, JsonNode>> it = october.fields(); it.hasNext(); ) {
                Map.Entry<String, JsonNode> entry = it.next();
                if (!entry.getValue().isNumber()) continue;
                compared += 1;
                double expected = entry.getValue().asDouble();
                double actual = value(sheet, entry.getKey());
                if (Math.abs(expected - actual) > 1e-6 * Math.max(1, Math.abs(expected))) {
                    problems.add(entry.getKey() + " 원본 " + expected + " / 결과 " + actual);
                }
            }
            assertTrue(compared > 500, "비교한 칸 " + compared);
            assertEquals(List.of(), problems);
            assertNoErrors(sheet);
            // 사업계획대비 — 원본 시트에 저장된 계산 결과
            Map<String, Double> plan = originalPlanCells();
            plan.forEach((ref, expected) -> assertEquals(expected, value(sheet, ref), 1e-4 * Math.max(1, Math.abs(expected)), ref));
        }
    }

    @Test
    @DisplayName("값이 없는 달 · 12월 · 해가 다른 비교 월도 오류 칸 없이 만들어진다")
    void toleratesMissingValues() throws IOException {
        List<Double> none = Arrays.asList(null, null, null, null, null);
        Model empty = new Model(none, none, none, none,
                IntStream.range(0, 5).mapToObj(i -> new Boiler(null, null, null)).toList(), null, null);
        try (Workbook workbook = open()) {
            MoveSummaryWorkbookWriter.write(workbook, request(2026, 12, 2025, 10, empty),
                    MoveSummaryPlan.of(2026, 12, Map.of(), Map.of()));
            Sheet sheet = workbook.getSheet("연료비 요약(12월)");
            assertEquals("26년 12월 (운영 최적화)", at(sheet, "E5").getStringCellValue());
            assertEquals("25년 10월 (실적)", at(sheet, "B5").getStringCellValue());
            assertEquals("비교 월 대비 증감", at(sheet, "H5").getStringCellValue());
            assertEquals("* 26년 12월 연료비 사업계획 · 회계비용 계획 자료가 없어 그 값이 필요한 칸은 비어 있습니다.", at(sheet, "G80").getStringCellValue());
            for (String ref : List.of("B86", "D88", "J88", "E99", "L99", "D149", "O160")) {
                assertEquals(CellType.BLANK, at(sheet, ref).getCellType(), ref);
            }
            assertEquals(CellType.BLANK, at(sheet, "J20").getCellType());
            assertNoErrors(sheet);
        }
    }

    private static final List<String> PLAN_CELLS = List.of("C86", "H87", "J88", "M88", "N88", "O88", "P88", "C94", "D94", "L95",
            "K96", "L97", "C99", "D99", "L99", "E101", "E102", "K102", "C146", "Q147", "Q149", "C157", "O156", "O157", "O158", "O160");

    private static Map<String, Double> originalPlanCells() throws IOException {
        try (Workbook workbook = open()) {
            Map<String, Double> cells = new HashMap<>();
            PLAN_CELLS.forEach(ref -> cells.put(ref, value(workbook.getSheet("연료비 요약(10월)"), ref)));
            return cells;
        }
    }

    /** 원본의 사업계획 · 회계비용계획 시트 10월 열 — 화면이 저장하는 줄만. */
    private static MoveSummaryPlan originalPlan() throws IOException {
        try (Workbook workbook = open()) {
            Sheet fuel = workbook.getSheet("2025 연료비 사업계획(안) ");
            Sheet accounting = workbook.getSheet("25년 회계비용 계획");
            Map<String, Double> f = new HashMap<>();
            Map.ofEntries(Map.entry("t01|r01", 5), Map.entry("t01|r02", 6), Map.entry("t01|r11", 15), Map.entry("t01|r12", 16),
                    Map.entry("t04|r02", 29), Map.entry("t04|r03", 30), Map.entry("t04|r04", 31), Map.entry("t04|r05", 32),
                    Map.entry("t06|r03", 42), Map.entry("t06|r04", 43), Map.entry("t06|r05", 44), Map.entry("t06|r07", 46),
                    Map.entry("t07|r01", 50)).forEach((key, row) -> f.put(key, value(fuel, "N" + row)));
            Map<String, Double> a = new HashMap<>();
            Map.of("r03", 5, "r04", 6, "r05", 7, "r16", 18, "r17", 19, "r36", 38, "r37", 39)
                    .forEach((key, row) -> a.put(key, value(accounting, "M" + row)));
            return MoveSummaryPlan.of(2025, 10, f, a);
        }
    }

    private static SteamMoveSummaryExcelRequest request(int year, int month, int compareYear, int compareMonth, Model current) {
        return new SteamMoveSummaryExcelRequest(year, month, compareYear, compareMonth, current,
                model("B", "D", "C", "C", "C", "D", "E", "E"));
    }

    private static Model model(String production, String fuel, String steamUnit, String lngUnit,
                               String usage, String price, String cost, String lngPrice) {
        return new Model(column(production, 7, 8, 10, 11, 12), column(fuel, 7, 8, 10, 11, 12),
                column(steamUnit, 35, 36, 38, 39, 40), column(lngUnit, 49, 50, 52, 53, 54),
                IntStream.rangeClosed(20, 24).mapToObj(r -> new Boiler(number(usage + r), number(price + r), number(cost + r))).toList(),
                number(cost + 26), number(lngPrice + 49));
    }

    private static List<Double> column(String column, int... rows) {
        return Arrays.stream(rows).mapToObj(r -> number(column + r)).toList();
    }

    private static Double number(String ref) {
        return october.path(ref).asDouble();
    }

    private static Workbook open() throws IOException {
        Path path = null;
        try {
            path = OriginalWorkbookFiles.find(name -> name.startsWith("6.") && name.endsWith(".xlsx"), "에너지 회계비용");
        } catch (IOException ignored) {
            // 서식이 없는 환경
        }
        Assumptions.assumeTrue(path != null, "에너지 회계비용 원본 엑셀이 없어 건너뜀");
        return MoveSummaryTemplate.open(path);
    }

    private static Cell at(Sheet sheet, String ref) {
        CellReference r = new CellReference(ref);
        return sheet.getRow(r.getRow()).getCell(r.getCol());
    }

    private static double value(Sheet sheet, String ref) {
        Cell cell = at(sheet, ref);
        CellType type = cell.getCellType() == CellType.FORMULA ? cell.getCachedFormulaResultType() : cell.getCellType();
        return type == CellType.NUMERIC ? cell.getNumericCellValue() : type == CellType.BLANK ? 0 : Double.NaN;
    }

    private static void assertNoErrors(Sheet sheet) {
        List<String> errors = new ArrayList<>();
        for (Row row : sheet) {
            if (row.getZeroHeight()) continue;
            for (Cell cell : row) {
                // 공유 수식이 남은 채 일부 칸을 비우면 Excel 이 파일을 열지 못한다
                if (cell.getCellType() == CellType.FORMULA && ((XSSFCell) cell).getCTCell().getF().isSetSi()) {
                    errors.add(cell.getAddress() + " 공유 수식");
                }
                if (cell.getCellType() == CellType.FORMULA && cell.getCachedFormulaResultType() == CellType.ERROR) {
                    errors.add(cell.getAddress() + " " + cell.getCellFormula());
                }
            }
        }
        assertEquals(List.of(), errors);
    }
}
