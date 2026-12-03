#!/usr/bin/env node
/* ============================================================
   기존(JSON 한 칸 저장) 프로젝트 → 새 테이블 구조 이전 SQL 생성기

   사용법:
     node sql/module-autodrawing/legacy/generate_migration_sql.js \
          sql/module-autodrawing/legacy/projects_legacy_20260529.json \
          > sql/module-autodrawing/03_migrate_legacy_projects.sql

   - 변환은 화면과 같은 코드(project-mapper.js docToSaveRequest)를 사용한다.
     → 이전된 데이터 = 화면에서 같은 도면을 저장했을 때와 동일
   - 생성된 SQL 은 재실행 안전 (INSERT IGNORE / NOT EXISTS), DROP/DELETE 없음
   ============================================================ */
const fs = require('fs');
const path = require('path');
const ProjectMapper = require(path.join(__dirname,
  '../../../module-autodrawing/src/main/resources/static/autodrawing/js/project-mapper.js'));

const src = process.argv[2];
if (!src) { console.error('usage: generate_migration_sql.js <projects.json>'); process.exit(1); }
const projects = JSON.parse(fs.readFileSync(src, 'utf8'));
const TEAM_ID = process.env.TEAM_ID || 'default';

function q(v) {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'boolean') return v ? "'Y'" : "'N'";
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
  return "'" + String(v).replace(/\\/g, '\\\\').replace(/'/g, "''") + "'";
}
const yn = v => (v ? "'Y'" : "'N'");
// ISO(UTC) → Asia/Seoul DATETIME 문자열
function kst(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return 'NOW()';
  const k = new Date(d.getTime() + 9 * 3600 * 1000);
  return q(k.toISOString().slice(0, 19).replace('T', ' '));
}

// UNION ALL 파생 테이블: 첫 행에 별칭(c1..cN)을 붙여 같은 값(예: 0, 0)이 있어도 컬럼명이 겹치지 않게 한다
function unionRows(rowsValues) {
  return rowsValues.map((vals, i) => 'SELECT ' + (i === 0 ? vals.map((v, j) => `${v} AS c${j + 1}`) : vals).join(', '))
    .join('\n    UNION ALL ');
}

const out = [];
const P = s => out.push(s);
P('-- ============================================================');
P('--  module-autodrawing : 기존 프로젝트 이전 (JSON 한 칸 저장 → 테이블 구조)');
P(`--  원본 파일: sql/module-autodrawing/legacy/${path.basename(src)} (${projects.length}개)`);
P('--  생성기  : sql/module-autodrawing/legacy/generate_migration_sql.js');
P('--');
P('--  - 재실행 안전: 프로젝트는 INSERT IGNORE(UUID 고유키), 자식 행은 해당 프로젝트에');
P('--    행이 하나도 없을 때만 넣는다 (NOT EXISTS). DROP/TRUNCATE/DELETE 없음.');
P('--  - 도면 요소(선/치수)는 이전하지 않는다. 화면에서 열 때 입력값으로 다시 생성한다.');
P('--  - 되돌리기: sql/module-autodrawing/README.md "이전 되돌리기" 참고 (이전한 프로젝트만 소프트 삭제)');
P('-- ============================================================');
P('');
P('SET NAMES utf8mb4;');
P('START TRANSACTION;');
P('');

let counts = { projects: 0, sections: 0, taps: 0, keyways: 0, snaprings: 0, bearings: 0, throughHoles: 0, chainGears: 0, bosses: 0, notes: 0, annotations: 0 };

