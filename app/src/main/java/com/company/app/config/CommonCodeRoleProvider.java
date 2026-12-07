package com.company.app.config;

import com.company.core.permission.support.RoleProvider;
import com.company.module.code.entity.CodeDetail;
import com.company.module.code.entity.CodeGroup;
import com.company.module.code.repository.CodeDetailRepository;
import com.company.module.code.repository.CodeGroupRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

/**
 * 공통코드(ROLE 그룹) 기반 RoleProvider 구현체.
 * 공통코드 관리 화면에서 역할을 추가/수정하면 자동 반영된다.
 * 로그인 ID 명단 그룹(KIMS 서울 등)도 접근 권한 표의 열로 함께 제공한다.
 */
@Component
@RequiredArgsConstructor
public class CommonCodeRoleProvider implements RoleProvider {

    /**
     * 로그인 ID 명단(공통코드 그룹)을 역할처럼 쓰는 그룹. 그룹 코드가 곧 역할 코드이고, 그룹 이름이 접근 권한 표의 열 이름이 된다.
     * 명단(코드 = 로그인 ID)에 등록된 사용자는 이 열에 체크한 메뉴를 본다.
     */
    private static final List<String> CODE_MEMBER_GROUPS = List.of("KIMS_PERM_SEOUL");

    private final CodeDetailRepository codeDetailRepo;
    private final CodeGroupRepository codeGroupRepo;

    @Override
    public List<String> getActiveRoles() {
        List<String> roles = codeDetailRepo
                .findByGroup_GroupCodeAndIsActiveTrueOrderBySortOrderAsc("ROLE")
                .stream()
                .map(CodeDetail::getCode)
                .collect(Collectors.toCollection(ArrayList::new));
        activeCodeMemberGroups().forEach(g -> roles.add(g.getGroupCode()));
        return roles;
    }

    @Override
    public Map<String, String> getRoleNameMap() {
        Map<String, String> names = codeDetailRepo
                .findByGroup_GroupCodeAndIsActiveTrueOrderBySortOrderAsc("ROLE")
                .stream()
                .collect(Collectors.toMap(
                        CodeDetail::getCode,
                        CodeDetail::getCodeName,
                        (a, b) -> a,
                        LinkedHashMap::new));
        activeCodeMemberGroups().forEach(g -> names.putIfAbsent(g.getGroupCode(), g.getGroupName()));
        return names;
    }

    @Override
    public List<String> getCodeMemberRoles(String loginId) {
        if (loginId == null || loginId.isBlank()) return List.of();
        String id = loginId.trim().toLowerCase(Locale.ROOT);
        return activeCodeMemberGroups().stream()
                .map(CodeGroup::getGroupCode)
                .filter(group -> codeDetailRepo.findByGroup_GroupCodeAndIsActiveTrueOrderBySortOrderAsc(group).stream()
                        .anyMatch(d -> d.getCode() != null && d.getCode().trim().toLowerCase(Locale.ROOT).equals(id)))
                .collect(Collectors.toList());
    }

    @Override
    public List<String> getCodeMemberRoleCodes() {
        return CODE_MEMBER_GROUPS;
    }

    private List<CodeGroup> activeCodeMemberGroups() {
        return CODE_MEMBER_GROUPS.stream()
                .map(codeGroupRepo::findByGroupCode)
                .flatMap(Optional::stream)
                .filter(g -> Boolean.TRUE.equals(g.getIsActive()))
                .collect(Collectors.toList());
    }
}
