package com.company.module.security_log.dto;

import lombok.Builder;
import lombok.Getter;

import java.util.List;

/**
 * 카카오톡 사용 승인 대장 엑셀 올리기 결과
 * - errors 가 하나라도 있으면 저장하지 않음 (saved = false, savedCount = 0)
 */
@Getter
@Builder
public class DlpKakaoImportResponse {

    private String fileName;
    /** 읽은 줄 수 (빈 줄 제외) */
    private int totalRows;
    private boolean saved;
    private int savedCount;
    /** 대장에 이미 있거나 파일 안에서 겹친 줄 (부서+이름+신청 시작일+종료일 같음) */
    private int skippedCount;
    private List<String> skippedRows;
    /** 같은 사람 줄이 '퇴사'로 바뀐 기존 대장 줄 수 */
    private int retiredChangedCount;
    /** 오류 줄 ("5행 (사토): 신청 종료일 '2026-13-01' 날짜 아님") */
    private List<String> errors;
}
