package com.company.module.autodrawing.service;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.EntityNotFoundException;
import com.company.core.common.exception.ErrorCode;
import com.company.module.autodrawing.dto.*;
import com.company.module.autodrawing.entity.*;
import com.company.module.autodrawing.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * 자동도면 프로젝트 서비스
 *
 * <ul>
 *   <li>저장: STEP 2 입력값 + 노트/주석만 저장한다. 도면 요소는 저장하지 않는다.</li>
 *   <li>다시 저장하면 기존 자식 행은 소프트 삭제(DELETED_YN='Y')하고 새 행을 넣는다. (물리 삭제 없음)</li>
 *   <li>삭제: 프로젝트와 자식 행 모두 소프트 삭제.</li>
 * </ul>
 */
@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class AutodrawingProjectService {

    private static final String N = "N";
    private static final Pattern UUID_PATTERN = Pattern.compile("^[A-Za-z0-9_\\-]{1,100}$");
    private static final Pattern TEAM_PATTERN = Pattern.compile("^[A-Za-z0-9_\\-]{1,50}$");
    private static final Set<String> ANNOTATION_TYPES = Set.of("datum", "geotolerance", "surfacefinish");

    private final AutodrawingProjectRepository projectRepository;
    private final AutodrawingSectionRepository sectionRepository;
    private final AutodrawingTapRepository tapRepository;
    private final AutodrawingKeywayRepository keywayRepository;
    private final AutodrawingSnapringRepository snapringRepository;
    private final AutodrawingBearingRepository bearingRepository;
    private final AutodrawingThroughHoleRepository throughHoleRepository;
    private final AutodrawingChainGearRepository chainGearRepository;
    private final AutodrawingChainGearBossRepository chainGearBossRepository;
    private final AutodrawingNoteRepository noteRepository;
    private final AutodrawingAnnotationRepository annotationRepository;
    private final AutodrawingChildMapper childMapper;

    // ────────────────────────────── 조회 ──────────────────────────────

    /** 팀별 프로젝트 목록 (삭제 제외, 자식 입력값 포함) */
    public List<ProjectResponse> getList(String teamId) {
        validateTeamId(teamId);
        List<AutodrawingProject> projects =
                projectRepository.findByTeamIdAndDeletedYnOrderByProjectIdDesc(teamId, N);
        if (projects.isEmpty()) {
            return List.of();
        }
        List<Long> ids = projects.stream().map(AutodrawingProject::getProjectId).toList();

        Map<Long, List<SectionDto>> sections = group(sectionRepository.findByProjectIdInAndDeletedYn(ids, N),
                AutodrawingSection::getProjectId, SectionDto::from, Comparator.comparing(SectionDto::getSectionSeq));
        Map<Long, List<TapDto>> taps = group(tapRepository.findByProjectIdInAndDeletedYn(ids, N),
                AutodrawingTap::getProjectId, TapDto::from, Comparator.comparing(t -> "left".equals(t.getSide()) ? 0 : 1));
        Map<Long, List<KeywayDto>> keyways = group(keywayRepository.findByProjectIdInAndDeletedYn(ids, N),
                AutodrawingKeyway::getProjectId, KeywayDto::from, Comparator.comparing(KeywayDto::getKeywaySeq));
        Map<Long, List<SnapringDto>> snaprings = group(snapringRepository.findByProjectIdInAndDeletedYn(ids, N),
                AutodrawingSnapring::getProjectId, SnapringDto::from, Comparator.comparing(SnapringDto::getSnapringSeq));
        Map<Long, List<BearingDto>> bearings = group(bearingRepository.findByProjectIdInAndDeletedYn(ids, N),
                AutodrawingBearing::getProjectId, BearingDto::from, Comparator.comparing(BearingDto::getBearingSeq));
        Map<Long, List<ThroughHoleDto>> holes = group(throughHoleRepository.findByProjectIdInAndDeletedYn(ids, N),
                AutodrawingThroughHole::getProjectId, ThroughHoleDto::from, Comparator.comparing(ThroughHoleDto::getHoleSeq));
        Map<Long, List<NoteDto>> notes = group(noteRepository.findByProjectIdInAndDeletedYn(ids, N),
                AutodrawingNote::getProjectId, NoteDto::from, Comparator.comparing(NoteDto::getLineSeq));
        Map<Long, List<AnnotationDto>> annotations = group(annotationRepository.findByProjectIdInAndDeletedYn(ids, N),
                AutodrawingAnnotation::getProjectId, AnnotationDto::from, Comparator.comparing(AnnotationDto::getAnnotationSeq));
        Map<Long, List<ChainGearDto>> gears = loadChainGears(chainGearRepository.findByProjectIdInAndDeletedYn(ids, N));

        return projects.stream()
                .map(p -> {
                    Long id = p.getProjectId();
                    return ProjectResponse.from(p, new ProjectResponse.ProjectChildren(
                            sections.getOrDefault(id, List.of()),
                            taps.getOrDefault(id, List.of()),
                            keyways.getOrDefault(id, List.of()),
                            snaprings.getOrDefault(id, List.of()),
                            bearings.getOrDefault(id, List.of()),
                            holes.getOrDefault(id, List.of()),
                            gears.getOrDefault(id, List.of()),
                            notes.getOrDefault(id, List.of()),
                            annotations.getOrDefault(id, List.of())));
                })
                .toList();
    }

    /** 단건 조회 */
    public ProjectResponse get(String projectUuid, String teamId) {
        validateUuid(projectUuid);
        validateTeamId(teamId);
        AutodrawingProject project = projectRepository.findByProjectUuidAndDeletedYn(projectUuid, N)
                .orElseThrow(() -> new EntityNotFoundException("자동도면 프로젝트", projectUuid));
        checkTeam(project, teamId);
        return toResponse(project);
    }

    // ────────────────────────────── 저장 ──────────────────────────────

    /**
     * 프로젝트 저장 (없으면 생성, 있으면 덮어쓰기)
     */
    @Transactional
    public ProjectResponse save(String projectUuid, String teamId, ProjectSaveRequest request, Long userId) {
        validateUuid(projectUuid);
        validateTeamId(teamId);
        validateRequest(request);

        AutodrawingProject draft = toProjectEntity(projectUuid, teamId, request, userId);
        Optional<AutodrawingProject> existing = projectRepository.findByProjectUuid(projectUuid);

        AutodrawingProject project;
        if (existing.isPresent()) {
            project = existing.get();
            checkTeam(project, teamId);
            if (project.isDeleted()) {
                project.restore(userId);
            }
            project.overwriteWith(draft, userId);
            softDeleteChildren(project.getProjectId(), userId);
        } else {
            project = projectRepository.save(draft);
        }

        insertChildren(project.getProjectId(), request, userId);
        log.info("[AutoDrawing] 프로젝트 저장: uuid={}, team={}, 구간={}, 키홈={}, 주석={}",
                projectUuid, teamId, request.getSections().size(), request.getKeyways().size(),
                request.getAnnotations().size());
        return toResponse(project);
    }

    // ────────────────────────────── 삭제 ──────────────────────────────

    /** 소프트 삭제 (프로젝트 + 자식) */
    @Transactional
    public void delete(String projectUuid, String teamId, Long userId) {
        validateUuid(projectUuid);
        validateTeamId(teamId);
        AutodrawingProject project = projectRepository.findByProjectUuidAndDeletedYn(projectUuid, N)
                .orElseThrow(() -> new EntityNotFoundException("자동도면 프로젝트", projectUuid));
        checkTeam(project, teamId);
        softDeleteChildren(project.getProjectId(), userId);
        project.delete(userId);
        log.info("[AutoDrawing] 프로젝트 삭제(소프트): uuid={}, user={}", projectUuid, userId);
    }

    // ────────────────────────────── 내부 ──────────────────────────────

    private ProjectResponse toResponse(AutodrawingProject project) {
        Long id = project.getProjectId();
        List<ChainGearDto> gears = loadChainGears(chainGearRepository.findByProjectIdAndDeletedYn(id, N))
                .getOrDefault(id, List.of());
        return ProjectResponse.from(project, new ProjectResponse.ProjectChildren(
                sorted(sectionRepository.findByProjectIdAndDeletedYn(id, N), SectionDto::from,
                        Comparator.comparing(SectionDto::getSectionSeq)),
                sorted(tapRepository.findByProjectIdAndDeletedYn(id, N), TapDto::from,
                        Comparator.comparing(t -> "left".equals(t.getSide()) ? 0 : 1)),
                sorted(keywayRepository.findByProjectIdAndDeletedYn(id, N), KeywayDto::from,
                        Comparator.comparing(KeywayDto::getKeywaySeq)),
                sorted(snapringRepository.findByProjectIdAndDeletedYn(id, N), SnapringDto::from,
                        Comparator.comparing(SnapringDto::getSnapringSeq)),
                sorted(bearingRepository.findByProjectIdAndDeletedYn(id, N), BearingDto::from,
                        Comparator.comparing(BearingDto::getBearingSeq)),
                sorted(throughHoleRepository.findByProjectIdAndDeletedYn(id, N), ThroughHoleDto::from,
                        Comparator.comparing(ThroughHoleDto::getHoleSeq)),
                gears,
                sorted(noteRepository.findByProjectIdAndDeletedYn(id, N), NoteDto::from,
                        Comparator.comparing(NoteDto::getLineSeq)),
                sorted(annotationRepository.findByProjectIdAndDeletedYn(id, N), AnnotationDto::from,
                        Comparator.comparing(AnnotationDto::getAnnotationSeq))));
    }

    /** 체인기어 + 보스 묶음 (projectId → 기어 목록) */
    private Map<Long, List<ChainGearDto>> loadChainGears(List<AutodrawingChainGear> gears) {
        if (gears.isEmpty()) {
            return Map.of();
        }
        List<Long> gearIds = gears.stream().map(AutodrawingChainGear::getChainGearId).toList();
        Map<Long, List<ChainGearBossDto>> bosses = group(
                chainGearBossRepository.findByChainGearIdInAndDeletedYn(gearIds, N),
                AutodrawingChainGearBoss::getChainGearId, ChainGearBossDto::from,
                Comparator.comparing(ChainGearBossDto::getBossSeq));
        return gears.stream()
                .sorted(Comparator.comparing(AutodrawingChainGear::getGearSeq))
                .collect(Collectors.groupingBy(AutodrawingChainGear::getProjectId, LinkedHashMap::new,
                        Collectors.mapping(g -> ChainGearDto.from(g,
                                bosses.getOrDefault(g.getChainGearId(), List.of())), Collectors.toList())));
    }

    private void insertChildren(Long projectId, ProjectSaveRequest r, Long userId) {
        r.getSections().forEach(d -> sectionRepository.save(childMapper.toSection(projectId, d, userId)));
        r.getTaps().forEach(d -> tapRepository.save(childMapper.toTap(projectId, d, userId)));
        r.getKeyways().forEach(d -> keywayRepository.save(childMapper.toKeyway(projectId, d, userId)));
        r.getSnaprings().forEach(d -> snapringRepository.save(childMapper.toSnapring(projectId, d, userId)));
        r.getBearings().forEach(d -> bearingRepository.save(childMapper.toBearing(projectId, d, userId)));
        r.getThroughHoles().forEach(d -> throughHoleRepository.save(childMapper.toThroughHole(projectId, d, userId)));
        r.getChainGears().forEach(d -> {
            AutodrawingChainGear gear = chainGearRepository.save(childMapper.toChainGear(projectId, d, userId));
            if (d.getBosses() != null) {
                d.getBosses().forEach(b -> chainGearBossRepository.save(
                        childMapper.toChainGearBoss(gear.getChainGearId(), b, userId)));
            }
        });
        r.getNotes().forEach(d -> noteRepository.save(childMapper.toNote(projectId, d, userId)));
        r.getAnnotations().forEach(d -> annotationRepository.save(childMapper.toAnnotation(projectId, d, userId)));
    }

    private void softDeleteChildren(Long projectId, Long userId) {
        sectionRepository.findByProjectIdAndDeletedYn(projectId, N).forEach(e -> e.delete(userId));
        tapRepository.findByProjectIdAndDeletedYn(projectId, N).forEach(e -> e.delete(userId));
        keywayRepository.findByProjectIdAndDeletedYn(projectId, N).forEach(e -> e.delete(userId));
        snapringRepository.findByProjectIdAndDeletedYn(projectId, N).forEach(e -> e.delete(userId));
        bearingRepository.findByProjectIdAndDeletedYn(projectId, N).forEach(e -> e.delete(userId));
        throughHoleRepository.findByProjectIdAndDeletedYn(projectId, N).forEach(e -> e.delete(userId));
        List<AutodrawingChainGear> gears = chainGearRepository.findByProjectIdAndDeletedYn(projectId, N);
        if (!gears.isEmpty()) {
            chainGearBossRepository.findByChainGearIdInAndDeletedYn(
                    gears.stream().map(AutodrawingChainGear::getChainGearId).toList(), N)
                    .forEach(e -> e.delete(userId));
            gears.forEach(e -> e.delete(userId));
        }
        noteRepository.findByProjectIdAndDeletedYn(projectId, N).forEach(e -> e.delete(userId));
        annotationRepository.findByProjectIdAndDeletedYn(projectId, N).forEach(e -> e.delete(userId));
    }

    private AutodrawingProject toProjectEntity(String uuid, String teamId, ProjectSaveRequest r, Long userId) {
        return AutodrawingProject.builder()
                .projectUuid(uuid)
                .teamId(teamId)
                .projectName(r.getProjectName().trim())
                .drawingType(defaultIfBlank(r.getDrawingType(), "shaft"))
                .shaftType(defaultIfBlank(r.getShaftType(), "solid"))
                .hollowOuterDiameter(r.getHollowOuterDiameter())
                .hollowBoreDiameter(r.getHollowBoreDiameter())
                .totalLength(r.getTotalLength())
                .partName(r.getPartName())
                .partNo(r.getPartNo())
                .material(r.getMaterial())
                .paperSize(defaultIfBlank(r.getPaperSize(), "A3"))
                .drawingScale(defaultIfBlank(r.getDrawingScale(), "1:1"))
                .projectionMethod(defaultIfBlank(r.getProjectionMethod(), "3각법"))
                .unit(defaultIfBlank(r.getUnit(), "mm"))
                .quantity(r.getQuantity())
                .remarks(r.getRemarks())
                .surfaceFinish(r.getSurfaceFinish())
                .noteFontSize(r.getNoteFontSize())
                .createdBy(userId)
                .build();
    }

    /** 입력값 정합성 검사 (구간 코드 참조, 순번 중복, 주석 종류) */
    private void validateRequest(ProjectSaveRequest r) {
        Set<String> codes = new HashSet<>();
        Set<Integer> seqs = new HashSet<>();
        for (SectionDto s : r.getSections()) {
            if (!codes.add(s.getSectionCode()) || !seqs.add(s.getSectionSeq())) {
                throw new BusinessException(ErrorCode.INVALID_INPUT, "축 구간 코드/순서가 중복되었습니다: " + s.getSectionCode());
            }
        }
        r.getTaps().forEach(t -> {
            requireSection(codes, t.getSectionCode(), "TAP");
            if (!"left".equals(t.getSide()) && !"right".equals(t.getSide())) {
                throw new BusinessException(ErrorCode.INVALID_INPUT, "TAP 위치는 left/right 만 가능합니다.");
            }
        });
        r.getKeyways().forEach(k -> requireSection(codes, k.getSectionCode(), "키홈"));
        r.getSnaprings().forEach(s -> requireSection(codes, s.getSectionCode(), "스냅링"));
        r.getBearings().forEach(b -> requireSection(codes, b.getSectionCode(), "베어링"));
        r.getThroughHoles().forEach(h -> requireSection(codes, h.getSectionCode(), "관통홀"));
        r.getChainGears().forEach(g -> {
            requireSection(codes, g.getSectionCode(), "체인기어");
            if (g.getSectionLeft() != null) requireSection(codes, g.getSectionLeft(), "체인기어 좌측");
            if (g.getSectionRight() != null) requireSection(codes, g.getSectionRight(), "체인기어 우측");
        });
        r.getAnnotations().forEach(a -> {
            if (!ANNOTATION_TYPES.contains(a.getAnnotationType())) {
                throw new BusinessException(ErrorCode.INVALID_INPUT, "지원하지 않는 주석 종류입니다: " + a.getAnnotationType());
            }
        });
    }

    private static void requireSection(Set<String> codes, String code, String label) {
        if (!codes.contains(code)) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, label + "의 구간(" + code + ")이 축 구간에 없습니다.");
        }
    }

    private static void validateUuid(String uuid) {
        if (uuid == null || !UUID_PATTERN.matcher(uuid).matches()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "프로젝트 ID 형식이 올바르지 않습니다.");
        }
    }

    private static void validateTeamId(String teamId) {
        if (teamId == null || !TEAM_PATTERN.matcher(teamId).matches()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "팀 ID 형식이 올바르지 않습니다.");
        }
    }

    private static void checkTeam(AutodrawingProject project, String teamId) {
        if (!project.getTeamId().equals(teamId)) {
            throw new BusinessException(ErrorCode.ACCESS_DENIED, "다른 팀의 프로젝트입니다.");
        }
    }

    private static String defaultIfBlank(String value, String defaultValue) {
        return (value == null || value.isBlank()) ? defaultValue : value;
    }

    private static <E, D> Map<Long, List<D>> group(List<E> rows, Function<E, Long> key,
                                                   Function<E, D> mapper, Comparator<D> order) {
        Map<Long, List<D>> result = new HashMap<>();
        rows.forEach(e -> result.computeIfAbsent(key.apply(e), k -> new ArrayList<>()).add(mapper.apply(e)));
        result.values().forEach(list -> list.sort(order));
        return result;
    }

    private static <E, D> List<D> sorted(List<E> rows, Function<E, D> mapper, Comparator<D> order) {
        return rows.stream().map(mapper).sorted(order).toList();
    }
}
