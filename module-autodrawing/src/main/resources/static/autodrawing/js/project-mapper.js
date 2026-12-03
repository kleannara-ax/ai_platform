/* ============================================================
   project-mapper.js
   자동도면 프로젝트 ↔ 서버 테이블 구조 변환

   - 저장: 도면 문서(doc._spec + 메타/노트/주석) → ProjectSaveRequest
           (도면 요소 = 선/치수/문자는 저장하지 않는다)
   - 열기: 서버 응답(ProjectResponse) → 생성기 입력(spec) → 도면 다시 생성
           + 노트/주석/메타 복원

   ※ 브라우저와 Node(이전 SQL 생성/검증 스크립트)에서 같은 코드를 쓴다.
     docToSaveRequest / responseToSpec 은 DOM·전역 객체에 의존하지 않는다.
   ============================================================ */

const ProjectMapper = (() => {
  const CONFIRMED = 'confirmed';
  const UNCERTAIN = 'uncertain';
  const PLACEHOLDER_TEXT = '직접입력';
  const ANNOTATION_TYPES = ['datum', 'geotolerance', 'surfacefinish'];
  const AUX_POSITIONS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

  // KS B 0201 미터 보통나사 피치 (구버전 데이터에 피치가 없을 때 사용)
  const KS_COARSE_PITCH = {
    M1: 0.25, 'M1.2': 0.25, 'M1.4': 0.3, 'M1.6': 0.35, 'M1.8': 0.35, M2: 0.4, 'M2.5': 0.45,
    M3: 0.5, 'M3.5': 0.6, M4: 0.7, 'M4.5': 0.75, M5: 0.8, M6: 1.0, M7: 1.0, M8: 1.25,
    M10: 1.5, M12: 1.75, M14: 2.0, M16: 2.0, M18: 2.5, M20: 2.5, M22: 2.5, M24: 3.0,
    M27: 3.0, M30: 3.5, M33: 3.5, M36: 4.0, M39: 4.0, M42: 4.5, M45: 4.5, M48: 5.0,
    M52: 5.0, M56: 5.5, M60: 5.5, M64: 6.0, M68: 6.0,
  };

  // ── 공통 헬퍼 ──────────────────────────────────────────────
  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : parseFloat(v);
    return Number.isFinite(n) ? n : null;
  }
  function str(v) {
    if (v === null || v === undefined) return null;
    const s = String(v);
    return s === '' ? null : s;
  }
  function seqFrom(id, pattern, fallback) {
    const m = pattern.exec(String(id || ''));
    return m ? parseInt(m[1], 10) : fallback;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  // ============================================================
  // 1) 저장: 도면 문서 → ProjectSaveRequest
  // ============================================================
  function docToSaveRequest(doc, projectName, drawingType) {
    if (!doc || !doc._spec) {
      throw new Error('파라미터(입력값) 정보가 없는 도면은 저장할 수 없습니다.');
    }
    const spec = doc._spec;
    const g = spec.geometrySpec || {};
    const a = spec.annotationSpec || {};
    const meta = doc.meta || {};
    const hfs = g.hiddenFeatures || [];
    const pick = (metaVal, specVal) => (metaVal !== undefined && metaVal !== null ? metaVal : specVal);

    const sections = (g.sections || []).map((s, i) => ({
      sectionSeq: i + 1,
      sectionCode: s.id || `S${i + 1}`,
      sectionLength: num(s.length),
      diameter: num(s.diameter),
      diameterEnd: num(s.diameterEnd),
      profile: s.profile || 'CYLINDER',
      chamferLeft: num(s.chamferLeft),
      chamferRight: num(s.chamferRight),
      diameterConf: str(s.diameterConf),
      lengthConf: str(s.lengthConf),
    }));
    const lastCode = sections.length ? sections[sections.length - 1].sectionCode : 'S1';

    // TAP
    const taps = hfs.filter(h => h.type === 'tap-bore').map(h => {
      const side = h.side || (/_R$/.test(h.id || '') ? 'right' : 'left');
      const ts = (a.tapSpecs || []).find(t => t.holeId === h.id) || null;
      const specText = ts && ts.spec ? String(ts.spec) : '';
      const m = /^(M[\d.]+)(?:x([\d.]+))?/.exec(specText);
      const designation = m ? m[1] : `M${num(h.diameter)}`;
      const threadType = h.threadType || (m && m[2] ? 'fine' : 'coarse');
      let pitch = num(h.threadPitch);
      if (!pitch && m && m[2]) pitch = num(m[2]);
      if (!pitch) pitch = KS_COARSE_PITCH[designation] || 0;
      let depth = null;
      if (ts) {
        const dm = /깊이\s*([\d.]+)/.exec(specText);
        depth = dm ? num(dm[1]) : null;          // 깊이 미입력 → NULL (생성 시 30 사용)
      } else {
        depth = num(h.depth);
      }
      const cb = h.counterBore || (ts && ts.counterBore) || null;
      return {
        side,
        sectionCode: h.section || (ts && ts.section) || (side === 'left' ? 'S1' : lastCode),
        threadType,
        threadDesignation: designation,
        threadPitch: pitch,
        tapDepth: depth,
        counterbore: !!cb,
        counterboreDiameter: cb ? num(cb.diameter) : null,
        counterboreDepth: cb ? num(cb.depth) : null,
      };
    });

    let kwIdx = 0, srIdx = 0, brIdx = 0, thIdx = 0;
    const keyways = hfs.filter(h => h.type === 'keyway').map(h => ({
      keywaySeq: seqFrom(h.id, /HF_KW(\d+)$/, ++kwIdx),
      sectionCode: h.section,
      keywayLength: num(h.keywayWidth),
      leftOffset: num(h.keywayLeftOffset),
      rightOffset: num(h.keywayRightOffset),
      keyWidth: num(h.keywayHeight),
      keywayDepth: num(h.keywayDepth),
      direction: h.keywayDirection || 'side',
      shape: h.keywayShape || 'obround',
    }));
    const snaprings = hfs.filter(h => h.type === 'snapring').map(h => ({
      snapringSeq: seqFrom(h.id, /HF_SR(\d+)$/, ++srIdx),
      sectionCode: h.section,
      grooveDiameter: num(h.snapRingDiam),
      grooveWidth: num(h.snapRingThickness),
      leftOffset: num(h.snapRingLeftOffset),
      rightOffset: num(h.snapRingRightOffset),
    }));
    const bearings = hfs.filter(h => h.type === 'bearing').map(h => ({
      bearingSeq: seqFrom(h.id, /HF_BR(\d+)$/, ++brIdx),
      sectionCode: h.section,
      designation: h.bearingDesignation || '',
      boreDiameter: num(h.bearingBore),
      outerDiameter: num(h.bearingOuter),
      bearingWidth: num(h.bearingWidth),
      filletR: num(h.bearingFillet),
      leftOffset: num(h.bearingLeftOffset),
      rightOffset: num(h.bearingRightOffset),
      forcedFit: !!h.bearingForcedFit,
    }));
    const throughHoles = hfs.filter(h => h.type === 'through-hole').map(h => ({
      holeSeq: seqFrom(h.id, /HF_TH(\d+)$/, ++thIdx),
      sectionCode: h.section,
      diameter: num(h.diameter),
      offsetFromLeft: num(h.offsetFromLeft),
    }));

    let cgIdx = 0;
    const chainGears = (spec.chainGears || []).map(c => {
      const boss = c.boss || null;
      let bossList = [];
      if (boss) {
        bossList = Array.isArray(boss.bosses) && boss.bosses.length
          ? boss.bosses
          : [{ outerDiam: boss.outerDiam, thickness: boss.thickness, fillet: boss.fillet || null }];
      }
      return {
        gearSeq: seqFrom(c.id, /CG(\d+)$/, ++cgIdx),
        sectionCode: c.section,
        placement: c.placement || null,
        sectionLeft: c.sectionLeft || null,
        sectionRight: c.sectionRight || null,
        side: c.side || null,
        chainSpec: c.chainSpec,
        teeth: c.teeth,
        outerDiameter: num(c.outerDiam),
        boreDiameter: num(c.boreDiam) || 0,
        gearWidth: num(c.gearWidth) || 0,
        bossDirection: c.bossDirection || null,
        auxView: c.auxView !== false,
        key: !!c.key,
        keyWidth: c.key ? num(c.key.width) : null,
        keyHeight: c.key ? num(c.key.height) : null,
        keyDepth: c.key ? num(c.key.depth) : null,
        bosses: bossList.map((b, i) => ({
          bossSeq: i + 1,
          outerDiameter: num(b.outerDiam) || 0,
          thickness: num(b.thickness) || 0,
          fillet: !!b.fillet,
          filletSide: b.fillet ? (b.fillet.side || null) : null,
          filletValue: b.fillet ? num(b.fillet.value) : null,
        })),
      };
    });

    // 노트(주기)
    const notesObj = meta.notes && Array.isArray(meta.notes.lines) ? meta.notes : null;
    const notes = notesObj ? notesObj.lines.map((t, i) => ({ lineSeq: i + 1, lineText: String(t || '') })) : [];

    // 편집기 주석
    const annotations = (doc.elements || [])
      .filter(el => el && ANNOTATION_TYPES.includes(el.type) && Number.isFinite(el.x) && Number.isFinite(el.y))
      .map((el, i) => annotationToDto(el, i + 1));

    const hollow = spec.shaftType === 'hollow' && spec.hollowShaftData ? spec.hollowShaftData : null;

    return {
      projectName: projectName,
      drawingType: drawingType || 'shaft',
      shaftType: spec.shaftType || 'solid',
      hollowOuterDiameter: hollow ? num(hollow.outerDiameter) : null,
      hollowBoreDiameter: hollow ? num(hollow.boreDiameter) : null,
      totalLength: num(g.totalLength),
      partName: str(pick(meta.partName, a.partName)),
      partNo: str(pick(meta.partNo, a.partNo)),
      material: str(pick(meta.material, a.material)),
      paperSize: str(pick(meta.paperSize, a.paperSize)) || 'A3',
      drawingScale: str(pick(meta.scale, a.scale)) || '1:1',
      projectionMethod: str(pick(meta.projectionMethod, a.projectionMethod)) || '3각법',
      unit: str(a.unit) || 'mm',
      quantity: str(meta.quantity),
      remarks: str(meta.remarks),
      surfaceFinish: str(meta.surfaceFinish),
      noteFontSize: notes.length ? num(notesObj.fontSize) : null,
      sections, taps, keyways, snaprings, bearings, throughHoles, chainGears, notes, annotations,
    };
  }

  function annotationToDto(el, seq) {
    const d = {
      annotationSeq: seq,
      annotationType: el.type,
      posX: el.x,
      posY: el.y,
      color: str(el.color),
      fontSize: num(el.fontSize),
      locked: !!el.locked,
      confidence: str(el.confidence),
    };
    if (el.type === 'datum') {
      d.datumLetter = str(el.letter);
      d.datumSide = str(el.side);
      d.extLineEndX = num(el._extLineEndX);
      d.extLineEndY = num(el._extLineEndY);
      d.narrowFace = !!el._narrowFace;
    } else if (el.type === 'geotolerance') {
      const st = Array.isArray(el.stacked) && el.stacked.length ? el.stacked[0] : null;
      d.symbolType = str(el.symbolType);
      d.toleranceValue = el.value === null || el.value === undefined ? null : String(el.value);
      d.datumRef = str(el.datum);
      d.leaderSide = str(el.leaderSide);
      d.leaderX = num(el._leaderX);
      d.leaderY = num(el._leaderY);
      d.leaderElbow = !!el._leaderElbow;
      d.datumEnabled = !!el._datumEnabled;
      d.attachedDatumLetter = str(el._attachedDatumLetter);
      d.stackSymbolType = st ? str(st.symbolType) : null;
      d.stackValue = st && st.value !== null && st.value !== undefined ? String(st.value) : null;
      d.stackDatum = st ? str(st.datum) : null;
    } else if (el.type === 'surfacefinish') {
      d.sfGrade = str(el.grade);
      d.sfValueType = str(el.valueType);
      d.sfValue = el.value === null || el.value === undefined ? null : String(el.value);
      d.sfTriangles = Number.isInteger(el.triangles) ? el.triangles : null;
      d.sfRotation = num(el.rotation);
    }
    return d;
  }

  // ============================================================
  // 2) 열기: 서버 응답 → 생성기 입력(spec)
  //    (STEP 2 입력 화면 collectFormData() → 후보 → spec 과 같은 구조)
  // ============================================================
  function responseToSpec(r) {
    const sections = (r.sections || []).slice().sort((x, y) => x.sectionSeq - y.sectionSeq);
    const first = sections.length ? sections[0].sectionCode : 'S1';
    const last = sections.length ? sections[sections.length - 1].sectionCode : 'S1';

    const specSections = sections.map(s => {
      const diameter = num(s.diameter);
      return {
        id: s.sectionCode,
        length: num(s.sectionLength),
        lengthConf: s.lengthConf || CONFIRMED,
        diameter: diameter,
        diameterConf: s.diameterConf || (diameter !== null ? CONFIRMED : UNCERTAIN),
        note: diameter !== null ? null : '직경 미감지 — 원본 확인 필요',
        chamferLeft: num(s.chamferLeft) || 0,
        chamferRight: num(s.chamferRight) || 0,
        profile: s.profile || 'CYLINDER',
        diameterEnd: num(s.diameterEnd),
      };
    });

    const hiddenFeatures = [];
    const tapSpecs = [];
    const taps = (r.taps || []).slice().sort((x, y) => (x.side === 'left' ? 0 : 1) - (y.side === 'left' ? 0 : 1));
    taps.forEach(t => {
      const id = t.side === 'right' ? 'HF_TAP_R' : 'HF_TAP_L';
      const pitch = num(t.threadPitch) || 0;
      const nominal = parseFloat(String(t.threadDesignation || '').replace('M', ''));
      const depthIn = num(t.tapDepth);
      const hf = {
        id,
        section: t.sectionCode,
        type: 'tap-bore',
        diameter: Number.isFinite(nominal) ? nominal : 10,
        depth: depthIn || 30,
        side: t.side,
        threadType: t.threadType || 'coarse',
        threadPitch: pitch,
        confidence: CONFIRMED,
      };
      const cbDia = num(t.counterboreDiameter), cbDep = num(t.counterboreDepth);
      if (t.counterbore && cbDia > 0 && cbDep > 0) hf.counterBore = { diameter: cbDia, depth: cbDep };
      hiddenFeatures.push(hf);
      const disp = t.threadType === 'fine' ? `${t.threadDesignation}x${pitch}` : t.threadDesignation;
      tapSpecs.push({
        holeId: id,
        section: t.sectionCode,
        spec: `${disp} TAP${depthIn ? ' 깊이' + depthIn : ''}`,
        specConf: CONFIRMED,
        counterBore: hf.counterBore || null,
      });
    });

    const auxiliaryViews = [];
    (r.keyways || []).slice().sort((x, y) => x.keywaySeq - y.keywaySeq).forEach(k => {
      const width = num(k.keywayLength);
      const height = num(k.keyWidth);
      const leftOff = num(k.leftOffset), rightOff = num(k.rightOffset);
      hiddenFeatures.push({
        id: `HF_KW${k.keywaySeq}`,
        section: k.sectionCode,
        type: 'keyway',
        keywayWidth: width,
        keywayHeight: height,
        keywayDepth: num(k.keywayDepth),
        keywayLeftOffset: leftOff,
        keywayRightOffset: rightOff,
        keywayDirection: k.direction || 'side',
        keywayShape: k.shape || 'obround',
        side: (k.keywaySeq - 1) % 2 === 0 ? 'left' : 'right',
        confidence: CONFIRMED,
      });
      if ((k.direction || 'side') !== 'front') {
        auxiliaryViews.push({
          id: `AUX${k.keywaySeq}`,
          position: AUX_POSITIONS[(k.keywaySeq - 1) % AUX_POSITIONS.length],
          label: '',
          shape: { type: k.shape || 'obround', width: width, height: height, confidence: CONFIRMED },
          dimensions: [
            { axis: 'horizontal', value: width, confidence: CONFIRMED },
            { axis: 'vertical', value: height, confidence: CONFIRMED },
          ],
          relatedSection: k.sectionCode,
          projectionLines: true,
          keywayLeftOffset: leftOff,
          keywayRightOffset: rightOff,
        });
      }
    });
    (r.snaprings || []).slice().sort((x, y) => x.snapringSeq - y.snapringSeq).forEach(s => {
      hiddenFeatures.push({
        id: `HF_SR${s.snapringSeq}`,
        section: s.sectionCode,
        type: 'snapring',
        snapRingDiam: num(s.grooveDiameter),
        snapRingThickness: num(s.grooveWidth),
        snapRingLeftOffset: num(s.leftOffset),
        snapRingRightOffset: num(s.rightOffset),
        confidence: CONFIRMED,
      });
    });
    (r.bearings || []).slice().sort((x, y) => x.bearingSeq - y.bearingSeq).forEach(b => {
      hiddenFeatures.push({
        id: `HF_BR${b.bearingSeq}`,
        section: b.sectionCode,
        type: 'bearing',
        bearingDesignation: b.designation || '',
        bearingBore: num(b.boreDiameter),
        bearingOuter: num(b.outerDiameter),
        bearingWidth: num(b.bearingWidth),
        bearingFillet: num(b.filletR),
        bearingLeftOffset: num(b.leftOffset),
        bearingRightOffset: num(b.rightOffset),
        bearingForcedFit: !!b.forcedFit,
        confidence: CONFIRMED,
      });
    });
    (r.throughHoles || []).slice().sort((x, y) => x.holeSeq - y.holeSeq).forEach(h => {
      hiddenFeatures.push({
        id: `HF_TH${h.holeSeq}`,
        section: h.sectionCode,
        type: 'through-hole',
        diameter: num(h.diameter),
        offsetFromLeft: num(h.offsetFromLeft),
        confidence: CONFIRMED,
      });
    });

    const chainGears = (r.chainGears || []).slice().sort((x, y) => x.gearSeq - y.gearSeq).map(c => {
      const bosses = (c.bosses || []).slice().sort((x, y) => x.bossSeq - y.bossSeq).map(b => ({
        outerDiam: num(b.outerDiameter) || 0,
        thickness: num(b.thickness) || 0,
        fillet: b.fillet ? { value: num(b.filletValue) || 0, side: b.filletSide || 'both' } : null,
      }));
      const cg = {
        id: `CG${c.gearSeq}`,
        section: c.sectionCode,
        side: c.side || 'left',
        chainSpec: c.chainSpec,
        teeth: c.teeth,
        outerDiam: num(c.outerDiameter),
        boreDiam: num(c.boreDiameter) || 0,
        gearWidth: num(c.gearWidth) || 0,
        key: c.key ? { width: num(c.keyWidth) || 0, height: num(c.keyHeight) || 0, depth: num(c.keyDepth) || 0 } : null,
        boss: bosses.length ? {
          count: bosses.length,
          bosses: bosses,
          outerDiam: bosses[0].outerDiam,
          thickness: bosses[0].thickness,
          fillet: bosses[0].fillet,
        } : null,
        auxView: c.auxView !== false,
        bossDirection: c.bossDirection || 'left',
        confidence: CONFIRMED,
      };
      if (c.placement === 'between') {
        cg.placement = 'between';
        cg.sectionLeft = c.sectionLeft;
        cg.sectionRight = c.sectionRight;
      }
      return cg;
    });

    const uncertainElements = specSections
      .filter(s => s.diameter === null)
      .map(s => ({ id: `UE_diam_${s.id}`, description: `구간 ${s.id} 직경 미감지`, location: s.id, severity: 'medium', confidence: UNCERTAIN }));

    const totalLength = num(r.totalLength);
    const material = r.material || null;
    const shaftType = r.shaftType || 'solid';
    const hollowBore = num(r.hollowBoreDiameter);

    return {
      geometrySpec: {
        sections: specSections,
        totalLength: totalLength,
        totalLengthConf: totalLength !== null ? CONFIRMED : UNCERTAIN,
        holes: [],
        slots: [],
        chamferPositions: [
          { section: first, side: 'left', confidence: UNCERTAIN },
          { section: last, side: 'right', confidence: UNCERTAIN },
        ],
        centerHolePositions: [
          { side: 'left', confidence: UNCERTAIN },
          { side: 'right', confidence: UNCERTAIN },
        ],
        hiddenFeatures,
      },
      annotationSpec: {
        partName: r.partName || PLACEHOLDER_TEXT,
        partNo: r.partNo || PLACEHOLDER_TEXT,
        material: material,
        materialConf: material ? CONFIRMED : UNCERTAIN,
        surfaceFinish: null,
        surfaceFinishConf: UNCERTAIN,
        unit: r.unit || 'mm',
        scale: r.drawingScale || '1:1',
        projectionMethod: r.projectionMethod || '3각법',
        paperSize: r.paperSize || 'A3',
        chamferSpecs: [
          { section: first, side: 'left', spec: null, specConf: UNCERTAIN },
          { section: last, side: 'right', spec: null, specConf: UNCERTAIN },
        ],
        keywaySpecs: [],
        tapSpecs,
        centerHoleDiameters: [
          { side: 'left', diameter: null, diamConf: UNCERTAIN },
          { side: 'right', diameter: null, diamConf: UNCERTAIN },
        ],
        notes: [],
      },
      uncertainElements,
      auxiliaryViews,
      hollowShaftData: shaftType === 'hollow' && hollowBore ? {
        type: 'hollow',
        boreDiameter: hollowBore,
        outerDiameter: num(r.hollowOuterDiameter),
        relatedSection: last,
        position: 'right-end',
      } : null,
      shaftType,
      chainGears,
      _reviewRequired: true,
    };
  }

  // ============================================================
  // 3) 열기: 서버 응답 → 도면 문서 (브라우저 전용: AIEngine/DrawingModel 사용)
  // ============================================================
  function buildDocument(r) {
    const spec = responseToSpec(r);
    const doc = AIEngine.generateFromCustomSpec(spec);
    if (!doc || !Array.isArray(doc.elements) || doc.elements.length === 0) {
      throw new Error('도면 생성 결과가 비어 있습니다.');
    }
    // 편집기에서 입력한 메타값
    if (r.quantity !== null && r.quantity !== undefined) doc.meta.quantity = r.quantity;
    if (r.remarks !== null && r.remarks !== undefined) doc.meta.remarks = r.remarks;
    if (r.surfaceFinish !== null && r.surfaceFinish !== undefined) doc.meta.surfaceFinish = r.surfaceFinish;

    // 표제란 일자 = 마지막 저장일 (열 때마다 오늘 날짜로 바뀌지 않도록)
    //   서버 일시 문자열(YYYY-MM-DDTHH:mm:ss)의 날짜 부분을 그대로 쓴다 (브라우저 시간대 변환 없음)
    const saved = String(r.updatedAt || r.createdAt || '');
    if (/^\d{4}-\d{2}-\d{2}/.test(saved)) {
      const yymmdd = saved.slice(2, 10).replace(/-/g, '.');
      doc.elements.filter(el => el.type === 'titleblock').forEach(el => { el.date = yymmdd; });
    }

    applyNotes(doc, r);
    (r.annotations || []).slice().sort((x, y) => x.annotationSeq - y.annotationSeq)
      .forEach(a => { const el = dtoToAnnotation(a); if (el) doc.elements.push(el); });
    return doc;
  }

  /** 노트(주기) 복원 — app.js syncNoteToDrawing() 과 같은 위치 계산 */
  function applyNotes(doc, r) {
    const rows = (r.notes || []).slice().sort((x, y) => x.lineSeq - y.lineSeq);
    if (!rows.length) return;
    const fontSize = num(r.noteFontSize) || 10;
    doc.meta.notes = { lines: rows.map(n => n.lineText || ''), fontSize: fontSize };
    const noteLines = doc.meta.notes.lines.filter(l => l.trim());
    if (!noteLines.length) return;
    const PX = 2.5;
    const PAPER_MM = { A3: { w: 420, h: 297 }, A4: { w: 297, h: 210 } };
    const paper = PAPER_MM[doc.meta.paperSize || 'A3'] || PAPER_MM.A3;
    const innerX1 = 20 * PX;
    const innerY2 = paper.h * PX - 10 * PX;
    const lineH = fontSize * 1.6;
    const noteBlockH = (noteLines.length + 1) * lineH + 10;
    doc.elements.push(DrawingModel.createNoteBlock(innerX1 + 15, innerY2 - noteBlockH, {
      lines: noteLines, fontSize: fontSize,
    }));
  }

  function dtoToAnnotation(a) {
    let el = null;
    if (a.annotationType === 'datum') {
      el = DrawingModel.createDatum(a.posX, a.posY, a.datumLetter || 'A', null, a.datumSide || 'bottom');
      if (a.extLineEndX !== null && a.extLineEndX !== undefined) {
        el._extLineEndX = a.extLineEndX;
        el._extLineEndY = a.extLineEndY;
      }
      if (a.narrowFace) el._narrowFace = true;
    } else if (a.annotationType === 'geotolerance') {
      const stacked = a.stackSymbolType || a.stackValue
        ? [{ symbolType: a.stackSymbolType, value: a.stackValue, datum: a.stackDatum || null }] : [];
      el = DrawingModel.createGeometricTolerance(a.posX, a.posY, a.symbolType || 'perpendicularity',
        a.toleranceValue === null || a.toleranceValue === undefined ? '' : a.toleranceValue,
        a.datumRef || null, null, { leaderSide: a.leaderSide || 'top', stacked: stacked, confidence: a.confidence || null });
      if (a.leaderX !== null && a.leaderX !== undefined) {
        el._leaderX = a.leaderX;
        el._leaderY = a.leaderY;
      }
      el._leaderElbow = !!a.leaderElbow;
      el._datumEnabled = !!a.datumEnabled;
      if (a.attachedDatumLetter) el._attachedDatumLetter = a.attachedDatumLetter;
    } else if (a.annotationType === 'surfacefinish') {
      el = DrawingModel.createSurfaceFinish(a.posX, a.posY, a.sfGrade || 'normal', a.sfValueType || 'Ra', null, num(a.sfRotation) || 0);
      if (a.sfValue !== null && a.sfValue !== undefined) el.value = a.sfValue;
      if (a.sfTriangles !== null && a.sfTriangles !== undefined) el.triangles = a.sfTriangles;
    }
    if (!el) return null;
    if (a.color) el.color = a.color;
    if (a.fontSize !== null && a.fontSize !== undefined) el.fontSize = num(a.fontSize);
    el.locked = !!a.locked;
    el.confidence = a.confidence || null;
    return el;
  }

  /**
   * 파라미터 수정으로 도면을 다시 만들 때, 편집기에서 입력한 값(노트/수량/비고/표면거칠기)을 이어받는다.
   * (도면 선에 붙는 주석은 형상이 바뀌면 위치가 맞지 않으므로 이어받지 않는다 — 기존 동작과 동일)
   */
  function carryOverUserInputs(newDoc, prevDoc) {
    if (!newDoc || !prevDoc || !prevDoc.meta) return newDoc;
    ['quantity', 'remarks', 'surfaceFinish'].forEach(k => {
      if (prevDoc.meta[k]) newDoc.meta[k] = prevDoc.meta[k];
    });
    const n = prevDoc.meta.notes;
    if (n && Array.isArray(n.lines) && n.lines.length) {
      applyNotes(newDoc, {
        notes: n.lines.map((t, i) => ({ lineSeq: i + 1, lineText: t })),
        noteFontSize: n.fontSize,
      });
    }
    return newDoc;
  }

  return { docToSaveRequest, responseToSpec, buildDocument, carryOverUserInputs, annotationToDto, clone, KS_COARSE_PITCH };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ProjectMapper;
}
