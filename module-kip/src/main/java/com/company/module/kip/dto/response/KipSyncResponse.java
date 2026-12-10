package com.company.module.kip.dto.response;

import lombok.Builder;
import lombok.Getter;

import java.util.List;

/** 화면이 몇 초마다 물어보는 "바뀐 것이 있는지" 응답 */
@Getter
@Builder
public class KipSyncResponse {

    /** 설비 마스터 판 번호 (마지막 불러오기 ID, 없으면 0) */
    private Long masterVersion;

    /** 공정도 원본 판 표시 (파일 수:마지막 파일 ID) */
    private String flowsheetVersion;

    /** 확정 설계 판 번호 (확정된 변경 요청 수) */
    private Long designVersion;

    /** 변경 요청별 판 번호 */
    private List<KipRequestStampResponse> requests;

    /** 로그인 ID */
    private String loginId;

    /** 변경 요청 작성·확정 가능 여부 */
    private boolean canWrite;

    /** 엑셀 불러오기 가능 여부 */
    private boolean canImport;

    /** 변경 요청 삭제 가능 여부 */
    private boolean canDelete;
}
