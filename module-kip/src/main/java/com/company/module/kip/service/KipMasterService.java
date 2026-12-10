package com.company.module.kip.service;

import com.company.module.kip.dto.request.KipMasterEquipmentItem;
import com.company.module.kip.dto.request.KipMasterImportRequest;
import com.company.module.kip.dto.response.KipMasterEquipmentResponse;
import com.company.module.kip.dto.response.KipMasterImportResponse;
import com.company.module.kip.dto.response.KipMasterResponse;
import com.company.module.kip.entity.KipMasterEquipment;
import com.company.module.kip.entity.KipMasterImport;
import com.company.module.kip.repository.KipMasterEquipmentRepository;
import com.company.module.kip.repository.KipMasterImportRepository;
import com.company.module.kip.service.support.KipAssembler;
import com.company.module.kip.service.support.KipYn;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

/** 설비 마스터 ("전체 목록.xlsx" 마스터시트) */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class KipMasterService {

    private final KipMasterImportRepository importRepository;
    private final KipMasterEquipmentRepository equipmentRepository;

    /** 지금 쓰는 마스터의 불러오기 기록. 없으면 null */
    KipMasterImport current() {
        List<KipMasterImport> list = importRepository.findByDeletedYnOrderByMasterImportIdAsc(KipYn.N);
        return list.isEmpty() ? null : list.get(list.size() - 1);
    }

    public long version() {
        KipMasterImport cur = current();
        return cur == null ? 0L : cur.getMasterImportId();
    }

    public KipMasterResponse get() {
        KipMasterImport cur = current();
        if (cur == null) {
            return KipMasterResponse.builder().rows(List.of()).build();
        }
        List<KipMasterEquipmentResponse> rows = equipmentRepository
                .findByMasterImportIdInAndDeletedYnOrderByMasterEquipmentIdAsc(List.of(cur.getMasterImportId()), KipYn.N)
                .stream().map(KipMasterEquipmentResponse::from).toList();
        return KipMasterResponse.builder().source(KipMasterImportResponse.from(cur)).rows(rows).build();
    }

    /** 마스터 전체 교체. 이전 마스터는 지움 표시만 한다. */
    @Transactional
    public KipMasterImportResponse importMaster(KipMasterImportRequest request, String user) {
        LocalDateTime now = LocalDateTime.now();
        List<KipMasterImport> old = importRepository.findByDeletedYnOrderByMasterImportIdAsc(KipYn.N);
        if (!old.isEmpty()) {
            equipmentRepository.softDeleteByMasterImportIdIn(old.stream().map(KipMasterImport::getMasterImportId).toList(), now, user);
            importRepository.findByDeletedYnOrderByMasterImportIdAsc(KipYn.N).forEach(i -> i.delete(user));
        }
        KipMasterImport saved = importRepository.save(KipMasterImport.builder()
                .fileName(request.getFileName())
                .sheetName(request.getSheetName())
                .importedAt(now)
                .rowCount(request.getRows().size())
                .createdBy(user)
                .build());
        List<KipMasterEquipment> rows = new ArrayList<>(request.getRows().size());
        for (KipMasterEquipmentItem item : request.getRows()) {
            rows.add(KipAssembler.toKipMasterEquipment(item, saved.getMasterImportId(), user));
        }
        equipmentRepository.saveAll(rows);
        return KipMasterImportResponse.from(saved);
    }
}
