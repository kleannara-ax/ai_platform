package com.company.module.kip.service;

import com.company.core.common.exception.BusinessException;
import com.company.core.common.exception.EntityNotFoundException;
import com.company.core.common.exception.ErrorCode;
import com.company.module.kip.dto.request.KipFlowsheetFileCreateRequest;
import com.company.module.kip.dto.request.KipSheetBlockSaveRequest;
import com.company.module.kip.dto.request.KipSheetFlowOtherItem;
import com.company.module.kip.dto.request.KipSheetFlowSaveRequest;
import com.company.module.kip.dto.request.KipSheetSaveRequest;
import com.company.module.kip.dto.response.KipFlowsheetDataResponse;
import com.company.module.kip.dto.response.KipFlowsheetFileResponse;
import com.company.module.kip.dto.response.KipFlowsheetSheetResponse;
import com.company.module.kip.dto.response.KipSheetBlockLineResponse;
import com.company.module.kip.dto.response.KipSheetBlockPermitResponse;
import com.company.module.kip.dto.response.KipSheetBlockResponse;
import com.company.module.kip.dto.response.KipSheetDashedResponse;
import com.company.module.kip.dto.response.KipSheetFlowOtherResponse;
import com.company.module.kip.dto.response.KipSheetFlowResponse;
import com.company.module.kip.dto.response.KipSheetLayoutResponse;
import com.company.module.kip.dto.response.KipSheetRowResponse;
import com.company.module.kip.entity.KipFlowsheetFile;
import com.company.module.kip.entity.KipFlowsheetSheet;
import com.company.module.kip.entity.KipSheetBlock;
import com.company.module.kip.entity.KipSheetBlockLine;
import com.company.module.kip.entity.KipSheetBlockPermit;
import com.company.module.kip.entity.KipSheetCellRun;
import com.company.module.kip.entity.KipSheetCol;
import com.company.module.kip.entity.KipSheetConnector;
import com.company.module.kip.entity.KipSheetFlow;
import com.company.module.kip.entity.KipSheetFlowOther;
import com.company.module.kip.entity.KipSheetRefBox;
import com.company.module.kip.entity.KipSheetRow;
import com.company.module.kip.entity.KipSheetStyle;
import com.company.module.kip.entity.KipSheetText;
import com.company.module.kip.repository.KipFlowsheetFileRepository;
import com.company.module.kip.repository.KipFlowsheetSheetRepository;
import com.company.module.kip.repository.KipSheetBlockLineRepository;
import com.company.module.kip.repository.KipSheetBlockPermitRepository;
import com.company.module.kip.repository.KipSheetBlockRepository;
import com.company.module.kip.repository.KipSheetCellRunRepository;
import com.company.module.kip.repository.KipSheetColRepository;
import com.company.module.kip.repository.KipSheetConnectorRepository;
import com.company.module.kip.repository.KipSheetDashedRepository;
import com.company.module.kip.repository.KipSheetFlowOtherRepository;
import com.company.module.kip.repository.KipSheetFlowRepository;
import com.company.module.kip.repository.KipSheetRefBoxRepository;
import com.company.module.kip.repository.KipSheetRowRepository;
import com.company.module.kip.repository.KipSheetStyleRepository;
import com.company.module.kip.repository.KipSheetTextRepository;
import com.company.module.kip.service.support.KipAssembler;
import com.company.module.kip.service.support.KipYn;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * 공정도 원본 (통합공정도 엑셀에서 읽은 설비 블록·유량 문구·시트 배치).
 *
 * <p>엑셀 해석은 화면(브라우저)이 한다. 올리는 순서는
 * ① 파일 등록 → ② 시트별 해석 결과 저장 → ③ 원본 엑셀을 조각으로 나눠 올리기 이며,
 * ③의 마지막 조각이 오면 파일이 "완성"되고 같은 이름의 이전 파일은 지움 표시된다.
 * 완성 전 파일(STORED_NAME 이 빈 값)은 조회에 나오지 않는다.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class KipFlowsheetService {

    private static final int IN_SIZE = 500;

    private final KipFlowsheetFileRepository fileRepository;
    private final KipFlowsheetSheetRepository sheetRepository;
    private final KipSheetBlockRepository blockRepository;
    private final KipSheetBlockLineRepository blockLineRepository;
    private final KipSheetBlockPermitRepository blockPermitRepository;
    private final KipSheetFlowRepository flowRepository;
    private final KipSheetFlowOtherRepository flowOtherRepository;
    private final KipSheetDashedRepository dashedRepository;
    private final KipSheetColRepository colRepository;
    private final KipSheetRowRepository rowRepository;
    private final KipSheetStyleRepository styleRepository;
    private final KipSheetCellRunRepository cellRunRepository;
    private final KipSheetTextRepository textRepository;
    private final KipSheetConnectorRepository connectorRepository;
    private final KipSheetRefBoxRepository refBoxRepository;

    /** 원본 엑셀 보관 폴더. 플랫폼 app 설정의 kip.upload-dir 로 바꿀 수 있다. */
    @Value("${kip.upload-dir:${user.home}/kip-uploads}")
    private String uploadDir;

    /* ---------- 조회 ---------- */

    private List<KipFlowsheetFile> completedFiles() {
        return fileRepository.findByDeletedYnOrderByFileIdAsc(KipYn.N).stream()
                .filter(f -> !f.getStoredName().isEmpty()).toList();
    }

    public String version() {
        List<KipFlowsheetFile> files = completedFiles();
        return files.size() + ":" + (files.isEmpty() ? 0 : files.get(files.size() - 1).getFileId());
    }

    public KipFlowsheetDataResponse getData() {
        List<KipFlowsheetFile> files = completedFiles();
        List<Long> fileIds = files.stream().map(KipFlowsheetFile::getFileId).toList();
        List<KipFlowsheetSheet> sheets = fileIds.isEmpty() ? List.of()
                : sheetRepository.findByFileIdInAndDeletedYnOrderBySheetIdAsc(fileIds, KipYn.N);
        List<Long> sheetIds = sheets.stream().map(KipFlowsheetSheet::getSheetId).toList();
        List<KipSheetBlock> blocks = sheetIds.isEmpty() ? List.of()
                : blockRepository.findBySheetIdInAndDeletedYnOrderByBlockIdAsc(sheetIds, KipYn.N);
        List<KipSheetFlow> flows = sheetIds.isEmpty() ? List.of()
                : flowRepository.findBySheetIdInAndDeletedYnOrderByFlowIdAsc(sheetIds, KipYn.N);
        Set<Long> blockIds = blocks.stream().map(KipSheetBlock::getBlockId).collect(Collectors.toSet());
        Set<Long> flowIds = flows.stream().map(KipSheetFlow::getFlowId).collect(Collectors.toSet());
        return KipFlowsheetDataResponse.builder()
                .flowsheetVersion(version())
                .files(files.stream().map(KipFlowsheetFileResponse::from).toList())
                .sheets(sheets.stream().map(KipFlowsheetSheetResponse::from).toList())
                .blocks(blocks.stream().map(KipSheetBlockResponse::from).toList())
                .blockLines(blockLineRepository.findByDeletedYnOrderByBlockLineIdAsc(KipYn.N).stream()
                        .filter(l -> blockIds.contains(l.getBlockId())).map(KipSheetBlockLineResponse::from).toList())
                .blockPermits(blockPermitRepository.findByDeletedYnOrderByBlockPermitIdAsc(KipYn.N).stream()
                        .filter(p -> blockIds.contains(p.getBlockId())).map(KipSheetBlockPermitResponse::from).toList())
                .flows(flows.stream().map(KipSheetFlowResponse::from).toList())
                .flowOthers(flowOtherRepository.findByDeletedYnOrderByFlowOtherIdAsc(KipYn.N).stream()
                        .filter(o -> flowIds.contains(o.getFlowId())).map(KipSheetFlowOtherResponse::from).toList())
                .dashed(sheetIds.isEmpty() ? List.of()
                        : dashedRepository.findBySheetIdInAndDeletedYnOrderByDashedIdAsc(sheetIds, KipYn.N).stream()
                        .map(KipSheetDashedResponse::from).toList())
                .hiddenRows(sheetIds.isEmpty() ? List.of()
                        : rowRepository.findBySheetIdInAndHeightPxAndDeletedYnOrderBySheetRowIdAsc(sheetIds, 0, KipYn.N).stream()
                        .map(KipSheetRowResponse::from).toList())
                .build();
    }

    /** 파일 한 개에 든 시트들의 배치 */
    public List<KipSheetLayoutResponse> getLayouts(Long fileId) {
        KipFlowsheetFile file = liveFile(fileId);
        List<Long> sheetIds = sheetRepository.findByFileIdInAndDeletedYnOrderBySheetIdAsc(List.of(file.getFileId()), KipYn.N).stream()
                .filter(s -> KipYn.N.equals(s.getHiddenYn())).map(KipFlowsheetSheet::getSheetId).toList();
        if (sheetIds.isEmpty()) {
            return List.of();
        }
        Map<Long, List<KipSheetCol>> cols = group(colRepository.findBySheetIdInAndDeletedYnOrderBySheetColIdAsc(sheetIds, KipYn.N), KipSheetCol::getSheetId);
        Map<Long, List<KipSheetRow>> rows = group(rowRepository.findBySheetIdInAndDeletedYnOrderBySheetRowIdAsc(sheetIds, KipYn.N), KipSheetRow::getSheetId);
        Map<Long, List<KipSheetStyle>> styles = group(styleRepository.findBySheetIdInAndDeletedYnOrderBySheetStyleIdAsc(sheetIds, KipYn.N), KipSheetStyle::getSheetId);
        Map<Long, List<KipSheetCellRun>> runs = group(cellRunRepository.findBySheetIdInAndDeletedYnOrderByCellRunIdAsc(sheetIds, KipYn.N), KipSheetCellRun::getSheetId);
        Map<Long, List<KipSheetText>> texts = group(textRepository.findBySheetIdInAndDeletedYnOrderBySheetTextIdAsc(sheetIds, KipYn.N), KipSheetText::getSheetId);
        Map<Long, List<KipSheetConnector>> connectors = group(connectorRepository.findBySheetIdInAndDeletedYnOrderByConnectorIdAsc(sheetIds, KipYn.N), KipSheetConnector::getSheetId);
        Map<Long, List<KipSheetRefBox>> refBoxes = group(refBoxRepository.findBySheetIdInAndDeletedYnOrderByRefBoxIdAsc(sheetIds, KipYn.N), KipSheetRefBox::getSheetId);
        List<KipSheetLayoutResponse> out = new ArrayList<>();
        for (Long id : sheetIds) {
            out.add(KipSheetLayoutResponse.of(id, cols.getOrDefault(id, List.of()), rows.getOrDefault(id, List.of()),
                    styles.getOrDefault(id, List.of()), runs.getOrDefault(id, List.of()), texts.getOrDefault(id, List.of()),
                    connectors.getOrDefault(id, List.of()), refBoxes.getOrDefault(id, List.of())));
        }
        return out;
    }

    private static <T> Map<Long, List<T>> group(List<T> list, Function<T, Long> key) {
        return list.stream().collect(Collectors.groupingBy(key));
    }

    private KipFlowsheetFile liveFile(Long fileId) {
        return fileRepository.findById(fileId)
                .filter(f -> KipYn.N.equals(f.getDeletedYn()))
                .orElseThrow(() -> new EntityNotFoundException("공정도 엑셀 파일", fileId));
    }

    /* ---------- 올리기 ---------- */

    /** ① 파일 등록. 아직 완성 전이라 조회에는 나오지 않는다. */
    @Transactional
    public KipFlowsheetFileResponse createFile(KipFlowsheetFileCreateRequest request, String user) {
        KipFlowsheetFile file = fileRepository.save(KipFlowsheetFile.builder()
                .fileName(request.getFileName())
                .storedName("")
                .fileSize(0L)
                .importedAt(LocalDateTime.now())
                .sortNo(0)
                .createdBy(user)
                .build());
        int sortNo = 1000;
        List<KipFlowsheetSheet> hidden = new ArrayList<>();
        for (String name : request.getHiddenSheets() == null ? List.<String>of() : request.getHiddenSheets()) {
            hidden.add(KipFlowsheetSheet.builder().fileId(file.getFileId()).sheetName(name).sortNo(sortNo++).hiddenYn(KipYn.Y).createdBy(user).build());
        }
        sheetRepository.saveAll(hidden);
        return KipFlowsheetFileResponse.from(file);
    }

    /** ② 시트 한 장의 해석 결과와 배치 저장 */
    @Transactional
    public KipFlowsheetSheetResponse saveSheet(Long fileId, KipSheetSaveRequest request, String user) {
        KipFlowsheetFile file = liveFile(fileId);
        if (!file.getStoredName().isEmpty()) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "이미 올리기가 끝난 파일입니다. 엑셀을 다시 불러와 주세요.");
        }
        KipFlowsheetSheet sheet = sheetRepository.save(KipAssembler.toKipFlowsheetSheet(request, fileId, user));
        Long sheetId = sheet.getSheetId();

        for (KipSheetBlockSaveRequest b : orEmpty(request.getBlocks())) {
            KipSheetBlock block = blockRepository.save(KipAssembler.toKipSheetBlock(b, sheetId, user));
            List<KipSheetBlockLine> lines = new ArrayList<>();
            int no = 1;
            for (String text : orEmpty(b.getLines())) {
                lines.add(KipSheetBlockLine.builder().blockId(block.getBlockId()).lineNo(no++).lineText(text == null ? "" : text).createdBy(user).build());
            }
            blockLineRepository.saveAll(lines);
            List<KipSheetBlockPermit> permits = new ArrayList<>();
            int seq = 1;
            for (String permitNo : orEmpty(b.getPermits())) {
                permits.add(KipSheetBlockPermit.builder().blockId(block.getBlockId()).seqNo(seq++).permitNo(permitNo).createdBy(user).build());
            }
            blockPermitRepository.saveAll(permits);
        }
        for (KipSheetFlowSaveRequest f : orEmpty(request.getFlows())) {
            KipSheetFlow flow = flowRepository.save(KipAssembler.toKipSheetFlow(f, sheetId, user));
            List<KipSheetFlowOther> others = new ArrayList<>();
            for (KipSheetFlowOtherItem o : orEmpty(f.getOthers())) {
                others.add(KipAssembler.toKipSheetFlowOther(o, flow.getFlowId(), user));
            }
            flowOtherRepository.saveAll(others);
        }
        dashedRepository.saveAll(orEmpty(request.getDashed()).stream().map(x -> KipAssembler.toKipSheetDashed(x, sheetId, user)).toList());
        colRepository.saveAll(orEmpty(request.getCols()).stream().map(x -> KipAssembler.toKipSheetCol(x, sheetId, user)).toList());
        rowRepository.saveAll(orEmpty(request.getRows()).stream().map(x -> KipAssembler.toKipSheetRow(x, sheetId, user)).toList());
        styleRepository.saveAll(orEmpty(request.getStyles()).stream().map(x -> KipAssembler.toKipSheetStyle(x, sheetId, user)).toList());
        cellRunRepository.saveAll(orEmpty(request.getCellRuns()).stream().map(x -> KipAssembler.toKipSheetCellRun(x, sheetId, user)).toList());
        textRepository.saveAll(orEmpty(request.getTexts()).stream().map(x -> KipAssembler.toKipSheetText(x, sheetId, user)).toList());
        connectorRepository.saveAll(orEmpty(request.getConnectors()).stream().map(x -> KipAssembler.toKipSheetConnector(x, sheetId, user)).toList());
        refBoxRepository.saveAll(orEmpty(request.getRefBoxes()).stream().map(x -> KipAssembler.toKipSheetRefBox(x, sheetId, user)).toList());
        return KipFlowsheetSheetResponse.from(sheet);
    }

    private static <T> List<T> orEmpty(List<T> list) {
        return list == null ? List.of() : list;
    }

    /**
     * ③ 원본 엑셀 조각 올리기. 조각은 0번부터 순서대로 보낸다.
     * 마지막 조각이 오면 파일을 완성하고, 같은 이름의 이전 파일(과 그 시트 데이터)을 지움 표시한다.
     */
    @Transactional
    public KipFlowsheetFileResponse appendOriginalChunk(Long fileId, int index, int total, byte[] chunk, String user) {
        KipFlowsheetFile file = liveFile(fileId);
        if (!file.getStoredName().isEmpty() || index < 0 || total < 1 || index >= total) {
            throw new BusinessException(ErrorCode.INVALID_INPUT, "원본 파일 조각의 순서가 맞지 않습니다. 엑셀을 다시 불러와 주세요.");
        }
        String storedName = "kip-flowsheet-" + fileId + ".xlsx";
        Path dir = Paths.get(uploadDir);
        Path part = dir.resolve(storedName + ".part");
        long size;
        try {
            Files.createDirectories(dir);
            if (index > 0 && !Files.exists(part)) {
                throw new BusinessException(ErrorCode.INVALID_INPUT, "원본 파일 조각의 순서가 맞지 않습니다. 엑셀을 다시 불러와 주세요.");
            }
            try (OutputStream out = index == 0
                    ? Files.newOutputStream(part, StandardOpenOption.CREATE, StandardOpenOption.TRUNCATE_EXISTING)
                    : Files.newOutputStream(part, StandardOpenOption.APPEND)) {
                out.write(chunk);
            }
            if (index < total - 1) {
                return KipFlowsheetFileResponse.from(file);
            }
            Files.move(part, dir.resolve(storedName), StandardCopyOption.REPLACE_EXISTING);
            size = Files.size(dir.resolve(storedName));
        } catch (IOException e) {
            throw new BusinessException(ErrorCode.INTERNAL_SERVER_ERROR, "원본 엑셀 파일을 서버에 저장하지 못했습니다.");
        }
        List<Long> oldIds = fileRepository.findByFileNameAndDeletedYn(file.getFileName(), KipYn.N).stream()
                .map(KipFlowsheetFile::getFileId).filter(id -> !id.equals(fileId)).toList();
        softDeleteFiles(oldIds, user);
        file = liveFile(fileId);
        file.update(file.getFileName(), storedName, size, LocalDateTime.now(), file.getSortNo(), user);
        return KipFlowsheetFileResponse.from(file);
    }

    private void softDeleteFiles(List<Long> fileIds, String user) {
        if (fileIds.isEmpty()) {
            return;
        }
        LocalDateTime now = LocalDateTime.now();
        List<Long> sheetIds = sheetRepository.findByFileIdInAndDeletedYnOrderBySheetIdAsc(fileIds, KipYn.N).stream()
                .map(KipFlowsheetSheet::getSheetId).toList();
        if (!sheetIds.isEmpty()) {
            List<Long> blockIds = blockRepository.findBySheetIdInAndDeletedYnOrderByBlockIdAsc(sheetIds, KipYn.N).stream().map(KipSheetBlock::getBlockId).toList();
            List<Long> flowIds = flowRepository.findBySheetIdInAndDeletedYnOrderByFlowIdAsc(sheetIds, KipYn.N).stream().map(KipSheetFlow::getFlowId).toList();
            for (List<Long> ids : parts(blockIds)) {
                blockLineRepository.softDeleteByBlockIdIn(ids, now, user);
                blockPermitRepository.softDeleteByBlockIdIn(ids, now, user);
            }
            for (List<Long> ids : parts(flowIds)) {
                flowOtherRepository.softDeleteByFlowIdIn(ids, now, user);
            }
            blockRepository.softDeleteBySheetIdIn(sheetIds, now, user);
            flowRepository.softDeleteBySheetIdIn(sheetIds, now, user);
            dashedRepository.softDeleteBySheetIdIn(sheetIds, now, user);
            colRepository.softDeleteBySheetIdIn(sheetIds, now, user);
            rowRepository.softDeleteBySheetIdIn(sheetIds, now, user);
            styleRepository.softDeleteBySheetIdIn(sheetIds, now, user);
            cellRunRepository.softDeleteBySheetIdIn(sheetIds, now, user);
            textRepository.softDeleteBySheetIdIn(sheetIds, now, user);
            connectorRepository.softDeleteBySheetIdIn(sheetIds, now, user);
            refBoxRepository.softDeleteBySheetIdIn(sheetIds, now, user);
            sheetRepository.softDeleteByFileIdIn(fileIds, now, user);
        }
        fileRepository.findAllById(fileIds).forEach(f -> f.delete(user));
    }

    private static List<List<Long>> parts(Collection<Long> ids) {
        List<Long> all = new ArrayList<>(new HashSet<>(ids));
        List<List<Long>> out = new ArrayList<>();
        for (int i = 0; i < all.size(); i += IN_SIZE) {
            out.add(all.subList(i, Math.min(i + IN_SIZE, all.size())));
        }
        return out;
    }

    /* ---------- 원본 엑셀 내려받기 ---------- */

    public String originalFileName(Long fileId) {
        return liveFile(fileId).getFileName();
    }

    public Resource loadOriginal(Long fileId) {
        KipFlowsheetFile file = liveFile(fileId);
        if (file.getStoredName().isEmpty()) {
            throw new EntityNotFoundException("공정도 원본 엑셀", fileId);
        }
        Path path = Paths.get(uploadDir).resolve(file.getStoredName());
        if (!Files.isReadable(path)) {
            throw new EntityNotFoundException("공정도 원본 엑셀", fileId);
        }
        return new FileSystemResource(path);
    }
}
