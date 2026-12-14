package com.company.module.steamenergy.service;

import com.company.module.steamenergy.dto.SteamMoveSummaryExcelRequest;
import com.company.module.steamenergy.legacy.service.OriginalWorkbookFiles;
import com.company.module.steamenergy.service.energy.EnergyCellBridge;
import com.company.module.steamenergy.service.excel.MoveSummaryPlan;
import com.company.module.steamenergy.service.excel.MoveSummaryTemplate;
import com.company.module.steamenergy.service.excel.MoveSummaryWorkbookWriter;
import lombok.RequiredArgsConstructor;
import org.apache.poi.ss.usermodel.Workbook;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

/**
 * 운영 최적화 › 연료비 요약 엑셀 다운로드. 서식은 에너지 회계비용 › 연료비 요약과 같은 파일("6. … 에너지 회계비용 실적")이다.
 */
@Service
@RequiredArgsConstructor
public class SteamMoveSummaryExcelService {

    private final EnergyCellBridge bridge;

    public byte[] export(SteamMoveSummaryExcelRequest request) throws IOException {
        // 사업계획은 열 1 ~ 12 = 1 ~ 12월, 회계비용 계획은 열 1 = 전년 12월, 2 ~ 13 = 1 ~ 12월
        MoveSummaryPlan plan = MoveSummaryPlan.of(request.year(), request.month(),
                column("energy_fuel_plan", request.year(), request.month()),
                column("energy_accounting_plan", request.year(), request.month() + 1));
        try (Workbook workbook = MoveSummaryTemplate.open(OriginalWorkbookFiles.find(
                name -> name.startsWith("6.") && name.endsWith(".xlsx"), "에너지 회계비용"));
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            MoveSummaryWorkbookWriter.write(workbook, request, plan);
            workbook.write(out);
            return out.toByteArray();
        }
    }

    private Map<String, Double> column(String table, int year, int colIndex) {
        Map<String, Double> values = new HashMap<>();
        for (Map<String, Object> cell : bridge.cellsOf(table, year)) {
            Object value = cell.get("cell_value");
            if (value == null || !String.valueOf(colIndex).equals(String.valueOf(cell.get("col_index")))) continue;
            try {
                values.put(String.valueOf(cell.get("row_key")), Double.valueOf(String.valueOf(value).replace(",", "").trim()));
            } catch (NumberFormatException ignored) {
                // 글자 칸(비고 등)
            }
        }
        return values;
    }
}
