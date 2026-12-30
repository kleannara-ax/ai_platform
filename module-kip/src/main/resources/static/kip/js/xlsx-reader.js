/*
 * xlsx-reader.js — 엑셀(.xlsx) 파일의 "첫 번째 시트"를 읽는 최소 기능 리더 (외부 라이브러리 없음)
 *
 * .xlsx 는 XML 파일들을 묶은 ZIP 이다. 여기서는
 *   1) ZIP 목록을 읽고  2) 필요한 XML만 압축을 풀어  3) 셀 값을 행/열 배열로 돌려준다.
 * 압축 해제는 브라우저 내장 기능(DecompressionStream)을 쓰므로 최신 Chrome/Edge 가 필요하다.
 *
 * 읽는 것: 셀에 저장된 값(수식은 엑셀이 마지막으로 계산해 둔 결과값)
 * 읽지 않는 것: 서식, 색상, 병합, 메모, 날짜 서식 변환(날짜 셀은 엑셀 일련번호 숫자로 들어온다)
 */
(function (KIP) {
  'use strict';

  var REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

  function listEntries(buf) {
    var v = new DataView(buf), end = buf.byteLength - 22, i = end;
    for (; i >= 0 && i >= end - 65535; i--) if (v.getUint32(i, true) === 0x06054b50) break;
    if (i < 0 || v.getUint32(i, true) !== 0x06054b50) throw new Error('엑셀(.xlsx) 파일 형식이 아닙니다.');
    var count = v.getUint16(i + 10, true), off = v.getUint32(i + 16, true);
    if (off === 0xFFFFFFFF) throw new Error('지원하지 않는 대용량(ZIP64) 파일입니다.');
    var dec = new TextDecoder('utf-8'), entries = {};
    for (var n = 0; n < count; n++) {
      if (v.getUint32(off, true) !== 0x02014b50) throw new Error('파일 목록을 읽지 못했습니다(손상된 파일).');
      var nameLen = v.getUint16(off + 28, true);
      var name = dec.decode(new Uint8Array(buf, off + 46, nameLen));
      entries[name] = {
        method: v.getUint16(off + 10, true),
        size: v.getUint32(off + 20, true),
        local: v.getUint32(off + 42, true)
      };
      off += 46 + nameLen + v.getUint16(off + 30, true) + v.getUint16(off + 32, true);
    }
    return entries;
  }

  function readText(buf, entries, name) {
    var e = entries[name];
    if (!e) throw new Error('파일 안에 ' + name + ' 이(가) 없습니다.');
    var v = new DataView(buf);
    var start = e.local + 30 + v.getUint16(e.local + 26, true) + v.getUint16(e.local + 28, true);
    var blob = new Blob([new Uint8Array(buf, start, e.size)]);
    if (e.method === 0) return blob.text();
    if (e.method !== 8) throw new Error('지원하지 않는 압축 방식입니다.');
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('이 브라우저는 엑셀 읽기를 지원하지 않습니다. 최신 Chrome 또는 Edge 를 사용하세요.');
    }
    return new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  }

  function parseXml(text, name) {
    var doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error(name + ' 내용을 해석하지 못했습니다.');
    return doc;
  }

  function child(el, localName) {
    for (var c = el.firstElementChild; c; c = c.nextElementSibling) if (c.localName === localName) return c;
    return null;
  }

  // <si> 또는 <is> 안의 글자. 서식이 섞인 글자(<r><t>)는 이어 붙이고, 후리가나(<rPh>)는 뺀다.
  function richText(el) {
    var s = '';
    for (var c = el.firstElementChild; c; c = c.nextElementSibling) {
      if (c.localName === 't') s += c.textContent;
      else if (c.localName === 'r') { var t = child(c, 't'); if (t) s += t.textContent; }
    }
    return s;
  }

  function columnIndex(ref) {
    var n = 0;
    for (var i = 0; i < ref.length; i++) {
      var code = ref.charCodeAt(i);
      if (code < 65 || code > 90) break;
      n = n * 26 + (code - 64);
    }
    return n - 1;
  }

  // 반환: { sheetName, sheetCount, rows: [{ r: 엑셀 행 번호, cells: [값...] }] } — 빈 행은 제외
  function readFirstSheet(buf) {
    var entries = listEntries(buf);
    var out = {};
    return Promise.all([
      readText(buf, entries, 'xl/workbook.xml'),
      readText(buf, entries, 'xl/_rels/workbook.xml.rels'),
      entries['xl/sharedStrings.xml'] ? readText(buf, entries, 'xl/sharedStrings.xml') : null
    ]).then(function (texts) {
      var sheets = parseXml(texts[0], 'workbook.xml').getElementsByTagNameNS('*', 'sheet');
      if (!sheets.length) throw new Error('시트가 없습니다.');
      out.sheetName = sheets[0].getAttribute('name');
      out.sheetCount = sheets.length;
      var rid = sheets[0].getAttributeNS(REL_NS, 'id') || sheets[0].getAttribute('r:id');

      var target = null;
      var rels = parseXml(texts[1], 'workbook.xml.rels').getElementsByTagNameNS('*', 'Relationship');
      for (var i = 0; i < rels.length; i++) if (rels[i].getAttribute('Id') === rid) target = rels[i].getAttribute('Target');
      if (!target) throw new Error('첫 번째 시트의 위치를 찾지 못했습니다.');

      out.strings = [];
      if (texts[2]) {
        var sst = parseXml(texts[2], 'sharedStrings.xml').documentElement;
        for (var si = sst.firstElementChild; si; si = si.nextElementSibling) {
          if (si.localName === 'si') out.strings.push(richText(si));
        }
      }
      return readText(buf, entries, target.charAt(0) === '/' ? target.slice(1) : 'xl/' + target);
    }).then(function (text) {
      var data = child(parseXml(text, '시트').documentElement, 'sheetData');
      var rows = [], rowNo = 0;
      for (var row = data ? data.firstElementChild : null; row; row = row.nextElementSibling) {
        if (row.localName !== 'row') continue;
        rowNo = parseInt(row.getAttribute('r'), 10) || rowNo + 1;
        var cells = [], col = -1, any = false;
        for (var c = row.firstElementChild; c; c = c.nextElementSibling) {
          if (c.localName !== 'c') continue;
          var ref = c.getAttribute('r');
          col = ref ? columnIndex(ref) : col + 1;
          var type = c.getAttribute('t'), v = child(c, 'v'), value = null;
          if (type === 'inlineStr') { var is = child(c, 'is'); value = is ? richText(is) : null; }
          else if (v) {
            var raw = v.textContent;
            if (type === 's') value = out.strings[parseInt(raw, 10)];
            else if (type === 'b') value = raw === '1';
            else if (type === 'str' || type === 'e') value = raw;
            else { var n = Number(raw); value = raw !== '' && isFinite(n) ? n : raw; }
          }
          if (value === '' || value === undefined) value = null;
          if (value !== null) { cells[col] = value; any = true; }
        }
        if (any) {
          for (var k = 0; k < cells.length; k++) if (cells[k] === undefined) cells[k] = null;
          rows.push({ r: rowNo, cells: cells });
        }
      }
      return { sheetName: out.sheetName, sheetCount: out.sheetCount, rows: rows };
    });
  }

  /* ================================================================
   * 통합 문서 전체 읽기 (공정도 파일용)
   *   셀 값 + 글꼴 취소선·글자색·채우기색 + 화살표(연결선) 위치
   *   서식은 "읽기만" 한다. 이 프로그램은 서식을 바꾸지 않는다.
   * ================================================================ */

  function resolvePath(base, target) {
    if (target.charAt(0) === '/') return target.slice(1);
    var parts = base.split('/');
    parts.pop();
    target.split('/').forEach(function (seg) {
      if (seg === '..') parts.pop(); else if (seg !== '.') parts.push(seg);
    });
    return parts.join('/');
  }

  function colorOf(el) {
    if (!el) return null;
    var rgb = el.getAttribute('rgb');
    if (rgb) return '#' + rgb.slice(-6).toUpperCase();
    if (el.getAttribute('theme') !== null) return 'theme:' + el.getAttribute('theme');
    if (el.getAttribute('indexed') !== null) return 'indexed:' + el.getAttribute('indexed');
    return null;
  }

  function isOn(el) {
    if (!el) return false;
    var v = el.getAttribute('val');
    return v !== '0' && v !== 'false';
  }

  function eachChild(parent, localName, fn) {
    if (!parent) return;
    for (var c = parent.firstElementChild; c; c = c.nextElementSibling) if (c.localName === localName) fn(c);
  }

  // 테두리 색이 흰색인가: 직접 적은 흰색(FFFFFF) · 테마의 바탕색(theme 0 = 창 바탕) · 색 번호의 흰색(1, 9). 어둡게 한 것(tint < 0)은 회색이라 보인다
  function whiteLine(c) {
    if (!c) return false;
    if (Number(c.getAttribute('tint')) < 0) return false;
    var rgb = c.getAttribute('rgb');
    if (rgb) return rgb.slice(-6).toUpperCase() === 'FFFFFF';
    if (c.getAttribute('theme') !== null) return c.getAttribute('theme') === '0';
    return c.getAttribute('indexed') === '1' || c.getAttribute('indexed') === '9';
  }

  // 셀 서식 번호(s) → { strike, color, fill }
  function parseStyles(text) {
    if (!text) return [];
    var root = parseXml(text, 'styles.xml').documentElement, fonts = [], fills = [], xfs = [];
    eachChild(child(root, 'fonts'), 'font', function (f) {
      var sz = child(f, 'sz');
      fonts.push({ strike: isOn(child(f, 'strike')), color: colorOf(child(f, 'color')), size: sz ? Number(sz.getAttribute('val')) || 11 : 11, bold: isOn(child(f, 'b')) });
    });
    eachChild(child(root, 'fills'), 'fill', function (f) {
      var pf = child(f, 'patternFill');
      fills.push(pf && pf.getAttribute('patternType') && pf.getAttribute('patternType') !== 'none' ? colorOf(child(pf, 'fgColor')) : null);
    });
    var borders = [];
    eachChild(child(root, 'borders'), 'border', function (b) {
      var bits = 0;     // 왼쪽 1, 위 2, 오른쪽 4, 아래 8
      [['left', 1], ['top', 2], ['right', 4], ['bottom', 8]].forEach(function (s) {
        var e = child(b, s[0]);
        // 흰색으로 칠한 테두리는 엑셀에서 보이지 않는다(선을 지우는 대신 흰색으로 덮어 둔 자리) — 선으로 치지 않는다. 사용자 요구 2026-12-30
        if (e && e.getAttribute('style') && e.getAttribute('style') !== 'none' && !whiteLine(child(e, 'color'))) bits |= s[1];
      });
      borders.push(bits);
    });
    eachChild(child(root, 'cellXfs'), 'xf', function (x) {
      var font = fonts[parseInt(x.getAttribute('fontId'), 10) || 0] || {};
      var al = child(x, 'alignment');
      xfs.push({
        strike: !!font.strike, color: font.color || null, fill: fills[parseInt(x.getAttribute('fillId'), 10) || 0] || null,
        border: borders[parseInt(x.getAttribute('borderId'), 10) || 0] || 0, size: font.size || 11, bold: !!font.bold,
        align: al ? al.getAttribute('horizontal') || '' : '',
        shrink: !!al && al.getAttribute('shrinkToFit') === '1'     // 셀 서식의 "셀에 맞춤"
      });
    });
    return xfs;
  }

  /* 시트 배치 정보 (화면에 원본 배치대로 그리기 위한 것, 읽기만 한다)
   *   cw: 열 너비(px) 배열, dh: 기본 행 높이(px), rh: { 행: 높이 } (기본과 다른 행만), maxRow, maxCol
   *   st: 서식 목록 [{ f 채우기색, b 테두리(왼1 위2 오른4 아래8), z 글자 크기(px), w 굵게, a 정렬(c·l·r), k 취소선, c 글자색, h 셀에 맞춤(있을 때만 1) }]
   *   rows: { 행: [[시작 열, 끝 열, 서식 번호], ...] }  테두리나 채우기가 있는 칸을 같은 서식끼리 가로로 묶은 것
   *   tx: [[행, 열, 글자, 서식 번호, 병합 열 수, 병합 행 수], ...]
   *   ar: [[열1, x1, 행1, y1, 열2, x2, 행2, y2, 64], ...]  교차 구간의 반원(원호 도형)이 놓인 네모. 그 네모에 꼭 맞는 타원의 위쪽 절반을 그린다
   *   cn: [[열1, x1, 행1, y1, 열2, x2, 행2, y2, 표시], ...]  연결선(칸 안 위치는 px). 표시: 시작 화살 1, 끝 화살 2, 점선 4, 좌우 뒤집힘 8, 상하 뒤집힘 16, 꺾은선 32
   */
  var THEME = ['#FFFFFF', '#000000', '#E7E6E6', '#44546A', '#4472C4', '#ED7D31', '#A5A5A5', '#FFC000', '#5B9BD5', '#70AD47'];
  var INDEXED = { 8: '#000000', 9: '#FFFFFF', 10: '#FF0000', 11: '#00FF00', 12: '#0000FF', 13: '#FFFF00', 22: '#C0C0C0', 23: '#808080', 26: '#FFFFCC', 27: '#CCFFFF', 31: '#CCCCFF', 41: '#CCFFFF', 42: '#CCFFCC', 43: '#FFFF99', 44: '#99CCFF', 45: '#FF99CC', 46: '#CC99FF', 47: '#FFCC99', 55: '#969696' };
  function cssColor(c) {
    if (!c) return null;
    if (c.charAt(0) === '#') return c;
    var m = /^(theme|indexed):(\d+)$/.exec(c);
    if (!m) return null;
    return (m[1] === 'theme' ? THEME[Number(m[2])] : INDEXED[Number(m[2])]) || null;
  }
  function parseLayout(text, styles, cells, connectors) {
    var root = parseXml(text, '시트').documentElement;
    var fp = child(root, 'sheetFormatPr');
    var defW = fp && fp.getAttribute('defaultColWidth') ? Number(fp.getAttribute('defaultColWidth')) : 9;
    var dh = Math.round((fp && fp.getAttribute('defaultRowHeight') ? Number(fp.getAttribute('defaultRowHeight')) : 15) * 4 / 3);
    var widths = {}, maxCol = 0, maxRow = 0;
    eachChild(child(root, 'cols'), 'col', function (c) {
      var a = parseInt(c.getAttribute('min'), 10) - 1, b = Math.min(parseInt(c.getAttribute('max'), 10) - 1, 200);
      var w = c.getAttribute('hidden') === '1' ? 0 : Math.round(Number(c.getAttribute('width')) * 7);
      for (var i = a; i <= b; i++) widths[i] = w;
    });
    var stIndex = {}, st = [];
    function styleNo(s) {
      var o = { f: cssColor(s.fill), b: s.border || 0, z: Math.round((s.size || 11) * 4 / 3), w: s.bold ? 1 : 0, a: s.align === 'center' || s.align === 'centerContinuous' ? 'c' : s.align === 'right' ? 'r' : s.align === 'left' ? 'l' : '', k: s.strike ? 1 : 0, c: cssColor(s.color) };
      if (o.c === '#000000') o.c = null;
      if (o.f === '#FFFFFF') o.f = null;
      if (s.shrink) o.h = 1;
      var key = JSON.stringify(o);
      if (stIndex[key] === undefined) { stIndex[key] = st.length; st.push(o); }
      return stIndex[key];
    }
    var rows = {}, rh = {}, styleAt = {}, contAt = {}, hasText = {};
    cells.forEach(function (c) { hasText[c.row + ':' + c.col] = true; });
    var rowNo = 0;
    eachChild(child(root, 'sheetData'), 'row', function (row) {
      rowNo = parseInt(row.getAttribute('r'), 10) || rowNo + 1;
      if (row.getAttribute('ht')) { var h = Math.round(Number(row.getAttribute('ht')) * 4 / 3); if (h !== dh) rh[rowNo] = h; }
      if (row.getAttribute('hidden') === '1') rh[rowNo] = 0;
      var col = -1, runs = [];
      eachChild(row, 'c', function (c) {
        var ref = c.getAttribute('r');
        col = ref ? columnIndex(ref) : col + 1;
        var s = styles[parseInt(c.getAttribute('s'), 10) || 0];
        if (!s) return;
        var no = styleNo(s);
        styleAt[rowNo + ':' + col] = no;
        if (s.align === 'centerContinuous') contAt[rowNo + ':' + col] = true;
        if (!st[no].f && !st[no].b) return;
        var lastRun = runs[runs.length - 1];
        // 테두리가 없는 칸(채우기만)이나 위·아래 테두리만 있는 칸은 옆 칸과 묶는다
        if (lastRun && lastRun[1] === col - 1 && lastRun[2] === no && !(st[no].b & 5)) lastRun[1] = col;
        else runs.push([col, col, no]);
        if (col > maxCol) maxCol = col;
      });
      if (runs.length) { rows[rowNo] = runs; if (rowNo > maxRow) maxRow = rowNo; }
    });
    var span = {};
    eachChild(child(root, 'mergeCells'), 'mergeCell', function (m) {
      var p = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(m.getAttribute('ref') || '');
      if (p) span[p[2] + ':' + columnIndex(p[1])] = [columnIndex(p[3]) - columnIndex(p[1]) + 1, Number(p[4]) - Number(p[2]) + 1];
    });
    var tx = [];
    cells.forEach(function (c) {
      var text = typeof c.value === 'string' ? c.value : String(c.value);
      if (!text.trim()) return;
      var sp = span[c.row + ':' + c.col] || [1, 1], no = styleAt[c.row + ':' + c.col];
      // "선택 영역의 가운데로" 정렬: 오른쪽으로 이어지는 빈 칸까지를 한 범위로 본다
      if (contAt[c.row + ':' + c.col] && sp[0] === 1) { var w = 1; while (contAt[c.row + ':' + (c.col + w)] && !hasText[c.row + ':' + (c.col + w)]) w++; sp = [w, 1]; }
      tx.push([c.row, c.col, text, no === undefined ? styleNo({}) : no, sp[0], sp[1]]);
      if (c.row > maxRow) maxRow = c.row;
      if (c.col + sp[0] - 1 > maxCol) maxCol = c.col + sp[0] - 1;
    });
    var px = function (emu) { return Math.round(emu / 9525); };
    // 교차 구간의 반원(ar)은 연결선(cn)과 따로 둔다: 배관을 찾는 계산은 연결선만 본다. 표시 64
    var ar = connectors.filter(function (c) { return c.arc; }).map(function (c) {
      return [c.from.col, px(c.from.colOff), c.from.row, px(c.from.rowOff), c.to.col, px(c.to.colOff), c.to.row, px(c.to.rowOff), 64];
    });
    var cn = connectors.filter(function (c) { return !c.arc; }).map(function (c) {
      if (c.to.row > maxRow) maxRow = c.to.row;
      if (c.to.col > maxCol) maxCol = c.to.col;
      return [c.from.col, px(c.from.colOff), c.from.row, px(c.from.rowOff), c.to.col, px(c.to.colOff), c.to.row, px(c.to.rowOff),
        (c.arrowAtStart ? 1 : 0) | (c.arrowAtEnd ? 2 : 0) | (c.dashed ? 4 : 0) | (c.flipH ? 8 : 0) | (c.flipV ? 16 : 0) | (c.bent ? 32 : 0)];
    });
    var cw = [], defPx = Math.round(defW * 7);
    for (var i = 0; i <= maxCol + 1; i++) cw.push(widths[i] === undefined ? defPx : widths[i]);
    return { cw: cw, dh: dh, rh: rh, maxRow: maxRow, maxCol: maxCol, st: st, rows: rows, tx: tx, cn: cn, ar: ar };
  }

  // 공유 문자열: 글자 + (모든 글자에 취소선이 있는지)
  function parseStrings(text) {
    var list = [];
    if (!text) return list;
    eachChild(parseXml(text, 'sharedStrings.xml').documentElement, 'si', function (si) {
      var runs = 0, struck = 0;
      eachChild(si, 'r', function (r) {
        var t = child(r, 't');
        if (!t || !t.textContent.trim()) return;
        runs++;
        var pr = child(r, 'rPr');
        if (pr && isOn(child(pr, 'strike'))) struck++;
      });
      list.push({ text: richText(si), strike: runs > 0 && runs === struck });
    });
    return list;
  }

  function parseCells(text, strings, styles) {
    var data = child(parseXml(text, '시트').documentElement, 'sheetData');
    var cells = [], rowNo = 0;
    eachChild(data, 'row', function (row) {
      rowNo = parseInt(row.getAttribute('r'), 10) || rowNo + 1;
      var col = -1;
      eachChild(row, 'c', function (c) {
        var ref = c.getAttribute('r');
        col = ref ? columnIndex(ref) : col + 1;
        var type = c.getAttribute('t'), v = child(c, 'v'), value = null, strike = false;
        if (type === 'inlineStr') { var is = child(c, 'is'); value = is ? richText(is) : null; }
        else if (v) {
          var raw = v.textContent;
          if (type === 's') { var s = strings[parseInt(raw, 10)]; if (s) { value = s.text; strike = s.strike; } }
          else if (type === 'b') value = raw === '1';
          else if (type === 'str' || type === 'e') value = raw;
          else { var n = Number(raw); value = raw !== '' && isFinite(n) ? n : raw; }
        }
        if (value === null || value === undefined || value === '') return;
        var st = styles[parseInt(c.getAttribute('s'), 10) || 0] || {};
        cells.push({
          row: rowNo, col: col, value: value, formula: !!child(c, 'f'),
          strike: strike || !!st.strike, color: st.color || null, fill: st.fill || null
        });
      });
    });
    return cells;
  }

  // 화살표·연결선: 시작/끝 셀 위치 (행은 1부터, 열은 0부터)
  function parseConnectors(text) {
    var list = [];
    if (!text) return list;
    var root = parseXml(text, 'drawing.xml').documentElement;
    function point(el) {
      return {
        col: parseInt(child(el, 'col').textContent, 10), colOff: parseInt(child(el, 'colOff').textContent, 10) || 0,
        row: parseInt(child(el, 'row').textContent, 10) + 1, rowOff: parseInt(child(el, 'rowOff').textContent, 10) || 0
      };
    }
    for (var an = root.firstElementChild; an; an = an.nextElementSibling) {
      var from = child(an, 'from'), to = child(an, 'to'), cx = child(an, 'cxnSp');
      // 교차 구간의 반원: 선이 다른 선을 넘어가는 자리에 올려 둔 원호 도형(위쪽 반원, 흰색으로 채워 아래 선을 가린다). 사용자 요구 2026-12-30
      var arcSp = from && to && !cx ? child(an, 'sp') : null, arcGeom = arcSp && child(arcSp, 'spPr') ? child(child(arcSp, 'spPr'), 'prstGeom') : null;
      if (arcGeom && arcGeom.getAttribute('prst') === 'arc') { list.push({ from: point(from), to: point(to), arc: true }); continue; }
      if (!from || !to || !cx) continue;
      var spPr = child(cx, 'spPr'), ln = spPr ? child(spPr, 'ln') : null, xfrm = spPr ? child(spPr, 'xfrm') : null;
      var head = ln ? child(ln, 'headEnd') : null, tail = ln ? child(ln, 'tailEnd') : null;
      list.push({
        from: point(from), to: point(to),
        arrowAtStart: !!head && head.getAttribute('type') !== 'none' && !!head.getAttribute('type'),
        arrowAtEnd: !!tail && tail.getAttribute('type') !== 'none' && !!tail.getAttribute('type'),
        dashed: !!(ln && child(ln, 'prstDash') && child(ln, 'prstDash').getAttribute('val') !== 'solid'),
        flipH: !!xfrm && xfrm.getAttribute('flipH') === '1', flipV: !!xfrm && xfrm.getAttribute('flipV') === '1',
        bent: !!(spPr && child(spPr, 'prstGeom') && /^bent/.test(child(spPr, 'prstGeom').getAttribute('prst') || ''))
      });
    }
    return list;
  }

  // 반환: { sheets: [{ name, hidden, cells: [...], connectors: [...] }] }
  function readWorkbook(buf) {
    var entries = listEntries(buf);
    function text(name) { return entries[name] ? readText(buf, entries, name) : Promise.resolve(null); }
    return Promise.all([
      text('xl/workbook.xml'), text('xl/_rels/workbook.xml.rels'), text('xl/sharedStrings.xml'), text('xl/styles.xml')
    ]).then(function (t) {
      if (!t[0] || !t[1]) throw new Error('엑셀 통합 문서 구조를 찾지 못했습니다.');
      var strings = parseStrings(t[2]), styles = parseStyles(t[3]);
      var targets = {};
      var rels = parseXml(t[1], 'workbook.xml.rels').getElementsByTagNameNS('*', 'Relationship');
      for (var i = 0; i < rels.length; i++) targets[rels[i].getAttribute('Id')] = rels[i].getAttribute('Target');

      var wbDoc = parseXml(t[0], 'workbook.xml');
      var sheetEls = wbDoc.getElementsByTagNameNS('*', 'sheet');
      // 인쇄영역(시트 순서 → 범위). 엑셀에서 인쇄영역 밖에 적어 둔 여백 메모를 가려내는 데 쓴다. 범위가 여러 개면 모두를 감싸는 범위로 본다
      var areas = {}, names = wbDoc.getElementsByTagNameNS('*', 'definedName');
      for (var d = 0; d < names.length; d++) {
        if (names[d].getAttribute('name') !== '_xlnm.Print_Area' || names[d].getAttribute('localSheetId') === null) continue;
        var re = /\$([A-Z]+)\$(\d+)(?::\$([A-Z]+)\$(\d+))?(?=,|$)/g, hit, box = null;
        while ((hit = re.exec(names[d].textContent || ''))) {
          var c1 = columnIndex(hit[1] + '1'), r1 = Number(hit[2]), c2 = hit[3] ? columnIndex(hit[3] + '1') : c1, r2 = hit[4] ? Number(hit[4]) : r1;
          box = box ? { c1: Math.min(box.c1, c1), r1: Math.min(box.r1, r1), c2: Math.max(box.c2, c2), r2: Math.max(box.r2, r2) } : { c1: c1, r1: r1, c2: c2, r2: r2 };
        }
        if (box) areas[names[d].getAttribute('localSheetId')] = box;
      }
      var jobs = [];
      for (var k = 0; k < sheetEls.length; k++) {
        (function (el, order) {
          var rid = el.getAttributeNS(REL_NS, 'id') || el.getAttribute('r:id');
          var path = resolvePath('xl/workbook.xml', targets[rid] || '');
          var sheet = { name: el.getAttribute('name'), hidden: !!el.getAttribute('state') && el.getAttribute('state') !== 'visible', cells: [], connectors: [] };
          var relPath = path.replace(/([^\/]+)$/, '_rels/$1.rels');
          jobs.push(Promise.all([text(path), text(relPath)]).then(function (s) {
            if (!s[0]) return sheet;
            sheet.cells = parseCells(s[0], strings, styles);
            var drawing = null;
            if (s[1]) {
              var srels = parseXml(s[1], '시트 관계').getElementsByTagNameNS('*', 'Relationship');
              for (var j = 0; j < srels.length; j++) {
                if (/\/drawing$/.test(srels[j].getAttribute('Type'))) drawing = resolvePath(path, srels[j].getAttribute('Target'));
              }
            }
            return text(drawing || '').then(function (d) {
              sheet.connectors = parseConnectors(d);
              try { sheet.layout = parseLayout(s[0], styles, sheet.cells, sheet.connectors); } catch (e) { sheet.layout = null; }
              sheet.connectors = sheet.connectors.filter(function (c) { return !c.arc; });      // 반원은 배치(layout.ar)에만 둔다 — 배관을 찾는 계산은 연결선만 본다
              if (sheet.layout && areas[order]) sheet.layout.pa = areas[order];
              return sheet;
            });
          }));
        })(sheetEls[k], k);
      }
      return Promise.all(jobs);
    }).then(function (sheets) { return { sheets: sheets }; });
  }

  function columnName(index) {
    var s = '';
    for (var n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s;
    return s;
  }

  KIP.xlsx = { readFirstSheet: readFirstSheet, readWorkbook: readWorkbook, columnName: columnName };
})(window.KIP = window.KIP || {});