projects.forEach((p, idx) => {
  const r = ProjectMapper.docToSaveRequest(p.document, p.name, 'shaft');
  const uuid = q(p.id);
  const pid = `(SELECT PROJECT_ID FROM autodrawing_project WHERE PROJECT_UUID = ${uuid})`;
  const created = kst(p.createdAt), updated = kst(p.updatedAt || p.createdAt);
  counts.projects++;

  P(`-- [${idx + 1}/${projects.length}] ${p.name.replace(/\n/g, ' ')} (${p.id})`);
  P('INSERT IGNORE INTO autodrawing_project (PROJECT_UUID, TEAM_ID, PROJECT_NAME, DRAWING_TYPE, SHAFT_TYPE,');
  P('    HOLLOW_OUTER_DIAMETER, HOLLOW_BORE_DIAMETER, TOTAL_LENGTH, PART_NAME, PART_NO, MATERIAL, PAPER_SIZE,');
  P('    DRAWING_SCALE, PROJECTION_METHOD, UNIT, QUANTITY, REMARKS, SURFACE_FINISH, NOTE_FONT_SIZE,');
  P('    LEGACY_MIGRATED_YN, CREATED_AT, UPDATED_AT, DELETED_YN)');
  P(`VALUES (${uuid}, ${q(TEAM_ID)}, ${q(r.projectName)}, ${q(r.drawingType)}, ${q(r.shaftType)},`);
  P(`    ${q(r.hollowOuterDiameter)}, ${q(r.hollowBoreDiameter)}, ${q(r.totalLength)}, ${q(r.partName)}, ${q(r.partNo)}, ${q(r.material)}, ${q(r.paperSize)},`);
  P(`    ${q(r.drawingScale)}, ${q(r.projectionMethod)}, ${q(r.unit)}, ${q(r.quantity)}, ${q(r.remarks)}, ${q(r.surfaceFinish)}, ${q(r.noteFontSize)},`);
  P(`    'Y', ${created}, ${updated}, 'N');`);

  // 자식 테이블: 같은 프로젝트에 행이 없을 때만 넣는다
  function child(table, cols, rows, rowVals) {
    if (!rows.length) return;
    const selects = unionRows(rows.map(rowVals));
    P(`INSERT INTO ${table} (PROJECT_ID, ${cols}, CREATED_AT, UPDATED_AT, DELETED_YN)`);
    P(`SELECT p.PROJECT_ID, x.*, ${created}, ${updated}, 'N' FROM autodrawing_project p`);
    P(`  JOIN (${selects}) x`);
    P(`  WHERE p.PROJECT_UUID = ${uuid}`);
    P(`    AND NOT EXISTS (SELECT 1 FROM ${table} c WHERE c.PROJECT_ID = p.PROJECT_ID);`);
  }
  child('autodrawing_section',
    'SECTION_SEQ, SECTION_CODE, SECTION_LENGTH, DIAMETER, DIAMETER_END, PROFILE, CHAMFER_LEFT, CHAMFER_RIGHT, DIAMETER_CONF, LENGTH_CONF',
    r.sections, s => [s.sectionSeq, q(s.sectionCode), q(s.sectionLength), q(s.diameter), q(s.diameterEnd), q(s.profile), q(s.chamferLeft), q(s.chamferRight), q(s.diameterConf), q(s.lengthConf)]);
  child('autodrawing_tap',
    'SIDE, SECTION_CODE, THREAD_TYPE, THREAD_DESIGNATION, THREAD_PITCH, TAP_DEPTH, COUNTERBORE_YN, COUNTERBORE_DIAMETER, COUNTERBORE_DEPTH',
    r.taps, t => [q(t.side), q(t.sectionCode), q(t.threadType), q(t.threadDesignation), q(t.threadPitch), q(t.tapDepth), yn(t.counterbore), q(t.counterboreDiameter), q(t.counterboreDepth)]);
  child('autodrawing_keyway',
    'KEYWAY_SEQ, SECTION_CODE, KEYWAY_LENGTH, LEFT_OFFSET, RIGHT_OFFSET, KEY_WIDTH, KEYWAY_DEPTH, DIRECTION, SHAPE',
    r.keyways, k => [k.keywaySeq, q(k.sectionCode), q(k.keywayLength), q(k.leftOffset), q(k.rightOffset), q(k.keyWidth), q(k.keywayDepth), q(k.direction), q(k.shape)]);
  child('autodrawing_snapring',
    'SNAPRING_SEQ, SECTION_CODE, GROOVE_DIAMETER, GROOVE_WIDTH, LEFT_OFFSET, RIGHT_OFFSET',
    r.snaprings, s => [s.snapringSeq, q(s.sectionCode), q(s.grooveDiameter), q(s.grooveWidth), q(s.leftOffset), q(s.rightOffset)]);
  child('autodrawing_bearing',
    'BEARING_SEQ, SECTION_CODE, DESIGNATION, BORE_DIAMETER, OUTER_DIAMETER, BEARING_WIDTH, FILLET_R, LEFT_OFFSET, RIGHT_OFFSET, FORCED_FIT_YN',
    r.bearings, b => [b.bearingSeq, q(b.sectionCode), q(b.designation), q(b.boreDiameter), q(b.outerDiameter), q(b.bearingWidth), q(b.filletR), q(b.leftOffset), q(b.rightOffset), yn(b.forcedFit)]);
  child('autodrawing_through_hole',
    'HOLE_SEQ, SECTION_CODE, DIAMETER, OFFSET_FROM_LEFT',
    r.throughHoles, h => [h.holeSeq, q(h.sectionCode), q(h.diameter), q(h.offsetFromLeft)]);
  child('autodrawing_chain_gear',
    'GEAR_SEQ, SECTION_CODE, PLACEMENT, SECTION_LEFT, SECTION_RIGHT, SIDE, CHAIN_SPEC, TEETH, OUTER_DIAMETER, BORE_DIAMETER, GEAR_WIDTH, BOSS_DIRECTION, AUX_VIEW_YN, KEY_YN, KEY_WIDTH, KEY_HEIGHT, KEY_DEPTH',
    r.chainGears, g => [g.gearSeq, q(g.sectionCode), q(g.placement), q(g.sectionLeft), q(g.sectionRight), q(g.side), q(g.chainSpec), q(g.teeth), q(g.outerDiameter), q(g.boreDiameter), q(g.gearWidth), q(g.bossDirection), yn(g.auxView), yn(g.key), q(g.keyWidth), q(g.keyHeight), q(g.keyDepth)]);
  r.chainGears.forEach(g => {
    if (!g.bosses.length) return;
    const gid = `(SELECT CHAIN_GEAR_ID FROM autodrawing_chain_gear WHERE PROJECT_ID = ${pid} AND GEAR_SEQ = ${g.gearSeq} AND DELETED_YN = 'N')`;
    const selects = unionRows(g.bosses.map(b => [b.bossSeq, q(b.outerDiameter), q(b.thickness), yn(b.fillet), q(b.filletSide), q(b.filletValue)]));
    P('INSERT INTO autodrawing_chain_gear_boss (CHAIN_GEAR_ID, BOSS_SEQ, OUTER_DIAMETER, THICKNESS, FILLET_YN, FILLET_SIDE, FILLET_VALUE, CREATED_AT, UPDATED_AT, DELETED_YN)');
    P(`SELECT g.CHAIN_GEAR_ID, x.*, ${created}, ${updated}, 'N' FROM autodrawing_chain_gear g`);
    P(`  JOIN (${selects}) x`);
    P(`  WHERE g.CHAIN_GEAR_ID = ${gid}`);
    P('    AND NOT EXISTS (SELECT 1 FROM autodrawing_chain_gear_boss c WHERE c.CHAIN_GEAR_ID = g.CHAIN_GEAR_ID);');
    counts.bosses += g.bosses.length;
  });
  child('autodrawing_note', 'LINE_SEQ, LINE_TEXT',
    r.notes, n => [n.lineSeq, q(n.lineText)]);
  child('autodrawing_annotation',
    'ANNOTATION_SEQ, ANNOTATION_TYPE, POS_X, POS_Y, COLOR, FONT_SIZE, LOCKED_YN, CONFIDENCE, DATUM_LETTER, DATUM_SIDE, EXT_LINE_END_X, EXT_LINE_END_Y, NARROW_FACE_YN, SYMBOL_TYPE, TOLERANCE_VALUE, DATUM_REF, LEADER_SIDE, LEADER_X, LEADER_Y, LEADER_ELBOW_YN, DATUM_ENABLED_YN, ATTACHED_DATUM_LETTER, STACK_SYMBOL_TYPE, STACK_VALUE, STACK_DATUM, SF_GRADE, SF_VALUE_TYPE, SF_VALUE, SF_TRIANGLES, SF_ROTATION',
    r.annotations, a => [a.annotationSeq, q(a.annotationType), q(a.posX), q(a.posY), q(a.color), q(a.fontSize), yn(a.locked), q(a.confidence), q(a.datumLetter), q(a.datumSide), q(a.extLineEndX), q(a.extLineEndY), yn(a.narrowFace), q(a.symbolType), q(a.toleranceValue), q(a.datumRef), q(a.leaderSide), q(a.leaderX), q(a.leaderY), yn(a.leaderElbow), yn(a.datumEnabled), q(a.attachedDatumLetter), q(a.stackSymbolType), q(a.stackValue), q(a.stackDatum), q(a.sfGrade), q(a.sfValueType), q(a.sfValue), q(a.sfTriangles), q(a.sfRotation)]);
  ['sections', 'taps', 'keyways', 'snaprings', 'bearings', 'throughHoles', 'chainGears', 'notes', 'annotations'].forEach(k => counts[k] += r[k].length);
  P('');
});

P('COMMIT;');
P('');
P('-- 이전 결과 확인');
P("SELECT COUNT(*) AS migrated_projects FROM autodrawing_project WHERE LEGACY_MIGRATED_YN = 'Y' AND DELETED_YN = 'N';");
P('');
P(`-- 기대값: ${JSON.stringify(counts)}`);
process.stdout.write(out.join('\n') + '\n');
console.error('[generate] ' + JSON.stringify(counts));
