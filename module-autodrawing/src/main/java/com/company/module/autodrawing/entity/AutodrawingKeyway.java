package com.company.module.autodrawing.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

/**
 * 자동도면 키홈 (autodrawing_keyway)
 *
 * <p>상태 변경은 생성(Builder)과 소프트 삭제(delete)로만 한다.
 * 프로젝트 저장 시 기존 행은 소프트 삭제하고 새 입력값으로 다시 생성한다.</p>
 */
@Entity
@Table(name = "autodrawing_keyway")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AutodrawingKeyway extends AutodrawingBaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "KEYWAY_ID")
    private Long keywayId;

    @Column(name = "PROJECT_ID", nullable = false)
    private Long projectId;

    @Column(name = "KEYWAY_SEQ", nullable = false)
    private Integer keywaySeq;

    @Column(name = "SECTION_CODE", nullable = false, length = 10)
    private String sectionCode;

    @Column(name = "KEYWAY_LENGTH", nullable = false, precision = 10, scale = 2)
    private BigDecimal keywayLength;

    @Column(name = "LEFT_OFFSET", precision = 10, scale = 2)
    private BigDecimal leftOffset;

    @Column(name = "RIGHT_OFFSET", precision = 10, scale = 2)
    private BigDecimal rightOffset;

    @Column(name = "KEY_WIDTH", nullable = false, precision = 10, scale = 2)
    private BigDecimal keyWidth;

    @Column(name = "KEYWAY_DEPTH", nullable = false, precision = 10, scale = 2)
    private BigDecimal keywayDepth;

    @Column(name = "DIRECTION", nullable = false, length = 10)
    private String direction;

    @Column(name = "SHAPE", nullable = false, length = 20)
    private String shape;

    @Builder
    private AutodrawingKeyway(Long projectId, Integer keywaySeq, String sectionCode, BigDecimal keywayLength, BigDecimal leftOffset, BigDecimal rightOffset, BigDecimal keyWidth, BigDecimal keywayDepth, String direction, String shape, Long createdBy) {
        this.projectId = projectId;
        this.keywaySeq = keywaySeq;
        this.sectionCode = sectionCode;
        this.keywayLength = keywayLength;
        this.leftOffset = leftOffset;
        this.rightOffset = rightOffset;
        this.keyWidth = keyWidth;
        this.keywayDepth = keywayDepth;
        this.direction = direction;
        this.shape = shape;
        markCreatedBy(createdBy);
    }
}
