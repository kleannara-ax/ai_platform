package com.company.module.security_log.dto;

import lombok.Builder;
import lombok.Getter;

import java.time.LocalDateTime;
import java.util.List;

/**
 * 보고서 02 미승인 사용자 '승인 기간 밖 사용 N일' 근거 로그 목록.
 * 보고서와 같은 기준(대응 행동 '허용' + 내용 '네트워크(카카오톡)', 그 달 가장 최근 유출 로그 파일)으로 그 사람의 로그를 고르고,
 * 승인 대장(부서+이름, '신청중')의 어느 신청 기간에도 들지 않는 날의 로그만 담는다.
 */
@Getter
@Builder
public class DlpKakaoOutsideEventResponse {

    private String targetYm;
    /** 기준 유출 로그 파일 이름 */
    private String fileName;
    private String itemKey;
    private String deptName;
    private String userName;
    /** 대장 신청 기간 (종료일이 가장 늦은 건, 보고서 문구와 같음) */
    private String period;
    /** 승인 기간 밖에 사용한 날 수 (보고서 문구의 'N일'과 같음) */
    private int days;
    /** 승인 기간 밖 로그 전체 줄 수 */
    private int total;
    /** 화면에 보여 주는 최대 줄 수 */
    private int limit;
    private List<Row> rows;

    @Getter
    @Builder
    public static class Row {
        private Integer rowNo;
        private LocalDateTime occurredAt;
        private String occurredAtText;
        private String computerName;
        private String actionName;
        private String content;
        private String fileList;
    }
}
