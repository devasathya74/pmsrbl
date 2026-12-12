// PMS Monthly Report - Free Anywhere Paper Canvas (MS Word Tap-to-Move, 8-Handle Resize, Draw, Type & Insert)

(function () {
  'use strict';

  const FREE_LAYER_KEY = 'pms_monthly_free_layer_v1';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const state = {
    tool: 'select',
    ink: '#0284c7',
    blocksUnlocked: false,
    activePage: null,
    initialized: false,
    drawSession: null,
    selected: null // { kind: 'box'|'block'|'svg', el, page }
  };

  function getPages() {
    return [...document.querySelectorAll('.a4-landscape-page')];
  }

  function getActivePage() {
    if (state.activePage && document.body.contains(state.activePage)) return state.activePage;
    const fromTarget = window.officeTarget?.closest?.('.a4-landscape-page');
    if (fromTarget) return fromTarget;
    return document.getElementById('page1') || getPages()[0] || null;
  }

  function getPageScale(page) {
    const rect = page.getBoundingClientRect();
    return {
      rect,
      sx: (rect.width || 1) / (page.offsetWidth || rect.width || 1),
      sy: (rect.height || 1) / (page.offsetHeight || rect.height || 1)
    };
  }

  function getStrokeWidth() {
    return parseFloat(document.getElementById('freeDrawWidth')?.value || '2.5') || 2.5;
  }

  function getSvgPoint(svg, clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    const vb = (svg.getAttribute('viewBox') || '0 0 1122 793').split(/\s+/).map(Number);
    const vbW = vb[2] || rect.width || 1122;
    const vbH = vb[3] || rect.height || 793;
    return {
      x: Math.round((((clientX - rect.left) / (rect.width || 1)) * vbW) * 10) / 10,
      y: Math.round((((clientY - rect.top) / (rect.height || 1)) * vbH) * 10) / 10
    };
  }

  function getMovableBlocks(page) {
    if (!page) return [];
    return [...page.children].filter(el =>
      el instanceof HTMLElement &&
      !el.classList.contains('free-draw-svg') &&
      !el.classList.contains('free-float-box') &&
      !el.classList.contains('page-number-badge') &&
      !el.classList.contains('no-print') &&
      el.id !== 'canvasSelectionOverlay'
    );
  }

  function ensurePageSvg(page) {
    if (!page) return null;
    if (getComputedStyle(page).position === 'static') page.style.position = 'relative';
    let svg = page.querySelector(':scope > .free-draw-svg');
    if (!svg) {
      svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'free-draw-svg');
      svg.setAttribute('xmlns', SVG_NS);
      svg.setAttribute('preserveAspectRatio', 'none');
      const w = Math.max(400, Math.round(page.clientWidth || page.offsetWidth || 1122));
      const h = Math.max(300, Math.round(page.clientHeight || page.offsetHeight || 793));
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      page.appendChild(svg);
    } else if (!svg.getAttribute('viewBox')) {
      const w = Math.max(400, Math.round(page.clientWidth || page.offsetWidth || 1122));
      const h = Math.max(300, Math.round(page.clientHeight || page.offsetHeight || 793));
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    }
    bindSvgEvents(svg, page);
    return svg;
  }

  /* ==================== MS WORD TAP-TO-MOVE SELECTION OVERLAY ==================== */
  function removeSelectionOverlay() {
    document.getElementById('canvasSelectionOverlay')?.remove();
    state.selected = null;
  }

  function parseSvgTransform(el) {
    const raw = el.getAttribute('transform') || '';
    const tMatch = raw.match(/translate\(\s*([-\d.]+)(?:[\s,]+([-\d.]+))?\s*\)/);
    const sMatch = raw.match(/scale\(\s*([-\d.]+)(?:[\s,]+([-\d.]+))?\s*\)/);
    return {
      tx: tMatch ? parseFloat(tMatch[1]) || 0 : 0,
      ty: tMatch ? parseFloat(tMatch[2] ?? 0) || 0 : 0,
      sx: sMatch ? parseFloat(sMatch[1]) || 1 : 1,
      sy: sMatch ? parseFloat(sMatch[2] ?? sMatch[1]) || 1 : 1
    };
  }

  function setSvgTransform(el, tr) {
    el.setAttribute(
      'transform',
      `translate(${Math.round(tr.tx * 10) / 10} ${Math.round(tr.ty * 10) / 10}) scale(${Math.round(tr.sx * 1000) / 1000} ${Math.round(tr.sy * 1000) / 1000})`
    );
  }

  function getElPageRect(el, page) {
    const pScale = getPageScale(page);
    const r = el.getBoundingClientRect();
    const pr = pScale.rect;
    return {
      left: Math.round((r.left - pr.left) / pScale.sx),
      top: Math.round((r.top - pr.top) / pScale.sy),
      width: Math.max(16, Math.round(r.width / pScale.sx)),
      height: Math.max(16, Math.round(r.height / pScale.sy))
    };
  }

  function updateOverlayBounds() {
    const sel = state.selected;
    const ov = document.getElementById('canvasSelectionOverlay');
    if (!sel || !ov || !document.body.contains(sel.el) || !document.body.contains(sel.page)) {
      removeSelectionOverlay();
      return;
    }
    const r = getElPageRect(sel.el, sel.page);
    ov.style.left = r.left + 'px';
    ov.style.top = r.top + 'px';
    ov.style.width = r.width + 'px';
    ov.style.height = r.height + 'px';
    const dim = ov.querySelector('.canvas-sel-dim');
    if (dim) dim.textContent = `${r.width}×${r.height}`;
  }

  function selectCanvasElement(el, page) {
    if (!el || !page) return;
    if (getComputedStyle(page).position === 'static') page.style.position = 'relative';
    state.activePage = page;

    let kind = 'block';
    if (el.classList?.contains('free-float-box')) kind = 'box';
    else if ((typeof SVGElement !== 'undefined' && el instanceof SVGElement) || (el.namespaceURI && el.namespaceURI.includes('svg'))) kind = 'svg';

    removeSelectionOverlay();
    state.selected = { kind, el, page };

    const ov = document.createElement('div');
    ov.id = 'canvasSelectionOverlay';
    ov.className = 'no-print';

    const label =
      kind === 'svg' ? 'ड्रॉइंग' :
      kind === 'box' ? (el.dataset.freeType === 'table' ? 'फ्री टेबल' : el.dataset.freeType === 'image' ? 'इमेज' : 'टेक्स्ट') :
      (el.classList.contains('table-drag-wrapper') ? 'तालिका' : 'ब्लॉक');

    const bar = document.createElement('div');
    bar.className = 'canvas-sel-bar no-print';
    bar.innerHTML = `
      <span class="cursor-move">✥ ${label}</span>
      <span class="canvas-sel-dim">0×0</span>
      ${kind === 'block' ? `<button type="button" data-ov="reset" title="मूल स्थान/आकार पर लौटाएँ">↺ रीसेट</button>` : ''}
      ${kind === 'box' ? `<button type="button" data-ov="dup" title="डुप्लिकेट बनाएँ">⎘ कॉपी</button>` : ''}
      ${kind !== 'block' ? `<button type="button" class="del" data-ov="del" title="हटाएँ">✕</button>` : `<button type="button" data-ov="done" title="चयन बंद करें">✓</button>`}
    `;
    ov.appendChild(bar);

    ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].forEach(dir => {
      const h = document.createElement('div');
      h.className = 'canvas-sel-handle no-print';
      h.dataset.dir = dir;
      h.title = 'आकार बदलें (Resize)';
      h.addEventListener('pointerdown', ev => startOverlayResize(ev, dir), { passive: false });
      ov.appendChild(h);
    });

    bar.addEventListener('click', ev => {
      const btn = ev.target.closest('button[data-ov]');
      if (!btn) return;
      ev.preventDefault();
      ev.stopPropagation();
      const act = btn.dataset.ov;
      if (act === 'done') {
        removeSelectionOverlay();
      } else if (act === 'del') {
        window.wordRecordUndo?.();
        el.remove();
        removeSelectionOverlay();
        saveFreeLayer();
        window.showToast?.('आइटम हटाया गया', 'info');
      } else if (act === 'reset') {
        window.wordRecordUndo?.();
        el.style.removeProperty('left');
        el.style.removeProperty('top');
        el.style.removeProperty('width');
        el.style.removeProperty('min-height');
        const innerTbl = el.querySelector?.('.report-table, .student-matrix-table');
        if (innerTbl && typeof window.v4ResetSize === 'function') {
          window.officeTarget = innerTbl.querySelector('td,th') || innerTbl;
          window.v4ResetSize();
        }
        saveFreeLayer();
        updateOverlayBounds();
        window.showToast?.('ब्लॉक मूल स्थिति पर लौटाया गया', 'info');
      } else if (act === 'dup') {
        duplicateSelectedBox(el, page);
      }
    });

    // Double-click overlay on a text box or table block jumps right back to editing it
    ov.addEventListener('dblclick', ev => {
      ev.stopPropagation();
      const target = state.selected?.el;
      removeSelectionOverlay();
      if (state.tool === 'move') window.freeSetTool('select');
      const editable = target?.querySelector?.('[contenteditable="true"]');
      if (editable) {
        editable.focus();
        window.officeTarget = editable;
      }
    });

    ov.addEventListener('pointerdown', ev => {
      if (ev.target.closest('.canvas-sel-handle') || ev.target.closest('button[data-ov]')) return;
      startOverlayMove(ev);
    }, { passive: false });

    page.appendChild(ov);
    updateOverlayBounds();
  }

  function startOverlayMove(e) {
    const sel = state.selected;
    if (!sel) return;
    e.preventDefault();
    e.stopPropagation();
    window.wordRecordUndo?.();

    const { sx, sy } = getPageScale(sel.page);
    const startX = e.clientX;
    const startY = e.clientY;

    if (sel.kind === 'svg') {
      const baseTr = parseSvgTransform(sel.el);
      const svg = sel.el.closest('svg');
      const vb = (svg?.getAttribute('viewBox') || '0 0 1122 793').split(/\s+/).map(Number);
      const rect = svg?.getBoundingClientRect() || { width: 1122, height: 793 };
      const ratioX = (vb[2] || 1122) / (rect.width || 1122);
      const ratioY = (vb[3] || 793) / (rect.height || 793);

      const onMove = ev => {
        ev.preventDefault();
        setSvgTransform(sel.el, {
          tx: baseTr.tx + (ev.clientX - startX) * ratioX,
          ty: baseTr.ty + (ev.clientY - startY) * ratioY,
          sx: baseTr.sx,
          sy: baseTr.sy
        });
        updateOverlayBounds();
      };
      const onUp = () => {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        saveFreeLayer();
        window.richAfterEdit?.();
      };
      document.addEventListener('pointermove', onMove, { passive: false });
      document.addEventListener('pointerup', onUp, { passive: false });
      document.addEventListener('pointercancel', onUp, { passive: false });
      return;
    }

    if (sel.kind === 'block' && getComputedStyle(sel.el).position === 'static') {
      sel.el.style.position = 'relative';
    }
    const origL = parseFloat(sel.el.style.left) || 0;
    const origT = parseFloat(sel.el.style.top) || 0;

    const onMove = ev => {
      ev.preventDefault();
      const dx = Math.round((ev.clientX - startX) / sx);
      const dy = Math.round((ev.clientY - startY) / sy);
      sel.el.style.left = (origL + dx) + 'px';
      sel.el.style.top = (origT + dy) + 'px';
      updateOverlayBounds();
    };
    const onUp = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      saveFreeLayer();
      window.richAfterEdit?.();
    };
    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp, { passive: false });
    document.addEventListener('pointercancel', onUp, { passive: false });
  }

  function startOverlayResize(e, dir) {
    const sel = state.selected;
    if (!sel) return;
    e.preventDefault();
    e.stopPropagation();
    window.wordRecordUndo?.();

    const { sx, sy } = getPageScale(sel.page);
    const startX = e.clientX;
    const startY = e.clientY;
    const startRect = getElPageRect(sel.el, sel.page);

    if (sel.kind === 'svg') {
      const baseTr = parseSvgTransform(sel.el);
      const onMove = ev => {
        ev.preventDefault();
        const dx = (ev.clientX - startX) / sx;
        const dy = (ev.clientY - startY) / sy;
        let factorX = baseTr.sx;
        let factorY = baseTr.sy;
        if (dir.includes('e')) factorX = Math.max(0.2, baseTr.sx * ((startRect.width + dx) / Math.max(20, startRect.width)));
        if (dir.includes('w')) factorX = Math.max(0.2, baseTr.sx * ((startRect.width - dx) / Math.max(20, startRect.width)));
        if (dir.includes('s')) factorY = Math.max(0.2, baseTr.sy * ((startRect.height + dy) / Math.max(20, startRect.height)));
        if (dir.includes('n')) factorY = Math.max(0.2, baseTr.sy * ((startRect.height - dy) / Math.max(20, startRect.height)));
        setSvgTransform(sel.el, { tx: baseTr.tx, ty: baseTr.ty, sx: factorX, sy: factorY });
        updateOverlayBounds();
      };
      const onUp = () => {
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        saveFreeLayer();
        window.richAfterEdit?.();
      };
      document.addEventListener('pointermove', onMove, { passive: false });
      document.addEventListener('pointerup', onUp, { passive: false });
      document.addEventListener('pointercancel', onUp, { passive: false });
      return;
    }

    if (sel.kind === 'block' && getComputedStyle(sel.el).position === 'static') {
      sel.el.style.position = 'relative';
    }
    const origL = parseFloat(sel.el.style.left) || 0;
    const origT = parseFloat(sel.el.style.top) || 0;
    const origW = startRect.width;
    const origH = startRect.height;

    const innerTbl = sel.el.querySelector?.(':scope > table, .report-table, .student-matrix-table');
    const initCols = innerTbl && typeof measureTableColumnWidths === 'function' ? measureTableColumnWidths(innerTbl) : null;

    const onMove = ev => {
      ev.preventDefault();
      const dx = Math.round((ev.clientX - startX) / sx);
      const dy = Math.round((ev.clientY - startY) / sy);

      let newW = origW;
      let newH = origH;
      let newL = origL;
      let newT = origT;

      if (dir.includes('e')) newW = Math.max(48, origW + dx);
      if (dir.includes('w')) {
        newW = Math.max(48, origW - dx);
        newL = origL + (origW - newW);
      }
      if (dir.includes('s')) newH = Math.max(24, origH + dy);
      if (dir.includes('n')) {
        newH = Math.max(24, origH - dy);
        newT = origT + (origH - newH);
      }

      if (dir.includes('w')) sel.el.style.left = newL + 'px';
      if (dir.includes('n')) sel.el.style.top = newT + 'px';

      if (dir.includes('e') || dir.includes('w')) {
        sel.el.style.width = newW + 'px';
        if (innerTbl && initCols && initCols.length && typeof applyColumnWidthsFromArray === 'function') {
          const factor = newW / Math.max(40, origW);
          applyColumnWidthsFromArray(innerTbl, initCols.map(w => Math.max(18, Math.round(w * factor))));
        }
      }
      if (dir.includes('s') || dir.includes('n')) {
        if (sel.kind === 'box') sel.el.style.height = newH + 'px';
        else sel.el.style.minHeight = newH + 'px';
      }

      updateOverlayBounds();
    };

    const onUp = () => {
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onUp);
      if (innerTbl && typeof saveTableSizes === 'function') saveTableSizes();
      saveFreeLayer();
      window.richAfterEdit?.();
    };

    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp, { passive: false });
    document.addEventListener('pointercancel', onUp, { passive: false });
  }

  function duplicateSelectedBox(box, page) {
    if (!box || !page) return;
    window.wordRecordUndo?.();
    const content = box.querySelector('.free-box-content');
    const clone = buildFreeBox({
      type: box.dataset.freeType || 'text',
      left: (parseFloat(box.style.left) || 40) + 22,
      top: (parseFloat(box.style.top) || 40) + 22,
      width: box.style.width ? parseFloat(box.style.width) : 0,
      height: box.style.height ? parseFloat(box.style.height) : 0,
      hasBorder: box.classList.contains('has-border'),
      contentHtml: content ? content.innerHTML : '',
      contentStyle: content ? content.style.cssText : ''
    });
    page.appendChild(clone);
    window.richEnsureEditable?.();
    saveFreeLayer();
    selectCanvasElement(clone, page);
  }

  function resolveTapTarget(rawTarget, page, clientX, clientY) {
    if (!page || !rawTarget) return null;
    if (rawTarget.closest('#canvasSelectionOverlay, .table-mini-action-bar, .no-print')) return null;

    const floatBox = rawTarget.closest('.free-float-box');
    if (floatBox && page.contains(floatBox)) return floatBox;

    // Check SVG shapes under tap point even when transparent interior
    const svg = page.querySelector(':scope > .free-draw-svg');
    if (svg && document.elementsFromPoint) {
      const hits = document.elementsFromPoint(clientX, clientY);
      for (const h of hits) {
        if (svg.contains(h) && h !== svg) {
          const g = h.closest('g');
          return g && svg.contains(g) ? g : h;
        }
      }
    }

    // Standard page block: table wrapper, header, heading, footer, or direct child container
    const directBlocks = getMovableBlocks(page);
    let node = rawTarget;
    while (node && node !== page) {
      if (directBlocks.includes(node)) return node;
      node = node.parentElement;
    }
    return null;
  }

  /* ==================== SVG VECTOR DRAWING ==================== */
  function updateArrowGroup(g, x1, y1, x2, y2, ink, sw) {
    const line = g.querySelector('line');
    const head = g.querySelector('polygon');
    if (line) {
      line.setAttribute('x1', x1);
      line.setAttribute('y1', y1);
      line.setAttribute('x2', x2);
      line.setAttribute('y2', y2);
    }
    if (head) {
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const len = Math.max(10, sw * 3.8);
      const a1 = angle - Math.PI / 7;
      const a2 = angle + Math.PI / 7;
      const p1x = (x2 - len * Math.cos(a1)).toFixed(1);
      const p1y = (y2 - len * Math.sin(a1)).toFixed(1);
      const p2x = (x2 - len * Math.cos(a2)).toFixed(1);
      const p2y = (y2 - len * Math.sin(a2)).toFixed(1);
      head.setAttribute('points', `${x2},${y2} ${p1x},${p1y} ${p2x},${p2y}`);
      head.setAttribute('fill', ink);
    }
  }

  function eraseAtEvent(svg, e) {
    const els = document.elementsFromPoint ? document.elementsFromPoint(e.clientX, e.clientY) : [e.target];
    let erased = false;
    for (const hit of els) {
      if (!svg.contains(hit) || hit === svg) continue;
      const g = hit.closest('g');
      const shape = g && svg.contains(g) ? g : hit;
      if (shape && shape.parentNode === svg) {
        if (!state.eraseRecorded) {
          window.wordRecordUndo?.();
          state.eraseRecorded = true;
        }
        shape.remove();
        erased = true;
        break;
      }
    }
    if (erased) saveFreeLayer();
  }

  function bindSvgEvents(svg, page) {
    if (svg.dataset.freeBound === '1') return;
    svg.dataset.freeBound = '1';

    svg.addEventListener('pointerdown', e => {
      state.activePage = page;
      if (state.tool === 'select' || state.tool === 'text') return;

      // Tap-to-Move mode selects SVG shape instead of drawing!
      if (state.tool === 'move') {
        const hit = resolveTapTarget(e.target, page, e.clientX, e.clientY);
        if (hit) {
          e.preventDefault();
          e.stopPropagation();
          selectCanvasElement(hit, page);
        } else {
          removeSelectionOverlay();
        }
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      if (state.tool === 'eraser') {
        state.eraseRecorded = false;
        state.drawSession = { mode: 'eraser', svg };
        eraseAtEvent(svg, e);
        return;
      }

      if (state.tool === 'whiteout') {
        const { rect, sx, sy } = getPageScale(page);
        const startX = (e.clientX - rect.left) / sx;
        const startY = (e.clientY - rect.top) / sy;
        const ghost = document.createElement('div');
        ghost.className = 'sejda-whiteout-ghost no-print';
        ghost.style.cssText = `position:absolute;left:${startX}px;top:${startY}px;width:4px;height:4px;background:rgba(255,255,255,0.92);border:1.5px dashed #f59e0b;z-index:55;pointer-events:none;`;
        page.appendChild(ghost);
        state.drawSession = { mode: 'whiteout', svg, page, ghost, startX, startY };
        return;
      }

      window.wordRecordUndo?.();
      const pt = getSvgPoint(svg, e.clientX, e.clientY);
      const ink = state.ink || '#0284c7';
      const sw = getStrokeWidth();
      const shapeStyle = window.__sejdaShapeStyle || { fill: 'none', opacity: 1 };
      let el = null;
      let pts = null;

      if (state.tool === 'pen' || state.tool === 'highlighter') {
        el = document.createElementNS(SVG_NS, 'path');
        pts = [[pt.x, pt.y]];
        el.setAttribute('d', `M ${pt.x} ${pt.y} L ${pt.x + 0.1} ${pt.y}`);
        el.setAttribute('fill', 'none');
        el.setAttribute('stroke', ink);
        el.setAttribute('stroke-linecap', 'round');
        el.setAttribute('stroke-linejoin', 'round');
        if (state.tool === 'highlighter') {
          el.setAttribute('stroke-width', Math.max(12, sw * 3.2));
          el.setAttribute('stroke-opacity', '0.38');
        } else {
          el.setAttribute('stroke-width', sw);
          if (shapeStyle.opacity < 1) el.setAttribute('stroke-opacity', String(shapeStyle.opacity));
        }
      } else if (state.tool === 'line') {
        el = document.createElementNS(SVG_NS, 'line');
        el.setAttribute('x1', pt.x);
        el.setAttribute('y1', pt.y);
        el.setAttribute('x2', pt.x);
        el.setAttribute('y2', pt.y);
        el.setAttribute('stroke', ink);
        el.setAttribute('stroke-width', sw);
        el.setAttribute('stroke-linecap', 'round');
        if (shapeStyle.opacity < 1) el.setAttribute('stroke-opacity', String(shapeStyle.opacity));
      } else if (state.tool === 'arrow') {
        el = document.createElementNS(SVG_NS, 'g');
        const ln = document.createElementNS(SVG_NS, 'line');
        ln.setAttribute('stroke', ink);
        ln.setAttribute('stroke-width', sw);
        ln.setAttribute('stroke-linecap', 'round');
        const head = document.createElementNS(SVG_NS, 'polygon');
        el.append(ln, head);
        if (shapeStyle.opacity < 1) el.setAttribute('opacity', String(shapeStyle.opacity));
        updateArrowGroup(el, pt.x, pt.y, pt.x + 1, pt.y, ink, sw);
      } else if (state.tool === 'rect') {
        el = document.createElementNS(SVG_NS, 'rect');
        el.setAttribute('x', pt.x);
        el.setAttribute('y', pt.y);
        el.setAttribute('width', 2);
        el.setAttribute('height', 2);
        el.setAttribute('fill', shapeStyle.fill || 'none');
        el.setAttribute('stroke', ink);
        el.setAttribute('stroke-width', sw);
        if (shapeStyle.opacity < 1) el.setAttribute('opacity', String(shapeStyle.opacity));
      } else if (state.tool === 'circle') {
        el = document.createElementNS(SVG_NS, 'ellipse');
        el.setAttribute('cx', pt.x);
        el.setAttribute('cy', pt.y);
        el.setAttribute('rx', 1);
        el.setAttribute('ry', 1);
        el.setAttribute('fill', shapeStyle.fill || 'none');
        el.setAttribute('stroke', ink);
        el.setAttribute('stroke-width', sw);
        if (shapeStyle.opacity < 1) el.setAttribute('opacity', String(shapeStyle.opacity));
      }

      if (el) {
        svg.appendChild(el);
        state.drawSession = { mode: state.tool, svg, el, start: pt, pts, ink, sw };
      }
    }, { passive: false });
  }

  document.addEventListener('pointermove', e => {
    const ds = state.drawSession;
    if (!ds) return;
    e.preventDefault();
    if (ds.mode === 'eraser') {
      eraseAtEvent(ds.svg, e);
      return;
    }
    if (ds.mode === 'whiteout') {
      const { rect, sx, sy } = getPageScale(ds.page);
      const curX = (e.clientX - rect.left) / sx;
      const curY = (e.clientY - rect.top) / sy;
      const gx = Math.min(ds.startX, curX);
      const gy = Math.min(ds.startY, curY);
      const gw = Math.max(8, Math.abs(curX - ds.startX));
      const gh = Math.max(8, Math.abs(curY - ds.startY));
      ds.ghost.style.left = gx + 'px';
      ds.ghost.style.top = gy + 'px';
      ds.ghost.style.width = gw + 'px';
      ds.ghost.style.height = gh + 'px';
      ds.curRect = { left: gx, top: gy, width: gw, height: gh };
      return;
    }
    const pt = getSvgPoint(ds.svg, e.clientX, e.clientY);
    if (ds.mode === 'pen' || ds.mode === 'highlighter') {
      const last = ds.pts[ds.pts.length - 1];
      if (Math.hypot(pt.x - last[0], pt.y - last[1]) >= 1.5) {
        ds.pts.push([pt.x, pt.y]);
        ds.el.setAttribute('d', 'M ' + ds.pts.map(p => `${p[0]} ${p[1]}`).join(' L '));
      }
    } else if (ds.mode === 'line') {
      ds.el.setAttribute('x2', pt.x);
      ds.el.setAttribute('y2', pt.y);
    } else if (ds.mode === 'arrow') {
      updateArrowGroup(ds.el, ds.start.x, ds.start.y, pt.x, pt.y, ds.ink, ds.sw);
    } else if (ds.mode === 'rect') {
      const rx = Math.min(ds.start.x, pt.x);
      const ry = Math.min(ds.start.y, pt.y);
      ds.el.setAttribute('x', rx);
      ds.el.setAttribute('y', ry);
      ds.el.setAttribute('width', Math.max(2, Math.abs(pt.x - ds.start.x)));
      ds.el.setAttribute('height', Math.max(2, Math.abs(pt.y - ds.start.y)));
    } else if (ds.mode === 'circle') {
      const cx = (ds.start.x + pt.x) / 2;
      const cy = (ds.start.y + pt.y) / 2;
      ds.el.setAttribute('cx', cx);
      ds.el.setAttribute('cy', cy);
      ds.el.setAttribute('rx', Math.max(2, Math.abs(pt.x - ds.start.x) / 2));
      ds.el.setAttribute('ry', Math.max(2, Math.abs(pt.y - ds.start.y) / 2));
    }
  }, { passive: false });

  function finishDrawSession() {
    if (!state.drawSession) return;
    const ds = state.drawSession;
    state.drawSession = null;
    state.eraseRecorded = false;
    if (ds.mode === 'whiteout') {
      ds.ghost?.remove();
      const r = ds.curRect || { left: ds.startX, top: ds.startY, width: 140, height: 34 };
      const w = r.width < 18 ? 140 : Math.round(r.width);
      const h = r.height < 14 ? 34 : Math.round(r.height);
      if (typeof window.sejdaSpawnWhiteout === 'function') {
        window.sejdaSpawnWhiteout(ds.page, Math.round(r.left), Math.round(r.top), w, h);
      }
      window.freeSetTool('select');
      return;
    }
    saveFreeLayer();
    window.richAfterEdit?.();
  }
  document.addEventListener('pointerup', finishDrawSession, { passive: true });
  document.addEventListener('pointercancel', finishDrawSession, { passive: true });

  /* ==================== FLOATING BOXES (TEXT / TABLE / IMAGE / STAMP) ==================== */
  function buildFreeBox(opts) {
    const box = document.createElement('div');
    box.className = 'free-float-box' + (opts.hasBorder ? ' has-border' : '') + (opts.extraClass ? ' ' + opts.extraClass : '');
    box.dataset.freeType = opts.type || 'text';
    if (opts.extraClass) box.dataset.extraClass = opts.extraClass;
    box.style.left = (opts.left || 40) + 'px';
    box.style.top = (opts.top || 40) + 'px';
    if (opts.width) box.style.width = opts.width + 'px';
    if (opts.height) box.style.height = opts.height + 'px';
    if (opts.boxStyle) box.style.cssText += ';' + opts.boxStyle;

    const bar = document.createElement('div');
    bar.className = 'free-box-bar no-print';
    const labelMap = { table: 'टेबल', image: 'इमेज', sign: 'हस्ताक्षर', whiteout: 'Whiteout', note: 'नोट', form: 'फ़ॉर्म', link: 'लिंक' };
    const label = labelMap[opts.type] || 'टेक्स्ट';
    bar.innerHTML = `
      <span class="free-box-drag" title="कहीं भी खींचकर ले जाएँ">⋮⋮ ${label}</span>
      ${!['image', 'sign', 'whiteout'].includes(opts.type) ? `<button type="button" class="free-box-mini-btn" data-act="smaller" title="फ़ॉन्ट छोटा">A-</button>
      <button type="button" class="free-box-mini-btn" data-act="larger" title="फ़ॉन्ट बड़ा">A+</button>` : ''}
      <button type="button" class="free-box-mini-btn" data-act="border" title="बॉर्डर चालू/बंद">▭</button>
      <button type="button" class="free-box-mini-btn del" data-act="delete" title="हटाएँ">✕</button>
    `;

    const content = document.createElement('div');
    content.className = 'free-box-content';
    if (opts.type === 'text' || opts.type === 'note') {
      content.setAttribute('contenteditable', 'true');
      content.innerHTML = opts.contentHtml || 'यहाँ लिखें…';
    } else {
      content.innerHTML = opts.contentHtml || '';
    }
    if (opts.contentStyle) content.style.cssText = opts.contentStyle;

    const resizer = document.createElement('div');
    resizer.className = 'free-box-resizer no-print';
    resizer.textContent = '◢';
    resizer.title = 'चौड़ाई/ऊंचाई बदलें';

    box.append(bar, content, resizer);
    bindFreeBox(box);
    return box;
  }

  function bindFreeBox(box) {
    if (box.dataset.freeBoxBound === '1') return;
    box.dataset.freeBoxBound = '1';

    const bar = box.querySelector('.free-box-bar');
    const dragHandle = box.querySelector('.free-box-drag') || bar;
    const resizer = box.querySelector('.free-box-resizer');
    const content = box.querySelector('.free-box-content');

    box.addEventListener('pointerdown', () => {
      document.querySelectorAll('.free-float-box.free-active').forEach(b => {
        if (b !== box) b.classList.remove('free-active');
      });
      box.classList.add('free-active');
      state.activePage = box.closest('.a4-landscape-page');
    });

    if (content) {
      content.addEventListener('input', () => { saveFreeLayer(); window.richAfterEdit?.(); });
      content.addEventListener('change', () => { saveFreeLayer(); });
      content.addEventListener('focus', () => {
        window.officeTarget = content;
        window.syncRibbonActiveStates?.();
      });
    }

    if (bar) {
      bar.addEventListener('click', e => {
        const btn = e.target.closest('.free-box-mini-btn');
        if (!btn) return;
        e.preventDefault();
        e.stopPropagation();
        const act = btn.dataset.act;
        if (act === 'delete') {
          window.wordRecordUndo?.();
          box.remove();
          removeSelectionOverlay();
          saveFreeLayer();
          window.showToast?.('फ्री आइटम हटाया गया', 'info');
        } else if (act === 'border') {
          window.wordRecordUndo?.();
          box.classList.toggle('has-border');
          saveFreeLayer();
        } else if (act === 'smaller' || act === 'larger') {
          window.wordRecordUndo?.();
          const target = content?.querySelector('td,th') || content;
          const cur = parseFloat(getComputedStyle(target).fontSize) || 12.5;
          const next = Math.max(7, Math.min(64, Math.round((cur + (act === 'larger' ? 1.5 : -1.5)) * 10) / 10));
          content?.querySelectorAll('td,th').forEach(c => c.style.setProperty('font-size', next + 'px', 'important'));
          if (content) content.style.setProperty('font-size', next + 'px', 'important');
          saveFreeLayer();
        }
      });
    }

    if (dragHandle) {
      dragHandle.addEventListener('pointerdown', e => {
        if (e.target.closest('.free-box-mini-btn')) return;
        e.preventDefault();
        e.stopPropagation();
        const page = box.closest('.a4-landscape-page');
        if (!page) return;
        window.wordRecordUndo?.();
        const { sx, sy } = getPageScale(page);
        const startX = e.clientX;
        const startY = e.clientY;
        const origL = parseFloat(box.style.left) || box.offsetLeft || 0;
        const origT = parseFloat(box.style.top) || box.offsetTop || 0;

        const onMove = ev => {
          ev.preventDefault();
          box.style.left = Math.max(0, Math.round(origL + (ev.clientX - startX) / sx)) + 'px';
          box.style.top = Math.max(0, Math.round(origT + (ev.clientY - startY) / sy)) + 'px';
          updateOverlayBounds();
        };
        const onUp = () => {
          document.removeEventListener('pointermove', onMove);
          document.removeEventListener('pointerup', onUp);
          document.removeEventListener('pointercancel', onUp);
          saveFreeLayer();
        };
        document.addEventListener('pointermove', onMove, { passive: false });
        document.addEventListener('pointerup', onUp, { passive: false });
        document.addEventListener('pointercancel', onUp, { passive: false });
      }, { passive: false });
    }

    if (resizer) {
      resizer.addEventListener('pointerdown', e => {
        e.preventDefault();
        e.stopPropagation();
        const page = box.closest('.a4-landscape-page');
        if (!page) return;
        window.wordRecordUndo?.();
        const { sx, sy } = getPageScale(page);
        const startX = e.clientX;
        const startY = e.clientY;
        const origW = box.offsetWidth || 160;
        const origH = box.offsetHeight || 40;

        const onMove = ev => {
          ev.preventDefault();
          box.style.width = Math.max(60, Math.round(origW + (ev.clientX - startX) / sx)) + 'px';
          box.style.height = Math.max(24, Math.round(origH + (ev.clientY - startY) / sy)) + 'px';
          updateOverlayBounds();
        };
        const onUp = () => {
          document.removeEventListener('pointermove', onMove);
          document.removeEventListener('pointerup', onUp);
          document.removeEventListener('pointercancel', onUp);
          saveFreeLayer();
        };
        document.addEventListener('pointermove', onMove, { passive: false });
        document.addEventListener('pointerup', onUp, { passive: false });
        document.addEventListener('pointercancel', onUp, { passive: false });
      }, { passive: false });
    }
  }

  /* ==================== PERSISTENCE ==================== */
  function serializeFreeLayer() {
    const data = { svgs: {}, boxes: {}, blockRects: {} };
    getPages().forEach((page, pIdx) => {
      const pid = page.id || `page-${pIdx}`;
      const svg = page.querySelector(':scope > .free-draw-svg');
      if (svg && svg.children.length) {
        data.svgs[pid] = { viewBox: svg.getAttribute('viewBox') || '', html: svg.innerHTML };
      }
      const boxes = [...page.querySelectorAll(':scope > .free-float-box')];
      if (boxes.length) {
        data.boxes[pid] = boxes.map(box => {
          const content = box.querySelector('.free-box-content');
          if (content) {
            content.querySelectorAll('input').forEach(inp => {
              if (inp.type === 'checkbox' || inp.type === 'radio') {
                if (inp.checked) inp.setAttribute('checked', 'checked');
                else inp.removeAttribute('checked');
              } else {
                inp.setAttribute('value', inp.value || '');
              }
            });
            content.querySelectorAll('textarea').forEach(ta => { ta.textContent = ta.value || ''; });
            content.querySelectorAll('select').forEach(sel => {
              [...sel.options].forEach(o => {
                if (o.selected) o.setAttribute('selected', 'selected');
                else o.removeAttribute('selected');
              });
            });
          }
          return {
            type: box.dataset.freeType || 'text',
            extraClass: box.dataset.extraClass || '',
            left: parseFloat(box.style.left) || 0,
            top: parseFloat(box.style.top) || 0,
            width: box.style.width ? parseFloat(box.style.width) : 0,
            height: box.style.height ? parseFloat(box.style.height) : 0,
            hasBorder: box.classList.contains('has-border'),
            boxStyle: box.style.opacity ? `opacity:${box.style.opacity}` : '',
            contentHtml: content ? content.innerHTML : '',
            contentStyle: content ? content.style.cssText : ''
          };
        });
      }
      const moved = [];
      getMovableBlocks(page).forEach((blk, bIdx) => {
        if (blk.style.left || blk.style.top || blk.style.width || blk.style.minHeight) {
          moved.push({
            idx: bIdx,
            left: blk.style.left || '',
            top: blk.style.top || '',
            width: blk.style.width || '',
            minHeight: blk.style.minHeight || ''
          });
        }
      });
      if (moved.length) data.blockRects[pid] = moved;
    });
    return data;
  }

  function saveFreeLayer() {
    try {
      localStorage.setItem(FREE_LAYER_KEY, JSON.stringify(serializeFreeLayer()));
    } catch (err) {
      console.warn('Free layer save failed:', err);
      window.showToast?.('फ्री इमेज/डेटा बहुत बड़ा है (स्टोरेज सीमा)', 'warning');
    }
  }

  function restoreFreeLayer() {
    getPages().forEach(p => ensurePageSvg(p));
    let data = null;
    try {
      const raw = localStorage.getItem(FREE_LAYER_KEY);
      if (raw) data = JSON.parse(raw);
    } catch (_) { return; }
    if (!data) return;

    const rectsMap = data.blockRects || data.blockOffsets || {};
    getPages().forEach((page, pIdx) => {
      const pid = page.id || `page-${pIdx}`;
      const svg = ensurePageSvg(page);
      if (svg && data.svgs && data.svgs[pid]) {
        if (data.svgs[pid].viewBox) svg.setAttribute('viewBox', data.svgs[pid].viewBox);
        svg.innerHTML = data.svgs[pid].html || '';
      }
      page.querySelectorAll(':scope > .free-float-box').forEach(b => b.remove());
      if (data.boxes && Array.isArray(data.boxes[pid])) {
        data.boxes[pid].forEach(item => {
          page.appendChild(buildFreeBox(item));
        });
      }
      if (Array.isArray(rectsMap[pid])) {
        const blks = getMovableBlocks(page);
        rectsMap[pid].forEach(o => {
          const blk = blks[o.idx];
          if (blk) {
            blk.style.position = 'relative';
            if (o.left) blk.style.left = o.left;
            if (o.top) blk.style.top = o.top;
            if (o.width) blk.style.width = o.width;
            if (o.minHeight) blk.style.minHeight = o.minHeight;
          }
        });
      }
    });
    window.richEnsureEditable?.();
  }

  function bindAllPageBoxes() {
    getPages().forEach(p => {
      ensurePageSvg(p);
      p.querySelectorAll(':scope > .free-float-box').forEach(box => bindFreeBox(box));
    });
  }

  function syncUnlockedBlockHandles() {
    document.querySelectorAll('.free-block-grip').forEach(g => g.remove());
    if (!state.blocksUnlocked) return;
    getPages().forEach(page => {
      getMovableBlocks(page).forEach(blk => {
        if (getComputedStyle(blk).position === 'static') blk.style.position = 'relative';
        const grip = document.createElement('span');
        grip.className = 'free-block-grip no-print';
        grip.textContent = '⋮⋮ ब्लॉक मूव';
        grip.style.cssText = 'position:absolute;top:-11px;left:4px;z-index:45;background:#0284c7;color:#fff;font-size:9px;font-weight:700;padding:1px 6px;border-radius:4px;cursor:move;touch-action:none;user-select:none;box-shadow:0 2px 6px rgba(0,0,0,0.3);';
        grip.addEventListener('pointerdown', e => {
          e.preventDefault();
          e.stopPropagation();
          selectCanvasElement(blk, page);
          startOverlayMove(e);
        }, { passive: false });
        blk.appendChild(grip);
      });
    });
  }

  /* ==================== PUBLIC TOOL API ==================== */
  window.freeSetTool = function (tool) {
    state.tool = tool || 'select';
    if (state.tool !== 'move') removeSelectionOverlay();

    document.querySelectorAll('[data-free-tool]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.freeTool === state.tool);
    });
    const tbBtn = document.getElementById('btnTapMoveToolbar');
    const mdBtn = document.getElementById('btnMobileDockMove');
    const isMove = state.tool === 'move';
    if (tbBtn) {
      tbBtn.classList.toggle('bg-amber-500', isMove);
      tbBtn.classList.toggle('text-slate-950', isMove);
      tbBtn.classList.toggle('text-amber-300', !isMove);
      tbBtn.innerHTML = isMove ? '<span>✅ टैप & मूव सक्रिय</span>' : '<span>👆 टैप & मूव</span>';
    }
    if (mdBtn) {
      mdBtn.classList.toggle('primary', isMove);
    }

    document.body.classList.remove('free-draw-active', 'free-eraser-active', 'free-type-active', 'tap-move-active');
    if (state.tool === 'move') {
      document.body.classList.add('tap-move-active');
      window.showToast?.('👆 किसी भी टेबल, हेडिंग, इमेज या ड्रॉइंग पर टैप करें और कहीं भी मूव/रिसाइज़ करें', 'info');
    } else if (state.tool === 'text') {
      document.body.classList.add('free-type-active');
      window.showToast?.('पेज में जहाँ लिखना हो वहाँ टैप/क्लिक करें', 'info');
    } else if (state.tool === 'eraser') {
      document.body.classList.add('free-eraser-active');
      window.showToast?.('मिटाने के लिए ड्रॉइंग पर टैप करें', 'info');
    } else if (state.tool === 'whiteout') {
      document.body.classList.add('free-draw-active');
      window.showToast?.('⬜ जहाँ छिपाना हो वहाँ खींचकर Whiteout बॉक्स बनाएँ', 'info');
    } else if (state.tool !== 'select') {
      document.body.classList.add('free-draw-active');
      const selW = document.getElementById('freeDrawWidth');
      if (state.tool === 'highlighter' && selW && parseFloat(selW.value) < 7) {
        selW.value = '14';
      }
    }
  };

  window.toggleTapMoveMode = function (force) {
    const next = force !== undefined ? (force ? 'move' : 'select') : (state.tool === 'move' ? 'select' : 'move');
    window.freeSetTool(next);
  };

  window.freeSetInk = function (hex) {
    if (!hex) return;
    state.ink = hex;
    const picker = document.getElementById('freeDrawColor');
    if (picker) picker.value = hex;
  };

  window.spawnFreeTextBox = function (pageEl, x, y, initialHtml = 'यहाँ लिखें…') {
    const page = pageEl || getActivePage();
    if (!page) return null;
    window.wordRecordUndo?.();
    const box = buildFreeBox({
      type: 'text',
      left: Math.max(8, Math.round(x ?? 80)),
      top: Math.max(8, Math.round(y ?? 80)),
      width: 190,
      hasBorder: false,
      contentHtml: initialHtml,
      contentStyle: 'color:#000000;'
    });
    page.appendChild(box);
    window.richEnsureEditable?.();
    const content = box.querySelector('.free-box-content');
    saveFreeLayer();
    if (content) {
      content.focus();
      try {
        const range = document.createRange();
        range.selectNodeContents(content);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      } catch (_) { }
      window.officeTarget = content;
    }
    if (state.tool === 'text') window.freeSetTool('select');
    return box;
  };

  window.spawnFreeTable = function (rows = 3, cols = 3, withBorder = true) {
    const page = getActivePage();
    if (!page) return;
    const rCnt = Math.max(1, Math.min(15, parseInt(rows, 10) || 3));
    const cCnt = Math.max(1, Math.min(12, parseInt(cols, 10) || 3));
    window.wordRecordUndo?.();
    const bStyle = withBorder ? 'border:1px solid #000;' : 'border:1px dashed #94a3b8;';
    let trs = '';
    for (let r = 0; r < rCnt; r++) {
      let tds = '';
      for (let c = 0; c < cCnt; c++) {
        const tag = r === 0 ? 'th' : 'td';
        tds += `<${tag} contenteditable="true" style="${bStyle}padding:3px 6px;min-width:44px;font-size:11px;text-align:left;">${r === 0 ? `शीर्षक ${c + 1}` : ''}</${tag}>`;
      }
      trs += `<tr>${tds}</tr>`;
    }
    const tblHtml = `<table class="free-float-table" style="width:100%;border-collapse:collapse;background:#fff;">${trs}</table>`;
    const box = buildFreeBox({
      type: 'table',
      left: 70,
      top: 90,
      width: Math.min(680, Math.max(200, cCnt * 95)),
      hasBorder: false,
      contentHtml: tblHtml
    });
    page.appendChild(box);
    window.richEnsureEditable?.();
    saveFreeLayer();
    box.querySelector('td,th')?.focus();
    window.showToast?.(`फ्री टेबल (${rCnt}×${cCnt}) जोड़ी गई — कहीं भी मूव करें`, 'success');
  };

  window.triggerFreeImageUpload = function () {
    document.getElementById('freeImageFileInput')?.click();
  };

  window.handleFreeImageSelected = function (event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const dataUrl = ev.target?.result;
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        let finalUrl = dataUrl;
        const maxDim = 900;
        let w = img.naturalWidth || 240;
        let h = img.naturalHeight || 160;
        if (w > maxDim || h > maxDim) {
          const scale = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          finalUrl = file.type === 'image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.85);
        }
        const dispW = Math.min(260, Math.max(90, w));
        const dispH = Math.max(40, Math.round((dispW * h) / (w || 1)));
        const page = getActivePage();
        if (!page) return;
        window.wordRecordUndo?.();
        const box = buildFreeBox({
          type: 'image',
          left: 90,
          top: 100,
          width: dispW,
          height: dispH + 8,
          hasBorder: false,
          contentHtml: `<img src="${finalUrl}" alt="Inserted Image" style="width:100%;height:100%;object-fit:contain;display:block;pointer-events:none;">`
        });
        page.appendChild(box);
        saveFreeLayer();
        selectCanvasElement(box, page);
        window.showToast?.('इमेज/हस्ताक्षर जोड़ा गया — कहीं भी मूव व रिसाइज़ करें', 'success');
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  window.spawnFreeStamp = function () {
    const page = getActivePage();
    if (!page) return;
    window.wordRecordUndo?.();
    const box = buildFreeBox({
      type: 'text',
      left: 840,
      top: 630,
      width: 215,
      hasBorder: true,
      contentHtml: `<div style="text-align:center;font-weight:700;color:#1e3a8a;font-size:11px;">सत्यापित / प्रभारी प्रधानाचार्य<br>पुलिस मॉडर्न स्कूल, 25वीं वाहिनी पीएसी, रायबरेली</div>`,
      contentStyle: 'background:rgba(255,255,255,0.92);padding:5px 8px;'
    });
    page.appendChild(box);
    window.richEnsureEditable?.();
    saveFreeLayer();
    selectCanvasElement(box, page);
    window.showToast?.('स्कूल स्टैम्प बॉक्स जोड़ा गया', 'success');
  };

  window.toggleFreePageBlocks = function () {
    state.blocksUnlocked = !state.blocksUnlocked;
    document.body.classList.toggle('pms-free-blocks-unlocked', state.blocksUnlocked);
    const btn = document.getElementById('btnFreeUnlockBlocks');
    if (btn) {
      btn.classList.toggle('is-active', state.blocksUnlocked);
      btn.textContent = state.blocksUnlocked ? '🔒 ब्लॉक लॉक करें' : '🔓 ब्लॉक मूव';
    }
    syncUnlockedBlockHandles();
    window.freeSetTool(state.blocksUnlocked ? 'move' : 'select');
  };

  window.freeUndoDraw = function () {
    const page = getActivePage();
    const svg = page?.querySelector(':scope > .free-draw-svg');
    if (!svg || !svg.lastElementChild) {
      window.showToast?.('इस पेज पर हटाने के लिए कोई ड्रॉइंग नहीं है', 'info');
      return;
    }
    window.wordRecordUndo?.();
    svg.lastElementChild.remove();
    removeSelectionOverlay();
    saveFreeLayer();
  };

  window.freeClearPageDrawings = function () {
    const page = getActivePage();
    const svg = page?.querySelector(':scope > .free-draw-svg');
    if (!svg || !svg.children.length) {
      window.showToast?.('इस पेज पर साफ़ करने के लिए कोई ड्रॉइंग नहीं है', 'info');
      return;
    }
    window.wordRecordUndo?.();
    svg.innerHTML = '';
    removeSelectionOverlay();
    saveFreeLayer();
    window.showToast?.('सक्रिय पेज की सभी ड्रॉइंग साफ़ (Undo: Ctrl+Z)', 'info');
  };

  /* ==================== INIT & GLOBAL EVENTS ==================== */
  window.freeInit = function () {
    restoreFreeLayer();
    bindAllPageBoxes();
    if (state.initialized) return;
    state.initialized = true;

    // Tap-to-Move interceptor in capture phase when Move tool is active
    document.addEventListener('pointerdown', e => {
      const page = e.target.closest?.('.a4-landscape-page');
      if (page) state.activePage = page;

      if (state.tool === 'move' && page) {
        if (e.target.closest('#canvasSelectionOverlay')) return;
        const target = resolveTapTarget(e.target, page, e.clientX, e.clientY);
        if (target) {
          e.preventDefault();
          e.stopPropagation();
          selectCanvasElement(target, page);
          return;
        }
        removeSelectionOverlay();
        return;
      }

      if (!e.target.closest?.('#canvasSelectionOverlay') && !e.target.closest?.('.free-float-box')) {
        removeSelectionOverlay();
      }
    }, true);

    document.addEventListener('click', e => {
      const page = e.target.closest?.('.a4-landscape-page');
      if (page) state.activePage = page;
      if (!e.target.closest?.('.free-float-box')) {
        document.querySelectorAll('.free-float-box.free-active').forEach(b => b.classList.remove('free-active'));
      }
      if (state.tool === 'text' && page) {
        if (e.target.closest('.free-float-box, .no-print, button, select, input')) return;
        const { rect, sx, sy } = getPageScale(page);
        window.spawnFreeTextBox(page, (e.clientX - rect.left) / sx, (e.clientY - rect.top) / sy);
      }
    });

    document.addEventListener('dblclick', e => {
      const page = e.target.closest?.('.a4-landscape-page');
      if (!page || state.tool !== 'select') return;
      if (e.target.closest('td, th, [contenteditable="true"], .free-float-box, .no-print, button, select, input')) return;
      const { rect, sx, sy } = getPageScale(page);
      window.spawnFreeTextBox(page, (e.clientX - rect.left) / sx, (e.clientY - rect.top) / sy);
    });

    // MS Word arrow-key nudging + Escape/Delete for selected canvas object
    document.addEventListener('keydown', e => {
      const sel = state.selected;
      if (!sel) return;
      if (e.key === 'Escape') {
        removeSelectionOverlay();
        return;
      }
      const step = e.shiftKey ? 10 : 2;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        window.wordRecordUndo?.();
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        if (sel.kind === 'svg') {
          const tr = parseSvgTransform(sel.el);
          tr.tx += dx;
          tr.ty += dy;
          setSvgTransform(sel.el, tr);
        } else {
          if (sel.kind === 'block' && getComputedStyle(sel.el).position === 'static') {
            sel.el.style.position = 'relative';
          }
          sel.el.style.left = ((parseFloat(sel.el.style.left) || 0) + dx) + 'px';
          sel.el.style.top = ((parseFloat(sel.el.style.top) || 0) + dy) + 'px';
        }
        updateOverlayBounds();
        saveFreeLayer();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel.kind !== 'block') {
        e.preventDefault();
        window.wordRecordUndo?.();
        sel.el.remove();
        removeSelectionOverlay();
        saveFreeLayer();
        window.showToast?.('आइटम हटाया गया', 'info');
      }
    });
  };

  window.__pmsFreeBindAndSave = function () {
    removeSelectionOverlay();
    bindAllPageBoxes();
    syncUnlockedBlockHandles();
    saveFreeLayer();
  };
  window.__pmsFreeSaveOnly = saveFreeLayer;
  window.__pmsFreeApi = {
    getPages,
    getActivePage,
    getPageScale,
    buildFreeBox,
    bindFreeBox,
    saveFreeLayer,
    restoreFreeLayer,
    selectCanvasElement,
    removeSelectionOverlay,
    getSelected: () => state.selected,
    setTool: t => window.freeSetTool(t),
    getInk: () => state.ink
  };
  window.__pmsFreeClearAll = function () {
    removeSelectionOverlay();
    getPages().forEach(p => {
      const svg = p.querySelector(':scope > .free-draw-svg');
      if (svg) svg.innerHTML = '';
      p.querySelectorAll(':scope > .free-float-box').forEach(b => b.remove());
      getMovableBlocks(p).forEach(blk => {
        blk.style.removeProperty('left');
        blk.style.removeProperty('top');
        blk.style.removeProperty('width');
        blk.style.removeProperty('min-height');
      });
    });
    saveFreeLayer();
  };
})();
