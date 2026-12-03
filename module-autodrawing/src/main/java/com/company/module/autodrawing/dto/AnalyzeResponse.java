package com.company.module.autodrawing.dto;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.Builder;
import lombok.Getter;

/**
 * 손도면 이미지 분석 응답 DTO
 *
 * <p>DB 에 저장하지 않는 일회성 분석 결과다. signals/raw 는 Vision AI 가 돌려준 구조를
 * 화면 생성기(ai-engine.js)가 그대로 읽는 형식이라 JsonNode 로 전달한다.</p>
 */
@Getter
@Builder
public class AnalyzeResponse {

    /** 분석 성공 여부 */
    private boolean success;

    /** Vision AI 원본 결과 (구간/숨은 형상/보조투상도 등) */
    private JsonNode raw;

    /** 도면 생성기 입력 신호 (extractConfirmedSignals 와 같은 형식) */
    private JsonNode signals;

    /** 인식된 구간 수 */
    private int sectionCount;

    /** 인식된 전체 길이 (없으면 null) */
    private JsonNode totalLength;
}
