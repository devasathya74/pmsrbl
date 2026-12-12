/**
 * js/pms_docx_ooxml.js
 * Pure-JS OOXML (.docx) Generator for Police Modern School Monthly Report & Document Studio.
 * Produces genuine ECMA-376 / ISO-29500 .docx ZIP packages natively (zero CDN dependencies),
 * opening cleanly in Google Docs, Microsoft Word (Android/Windows/Mac), WPS Office & LibreOffice
 * with 1:1 tables, merged cells, exact column/row sizes, Hindi typography, letterhead & logos.
 */
(function (window) {
  'use strict';

  const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const WP_NS = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';
  const A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main';
  const PIC_NS = 'http://schemas.openxmlformats.org/drawingml/2006/picture';

  const MM_TO_TWIPS = 56.692913;
  const PX_TO_TWIPS = 15;
  const PX_TO_HALF_PT = 1.5;
  const PX_TO_EMU = 9525;

  // ---------------------------------------------------------------------------
  // 1. Lightweight Pure-JS PKZIP Store Builder + CRC32 (ECMA-376 Compliant)
  // ---------------------------------------------------------------------------
  const CRC_TABLE = (() => {
    const tbl = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      tbl[n] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function encodeUtf8(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(String(str || ''));
    }
    const utf8 = unescape(encodeURIComponent(String(str || '')));
    const out = new Uint8Array(utf8.length);
    for (let i = 0; i < utf8.length; i++) out[i] = utf8.charCodeAt(i);
    return out;
  }

  function buildStoredZip(entries) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    const now = new Date();
    const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);

    entries.forEach(entry => {
      const nameBytes = encodeUtf8(entry.name);
      const data = entry.data instanceof Uint8Array ? entry.data : encodeUtf8(entry.data);
      const crc = crc32(data);
      const size = data.length;

      // Local File Header (30 bytes + name)
      const lfh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lfh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);           // Version needed 2.0
      lv.setUint16(6, 0x0800, true);       // UTF-8 filename flag
      lv.setUint16(8, 0, true);            // Method 0 = STORE
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      lfh.set(nameBytes, 30);

      localParts.push(lfh, data);

      // Central Directory Header (46 bytes + name)
      const cdh = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cdh.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      cdh.set(nameBytes, 46);

      centralParts.push(cdh);
      offset += lfh.length + data.length;
    });

    const cdOffset = offset;
    let cdSize = 0;
    centralParts.forEach(p => { cdSize += p.length; });

    // End of Central Directory Record (22 bytes)
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, cdOffset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + cdSize + 22;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    localParts.forEach(p => { out.set(p, pos); pos += p.length; });
    centralParts.forEach(p => { out.set(p, pos); pos += p.length; });
    out.set(eocd, pos);
    return out;
  }

  // ---------------------------------------------------------------------------
  // 2. XML, Color, Typography & Dimension Helpers
  // ---------------------------------------------------------------------------
  function escXml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function cssColorToHex(color) {
    if (!color || color === 'transparent' || color === 'inherit' || color === 'initial') return null;
    const c = String(color).trim().toLowerCase();
    if (c === 'none' || c === 'rgba(0, 0, 0, 0)' || c === 'rgba(0,0,0,0)') return null;
    if (c.startsWith('#')) {
      let hex = c.slice(1);
      if (hex.length === 3 || hex.length === 4) {
        hex = hex.slice(0, 3).split('').map(ch => ch + ch).join('');
      } else if (hex.length >= 6) {
        hex = hex.slice(0, 6);
      }
      return /^[0-9a-f]{6}$/i.test(hex) ? hex.toUpperCase() : null;
    }
    const m = c.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
    if (m) {
      if (m[4] !== undefined && parseFloat(m[4]) <= 0.02) return null;
      const toHex = n => Math.max(0, Math.min(255, Math.round(parseFloat(n)))).toString(16).padStart(2, '0');
      return (toHex(m[1]) + toHex(m[2]) + toHex(m[3])).toUpperCase();
    }
    const named = { black: '000000', white: 'FFFFFF', red: 'DC2626', blue: '1D4ED8', green: '16A34A', gray: '6B7280', grey: '6B7280', yellow: 'FEF08A', navy: '1E3A8A' };
    return named[c] || null;
  }

  function parseBorderSide(widthStr, styleStr, colorStr, defaultBlack) {
    const style = String(styleStr || '').toLowerCase();
    const wPx = parseFloat(widthStr);
    if (style === 'none' || style === 'hidden' || !(wPx > 0)) {
      if (!defaultBlack) return null;
      return { val: 'single', sz: 6, color: '000000' };
    }
    const hex = cssColorToHex(colorStr) || '000000';
    let val = 'single';
    if (style === 'dashed') val = 'dashed';
    else if (style === 'dotted') val = 'dotted';
    else if (style === 'double') val = 'double';
    const sz = Math.max(4, Math.min(48, Math.round(wPx * 6))); // eighth-points (1px ~ 0.75pt = 6 eighths)
    return { val, sz, color: hex };
  }

  function formatBorderXml(tag, side) {
    if (!side) return `<w:${tag} w:val="none" w:sz="0" w:space="0" w:color="auto"/>`;
    return `<w:${tag} w:val="${side.val}" w:sz="${side.sz}" w:space="0" w:color="${side.color}"/>`;
  }

  function cleanFontName(fontFamily) {
    if (!fontFamily) return 'Noto Sans Devanagari';
    const parts = String(fontFamily).split(',').map(s => s.replace(/["']/g, '').trim()).filter(Boolean);
    const skip = new Set(['sans-serif', 'serif', 'monospace', 'system-ui', '-apple-system', 'blinkmacsystemfont', 'ui-sans-serif', 'segoe ui']);
    for (const p of parts) {
      if (!skip.has(p.toLowerCase())) return p;
    }
    return parts[0] || 'Noto Sans Devanagari';
  }

  function pxToHalfPt(px, fallbackHalfPt) {
    const n = parseFloat(px);
    if (!Number.isFinite(n) || n <= 0) return fallbackHalfPt || 20;
    return Math.max(12, Math.min(144, Math.round(n * PX_TO_HALF_PT)));
  }

  function safeStyle(el) {
    try {
      return window.getComputedStyle(el);
    } catch (_) {
      return {};
    }
  }

  function isHiddenEl(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.classList.contains('no-print') || el.getAttribute('data-word-remove') === 'true' || el.classList.contains('pms-word-exclude')) return true;
    if (el.classList.contains('docx-watermark-overlay') || el.classList.contains('table-resize-guide') || el.classList.contains('table-col-drag-bar') || el.classList.contains('table-row-drag-bar') || el.classList.contains('free-float-handles')) return true;
    if (el.classList.contains('hidden')) return true;
    const cs = safeStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return true;
    return false;
  }

  function dataUrlToBytes(dataUrl) {
    const m = String(dataUrl || '').match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
    if (!m) return null;
    const rawSubtype = m[1].toLowerCase();
    const ext = (rawSubtype === 'jpeg' || rawSubtype === 'jpg') ? 'jpg' : 'png';
    try {
      const bin = atob(m[2]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return { bytes, ext };
    } catch (_) {
      return null;
    }
  }

  function extractImageData(imgEl) {
    const src = imgEl.getAttribute('src') || imgEl.src || '';
    // 1. Try live Canvas rasterization to crisp PNG (handles relative PNG/JPG & SVG img tags cleanly)
    try {
      if (imgEl.complete && imgEl.naturalWidth > 0 && typeof document !== 'undefined') {
        const w = Math.max(1, imgEl.naturalWidth);
        const h = Math.max(1, imgEl.naturalHeight);
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(imgEl, 0, 0, w, h);
          const pngData = canvas.toDataURL('image/png');
          const parsed = dataUrlToBytes(pngData);
          if (parsed && parsed.bytes.length > 0) return parsed;
        }
      }
    } catch (_) {
      // Cross-origin or Node canvas fallback -> use raw data URL below
    }
    // 2. Fallback: raw data URL directly (e.g. Base64 signature or Node VM verification)
    if (src.startsWith('data:image/')) {
      return dataUrlToBytes(src);
    }
    return null;
  }

  function svgToPngDataUrl(svgEl) {
    try {
      if (typeof XMLSerializer === 'undefined' || typeof document === 'undefined') return null;
      const rect = svgEl.getBoundingClientRect ? svgEl.getBoundingClientRect() : { width: 120, height: 60 };
      const w = Math.max(16, Math.round(rect.width || parseFloat(svgEl.getAttribute('width')) || 120));
      const h = Math.max(16, Math.round(rect.height || parseFloat(svgEl.getAttribute('height')) || 60));
      const clone = svgEl.cloneNode(true);
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', String(w));
      clone.setAttribute('height', String(h));
      const xml = new XMLSerializer().serializeToString(clone);
      return { dataUrl: 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(xml))), width: w, height: h };
    } catch (_) {
      return null;
    }
  }

  // ---------------------------------------------------------------------------
  // 3. OOXML Context & Paragraph / Run Serialization
  // ---------------------------------------------------------------------------
  function createDocxContext(isLandscapeDefault) {
    return {
      mediaList: [],        // { rId, filename, ext, bytes }
      mediaByKey: new Map(),
      nextRelId: 2,         // rId1 reserved for styles.xml
      nextDocPrId: 1,
      isLandscapeDefault
    };
  }

  function registerImage(ctx, parsed) {
    if (!parsed || !parsed.bytes || parsed.bytes.length === 0) return null;
    // Hash quick fingerprint so identical logos share 1 media entry
    const head = Array.from(parsed.bytes.slice(0, 24)).join(',');
    const tail = Array.from(parsed.bytes.slice(Math.max(0, parsed.bytes.length - 16))).join(',');
    const key = `${parsed.ext}:${parsed.bytes.length}:${head}:${tail}`;
    if (ctx.mediaByKey.has(key)) return ctx.mediaByKey.get(key);

    const idx = ctx.mediaList.length + 1;
    const rId = `rId${ctx.nextRelId++}`;
    const filename = `image${idx}.${parsed.ext}`;
    const entry = { rId, filename, ext: parsed.ext, bytes: parsed.bytes };
    ctx.mediaList.push(entry);
    ctx.mediaByKey.set(key, entry);
    return entry;
  }

  function buildImageRunXml(ctx, imgEl, maxWidthPx, fallbackW, fallbackH) {
    const parsed = extractImageData(imgEl);
    const media = registerImage(ctx, parsed);
    if (!media) return '';

    const rect = imgEl.getBoundingClientRect ? imgEl.getBoundingClientRect() : null;
    let wPx = (rect && rect.width > 1) ? rect.width : (parseFloat(imgEl.style.width) || parseFloat(imgEl.getAttribute('width')) || fallbackW || 72);
    let hPx = (rect && rect.height > 1) ? rect.height : (parseFloat(imgEl.style.height) || parseFloat(imgEl.getAttribute('height')) || fallbackH || 66);

    if (maxWidthPx && wPx > maxWidthPx) {
      const ratio = maxWidthPx / wPx;
      wPx = maxWidthPx;
      hPx = hPx * ratio;
    }

    const cx = Math.max(91440, Math.round(wPx * PX_TO_EMU));
    const cy = Math.max(91440, Math.round(hPx * PX_TO_EMU));
    const docPrId = ctx.nextDocPrId++;
    const picId = ctx.nextDocPrId++;
    const altName = escXml(imgEl.getAttribute('alt') || `Image_${docPrId}`);

    return `<w:r><w:drawing>` +
      `<wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="${WP_NS}">` +
      `<wp:extent cx="${cx}" cy="${cy}"/>` +
      `<wp:effectExtent l="0" t="0" r="0" b="0"/>` +
      `<wp:docPr id="${docPrId}" name="${altName}"/>` +
      `<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="${A_NS}" noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
      `<a:graphic xmlns:a="${A_NS}"><a:graphicData uri="${PIC_NS}">` +
      `<pic:pic xmlns:pic="${PIC_NS}">` +
      `<pic:nvPicPr><pic:cNvPr id="${picId}" name="${altName}"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="${media.rId}" xmlns:r="${R_NS}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
      `</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }

  function buildRunPropsXml(styleState) {
    const props = [];
    const font = escXml(styleState.fontFamily || 'Noto Sans Devanagari');
    props.push(`<w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/>`);
    if (styleState.bold) props.push('<w:b/><w:bCs/>');
    if (styleState.italic) props.push('<w:i/><w:iCs/>');
    if (styleState.underline) props.push('<w:u w:val="single"/>');
    if (styleState.strike) props.push('<w:strike/>');
    if (styleState.superscript) props.push('<w:vertAlign w:val="superscript"/>');
    else if (styleState.subscript) props.push('<w:vertAlign w:val="subscript"/>');
    if (styleState.color && styleState.color !== '000000') {
      props.push(`<w:color w:val="${styleState.color}"/>`);
    } else if (styleState.color === '000000') {
      props.push('<w:color w:val="000000"/>');
    }
    const sz = styleState.szHalfPt || 20;
    props.push(`<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>`);
    if (styleState.highlightBg) {
      props.push(`<w:shd w:val="clear" w:color="auto" w:fill="${styleState.highlightBg}"/>`);
    }
    return `<w:rPr>${props.join('')}</w:rPr>`;
  }

  function emitTextRuns(text, styleState, preserveNewlines) {
    if (!text) return '';
    const rPr = buildRunPropsXml(styleState);
    if (!preserveNewlines) {
      const normalized = text.replace(/\r?\n/g, ' ').replace(/\s+/g, ' ');
      if (!normalized) return '';
      return `<w:r>${rPr}<w:t xml:space="preserve">${escXml(normalized)}</w:t></w:r>`;
    }
    // Preserve explicit line breaks (\n) from whitespace-pre-line / textarea
    const parts = text.replace(/\r\n/g, '\n').split('\n');
    return parts.map((part, idx) => {
      const cleaned = part.replace(/\t/g, '    ');
      const br = idx > 0 ? '<w:br/>' : '';
      return `<w:r>${rPr}${br}<w:t xml:space="preserve">${escXml(cleaned)}</w:t></w:r>`;
    }).join('');
  }

  function mergeInlineStyle(parentState, el) {
    const cs = safeStyle(el);
    const tag = el.tagName;
    const next = Object.assign({}, parentState);

    if (tag === 'B' || tag === 'STRONG') next.bold = true;
    else if (cs.fontWeight) {
      const fw = parseInt(cs.fontWeight, 10);
      if (cs.fontWeight === 'bold' || cs.fontWeight === 'bolder' || fw >= 600) next.bold = true;
      else if (fw && fw < 500 && !['B', 'STRONG'].includes(tag)) next.bold = false;
    }

    if (tag === 'I' || tag === 'EM') next.italic = true;
    else if (cs.fontStyle === 'italic' || cs.fontStyle === 'oblique') next.italic = true;

    const td = cs.textDecorationLine || cs.textDecoration || '';
    if (tag === 'U' || td.includes('underline') || el.classList.contains('underline')) next.underline = true;
    if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL' || td.includes('line-through')) next.strike = true;
    if (tag === 'SUP') next.superscript = true;
    if (tag === 'SUB') next.subscript = true;

    if (el.style && el.style.fontSize) next.szHalfPt = pxToHalfPt(cs.fontSize, next.szHalfPt);
    else if (cs.fontSize && parseFloat(cs.fontSize) > 0) next.szHalfPt = pxToHalfPt(cs.fontSize, next.szHalfPt);

    if (cs.fontFamily) next.fontFamily = cleanFontName(cs.fontFamily);
    const colHex = cssColorToHex(cs.color);
    if (colHex) next.color = colHex;

    // Explicit highlight / mark background on inline element
    if (tag === 'MARK' || (el.style && el.style.backgroundColor)) {
      const bgHex = cssColorToHex(cs.backgroundColor);
      if (bgHex && bgHex !== 'FFFFFF') next.highlightBg = bgHex;
    }
    return next;
  }

  function collectInlineRuns(ctx, node, styleState, preserveNl, maxImgPx) {
    let xml = '';
    Array.from(node.childNodes).forEach(child => {
      if (child.nodeType === 3) {
        xml += emitTextRuns(child.nodeValue, styleState, preserveNl);
        return;
      }
      if (child.nodeType !== 1 || isHiddenEl(child)) return;

      const tag = child.tagName;
      if (tag === 'BR') {
        xml += `<w:r>${buildRunPropsXml(styleState)}<w:br/></w:r>`;
        return;
      }
      if (tag === 'IMG') {
        xml += buildImageRunXml(ctx, child, maxImgPx, 72, 66);
        return;
      }
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
        let val = '';
        if (child.type === 'checkbox') val = child.checked ? '☑' : '☐';
        else if (child.type === 'radio') val = child.checked ? '◉' : '○';
        else if (tag === 'SELECT') val = child.options && child.selectedIndex >= 0 ? child.options[child.selectedIndex].text : (child.value || '');
        else val = child.value || child.getAttribute('value') || '';
        xml += emitTextRuns(val, mergeInlineStyle(styleState, child), tag === 'TEXTAREA');
        return;
      }
      if (tag === 'SVG') {
        const info = svgToPngDataUrl(child);
        if (info && typeof document !== 'undefined') {
          // Best-effort inline placeholder text if SVG lacks rasterized image
          const label = child.getAttribute('aria-label') || child.textContent.trim();
          if (label) xml += emitTextRuns(label, styleState, false);
        }
        return;
      }

      const childCs = safeStyle(child);
      const childNl = preserveNl || (childCs.whiteSpace === 'pre-line' || childCs.whiteSpace === 'pre-wrap' || childCs.whiteSpace === 'pre');
      const nextStyle = mergeInlineStyle(styleState, child);
      xml += collectInlineRuns(ctx, child, nextStyle, childNl, maxImgPx);
    });
    return xml;
  }

  function mapTextAlign(alignStr) {
    const a = String(alignStr || '').toLowerCase();
    if (a === 'center') return 'center';
    if (a === 'right' || a === 'end') return 'right';
    if (a === 'justify') return 'both';
    return 'left';
  }

  function buildSpacerParagraphXml(twips) {
    const h = Math.max(20, Math.round(twips || 40));
    return `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${h}" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/><w:szCs w:val="2"/></w:rPr></w:pPr></w:p>`;
  }

  function buildParagraphXml(runsXml, opts) {
    const o = opts || {};
    const pPrParts = [];
    if (o.spacingBefore != null || o.spacingAfter != null || o.lineTwips != null) {
      const attrs = [];
      if (o.spacingBefore != null) attrs.push(`w:before="${Math.max(0, Math.round(o.spacingBefore))}"`);
      if (o.spacingAfter != null) attrs.push(`w:after="${Math.max(0, Math.round(o.spacingAfter))}"`);
      if (o.lineTwips != null) attrs.push(`w:line="${Math.max(200, Math.round(o.lineTwips))}" w:lineRule="atLeast"`);
      pPrParts.push(`<w:spacing ${attrs.join(' ')}/>`);
    }
    if (o.indentLeft || o.indentRight || o.firstLine) {
      const attrs = [];
      if (o.indentLeft) attrs.push(`w:left="${Math.round(o.indentLeft)}"`);
      if (o.indentRight) attrs.push(`w:right="${Math.round(o.indentRight)}"`);
      if (o.firstLine) attrs.push(`w:firstLine="${Math.round(o.firstLine)}"`);
      pPrParts.push(`<w:ind ${attrs.join(' ')}/>`);
    }
    if (o.jc) pPrParts.push(`<w:jc w:val="${o.jc}"/>`);
    if (o.shdFill) pPrParts.push(`<w:shd w:val="clear" w:color="auto" w:fill="${o.shdFill}"/>`);
    if (o.borders) {
      const b = o.borders;
      pPrParts.push(`<w:pBdr>${b.top ? formatBorderXml('top', b.top) : ''}${b.bottom ? formatBorderXml('bottom', b.bottom) : ''}${b.left ? formatBorderXml('left', b.left) : ''}${b.right ? formatBorderXml('right', b.right) : ''}</w:pBdr>`);
    }
    if (o.sectPrXml) pPrParts.push(o.sectPrXml);
    const pPr = pPrParts.length ? `<w:pPr>${pPrParts.join('')}</w:pPr>` : '';
    return `<w:p>${pPr}${runsXml || ''}</w:p>`;
  }

  function leafBlockToParagraphs(ctx, el, inheritedStyle, scaleX, maxImgPx, extraOpts) {
    const cs = safeStyle(el);
    const st = mergeInlineStyle(inheritedStyle, el);
    const preserveNl = (cs.whiteSpace === 'pre-line' || cs.whiteSpace === 'pre-wrap' || cs.whiteSpace === 'pre') || el.classList.contains('whitespace-pre-line');

    const mtPx = parseFloat(cs.marginTop) || 0;
    const mbPx = parseFloat(cs.marginBottom) || 0;
    const mlPx = (parseFloat(cs.marginLeft) || 0) + (parseFloat(cs.paddingLeft) || 0);
    const mrPx = (parseFloat(cs.marginRight) || 0) + (parseFloat(cs.paddingRight) || 0);
    const tiPx = parseFloat(cs.textIndent) || 0;
    const lhPx = parseFloat(cs.lineHeight);
    const bgHex = cssColorToHex(cs.backgroundColor);

    const bTop = parseBorderSide(cs.borderTopWidth, cs.borderTopStyle, cs.borderTopColor, false);
    const bBot = parseBorderSide(cs.borderBottomWidth, cs.borderBottomStyle, cs.borderBottomColor, false);
    const bLeft = parseBorderSide(cs.borderLeftWidth, cs.borderLeftStyle, cs.borderLeftColor, false);
    const bRight = parseBorderSide(cs.borderRightWidth, cs.borderRightStyle, cs.borderRightColor, false);
    const hasBdr = !!(bTop || bBot || bLeft || bRight);

    const prefix = extraOpts && extraOpts.listPrefix ? emitTextRuns(extraOpts.listPrefix, st, false) : '';
    const runs = prefix + collectInlineRuns(ctx, el, st, preserveNl, maxImgPx);
    if (!runs && !(extraOpts && extraOpts.allowEmpty)) return '';

    return buildParagraphXml(runs, {
      jc: (extraOpts && extraOpts.forceJc) || mapTextAlign(cs.textAlign),
      spacingBefore: (extraOpts && extraOpts.spacingBefore != null) ? extraOpts.spacingBefore : Math.round(mtPx * PX_TO_TWIPS),
      spacingAfter: (extraOpts && extraOpts.spacingAfter != null) ? extraOpts.spacingAfter : Math.round(mbPx * PX_TO_TWIPS),
      lineTwips: Number.isFinite(lhPx) && lhPx > 0 ? Math.round(lhPx * PX_TO_TWIPS) : null,
      indentLeft: mlPx > 1 ? Math.round(mlPx * scaleX) : 0,
      indentRight: mrPx > 1 ? Math.round(mrPx * scaleX) : 0,
      firstLine: tiPx > 1 ? Math.round(tiPx * scaleX) : 0,
      shdFill: (bgHex && bgHex !== 'FFFFFF') ? bgHex : null,
      borders: hasBdr ? { top: bTop, bottom: bBot, left: bLeft, right: bRight } : null
    });
  }

  // ---------------------------------------------------------------------------
  // 4. Letterhead, Flex Row & Data Table Builders
  // ---------------------------------------------------------------------------
  function buildLetterheadTableXml(ctx, hdr, inheritedStyle, contentTwips, scaleX) {
    const leftImg = hdr.querySelector('.left-logo img');
    const rightImg = hdr.querySelector('.right-logo img');
    const center = hdr.querySelector('.letterhead-center');
    const titleEl = center ? center.querySelector('.letterhead-title') : null;
    const subEl = center ? center.querySelector('.letterhead-subtitle') : null;
    const metaEl = center ? center.querySelector('.letterhead-meta') : null;

    const sideW = Math.round(contentTwips * 0.125);
    const midL = Math.round((contentTwips - sideW * 2) * 0.55);
    const midR = contentTwips - sideW * 2 - midL;
    const colWidths = [sideW, midL, midR, sideW];
    const logoMaxPx = Math.round((sideW / PX_TO_TWIPS) * 0.9);

    const blackHair = { val: 'single', sz: 6, color: '111111' };
    const noneBdr = null;

    // Row 0: Left Logo (vMerge restart) | Title + Subtitle (gridSpan=2) | Right Logo (vMerge restart)
    const leftImgRun = leftImg ? buildParagraphXml(buildImageRunXml(ctx, leftImg, logoMaxPx, 74, 68), { jc: 'center', spacingBefore: 0, spacingAfter: 0 }) : '<w:p/>';
    const rightImgRun = rightImg ? buildParagraphXml(buildImageRunXml(ctx, rightImg, logoMaxPx, 74, 68), { jc: 'center', spacingBefore: 0, spacingAfter: 0 }) : '<w:p/>';

    let centerRow0 = '';
    if (titleEl) {
      centerRow0 += leafBlockToParagraphs(ctx, titleEl, Object.assign({}, inheritedStyle, { bold: true, underline: true }), scaleX, logoMaxPx, { forceJc: 'center', spacingBefore: 0, spacingAfter: 20, allowEmpty: true });
    }
    if (subEl) {
      centerRow0 += leafBlockToParagraphs(ctx, subEl, Object.assign({}, inheritedStyle, { bold: true }), scaleX, logoMaxPx, { forceJc: 'center', spacingBefore: 0, spacingAfter: 30, allowEmpty: true });
    }
    if (!centerRow0 && center) {
      centerRow0 = '<w:p/>';
    }

    let rowsXml = `<w:tr><w:trPr><w:cantSplit/></w:trPr>` +
      `<w:tc><w:tcPr><w:tcW w:w="${sideW}" w:type="dxa"/><w:vMerge w:val="restart"/><w:vAlign w:val="center"/><w:tcBorders>${formatBorderXml('top', noneBdr)}${formatBorderXml('left', noneBdr)}${formatBorderXml('bottom', metaEl ? noneBdr : blackHair)}${formatBorderXml('right', noneBdr)}</w:tcBorders></w:tcPr>${leftImgRun}</w:tc>` +
      `<w:tc><w:tcPr><w:tcW w:w="${midL + midR}" w:type="dxa"/><w:gridSpan w:val="2"/><w:vAlign w:val="center"/><w:tcBorders>${formatBorderXml('top', noneBdr)}${formatBorderXml('left', noneBdr)}${formatBorderXml('bottom', metaEl ? blackHair : blackHair)}${formatBorderXml('right', noneBdr)}</w:tcBorders></w:tcPr>${centerRow0}</w:tc>` +
      `<w:tc><w:tcPr><w:tcW w:w="${sideW}" w:type="dxa"/><w:vMerge w:val="restart"/><w:vAlign w:val="center"/><w:tcBorders>${formatBorderXml('top', noneBdr)}${formatBorderXml('left', noneBdr)}${formatBorderXml('bottom', metaEl ? noneBdr : blackHair)}${formatBorderXml('right', noneBdr)}</w:tcBorders></w:tcPr>${rightImgRun}</w:tc>` +
      `</w:tr>`;

    // Row 1: vMerge continue | Email (left) | Date (right) | vMerge continue
    if (metaEl) {
      const spans = Array.from(metaEl.children).filter(c => !isHiddenEl(c));
      const metaStyle = mergeInlineStyle(Object.assign({}, inheritedStyle, { bold: true, szHalfPt: 17 }), metaEl);
      const s0 = spans[0] ? leafBlockToParagraphs(ctx, spans[0], metaStyle, scaleX, 80, { forceJc: 'left', spacingBefore: 25, spacingAfter: 25, allowEmpty: true }) : '<w:p/>';
      const s1 = spans[1] ? leafBlockToParagraphs(ctx, spans[1], metaStyle, scaleX, 80, { forceJc: 'right', spacingBefore: 25, spacingAfter: 25, allowEmpty: true }) : '<w:p/>';

      rowsXml += `<w:tr><w:trPr><w:cantSplit/></w:trPr>` +
        `<w:tc><w:tcPr><w:tcW w:w="${sideW}" w:type="dxa"/><w:vMerge/><w:tcBorders>${formatBorderXml('top', noneBdr)}${formatBorderXml('left', noneBdr)}${formatBorderXml('bottom', blackHair)}${formatBorderXml('right', noneBdr)}</w:tcBorders></w:tcPr><w:p/></w:tc>` +
        `<w:tc><w:tcPr><w:tcW w:w="${midL}" w:type="dxa"/><w:vAlign w:val="center"/><w:tcBorders>${formatBorderXml('top', blackHair)}${formatBorderXml('left', noneBdr)}${formatBorderXml('bottom', blackHair)}${formatBorderXml('right', noneBdr)}</w:tcBorders></w:tcPr>${s0}</w:tc>` +
        `<w:tc><w:tcPr><w:tcW w:w="${midR}" w:type="dxa"/><w:vAlign w:val="center"/><w:tcBorders>${formatBorderXml('top', blackHair)}${formatBorderXml('left', noneBdr)}${formatBorderXml('bottom', blackHair)}${formatBorderXml('right', noneBdr)}</w:tcBorders></w:tcPr>${s1}</w:tc>` +
        `<w:tc><w:tcPr><w:tcW w:w="${sideW}" w:type="dxa"/><w:vMerge/><w:tcBorders>${formatBorderXml('top', noneBdr)}${formatBorderXml('left', noneBdr)}${formatBorderXml('bottom', blackHair)}${formatBorderXml('right', noneBdr)}</w:tcBorders></w:tcPr><w:p/></w:tc>` +
        `</w:tr>`;
    }

    const tblGrid = colWidths.map(w => `<w:gridCol w:w="${w}"/>`).join('');
    return `<w:tbl>` +
      `<w:tblPr><w:tblW w:w="${contentTwips}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellSpacing w:w="0" w:type="dxa"/>` +
      `<w:tblBorders>${formatBorderXml('top', noneBdr)}${formatBorderXml('left', noneBdr)}${formatBorderXml('bottom', blackHair)}${formatBorderXml('right', noneBdr)}${formatBorderXml('insideH', noneBdr)}${formatBorderXml('insideV', noneBdr)}</w:tblBorders>` +
      `<w:tblCellMar><w:top w:w="15" w:type="dxa"/><w:left w:w="30" w:type="dxa"/><w:bottom w:w="20" w:type="dxa"/><w:right w:w="30" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
      `<w:tblGrid>${tblGrid}</w:tblGrid>${rowsXml}</w:tbl>` +
      buildSpacerParagraphXml(45);
  }

  function buildFlexRowTableXml(ctx, container, children, inheritedStyle, contentTwips, scaleX) {
    const cs = safeStyle(container);
    const outerStyle = mergeInlineStyle(inheritedStyle, container);
    if (container.classList.contains('font-bold')) outerStyle.bold = true;
    const mtPx = parseFloat(cs.marginTop) || 0;
    const mbPx = parseFloat(cs.marginBottom) || (container.classList.contains('mb-1.5') ? 6 : (container.classList.contains('my-5') ? 20 : 0));
    const prPx = parseFloat(cs.paddingRight) || (container.classList.contains('pr-12') ? 48 : 0);
    const plPx = parseFloat(cs.paddingLeft) || (container.classList.contains('pl-8') ? 32 : 0);
    const isJustifyBetween = cs.justifyContent === 'space-between' || container.classList.contains('justify-between');
    const isRightOnly = (children.length === 1 && (cs.justifyContent === 'flex-end' || container.classList.contains('justify-end')));

    let cellsData = [];
    if (isRightOnly) {
      const childRect = children[0].getBoundingClientRect ? children[0].getBoundingClientRect() : null;
      const sigPx = (childRect && childRect.width > 40) ? (childRect.width + prPx) : 280;
      const sigTwips = Math.max(Math.round(contentTwips * 0.25), Math.min(Math.round(contentTwips * 0.55), Math.round(sigPx * scaleX)));
      const leftSpacer = contentTwips - sigTwips;
      cellsData = [
        { width: leftSpacer, node: null, align: 'left' },
        { width: sigTwips, node: children[0], align: mapTextAlign(safeStyle(children[0]).textAlign || cs.textAlign || (container.classList.contains('text-center') ? 'center' : 'center')), padR: Math.round(prPx * scaleX) }
      ];
    } else {
      const rawWidths = children.map(ch => {
        const r = ch.getBoundingClientRect ? ch.getBoundingClientRect() : null;
        return (r && r.width > 8) ? r.width : 0;
      });
      const sumRaw = rawWidths.reduce((a, b) => a + b, 0);
      let ratios;
      if (children.length === 3 && isJustifyBetween) {
        ratios = [0.36, 0.44, 0.20];
      } else if (isJustifyBetween && children.length === 2) {
        ratios = [0.5, 0.5];
      } else if (sumRaw > 0) {
        ratios = rawWidths.map(w => Math.max(0.08, w / sumRaw));
        const rSum = ratios.reduce((a, b) => a + b, 0);
        ratios = ratios.map(r => r / rSum);
      } else {
        ratios = children.map(() => 1 / children.length);
      }

      let allocated = 0;
      cellsData = children.map((ch, idx) => {
        const w = (idx === children.length - 1) ? (contentTwips - allocated) : Math.round(contentTwips * ratios[idx]);
        allocated += w;
        const ccs = safeStyle(ch);
        let defaultAlign = mapTextAlign(ccs.textAlign);
        if (!ch.style.textAlign && isJustifyBetween && children.length >= 2) {
          if (idx === 0) defaultAlign = 'left';
          else if (idx === children.length - 1) defaultAlign = 'right';
          else defaultAlign = 'center';
        }
        return { width: Math.max(240, w), node: ch, align: defaultAlign };
      });
    }

    const tblGrid = cellsData.map(c => `<w:gridCol w:w="${c.width}"/>`).join('');
    const tdsXml = cellsData.map(c => {
      let inner = '<w:p/>';
      if (c.node) {
        const maxImg = Math.round((c.width / PX_TO_TWIPS) * 0.9);
        const childBlockXml = walkNodeChildrenOrLeaf(ctx, c.node, outerStyle, scaleX, maxImg, { forceJc: c.align, spacingBefore: 0, spacingAfter: 0 });
        inner = childBlockXml || '<w:p/>';
      }
      const padR = c.padR ? `<w:tcMar><w:right w:w="${c.padR}" w:type="dxa"/></w:tcMar>` : '';
      return `<w:tc><w:tcPr><w:tcW w:w="${c.width}" w:type="dxa"/><w:vAlign w:val="center"/>${padR}</w:tcPr>${inner}</w:tc>`;
    }).join('');

    const indL = plPx > 1 ? Math.round(plPx * scaleX) : 0;
    const tblInd = indL > 0 ? `<w:tblInd w:w="${indL}" w:type="dxa"/>` : '';
    const spaceBefore = mtPx > 3 ? buildSpacerParagraphXml(Math.round(mtPx * PX_TO_TWIPS)) : '';
    const spaceAfter = mbPx > 3 ? buildSpacerParagraphXml(Math.round(mbPx * PX_TO_TWIPS)) : '';

    return spaceBefore + `<w:tbl>` +
      `<w:tblPr><w:tblW w:w="${contentTwips}" w:type="dxa"/>${tblInd}<w:tblLayout w:type="fixed"/><w:tblCellSpacing w:w="0" w:type="dxa"/>` +
      `<w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders>` +
      `<w:tblCellMar><w:top w:w="15" w:type="dxa"/><w:left w:w="20" w:type="dxa"/><w:bottom w:w="15" w:type="dxa"/><w:right w:w="20" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
      `<w:tblGrid>${tblGrid}</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${tdsXml}</w:tr></w:tbl>` + spaceAfter;
  }

  function buildDataTableXml(ctx, tableEl, inheritedStyle, contentTwips, scaleX) {
    const allRows = Array.from(tableEl.rows || []);
    if (!allRows.length) return '';

    // 1. Resolve logical grid dimensions & exact column widths
    let numCols = 0;
    const colEls = Array.from(tableEl.querySelectorAll(':scope > colgroup > col'));
    if (colEls.length > 0) numCols = colEls.length;
    allRows.forEach(tr => {
      let rowSpanCount = 0;
      Array.from(tr.cells).forEach(td => { rowSpanCount += (parseInt(td.getAttribute('colspan'), 10) || 1); });
      if (rowSpanCount > numCols) numCols = rowSpanCount;
    });
    if (numCols < 1) return '';

    // Determine desired table total width in twips
    const tblRect = tableEl.getBoundingClientRect ? tableEl.getBoundingClientRect() : null;
    const liveTblW = (tblRect && tblRect.width > 40) ? tblRect.width : 0;
    const targetTblTwips = liveTblW > 0
      ? Math.min(contentTwips, Math.max(Math.round(contentTwips * 0.2), Math.round(liveTblW * scaleX)))
      : contentTwips;

    // Sample column widths from colgroup first, then single-span cells
    const colPx = new Array(numCols).fill(0);
    if (colEls.length === numCols) {
      colEls.forEach((col, i) => {
        const r = col.getBoundingClientRect ? col.getBoundingClientRect() : null;
        const w = (r && r.width > 2) ? r.width : (parseFloat(col.style.width) || 0);
        if (w > 2) colPx[i] = w;
      });
    }
    if (colPx.some(w => w <= 0)) {
      allRows.forEach(tr => {
        let cIdx = 0;
        Array.from(tr.cells).forEach(td => {
          const cs = parseInt(td.getAttribute('colspan'), 10) || 1;
          if (cIdx < numCols && cs === 1 && colPx[cIdx] <= 0) {
            const r = td.getBoundingClientRect ? td.getBoundingClientRect() : null;
            if (r && r.width > 2) colPx[cIdx] = r.width;
          }
          cIdx += cs;
        });
      });
    }
    const validSum = colPx.reduce((a, b) => a + (b > 0 ? b : 0), 0);
    const missingCount = colPx.filter(w => w <= 0).length;
    const fallbackW = validSum > 0 ? (validSum / Math.max(1, numCols - missingCount)) : (100);
    const normalizedPx = colPx.map(w => (w > 0 ? w : fallbackW));
    const totalNormPx = normalizedPx.reduce((a, b) => a + b, 0) || 1;

    let sumTwips = 0;
    const colWidthsTwips = normalizedPx.map((w, i) => {
      if (i === numCols - 1) return Math.max(180, targetTblTwips - sumTwips);
      const tw = Math.max(180, Math.round((w / totalNormPx) * targetTblTwips));
      sumTwips += tw;
      return tw;
    });

    const tblCs = safeStyle(tableEl);
    const mtPx = parseFloat(tblCs.marginTop) || 0;
    const mbPx = parseFloat(tblCs.marginBottom) || 0;
    const defaultDataBlack = !tableEl.classList.contains('docx-borderless-table');
    const tblStyle = mergeInlineStyle(inheritedStyle, tableEl);

    // 2. Build 2D occupancy grid to track rowspans accurately across rows
    const grid = [];
    for (let r = 0; r < allRows.length; r++) grid.push(new Array(numCols).fill(null));

    allRows.forEach((tr, rIdx) => {
      let cIdx = 0;
      Array.from(tr.cells).forEach(td => {
        while (cIdx < numCols && grid[rIdx][cIdx] !== null) cIdx++;
        if (cIdx >= numCols) return;
        const cSpan = Math.min(numCols - cIdx, Math.max(1, parseInt(td.getAttribute('colspan'), 10) || 1));
        const rSpan = Math.min(allRows.length - rIdx, Math.max(1, parseInt(td.getAttribute('rowspan'), 10) || 1));
        for (let dr = 0; dr < rSpan; dr++) {
          for (let dc = 0; dc < cSpan; dc++) {
            grid[rIdx + dr][cIdx + dc] = {
              td,
              isOrigin: (dr === 0 && dc === 0),
              isRowStart: (dr === 0),
              isVCont: (dr > 0),
              cSpan,
              rSpan,
              startCol: cIdx
            };
          }
        }
        cIdx += cSpan;
      });
    });

    // 3. Emit <w:tr> rows
    let rowsXml = '';
    allRows.forEach((tr, rIdx) => {
      const trRect = tr.getBoundingClientRect ? tr.getBoundingClientRect() : null;
      const trStyleH = parseFloat(tr.style.height);
      const liveHPx = (Number.isFinite(trStyleH) && trStyleH > 4) ? trStyleH : ((trRect && trRect.height > 4) ? trRect.height : 18);
      const trTwips = Math.max(180, Math.round(liveHPx * scaleX));
      const isThead = tr.parentElement && tr.parentElement.tagName === 'THEAD';

      const trPr = `<w:trPr><w:cantSplit/>${isThead ? '<w:tblHeader/>' : ''}<w:trHeight w:val="${trTwips}" w:hRule="atLeast"/></w:trPr>`;
      let cellsXml = '';

      let c = 0;
      while (c < numCols) {
        const slot = grid[rIdx][c];
        if (!slot) {
          // Sparse safety filler cell
          const w = colWidthsTwips[c];
          cellsXml += `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr><w:p/></w:tc>`;
          c += 1;
          continue;
        }
        if (slot.startCol !== c) {
          c += 1;
          continue;
        }

        let cellTwips = 0;
        for (let k = 0; k < slot.cSpan; k++) cellTwips += colWidthsTwips[c + k];

        const td = slot.td;
        const cs = safeStyle(td);
        const bTop = parseBorderSide(cs.borderTopWidth, cs.borderTopStyle, cs.borderTopColor, defaultDataBlack);
        const bBot = parseBorderSide(cs.borderBottomWidth, cs.borderBottomStyle, cs.borderBottomColor, defaultDataBlack);
        const bLeft = parseBorderSide(cs.borderLeftWidth, cs.borderLeftStyle, cs.borderLeftColor, defaultDataBlack);
        const bRight = parseBorderSide(cs.borderRightWidth, cs.borderRightStyle, cs.borderRightColor, defaultDataBlack);

        const bgHex = cssColorToHex(cs.backgroundColor);
        const vAlign = cs.verticalAlign === 'top' ? 'top' : (cs.verticalAlign === 'bottom' ? 'bottom' : 'center');

        const ptTw = Math.max(20, Math.min(180, Math.round((parseFloat(cs.paddingTop) || 3) * PX_TO_TWIPS)));
        const pbTw = Math.max(20, Math.min(180, Math.round((parseFloat(cs.paddingBottom) || 3) * PX_TO_TWIPS)));
        const plTw = Math.max(30, Math.min(200, Math.round((parseFloat(cs.paddingLeft) || 4) * PX_TO_TWIPS)));
        const prTw = Math.max(30, Math.min(200, Math.round((parseFloat(cs.paddingRight) || 4) * PX_TO_TWIPS)));

        const tcPrParts = [
          `<w:tcW w:w="${cellTwips}" w:type="dxa"/>`,
          slot.cSpan > 1 ? `<w:gridSpan w:val="${slot.cSpan}"/>` : '',
          slot.rSpan > 1 ? (slot.isVCont ? '<w:vMerge/>' : '<w:vMerge w:val="restart"/>') : '',
          `<w:tcBorders>${formatBorderXml('top', bTop)}${formatBorderXml('left', bLeft)}${formatBorderXml('bottom', bBot)}${formatBorderXml('right', bRight)}</w:tcBorders>`,
          (bgHex && bgHex !== 'FFFFFF') ? `<w:shd w:val="clear" w:color="auto" w:fill="${bgHex}"/>` : '',
          `<w:tcMar><w:top w:w="${ptTw}" w:type="dxa"/><w:left w:w="${plTw}" w:type="dxa"/><w:bottom w:w="${pbTw}" w:type="dxa"/><w:right w:w="${prTw}" w:type="dxa"/></w:tcMar>`,
          `<w:vAlign w:val="${vAlign}"/>`
        ].filter(Boolean).join('');

        let innerXml = '<w:p/>';
        if (!slot.isVCont) {
          const tdStyle = mergeInlineStyle(tblStyle, td);
          if (td.tagName === 'TH') tdStyle.bold = true;
          const align = mapTextAlign(cs.textAlign || (td.tagName === 'TH' ? 'center' : 'left'));
          const maxImg = Math.round((cellTwips / PX_TO_TWIPS) * 0.9);
          innerXml = walkCellChildren(ctx, td, tdStyle, scaleX, maxImg, align) || buildParagraphXml('', { jc: align, spacingBefore: 0, spacingAfter: 0 });
        }

        cellsXml += `<w:tc><w:tcPr>${tcPrParts}</w:tcPr>${innerXml}</w:tc>`;
        c += slot.cSpan;
      }

      rowsXml += `<w:tr>${trPr}${cellsXml}</w:tr>`;
    });

    const defBdr = defaultDataBlack ? { val: 'single', sz: 6, color: '000000' } : null;
    const tblGrid = colWidthsTwips.map(w => `<w:gridCol w:w="${w}"/>`).join('');
    const spaceBefore = mtPx > 3 ? buildSpacerParagraphXml(Math.round(mtPx * PX_TO_TWIPS)) : '';
    const spaceAfter = mbPx > 3 ? buildSpacerParagraphXml(Math.round(mbPx * PX_TO_TWIPS)) : '';

    return spaceBefore + `<w:tbl>` +
      `<w:tblPr><w:tblW w:w="${targetTblTwips}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellSpacing w:w="0" w:type="dxa"/>` +
      `<w:tblBorders>${formatBorderXml('top', defBdr)}${formatBorderXml('left', defBdr)}${formatBorderXml('bottom', defBdr)}${formatBorderXml('right', defBdr)}${formatBorderXml('insideH', defBdr)}${formatBorderXml('insideV', defBdr)}</w:tblBorders>` +
      `</w:tblPr><w:tblGrid>${tblGrid}</w:tblGrid>${rowsXml}</w:tbl>` + spaceAfter;
  }

  function walkCellChildren(ctx, td, tdStyle, scaleX, maxImg, cellAlign) {
    const blockTags = new Set(['DIV', 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'TABLE']);
    const hasBlockChild = Array.from(td.children).some(ch => !isHiddenEl(ch) && blockTags.has(ch.tagName));
    if (!hasBlockChild) {
      return leafBlockToParagraphs(ctx, td, tdStyle, scaleX, maxImg, { forceJc: cellAlign, spacingBefore: 0, spacingAfter: 0, allowEmpty: true });
    }
    let xml = '';
    let inlineAcc = '';
    Array.from(td.childNodes).forEach(node => {
      if (node.nodeType === 3) {
        inlineAcc += emitTextRuns(node.nodeValue, tdStyle, true);
      } else if (node.nodeType === 1 && !isHiddenEl(node)) {
        if (blockTags.has(node.tagName)) {
          if (inlineAcc.trim()) {
            xml += buildParagraphXml(inlineAcc, { jc: cellAlign, spacingBefore: 0, spacingAfter: 0 });
            inlineAcc = '';
          }
          xml += walkNodeChildrenOrLeaf(ctx, node, tdStyle, scaleX, maxImg, { forceJc: cellAlign, spacingBefore: 0, spacingAfter: 0 });
        } else {
          inlineAcc += collectInlineRuns(ctx, node, mergeInlineStyle(tdStyle, node), true, maxImg);
        }
      }
    });
    if (inlineAcc) xml += buildParagraphXml(inlineAcc, { jc: cellAlign, spacingBefore: 0, spacingAfter: 0 });
    return xml;
  }

  function isHorizontalFlexOrGrid(el) {
    const cs = safeStyle(el);
    if (cs.display === 'flex' || cs.display === 'inline-flex') {
      return (cs.flexDirection || 'row').startsWith('row');
    }
    if (cs.display === 'grid' || cs.display === 'inline-grid') {
      return true;
    }
    if (el.classList && (el.classList.contains('flex') || el.classList.contains('inline-flex'))) {
      return !el.classList.contains('flex-col');
    }
    if (el.classList && el.classList.contains('grid')) {
      return true;
    }
    return false;
  }

  function walkNodeChildrenOrLeaf(ctx, el, parentStyle, scaleX, contentTwips, overrideOpts) {
    if (!el || el.nodeType !== 1 || isHiddenEl(el)) return '';
    const tag = el.tagName;

    if (el.classList.contains('official-letterhead')) {
      return buildLetterheadTableXml(ctx, el, parentStyle, contentTwips, scaleX);
    }
    if (tag === 'TABLE') {
      return buildDataTableXml(ctx, el, parentStyle, contentTwips, scaleX);
    }
    if (tag === 'HR') {
      return buildParagraphXml('', { spacingBefore: 20, spacingAfter: 40, borders: { bottom: { val: 'single', sz: 6, color: '111111' } } });
    }

    const st = mergeInlineStyle(parentStyle, el);
    const maxImg = Math.round((contentTwips / PX_TO_TWIPS) * 0.92);

    // Handle <ul> / <ol> lists
    if (tag === 'UL' || tag === 'OL') {
      let listXml = '';
      const items = Array.from(el.children).filter(c => c.tagName === 'LI' && !isHiddenEl(c));
      items.forEach((li, idx) => {
        const prefix = tag === 'OL' ? `${idx + 1}. ` : '• ';
        listXml += leafBlockToParagraphs(ctx, li, st, scaleX, maxImg, { listPrefix: prefix, spacingBefore: 10, spacingAfter: 25 });
      });
      return listXml;
    }

    // Handle horizontal Flexbox / Grid rows with child blocks
    const visChildren = Array.from(el.children).filter(c => !isHiddenEl(c));
    if (isHorizontalFlexOrGrid(el) && visChildren.length > 0 && visChildren.length <= 6) {
      const hasMultipleOrRightEnd = visChildren.length >= 2 || safeStyle(el).justifyContent === 'flex-end' || el.classList.contains('justify-end');
      if (hasMultipleOrRightEnd && !el.closest('#docxBlankBody')) {
        return buildFlexRowTableXml(ctx, el, visChildren, parentStyle, contentTwips, scaleX);
      }
      if (hasMultipleOrRightEnd && (el.classList.contains('docx-page-header') || el.classList.contains('docx-page-footer') || el.classList.contains('justify-between') || el.classList.contains('justify-end'))) {
        return buildFlexRowTableXml(ctx, el, visChildren, parentStyle, contentTwips, scaleX);
      }
    }

    // Free-float elements: convert with left indent matching X position
    if (el.classList.contains('free-float-box')) {
      const boxLeft = parseFloat(el.style.left) || 0;
      const bodyEl = el.querySelector('.free-float-content') || el;
      const boxXml = walkNodeChildrenOrLeaf(ctx, bodyEl, st, scaleX, contentTwips, {
        indentLeft: Math.round(boxLeft * scaleX),
        spacingBefore: 20,
        spacingAfter: 30
      });
      return boxXml;
    }

    // Recurse if container has block children
    const blockTags = new Set(['DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE', 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'TABLE', 'BLOCKQUOTE', 'HR']);
    const hasBlockChildren = visChildren.some(ch => blockTags.has(ch.tagName));
    if (hasBlockChildren) {
      let out = '';
      let inlineBuffer = '';
      Array.from(el.childNodes).forEach(node => {
        if (node.nodeType === 3) {
          if (node.nodeValue.trim()) inlineBuffer += emitTextRuns(node.nodeValue, st, true);
        } else if (node.nodeType === 1 && !isHiddenEl(node)) {
          if (blockTags.has(node.tagName)) {
            if (inlineBuffer) {
              out += buildParagraphXml(inlineBuffer, Object.assign({ jc: mapTextAlign(safeStyle(el).textAlign), spacingBefore: 0, spacingAfter: 20 }, overrideOpts || {}));
              inlineBuffer = '';
            }
            out += walkNodeChildrenOrLeaf(ctx, node, st, scaleX, contentTwips, overrideOpts);
          } else {
            inlineBuffer += collectInlineRuns(ctx, node, mergeInlineStyle(st, node), true, maxImg);
          }
        }
      });
      if (inlineBuffer) {
        out += buildParagraphXml(inlineBuffer, Object.assign({ jc: mapTextAlign(safeStyle(el).textAlign), spacingBefore: 0, spacingAfter: 20 }, overrideOpts || {}));
      }
      return out;
    }

    return leafBlockToParagraphs(ctx, el, parentStyle, scaleX, maxImg, overrideOpts);
  }

  // ---------------------------------------------------------------------------
  // 5. Per-Page Geometry + Full OOXML Document Assembly
  // ---------------------------------------------------------------------------
  function getPageMetrics(pageEl, options) {
    const cs = safeStyle(pageEl);
    const isPortraitClass = pageEl.classList.contains('sejda-page-portrait');
    const isLandscapeClass = pageEl.classList.contains('sejda-page-landscape');

    let pageWMm = options.pageWidthMm;
    let pageHMm = options.pageHeightMm;
    if (!pageWMm || !pageHMm || isPortraitClass || isLandscapeClass) {
      if (isPortraitClass) { pageWMm = 210; pageHMm = 297; }
      else if (isLandscapeClass) { pageWMm = 297; pageHMm = 210; }
      else {
        pageWMm = pageWMm || (options.landscape !== false ? 297 : 210);
        pageHMm = pageHMm || (options.landscape !== false ? 210 : 297);
      }
    }

    const pgW = Math.round(pageWMm * MM_TO_TWIPS);
    const pgH = Math.round(pageHMm * MM_TO_TWIPS);
    const orient = pgW >= pgH ? 'landscape' : 'portrait';

    const ptTw = Math.max(180, Math.round((parseFloat(cs.paddingTop) || 22.6) * PX_TO_TWIPS));
    const prTw = Math.max(180, Math.round((parseFloat(cs.paddingRight) || 30.2) * PX_TO_TWIPS));
    const pbTw = Math.max(180, Math.round((parseFloat(cs.paddingBottom) || 22.6) * PX_TO_TWIPS));
    const plTw = Math.max(180, Math.round((parseFloat(cs.paddingLeft) || 30.2) * PX_TO_TWIPS));

    const contentTwips = Math.max(2880, pgW - plTw - prTw);
    const rect = pageEl.getBoundingClientRect ? pageEl.getBoundingClientRect() : null;
    const liveInnerPx = (rect && rect.width > 120)
      ? Math.max(120, rect.width - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0))
      : (contentTwips / PX_TO_TWIPS);

    const scaleX = contentTwips / liveInnerPx;
    return { pgW, pgH, orient, ptTw, prTw, pbTw, plTw, contentTwips, scaleX };
  }

  function buildSectPrXml(m, withPageBreakType) {
    return `<w:sectPr>` +
      (withPageBreakType ? '<w:type w:val="nextPage"/>' : '') +
      `<w:pgSz w:w="${m.pgW}" w:h="${m.pgH}" w:orient="${m.orient}"/>` +
      `<w:pgMar w:top="${m.ptTw}" w:right="${m.prTw}" w:bottom="${m.pbTw}" w:left="${m.plTw}" w:header="180" w:footer="180" w:gutter="0"/>` +
      `<w:cols w:space="720"/>` +
      `</w:sectPr>`;
  }

  function sameSectionDims(a, b) {
    return a.pgW === b.pgW && a.pgH === b.pgH && a.ptTw === b.ptTw && a.prTw === b.prTw && a.pbTw === b.pbTw && a.plTw === b.plTw;
  }

  function buildOoxmlDocxBytes(pages, options) {
    const opts = options || {};
    const pageEls = Array.isArray(pages) ? pages : [pages];
    const ctx = createDocxContext(opts.landscape !== false);

    const baseStyle = {
      fontFamily: 'Noto Sans Devanagari',
      szHalfPt: 20,
      color: '000000',
      bold: false,
      italic: false,
      underline: false,
      strike: false
    };

    const pageMetricsList = pageEls.map(p => getPageMetrics(p, opts));
    let bodyXml = '';

    pageEls.forEach((pageEl, idx) => {
      const m = pageMetricsList[idx];
      const nextM = pageMetricsList[idx + 1];

      // Walk all visible blocks inside page
      const children = Array.from(pageEl.children).filter(c => !isHiddenEl(c));
      let pageBodyXml = '';
      children.forEach(child => {
        pageBodyXml += walkNodeChildrenOrLeaf(ctx, child, baseStyle, m.scaleX, m.contentTwips);
      });
      if (!pageBodyXml) pageBodyXml = '<w:p/>';

      bodyXml += pageBodyXml;

      // Page separator between pages (mixed section properties if orientation/size differs, else clean page break)
      if (idx < pageEls.length - 1) {
        if (!sameSectionDims(m, nextM)) {
          bodyXml += buildParagraphXml('', { sectPrXml: buildSectPrXml(m, false), spacingBefore: 0, spacingAfter: 0 });
        } else {
          bodyXml += `<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>`;
        }
      }
    });

    const lastM = pageMetricsList[pageMetricsList.length - 1] || getPageMetrics(pageEls[0], opts);
    bodyXml += buildSectPrXml(lastM, false);

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<w:document xmlns:w="${W_NS}" xmlns:r="${R_NS}" xmlns:wp="${WP_NS}" xmlns:a="${A_NS}" xmlns:pic="${PIC_NS}">` +
      `<w:body>${bodyXml}</w:body></w:document>`;

    const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<w:styles xmlns:w="${W_NS}">` +
      `<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Noto Sans Devanagari" w:hAnsi="Noto Sans Devanagari" w:cs="Noto Sans Devanagari" w:eastAsia="Noto Sans Devanagari"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="en-IN" w:bidi="hi-IN"/></w:rPr></w:rPrDefault>` +
      `<w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
      `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
      `<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblCellMar><w:top w:w="30" w:type="dxa"/><w:left w:w="50" w:type="dxa"/><w:bottom w:w="30" w:type="dxa"/><w:right w:w="50" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>` +
      `</w:styles>`;

    const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>` +
      `</Relationships>`;

    const docRelsList = [
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`
    ];
    ctx.mediaList.forEach(m => {
      docRelsList.push(`<Relationship Id="${m.rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${m.filename}"/>`);
    });
    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${docRelsList.join('')}</Relationships>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Default Extension="png" ContentType="image/png"/>` +
      `<Default Extension="jpg" ContentType="image/jpeg"/>` +
      `<Default Extension="jpeg" ContentType="image/jpeg"/>` +
      `<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>` +
      `<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>` +
      `</Types>`;

    const zipEntries = [
      { name: '[Content_Types].xml', data: contentTypesXml },
      { name: '_rels/.rels', data: relsXml },
      { name: 'word/_rels/document.xml.rels', data: docRelsXml },
      { name: 'word/styles.xml', data: stylesXml },
      { name: 'word/document.xml', data: documentXml }
    ];
    ctx.mediaList.forEach(m => {
      zipEntries.push({ name: `word/media/${m.filename}`, data: m.bytes });
    });

    return buildStoredZip(zipEntries);
  }

  function buildOoxmlDocxBlob(pages, options) {
    const bytes = buildOoxmlDocxBytes(pages, options);
    return new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    });
  }

  window.buildOoxmlDocxBytes = buildOoxmlDocxBytes;
  window.buildOoxmlDocxBlob = buildOoxmlDocxBlob;
})(window);
