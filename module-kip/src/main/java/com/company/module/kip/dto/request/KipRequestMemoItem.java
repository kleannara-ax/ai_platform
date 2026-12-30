package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;


/** 변경 요청의 공정도 메모 — 저장 요청 항목 */
@Getter
@Setter
public class KipRequestMemoItem {

    /** 순서 */
    @NotNull
    private Integer seqNo;

    /** 메모 고유값 */
    @NotNull
    @Size(max = 40)
    private String memoUid;

    /** 공정도 파일 이름 */
    @NotNull
    @Size(max = 255)
    private String fileName;

    /** 시트 이름 */
    @NotNull
    @Size(max = 100)
    private String sheetName;

    /** 글자를 적는 칸 */
    @NotNull
    @Size(max = 10)
    private String cellRef;

    /** 메모 글자 */
    @NotNull
    @Size(max = 500)
    private String memoText;

    /** 폐쇄 메모일 때 그 설비의 인허가 관리번호 */
    @Size(max = 30)
    private String permitNo;

}
