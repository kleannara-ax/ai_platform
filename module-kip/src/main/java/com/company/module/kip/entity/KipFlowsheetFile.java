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

import java.time.LocalDateTime;

/** 공정도 엑셀 파일 (kip_flowsheet_file) */
@Entity
@Table(name = "kip_flowsheet_file")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipFlowsheetFile extends KipBaseEntity {

    /** 파일 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "FILE_ID")
    private Long fileId;

    /** 엑셀 파일 이름 */
    @Column(name = "FILE_NAME", nullable = false, length = 200)
    private String fileName;

    /** 서버에 보관한 원본 파일 이름(빈 값이면 올리는 중) */
    @Column(name = "STORED_NAME", nullable = false, length = 200)
    private String storedName;

    /** 파일 크기(바이트) */
    @Column(name = "FILE_SIZE", nullable = false)
    private Long fileSize;

    /** 읽은 일시 */
    @Column(name = "IMPORTED_AT", nullable = false)
    private LocalDateTime importedAt;

    /** 표시 순서 */
    @Column(name = "SORT_NO", nullable = false)
    private Integer sortNo;

    @Builder
    private KipFlowsheetFile(String fileName, String storedName, Long fileSize, LocalDateTime importedAt, Integer sortNo, String createdBy) {
        this.fileName = fileName;
        this.storedName = storedName;
        this.fileSize = fileSize;
        this.importedAt = importedAt;
        this.sortNo = sortNo;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(String fileName, String storedName, Long fileSize, LocalDateTime importedAt, Integer sortNo, String updatedBy) {
        this.fileName = fileName;
        this.storedName = storedName;
        this.fileSize = fileSize;
        this.importedAt = importedAt;
        this.sortNo = sortNo;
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
