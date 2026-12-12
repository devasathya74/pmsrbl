// PMS Monthly Report - Command Palette, Page Size & A4 Print Fit Manager

/* ============================================================
   UX/UI 10X UPGRADE v3 JS
   ============================================================ */
(function () {
  'use strict';

  const V3 = {
    moreOpen: false,
    paletteOpen: false,
    commands: [
      { label: 'रिपोर्ट सेव करें', icon: 'save', key: 'Ctrl+S', run: () => openSaveReportModal() },
      { label: 'A4 Landscape प्रिंट करें', icon: 'printer', key: 'Ctrl+P', run: () => triggerPrintPDF() },
      { label: 'Focus Mode: document बड़ा करें', icon: 'maximize-2', key: 'F', run: () => v3ToggleFocus() },
      { label: 'Preview / Split View बदलें', icon: 'layout', key: 'V', run: () => toggleViewLayoutMode() },
      { label: 'अधूरे fields पर जाएँ', icon: 'alert-circle', key: '', run: () => uxFocusIncomplete() },
      { label: 'रिपोर्ट की जाँच चलाएँ', icon: 'check-circle', key: '', run: () => uxRunPreflight() },
      { label: 'नया माह शुरू करें', icon: 'plus-circle', key: '', run: () => uxDuplicateCurrentMonth() },
      { label: 'सहेजी गई रिपोर्ट्स खोलें', icon: 'folder', key: '', run: () => toggleSavedDrawer(true) },
      { label: 'Advanced tools दिखाएँ', icon: 'sliders', key: '', run: () => v3ToggleMore(true) }
    ]
  };

  function byId(id) { return document.getElementById(id); }

  window.v3ToggleMore = function (force) {
    const wrap = byId('v3MoreTools');
    const toolbar = byId('uxToolbar');
    if (!wrap || !toolbar) return;
    if (force !== undefined) V3.moreOpen = !!force;
    else V3.moreOpen = !V3.moreOpen;
    if (V3.moreOpen) {
      if (!wrap.contains(toolbar)) wrap.appendChild(toolbar);
      wrap.classList.add('open');
    } else {
      wrap.classList.remove('open');
    }
  };

  window.v3ToggleFocus = function () {
    document.body.classList.toggle('v3-focus-mode');
    const on = document.body.classList.contains('v3-focus-mode');
    localStorage.setItem('pms_monthly_v3_focus', on ? '1' : '0');
    v3Toast(on ? 'Focus Mode सक्रिय' : 'Focus Mode बंद');
    setTimeout(() => { try { applyZoom(); } catch (e) { } }, 80);
  };

  window.v3ToggleCompact = function () {
    document.body.classList.toggle('v3-compact');
    localStorage.setItem('pms_monthly_v3_compact',
      document.body.classList.contains('v3-compact') ? '1' : '0');
  };

  function syncMeta() {
    const month = window.currentReport?.month || byId('docMonthTitle')?.innerText || 'माह';
    const year = window.currentReport?.year || byId('docYearTitle')?.innerText || '';
    const meta = byId('v3ReportMeta');
    if (meta) meta.textContent = `${month} ${year} · 3 पृष्ठ · A4 Landscape`;
  }

  function fieldCompletion() {
    const r = window.currentReport || {};
    const checks = [
      r.letterDate, r.month, r.year, r.periodFrom, r.periodTo, r.schoolName,
      r.classRange, r.principalCount, r.teacherRequired, r.teacherAvailable,
      r.monthIncome, r.prevSavings, r.auditStatus, r.auditDate
    ];
    const done = checks.filter(v => v !== undefined && v !== null && String(v).trim() !== '').length;
    return Math.round((done / checks.length) * 100);
  }

  function updateProgress() {
    const pct = fieldCompletion();
    const fill = byId('v3ProgressFill');
    const txt = byId('v3ProgressText');
    if (fill) fill.style.width = pct + '%';
    if (txt) txt.textContent = pct + '%';

    const oldFill = byId('uxProgressFill');
    const oldText = byId('uxProgressLabel');
    if (oldFill) oldFill.style.width = pct + '%';
    if (oldText) oldText.textContent = `प्रपत्र ${pct}% पूर्ण`;

    document.querySelectorAll('.v3-step').forEach((step, i) => {
      const target = byId(step.dataset.v3Target);
      if (!target) return;
      const localFields = [...target.querySelectorAll('input:not([type="checkbox"]), select, textarea')];
      const localDone = localFields.length ? localFields.filter(x => String(x.value ?? '').trim()).length : 0;
      const isDone = localFields.length ? localDone === localFields.length : target.querySelectorAll('[contenteditable="true"]').length > 0;
      step.classList.toggle('done', isDone);
      const state = step.querySelector('.state');
      if (state && isDone) state.textContent = '✓ पूरा';
    });
  }

  function setSaveStatus(state, label) {
    const el = byId('v3SaveStatus');
    if (!el) return;
    el.classList.remove('dirty', 'saving');
    if (state === 'dirty') el.classList.add('dirty');
    if (state === 'saving') el.classList.add('saving');
    const t = el.querySelector('span:last-child');
    if (t) t.textContent = label || (state === 'dirty' ? 'बदलाव बाकी' : 'सुरक्षित');
  }

  window.v3Toast = function (msg) {
    const el = byId('v3Toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(window.__v3ToastTimer);
    window.__v3ToastTimer = setTimeout(() => el.classList.remove('show'), 1800);
  };

  function openPalette() {
    const p = byId('v3CommandPalette'), input = byId('v3PaletteInput');
    if (!p) return;
    p.classList.add('open'); V3.paletteOpen = true;
    renderCommands('');
    setTimeout(() => input?.focus(), 30);
  }
  function closePalette() {
    byId('v3CommandPalette')?.classList.remove('open');
    V3.paletteOpen = false;
  }
  function renderCommands(query) {
    const list = byId('v3PaletteList');
    if (!list) return;
    const q = String(query || '').toLowerCase().trim();
    const items = V3.commands.filter(c => c.label.toLowerCase().includes(q));
    if (!items.length) {
      list.innerHTML = '<div class="v3-palette-empty">कोई command नहीं मिली</div>';
      return;
    }
    list.innerHTML = items.map((c, i) => `
  <button type="button" class="v3-palette-item" data-v3-index="${V3.commands.indexOf(c)}">
    <i data-feather="${c.icon}" class="w-4 h-4 text-sky-400"></i>
    <span>${c.label}</span>
    ${c.key ? `<span class="v3-palette-key">${c.key}</span>` : ''}
  </button>`).join('');
    list.querySelectorAll('.v3-palette-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const c = V3.commands[Number(btn.dataset.v3Index)];
        closePalette(); c?.run?.();
      });
    });
    try { feather.replace(); } catch (e) { }
  }

  function focusSearch(q) {
    const old = byId('uxFieldSearch');
    if (old) {
      v3ToggleMore(true);
      old.focus();
      if (q) { old.value = q; old.dispatchEvent(new Event('input', { bubbles: true })); }
    }
  }

  function init() {
    if (localStorage.getItem('pms_monthly_v3_focus') === '1') document.body.classList.add('v3-focus-mode');
    if (localStorage.getItem('pms_monthly_v3_compact') === '1') document.body.classList.add('v3-compact');

    const v3Search = byId('v3Search');
    const paletteInput = byId('v3PaletteInput');
    v3Search?.addEventListener('input', e => focusSearch(e.target.value));

    paletteInput?.addEventListener('input', e => renderCommands(e.target.value));
    byId('v3CommandPalette')?.addEventListener('click', e => {
      if (e.target.id === 'v3CommandPalette') closePalette();
    });

    document.addEventListener('keydown', e => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault(); V3.paletteOpen ? closePalette() : openPalette(); return;
      }
      if (e.key === 'Escape' && V3.paletteOpen) { closePalette(); return; }
      if (!mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'f') {
        const tag = document.activeElement?.tagName;
        if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) && !document.activeElement?.isContentEditable) {
          v3ToggleFocus();
        }
      }
    });

    document.addEventListener('input', () => {
      syncMeta(); updateProgress(); setSaveStatus('dirty', 'बदलाव बाकी');
    }, true);

    document.addEventListener('change', () => {
      syncMeta(); updateProgress();
    }, true);

    syncMeta(); updateProgress();
    setTimeout(() => { try { feather.replace() } catch (e) { } }, 50);

    /* Keep the existing toolbar in the new "Tools" drawer without cloning it. */
    const toolbar = byId('uxToolbar');
    if (toolbar && byId('v3MoreTools') && !byId('v3MoreTools').contains(toolbar)) {
      byId('v3MoreTools').appendChild(toolbar);
    }
  }

  window.addEventListener('DOMContentLoaded', init);

  /* Wrap the existing save function so the new status indicator stays truthful. */
  const hookSave = () => {
    if (typeof window.executeCloudSave !== 'function') return;
    const original = window.executeCloudSave;
    if (original.__v3Wrapped) return;
    const wrapped = async function (...args) {
      setSaveStatus('saving', 'सहेज रहे हैं…');
      try {
        const result = await original.apply(this, args);
        setSaveStatus('saved', 'सुरक्षित');
        updateProgress();
        return result;
      } catch (err) {
        setSaveStatus('dirty', 'सेव असफल');
        throw err;
      }
    };
    wrapped.__v3Wrapped = true;
    window.executeCloudSave = wrapped;
  };
  const timer = setInterval(() => { if (typeof window.executeCloudSave === 'function') { hookSave(); clearInterval(timer); } }, 250);

})();

