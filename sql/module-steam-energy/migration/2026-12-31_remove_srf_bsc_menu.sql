-- 2026-12-31 KleanNara SRF Boiler AOT invoice › BSC 메뉴 삭제
--  · 메뉴 1건(STEAM_SRF_BSC)과 그 메뉴의 권한만 지운다. 여러 번 실행해도 안전하다.
--  · 단가 표 steam_srf_invoice_bsc 와 그 값은 그대로 둔다 (인보이스 엑셀 업로드 · 다운로드의 'BSC' 시트가 쓴다).
--  · 새 프로그램에는 화면 파일이 없으므로 프로그램과 함께 실행한다.

DELETE p FROM core_menu_permission p JOIN core_menu m ON m.MENU_ID = p.MENU_ID WHERE m.MENU_CODE = 'STEAM_SRF_BSC';
DELETE r FROM core_role_menu r JOIN core_menu m ON m.MENU_ID = r.MENU_ID WHERE m.MENU_CODE = 'STEAM_SRF_BSC';
DELETE FROM core_menu WHERE MENU_CODE = 'STEAM_SRF_BSC';
