package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipSheetCellRun;
import com.company.module.kip.entity.KipSheetCol;
import com.company.module.kip.entity.KipSheetConnector;
import com.company.module.kip.entity.KipSheetRefBox;
import com.company.module.kip.entity.KipSheetRow;
import com.company.module.kip.entity.KipSheetStyle;
import com.company.module.kip.entity.KipSheetText;
import lombok.Builder;
import lombok.Getter;

import java.util.List;

/**
 * 시트 한 장의 배치. 건수가 많은 항목(칸 묶음 약 12만 건)은 숫자 배열로 줄여 보낸다.
 * <ul>
 *   <li>cols: [열 번호, 너비]</li>
 *   <li>rows: [행 번호, 높이]</li>
 *   <li>cellRuns: [행, 시작 열, 끝 열, 모양 번호]</li>
 *   <li>connectors: [시작 열, 열 안 위치, 시작 행, 행 안 위치, 끝 열, 열 안 위치, 끝 행, 행 안 위치, 표시(화살촉 시작1 끝2 점선4 좌우8 상하16 꺾임32 교차 구간 반원64)]</li>
 * </ul>
 */
@Getter
@Builder
public class KipSheetLayoutResponse {

    private Long sheetId;
    private List<int[]> cols;
    private List<int[]> rows;
    private List<KipSheetStyleResponse> styles;
    private List<int[]> cellRuns;
    private List<KipSheetTextResponse> texts;
    private List<int[]> connectors;
    private List<KipSheetRefBoxResponse> refBoxes;

    public static KipSheetLayoutResponse of(Long sheetId, List<KipSheetCol> cols, List<KipSheetRow> rows, List<KipSheetStyle> styles,
                                            List<KipSheetCellRun> cellRuns, List<KipSheetText> texts,
                                            List<KipSheetConnector> connectors, List<KipSheetRefBox> refBoxes) {
        return KipSheetLayoutResponse.builder()
                .sheetId(sheetId)
                .cols(cols.stream().map(c -> new int[]{c.getColNo(), c.getWidthPx()}).toList())
                .rows(rows.stream().map(r -> new int[]{r.getRowNo(), r.getHeightPx()}).toList())
                .styles(styles.stream().map(KipSheetStyleResponse::from).toList())
                .cellRuns(cellRuns.stream().map(r -> new int[]{r.getRowNo(), r.getColFrom(), r.getColTo(), r.getStyleNo()}).toList())
                .texts(texts.stream().map(KipSheetTextResponse::from).toList())
                .connectors(connectors.stream().map(KipSheetLayoutResponse::connector).toList())
                .refBoxes(refBoxes.stream().map(KipSheetRefBoxResponse::from).toList())
                .build();
    }

    private static int[] connector(KipSheetConnector c) {
        int flags = (yes(c.getArrowStartYn()) ? 1 : 0) | (yes(c.getArrowEndYn()) ? 2 : 0) | (yes(c.getDashedYn()) ? 4 : 0)
                | (yes(c.getFlipHYn()) ? 8 : 0) | (yes(c.getFlipVYn()) ? 16 : 0) | (yes(c.getBentYn()) ? 32 : 0) | (yes(c.getArcYn()) ? 64 : 0);
        return new int[]{c.getFromCol(), c.getFromColOff(), c.getFromRow(), c.getFromRowOff(),
                c.getToCol(), c.getToColOff(), c.getToRow(), c.getToRowOff(), flags};
    }

    private static boolean yes(String yn) {
        return "Y".equals(yn);
    }
}