(function () {
  'use strict';
  const KEY = 'pms_monthly_page_dimensions_v1';
  const DEFAULT_W = 297, DEFAULT_H = 210;
  let pageW = DEFAULT_W, pageH = DEFAULT_H;

  function toast(msg, type = 'info') {
    try { if (typeof showToast === 'function') return showToast(msg, type); } catch (_) { }
    const old = document.getElementById('v3Toast');
    if (old) { old.textContent = msg; old.classList.add('show'); setTimeout(() => old.classList.remove('show'), 1800) }
  }
  function loadDims() {
    try { const x = JSON.parse(localStorage.getItem(KEY) || '{}'); pageW = Number(x.w) || DEFAULT_W; pageH = Number(x.h) || DEFAULT_H } catch (_) { }
    clamp(); apply();
  }
  function clamp() {
    pageW = Math.max(180, Math.min(420, Math.round(pageW)));
    pageH = Math.max(120, Math.min(297, Math.round(pageH)));
  }
  function ensurePrintStyle() {
    let s = document.getElementById('pmsDynamicPrintStyle');
    if (!s) { s = document.createElement('style'); s.id = 'pmsDynamicPrintStyle'; document.head.appendChild(s) }
    s.textContent = `@page{size:${pageW}mm ${pageH}mm;margin:0!important}`;
  }
  function apply() {
    clamp();
    document.documentElement.style.setProperty('--pms-page-w', pageW);
    document.documentElement.style.setProperty('--pms-page-h', pageH);
    ensurePrintStyle();
    const w = document.getElementById('pmsPageWidthValue'), h = document.getElementById('pmsPageHeightValue'), badge = document.getElementById('pmsPageSizeBadge');
    if (w) w.textContent = pageW + ' mm'; if (h) h.textContent = pageH + ' mm'; if (badge) badge.textContent = pageW + ' × ' + pageH + ' mm';
    localStorage.setItem(KEY, JSON.stringify({ w: pageW, h: pageH }));
    document.querySelectorAll('.a4-landscape-page').forEach(p => {
      p.style.width = pageW + 'mm'; p.style.minWidth = pageW + 'mm'; p.style.height = pageH + 'mm'; p.style.minHeight = pageH + 'mm';
    });
    try { if (typeof applyZoom === 'function') applyZoom(); } catch (_) { }
  }
  function change(which, delta) {
    if (which === 'w') pageW += delta; else pageH += delta;
    apply(); toast(`पेज ${which === 'w' ? 'चौड़ाई' : 'ऊँचाई'} ${which === 'w' ? pageW : pageH} mm`, 'info');
  }
  function reset() {
    pageW = DEFAULT_W; pageH = DEFAULT_H;
    localStorage.removeItem(KEY); apply(); toast('पेज आकार A4 Landscape पर रीसेट', 'success');
  }
  window.pmsChangePageWidth = d => change('w', d);
  window.pmsChangePageHeight = d => change('h', d);
  window.pmsResetPageSize = reset;
  window.pmsSetExactPageDimensions = function (wMm, hMm, silent = false) {
    if (Number.isFinite(Number(wMm))) pageW = Number(wMm);
    if (Number.isFinite(Number(hMm))) pageH = Number(hMm);
    apply();
    if (!silent) toast(`पेज आकार: ${pageW} × ${pageH} mm`, 'info');
  };

  function mountBar() {
    if (document.getElementById('pmsPageControlBar') || document.getElementById('pmsPageWidthValue')) return;
    const preview = document.getElementById('previewSection'); if (!preview) return;
    const bar = document.createElement('div'); bar.id = 'pmsPageControlBar'; bar.className = 'no-print';
    bar.innerHTML = `
  <div class="pms-page-group"><span class="pms-page-label">WIDTH</span><button class="pms-page-btn" type="button" onclick="pmsChangePageWidth(-5)">−</button><span id="pmsPageWidthValue" class="pms-page-value">297 mm</span><button class="pms-page-btn" type="button" onclick="pmsChangePageWidth(5)">+</button></div>
  <div class="pms-page-group"><span class="pms-page-label">HEIGHT</span><button class="pms-page-btn" type="button" onclick="pmsChangePageHeight(-5)">−</button><span id="pmsPageHeightValue" class="pms-page-value">210 mm</span><button class="pms-page-btn" type="button" onclick="pmsChangePageHeight(5)">+</button></div>
  <span id="pmsPageSizeBadge" class="pms-page-size-badge">297 × 210 mm</span>
  <button class="pms-page-action" type="button" onclick="pmsResetPageSize()">↺ A4 Default</button>
  <button class="pms-page-action primary" type="button" onclick="pmsPrintPreviewPages()">🖨 Print Preview</button>
  <button class="pms-page-action" type="button" onclick="pmsLoadDefault()">⟳ Load Default</button>`;
    preview.insertBefore(bar, preview.firstElementChild);
    apply();
  }

  window.pmsLoadDefault = function () {
    if (typeof window.clearAndLoadDefaultReport === 'function') {
      window.clearAndLoadDefaultReport();
      return;
    }
    try { localStorage.removeItem('pms_monthly_table_sizes_v2'); } catch (_) { }
    try { localStorage.removeItem('pms_monthly_report_current'); } catch (_) { }
    if (typeof loadPresetData === 'function') loadPresetData('july_2026');
    try { if (typeof richResetTableSize === 'function') richResetTableSize(); } catch (_) { }
    toast('Default report और table sizes restore किए गए', 'success');
  };

  window.pmsPrintPreviewPages = function () {
    try { if (typeof setPageViewMode === 'function') setPageViewMode('all'); } catch (_) { }
    apply();
    document.body.classList.add('pms-printing-preview');
    setTimeout(() => { window.print(); setTimeout(() => document.body.classList.remove('pms-printing-preview'), 500); }, 120);
  };

  /* Replace the old A4-only printer with a preview-faithful printer. */
  window.triggerPrintPDF = window.pmsPrintPreviewPages;

  function init() {
    mountBar(); loadDims();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
  setTimeout(init, 300);
})();

(function () {
  'use strict';

  const PMS_MM_PX = 96 / 25.4;
  const PRINT_SCALE_KEY = 'pms_monthly_print_scales_v3';

  function num(v, fallback) {
    const n = parseFloat(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function getConfiguredPageSize() {
    const root = document.documentElement;
    const stored = (() => {
      try { return JSON.parse(localStorage.getItem('pms_monthly_page_dimensions_v1') || '{}'); }
      catch (_) { return {}; }
    })();

    return {
      w: num(getComputedStyle(root).getPropertyValue('--pms-page-w'), num(stored.w, 297)),
      h: num(getComputedStyle(root).getPropertyValue('--pms-page-h'), num(stored.h, 210))
    };
  }

  function pxFromMm(mm) { return mm * PMS_MM_PX; }

  function getPageChildren(page) {
    return [...page.children].filter(el => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.classList.contains('no-print')) return false;
      if (el.matches('.table-corner-resizer,.table-bottom-bar-resizer,.table-right-bar-resizer,.table-col-resizer,.table-row-resizer,.table-cell-resizer,.table-drag-tooltip,.selection-mini-bar')) return false;
      return getComputedStyle(el).display !== 'none';
    });
  }

  function measureNaturalPage(page) {
    const old = {
      height: page.style.height,
      minHeight: page.style.minHeight,
      maxHeight: page.style.maxHeight,
      overflow: page.style.overflow,
      zoom: page.style.zoom,
      width: page.style.width,
      minWidth: page.style.minWidth,
      maxWidth: page.style.maxWidth
    };

    const size = getConfiguredPageSize();
    const widthPx = pxFromMm(size.w);

    page.style.setProperty('width', widthPx + 'px', 'important');
    page.style.setProperty('min-width', widthPx + 'px', 'important');
    page.style.setProperty('max-width', widthPx + 'px', 'important');
    page.style.setProperty('height', 'auto', 'important');
    page.style.setProperty('min-height', '0', 'important');
    page.style.setProperty('max-height', 'none', 'important');
    page.style.setProperty('overflow', 'visible', 'important');
    page.style.setProperty('zoom', '1', 'important');

    void page.offsetHeight;

    const pageRect = page.getBoundingClientRect();
    const cs = getComputedStyle(page);
    const padL = num(cs.paddingLeft, 0);
    const padR = num(cs.paddingRight, 0);
    const padT = num(cs.paddingTop, 0);
    const padB = num(cs.paddingBottom, 0);

    const availableW = Math.max(1, widthPx - padL - padR);
    const availableH = Math.max(1, pxFromMm(size.h) - padT - padB);

    let maxRight = padL;
    let maxBottom = padT;

    for (const el of getPageChildren(page)) {
      const r = el.getBoundingClientRect();
      maxRight = Math.max(maxRight, r.right - pageRect.left);
      maxBottom = Math.max(maxBottom, r.bottom - pageRect.top);
    }

    // scroll dimensions catch content inside wrappers that does not affect a direct child's rect.
    maxRight = Math.max(maxRight, page.scrollWidth);
    maxBottom = Math.max(maxBottom, page.scrollHeight);

    // Keep a tiny safety margin so browser rounding never clips a border.
    const naturalW = Math.max(availableW, maxRight + 2);
    const naturalH = Math.max(availableH, maxBottom + 2);

    Object.assign(page.style, old);

    return { naturalW, naturalH, availableW, availableH };
  }

  function applyPrintScale(page, scale) {
    const safe = Math.max(0.55, Math.min(1, scale));
    page.style.setProperty('--pms-print-scale', safe.toFixed(4));
    page.style.setProperty('zoom', safe.toFixed(4), 'important');
    page.dataset.printShrinkScale = safe.toFixed(4);
  }

  window.autoShrinkToFitA4 = function (isInteractive) {
    try {
      if (typeof setPageViewMode === 'function') setPageViewMode('all');

      const pages = [...document.querySelectorAll('.a4-landscape-page')];
      const results = [];
      const saved = {};

      pages.forEach((page, index) => {
        const m = measureNaturalPage(page);
        const scaleW = m.naturalW > m.availableW ? m.availableW / m.naturalW : 1;
        const scaleH = m.naturalH > m.availableH ? m.availableH / m.naturalH : 1;
        const scale = Math.min(1, scaleW, scaleH);

        applyPrintScale(page, scale);
        saved[page.id || ('page' + (index + 1))] = scale;
        results.push({ pageNum: index + 1, scale });
      });

      try { localStorage.setItem(PRINT_SCALE_KEY, JSON.stringify(saved)); } catch (_) { }

      // Important: restore every saved table width/height after measuring.
      // Measurement is never allowed to mutate the user's edited table state.
      if (typeof restoreTableSizes === 'function') restoreTableSizes();

      if (isInteractive && typeof showToast === 'function') {
        const all100 = results.every(x => x.scale >= 0.999);
        if (all100) {
          showToast('प्रिंट प्रीव्यू: सभी पृष्ठ 100% पर फिट हैं', 'success');
        } else {
          showToast(
            'प्रिंट प्रीव्यू: ' +
            results.map(x => `पृष्ठ ${x.pageNum} ${Math.round(x.scale * 100)}%`).join(', '),
            'info'
          );
        }
      }

      return results;
    } catch (err) {
      console.warn('PMS print-fit error:', err);
      return [];
    }
  };

  let isSyncing = false;

  function ensureBlackBorders() {
    document.querySelectorAll('.a4-landscape-page table, .report-table, .student-matrix-table').forEach(table => {
      table.style.setProperty('border', '1px solid #000000', 'important');
      table.style.setProperty('border-color', '#000000', 'important');
      table.style.setProperty('border-collapse', 'collapse', 'important');
      table.style.setProperty('border-spacing', '0', 'important');
      table.querySelectorAll('th, td').forEach(cell => {
        cell.style.setProperty('border', '1px solid #000000', 'important');
        cell.style.setProperty('border-color', '#000000', 'important');
        cell.style.setProperty('border-top', '1px solid #000000', 'important');
        cell.style.setProperty('border-bottom', '1px solid #000000', 'important');
        cell.style.setProperty('border-left', '1px solid #000000', 'important');
        cell.style.setProperty('border-right', '1px solid #000000', 'important');
        cell.style.setProperty('background-clip', 'padding-box', 'important');
      });
    });
  }

  function syncEditedTableDimensions() {
    if (isSyncing) return;
    isSyncing = true;
    try {
      document.querySelectorAll('.a4-landscape-page table, .a4-landscape-page .report-table, .a4-landscape-page .student-matrix-table')
        .forEach(table => {
          const wrapper = table.closest('.table-drag-wrapper');
          if (wrapper) {
            wrapper.style.setProperty('width', 'auto', 'important');
            wrapper.style.setProperty('max-width', 'none', 'important');
            wrapper.style.setProperty('min-width', '0', 'important');
          }

          table.style.setProperty('border', '1px solid #000000', 'important');
          table.style.setProperty('border-color', '#000000', 'important');
          table.style.setProperty('border-collapse', 'collapse', 'important');
          table.style.setProperty('border-spacing', '0', 'important');

          // Respect explicit edited dimensions only; never re-lock individual row heights or squeeze cols!
          const width = table.style.width || '';
          const height = table.dataset.explicitHeight === '1' ? (table.style.height || '') : '';

          if (width) {
            table.style.setProperty('--pms-table-print-width', width);
            table.style.setProperty('width', width, 'important');
          } else {
            table.style.removeProperty('--pms-table-print-width');
          }
          if (height) {
            table.style.setProperty('--pms-table-print-height', height);
            table.style.setProperty('height', height, 'important');
          } else {
            table.style.removeProperty('--pms-table-print-height');
            table.style.removeProperty('height');
          }

          table.style.setProperty('table-layout', 'fixed', 'important');

          // Lock every edited column and row dimension into the print copy.
          table.querySelectorAll('th,td').forEach(cell => {
            cell.style.setProperty('border', '1px solid #000000', 'important');
            cell.style.setProperty('border-color', '#000000', 'important');
            cell.style.setProperty('border-top', '1px solid #000000', 'important');
            cell.style.setProperty('border-bottom', '1px solid #000000', 'important');
            cell.style.setProperty('border-left', '1px solid #000000', 'important');
            cell.style.setProperty('border-right', '1px solid #000000', 'important');
            cell.style.setProperty('background-clip', 'padding-box', 'important');
            const w = cell.style.width;
            if (w) cell.style.setProperty('width', w, 'important');
            const h = cell.style.height;
            if (h) cell.style.setProperty('height', h, 'important');
            const pt = cell.style.paddingTop;
            if (pt) cell.style.setProperty('padding-top', pt, 'important');
            const pb = cell.style.paddingBottom;
            if (pb) cell.style.setProperty('padding-bottom', pb, 'important');
          });
          table.querySelectorAll('tr').forEach(row => {
            const h = row.style.height;
            if (h) row.style.setProperty('height', h, 'important');
          });
        });
    } finally {
      isSyncing = false;
    }
  }

  function preparePrint() {
    try {
      if (typeof setPageViewMode === 'function') setPageViewMode('all');
      if (typeof restoreTableSizes === 'function') restoreTableSizes();
      ensureBlackBorders();
      syncEditedTableDimensions();
      window.autoShrinkToFitA4(false);
      ensureBlackBorders();
      syncEditedTableDimensions();
    } catch (err) {
      console.warn('PMS print preparation error:', err);
    }
  }

  window.pmsPrintPreviewPages = function () {
    preparePrint();

    // Give layout/fonts/images one frame to settle before opening browser preview.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => window.print());
    });
  };

  window.triggerPrintPDF = window.pmsPrintPreviewPages;

  window.addEventListener('beforeprint', preparePrint);

  window.addEventListener('afterprint', () => {
    document.querySelectorAll('.a4-landscape-page').forEach(page => {
      page.style.removeProperty('zoom');
      page.style.removeProperty('--pms-print-scale');
    });
    if (typeof applyZoom === 'function') {
      try { applyZoom(); } catch (_) { }
    }
  });

  // Keep print state synchronized whenever a resize finishes.
  const originalSaveTableSizes = window.saveTableSizes;
  if (typeof originalSaveTableSizes === 'function') {
    window.saveTableSizes = function () {
      const result = originalSaveTableSizes.apply(this, arguments);
      syncEditedTableDimensions();
      return result;
    };
  }

  // Existing resize code calls saveTableSizes internally. This observer catches
  // direct/manual style changes too without adding controls or changing the UI.
  const observer = new MutationObserver(() => {
    if (isSyncing) return;
    if (document.documentElement.classList.contains('pms-printing-preview')) return;
    syncEditedTableDimensions();
  });

  function initPmsPrintFix() {
    document.querySelectorAll('.report-table,.student-matrix-table').forEach(t => {
      observer.observe(t, { attributes: true, subtree: true, attributeFilter: ['style'] });
    });
    if (typeof restoreTableSizes === 'function') restoreTableSizes();
    ensureBlackBorders();
    syncEditedTableDimensions();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(initPmsPrintFix, 50), { once: true });
  } else {
    setTimeout(initPmsPrintFix, 50);
  }
})();
