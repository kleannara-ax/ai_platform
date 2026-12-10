package com.company.module.kip.dto.request;

import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

import java.util.List;

/** 설비 블록 저장 요청 (줄·범위 번호 포함) */
@Getter
@Setter
public class KipSheetBlockSaveRequest extends KipSheetBlockItem {

    /** 블록의 줄 (인허가 명칭, 시설명, ItemNo, 용량, 수량 순) */
    private List<@Size(max = 300) String> lines;

    /** 범위로 적힌 블록의 관리번호들 */
    private List<@Size(max = 30) String> permits;
}
