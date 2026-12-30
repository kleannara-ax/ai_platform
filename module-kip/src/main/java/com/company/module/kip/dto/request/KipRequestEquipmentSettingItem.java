package com.company.module.kip.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;


/** 변경 요청의 기존 설비 설정 — 저장 요청 항목 */
@Getter
@Setter
public class KipRequestEquipmentSettingItem {

    /** 설비 번호 */
    @NotNull
    @Size(max = 30)
    private String permitNo;

    /** 총유입 유지 여부 */
    @NotNull
    @Size(max = 1)
    private String keepInYn;

    /** 총유출 유지 여부 */
    @NotNull
    @Size(max = 1)
    private String keepOutYn;

    /** 고친 시설명 */
    @Size(max = 200)
    private String editName;

    /** 고친 ItemNo */
    @Size(max = 50)
    private String editItemNo;

    /** 고친 용량 */
    @Size(max = 50)
    private String editCapacity;

    /** 고친 수량 */
    @Size(max = 20)
    private String editCount;

    /** 고친 폐수 배출 번호 */
    @Size(max = 30)
    private String editWwCode;

    /** 고친 폐기물 배출 번호 */
    @Size(max = 30)
    private String editWasteCode;

    /** 고친 소음진동 배출 번호 */
    @Size(max = 30)
    private String editNoiseCode;

    /** 고친 대기 배출 번호 */
    @Size(max = 30)
    private String editAirCode;

    /** 옮긴 자리 파일 */
    @Size(max = 200)
    private String moveFile;

    /** 옮긴 자리 시트 */
    @Size(max = 100)
    private String moveSheet;

    /** 옮긴 자리(이 설비 다음) */
    @Size(max = 30)
    private String moveAfter;

    /** 옮긴 자리 구역 */
    @Size(max = 10)
    private String moveZone;

    /** 물질수지 미계산 시설로 지정 여부. 비우면 N */
    @Size(max = 1)
    private String noBalanceYn;

    /** 설비 폐쇄 요청 여부. 비우면 N */
    @Size(max = 1)
    private String closeYn;

}
