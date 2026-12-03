package com.company.module.autodrawing.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

/**
 * 자동도면 프로젝트 저장 요청 (STEP 2 입력값 + 편집기 노트/주석)
 *
 * <p>도면 요소(선/치수/문자)는 받지 않는다. 화면을 열 때 이 입력값으로 다시 생성한다.</p>
 */
@Getter
@Setter
@NoArgsConstructor
public class ProjectSaveRequest {

    @NotBlank(message = "프로젝트 이름은 필수입니다.")
    @Size(max = 200)
    private String projectName;

    @Size(max = 30)
    private String drawingType;

    @Size(max = 20)
    private String shaftType;

    private BigDecimal hollowOuterDiameter;
    private BigDecimal hollowBoreDiameter;
    private BigDecimal totalLength;

    @Size(max = 200)
    private String partName;

    @Size(max = 100)
    private String partNo;

    @Size(max = 100)
    private String material;

    @Size(max = 10)
    private String paperSize;

    @Size(max = 20)
    private String drawingScale;

    @Size(max = 20)
    private String projectionMethod;

    @Size(max = 10)
    private String unit;

    @Size(max = 50)
    private String quantity;

    @Size(max = 500)
    private String remarks;

    @Size(max = 100)
    private String surfaceFinish;

    private BigDecimal noteFontSize;

    @NotEmpty(message = "축 구간은 1개 이상 필요합니다.")
    @Valid
    private List<SectionDto> sections = new ArrayList<>();

    @Valid
    private List<TapDto> taps = new ArrayList<>();

    @Valid
    private List<KeywayDto> keyways = new ArrayList<>();

    @Valid
    private List<SnapringDto> snaprings = new ArrayList<>();

    @Valid
    private List<BearingDto> bearings = new ArrayList<>();

    @Valid
    private List<ThroughHoleDto> throughHoles = new ArrayList<>();

    @Valid
    private List<ChainGearDto> chainGears = new ArrayList<>();

    @Valid
    private List<NoteDto> notes = new ArrayList<>();

    @Valid
    private List<AnnotationDto> annotations = new ArrayList<>();
}
