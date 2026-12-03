package com.company.module.autodrawing.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * 자동도면 노트(주기) (autodrawing_note)
 *
 * <p>상태 변경은 생성(Builder)과 소프트 삭제(delete)로만 한다.
 * 프로젝트 저장 시 기존 행은 소프트 삭제하고 새 입력값으로 다시 생성한다.</p>
 */
@Entity
@Table(name = "autodrawing_note")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AutodrawingNote extends AutodrawingBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "NOTE_ID")
    private Long noteId;

    @Column(name = "PROJECT_ID", nullable = false)
    private Long projectId;

    @Column(name = "LINE_SEQ", nullable = false)
    private Integer lineSeq;

    @Column(name = "LINE_TEXT", nullable = false, length = 500)
    private String lineText;

    @Builder
    private AutodrawingNote(Long projectId, Integer lineSeq, String lineText, Long createdBy) {
        this.projectId = projectId;
        this.lineSeq = lineSeq;
        this.lineText = lineText;
        markCreatedBy(createdBy);
    }
}
