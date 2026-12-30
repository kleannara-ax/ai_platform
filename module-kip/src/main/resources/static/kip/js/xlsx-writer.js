/*
 * xlsx-writer.js — 확정 설계를 원본 엑셀 파일에 반영해 새 파일로 내보낸다 (외부 라이브러리 없음)
 *
 *   방식(사용자 결정 2026-12-04): 사용자가 올린 원본 파일 전체를 그대로 복사하고, 변경한 시트만 고친다.
 *     - 고치지 않는 파일(다른 시트·그림·인쇄 설정 등)은 압축된 바이트 그대로 옮긴다.
 *     - 고치는 것: 대상 시트의 XML, 그 시트의 그림(연결선) XML, 서식 목록(styles.xml), 인쇄 영역(workbook.xml), 메모 위치.
 *     - 양식·색은 바꾸지 않는다. 새 칸의 서식은 같은 시트의 기존 설비 상자·유입원/유출처 상자 칸에서 복사하고 테두리만 자리에 맞춘다.
 *     - 변경 표시(색·굵게 등)는 하지 않는다. 기존 칸과 같은 모양으로 적는다.
 *
 *   시트 하나를 고치는 순서(patchSheet) — 화면의 설비 배치(sheet-editor.js buildScene)와 같은 계산을 쓴다.
 *     1) 기존 문구 고치기: 확정 설계에서 바뀐 배관 유량·(필요시), 기존 설비 정보 수정
 *     2) 행 삽입: 신규 설비 자리만큼 아래 행·병합·인쇄 영역·나눔선·연결선을 내린다
 *     3) 삽입한 행에 신규 설비 상자, 유입원·유출처 상자, 물질·유량 문구를 적는다
 *     4) 연결선: 신규 상자 자리를 지나던 화살표를 빼고, 화면에서 그린 선을 직선 연결선으로 옮긴다
 *
 *   확장(영향 받는 모든 시트 내려받기): build(buf, fileName, sheetNames) 의 sheetNames 에 시트를 더 넣으면 된다.
 *   시트 고르기는 targetsFor(req) 한 곳에서 한다.
 */
