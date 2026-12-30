package com.company.module.kip.dto.response;

import com.company.module.kip.entity.KipRequestMemo;
import lombok.Builder;
import lombok.Getter;


/** 변경 요청의 공정도 메모 — 응답 */
@Getter
@Builder
public class KipRequestMemoResponse {

    private Long requestMemoId;
    private Long requestId;
    private Integer seqNo;
    private String memoUid;
    private String fileName;
    private String sheetName;
    private String cellRef;
    private String memoText;
    private String permitNo;

    public static KipRequestMemoResponse from(KipRequestMemo e) {
        return KipRequestMemoResponse.builder()
                .requestMemoId(e.getRequestMemoId())
                .requestId(e.getRequestId())
                .seqNo(e.getSeqNo())
                .memoUid(e.getMemoUid())
                .fileName(e.getFileName())
                .sheetName(e.getSheetName())
                .cellRef(e.getCellRef())
                .memoText(e.getMemoText())
                .permitNo(e.getPermitNo())
                .build();
    }
}
