package com.company.module.kip.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;


/** 변경 요청의 공정도 메모(시트의 칸에 적는 글자) (kip_request_memo) */
@Entity
@Table(name = "kip_request_memo")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipRequestMemo extends KipBaseEntity {

    /** 메모 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "REQUEST_MEMO_ID")
    private Long requestMemoId;

    /** 변경 요청 ID */
    @Column(name = "REQUEST_ID", nullable = false, updatable = false)
    private Long requestId;

    /** 순서 */
    @Column(name = "SEQ_NO", nullable = false)
    private Integer seqNo;

    /** 메모 고유값 */
    @Column(name = "MEMO_UID", nullable = false, length = 40)
    private String memoUid;

    /** 공정도 파일 이름 */
    @Column(name = "FILE_NAME", nullable = false, length = 255)
    private String fileName;

    /** 시트 이름 */
    @Column(name = "SHEET_NAME", nullable = false, length = 100)
    private String sheetName;

    /** 글자를 적는 칸 */
    @Column(name = "CELL_REF", nullable = false, length = 10)
    private String cellRef;

    /** 메모 글자 */
    @Column(name = "MEMO_TEXT", nullable = false, length = 500)
    private String memoText;

    /** 폐쇄 메모일 때 그 설비의 인허가 관리번호 */
    @Column(name = "PERMIT_NO", length = 30)
    private String permitNo;

    @Builder
    private KipRequestMemo(Long requestId, Integer seqNo, String memoUid, String fileName, String sheetName, String cellRef, String memoText, String permitNo, String createdBy) {
        this.requestId = requestId;
        this.seqNo = seqNo;
        this.memoUid = memoUid;
        this.fileName = fileName;
        this.sheetName = sheetName;
        this.cellRef = cellRef;
        this.memoText = memoText;
        this.permitNo = permitNo;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(Integer seqNo, String memoUid, String fileName, String sheetName, String cellRef, String memoText, String permitNo, String updatedBy) {
        this.seqNo = seqNo;
        this.memoUid = memoUid;
        this.fileName = fileName;
        this.sheetName = sheetName;
        this.cellRef = cellRef;
        this.memoText = memoText;
        this.permitNo = permitNo;
        markUpdated(updatedBy);
    }

    /** 소프트 삭제 */
    public void delete(String deletedBy) {
        markDeleted(deletedBy);
    }

    /** 삭제 취소 */
    public void restore(String updatedBy) {
        markRestored(updatedBy);
    }
}