(function (KIP) {
  'use strict';

  var NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  var NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  var XML_HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';
  var EMU = 9525, ROW_PT = 12;

  /* ================= ZIP 읽기·쓰기 ================= */

  function readZip(buf) {
    var v = new DataView(buf), i = buf.byteLength - 22;
    for (; i >= 0 && i >= buf.byteLength - 22 - 65535; i--) if (v.getUint32(i, true) === 0x06054b50) break;
    if (i < 0 || v.getUint32(i, true) !== 0x06054b50) throw new Error('엑셀(.xlsx) 파일 형식이 아닙니다.');
    var count = v.getUint16(i + 10, true), off = v.getUint32(i + 16, true), dec = new TextDecoder('utf-8'), list = [], byName = {};
    if (off === 0xFFFFFFFF) throw new Error('지원하지 않는 대용량(ZIP64) 파일입니다.');
    for (var n = 0; n < count; n++) {
      if (v.getUint32(off, true) !== 0x02014b50) throw new Error('파일 목록을 읽지 못했습니다(손상된 파일).');
      var nameLen = v.getUint16(off + 28, true), e = {
        flags: v.getUint16(off + 8, true), method: v.getUint16(off + 10, true), time: v.getUint16(off + 12, true), date: v.getUint16(off + 14, true),
        crc: v.getUint32(off + 16, true), csize: v.getUint32(off + 20, true), usize: v.getUint32(off + 24, true),
        attr: v.getUint32(off + 38, true), local: v.getUint32(off + 42, true), nameBytes: new Uint8Array(buf.slice(off + 46, off + 46 + nameLen))
      };
      e.name = dec.decode(e.nameBytes);
      list.push(e); byName[e.name] = e;
      off += 46 + nameLen + v.getUint16(off + 30, true) + v.getUint16(off + 32, true);
    }
    return { buf: buf, list: list, byName: byName };
  }
  function rawData(zip, e) {
    var v = new DataView(zip.buf), start = e.local + 30 + v.getUint16(e.local + 26, true) + v.getUint16(e.local + 28, true);
    return new Uint8Array(zip.buf, start, e.csize);
  }
  function readText(zip, name) {
    var e = zip.byName[name];
    if (!e) return Promise.resolve(null);
    var blob = new Blob([rawData(zip, e)]);
    if (e.method === 0) return blob.text();
    if (e.method !== 8) return Promise.reject(new Error('지원하지 않는 압축 방식입니다.'));
    return new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  }
  var CRC = null;
  function crc32(u8) {
    if (!CRC) { CRC = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; } }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < u8.length; i++) crc = CRC[(crc ^ u8[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function deflate(u8) {
    return new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  // changed: { 파일 이름: 새 내용(문자열) }. 나머지는 압축된 그대로 옮긴다.
  function writeZip(zip, changed, drop) {
    var enc = new TextEncoder(), jobs = zip.list.filter(function (e) { return !(drop && drop[e.name]); }).map(function (e) {
      if (changed[e.name] === undefined) return Promise.resolve({ e: e, data: rawData(zip, e), method: e.method, crc: e.crc, usize: e.usize });
      var raw = enc.encode(changed[e.name]);
      return deflate(raw).then(function (d) { return { e: e, data: d, method: 8, crc: crc32(raw), usize: raw.length }; });
    });
    return Promise.all(jobs).then(function (items) {
      var parts = [], central = [], pos = 0;
      items.forEach(function (it) {
        var name = it.e.nameBytes, flags = it.e.flags & ~8, h = new DataView(new ArrayBuffer(30));
        h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, flags, true); h.setUint16(8, it.method, true);
        h.setUint16(10, it.e.time, true); h.setUint16(12, it.e.date, true); h.setUint32(14, it.crc, true);
        h.setUint32(18, it.data.length, true); h.setUint32(22, it.usize, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
        var c = new DataView(new ArrayBuffer(46));
        c.setUint32(0, 0x02014b50, true); c.setUint16(4, 45, true); c.setUint16(6, 20, true); c.setUint16(8, flags, true); c.setUint16(10, it.method, true);
        c.setUint16(12, it.e.time, true); c.setUint16(14, it.e.date, true); c.setUint32(16, it.crc, true);
        c.setUint32(20, it.data.length, true); c.setUint32(24, it.usize, true); c.setUint16(28, name.length, true);
        c.setUint32(38, it.e.attr, true); c.setUint32(42, pos, true);
        parts.push(h.buffer, name, it.data);
        central.push(c.buffer, name);
        pos += 30 + name.length + it.data.length;
      });
      var csize = 0;
      central.forEach(function (x) { csize += x.byteLength; });
      var end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054b50, true); end.setUint16(8, items.length, true); end.setUint16(10, items.length, true);
      end.setUint32(12, csize, true); end.setUint32(16, pos, true);
      return new Blob(parts.concat(central, [end.buffer]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    });
  }

  // 새 엑셀 파일 만들기. files: { 파일 이름: 내용(문자열) }
  function create(files) {
    var enc = new TextEncoder();
    return writeZip({ list: Object.keys(files).map(function (n) { return { name: n, nameBytes: enc.encode(n), flags: 0x800, time: 0, date: 33, attr: 0 }; }) }, files);
  }

  /* ================= XML 도우미 ================= */

  function parse(text, name) {
    var doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error(name + ' 내용을 해석하지 못했습니다.');
    return doc;
  }
  function serialize(doc) { return XML_HEAD + new XMLSerializer().serializeToString(doc.documentElement); }
  function kid(el, name) { if (!el) return null; for (var c = el.firstElementChild; c; c = c.nextElementSibling) if (c.localName === name) return c; return null; }
  function kids(el, name) { var out = []; if (el) for (var c = el.firstElementChild; c; c = c.nextElementSibling) if (!name || c.localName === name) out.push(c); return out; }
  function empty(el) { while (el.firstChild) el.removeChild(el.firstChild); }
  function colName(i) { return KIP.xlsx.columnName(i); }
  function colIdx(s) { var n = 0; for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64); return n - 1; }
  function splitRef(ref) { var m = /^\$?([A-Z]+)\$?(\d+)$/.exec(ref || ''); return m ? { c: colIdx(m[1]), r: Number(m[2]) } : null; }
  function norm(s) { return String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim(); }
  // "A1:B3" 같은 범위 문자열의 행 번호를 옮긴다
  function shiftRefs(str, fn) {
    return String(str).replace(/(\$?[A-Z]{1,3}\$?)(\d+)/g, function (m, a, r) { return a + fn(Number(r)); });
  }

  // 수식 안의 같은 시트 셀 참조(A1, $B$2, A1:C3)의 행 번호를 옮긴다. 글자("...")와 다른 시트 참조(시트!A1)는 그대로 둔다.
  function shiftFormula(f, fn) {
    return String(f).replace(/("[^"]*")|('[^']*'!\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?)|([A-Za-z_][A-Za-z0-9_.]*!\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?)|(\$?[A-Z]{1,3}\$?)(\d+)(?![A-Za-z0-9_(.])/g,
      function (m, str, quoted, other, col, row, off, all) {
        if (str || quoted || other) return m;
        if (off > 0 && /[A-Za-z0-9_.]/.test(all.charAt(off - 1))) return m;
        return col + fn(Number(row));
      });
  }

  /* ================= 서식 목록(styles.xml) ================= */

  var SIDES = [['left', 1], ['right', 4], ['top', 2], ['bottom', 8]];
  function StyleBook(text) {
    var doc = parse(text, 'styles.xml'), root = doc.documentElement, ser = new XMLSerializer();
    var el = { fonts: kid(root, 'fonts'), fills: kid(root, 'fills'), borders: kid(root, 'borders'), xfs: kid(root, 'cellXfs') };
    var list = { fonts: kids(el.fonts, 'font'), fills: kids(el.fills, 'fill'), borders: kids(el.borders, 'border'), xfs: kids(el.xfs, 'xf') };
    var idx = { fonts: {}, fills: {}, borders: {}, xfs: {} }, cache = {}, added = 0;
    function key(x) { return ser.serializeToString(x); }
    Object.keys(list).forEach(function (k) { list[k].forEach(function (x, i) { var s = key(x); if (idx[k][s] === undefined) idx[k][s] = i; }); });
    function add(k, x) {
      var s = key(x);
      if (idx[k][s] !== undefined) return idx[k][s];
      el[k].appendChild(x); list[k].push(x); idx[k][s] = list[k].length - 1; added++;
      return list[k].length - 1;
    }
    function on(side) { return !!side && !!side.getAttribute('style') && side.getAttribute('style') !== 'none'; }
    function num(x, a) { return x ? parseInt(x.getAttribute(a), 10) || 0 : 0; }
    function mask(s) {
      var b = list.borders[num(list.xfs[s], 'borderId')], m = 0;
      SIDES.forEach(function (sd) { if (on(kid(b, sd[0]))) m |= sd[1]; });
      return m;
    }
    function fillOf(s) {
      var f = list.fills[num(list.xfs[s], 'fillId')], pf = kid(f, 'patternFill');
      return pf && pf.getAttribute('patternType') && pf.getAttribute('patternType') !== 'none' ? f : null;
    }
    function fillKey(s) { var f = fillOf(s); return f ? key(f) : 'none'; }
    function fillHex(s) { var f = fillOf(s), c = f && kid(kid(f, 'patternFill'), 'fgColor'), rgb = c && c.getAttribute('rgb'); return rgb ? '#' + rgb.slice(-6).toUpperCase() : null; }
    // 기본 선 모양: 이 파일에서 처음 나오는 테두리 선
    var lineStyle = 'thin', lineColor = null;
    list.borders.some(function (b) { return SIDES.some(function (sd) { var c = kid(b, sd[0]); if (!on(c)) return false; lineStyle = c.getAttribute('style'); lineColor = kid(c, 'color'); return true; }); });
    function sideStyle(s, name) { var c = kid(list.borders[num(list.xfs[s], 'borderId')], name); return on(c) ? c.getAttribute('style') : ''; }
    // bs: 켜는 변의 선 굵기 [왼, 위, 오른, 아래] (없으면 바탕 서식의 선을 따른다)
    function borderWith(base, m, bs) {
      var b = base.cloneNode(true), style = null, color = null;
      SIDES.forEach(function (sd) { var c = kid(b, sd[0]); if (on(c) && !style) { style = c.getAttribute('style'); color = kid(c, 'color') ? kid(c, 'color').cloneNode(true) : null; } });
      if (!style) { style = lineStyle; color = lineColor ? lineColor.cloneNode(true) : null; }
      SIDES.forEach(function (sd, i) {
        var c = kid(b, sd[0]);
        if (!c) {
          c = doc.createElementNS(NS, sd[0]);
          var next = null;
          ['right', 'top', 'bottom', 'diagonal', 'vertical', 'horizontal'].slice(i).some(function (nm) { next = kid(b, nm); return !!next; });
          b.insertBefore(c, next);
        }
        var want = bs ? bs[{ left: 0, top: 1, right: 2, bottom: 3 }[sd[0]]] : '';
        if (m & sd[1]) {
          if (on(c) && want && c.getAttribute('style') !== want) c.setAttribute('style', want);
          else if (!on(c)) { empty(c); c.setAttribute('style', want || style); if (color) c.appendChild(color.cloneNode(true)); else { var col = doc.createElementNS(NS, 'color'); col.setAttribute('indexed', '64'); c.appendChild(col); } }
        } else if (on(c) || c.firstChild) { c.removeAttribute('style'); empty(c); }
      });
      return b;
    }
    // 서식 s 를 바탕으로 일부만 바꾼 새 서식 번호.
    //   o.border 테두리(왼1 위2 오른4 아래8) · o.fill 'none' 또는 '#RRGGBB' · o.h 가로 정렬 · o.v 세로 정렬 · o.wrap 줄바꿈 · o.shrink 셀에 맞춤 · o.size 글자 크기(pt) · o.strike 취소선 · o.color 글자색
    function variant(s, o) {
      if (!list.xfs[s]) s = 0;
      var ck = s + '|' + JSON.stringify(o);
      if (cache[ck] !== undefined) return cache[ck];
      var x = list.xfs[s].cloneNode(true);
      if (o.border !== undefined && (o.bs || o.border !== mask(s))) {
        x.setAttribute('borderId', add('borders', borderWith(list.borders[num(x, 'borderId')], o.border, o.bs))); x.setAttribute('applyBorder', '1');
      }
      if (o.fill === 'none') { if (fillOf(s)) { x.setAttribute('fillId', '0'); x.setAttribute('applyFill', '1'); } }
      else if (o.fill && fillHex(s) !== o.fill.toUpperCase()) {
        var f = doc.createElementNS(NS, 'fill'), pf = doc.createElementNS(NS, 'patternFill'), fg = doc.createElementNS(NS, 'fgColor'), bg = doc.createElementNS(NS, 'bgColor');
        pf.setAttribute('patternType', 'solid'); fg.setAttribute('rgb', 'FF' + o.fill.slice(1).toUpperCase()); bg.setAttribute('indexed', '64');
        pf.appendChild(fg); pf.appendChild(bg); f.appendChild(pf);
        x.setAttribute('fillId', add('fills', f)); x.setAttribute('applyFill', '1');
      }
      if (o.size) {
        var font = list.fonts[num(x, 'fontId')].cloneNode(true), sz = kid(font, 'sz');
        if (!sz) { sz = doc.createElementNS(NS, 'sz'); font.insertBefore(sz, font.firstChild); }
        sz.setAttribute('val', String(o.size));
        x.setAttribute('fontId', add('fonts', font)); x.setAttribute('applyFont', '1');
      }
      if (o.strike) {
        var sf = list.fonts[num(x, 'fontId')].cloneNode(true);
        if (!kid(sf, 'strike')) {
          // 글꼴 요소 순서: b, i, strike, ... (엑셀이 쓰는 순서를 따른다)
          var before = null;
          kids(sf).some(function (y) { if (y.localName !== 'b' && y.localName !== 'i') { before = y; return true; } return false; });
          sf.insertBefore(doc.createElementNS(NS, 'strike'), before);
        } else { kid(sf, 'strike').removeAttribute('val'); }
        x.setAttribute('fontId', add('fonts', sf)); x.setAttribute('applyFont', '1');
      }
      if (o.color) {       // 글자색 'RRGGBB'
        var cf = list.fonts[num(x, 'fontId')].cloneNode(true), oldC = kid(cf, 'color'), nc = doc.createElementNS(NS, 'color'), after = null;
        if (oldC) cf.removeChild(oldC);
        nc.setAttribute('rgb', 'FF' + o.color);
        kids(cf).some(function (y) { if (['name', 'family', 'charset', 'scheme'].indexOf(y.localName) !== -1) { after = y; return true; } return false; });
        cf.insertBefore(nc, after);
        x.setAttribute('fontId', add('fonts', cf)); x.setAttribute('applyFont', '1');
      }
      if (o.h !== undefined || o.v !== undefined || o.wrap !== undefined || o.shrink !== undefined) {
        var al = kid(x, 'alignment');
        if (!al) { al = doc.createElementNS(NS, 'alignment'); x.insertBefore(al, x.firstChild); }
        if (o.h !== undefined) { if (o.h) al.setAttribute('horizontal', o.h); else al.removeAttribute('horizontal'); }
        if (o.v !== undefined) al.setAttribute('vertical', o.v);
        if (o.wrap !== undefined) { if (o.wrap) { al.setAttribute('wrapText', '1'); al.removeAttribute('shrinkToFit'); } else al.removeAttribute('wrapText'); }
        if (o.shrink) { al.setAttribute('shrinkToFit', '1'); al.removeAttribute('wrapText'); }
        x.setAttribute('applyAlignment', '1');
      }
      return cache[ck] = add('xfs', x);
    }
    return {
      mask: mask, fillKey: fillKey, variant: variant, sideStyle: sideStyle, changed: function () { return added > 0; },
      text: function () { Object.keys(el).forEach(function (k) { el[k].setAttribute('count', String(list[k].length)); }); return serialize(doc); }
    };
  }

  /* ================= 시트 XML ================= */

  var AFTER_MERGE = ['phoneticPr', 'conditionalFormatting', 'dataValidations', 'hyperlinks', 'printOptions', 'pageMargins', 'pageSetup', 'headerFooter', 'rowBreaks', 'colBreaks',
    'customProperties', 'cellWatches', 'ignoredErrors', 'smartTags', 'drawing', 'legacyDrawing', 'legacyDrawingHF', 'picture', 'oleObjects', 'controls', 'webPublishItems', 'tableParts', 'extLst'];
  function SheetDoc(text) {
    var doc = parse(text, '시트'), root = doc.documentElement, data = kid(root, 'sheetData');
    var rows = {}, orig = {}, origCols = {}, colStyle = {}, merges = [], formulas = 0, rowPt = ROW_PT;
    kids(kid(root, 'cols'), 'col').forEach(function (c) {
      var a = parseInt(c.getAttribute('min'), 10) - 1, b = Math.min(parseInt(c.getAttribute('max'), 10) - 1, 300), s = parseInt(c.getAttribute('style'), 10) || 0;
      for (var i = a; i <= b; i++) colStyle[i] = s;
    });
    function load() {
      rows = {};
      var rowNo = 0;
      kids(data, 'row').forEach(function (row) {
        rowNo = parseInt(row.getAttribute('r'), 10) || rowNo + 1;
        var o = rows[rowNo] = { el: row, cells: {} }, col = -1;
        kids(row, 'c').forEach(function (c) { var p = splitRef(c.getAttribute('r')); col = p ? p.c : col + 1; o.cells[col] = c; });
      });
    }
    load();
    Object.keys(rows).forEach(function (r) {
      origCols[r] = Object.keys(rows[r].cells).map(Number);
      origCols[r].forEach(function (c) { orig[r + ':' + c] = parseInt(rows[r].cells[c].getAttribute('s'), 10) || 0; });
    });
    var mergeEl = kid(root, 'mergeCells');
    function readMerges() {
      merges = kids(mergeEl, 'mergeCell').map(function (m) {
        var p = String(m.getAttribute('ref')).split(':'), a = splitRef(p[0]), b = splitRef(p[1] || p[0]);
        return a && b ? { r1: a.r, c1: a.c, r2: b.r, c2: b.c } : null;
      }).filter(Boolean);
    }
    readMerges();
    var origMerges = merges.slice();

    function row(n) {
      if (rows[n]) return rows[n];
      var el = doc.createElementNS(NS, 'row');
      el.setAttribute('r', String(n)); el.setAttribute('ht', String(rowPt)); el.setAttribute('customHeight', '1');
      data.appendChild(el);       // 문서에 바로 붙인다(행 삽입 때 문서에서 다시 읽으므로, 안 붙이면 사라진다). 순서는 text() 에서 맞춘다
      return rows[n] = { el: el, cells: {}, fresh: true };
    }
    function cell(n, c) {
      var o = row(n);
      if (!o.cells[c]) { var el = doc.createElementNS(NS, 'c'); el.setAttribute('r', colName(c) + n); o.cells[c] = el; o.el.appendChild(el); }
      return o.cells[c];
    }
    var touched = [];      // 글자를 새로 적었거나 취소선을 그은 칸(내려받는 파일에서 파란색으로 적는다)
    function setText(n, c, str) {
      var el = cell(n, c);
      if (str !== null && str !== undefined && String(str) !== '') touched.push(el);
      empty(el);
      str = String(str === null || str === undefined ? '' : str);
      if (!str) { el.removeAttribute('t'); return; }
      el.setAttribute('t', 'inlineStr');
      var is = doc.createElementNS(NS, 'is'), t = doc.createElementNS(NS, 't');
      t.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
      t.textContent = str; is.appendChild(t); el.appendChild(is);
    }
    return {
      // 원본(행 삽입 전) 칸의 서식 번호. 칸이 없으면 그 열의 기본 서식.
      os: function (r, c) { var s = orig[r + ':' + c]; return s === undefined ? (colStyle[c] || 0) : s; },
      has: function (r, c) { return orig[r + ':' + c] !== undefined; },
      origCols: function (r) { return origCols[r] || []; },
      origMergeAt: function (r, c) { return origMerges.filter(function (m) { return r >= m.r1 && r <= m.r2 && c >= m.c1 && c <= m.c2; })[0] || null; },
      origMerges: function () { return origMerges; },
      exists: function (n) { return !!rows[n]; },
      setRowPt: function (pt) { rowPt = pt; },       // 삽입하는 행의 높이(pt)
      formulas: function () { return formulas; },
      setStyle: function (n, c, s) { cell(n, c).setAttribute('s', String(s)); },
      setText: setText,
      mark: function (n, c) { touched.push(cell(n, c)); },
      // 내려받는 파일의 글자색: 이번에 바뀐 칸은 파란색, 나머지는 모두 검정색(사용자 요구 2026-12-29). 시스템에 저장된 원본은 그대로다
      recolor: function (st, blue, black) {
        Object.keys(rows).forEach(function (n) {
          var o = rows[n];
          Object.keys(o.cells).forEach(function (c) {
            var el = o.cells[c], s = parseInt(el.getAttribute('s'), 10) || 0, hit = touched.indexOf(el) !== -1;
            if (!hit && !el.firstChild) return;      // 글자 없는 칸은 그대로 둔다
            el.setAttribute('s', String(st.variant(s, { color: hit ? blue : black })));
          });
        });
      },
      // 원본 좌표의 칸 글자(공유 문자열은 읽지 않는다 — 글자 비교는 배치 데이터로 한다)
      merge: function (r1, c1, r2, c2) {
        if (r1 === r2 && c1 === c2) return false;
        if (merges.some(function (m) { return r1 <= m.r2 && r2 >= m.r1 && c1 <= m.c2 && c2 >= m.c1; })) return false;
        if (!mergeEl) {
          mergeEl = doc.createElementNS(NS, 'mergeCells');
          var next = null;
          AFTER_MERGE.some(function (nm) { next = kid(root, nm); return !!next; });
          root.insertBefore(mergeEl, next);
        }
        var m = doc.createElementNS(NS, 'mergeCell');
        m.setAttribute('ref', colName(c1) + r1 + ':' + colName(c2) + r2);
        mergeEl.appendChild(m); merges.push({ r1: r1, c1: c1, r2: r2, c2: c2 });
        return true;
      },
      // 행 삽입: fn(원래 행) = 새 행
      shift: function (fn) {
        kids(data, 'row').forEach(function (rowEl) {
          var r = parseInt(rowEl.getAttribute('r'), 10), n = fn(r);
          if (n === r) return;
          rowEl.setAttribute('r', String(n));
          kids(rowEl, 'c').forEach(function (c) { var p = splitRef(c.getAttribute('r')); if (p) c.setAttribute('r', colName(p.c) + n); });
        });
        // 수식(인쇄 영역 밖의 계산 칸 등): 참조하는 행도 같이 옮긴다
        Array.prototype.forEach.call(data.getElementsByTagNameNS(NS, 'f'), function (fe) {
          formulas++;
          if (fe.textContent) fe.textContent = shiftFormula(fe.textContent, fn);
          if (fe.getAttribute('ref')) fe.setAttribute('ref', shiftRefs(fe.getAttribute('ref'), fn));
        });
        load();
        kids(mergeEl, 'mergeCell').forEach(function (m) { m.setAttribute('ref', shiftRefs(m.getAttribute('ref'), fn)); });
        readMerges();
        var dim = kid(root, 'dimension');
        if (dim) dim.setAttribute('ref', shiftRefs(dim.getAttribute('ref'), fn));
        kids(kid(root, 'rowBreaks'), 'brk').forEach(function (b) { b.setAttribute('id', String(fn(parseInt(b.getAttribute('id'), 10)))); });
        ['conditionalFormatting', 'dataValidations', 'hyperlinks', 'autoFilter'].forEach(function (nm) {
          kids(root, nm).forEach(function (x) {
            [x].concat(kids(x)).forEach(function (y) { ['sqref', 'ref'].forEach(function (a) { if (y.getAttribute(a)) y.setAttribute(a, shiftRefs(y.getAttribute(a), fn)); }); });
          });
        });
      },
      text: function () {
        var nums = Object.keys(rows).map(Number).sort(function (a, b) { return a - b; }), frag = doc.createDocumentFragment();
        empty(data);
        nums.forEach(function (n) {
          var o = rows[n];
          empty(o.el);
          Object.keys(o.cells).map(Number).sort(function (a, b) { return a - b; }).forEach(function (c) { o.el.appendChild(o.cells[c]); });
          frag.appendChild(o.el);
        });
        data.appendChild(frag);
        if (mergeEl) mergeEl.setAttribute('count', String(kids(mergeEl, 'mergeCell').length));
        var dim = kid(root, 'dimension'), p = dim && String(dim.getAttribute('ref')).split(':'), b = p && splitRef(p[1] || p[0]);
        if (b && nums.length && nums[nums.length - 1] > b.r) dim.setAttribute('ref', p[0] + ':' + colName(b.c) + nums[nums.length - 1]);
        return serialize(doc);
      }
    };
  }

  /* ================= 그림(연결선) XML ================= */

  function DrawDoc(text) {
    var doc = parse(text, 'drawing.xml'), root = doc.documentElement, all = kids(root);
    // xlsx-reader.js parseConnectors 와 같은 순서(배치 데이터 cn 의 번호와 맞는다)
    var cxn = all.filter(function (an) { return kid(an, 'from') && kid(an, 'to') && kid(an, 'cxnSp'); });
    var tmpl = cxn.filter(function (an) { var g = kid(kid(kid(an, 'cxnSp'), 'spPr'), 'prstGeom'); return g && g.getAttribute('prst') === 'straightConnector1'; })[0] || cxn[0] || null;
    var maxId = 0, dashVal = 'dash', arrow = null;
    Array.prototype.forEach.call(doc.getElementsByTagNameNS('*', 'cNvPr'), function (x) { maxId = Math.max(maxId, parseInt(x.getAttribute('id'), 10) || 0); });
    Array.prototype.some.call(doc.getElementsByTagNameNS(NS_A, 'prstDash'), function (x) { if (x.getAttribute('val') && x.getAttribute('val') !== 'solid') { dashVal = x.getAttribute('val'); return true; } return false; });
    Array.prototype.some.call(doc.getElementsByTagNameNS(NS_A, 'tailEnd'), function (x) { if (x.getAttribute('type') && x.getAttribute('type') !== 'none') { arrow = x; return true; } return false; });
    function setPoint(el, p) {
      kid(el, 'col').textContent = String(p.col); kid(el, 'colOff').textContent = String(p.colOff);
      kid(el, 'row').textContent = String(p.row); kid(el, 'rowOff').textContent = String(p.rowOff);
    }
    function end(name) {
      var x = doc.createElementNS(NS_A, 'a:' + name);
      if (arrow) Array.prototype.forEach.call(arrow.attributes, function (a) { x.setAttribute(a.name, a.value); });
      else x.setAttribute('type', 'triangle');
      return x;
    }
    return {
      ok: !!tmpl, count: cxn.length,
      shift: function (fn) {      // 그림의 행은 0부터 센다
        all.forEach(function (an) {
          ['from', 'to'].forEach(function (nm) { var r = kid(kid(an, nm), 'row'); if (r) r.textContent = String(fn(parseInt(r.textContent, 10) + 1) - 1); });
        });
      },
      remove: function (i) { if (cxn[i] && cxn[i].parentNode) cxn[i].parentNode.removeChild(cxn[i]); },
      // 직선 연결선 하나. a·b = { col, colOff, row, rowOff, x, y }(EMU), head/tail = 시작·끝 화살촉
      add: function (a, b, head, tail, dashed) {
        var an = tmpl.cloneNode(true), sp = kid(an, 'cxnSp'), spPr = kid(sp, 'spPr');
        var from = { col: Math.min(a.col, b.col), row: Math.min(a.row, b.row) }, to = { col: Math.max(a.col, b.col), row: Math.max(a.row, b.row) };
        // 왼쪽 위 → 오른쪽 아래 상자로 적고, 방향은 뒤집기로 나타낸다
        var left = a.x <= b.x ? a : b, right = a.x <= b.x ? b : a, up = a.y <= b.y ? a : b, down = a.y <= b.y ? b : a;
        from = { col: left.col, colOff: left.colOff, row: up.row, rowOff: up.rowOff };
        to = { col: right.col, colOff: right.colOff, row: down.row, rowOff: down.rowOff };
        setPoint(kid(an, 'from'), from); setPoint(kid(an, 'to'), to);
        var pr = kid(kid(sp, 'nvCxnSpPr'), 'cNvPr');
        maxId++;
        pr.setAttribute('id', String(maxId)); pr.setAttribute('name', '직선 화살표 연결선 ' + maxId); empty(pr);
        var xfrm = kid(spPr, 'xfrm');
        if (!xfrm) { xfrm = doc.createElementNS(NS_A, 'a:xfrm'); xfrm.appendChild(doc.createElementNS(NS_A, 'a:off')); xfrm.appendChild(doc.createElementNS(NS_A, 'a:ext')); spPr.insertBefore(xfrm, spPr.firstChild); }
        xfrm.removeAttribute('flipH'); xfrm.removeAttribute('flipV'); xfrm.removeAttribute('rot');
        if (b.x < a.x) xfrm.setAttribute('flipH', '1');
        if (b.y < a.y) xfrm.setAttribute('flipV', '1');
        kid(xfrm, 'off').setAttribute('x', String(Math.round(left.x))); kid(xfrm, 'off').setAttribute('y', String(Math.round(up.y)));
        kid(xfrm, 'ext').setAttribute('cx', String(Math.round(right.x - left.x))); kid(xfrm, 'ext').setAttribute('cy', String(Math.round(down.y - up.y)));
        var ln = kid(spPr, 'ln');
        if (!ln) { ln = doc.createElementNS(NS_A, 'a:ln'); var geom = kid(spPr, 'prstGeom'); spPr.insertBefore(ln, geom ? geom.nextSibling : null); }
        ['prstDash', 'custDash', 'headEnd', 'tailEnd'].forEach(function (nm) { var x = kid(ln, nm); if (x) ln.removeChild(x); });
        var ext = kid(ln, 'extLst');
        if (dashed) {
          var d = doc.createElementNS(NS_A, 'a:prstDash'), after = null;
          d.setAttribute('val', dashVal);
          ['round', 'bevel', 'miter', 'extLst'].some(function (nm) { after = kid(ln, nm); return !!after; });
          ln.insertBefore(d, after);
        }
        if (head) ln.insertBefore(end('headEnd'), ext);
        if (tail) ln.insertBefore(end('tailEnd'), ext);
        root.appendChild(an);
      },
      text: function () { return serialize(doc); }
    };
  }

  /* ================= 시트 하나 고치기 ================= */

  var EXEMPT_FILL = '#CCFFCC';     // 물질수지 미계산 시설 상자 채우기(연한 초록)
  function hex(c) { return /^#[0-9A-Fa-f]{6}$/.test(c || '') ? c.toUpperCase() : null; }
  function numText(oldText, oldAmount, now) {
    // 원래 문구에서 수치만 바꾼다(소수 자리·천 단위 쉼표는 원래 표기를 따른다)
    var done = false;
    var out = String(oldText).replace(/\d[\d,]*(?:\.\d*)?/g, function (m) {      // "594.톤/일"처럼 점만 찍힌 표기도 수치로 본다
      if (done || Math.abs(Number(m.replace(/,/g, '')) - oldAmount) > 1e-9) return m;
      done = true;
      var dec = (m.split('.')[1] || '').length, s = Number(now).toFixed(dec);
      if (Math.abs(Number(s) - now) > 1e-9) s = String(Math.round(now * 1e6) / 1e6);
      if (/,/.test(m)) { var p = s.split('.'); p[0] = p[0].replace(/\B(?=(\d{3})+$)/g, ','); s = p.join('.'); }
      return s;
    });
    return done ? out : null;
  }

  // 확정 설계에서 달라진 기존 문구: [{ cell, text }] (이 시트의 것만)
  // design: 확정 설계 대신 볼 설계(작성 중인 변경안을 미리 반영한 것). 주지 않으면 확정 설계
  function textChanges(project, fileName, sheetName, sheet, L, notes, design) {
    var d = design || project.changes.design, data = project.flowsheets, out = [], fmt = KIP.changes.fmt;
    var G0 = KIP.redistribute.graph(data), gone = d.removedEquipment || {}, nb = d.noBalance || {}, amts = KIP.redistribute.designAmounts(d);
    function txAt(cell) { var p = splitRef(cell); return p ? L.tx.filter(function (t) { return t[0] === p.r && t[1] === p.c; })[0] : null; }
    function isOn(map, blk) { return [blk.id].concat(blk.ids || []).some(function (id) { return id && (map[id] || map[G0.canon[id]]); }); }
    // 확정된 위치 이동: 이 시트가 원래 자리인 설비
    var homes = {}, idx = KIP.equipEdit ? KIP.equipEdit.index(null) : {};
    Object.keys(d.equipmentEdits || {}).forEach(function (id) { var x = idx[id]; if (x && x.moved && x.home && x.home.file === fileName && x.home.sheet === sheetName) homes[id] = x; });
    function leaves(t) { return t.sheet === sheetName && data.files[t.fi] && data.files[t.fi].fileName === fileName && (t.at || []).some(function (id) { return homes[id]; }); }
    Object.keys(homes).forEach(function (id) {
      if (homes[id].sheet !== sheetName) notes.push(id + ': ' + sheetName + ' → ' + homes[id].sheet + ' 시트로 옮겼습니다. 다른 설비의 유입원·유출처 상자에 적힌 시트 이름(' + sheetName + ')은 고치지 않았으니 확인해 주세요.');
    });
    G0.others.forEach(function (o) {
      var t = o.text, tx = leaves(t) && txAt(t.cell);
      if (tx && norm(tx[2]) === norm(t.text)) out.push({ cell: t.cell, text: tx[2], strike: true });
    });
    G0.pipes.forEach(function (p) {
      // 폐쇄한 설비에 닿는 배관: 수치는 그대로 두고 취소선을 긋는다(이 양식에서 취소선 = 삭제 표시)
      if ((p.from && gone[p.from]) || (p.to && gone[p.to])) {
        (p.texts || []).forEach(function (t) {
          if (t.group || t.sheet !== sheetName || !data.files[t.fi] || data.files[t.fi].fileName !== fileName) return;      // 묶음 문구는 아래에서 줄어든 합계로 고친다
          var tx = txAt(t.cell);
          if (tx && norm(tx[2]) === norm(t.text)) {
            // 폐쇄 전에 원본 정정으로 수치가 바뀐 배관은 그 정정된 수치로 적고 취소선을 긋는다
            var was = tx[2];
            // 합류 아래 문구(위 유출 + 중간 유입)는 중간 유입만 정정돼도 달라지므로 따로 셈한다
            if (t.amount !== null && t.amount !== undefined && (t.join || (amts[p.key] !== undefined && amts[p.key] !== null))) {
              var cv = (t.parts || t.join) ? KIP.redistribute.textAmount(t, p, amts) : amts[p.key];
              var ct = Math.abs(cv - t.amount) > 1e-9 ? numText(tx[2], t.amount, cv) : null;
              if (ct !== null && ct !== undefined) was = ct.trim();
            }
            out.push({ cell: t.cell, text: was, strike: true });
          }
          else notes.push(sheetName + ' ' + t.cell + ' "' + t.text + '": 폐쇄한 설비의 배관인데 한 칸에 다른 글자가 함께 있어 취소선을 긋지 못했습니다.');
        });
        return;
      }
      // 위치를 옮긴 설비의 원래 상자에 붙은 문구: 취소선을 긋고 수치는 새 자리에 적는다. 상대 설비 쪽 문구는 그대로 쓴다
      (p.texts || []).forEach(function (t) {
        if (!leaves(t) || (t.group && t.group.pipes[0] !== p)) return;
        var tx = txAt(t.cell);
        if (tx && norm(tx[2]) === norm(t.text)) out.push({ cell: t.cell, text: tx[2], strike: true });
        else notes.push(sheetName + ' ' + t.cell + ' "' + t.text + '": 위치를 옮긴 설비의 배관인데 한 칸에 다른 글자가 함께 있어 취소선을 긋지 못했습니다.');
      });
      var hasAmt = d.amounts[p.key] !== undefined, hasSb = d.standby[p.key] !== undefined;
      if (!hasAmt && !hasSb) return;
      var standby = hasSb ? !!d.standby[p.key] : !!p.standby, own = hasAmt ? amts[p.key] : p.orig;
      (p.texts || []).forEach(function (t) {
        if (t.sheet !== sheetName || !data.files[t.fi] || data.files[t.fi].fileName !== fileName || leaves(t)) return;
        if (t.group) return;                  // 묶음 문구는 아래에서 한 번만 고친다
        if (t.join && !standby) return;       // 합류 아래 문구는 아래에서 따로 고친다(중간 유입만 바뀌어도 달라진다)
        var text = null, now = own;
        if (standby) { if (!/필요\s?시/.test(t.text)) text = (p.material || '') + ' (필요시)'; }
        else if (now !== null && now !== undefined) {
          if (t.parts) { if (t.parts.filter(function (x) { return d.amounts[x.key] !== undefined; })[0] !== p) return; now = KIP.redistribute.textAmount(t, p, amts); }     // 합계 문구는 한 번만 고친다
          if (t.amount === null || t.amount === undefined) text = (p.material || '') + ' ' + fmt(now) + '톤/일';
          else if (Math.abs(t.amount - now) > 1e-9) { text = numText(t.text, t.amount, now); if (text === null) notes.push(sheetName + ' ' + t.cell + ' "' + t.text + '": 수치 자리를 찾지 못해 고치지 못했습니다.'); }
        }
        if (text !== null) out.push({ cell: t.cell, text: text.trim() });
      });
    });
    // 합류 아래에 적힌 문구 = 위 설비 유출 + 중간 유입
    G0.merges.forEach(function (x) {
      var p = x.main, now = {};
      if (x.sheet !== sheetName || !data.files[x.fi] || data.files[x.fi].fileName !== fileName) return;
      if (gone[p.from] || gone[p.to] || d.standby[p.key] || leaves(x.below)) return;
      Object.keys(amts).forEach(function (k) { now[k] = amts[k]; });
      x.below.join.xs.forEach(function (q) { if ((q.from && gone[q.from]) || d.removedPipes[q.key]) now[q.key] = 0; });
      [x.below].concat(x.again).forEach(function (t) {
        var v = KIP.redistribute.textAmount(t, p, now);
        if (Math.abs(t.amount - v) <= 1e-9) return;
        var text = numText(t.text, t.amount, v);
        if (text === null) notes.push(sheetName + ' ' + t.cell + ' "' + t.text + '": 수치 자리를 찾지 못해 고치지 못했습니다.');
        else out.push({ cell: t.cell, text: text.trim() });
      });
    });
    // 합류 아래 문구를 다른 시트에 한 번 더 적은 것: 같은 수치로 고친다(합류가 아닌 문구는 위에서 그 배관의 문구로 고쳤다)
    G0.repeats.forEach(function (x) {
      var t = x.text, p = x.pipe, now = {};
      if (!t.join) return;
      if (t.sheet !== sheetName || !data.files[t.fi] || data.files[t.fi].fileName !== fileName || leaves(t)) return;
      if (gone[p.from] || gone[p.to] || d.standby[p.key]) return;
      Object.keys(amts).forEach(function (k) { now[k] = amts[k]; });
      t.join.xs.forEach(function (q) { if ((q.from && gone[q.from]) || d.removedPipes[q.key]) now[q.key] = 0; });
      var v = KIP.redistribute.textAmount(t, p, now);
      if (Math.abs(t.amount - v) <= 1e-9) return;
      var text = numText(t.text, t.amount, v);
      if (text === null) notes.push(sheetName + ' ' + t.cell + ' "' + t.text + '": 수치 자리를 찾지 못해 고치지 못했습니다.');
      else out.push({ cell: t.cell, text: text.trim() });
    });
    // 여러 설비로 가는(또는 여러 설비에서 오는) 양을 묶어 적은 문구: 설비별 배관이 달라진 만큼 고친다. 배관이 모두 없어졌으면 취소선을 긋는다
    G0.groups.forEach(function (t) {
      if (t.sheet !== sheetName || !data.files[t.fi] || data.files[t.fi].fileName !== fileName || leaves(t)) return;
      var now = {}, closed = t.group.pipes.filter(function (q) { return (q.from && gone[q.from]) || (q.to && gone[q.to]); });
      Object.keys(amts).forEach(function (k) { now[k] = amts[k]; });
      t.group.pipes.forEach(function (q) { if (closed.indexOf(q) !== -1 || d.removedPipes[q.key]) now[q.key] = 0; });
      var all = closed.length === t.group.pipes.length, tx = txAt(t.cell), v = KIP.redistribute.textAmount(t, null, now);
      if (all && tx && norm(tx[2]) === norm(t.text)) { out.push({ cell: t.cell, text: tx[2], strike: true }); return; }
      if (Math.abs(t.amount - v) <= 1e-9) return;
      var text = numText(t.text, t.amount, v);
      if (text === null) notes.push(sheetName + ' ' + t.cell + ' "' + t.text + '": 수치 자리를 찾지 못해 고치지 못했습니다.');
      else out.push({ cell: t.cell, text: text.trim() });
    });
    // 기존 설비 정보 수정: 설비 상자 안에서 원래 글자와 같은 칸을 찾아 바꾼다
    var FIELDS = [['name', 1, '설비명'], ['itemNo', 2, '인허가 번호'], ['capacity', 3, '용량'], ['count', 4, '수량']];
    Object.keys(d.equipmentEdits || {}).forEach(function (id) {
      var blk = (sheet.blocks || []).filter(function (b) { return b.id === id || (b.ids || []).indexOf(id) !== -1; })[0], ed = d.equipmentEdits[id];
      if (!blk || !ed || homes[id]) return;       // 위치를 옮긴 설비는 원래 상자를 고치지 않고 취소선만 긋는다(아래)
      var box = KIP.sheetEditor.blockBox(L, sheet.header || L.header, blk);
      FIELDS.forEach(function (f) {
        if (ed[f[0]] === undefined) return;
        var old = norm((blk.lines || [])[f[1]]);
        if (old === norm(ed[f[0]])) return;
        var hit = old ? L.tx.filter(function (t) { return t[0] > box.top && t[0] <= box.bottom && t[1] >= box.left && t[1] <= box.main && norm(t[2]) === old; })[0] : null;
        if (hit) out.push({ cell: colName(hit[1]) + hit[0], text: String(ed[f[0]]) });
        else notes.push(sheetName + ' ' + id + ' ' + f[2] + ': 원본에서 "' + old + '" 칸을 찾지 못해 고치지 못했습니다.');
      });
      // 배출 번호(폐수·폐기물 등) 수정: 발생물질 칸의 번호만 바꾼다
      KIP.sheetEditor.emissionsOf(L, sheet.header || L.header, blk).forEach(function (x) {
        if (!x.field || ed[x.field] === undefined || ed[x.field] === x.code) return;
        out.push({ cell: colName(x.c) + x.r, text: x.both ? x.text.replace(x.code, function () { return String(ed[x.field]); }) : String(ed[x.field]) });
      });
    });
    // 폐쇄한 설비: 상자 안 글자에 취소선 · 물질수지 미계산 시설: 상자를 초록으로 채운다 (사용자 요구 2026-12-10)
    (sheet.blocks || []).forEach(function (blk) {
      if (blk.zone !== 'emit' && blk.zone !== 'prevent') return;
      var closed = isOn(gone, blk) || !!homes[blk.id], exempt = !closed && isOn(nb, blk);
      if (!closed && !exempt) return;
      var box = KIP.sheetEditor.blockBox(L, sheet.header || L.header, blk), r, c;
      if (closed) L.tx.forEach(function (t) {
        if (t[0] < box.top || t[0] > box.bottom || t[1] < box.left || t[1] > box.outer) return;
        var cell = colName(t[1]) + t[0], prev = out.filter(function (x) { return x.cell === cell; })[0];
        if (prev) prev.strike = true; else out.push({ cell: cell, text: t[2], strike: true });
      });
      else for (r = box.top; r <= box.bottom; r++) for (c = box.left; c <= box.main; c++) out.push({ cell: colName(c) + r, fill: EXEMPT_FILL });
      // 폐쇄 표시: 상자 밖, 오른쪽 위 모서리 옆 칸이 비어 있으면 작은 글자로 "폐쇄"라고 적는다(사용자 요구 2026-12-29 · 상자 밖으로 2026-12-30)
      if (closed && isOn(gone, blk)) {
        var tc = box.outer + 1;
        if (!L.tx.some(function (t) { return t[0] <= box.top && t[0] + (t[5] || 1) - 1 >= box.top && t[1] <= tc && t[1] + (t[4] || 1) - 1 >= tc; })) out.push({ cell: colName(tc) + box.top, text: '폐쇄', tag: true });
        else notes.push(sheetName + ' ' + blk.id + ': 상자 오른쪽 옆 칸에 다른 글자가 있어 "폐쇄" 글자를 적지 못했습니다.');
      }
    });
    // 폐쇄한 설비의 앞뒤 표기에도 취소선(사용자 요구 2026-12-29):
    //   ① 다른 설비 옆에서 폐쇄한 설비를 가리키는 유입원·유출처 상자   ② 폐쇄한 설비 옆의 유입원·유출처 상자
    var hdr = sheet.header || L.header, refFormat = KIP.sheetEditor.refFormat;
    function strikeCell(t) {
      var cell = colName(t[1]) + t[0], prev = out.filter(function (x) { return x.cell === cell && !x.tag; })[0];
      if (prev) prev.strike = true; else out.push({ cell: cell, text: t[2], strike: true });
    }
    var goneAny = Object.keys(gone).some(function (k) { return gone[k]; });
    if (goneAny && hdr && refFormat) {
      var refs = (L.refs || []).map(function (r) {
        var f = refFormat(L, hdr, r[0]), c1 = f ? f.left : r[1], c2 = f ? f.right : r[1];
        var tx = L.tx.filter(function (t) { return t[0] >= r[2] && t[0] <= r[3] && t[1] >= c1 && t[1] <= c2; }), id = '';
        tx.some(function (t) { var mm = String(t[2] || '').match(/[A-Z]-[A-Z]{2}\d{5,6}/); if (mm) id = mm[0]; return !!mm; });
        return { r1: r[2], r2: r[3], c: r[1], tx: tx, id: id, hit: false };
      });
      refs.forEach(function (r) { if (r.id && (gone[r.id] || gone[G0.canon[r.id]])) r.hit = true; });
      (sheet.flows || []).forEach(function (fl) {
        if (!fl.owner || !(gone[fl.owner] || gone[G0.canon[fl.owner]]) || (fl.dir !== 'in' && fl.dir !== 'out')) return;
        var p = splitRef(fl.cell); if (!p) return;
        var near = refs.filter(function (r) { return p.r >= r.r1 - 1 && p.r <= r.r2 + 1; }).sort(function (a, b) { return Math.abs(a.c - p.c) - Math.abs(b.c - p.c); })[0];
        if (near) near.hit = true;
      });
      // ③ 폐쇄한 설비 상자와 같은 줄에 놓인, 그 설비와 배관으로 이어진 상대 설비의 상자(유량 없이 물질 이름만 적힌 연결)
      var mates = {};
      G0.pipes.forEach(function (p) {
        if (p.from && p.to && (gone[p.from] || gone[p.to])) { (mates[p.from] = mates[p.from] || {})[p.to] = true; (mates[p.to] = mates[p.to] || {})[p.from] = true; }
      });
      (sheet.blocks || []).forEach(function (blk) {
        if (!isOn(gone, blk)) return;
        var bx = KIP.sheetEditor.blockBox(L, hdr, blk); if (!bx) return;
        var mine = {};
        [blk.id].concat(blk.ids || []).forEach(function (id) { if (!id) return; Object.keys(mates[id] || {}).concat(Object.keys(mates[G0.canon[id]] || {})).forEach(function (k) { mine[k] = true; }); });
        refs.forEach(function (r) { if (r.id && (mine[r.id] || mine[G0.canon[r.id]]) && r.r1 <= bx.bottom && r.r2 >= bx.top) r.hit = true; });
      });
      refs.forEach(function (r) { if (r.hit) r.tx.forEach(strikeCell); });
    }
    return out;
  }

  // 화면의 공정도에 보여 줄, 확정 설계로 수치가 바뀐 문구: { 셀: 글자 }
  function sheetTexts(fileName, sheet, L) {
    var m = {};
    textChanges(KIP.app.state.project, fileName, sheet.name, sheet, L, []).forEach(function (c) { if (c.text !== undefined && !c.strike) m[c.cell] = c.text; });
    return m;
  }
  // 화면의 공정도에 보여 줄 것 전부: texts { 셀: 글자 } · strikes { 셀: true } · tags [{ cell, text }] · changed { 셀: { old } }
  //   design 을 주면(작성 중인 변경안을 미리 반영한 설계) 확정 설계와 달라진 칸을 changed 에 담는다
  function sheetView(fileName, sheet, L, design) {
    var p = KIP.app.state.project;
    function read(d) {
      var o = { texts: {}, strikes: {}, tags: [] };
      textChanges(p, fileName, sheet.name, sheet, L, [], d).forEach(function (c) {
        if (c.tag) { o.tags.push(c); return; }
        if (c.text !== undefined) o.texts[c.cell] = c.text;
        if (c.strike) o.strikes[c.cell] = true;
      });
      return o;
    }
    var conf = read(null), now = design ? read(design) : conf;
    now.changed = {};
    // 이 변경안에서 취소선을 긋는 글자는 지금 확정된 수치 그대로 보여 준다
    if (design) Object.keys(now.strikes).forEach(function (cell) { if (conf.texts[cell] !== undefined && !conf.strikes[cell]) now.texts[cell] = conf.texts[cell]; });
    if (design) Object.keys(now.texts).concat(Object.keys(conf.texts)).forEach(function (cell) {
      if (now.changed[cell]) return;
      if (now.texts[cell] !== conf.texts[cell] || !!now.strikes[cell] !== !!conf.strikes[cell]) now.changed[cell] = { old: conf.texts[cell] };
    });
    return now;
  }

  // 새 연결 중 문구만 적는 것(labelCell = 시트!셀): [{ cell, r, c, text, add: true, ref: 바로 아래(없으면 위) 칸의 문구 = 서식을 따올 곳 }]
  function labelChanges(project, sheetName, L) {
    var d = project.changes.design, fmt = KIP.changes.fmt, out = [];
    (d.pipes || []).forEach(function (p) {
      var at = String(p.labelCell || ''), i = at.lastIndexOf('!');
      if (i < 0 || at.slice(0, i) !== sheetName || (d.removedPipes && d.removedPipes[p.key])) return;
      var q = splitRef(at.slice(i + 1)); if (!q) return;
      var v = d.amounts && d.amounts[p.key] !== undefined ? d.amounts[p.key] : p.amount;
      function tx(r) { return L.tx.filter(function (t) { return t[0] === r && t[1] === q.c; })[0] || null; }
      if (tx(q.r)) return;       // 이미 글자가 있는 칸에는 적지 않는다
      out.push({ cell: at.slice(i + 1), r: q.r, c: q.c, add: true, ref: tx(q.r + 1) || tx(q.r - 1), text: ((p.material || '') + ' ' + (v === null || v === undefined ? '(필요시)' : fmt(v) + '톤/일')).trim() });
    });
    return out;
  }
  function sheetLabels(fileName, sheet, L) { return labelChanges(KIP.app.state.project, sheet.name, L); }
  // 공정도 메모: 이 시트의 칸에 적을 글자. req 를 주면 작성 중인 그 요청의 메모도 넣는다
  function memoChanges(project, fileName, sheetName, req) {
    return KIP.changes.memosOf(project, req || null).filter(function (m) { return m.file === fileName && m.sheet === sheetName; }).map(function (m) {
      var q = splitRef(m.cell);
      return q ? { cell: m.cell, r: q.r, c: q.c, text: m.text, memo: true, uid: m.uid, draft: m.draft, eq: m.eq } : null;
    }).filter(Boolean);
  }
  function sheetMemos(fileName, sheetName, req) { return memoChanges(KIP.app.state.project, fileName, sheetName, req); }

  function patchSheet(S, st, D, scene, changes, notes, sheetName) {
    var L = scene.L, X = scene.X, Y = scene.Y, placed = scene.placed;
    function shift(r) { var n = r; scene.bands.forEach(function (P) { if (P.I <= r) n += P.D; }); return n; }

    // 1) 기존 문구(원본 좌표)
    changes.forEach(function (c) {
      var p = splitRef(c.cell); if (!p) return;
      if (c.add) {       // 새 문구: 서식을 따올 칸(ref)과 같은 서식·같은 병합 폭
        var span = c.ref ? c.ref[4] : 1, k;
        if (c.ref) for (k = 0; k < span; k++) S.setStyle(p.r, p.c + k, S.os(c.ref[0], p.c + k));
        if (span > 1) S.merge(p.r, p.c, p.r, p.c + span - 1);
      }
      if (c.tag) {         // 폐쇄 표시: 상자 오른쪽 옆 칸에 작은 글자로 적는다(옆 칸으로 넘쳐 보이게 줄이지 않는다)
        S.setStyle(p.r, p.c, st.variant(S.os(p.r, p.c), { size: 7, h: 'left' }));
        S.setText(p.r, p.c, c.text);
        return;
      }
      if (c.text !== undefined) S.setText(p.r, p.c, c.text);
      if (c.strike) { S.setStyle(p.r, p.c, st.variant(S.os(p.r, p.c), { strike: true })); S.mark(p.r, p.c); }
      if (c.fill) S.setStyle(p.r, p.c, st.variant(S.os(p.r, p.c), { fill: c.fill }));
    });
    if (!placed.length && !scene.links.length) return shift;

    // 2) 행 삽입 (행 높이는 화면 배치와 같게: 이 시트의 기존 유입원·유출처 상자 행 높이)
    var rowPx = scene.rowH || 16;
    S.setRowPt(Math.round(rowPx * 0.75 * 100) / 100);
    S.shift(shift);

    function fillBand(P) {
      // 삽입한 행의 바탕: 위아래로 이어지는 테두리·채우기는 이어 주고, 나머지는 빈 칸
      var I = P.I, n, cols = {}, plan = [];
      S.origCols(I - 1).concat(S.origCols(I)).forEach(function (x) { cols[x] = true; });
      Object.keys(cols).map(Number).forEach(function (x) {
        var hasA = S.has(I - 1, x), hasB = S.has(I, x), sA = S.os(I - 1, x), sB = S.os(I, x), mA = st.mask(sA), mB = st.mask(sB), fA = st.fillKey(sA), s;
        if (hasA && hasB && !(mA & 8) && !(mB & 2) && fA === st.fillKey(sB) && (mA & 5) === (mB & 5) && (fA !== 'none' || (mA & 5))) s = st.variant(sA, { border: mA & 5 });
        else if (hasB && !mB && st.fillKey(sB) === 'none') s = sB;
        else s = st.variant(hasA ? sA : sB, { border: 0, fill: 'none' });
        plan.push([x, s]);
      });
      for (n = P.bandTop; n < P.bandTop + P.D; n++) plan.forEach(function (x) { S.setStyle(n, x[0], x[1]); });
    }
    // 유입원·유출처 상자와 물질·유량 문구
    function drawRef(cn, blank) {
      var f = scene.refFmt[cn.side], isIn = cn.side === 'in', hasT = f.tRow !== undefined;
      var topRows = (f.h === 2 ? 1 : Math.round(f.h / 2)) + cn.top2, total = f.h + cn.top2 + cn.bot2, r1 = cn.row, r2 = r1 + total - 1, mid = r1 + topRows;
      var lc = f.left, rc = f.right;
      if (hasT) {
        var txc = L.tx.filter(function (t) { return t[0] === f.tRow && t[1] >= f.left && t[1] <= f.right; }).map(function (t) { return t[1]; }).sort(function (a, b) { return a - b; });
        if (txc.length > 1) { lc = txc[0]; rc = txc[txc.length - 1]; }
      }
      for (var n2 = r1; n2 <= r2; n2++) for (var c2 = f.left; c2 <= f.right; c2++) {
        var low = n2 >= mid, first = n2 === (low ? mid : r1), last = n2 === (low ? r2 : mid - 1), src, m2, o2;
        if (hasT) { src = S.os(low ? f.tRow + f.h - 1 : f.tRow, c2); m2 = st.mask(src); if (!first) m2 &= ~2; if (!last) m2 &= ~8; o2 = { border: m2 }; }
        else { src = blank; o2 = { border: (c2 === f.left ? 1 : 0) | (c2 === f.right ? 4 : 0) | (n2 === r1 ? 2 : 0) | (n2 === r2 ? 8 : 0), size: 7, h: 'center' }; }
        var two = low ? cn.bot2 : cn.top2;
        if (two) { o2.wrap = true; o2.v = 'center'; }
        else if (low && c2 === rc) o2.shrink = true;       // 우하단(설비 목적)은 "셀에 맞춤"
        S.setStyle(n2, c2, st.variant(src, o2));
      }
      var info = cn.info || {}, br = function (s) { return String(s || '').replace(/\s*~\s*/, ' ~\n'); };
      if (info.wide) {       // 설비가 아닌 상대: 이름만 상자 한 칸에 적는다
        for (var n3 = r1; n3 <= r2; n3++) for (var c3 = f.left; c3 <= f.right; c3++) S.setStyle(n3, c3, st.variant(blank, { border: (c3 === f.left ? 1 : 0) | (c3 === f.right ? 4 : 0) | (n3 === r1 ? 2 : 0) | (n3 === r2 ? 8 : 0), size: 7, h: 'center', v: 'center' }));
        S.merge(r1, f.left, r2, f.right); S.setText(r1, f.left, info.wide);
      }
      else if (lc === rc) { S.setText(r1, lc, [info.id, info.itemNo].filter(Boolean).join(' ')); S.setText(mid, lc, [info.sheet, info.purpose].filter(Boolean).join(' ')); }
      else {
        S.setText(r1, lc, cn.top2 ? br(info.id) : info.id || ''); S.setText(r1, rc, cn.top2 ? br(info.itemNo) : info.itemNo || '');
        S.setText(mid, lc, cn.bot2 ? br(info.sheet) : info.sheet || ''); S.setText(mid, rc, cn.bot2 ? br(info.purpose) : info.purpose || '');
      }
      if (cn.top2) { S.merge(r1, lc, mid - 1, lc); if (rc !== lc) S.merge(r1, rc, mid - 1, rc); }
      if (cn.bot2) { S.merge(mid, lc, r2, lc); if (rc !== lc) S.merge(mid, rc, r2, rc); }

      if (!cn.label) return;
      // 문구 자리: 유입은 상자 바로 아래, 유출은 화살표 위(유출처 상자 앞) — 같은 시트의 기존 상자에서 자리와 서식을 따온다
      var lr, c1, cEnd, tr, k;
      if (isIn) {
        lr = r2 + 1; c1 = f.left; cEnd = f.right; tr = hasT ? f.tRow + f.h : null;
        if (hasT) { var mg = S.origMergeAt(tr, f.left); if (mg && mg.r1 === mg.r2) { c1 = mg.c1; cEnd = mg.c2; } }
      } else {
        lr = r1 + Math.ceil(total / 2) - 1; c1 = Math.max(0, f.left - 4); cEnd = Math.max(c1, f.left - 2); tr = hasT ? f.tRow + Math.ceil(f.h / 2) - 1 : null;
        if (hasT) {
          var cand = S.origMerges().filter(function (q) { return q.r1 === tr && q.r2 === tr && q.c2 < f.left && q.c2 >= f.left - 3; })[0];
          if (cand) { c1 = cand.c1; cEnd = cand.c2; }
        }
      }
      var hasStyle = hasT && L.tx.some(function (t) { return t[0] === tr && t[1] >= c1 && t[1] <= cEnd; }) || (hasT && !!S.origMergeAt(tr, c1));
      for (k = c1; k <= cEnd; k++) S.setStyle(lr, k, hasStyle ? S.os(tr, k) : st.variant(blank, { h: 'right' }));
      S.merge(lr, c1, lr, cEnd);
      S.setText(lr, hasStyle || c1 === cEnd ? c1 : c1, cn.label);
    }
    scene.bands.forEach(function (P) { if (P.link) fillBand(P); });
    scene.links.forEach(function (cn) { drawRef(cn, st.variant(S.os(cn.bx.top, cn.bx.left), { border: 0, fill: 'none', h: '' })); });

    placed.forEach(function (P) {
      var I = P.I, e = P.e, bx = P.slot.boxA, A = P.slot.A, top = P.boxTop, bot = P.boxBottom, n, c;

      fillBand(P);
      var blank = st.variant(S.os(bx.top, bx.left), { border: 0, fill: 'none', h: '' });

      // 3-1) 신규 설비 상자: 위 설비(A) 상자의 칸 서식을 복사하고 테두리만 자리에 맞춘다
      var strip = !!bx.hasStrip, color = hex(e.color) || undefined, bodyTop = top + (strip ? 1 : 0);
      var zs = (P.cells || []).map(function (z) { return { key: z.key, label: z.label, code: z.code, r1: top + Math.round((z.y1 - P.px.top) / rowPx), r2: top + Math.round((z.y2 - P.px.top) / rowPx) - 1 }; });
      zs.forEach(function (z, i) { z.r1 = i ? zs[i - 1].r2 + 1 : bodyTop; if (i === zs.length - 1) z.r2 = bot; if (z.r2 < z.r1) z.r2 = z.r1; });
      // 발생물질 칸의 글자 자리: 원본처럼 이름과 번호를 위아래 두 행에 나눠 적는다(칸이 한 행뿐이면 한 줄로)
      var sideText = {};
      zs.forEach(function (z) {
        var rowsZ = z.r2 - z.r1 + 1, r0 = z.r1 + Math.max(0, Math.floor((rowsZ - (z.code ? 2 : 1)) / 2));
        if (rowsZ < 2 || !z.code) sideText[r0] = z.label + (z.code ? ' ' + z.code : '');
        else { sideText[r0] = z.label; sideText[r0 + 1] = z.code; }
      });
      function srcRow(j) { return j <= 5 && bx.top + j <= bx.bottom ? bx.top + j : Math.min(bx.top + 1, bx.bottom); }
      // 선 굵기: 바깥 테두리와 안쪽 구분선을 위 설비 상자에서 읽는다
      var a1 = Math.min(bx.top + 1, bx.bottom), thick = st.sideStyle(S.os(a1, bx.left), 'left') || 'medium';
      var thin = (bx.outer > bx.main && (st.sideStyle(S.os(a1, bx.main), 'right') || st.sideStyle(S.os(a1, bx.main + 1), 'left'))) || 'thin';
      // 본체 글자 줄의 서식: 위 설비 상자에서 글자가 적힌 줄을 차례로 따른다(설비 목적 줄은 작은 글자 등)
      var aRows = [];
      L.tx.forEach(function (t) { if (t[0] > bx.top && t[0] <= bx.bottom && t[1] >= bx.left && t[1] <= bx.main && aRows.indexOf(t[0]) === -1) aRows.push(t[0]); });
      aRows.sort(function (p, q) { return p - q; });
      for (n = top; n <= bot; n++) for (c = bx.left; c <= bx.outer; c++) {
        var j = n - top, m = 0, o = {}, mainC = zs.length ? bx.main : bx.outer;      // 발생물질 칸이 없으면(비대상 설비) 상자 하나로 쓴다
        var bs = [c === bx.left ? thick : thin, n === top ? thick : thin, c === bx.outer ? thick : thin, n === bot ? thick : thin];
        if (strip && j === 0) {
          m = 2 | 8 | (c === bx.left ? 1 : 0) | (c === bx.outer ? 4 : 0);
          o = { border: m, bs: bs, fill: color };
          S.setStyle(n, c, st.variant(S.os(bx.top, c), o));
        } else if (c <= mainC) {
          m = (c === bx.left ? 1 : 0) | (c === mainC ? 4 : 0) | (n === top || (strip && j === 1) ? 2 : 0) | (n === bot ? 8 : 0);
          o = { border: m, bs: bs, fill: color };
          if (j >= 1 && j <= 5) o.h = 'centerContinuous';
          S.setStyle(n, c, st.variant(S.os(j >= 1 && j <= 5 && aRows[j - 1] ? aRows[j - 1] : srcRow(j), c), o));
        } else {
          var z = zs.filter(function (q) { return n >= q.r1 && n <= q.r2; })[0] || zs[zs.length - 1];
          m = (c === bx.main + 1 ? 1 : 0) | (c === bx.outer ? 4 : 0) | (n === z.r1 ? 2 : 0) | (n === z.r2 ? 8 : 0);
          // 폐기물 칸만 흰색, 나머지 발생물질 칸은 설비 색
          // 글자 줄은 가로로 병합하고 '셀에 맞춤'으로 한 줄에 넣는다(칸이 좁아 줄바꿈하면 잘린다)
          o = { border: m, bs: bs, fill: z.key === '폐기물' ? 'none' : (color || hex(A.fill) || undefined), h: 'center', wrap: false };
          if (sideText[n]) o.shrink = true;
          S.setStyle(n, c, st.variant(S.os(Math.min(bx.top + (strip ? 1 : 0), bx.bottom), c), o));
        }
      }
      var idCol = Math.max(bx.left, Math.min(bx.main, (splitRef(A.cell) || { c: bx.left }).c));
      S.setText(top, idCol, e.id || '');
      [e.permitName, e.name, e.itemNo || '????', e.capacity, e.count].forEach(function (t, i) { if (t && top + 1 + i <= bot) S.setText(top + 1 + i, bx.left, t); });
      if (bx.outer > bx.main) Object.keys(sideText).forEach(function (r) { S.merge(Number(r), bx.main + 1, Number(r), bx.outer); S.setText(Number(r), bx.main + 1, sideText[r]); });

      // 3-2) 유입원·유출처 상자와 물질·유량 문구
      P.conns.forEach(function (cn) { drawRef(cn, blank); });

      // 경유해 들어오는 배관의 문구: 신규 상자 바로 위, 화살표 오른쪽
      var viaX = P.viaX === undefined ? (P.px.left + P.px.main) / 2 : P.viaX;
      (P.via || []).filter(function (p) { return p.to === e.id; }).forEach(function (p, i) {
        var rowN = top - 1 - i, vc = 0, src = blank, oc = splitRef(String(p.via || '').split('!').pop());
        if (rowN < P.bandTop) return;
        while (vc < X.length - 2 && X[vc + 1] <= viaX) vc++;
        vc = Math.min(vc + 1, X.length - 2);      // 화살표 바로 오른쪽 열(원본 문구와 같은 자리)
        if (oc && S.has(oc.r, oc.c)) src = st.variant(S.os(oc.r, oc.c), { border: 0, fill: 'none', h: 'left' });
        S.setStyle(rowN, vc, src);
        S.setText(rowN, vc, (p.material || '') + (p.amount === null || p.amount === undefined ? '' : ' ' + KIP.changes.fmt(p.amount) + '톤/일'));
      });
    });

    // 4) 연결선
    if (!D || !D.ok) { notes.push(sheetName + ': 원본 시트에 연결선이 없어 화살표는 넣지 못했습니다.'); return shift; }
    D.shift(shift);
    Object.keys(scene.handled).forEach(function (i) { D.remove(Number(i)); });
    function at(p) {
      var c = 0, n = 1;
      while (c < X.length - 2 && X[c + 1] <= p[0]) c++;
      while (n < Y.length - 2 && Y[n + 1] <= p[1]) n++;
      return { col: c, colOff: Math.round((p[0] - X[c]) * EMU), row: n - 1, rowOff: Math.round((p[1] - Y[n]) * EMU), x: p[0] * EMU, y: p[1] * EMU };
    }
    scene.lines.forEach(function (ln) {
      var pts = ln.pts.filter(function (p, i) { return !i || Math.abs(p[0] - ln.pts[i - 1][0]) > 0.5 || Math.abs(p[1] - ln.pts[i - 1][1]) > 0.5; });
      for (var i = 0; i < pts.length - 1; i++) D.add(at(pts[i]), at(pts[i + 1]), i === 0 && !!(ln.flags & 1), i === pts.length - 2 && !!(ln.flags & 2), !!(ln.flags & 4));
    });
    return shift;
  }

  /* ================= 파일 만들기 ================= */

  function resolvePath(base, target) {
    if (target.charAt(0) === '/') return target.slice(1);
    var parts = base.split('/');
    parts.pop();
    target.split('/').forEach(function (seg) { if (seg === '..') parts.pop(); else if (seg !== '.') parts.push(seg); });
    return parts.join('/');
  }

  // 올린 파일이 시스템에 등록된 공정도와 같은 판인지: 연결선과 글자 자리를 비교한다(다르면 행·화살표가 어긋난다)
  function sameLayout(a, L) {
    if (!a) return false;
    var cn = L.all ? L.all.cn : L.cn, tx = L.all ? L.all.tx : L.tx;      // 화면용 배치는 인쇄영역 밖·숨긴 행을 뺀 것이라, 거르기 전 것과 견준다
    if (JSON.stringify(a.cn) !== JSON.stringify(cn)) return false;
    if (a.tx.length !== tx.length) return false;
    return a.tx.every(function (t, i) { return t[0] === tx[i][0] && t[1] === tx[i][1] && t[2] === tx[i][2]; });
  }

  // buf: 원본 파일, fileName: 시스템에 등록된 파일 이름, sheetNames: 고칠 시트 이름들
  // 반환: Promise<{ blob, sheets: [고친 시트], notes: [확인할 점] }>
  function build(buf, fileName, sheetNames) {
    var project = KIP.app.state.project, zip = readZip(buf), notes = [], changed = {}, done = [], drop = {}, moved = [];
    var file = project.flowsheets && project.flowsheets.files.filter(function (f) { return f.fileName === fileName; })[0];
    if (!file) return Promise.reject(new Error('시스템에 "' + fileName + '" 공정도가 없습니다.'));
    return Promise.all([readText(zip, 'xl/workbook.xml'), readText(zip, 'xl/_rels/workbook.xml.rels'), readText(zip, 'xl/styles.xml'), KIP.xlsx.readWorkbook(buf)]).then(function (t) {
      if (!t[0] || !t[1] || !t[2]) throw new Error('엑셀 통합 문서 구조를 찾지 못했습니다.');
      var wbText = t[0], st = StyleBook(t[2]), wb = t[3], targets = {};
      kids(parse(t[1], 'workbook.xml.rels').documentElement, 'Relationship').forEach(function (r) { targets[r.getAttribute('Id')] = r.getAttribute('Target'); });
      var sheetEls = Array.prototype.slice.call(parse(wbText, 'workbook.xml').getElementsByTagNameNS('*', 'sheet'));
      var chain = Promise.resolve();
      sheetNames.forEach(function (name) {
        chain = chain.then(function () {
          var no = -1;
          sheetEls.forEach(function (el, i) { if (el.getAttribute('name') === name) no = i; });
          var sheet = file.sheets.filter(function (s) { return s.name === name; })[0], L = (KIP.FLOWSHEET_LAYOUT || {})[fileName + '|' + name];
          if (no < 0) throw new Error('올린 파일에 "' + name + '" 시트가 없습니다. 다른 파일을 고르신 것 같습니다.');
          if (!sheet || !L) throw new Error('"' + name + '" 시트의 배치 정보가 시스템에 없습니다.');
          var read = wb.sheets.filter(function (s) { return s.name === name; })[0];
          if (!sameLayout(read && read.layout, L)) throw new Error('올린 파일의 "' + name + '" 시트가 시스템에 등록된 공정도와 다릅니다.\n시스템에 불러온 것과 같은 판의 원본 파일을 올려 주세요.');
          var el = sheetEls[no], rid = el.getAttribute('r:id') || el.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
          var path = resolvePath('xl/workbook.xml', targets[rid] || ''), relPath = path.replace(/([^\/]+)$/, '_rels/$1.rels');
          return Promise.all([readText(zip, path), readText(zip, relPath)]).then(function (s) {
            if (!s[0]) throw new Error('"' + name + '" 시트 내용을 읽지 못했습니다.');
            var rel = { drawing: null, comments: null, vml: null };
            if (s[1]) kids(parse(s[1], '시트 관계').documentElement, 'Relationship').forEach(function (r) {
              var type = r.getAttribute('Type') || '', p = resolvePath(path, r.getAttribute('Target'));
              if (/\/drawing$/.test(type)) rel.drawing = p; else if (/\/comments$/.test(type)) rel.comments = p; else if (/\/vmlDrawing$/.test(type)) rel.vml = p;
            });
            return Promise.all([readText(zip, rel.drawing || ''), readText(zip, rel.comments || ''), readText(zip, rel.vml || '')]).then(function (x) {
              var scene = KIP.sheetEditor.exportScene(fileName, name);
              if (!scene) throw new Error('"' + name + '" 시트의 배치를 만들지 못했습니다.');
              var S = SheetDoc(s[0]), D = x[0] ? DrawDoc(x[0]) : null;
              if (D && D.count !== (L.all ? L.all.cn : L.cn).length) throw new Error('올린 파일의 "' + name + '" 시트 연결선 수가 시스템에 등록된 것과 다릅니다.');
              var shift = patchSheet(S, st, D, scene, textChanges(project, fileName, name, sheet, L, notes).concat(labelChanges(project, name, L)).concat(memoChanges(project, fileName, name, null)), notes, name);
              S.recolor(st, '0000FF', '000000');
              changed[path] = S.text();
              scene.linkMiss.forEach(function (t) { notes.push(name + ' ' + t + ': 새 배관의 상자를 놓을 자리를 찾지 못했습니다.'); });
              if ((scene.placed.length || scene.links.length) && D && D.ok) changed[rel.drawing] = D.text();
              if (scene.bands.length) {
                moved.push(name);
                // 메모(있을 때): 붙어 있는 칸을 따라 내린다
                if (x[1]) changed[rel.comments] = x[1].replace(/(<comment\b[^>]*\bref=")([A-Z]+)(\d+)(")/g, function (m, a, c, r, z) { return a + c + shift(Number(r)) + z; });
                if (x[2]) changed[rel.vml] = x[2].replace(/(<x:Row>)(\d+)(<\/x:Row>)/g, function (m, a, r, z) { return a + (shift(Number(r) + 1) - 1) + z; })
                  .replace(/(<x:Anchor>)([^<]*)(<\/x:Anchor>)/g, function (m, a, v, z) {
                    var p = v.split(',').map(function (q) { return q.trim(); });
                    if (p.length === 8) { p[2] = String(shift(Number(p[2]) + 1) - 1); p[6] = String(shift(Number(p[6]) + 1) - 1); }
                    return a + p.join(', ') + z;
                  });
                // 인쇄 영역·반복 행 등 이 시트를 가리키는 이름
                wbText = wbText.replace(/(<definedName\b[^>]*>)([^<]*)(<\/definedName>)/g, function (m, a, body, z) {
                  var lid = /localSheetId="(\d+)"/.exec(a);
                  if (lid ? Number(lid[1]) !== no : body.indexOf(name) === -1) return m;
                  var out = body.replace(/(![^,]*)/g, function (part) {
                    return part.replace(/(\$?[A-Z]{1,3}\$)(\d+)/g, function (q, c, r) { return c + shift(Number(r)); })
                      .replace(/(!\$?)(\d+)(:\$?)(\d+)/g, function (q, p1, r1, p2, r2) { return p1 + shift(Number(r1)) + p2 + shift(Number(r2)); });
                  });
                  return a + out + z;
                });
              }
              done.push(name);
            });
          });
        });
      });
      return chain.then(function () {
        if (st.changed()) changed['xl/styles.xml'] = st.text();
        if (wbText !== t[0]) changed['xl/workbook.xml'] = wbText;
        if (!moved.length) return writeZip(zip, changed, drop);
        // 행을 옮긴 파일: 계산 순서 목록(calcChain)은 옛 칸을 가리키므로 빼 둔다(엑셀이 열 때 다시 만든다).
        // 다른 시트의 수식이 옮긴 시트를 가리키면 그 수식은 고치지 않으므로 알려 준다.
        var others = zip.list.filter(function (e) { return /^xl\/worksheets\/[^\/]+\.xml$/.test(e.name) && changed[e.name] === undefined; });
        return Promise.all([readText(zip, '[Content_Types].xml'), Promise.all(others.map(function (e) { return readText(zip, e.name); }))]).then(function (r) {
          if (zip.byName['xl/calcChain.xml']) {
            drop['xl/calcChain.xml'] = true;
            if (r[0]) changed['[Content_Types].xml'] = r[0].replace(/<Override\b[^>]*PartName="\/xl\/calcChain\.xml"[^>]*\/>/, '');
            changed['xl/_rels/workbook.xml.rels'] = t[1].replace(/<Relationship\b[^>]*\/calcChain"[^>]*\/>/, '');
          }
          moved.forEach(function (nm) {
            var hit = r[1].some(function (x) { return x && x.indexOf('<f') !== -1 && new RegExp('<f[^>]*>[^<]*' + nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(x); });
            if (hit) notes.push('다른 시트의 수식이 "' + nm + '" 시트의 칸을 참조합니다. 이 시트의 행이 아래로 밀렸으니 그 수식의 참조를 확인해 주세요.');
          });
          return writeZip(zip, changed, drop);
        });

      });
    }).then(function (blob) { return { blob: blob, sheets: done, notes: notes }; });
  }

  // 표만 든 새 엑셀을 만든다. sheets: [{ name, rows: [[값, …], …](첫 줄 = 열 이름), width(열 너비, 없으면 18) }]  반환: Promise<Blob>
  function tables(sheets) {
    var X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', REL = NS + 'officeDocument/2006/relationships', PKG = NS + 'package/2006/', MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    // 엑셀이 읽지 못하는 제어문자는 뺀다
    function t(v) { return KIP.util.esc(String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')); }
    function cell(v, c, r) {
      if (v === null || v === undefined || v === '') return '';
      var ref = '<c r="' + KIP.xlsx.columnName(c) + (r + 1) + '"';
      return typeof v === 'number' && isFinite(v) ? ref + '><v>' + v + '</v></c>' : ref + ' t="inlineStr"><is><t xml:space="preserve">' + t(v) + '</t></is></c>';
    }
    var files = {
      '[Content_Types].xml': X + '<Types xmlns="' + PKG + 'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + MIME + 'sheet.main+xml"/>' +
        sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + MIME + 'worksheet+xml"/>'; }).join('') + '</Types>',
      '_rels/.rels': X + '<Relationships xmlns="' + PKG + 'relationships"><Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml': X + '<workbook xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + REL + '"><sheets>' + sheets.map(function (s, i) { return '<sheet name="' + t(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>',
      'xl/_rels/workbook.xml.rels': X + '<Relationships xmlns="' + PKG + 'relationships">' + sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="' + REL + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '</Relationships>'
    };
    sheets.forEach(function (s, i) {
      var n = s.rows[0].length;
      files['xl/worksheets/sheet' + (i + 1) + '.xml'] = X + '<worksheet xmlns="' + NS + 'spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="' + n + '" width="' + (s.width || 18) + '" customWidth="1"/></cols><sheetData>' +
        s.rows.map(function (row, r) { return '<row r="' + (r + 1) + '">' + row.map(function (v, c) { return cell(v, c, r); }).join('') + '</row>'; }).join('') + '</sheetData></worksheet>';
    });
    return create(files);
  }

  // 이 변경 요청으로 고친 시트: [{ file, sheets: [시트 이름] }]
  //   지금은 "변경한 시트"만 — 신규 설비를 놓은 시트, 없으면(기존 설비·배관만 고친 요청) 고친 문구가 있는 시트.
  //   나중에 "영향 받는 모든 시트"로 넓힐 때는 여기에 시트를 더 넣는다(all = true 는 그 준비).
  function targetsFor(req, all) {
    var project = KIP.app.state.project, d = project.changes.design, data = project.flowsheets, map = {}, order = [];
    function add(file, sheet) { if (!file || !sheet) return; if (!map[file]) { map[file] = []; order.push(file); } if (map[file].indexOf(sheet) === -1) map[file].push(sheet); }
    (d.equipment || []).forEach(function (e) { if (e.request === req.uid && e.place) add(e.place.file, e.place.sheet); });
    if (!order.length || all) {
      var keys = {};
      ((req.summary && req.summary.rows) || []).forEach(function (r) { keys[r.key] = true; });
      if (data) KIP.redistribute.graph(data).pipes.forEach(function (p) {
        (p.texts || []).forEach(function (t) { if ((keys[p.key] || (t.group && keys[t.group.key])) && data.files[t.fi]) add(data.files[t.fi].fileName, t.sheet); });
      });
      var idx = KIP.equipEdit ? KIP.equipEdit.index(null) : {};
      Object.keys(req.editEquipment || {}).forEach(function (id) { if (idx[id] && !idx[id].isNew) add(idx[id].file, idx[id].sheet); });
    }
    // 공정도 메모를 적은 시트
    (req.memos || []).forEach(function (m) { add(m.file, m.sheet); });
    // 기존 설비끼리 새로 이은 배관: 양 끝 설비가 있는 시트
    (d.pipes || []).forEach(function (p) { if (p.request === req.uid) KIP.sheetEditor.linkSheets(p).forEach(function (x) { add(x.file, x.sheet); }); });
    // 문구만 적는 새 연결: 문구를 적는 시트
    (d.pipes || []).forEach(function (p) {
      var at = String(p.labelCell || ''), i = at.lastIndexOf('!');
      if (p.request !== req.uid || i < 0 || !data) return;
      data.files.forEach(function (f) { if (f.sheets.some(function (s) { return s.name === at.slice(0, i); })) add(f.fileName, at.slice(0, i)); });
    });
    // 위치를 옮긴 설비: 원래 시트와 새 시트
    var idx2 = KIP.equipEdit ? KIP.equipEdit.index(null) : {};
    Object.keys(req.editEquipment || {}).forEach(function (id) {
      var mv = req.editEquipment[id].move, x = idx2[id];
      if (!mv || !x) return;
      if (x.home) add(x.home.file, x.home.sheet);
      add(x.file, x.sheet);
    });
    var G0 = data ? KIP.redistribute.graph(data) : null, marked = {};
    (req.removeEquipment || []).forEach(function (id) { marked[id] = true; });
    Object.keys(req.noBalance || {}).forEach(function (id) { marked[id] = true; });
    if (G0 && Object.keys(marked).length) {
      data.files.forEach(function (f) { f.sheets.forEach(function (s) {
        if (s.hidden) return;
        (s.blocks || []).forEach(function (b) { if ([b.id].concat(b.ids || []).some(function (id) { return id && (marked[id] || marked[G0.canon[id]]); })) add(f.fileName, s.name); });
      }); });
      G0.pipes.forEach(function (p) {
        if (!((p.from && (req.removeEquipment || []).indexOf(p.from) !== -1) || (p.to && (req.removeEquipment || []).indexOf(p.to) !== -1))) return;
        (p.texts || []).forEach(function (t) { if (data.files[t.fi]) add(data.files[t.fi].fileName, t.sheet); });
      });
    }
    return order.map(function (f) { return { file: f, sheets: map[f] }; });
  }

  function download(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  // 서버가 보관한 원본 엑셀을 받아, 바뀐 시트만 고친 새 파일을 내려받는다
  function pickAndExport(fileName, sheetNames) {
    KIP.server.fetchOriginal(fileName).then(function (buf) { return build(buf, fileName, sheetNames); }).then(function (res) {
      download(res.blob, fileName.replace(/\.xlsx$/i, '') + ' (변경안 반영).xlsx');
      if (res.notes.length) window.alert('파일을 만들었습니다. 아래 항목은 반영하지 못했으니 엑셀에서 직접 확인해 주세요.\n\n' + res.notes.join('\n'));
    }).catch(function (err) { window.alert('엑셀 파일을 만들지 못했습니다.\n\n' + (err && err.message ? err.message : err)); });
  }

  /* ---------- 확정 전 변경안(시나리오·작업본)의 시트만 내려받기 (사용자 요구 2026-12-30) ----------
   * 확정한 변경안은 파일 전체를 내려받지만, 임시저장한 시나리오나 작성 중인 변경안은 고친 시트만 든 파일을 내려받는다.
   * 그 변경안을 "확정했다고 가정한" 임시 자료를 만들어 같은 계산(build)으로 시트를 고친 뒤 다른 시트를 뺀다.
   * 임시 자료는 내려받는 동안만 쓰고 저장하지 않는다(state.exporting 인 동안 server.js 가 저장·동기화를 미룬다). */
  function unx(s) { return String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&'); }
  function attr(tag, name) { var m = new RegExp('(?:^|\\s)' + name + '="([^"]*)"').exec(tag); return m ? unx(m[1]) : null; }
  // blob: 만든 엑셀, keep: 남길 시트 이름들. 반환: Promise<{ blob, notes }>
  function keepSheets(blob, keep) {
    return blob.arrayBuffer().then(function (buf) {
      var zip = readZip(buf);
      return Promise.all([readText(zip, 'xl/workbook.xml'), readText(zip, 'xl/_rels/workbook.xml.rels'), readText(zip, '[Content_Types].xml')]).then(function (t) {
        var wb = t[0], rels = t[1], ct = t[2], changed = {}, drop = {}, notes = [], gone = [], newIdx = {}, n = 0, kept = [];
        var targets = {};
        (rels.match(/<Relationship\b[^>]*\/>/g) || []).forEach(function (r) { targets[attr(r, 'Id')] = { tag: r, target: attr(r, 'Target') }; });
        (wb.match(/<sheet\b[^>]*\/>/g) || []).forEach(function (tag, i) {
          var name = attr(tag, 'name'), rid = attr(tag, 'r:id');
          if (keep.indexOf(name) !== -1) { newIdx[i] = n++; kept.push(resolvePath('xl/workbook.xml', (targets[rid] || {}).target || '')); return; }
          newIdx[i] = -1; gone.push(name);
          wb = wb.replace(tag, '');
          var rel = targets[rid];
          if (!rel) return;
          var path = resolvePath('xl/workbook.xml', rel.target || '');
          rels = rels.replace(rel.tag, '');
          drop[path] = true; drop[path.replace(/([^\/]+)$/, '_rels/$1.rels')] = true;
          ct = ct.replace(new RegExp('<Override\\b[^>]*PartName="/' + path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"[^>]*/>'), '');
        });
        if (!n) throw new Error('남길 시트를 파일에서 찾지 못했습니다.');
        // 이름 정의(인쇄영역 등): 뺀 시트의 것은 지우고, 남는 시트의 번호는 새 순서로 바꾼다
        wb = wb.replace(/<definedName\b([^>]*)>([\s\S]*?)<\/definedName>/g, function (all, a, body) {
          var m = /localSheetId="(\d+)"/.exec(a), txt = unx(body);
          if (gone.some(function (g) { return txt.indexOf("'" + g.replace(/'/g, "''") + "'!") !== -1 || txt.indexOf(g + '!') !== -1; })) return '';
          if (!m) return all;
          if (newIdx[m[1]] === undefined || newIdx[m[1]] < 0) return '';
          return all.replace(m[0], 'localSheetId="' + newIdx[m[1]] + '"');
        }).replace(/<definedNames>\s*<\/definedNames>/, '');
        wb = wb.replace(/<workbookView\b[^>]*\/>/g, function (v) { return v.replace(/\s(activeTab|firstSheet)="\d+"/g, ''); });
        // 계산 순서 목록은 옛 시트 번호를 가리키므로 뺀다(엑셀이 열 때 다시 만든다)
        if (zip.byName['xl/calcChain.xml']) {
          drop['xl/calcChain.xml'] = true;
          ct = ct.replace(/<Override\b[^>]*PartName="\/xl\/calcChain\.xml"[^>]*\/>/, '');
          rels = rels.replace(/<Relationship\b[^>]*\/calcChain"[^>]*\/>/, '');
        }
        changed['xl/workbook.xml'] = wb; changed['xl/_rels/workbook.xml.rels'] = rels; changed['[Content_Types].xml'] = ct;
        return Promise.all(kept.map(function (p) { return readText(zip, p); })).then(function (xs) {
          var hit = gone.filter(function (g) { return xs.some(function (x) { return x && new RegExp('<f[^>]*>[^<]*' + KIP.util.esc(g).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'?!").test(x); }); });
          if (hit.length) notes.push('이 시트의 수식이 뺀 시트(' + hit.slice(0, 3).join(', ') + (hit.length > 3 ? ' 등' : '') + ')를 참조합니다. 그 칸은 값이 맞지 않을 수 있으니 확인해 주세요.');
          return writeZip(zip, changed, drop).then(function (out) { return { blob: out, notes: notes }; });
        });
      });
    });
  }
  // req: 시나리오나 작성 중인 변경안. 고친 시트만 든 파일을 공정도 파일마다 하나씩 내려받는다
  function exportDraft(req) {
    var st = KIP.app.state, real = st.project, R = KIP.redistribute, cover = null;
    if (st.exporting) return Promise.resolve();
    function fail(err) { window.alert('엑셀 파일을 만들지 못했습니다.\n\n' + (err && err.message ? err.message : err)); }
    var result, d;
    try { result = R.compute(R.base(real), req); d = R.preview(real, req, result); } catch (e) { d = null; }
    if (!d) { fail('이 변경안을 계산하지 못했습니다.'); return Promise.resolve(); }
    var copy = KIP.changes.clone(req); copy.status = 'confirmed';
    var shadow = Object.assign({}, real, { changes: Object.assign({}, real.changes, { design: d, requests: real.changes.requests.map(function (r) { return r === req ? copy : r; }) }) });
    if (shadow.changes.requests.indexOf(copy) === -1) shadow.changes.requests.push(copy);
    function restore() { if (st.project === shadow) st.project = real; st.exporting = false; if (cover) cover.remove(); }
    cover = document.createElement('div');
    cover.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(255,255,255,.6);display:flex;align-items:center;justify-content:center;font-size:15px;font-weight:700;color:#333';
    cover.textContent = '엑셀 파일을 만드는 중입니다…';
    document.body.appendChild(cover);
    st.exporting = true; st.project = shadow;
    var list, notes = [], made = [], tag = (req.status === 'scenario' && req.scenarioNo ? '시나리오 ' + req.scenarioNo : '작성 중인 변경안');
    try { list = targetsFor(copy); } catch (e) { restore(); fail(e); return Promise.resolve(); }
    if (!list.length) { restore(); window.alert('이 변경안으로 고쳐지는 시트가 없습니다.'); return Promise.resolve(); }
    var chain = Promise.resolve();
    list.forEach(function (x) {
      chain = chain.then(function () { return KIP.server.fetchOriginal(x.file); })
        .then(function (buf) { return build(buf, x.file, x.sheets); })
        .then(function (res) { notes = notes.concat(res.notes); return keepSheets(res.blob, x.sheets); })
        .then(function (res) {
          notes = notes.concat(res.notes);
          var nm = x.sheets.length === 1 ? x.sheets[0] : x.file.replace(/\.xlsx$/i, '') + ' 시트 ' + x.sheets.length + '개';
          made.push({ blob: res.blob, name: (nm + ' (' + tag + ').xlsx').replace(/[\\/:*?"<>|]/g, '_') });
        });
    });
    return chain.then(function () {
      restore();
      made.forEach(function (m, i) { setTimeout(function () { download(m.blob, m.name); }, i * 400); });
      var msg = [];
      if (!result.valid) msg.push('검증 불일치가 남아 있는 상태의 값으로 만들었습니다.');
      if (notes.length) msg.push('아래 항목은 반영하지 못했으니 엑셀에서 직접 확인해 주세요.\n\n' + notes.join('\n'));
      if (msg.length) window.alert('파일을 만들었습니다. ' + msg.join('\n\n'));
    }, function (err) { restore(); fail(err); });
  }

  KIP.xlsxWrite = { exportDraft: exportDraft, keepSheets: keepSheets, sheetTexts: sheetTexts, sheetView: sheetView, sheetMemos: sheetMemos, sheetLabels: sheetLabels, tables: tables, create: create, build: build, targetsFor: targetsFor, pickAndExport: pickAndExport, download: download };
})(window.KIP = window.KIP || {});
