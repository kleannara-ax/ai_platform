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

/** 설비 마스터 엑셀 불러오기 기록 (kip_master_import) */
@Entity
@Table(name = "kip_master_import")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class KipMasterImport extends KipBaseEntity {

    /** 불러오기 ID */
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "MASTER_IMPORT_ID")
    private Long masterImportId;

    /** 엑셀 파일 이름 */
    @Column(name = "FILE_NAME", nullable = false, length = 200)
    private String fileName;

    /** 시트 이름 */
    @Column(name = "SHEET_NAME", nullable = false, length = 100)
    private String sheetName;

    /** 읽은 일시 */
    @Column(name = "IMPORTED_AT", nullable = false)
    private LocalDateTime importedAt;

    /** 설비 건수 */
    @Column(name = "ROW_COUNT", nullable = false)
    private Integer rowCount;

    @Builder
    private KipMasterImport(String fileName, String sheetName, LocalDateTime importedAt, Integer rowCount, String createdBy) {
        this.fileName = fileName;
        this.sheetName = sheetName;
        this.importedAt = importedAt;
        this.rowCount = rowCount;
        markCreated(createdBy);
    }

    /** 내용 수정 */
    public void update(String fileName, String sheetName, LocalDateTime importedAt, Integer rowCount, String updatedBy) {
        this.fileName = fileName;
        this.sheetName = sheetName;
        this.importedAt = importedAt;
        this.rowCount = rowCount;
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
