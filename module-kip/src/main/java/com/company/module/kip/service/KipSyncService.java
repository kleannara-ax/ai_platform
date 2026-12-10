package com.company.module.kip.service;

import com.company.module.kip.dto.response.KipSyncResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;

/** 화면이 몇 초마다 물어보는 "바뀐 것이 있는지" */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class KipSyncService {

    private final KipMasterService masterService;
    private final KipFlowsheetService flowsheetService;
    private final KipChangeService changeService;

    public KipSyncResponse getSync(String loginId, Set<String> roles) {
        boolean admin = roles.contains("ROLE_ADMIN");
        boolean manager = roles.contains("ROLE_MANAGER");
        boolean user = roles.contains("ROLE_USER");
        return KipSyncResponse.builder()
                .masterVersion(masterService.version())
                .flowsheetVersion(flowsheetService.version())
                .designVersion(changeService.designVersion())
                .requests(changeService.stamps())
                .loginId(loginId)
                .canWrite(admin || manager || user)
                .canImport(admin || manager)
                .canDelete(admin)
                .build();
    }
}
