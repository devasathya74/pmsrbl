// PMS Monthly Report - MS Word Ribbon UX, Undo/Redo History, Styling & Find/Replace

// =========================================================
// UX ENHANCEMENT LAYER v2
// =========================================================
const UX_SECTION_KEY = 'pms_monthly_collapsed_sections_v2';
let uxSaveTimer = null;
let uxDirty = false;

function uxSetSaveStatus(state, text) {
  const el = document.getElementById('uxSaveStatus');
  if (!el) return;
  el.className = `ux-save-status ${state || 'saved'}`;
  el.textContent = text || (state === 'dirty' ? 'परिवर्तन बाकी हैं' : 'स्थानीय ड्राफ्ट सुरक्षित');
}

function uxMarkDirty() {
  uxDirty = true;
  uxSetSaveStatus('dirty', 'परिवर्तन सेव होने बाकी');
  clearTimeout(uxSaveTimer);
  uxSaveTimer = setTimeout(() => {
    try { saveToLocalStorage(); uxDirty = false; uxSetSaveStatus('saved', 'ऑटो-सेव ✓'); } catch (e) { uxSetSaveStatus('dirty', 'सेव में समस्या'); }
  }, 700);
  uxUpdateProgress();
}

window.uxSaveNow = function () {
  try {
    uxSetSaveStatus('saving', 'सेव हो रहा है...');
    saveToLocalStorage();
    uxDirty = false;
    const now = new Date();
    const t = now.toLocaleTimeString('hi-IN', { hour: '2-digit', minute: '2-digit' });
    const last = document.getElementById('lastSavedIndicator');
    if (last) last.textContent = `स्थानीय सेव: ${t}`;
    setTimeout(() => uxSetSaveStatus('saved', `सेव ✓ ${t}`), 180);
  } catch (e) {
    uxSetSaveStatus('dirty', 'सेव नहीं हुआ');
    showToast('लोकल सेव नहीं हो पाया', 'error');
  }
};

function uxSectionSetup() { }

window.uxToggleSection = function (id) { };

window.uxExpandAll = function () { };
window.uxCollapseAll = function () { };

window.uxGoToSection = function (id) {
  if (id === 'ux-section-1' || id === 'ux-section-2') {
    document.getElementById('page1')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (id === 'ux-section-3') {
    document.getElementById('reportTable2')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (id === 'ux-section-4' || id === 'ux-section-5') {
    document.getElementById('page2')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (id === 'ux-section-6') {
    document.getElementById('page3')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
};

function uxSearchFields(q) { }

function uxUpdateProgress() {
  const r = window.currentReport || {};
  const checks = [
    !!r.letterDate, !!r.month, !!r.year, !!r.periodFrom, !!r.periodTo, !!r.schoolName,
    !!r.classRange, !!r.principalCount, !!r.teacherRequired, !!r.teacherAvailable,
    Array.isArray(r.classMatrix) && r.classMatrix.length > 0,
    r.monthIncome !== undefined, r.prevSavings !== undefined,
    !!r.auditStatus, !!r.auditDate
  ];
  const done = checks.filter(Boolean).length;
  const pct = Math.round((done / checks.length) * 100);
  const fill = document.getElementById('uxProgressFill');
  const label = document.getElementById('uxProgressLabel');
  if (fill) fill.style.width = `${pct}%`;
  if (label) label.textContent = `प्रपत्र ${pct}% तैयार`;
  document.querySelectorAll('.ux-step').forEach((step, i) => {
    const section = document.getElementById(step.dataset.target);
    if (section) step.classList.toggle('done', !section.querySelector('.ux-required'));
  });
}

window.uxFocusIncomplete = function () {
  const required = [
    'inputLetterDate', 'inputMonth', 'inputYear', 'inputPeriodFrom', 'inputPeriodTo', 'inputSchoolName',
    'inputClassRange', 'inputPrincipalCount', 'inputTeacherReq', 'inputTeacherAvail', 'inputMonthIncome', 'inputPrevSavings',
    'inputAuditStatus', 'inputAuditDate'
  ];
  const first = required.map(id => document.getElementById(id)).find(el => el && !String(el.value || '').trim());
  if (first) {
    first.classList.add('ux-invalid');
    const card = first.closest('.ux-section-card');
    if (card) { card.classList.remove('ux-collapsed'); card.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    setTimeout(() => first.focus(), 350);
    showToast('पहला अधूरा field खोल दिया गया', 'warning');
  } else {
    showToast('मुख्य आवश्यक fields पूरे हैं ✓', 'success');
  }
};

window.uxRunPreflight = function () {
  const issues = [];
  const r = window.currentReport || {};
  const required = {
    'पत्र दिनांक': r.letterDate, 'माह': r.month, 'वर्ष': r.year,
    'अवधि प्रारंभ': r.periodFrom, 'अवधि समाप्ति': r.periodTo,
    'स्कूल का नाम': r.schoolName, 'कक्षा सीमा': r.classRange,
    'मासिक आय': r.monthIncome, 'पूर्व बचत': r.prevSavings,
    'ऑडिट स्थिति': r.auditStatus, 'ऑडिट दिनांक': r.auditDate
  };
  Object.entries(required).forEach(([k, v]) => { if (v === undefined || v === null || String(v).trim() === '') issues.push(`${k} खाली है`); });
  if (!Array.isArray(r.classMatrix) || r.classMatrix.length === 0) issues.push('कक्षावार छात्र डेटा उपलब्ध नहीं है');
  const total = (r.classMatrix || []).reduce((n, c) => n + (parseInt(c.p, 10) || 0) + (parseInt(c.o, 10) || 0), 0);
  if (Number(r.totalStudents || 0) !== total) issues.push(`छात्र कुल mismatch: रिपोर्ट ${r.totalStudents || 0}, matrix ${total}`);
  const exp = ['salaryExpense', 'stationaryExp', 'libraryExp', 'compPrintExp', 'buildingMaintExp', 'contingencyExp', 'otherMicroExp'].map(k => parseRupees(r[k]));
  if (Math.abs(exp.reduce((a, b) => a + b, 0) - parseRupees(r.totalExpenses)) > 0.01) issues.push('कुल व्यय का योग जाँचें');
  if (issues.length) {
    showToast(`जाँच में ${issues.length} समस्या मिली: ${issues[0]}`, 'warning');
    uxFocusIncomplete();
    return false;
  }
  showToast('रिपोर्ट preflight check पास ✓', 'success');
  return true;
};

window.uxDuplicateCurrentMonth = function () {
  const source = JSON.parse(JSON.stringify(window.currentReport || DEFAULT_REPORT_JULY_2026));
  const now = new Date();
  const monthsHi = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितम्बर', 'अक्टूबर', 'नवम्बर', 'दिसम्बर'];
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const y = now.getFullYear();
  source.id = `report_${y}_${mm}_${Date.now()}`;
  source.letterDate = `${dd}-${mm}-${y}`;
  source.month = monthsHi[now.getMonth()];
  source.year = y;
  source.periodFrom = `01.${mm}.${y}`;
  source.periodTo = `${days}.${mm}.${y}`;
  source.prevSavings = source.col23TotalSavings || source.prevSavings || '0.00';
  source.monthIncome = '0.00';
  ['salaryExpense', 'stationaryExp', 'libraryExp', 'compPrintExp', 'buildingMaintExp', 'contingencyExp', 'otherMicroExp'].forEach(k => source[k] = '0.00');
  source.totalExpenses = '0.00';
  source.netSavings = '0.00';
  source.col22Savings = '........';
  source.col23TotalSavings = source.prevSavings;
  source.monthlyMeeting = '.............';
  source.quarterlyMeeting = '.............';
  source.sportsAchievement = '.......';
  source.teacherEfforts = '..........';
  source.teacherSurplus = '00';
  source.infraDev = '-----';
  source.surpriseInspection = '';
  source.updatedAt = new Date().toISOString();
  window.currentReport = source;
  renderAll();
  saveToLocalStorage();
  uxUpdateProgress();
  showToast(`नई ${source.month} ${source.year} रिपोर्ट तैयार`, 'success');
  uxGoToSection('ux-section-1');
};

// Search shortcut: press / when not typing.
document.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName?.toLowerCase();
  if (e.key === '/' && !['input', 'textarea', 'select'].includes(tag)) {
    e.preventDefault();
    document.getElementById('uxFieldSearch')?.focus();
  }
  if (e.key === 'Escape' && document.getElementById('uxFieldSearch')?.value) {
    const input = document.getElementById('uxFieldSearch');
    input.value = ''; uxSearchFields(''); input.blur();
  }
});

window.addEventListener('beforeunload', () => { if (uxDirty) { try { saveToLocalStorage(); } catch (e) { } } });

// =========================================================
// OFFICE-STYLE RICH TEXT EDITOR V3
// =========================================================
const RICH_STYLE_KEY = 'pms_monthly_rich_styles_v3';
let officeSelection = null;
let officeTarget = null;

function richNorm(s) { return String(s ?? '').replace(/\u00a0/g, ' ').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim() }
function richGetTarget(node) { const el = node?.nodeType === 1 ? node : node?.parentElement; return el?.closest('.a4-landscape-page [contenteditable="true"]') || null }
function richEnsureEditable() {
  document.querySelectorAll('.a4-landscape-page td,.a4-landscape-page th,.a4-landscape-page h1,.a4-landscape-page h2,.a4-landscape-page h3,.a4-landscape-page p,.a4-landscape-page .rich-text-block,.a4-landscape-page .letterhead-meta span,.a4-landscape-page .letterhead-meta b,#page3 > div:last-child > div > div,.a4-landscape-page .free-box-content').forEach((el, i) => {
    if (!el.hasAttribute('contenteditable')) el.setAttribute('contenteditable', 'true');
    el.classList.add('rich-edit-target');
    if (!el.dataset.richId) el.dataset.richId = el.id || `rich-${i}`;
    el.spellcheck = false;
  });
  document.querySelectorAll('.a4-landscape-page [contenteditable="true"]').forEach((el, i) => { el.classList.add('rich-edit-target'); if (!el.dataset.richId) el.dataset.richId = el.id || `rich-${i}-${Math.random().toString(36).slice(2, 7)}`; el.spellcheck = false })
}
// ================= APPLY TO ALL FONT & SIZE SYSTEM =================
const REPORT_FONTS = {
  'Mangal': "'Mangal', 'Noto Sans Devanagari', 'Segoe UI', sans-serif",
  'Noto Sans Devanagari': "'Noto Sans Devanagari', 'Mangal', sans-serif",
  'Martel': "'Martel', serif",
  'Noto Serif Devanagari': "'Noto Serif Devanagari', 'Martel', serif",
  'Karma': "'Karma', serif",
  'Tiro Devanagari Hindi': "'Tiro Devanagari Hindi', serif",
  'Aparajita': "'Aparajita', 'Mangal', sans-serif",
  'Kokila': "'Kokila', 'Mangal', sans-serif",
  'Utsaah': "'Utsaah', 'Mangal', sans-serif",
  'Arial': "Arial, sans-serif",
  'Times New Roman': "'Times New Roman', serif",
  'Georgia': "Georgia, serif",
  'Calibri': "Calibri, sans-serif"
};

function syncAllFontFamilySelects(val) {
  const ids = ['toolbarFontFamily', 'officeFontName', 'miniBarFontFamily'];
  ids.forEach(id => {
    const sel = document.getElementById(id);
    if (sel) {
      if ([...sel.options].some(o => o.value === val)) {
        sel.value = val;
      }
    }
  });
}

function syncAllFontSizeControls(px) {
  const num = typeof px === 'number' ? px : parseFloat(px);
  const str = isNaN(num) ? String(px) : (num + 'px');
  const rounded = isNaN(num) ? '' : String(num);

  const lbl = document.getElementById('fontSizeDisplayLabel');
  if (lbl) lbl.innerText = str;
  const miniLbl = document.getElementById('miniBarFontSize');
  if (miniLbl) miniLbl.innerText = str;

  const selOpt = document.getElementById('officeFontSize');
  if (selOpt && rounded) {
    if ([...selOpt.options].some(o => o.value === rounded || o.value === String(Math.round(num)))) {
      selOpt.value = [...selOpt.options].some(o => o.value === rounded) ? rounded : String(Math.round(num));
    }
  }

  const tbOpt = document.getElementById('toolbarFontSize');
  if (tbOpt && rounded) {
    if ([...tbOpt.options].some(o => o.value === rounded)) {
      tbOpt.value = rounded;
    }
  }
}

// 1. Apply Font Style (Font Family) to All Elements across All 3 Pages
window.applyFontFamilyToAll = function (fontFamilyName = null) {
  if (!fontFamilyName) {
    const tbFont = document.getElementById('toolbarFontFamily');
    const offFont = document.getElementById('officeFontName');
    const miniFont = document.getElementById('miniBarFontFamily');
    fontFamilyName = (tbFont && tbFont.value) || (offFont && offFont.value) || (miniFont && miniFont.value) || 'Noto Sans Devanagari';
  }

  const cssFont = REPORT_FONTS[fontFamilyName] || fontFamilyName;

  // Set document-level CSS variables
  document.documentElement.style.setProperty('--letter-font-body', cssFont);
  document.documentElement.style.setProperty('--letter-font-heading', cssFont);

  const docWrapper = document.getElementById('reportDocumentWrapper');
  if (docWrapper) docWrapper.style.fontFamily = cssFont;

  const pages = document.querySelectorAll('.a4-landscape-page');
  pages.forEach(p => {
    p.style.fontFamily = cssFont;
  });

  // Apply to all tables, th, td, headings, paragraphs, and editable elements
  const allElements = document.querySelectorAll(`
    .a4-landscape-page,
    .a4-landscape-page table,
    .a4-landscape-page th,
    .a4-landscape-page td,
    .a4-landscape-page p,
    .a4-landscape-page h1,
    .a4-landscape-page h2,
    .a4-landscape-page h3,
    .a4-landscape-page div,
    .a4-landscape-page .letterhead-title,
    .a4-landscape-page .letterhead-subtitle,
    .a4-landscape-page [contenteditable="true"]
  `);

  allElements.forEach(el => {
    el.style.fontFamily = cssFont;
  });

  // Clear inner custom-font-text spans so everything adopts the document font
  document.querySelectorAll('.a4-landscape-page .custom-font-text, .a4-landscape-page span[style*="font-family"]').forEach(sp => {
    sp.style.fontFamily = '';
  });

  syncAllFontFamilySelects(fontFamilyName);
  localStorage.setItem('pms_monthly_applied_font_family', fontFamilyName);
  richSaveStyles();
  showToast(`✅ फ़ॉन्ट स्टाइल '${fontFamilyName}' सम्पूर्ण रिपोर्ट (सभी 3 पृष्ठों) पर लागू कर दिया गया!`, 'success');
};

// 2. Apply Font Size to All Elements across All 3 Pages
window.applyFontSizeToAll = function (sizePx = null) {
  if (sizePx === null || sizePx === undefined) {
    const tbSize = document.getElementById('toolbarFontSize');
    const offSize = document.getElementById('officeFontSize');
    const lblSize = document.getElementById('fontSizeDisplayLabel');
    const val = (tbSize && tbSize.value) || (offSize && offSize.value) || (lblSize && lblSize.innerText) || '12';
    sizePx = parseFloat(val) || 12;
  } else {
    sizePx = parseFloat(sizePx) || 12;
  }

  sizePx = Math.max(9, Math.min(24, Math.round(sizePx * 10) / 10));

  const scale = sizePx / 12.0;
  window.currentDocScale = scale;
  document.documentElement.style.setProperty('--doc-scale', scale);

  const pages = document.querySelectorAll('.a4-landscape-page');
  pages.forEach(p => {
    p.style.setProperty('--doc-scale', scale);
    p.style.fontSize = sizePx + 'px';
  });

  // Apply to all table cells
  const tableCells = document.querySelectorAll('.a4-landscape-page table td, .a4-landscape-page table th');
  tableCells.forEach(cell => {
    if (cell.tagName === 'TH' && !cell.closest('.col-idx-row')) {
      cell.style.fontSize = (sizePx + 0.5) + 'px';
    } else if (cell.closest('.col-idx-row')) {
      cell.style.fontSize = Math.max(9, sizePx - 1.5) + 'px';
    } else {
      cell.style.fontSize = sizePx + 'px';
    }
  });

  // Clean inner custom-sized spans
  document.querySelectorAll('.a4-landscape-page .custom-sized-text, .a4-landscape-page span[style*="font-size"]').forEach(sp => {
    sp.style.fontSize = '';
  });

  syncAllFontSizeControls(sizePx);
  localStorage.setItem('pms_monthly_applied_font_size', sizePx);
  richSaveStyles();

  // Auto-fit check
  if (typeof autoShrinkToFitA4 === 'function') autoShrinkToFitA4(false);

  showToast(`✅ फ़ॉन्ट साइज़ ${sizePx}px सम्पूर्ण रिपोर्ट (सभी तालिकाओं व पृष्ठों) पर लागू कर दिया गया!`, 'success');
};

// 3. Apply Both Font Style and Size to All
window.applyFontAndSizeToAll = function () {
  const tbFont = document.getElementById('toolbarFontFamily');
  const offFont = document.getElementById('officeFontName');
  const selectedFont = (tbFont && tbFont.value) || (offFont && offFont.value) || 'Noto Sans Devanagari';

  const tbSize = document.getElementById('toolbarFontSize');
  const offSize = document.getElementById('officeFontSize');
  const selectedSize = (tbSize && tbSize.value) || (offSize && offSize.value) || '12';

  window.applyFontFamilyToAll(selectedFont);
  window.applyFontSizeToAll(selectedSize);

  showToast(`✅ फ़ॉन्ट स्टाइल (${selectedFont}) व साइज़ (${selectedSize}px) सम्पूर्ण रिपोर्ट पर लागू हो गए!`, 'success');
};

// 4. Apply Selection Font & Size to All
window.applySelectionFontAndSizeToAll = function () {
  let targetFamily = 'Noto Sans Devanagari';
  let targetSize = 12;

  if (officeSelection && !officeSelection.collapsed) {
    let parent = officeSelection.commonAncestorContainer;
    if (parent.nodeType === 3) parent = parent.parentElement;
    if (parent) {
      const comp = window.getComputedStyle(parent);
      targetFamily = parent.style.fontFamily || comp.fontFamily || 'Noto Sans Devanagari';
      targetSize = parseFloat(parent.style.fontSize) || parseFloat(comp.fontSize) || 12;
    }
  } else if (officeTarget) {
    const comp = window.getComputedStyle(officeTarget);
    targetFamily = officeTarget.style.fontFamily || comp.fontFamily || 'Noto Sans Devanagari';
    targetSize = parseFloat(officeTarget.style.fontSize) || parseFloat(comp.fontSize) || 12;
  }

  const cleanFamily = targetFamily.split(',')[0].replace(/['"]/g, '').trim();
  window.applyFontFamilyToAll(cleanFamily);
  window.applyFontSizeToAll(targetSize);
};

// 5. Toolbar Font change listener
window.onToolbarFontChange = function (fontName) {
  syncAllFontFamilySelects(fontName);
  let sel = window.getSelection();
  if (sel && sel.rangeCount > 0 && !sel.getRangeAt(0).collapsed) {
    window.applySelectedFontFamily(fontName);
  } else if (officeTarget && document.contains(officeTarget)) {
    window.applySelectedFontFamily(fontName);
  } else {
    window.applyFontFamilyToAll(fontName);
  }
};

// 6. Apply to All menu controls
window.toggleApplyToAllMenu = function (e) {
  if (e) e.stopPropagation();
  const m = document.getElementById('menuApplyToAll');
  if (m) m.classList.toggle('hidden');
};

window.hideApplyToAllMenu = function () {
  const m = document.getElementById('menuApplyToAll');
  if (m) m.classList.add('hidden');
};

document.addEventListener('click', (e) => {
  if (!e.target.closest('#menuApplyToAll') && !e.target.closest('#btnApplyToAllToggle')) {
    window.hideApplyToAllMenu();
  }
});

// ================= CLEAR & LOAD FACTORY DEFAULT REPORT (FULL CANVAS RESET) =================
window.clearAndLoadDefaultReport = function () {
  // 1. Exit Blank Canvas / Sejda Extra Pages & restore original Page 1 template if needed
  try { localStorage.removeItem('pms_syncfusion_blank_canvas_v1'); } catch (_) { }
  document.body.classList.remove('docx-blank-mode', 'docx-blank-portrait', 'docx-web-layout', 'docx-readonly', 'docx-track-changes', 'docx-ribbon-simplified');
  ['page2', 'page3', 'badgePage2', 'badgePage3'].forEach(id => {
    document.getElementById(id)?.classList.remove('docx-blank-hidden');
  });
  document.querySelectorAll('.a4-landscape-page[data-sejda-extra="1"]').forEach(p => p.remove());
  document.querySelectorAll('.a4-landscape-page').forEach(p => {
    p.classList.remove('sejda-page-portrait');
    p.style.removeProperty('padding-top');
    p.style.removeProperty('padding-bottom');
    p.style.removeProperty('padding-left');
    p.style.removeProperty('padding-right');
    p.style.setProperty('background-color', '#ffffff', 'important');
  });

  const p1 = document.getElementById('page1');
  if (p1 && window.__pmsOriginalPage1Html) {
    p1.innerHTML = window.__pmsOriginalPage1Html;
  }
  const b1 = document.getElementById('badgePage1');
  if (b1) b1.innerHTML = `<span>📄 पृष्ठ 1 / 3 (स्तम्भ 1 से 21)</span><span class="text-[11px] text-slate-500">A4 Landscape</span>`;

  // 2. Reset currentReport to DEFAULT_REPORT_JULY_2026
  if (typeof DEFAULT_REPORT_JULY_2026 !== 'undefined') {
    window.currentReport = JSON.parse(JSON.stringify(DEFAULT_REPORT_JULY_2026));
  }
  if (typeof ensureClassMatrix === 'function') ensureClassMatrix();

  // 3. Clear ALL canvas customizations, table size overrides, free drawings, and Syncfusion DOCX state
  [
    'pms_monthly_report_current',
    'pms_monthly_table_sizes_v2',
    'pms_monthly_rich_styles_v3',
    'pms_monthly_free_layer_v1',
    'pms_sejda_extra_pages_v1',
    'pms_syncfusion_blank_canvas_v1',
    'pms_syncfusion_docx_state_v1',
    'pms_monthly_applied_font_family',
    'pms_monthly_applied_font_size',
    'pms_monthly_page_width_mm',
    'pms_monthly_page_height_mm',
    'pms_monthly_page_dimensions_v1',
    'pms_monthly_print_scales_v3',
    'pms_monthly_doc_font_scale',
    'pms_monthly_zoom_scale'
  ].forEach(k => { try { localStorage.removeItem(k); } catch (_) { } });

  if (typeof window.__pmsFreeClearAll === 'function') window.__pmsFreeClearAll();
  if (typeof window.__pmsResetDocxState === 'function') window.__pmsResetDocxState();

  document.querySelectorAll('.report-table, .student-matrix-table').forEach(tbl => {
    tbl.querySelectorAll('colgroup').forEach(cg => cg.remove());
    tbl.style.removeProperty('width');
    tbl.style.removeProperty('height');
    tbl.style.removeProperty('--pms-table-print-width');
    tbl.style.removeProperty('--pms-table-print-height');
    tbl.style.removeProperty('table-layout');
    delete tbl.dataset.explicitHeight;
    tbl.querySelectorAll('tr, td, th').forEach(cell => {
      cell.style.removeProperty('height');
      cell.style.removeProperty('min-height');
      cell.style.removeProperty('width');
      cell.style.removeProperty('min-width');
      cell.style.removeProperty('padding-top');
      cell.style.removeProperty('padding-bottom');
      cell.style.removeProperty('background-color');
      cell.style.removeProperty('color');
    });
  });

  document.querySelectorAll('.a4-landscape-page [contenteditable="true"]').forEach(el => {
    el.style.fontWeight = '';
    el.style.fontStyle = '';
    el.style.textDecoration = '';
    el.style.color = '';
    el.style.backgroundColor = '';
    el.style.fontSize = '';
    el.style.fontFamily = '';
    el.style.textAlign = '';
    el.style.lineHeight = '';
  });

  // 4. Reset page dimensions to standard A4 Landscape (297mm x 210mm) & zoom
  if (typeof window.pmsResetPageSize === 'function') {
    window.pmsResetPageSize();
  } else if (typeof window.setPageDimensions === 'function') {
    window.setPageDimensions(297, 210, false);
  }
  window.currentDocScale = 1.0;
  if (typeof window.setZoomScale === 'function') {
    window.setZoomScale(window.innerWidth < 768 ? 0.45 : 1.0);
  } else if (typeof applyZoom === 'function') {
    window.currentZoomScale = 1.0;
    applyZoom();
  }

  // 5. Reset toolbar font controls & clear stale Undo/Redo stack
  const selFont = document.getElementById('toolbarFontFamily');
  if (selFont) selFont.value = 'Noto Sans Devanagari';
  const selSize = document.getElementById('toolbarFontSize');
  if (selSize) selSize.value = '12';
  if (typeof syncAllFontSizeControls === 'function') syncAllFontSizeControls(12);
  wordHistory.undo = [];
  wordHistory.redo = [];
  officeTarget = null;
  officeSelection = null;
  if (typeof selectWordCellVisual === 'function') selectWordCellVisual(null);
  updateUndoRedoButtons();

  // 6. Re-render all document fields, student editor & save fresh default
  if (typeof setPageViewMode === 'function') setPageViewMode('all');
  if (typeof renderAll === 'function') renderAll();
  if (typeof renderStudentClassEditor === 'function') renderStudentClassEditor();
  if (typeof syncMonthSelectorUI === 'function') syncMonthSelectorUI('जुलाई', 2026);
  if (typeof saveToLocalStorage === 'function') saveToLocalStorage();
  if (typeof installTableResizeHandles === 'function') installTableResizeHandles();
  richEnsureEditable();
  window.docxRenderRuler?.();
  window.docxUpdateStatusBar?.(1);

  showToast("✅ पूरा कैनवास, टेबल साइज़, ड्रॉइंग व सेटिंग्स डिफ़ॉल्ट पर रीसेट हो गईं!", 'success');
};
window.pmsLoadDefault = () => window.clearAndLoadDefaultReport();

// ================= A4 LANDSCAPE SHRINK TO FIT PRINT ENGINE =================
// Ensures print preview loads in actual size (1:1 / 100%) exactly like screen preview,
// and gently auto-shrinks only if font enlargement or extra rows exceed the 210mm A4 boundary.
window.autoShrinkToFitA4 = function (isInteractive = false) {
  setPageViewMode('all');

  const pages = [
    document.getElementById('page1'),
    document.getElementById('page2'),
    document.getElementById('page3')
  ];

  // Standard A4 Landscape: 297mm width x 210mm height
  // At standard 96 DPI: 210mm = 794px, 297mm = 1123px
  const A4_HEIGHT_PX = 794;
  const A4_WIDTH_PX = 1123;

  let scaledResults = [];

  pages.forEach((page, idx) => {
    if (!page) return;

    // Reset scale to measure unconstrained natural scroll dimensions
    page.style.setProperty('--page-print-scale', '1');

    const naturalHeight = page.scrollHeight;
    const naturalWidth = page.scrollWidth;

    let scaleH = 1.0;
    let scaleW = 1.0;

    // Only shrink if content genuinely exceeds standard A4 paper height (794px)
    if (naturalHeight > (A4_HEIGHT_PX + 2)) {
      scaleH = (A4_HEIGHT_PX - 4) / naturalHeight;
    }

    if (naturalWidth > (A4_WIDTH_PX + 2)) {
      scaleW = (A4_WIDTH_PX - 4) / naturalWidth;
    }

    // Exact 1:1 Actual Size if within boundary; scale down only if overflowing
    const finalScale = Math.max(0.65, Math.min(1.0, Math.min(scaleH, scaleW)));

    page.style.setProperty('--page-print-scale', finalScale === 1.0 ? '1' : finalScale.toFixed(3));
    page.dataset.printShrinkScale = finalScale === 1.0 ? '1' : finalScale.toFixed(3);
    scaledResults.push({ pageNum: idx + 1, scale: finalScale });
  });

  if (isInteractive) {
    const isAll100 = scaledResults.every(r => r.scale >= 0.999);
    if (isAll100) {
      showToast(`✅ सभी 3 पृष्ठ A4 शीट में 100% वास्तविक आकार (Actual Size) में पूर्णतः फिट हैं!`, 'success');
    } else {
      const summary = scaledResults
        .map(r => `पृष्ठ ${r.pageNum}: ${Math.round(r.scale * 100)}%`)
        .join(', ');
      showToast(`✅ A4 ऑटो श्रिंक-फिट लागू: ${summary} (प्रिंटिंग में कोई भाग नहीं कटेगा)`, 'success');
    }
  }
};

window.addEventListener('beforeprint', () => {
  setPageViewMode('all');
  if (typeof autoShrinkToFitA4 === 'function') autoShrinkToFitA4(false);
});

function updateFontSizeDisplay(px) {
  syncAllFontSizeControls(px);
}

function applyFontSizeToRange(range, val, isDelta = false) {
  try {
    let parent = range.commonAncestorContainer;
    if (parent.nodeType === 3) parent = parent.parentElement;

    let curSize = 13;
    if (parent) {
      const comp = window.getComputedStyle(parent);
      curSize = parseFloat(parent.style.fontSize) || parseFloat(comp.fontSize) || 13;
    }

    const newSize = isDelta ? Math.max(8, Math.min(72, Math.round(curSize + val))) : val;

    if (parent && parent.tagName === 'SPAN' && parent.classList.contains('custom-sized-text') && range.toString() === parent.innerText) {
      parent.style.fontSize = newSize + 'px';
      updateFontSizeDisplay(newSize);
      richAfterEdit();
      showToast(`चयनित टेक्स्ट: ${newSize}px`, 'info');
      return;
    }

    const span = document.createElement('span');
    span.style.fontSize = newSize + 'px';
    span.className = 'custom-sized-text';

    const frag = range.extractContents();
    frag.querySelectorAll?.('.custom-sized-text, span[style*="font-size"]').forEach(inner => {
      inner.style.fontSize = '';
    });
    span.appendChild(frag);
    range.insertNode(span);

    // Keep styled text selected so A+ / A- can be clicked repeatedly
    const sel = window.getSelection();
    sel.removeAllRanges();
    const newRange = document.createRange();
    newRange.selectNodeContents(span);
    sel.addRange(newRange);
    officeSelection = newRange.cloneRange();
    officeTarget = span.closest('.a4-landscape-page [contenteditable="true"]');

    updateFontSizeDisplay(newSize);
    richAfterEdit();
    showToast(`चयनित टेक्स्ट: ${newSize}px`, 'info');
  } catch (err) {
    console.warn("applyFontSizeToRange error:", err);
  }
}

function getWordStyleScope() {
  return document.getElementById('wordStyleScope')?.value || 'cell';
}

function getWordScopeCells() {
  const scope = getWordStyleScope();
  const cell = getWordCell();
  const tbl = getWordTable();
  if (!cell || !tbl || scope === 'cell') return cell ? [cell] : (officeTarget ? [officeTarget] : []);
  if (scope === 'row') return [...cell.parentElement.cells];
  if (scope === 'col') {
    const colIdx = getVisualColumnIndex(cell);
    const cells = getColumnCells(tbl, colIdx);
    return cells.length ? cells : [cell];
  }
  if (scope === 'table') return [...tbl.querySelectorAll('th,td')];
  return [cell];
}

window.smartChangeFontSize = function (deltaPx) {
  const scope = getWordStyleScope();
  if (scope !== 'cell' && getWordCell()) {
    wordRecordUndo();
    const targets = getWordScopeCells();
    let lastSize = 12;
    targets.forEach(el => {
      const cur = parseFloat(el.style.fontSize) || parseFloat(window.getComputedStyle(el).fontSize) || 12;
      lastSize = Math.max(7, Math.min(72, Math.round((cur + deltaPx) * 10) / 10));
      el.style.setProperty('font-size', lastSize + 'px', 'important');
    });
    updateFontSizeDisplay(lastSize);
    richAfterEdit();
    showToast(`${scope.toUpperCase()} फ़ॉन्ट साइज़: ${lastSize}px`, 'info');
    return;
  }

  let sel = window.getSelection();
  let range = null;

  if (sel && sel.rangeCount > 0 && !sel.getRangeAt(0).collapsed) {
    range = sel.getRangeAt(0);
  } else if (officeSelection && !officeSelection.collapsed) {
    try {
      sel.removeAllRanges();
      sel.addRange(officeSelection);
      range = officeSelection;
    } catch (e) { }
  }

  if (range && !range.collapsed) {
    wordRecordUndo();
    applyFontSizeToRange(range, deltaPx, true);
    return;
  }

  if (officeTarget && document.contains(officeTarget)) {
    wordRecordUndo();
    const comp = window.getComputedStyle(officeTarget);
    const curSize = parseFloat(officeTarget.style.fontSize) || parseFloat(comp.fontSize) || 13;
    const newSize = Math.max(7, Math.min(72, Math.round(curSize + deltaPx)));
    officeTarget.style.setProperty('font-size', newSize + 'px', 'important');
    updateFontSizeDisplay(newSize);
    richAfterEdit();
    showToast(`सेल/ब्लॉक साइज़: ${newSize}px`, 'info');
    return;
  }

  showToast('पहले टेक्स्ट चुनें जिसका साइज़ बदलना है', 'warning');
};

window.smartSetExactFontSize = function (px) {
  const numPx = Math.max(7, Math.min(72, parseFloat(px) || 12));
  const scope = getWordStyleScope();
  if (scope !== 'cell' && getWordCell()) {
    wordRecordUndo();
    getWordScopeCells().forEach(el => el.style.setProperty('font-size', numPx + 'px', 'important'));
    updateFontSizeDisplay(numPx);
    richAfterEdit();
    showToast(`${scope.toUpperCase()} फ़ॉन्ट साइज़: ${numPx}px`, 'info');
    return;
  }

  let sel = window.getSelection();
  let range = null;

  if (sel && sel.rangeCount > 0 && !sel.getRangeAt(0).collapsed) {
    range = sel.getRangeAt(0);
  } else if (officeSelection && !officeSelection.collapsed) {
    try {
      sel.removeAllRanges();
      sel.addRange(officeSelection);
      range = officeSelection;
    } catch (e) { }
  }

  if (range && !range.collapsed) {
    wordRecordUndo();
    applyFontSizeToRange(range, numPx, false);
    return;
  }

  if (officeTarget && document.contains(officeTarget)) {
    wordRecordUndo();
    officeTarget.style.setProperty('font-size', numPx + 'px', 'important');
    updateFontSizeDisplay(numPx);
    richAfterEdit();
    showToast(`सेल/ब्लॉक साइज़: ${numPx}px`, 'info');
    return;
  }

  showToast('पहले टेक्स्ट चुनें जिसका साइज़ बदलना है', 'warning');
};

window.applySelectedFontFamily = function (fontFamily) {
  const cssFont = REPORT_FONTS[fontFamily] || fontFamily;
  const scope = getWordStyleScope();
  if (scope !== 'cell' && getWordCell()) {
    wordRecordUndo();
    getWordScopeCells().forEach(el => el.style.setProperty('font-family', cssFont, 'important'));
    richAfterEdit();
    showToast(`${scope.toUpperCase()} फ़ॉन्ट: ${fontFamily}`, 'info');
    return;
  }

  let sel = window.getSelection();
  let range = null;

  if (sel && sel.rangeCount > 0 && !sel.getRangeAt(0).collapsed) {
    range = sel.getRangeAt(0);
  } else if (officeSelection && !officeSelection.collapsed) {
    try {
      sel.removeAllRanges();
      sel.addRange(officeSelection);
      range = officeSelection;
    } catch (e) { }
  }

  if (range && !range.collapsed) {
    try {
      wordRecordUndo();
      let parent = range.commonAncestorContainer;
      if (parent.nodeType === 3) parent = parent.parentElement;
      if (parent && parent.tagName === 'SPAN' && range.toString() === parent.innerText) {
        parent.style.fontFamily = cssFont;
        richAfterEdit();
        showToast(`फ़ॉन्ट बदला गया: ${fontFamily}`, 'info');
        return;
      }
      const span = document.createElement('span');
      span.style.fontFamily = cssFont;
      span.className = 'custom-font-text';
      const frag = range.extractContents();
      span.appendChild(frag);
      range.insertNode(span);

      const newRange = document.createRange();
      newRange.selectNodeContents(span);
      sel.removeAllRanges();
      sel.addRange(newRange);
      officeSelection = newRange.cloneRange();
      richAfterEdit();
      showToast(`फ़ॉन्ट बदला गया: ${fontFamily}`, 'info');
      return;
    } catch (e) {
      console.error(e);
    }
  }

  if (officeTarget && document.contains(officeTarget)) {
    wordRecordUndo();
    officeTarget.style.setProperty('font-family', cssFont, 'important');
    richAfterEdit();
    showToast(`सेल/ब्लॉक फ़ॉन्ट: ${fontFamily}`, 'info');
    return;
  }

  showToast('पहले टेक्स्ट चुनें जिसका फ़ॉन्ट बदलना है', 'warning');
};

// =========================================================
// MS WORD UX ENGINE v5: UNDO/REDO, LIVE SYNC, PAINTER, POPOVERS, FIND/REPLACE
// =========================================================
const wordHistory = { undo: [], redo: [], max: 35, restoring: false, typingTimer: null };
let activeTextColor = '#ef4444';
let activeHighlightColor = '#ffff00';
let activeCellFillColor = '#ffff00';
let activeCellTextColor = '#000000';
let formatPainterData = null;
let formatPainterLocked = false;
let wordFindMatches = [];
let wordFindIdx = -1;

function captureWordSnapshot() {
  const pages = [...document.querySelectorAll('.a4-landscape-page')];
  return {
    pagesHtml: pages.map(p => p.innerHTML),
    pagesMeta: pages.map(p => ({
      id: p.id,
      extra: p.dataset.sejdaExtra === '1',
      portrait: p.classList.contains('sejda-page-portrait'),
      html: p.innerHTML
    })),
    reportJson: JSON.stringify(window.currentReport || {}),
    targetRichId: officeTarget?.dataset?.richId || officeTarget?.id || null,
    isBlankMode: document.body.classList.contains('docx-blank-mode'),
    isPortrait: document.body.classList.contains('docx-blank-portrait')
  };
}

function updateUndoRedoButtons() {
  const uLen = wordHistory.undo.length;
  const rLen = wordHistory.redo.length;
  const canUndo = uLen > 0;
  const canRedo = rLen > 0;
  const uTitle = canUndo ? `Undo (${uLen} steps) Ctrl+Z` : 'Undo (Ctrl+Z)';
  const rTitle = canRedo ? `Redo (${rLen} steps) Ctrl+Y` : 'Redo (Ctrl+Y)';
  [document.getElementById('btnWordUndo'), ...document.querySelectorAll('[data-undo-btn]')].forEach(el => {
    if (!el) return;
    el.disabled = !canUndo;
    el.title = uTitle;
    el.classList.toggle('ur-has-history', canUndo);
    el.classList.toggle('ur-empty-history', !canUndo);
    const badge = el.querySelector('[data-ur-count]');
    if (badge) {
      badge.textContent = canUndo ? String(uLen) : '';
      badge.classList.toggle('hidden', !canUndo);
    }
  });
  [document.getElementById('btnWordRedo'), ...document.querySelectorAll('[data-redo-btn]')].forEach(el => {
    if (!el) return;
    el.disabled = !canRedo;
    el.title = rTitle;
    el.classList.toggle('ur-has-history', canRedo);
    el.classList.toggle('ur-empty-history', !canRedo);
    const badge = el.querySelector('[data-ur-count]');
    if (badge) {
      badge.textContent = canRedo ? String(rLen) : '';
      badge.classList.toggle('hidden', !canRedo);
    }
  });
}

// Capture Undo checkpoints automatically on direct typing inside contenteditable areas
if (typeof document !== 'undefined' && !window.__pmsTypingUndoWired) {
  window.__pmsTypingUndoWired = true;
  document.addEventListener('beforeinput', (e) => {
    if (wordHistory.restoring) return;
    const ed = e.target?.closest?.('.a4-landscape-page [contenteditable="true"]');
    if (!ed) return;
    if (!wordHistory.typingTimer) {
      window.wordRecordUndo();
    }
    clearTimeout(wordHistory.typingTimer);
    wordHistory.typingTimer = setTimeout(() => {
      wordHistory.typingTimer = null;
    }, 850);
  }, true);
}

window.wordRecordUndo = function () {
  if (wordHistory.restoring) return;
  try {
    const snap = captureWordSnapshot();
    const prev = wordHistory.undo[wordHistory.undo.length - 1];
    if (prev && prev.pagesHtml.join('||') === snap.pagesHtml.join('||')) return;
    wordHistory.undo.push(snap);
    if (wordHistory.undo.length > wordHistory.max) wordHistory.undo.shift();
    wordHistory.redo = [];
    updateUndoRedoButtons();
  } catch (e) { }
};

function applyWordSnapshot(snap) {
  if (!snap) return;
  wordHistory.restoring = true;
  try {
    document.body.classList.toggle('docx-blank-mode', !!snap.isBlankMode);
    ['page2', 'page3', 'badgePage2', 'badgePage3'].forEach(id => {
      document.getElementById(id)?.classList.toggle('docx-blank-hidden', !!snap.isBlankMode);
    });
    if (!snap.isBlankMode) {
      try { localStorage.removeItem('pms_syncfusion_blank_canvas_v1'); } catch (_) { }
      const b1 = document.getElementById('badgePage1');
      if (b1) b1.innerHTML = `<span>📄 पृष्ठ 1 / 3 (स्तम्भ 1 से 21)</span><span class="text-[11px] text-slate-500">A4 Landscape</span>`;
    }
    if (typeof window.docxSetCanvasOrientation === 'function' && (snap.isBlankMode || document.body.classList.contains('docx-blank-portrait') !== !!snap.isPortrait)) {
      window.docxSetCanvasOrientation(snap.isPortrait ? 'portrait' : 'landscape');
    }

    // Reconcile dynamically added extra pages so Undo/Redo supports + Add Page cleanly
    const wrap = document.getElementById('reportDocumentWrapper');
    if (Array.isArray(snap.pagesMeta)) {
      const keepIds = new Set(snap.pagesMeta.map(m => m.id));
      document.querySelectorAll('.a4-landscape-page[data-sejda-extra="1"]').forEach(ep => {
        if (!keepIds.has(ep.id)) {
          document.getElementById(`badge_${ep.id}`)?.remove();
          ep.remove();
        }
      });
      snap.pagesMeta.forEach((meta, i) => {
        let el = document.getElementById(meta.id);
        if (!el && meta.extra && wrap) {
          el = document.createElement('div');
          el.id = meta.id;
          el.dataset.sejdaExtra = '1';
          el.className = 'a4-landscape-page bg-white text-black shadow-2xl mx-auto relative flex flex-col justify-between';
          wrap.appendChild(el);
        }
        if (el) {
          el.innerHTML = meta.html;
          el.classList.toggle('sejda-page-portrait', !!meta.portrait);
        }
      });
    } else {
      const pages = [...document.querySelectorAll('.a4-landscape-page')];
      snap.pagesHtml.forEach((html, i) => {
        if (pages[i]) pages[i].innerHTML = html;
      });
    }

    if (snap.reportJson) {
      try { window.currentReport = JSON.parse(snap.reportJson); } catch (_) { }
    }
    richEnsureEditable();
    if (typeof installTableResizeHandles === 'function') installTableResizeHandles();
    if (typeof window.__pmsInstallV4Handles === 'function') window.__pmsInstallV4Handles();
    if (typeof window.__pmsFreeBindAndSave === 'function') window.__pmsFreeBindAndSave();
    if (snap.targetRichId) {
      officeTarget = document.querySelector(`[data-rich-id="${snap.targetRichId}"]`) || document.getElementById(snap.targetRichId) || null;
    }
    richSaveStyles();
    if (typeof saveTableSizes === 'function') saveTableSizes();
    if (typeof saveToLocalStorage === 'function') saveToLocalStorage();
    if (typeof recalculateFinancials === 'function') recalculateFinancials();
    if (typeof recalculateStudentTotals === 'function') recalculateStudentTotals();
    syncRibbonActiveStates();
    window.docxUpdateStatusBar?.();
  } finally {
    wordHistory.restoring = false;
  }
}

window.wordUndo = function () {
  if (!wordHistory.undo.length) { showToast('Undo के लिए कोई बदलाव नहीं है', 'info'); return; }
  const current = captureWordSnapshot();
  const prev = wordHistory.undo.pop();
  wordHistory.redo.push(current);
  applyWordSnapshot(prev);
  updateUndoRedoButtons();
  showToast('↶ Undo किया गया', 'info');
};

window.wordRedo = function () {
  if (!wordHistory.redo.length) { showToast('Redo के लिए कुछ नहीं है', 'info'); return; }
  const current = captureWordSnapshot();
  const next = wordHistory.redo.pop();
  wordHistory.undo.push(current);
  applyWordSnapshot(next);
  updateUndoRedoButtons();
  showToast('↷ Redo किया गया', 'info');
};

function getWordCell() {
  return officeTarget?.closest?.('td,th') || document.querySelector('.v4-selected-cell') || null;
}

function getWordTable() {
  return getWordCell()?.closest?.('.report-table, .student-matrix-table, table') || null;
}

function selectWordCellVisual(cell) {
  document.querySelectorAll('.v4-selected-cell').forEach(x => x.classList.remove('v4-selected-cell'));
  document.querySelectorAll('.v4-selected-row').forEach(x => x.classList.remove('v4-selected-row'));
  document.querySelectorAll('.table-drag-wrapper.table-active').forEach(x => x.classList.remove('table-active'));
  if (!cell) return;
  cell.classList.add('v4-selected-cell');
  cell.parentElement?.classList.add('v4-selected-row');
  cell.closest('.table-drag-wrapper')?.classList.add('table-active');
}

function updateWordContextFooter(target, selText) {
  const ctxBadge = document.getElementById('officeContextBadge');
  const metricsEl = document.getElementById('officeWordMetrics');
  const statusEl = document.getElementById('officeSelectionStatus');
  const cell = target?.closest?.('td,th');
  const page = target?.closest?.('.a4-landscape-page');
  const pageNum = page ? (page.id === 'page1' ? 'पृष्ठ 1' : page.id === 'page2' ? 'पृष्ठ 2' : 'पृष्ठ 3') : 'दस्तावेज़';

  if (statusEl) {
    statusEl.textContent = selText ? selText.slice(0, 32) + (selText.length > 32 ? '…' : '') : (cell ? 'सेल सक्रिय' : 'कर्सर सक्रिय');
  }
  if (ctxBadge) {
    if (cell) {
      const tbl = cell.closest('table');
      const row = cell.parentElement;
      const rIdx = tbl ? [...tbl.rows].indexOf(row) + 1 : 1;
      const cIdx = getVisualColumnIndex(cell) + 1;
      const tScaleX = (tbl && tbl.offsetWidth > 0) ? (tbl.getBoundingClientRect().width / tbl.offsetWidth) : 1;
      const tScaleY = (tbl && tbl.offsetHeight > 0) ? (tbl.getBoundingClientRect().height / tbl.offsetHeight) : 1;
      const wPx = Math.round(cell.offsetWidth || (cell.getBoundingClientRect().width / (tScaleX || 1)));
      const hPx = Math.round(row.offsetHeight || (row.getBoundingClientRect().height / (tScaleY || 1)));
      ctxBadge.textContent = `📌 ${pageNum} · Row ${rIdx} Col ${cIdx} (${wPx}×${hPx}px)`;
      const colWIn = document.getElementById('tableColWInput');
      const rowHIn = document.getElementById('tableRowHInput');
      const qColWIn = document.getElementById('quickColWInput');
      const qRowHIn = document.getElementById('quickRowHInput');
      const qBadge = document.getElementById('quickCellBadge');
      if (colWIn && document.activeElement !== colWIn) colWIn.value = wPx;
      if (rowHIn && document.activeElement !== rowHIn) rowHIn.value = hPx;
      if (qColWIn && document.activeElement !== qColWIn) qColWIn.value = wPx;
      if (qRowHIn && document.activeElement !== qRowHIn) qRowHIn.value = hPx;
      if (qBadge) qBadge.textContent = `R${rIdx}:C${cIdx}`;
      window.__pmsSyncActiveTableHud?.(tbl, rIdx, cIdx, wPx, hPx);
    } else {
      ctxBadge.textContent = `📌 ${pageNum} · फ्री/टेक्स्ट ब्लॉक`;
      const qBadge = document.getElementById('quickCellBadge');
      if (qBadge) qBadge.textContent = 'Col/Row';
    }
  }
  if (metricsEl && target) {
    const txt = (selText || target.innerText || '').trim();
    const words = txt ? txt.split(/\s+/).filter(Boolean).length : 0;
    const chars = txt.length;
    metricsEl.textContent = selText ? `चयन: ${words} शब्द | ${chars} अक्षर` : `ब्लॉक: ${words} शब्द | ${chars} अक्षर`;
  }
}

function syncRibbonActiveStates() {
  let node = officeTarget;
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0 && richGetTarget(sel.anchorNode)) {
    const anc = sel.anchorNode;
    node = anc.nodeType === 3 ? anc.parentElement : anc;
  }
  if (!node || !document.contains(node)) return;

  const cs = window.getComputedStyle(node);
  const qState = cmd => { try { return document.queryCommandState(cmd); } catch (_) { return false; } };

  const fw = parseInt(cs.fontWeight, 10);
  const isBold = qState('bold') || cs.fontWeight === 'bold' || (!isNaN(fw) && fw >= 600);
  const isItalic = qState('italic') || cs.fontStyle === 'italic';
  const isUnder = qState('underline') || (cs.textDecorationLine || '').includes('underline');
  const isStrike = qState('strikeThrough') || (cs.textDecorationLine || '').includes('line-through');
  const isSup = qState('superscript');
  const isSub = qState('subscript');
  const isUl = qState('insertUnorderedList');
  const isOl = qState('insertOrderedList');

  const blockEl = node.closest('td,th,p,h1,h2,h3,blockquote,div') || officeTarget;
  const align = (blockEl ? window.getComputedStyle(blockEl).textAlign : cs.textAlign) || 'left';

  const cmdMap = {
    bold: isBold,
    italic: isItalic,
    underline: isUnder,
    strikeThrough: isStrike,
    superscript: isSup,
    subscript: isSub,
    insertUnorderedList: isUl,
    insertOrderedList: isOl,
    justifyLeft: align === 'left' || align === 'start',
    justifyCenter: align === 'center',
    justifyRight: align === 'right' || align === 'end',
    justifyFull: align === 'justify'
  };

  document.querySelectorAll('#officeRibbonWrap .office-btn[data-cmd]').forEach(btn => {
    btn.classList.toggle('is-active', !!cmdMap[btn.dataset.cmd]);
  });
  document.querySelectorAll('#selectionMiniBar button[data-mini-cmd]').forEach(btn => {
    btn.classList.toggle('is-active', !!cmdMap[btn.dataset.miniCmd]);
  });

  const firstFont = (cs.fontFamily || '').split(',')[0].replace(/['"]/g, '').trim();
  if (firstFont && typeof syncAllFontFamilySelects === 'function') {
    syncAllFontFamilySelects(firstFont);
  }
  const lhEl = document.getElementById('officeLineHeight');
  if (lhEl && lhEl.options?.length && blockEl) {
    const lhPx = parseFloat(window.getComputedStyle(blockEl).lineHeight);
    const fsPx = parseFloat(cs.fontSize) || 12;
    if (lhPx && fsPx) {
      const ratio = (lhPx / fsPx).toFixed(2);
      const closest = [...lhEl.options].reduce((best, opt) =>
        Math.abs(parseFloat(opt.value) - ratio) < Math.abs(parseFloat(best.value) - ratio) ? opt : best
      );
      if (closest) lhEl.value = closest.value;
    }
  }
}

function richSaveSelection() {
  const sel = getSelection();
  if (!sel || !sel.rangeCount) return;
  const target = richGetTarget(sel.anchorNode);
  if (!target) return;
  officeSelection = sel.getRangeAt(0).cloneRange();
  officeTarget = target;

  document.querySelectorAll('.rich-selected').forEach(x => x.classList.remove('rich-selected'));
  target.classList.add('rich-selected');

  const cell = target.closest('td,th');
  selectWordCellVisual(cell);

  const text = sel.toString().trim();
  updateWordContextFooter(target, text);

  let parent = officeSelection.commonAncestorContainer;
  if (parent.nodeType === 3) parent = parent.parentElement;
  if (parent) {
    const comp = window.getComputedStyle(parent);
    const curSize = Math.round(parseFloat(parent.style.fontSize) || parseFloat(comp.fontSize) || 13);
    updateFontSizeDisplay(curSize);
  }

  syncRibbonActiveStates();

  // Position floating selection mini-bar smoothly inside viewport
  const miniBar = document.getElementById('selectionMiniBar');
  if (miniBar) {
    if (!sel.isCollapsed && text.length > 0) {
      const rect = officeSelection.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const barW = Math.min(390, window.innerWidth - 16);
        const rawTop = rect.top + window.scrollY - 42;
        const minTop = window.scrollY + 8;
        const topPos = rect.top < 64 ? (rect.bottom + window.scrollY + 8) : Math.max(minTop, rawTop);
        const leftPos = Math.max(8, Math.min(window.innerWidth - barW - 8, rect.left + window.scrollX + (rect.width / 2) - (barW / 2)));
        miniBar.style.top = topPos + 'px';
        miniBar.style.left = leftPos + 'px';
        miniBar.classList.add('visible');
      }
    } else {
      miniBar.classList.remove('visible');
    }
  }
}

function richRestoreSelection() {
  if (!officeSelection) return false;
  try {
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(officeSelection);
    return true;
  } catch (e) { return false; }
}

function richFocus() {
  if (!officeTarget || !document.contains(officeTarget)) {
    const activeEd = document.activeElement?.closest?.('.a4-landscape-page [contenteditable="true"]');
    const selCell = document.querySelector('.v4-selected-cell');
    const firstEd = document.querySelector('#page1 td[contenteditable="true"], #page1 [contenteditable="true"]');
    officeTarget = activeEd || selCell || firstEd || null;
  }
  if (officeTarget && document.contains(officeTarget)) {
    officeTarget.focus({ preventScroll: true });
    return true;
  }
  return false;
}

function richExec(cmd, value = null) {
  if (cmd === 'undo') return wordUndo();
  if (cmd === 'redo') return wordRedo();
  if (!richFocus()) { showToast('पहले किसी टेक्स्ट या सेल पर टैप करें', 'warning'); return; }
  richRestoreSelection();

  // Cell/Scope alignment & style support
  const scope = getWordStyleScope();
  const alignMap = {
    justifyLeft: 'left',
    justifyCenter: 'center',
    justifyRight: 'right',
    justifyFull: 'justify'
  };
  if (alignMap[cmd]) {
    wordRecordUndo();
    if (scope !== 'cell' && getWordCell()) {
      getWordScopeCells().forEach(c => c.style.setProperty('text-align', alignMap[cmd], 'important'));
    } else {
      const sel = window.getSelection();
      const block = (sel?.anchorNode?.nodeType === 3 ? sel.anchorNode.parentElement : sel?.anchorNode)?.closest?.('td,th,p,h1,h2,h3,div') || officeTarget;
      if (block && (officeTarget.contains(block) || block === officeTarget)) {
        block.style.setProperty('text-align', alignMap[cmd], 'important');
      } else {
        officeTarget.style.setProperty('text-align', alignMap[cmd], 'important');
      }
    }
    richAfterEdit();
    syncRibbonActiveStates();
    return;
  }

  if (scope !== 'cell' && getWordCell() && ['bold', 'italic', 'underline', 'strikeThrough'].includes(cmd)) {
    wordRecordUndo();
    const targets = getWordScopeCells();
    const firstCs = window.getComputedStyle(targets[0]);
    if (cmd === 'bold') {
      const on = !(parseInt(firstCs.fontWeight, 10) >= 600 || firstCs.fontWeight === 'bold');
      targets.forEach(c => c.style.setProperty('font-weight', on ? '800' : '400', 'important'));
    } else if (cmd === 'italic') {
      const on = firstCs.fontStyle !== 'italic';
      targets.forEach(c => c.style.setProperty('font-style', on ? 'italic' : 'normal', 'important'));
    } else if (cmd === 'underline') {
      const on = !(firstCs.textDecorationLine || '').includes('underline');
      targets.forEach(c => c.style.setProperty('text-decoration', on ? 'underline' : 'none', 'important'));
    } else if (cmd === 'strikeThrough') {
      const on = !(firstCs.textDecorationLine || '').includes('line-through');
      targets.forEach(c => c.style.setProperty('text-decoration', on ? 'line-through' : 'none', 'important'));
    }
    richAfterEdit();
    syncRibbonActiveStates();
    return;
  }

  wordRecordUndo();
  try { document.execCommand('styleWithCSS', false, true); } catch (e) { }
  try { document.execCommand(cmd, false, value); } catch (e) { }
  richAfterEdit();
  syncRibbonActiveStates();
}

function richSetFont(font) { wordRecordUndo(); applySelectedFontFamily(font); syncRibbonActiveStates(); }
function richSetSize(px) { wordRecordUndo(); smartSetExactFontSize(px); syncRibbonActiveStates(); }
function richColor(cmd, color) {
  if (cmd === 'hiliteColor' || cmd === 'backColor') { return richApplyTextHighlight(color); }
  if (!richFocus()) { showToast('पहले टेक्स्ट या सेल पर टैप करें', 'warning'); return; }
  wordRecordUndo();
  if (getWordStyleScope() !== 'cell' && getWordCell()) {
    getWordScopeCells().forEach(c => c.style.setProperty('color', color, 'important'));
  } else {
    richRestoreSelection();
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      officeTarget.style.setProperty('color', color, 'important');
    } else {
      try { document.execCommand('styleWithCSS', false, true); } catch (e) { }
      try { document.execCommand(cmd, false, color); } catch (e) { }
    }
  }
  activeTextColor = color;
  const bar = document.getElementById('swatchBarText');
  if (bar) bar.style.background = color;
  richAfterEdit();
  syncRibbonActiveStates();
}

/* Mobile-safe text highlighting. */
function richApplyTextHighlight(color) {
  if (!officeSelection || !officeTarget || !document.contains(officeTarget)) {
    showToast('पहले text select करें', 'warning'); return;
  }
  try {
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(officeSelection.cloneRange());
    const range = sel.getRangeAt(0);
    if (range.collapsed) {
      if (String(color).toLowerCase() === 'transparent') {
        wordRecordUndo();
        officeTarget.style.backgroundColor = '';
        richAfterEdit();
        return;
      }
      showToast('पहले जिस text को highlight करना है उसे select करें', 'warning');
      return;
    }
    const common = range.commonAncestorContainer.nodeType === 3 ? range.commonAncestorContainer.parentElement : range.commonAncestorContainer;
    if (!officeTarget.contains(common) && common !== officeTarget) { showToast('Text selection document के अंदर नहीं है', 'warning'); return; }
    wordRecordUndo();
    if (String(color).toLowerCase() === 'transparent' || String(color).toLowerCase() === 'rgba(0, 0, 0, 0)') {
      richRemoveHighlightFromRange(range);
    } else {
      const mark = document.createElement('span');
      mark.style.backgroundColor = color;
      mark.dataset.mobileHighlight = 'true';
      const frag = range.extractContents();
      mark.appendChild(frag);
      range.insertNode(mark);
      sel.removeAllRanges();
      const nr = document.createRange(); nr.selectNodeContents(mark); sel.addRange(nr);
      officeSelection = nr.cloneRange(); officeTarget = richGetTarget(mark);
      activeHighlightColor = color;
      const bar = document.getElementById('swatchBarHighlight');
      if (bar) bar.style.background = color;
    }
    richAfterEdit();
  } catch (err) {
    try { wordRecordUndo(); richRestoreSelection(); document.execCommand('styleWithCSS', false, true); document.execCommand('hiliteColor', false, color); richAfterEdit(); } catch (e) { showToast('Highlight apply नहीं हो सका', 'warning'); }
  }
}

function richRemoveHighlightFromRange(range) {
  const spans = [...officeTarget.querySelectorAll('span')].filter(el => el.dataset.mobileHighlight === 'true' || el.style.backgroundColor);
  spans.forEach(span => {
    try {
      if (!range.intersectsNode(span)) return;
      const parent = span.parentNode;
      while (span.firstChild) parent.insertBefore(span.firstChild, span);
      parent.removeChild(span);
    } catch (e) { }
  });
}

window.richClearFormatting = function () {
  if (!richFocus()) { showToast('पहले टेक्स्ट या सेल चुनें', 'warning'); return; }
  wordRecordUndo();
  richRestoreSelection();
  const sel = window.getSelection();
  if (sel && !sel.isCollapsed) {
    try { document.execCommand('removeFormat', false, null); } catch (_) { }
    const txt = sel.toString();
    const range = sel.getRangeAt(0);
    const container = range.commonAncestorContainer.nodeType === 3 ? range.commonAncestorContainer.parentElement : range.commonAncestorContainer;
    if (container && officeTarget.contains(container)) {
      [...officeTarget.querySelectorAll('span.custom-sized-text, span.custom-font-text, span[data-mobile-highlight], b, i, u, s, strong, em')].forEach(el => {
        if (range.intersectsNode(el)) {
          const p = el.parentNode;
          while (el.firstChild) p.insertBefore(el.firstChild, el);
          p.removeChild(el);
        }
      });
    }
  } else {
    officeTarget.innerHTML = officeTarget.innerText;
    ['fontWeight', 'fontStyle', 'textDecoration', 'color', 'backgroundColor', 'fontSize', 'fontFamily', 'textAlign', 'verticalAlign', 'lineHeight'].forEach(prop => {
      officeTarget.style[prop] = '';
    });
  }
  richAfterEdit();
  syncRibbonActiveStates();
  showToast('फ़ॉर्मेटिंग साफ़ की गई ✓', 'info');
};

window.richVerticalAlign = function (val) {
  const targets = getWordStyleScope() !== 'cell' && getWordCell() ? getWordScopeCells() : [getWordCell() || officeTarget];
  if (!targets[0]) { showToast('पहले किसी सेल पर क्लिक करें', 'warning'); return; }
  wordRecordUndo();
  targets.forEach(cell => cell.style.setProperty('vertical-align', val, 'important'));
  richAfterEdit();
  showToast(`Vertical Align: ${val}`, 'info');
};

window.richToggleWrap = function () {
  const cell = getWordCell() || officeTarget;
  if (!cell) { showToast('पहले किसी सेल या पैराग्राफ पर क्लिक करें', 'warning'); return; }
  wordRecordUndo();
  const cur = window.getComputedStyle(cell).whiteSpace;
  const next = cur === 'nowrap' ? 'normal' : 'nowrap';
  cell.style.whiteSpace = next;
  richAfterEdit();
  showToast(next === 'nowrap' ? 'Text Wrap: OFF (एक लाइन)' : 'Text Wrap: ON', 'info');
};

window.toggleFormatPainter = function (forceLock = false) {
  const btn = document.getElementById('btnFormatPainter');
  const badge = document.getElementById('officePainterBadge');
  if (formatPainterData && !forceLock) {
    formatPainterData = null;
    formatPainterLocked = false;
    btn?.classList.remove('painter-armed');
    badge?.classList.add('hidden');
    showToast('Format Painter बंद', 'info');
    return;
  }
  if (!officeTarget || !document.contains(officeTarget)) {
    showToast('पहले उस टेक्स्ट/सेल पर क्लिक करें जिसका स्टाइल कॉपी करना है', 'warning');
    return;
  }
  let srcNode = officeTarget;
  const sel = window.getSelection();
  if (sel && sel.rangeCount > 0 && richGetTarget(sel.anchorNode)) {
    srcNode = sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : sel.anchorNode;
  }
  const cs = window.getComputedStyle(srcNode);
  const cell = srcNode.closest('td,th');
  formatPainterData = {
    fontFamily: srcNode.style.fontFamily || cs.fontFamily,
    fontSize: srcNode.style.fontSize || cs.fontSize,
    fontWeight: cs.fontWeight,
    fontStyle: cs.fontStyle,
    textDecoration: cs.textDecorationLine,
    color: cs.color,
    backgroundColor: srcNode.style.backgroundColor || (cell ? cell.style.backgroundColor : ''),
    textAlign: cell ? (cell.style.textAlign || window.getComputedStyle(cell).textAlign) : cs.textAlign,
    verticalAlign: cell ? (cell.style.verticalAlign || window.getComputedStyle(cell).verticalAlign) : ''
  };
  formatPainterLocked = !!forceLock;
  btn?.classList.add('painter-armed');
  badge?.classList.remove('hidden');
  showToast('🖌️ स्टाइल कॉपी हो गया! अब लक्ष्य टेक्स्ट या सेल पर टैप करें', 'success');
};

function applyFormatPainterToTarget(targetEl) {
  if (!formatPainterData || !targetEl) return;
  wordRecordUndo();
  const d = formatPainterData;
  const sel = window.getSelection();
  if (sel && !sel.isCollapsed && richGetTarget(sel.anchorNode) === targetEl) {
    const range = sel.getRangeAt(0);
    const span = document.createElement('span');
    span.className = 'custom-font-text custom-sized-text';
    span.style.fontFamily = d.fontFamily;
    span.style.fontSize = d.fontSize;
    span.style.fontWeight = d.fontWeight;
    span.style.fontStyle = d.fontStyle;
    span.style.textDecoration = d.textDecoration;
    span.style.color = d.color;
    if (d.backgroundColor && d.backgroundColor !== 'rgba(0, 0, 0, 0)') span.style.backgroundColor = d.backgroundColor;
    try {
      span.appendChild(range.extractContents());
      range.insertNode(span);
    } catch (_) { }
  } else {
    targetEl.style.fontFamily = d.fontFamily;
    targetEl.style.fontSize = d.fontSize;
    targetEl.style.fontWeight = d.fontWeight;
    targetEl.style.fontStyle = d.fontStyle;
    targetEl.style.textDecoration = d.textDecoration;
    targetEl.style.color = d.color;
    if (d.backgroundColor && d.backgroundColor !== 'rgba(0, 0, 0, 0)') targetEl.style.backgroundColor = d.backgroundColor;
    if (d.textAlign) targetEl.style.setProperty('text-align', d.textAlign, 'important');
    if (d.verticalAlign && targetEl.closest('td,th')) targetEl.style.setProperty('vertical-align', d.verticalAlign, 'important');
  }
  richAfterEdit();
  syncRibbonActiveStates();
  if (!formatPainterLocked) {
    formatPainterData = null;
    document.getElementById('btnFormatPainter')?.classList.remove('painter-armed');
    document.getElementById('officePainterBadge')?.classList.add('hidden');
  }
  showToast('🖌️ फॉर्मेट लागू किया गया!', 'success');
}

window.wordApplyTextCase = function (mode) {
  if (!richFocus()) { showToast('पहले टेक्स्ट चुनें', 'warning'); return; }
  wordRecordUndo();
  richRestoreSelection();
  const sel = window.getSelection();
  const transform = s => {
    if (mode === 'upper') return s.toUpperCase();
    if (mode === 'lower') return s.toLowerCase();
    if (mode === 'title') return s.replace(/\w\S*/g, w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
    if (mode === 'sentence') return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
    return s;
  };
  if (sel && !sel.isCollapsed) {
    const txt = transform(sel.toString());
    try { document.execCommand('insertText', false, txt); } catch (_) { }
  } else {
    officeTarget.innerText = transform(officeTarget.innerText);
  }
  richAfterEdit();
  closeWordPopover();
  showToast('Text case बदला गया', 'info');
};

window.wordInsertSnippet = function (text) {
  if (!richFocus()) { showToast('पहले किसी सेल या पैराग्राफ में कर्सर रखें', 'warning'); return; }
  wordRecordUndo();
  richRestoreSelection();
  try { document.execCommand('insertText', false, text); } catch (_) { officeTarget.innerText += text; }
  richAfterEdit();
};

window.closeWordPopover = function () {
  const p = document.getElementById('wordPopover');
  if (p) p.classList.remove('open');
};

window.openWordPopover = function (e, mode) {
  if (e) { e.preventDefault(); e.stopPropagation(); }
  const pop = document.getElementById('wordPopover');
  if (!pop) return;
  if (pop.classList.contains('open') && pop.dataset.mode === mode) {
    pop.classList.remove('open');
    return;
  }
  pop.dataset.mode = mode;

  const textColors = ['#000000', '#0f172a', '#1d4ed8', '#0284c7', '#15803d', '#b91c1c', '#dc2626', '#b45309', '#7e22ce', '#be185d', '#475569', '#ffffff'];
  const hlColors = ['#ffff00', '#fef08a', '#67e8f9', '#bef264', '#fbcfe8', '#fed7aa', '#e0e7ff', '#dcfce7', '#ffe4e6', '#f1f5f9', '#cbd5e1', 'transparent'];
  const fillColors = ['#ffffff', '#ffff00', '#fef9c3', '#e0f2fe', '#dcfce7', '#fef3c7', '#ffe4e6', '#f3e8ff', '#f1f5f9', '#e2e8f0', '#0f172a', 'transparent'];

  const makeGrid = (colors, fnName) => `
    <div class="word-swatch-grid">
      ${colors.map(c => c === 'transparent'
        ? `<button type="button" class="word-swatch-chip flex items-center justify-center text-xs bg-slate-800 text-rose-300 font-bold" onpointerdown="event.preventDefault()" onclick="${fnName}('transparent'); closeWordPopover();" title="Clear / None">✕</button>`
        : `<button type="button" class="word-swatch-chip" style="background:${c}" onpointerdown="event.preventDefault()" onclick="${fnName}('${c}'); closeWordPopover();" title="${c}"></button>`
      ).join('')}
    </div>`;

  if (mode === 'textColor') {
    pop.innerHTML = `<div class="text-[11px] font-bold text-sky-300">टेक्स्ट का रंग चुनें</div>${makeGrid(textColors, 'wordSetTextColor')}<div class="mt-2 pt-2 border-t border-slate-800 flex items-center justify-between text-[11px]"><span>कस्टम रंग:</span><input type="color" value="${activeTextColor}" onchange="wordSetTextColor(this.value); closeWordPopover();" class="w-10 h-6 bg-slate-900 border border-slate-700 rounded cursor-pointer"></div>`;
  } else if (mode === 'highlight') {
    pop.innerHTML = `<div class="text-[11px] font-bold text-amber-300">टेक्स्ट हाइलाइट रंग</div>${makeGrid(hlColors, 'richApplyTextHighlight')}<div class="mt-2 pt-2 border-t border-slate-800 flex items-center justify-between text-[11px]"><span>कस्टम:</span><input type="color" value="${activeHighlightColor}" onchange="richApplyTextHighlight(this.value); closeWordPopover();" class="w-10 h-6 bg-slate-900 border border-slate-700 rounded cursor-pointer"></div>`;
  } else if (mode === 'cellFill') {
    pop.innerHTML = `<div class="text-[11px] font-bold text-emerald-300">सेल बैकग्राउंड रंग</div>${makeGrid(fillColors, 'richCellFill')}<div class="mt-2 pt-2 border-t border-slate-800 flex items-center justify-between text-[11px]"><span>कस्टम:</span><input type="color" value="${activeCellFillColor}" onchange="richCellFill(this.value); closeWordPopover();" class="w-10 h-6 bg-slate-900 border border-slate-700 rounded cursor-pointer"></div>`;
  } else if (mode === 'cellText') {
    pop.innerHTML = `<div class="text-[11px] font-bold text-sky-300">सेल टेक्स्ट रंग</div>${makeGrid(textColors, 'richCellText')}<div class="mt-2 pt-2 border-t border-slate-800 flex items-center justify-between text-[11px]"><span>कस्टम:</span><input type="color" value="${activeCellTextColor}" onchange="richCellText(this.value); closeWordPopover();" class="w-10 h-6 bg-slate-900 border border-slate-700 rounded cursor-pointer"></div>`;
  } else if (mode === 'border') {
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-sky-300 mb-2">बॉर्डर विकल्प</div>
      <div class="grid grid-cols-2 gap-1.5 text-xs">
        <button type="button" class="office-btn" onclick="wordApplyCellBorder('all', 1, '#000000')">▦ All (1px)</button>
        <button type="button" class="office-btn" onclick="wordApplyCellBorder('all', 2, '#000000')">⬛ Thick (2px)</button>
        <button type="button" class="office-btn" onclick="wordApplyCellBorder('bottom', 2, '#000000')">▁ Bottom Only</button>
        <button type="button" class="office-btn text-rose-300" onclick="wordApplyCellBorder('none', 0, 'transparent')">✕ No Border</button>
      </div>`;
  } else if (mode === 'case') {
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-amber-300 mb-2">Change Case (अक्षर आकार)</div>
      <div class="grid grid-cols-2 gap-1.5 text-xs">
        <button type="button" class="office-btn" onpointerdown="event.preventDefault()" onclick="wordApplyTextCase('upper')">UPPERCASE</button>
        <button type="button" class="office-btn" onpointerdown="event.preventDefault()" onclick="wordApplyTextCase('lower')">lowercase</button>
        <button type="button" class="office-btn" onpointerdown="event.preventDefault()" onclick="wordApplyTextCase('title')">Title Case</button>
        <button type="button" class="office-btn" onpointerdown="event.preventDefault()" onclick="wordApplyTextCase('sentence')">Sentence case</button>
      </div>`;
  } else if (mode === 'link') {
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-sky-300 mb-1.5">Hyperlink जोड़ें</div>
      <input id="popLinkUrl" type="url" value="https://" placeholder="https://example.com" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white mb-2">
      <div class="flex justify-end gap-1.5">
        <button type="button" class="office-btn" onclick="closeWordPopover()">रद्द</button>
        <button type="button" class="office-btn bg-sky-600 text-white" onclick="wordConfirmLink()">जोड़ें</button>
      </div>`;
    setTimeout(() => document.getElementById('popLinkUrl')?.focus(), 20);
  } else if (mode === 'customText') {
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-sky-300 mb-1.5">कस्टम टेक्स्ट डालें</div>
      <input id="popCustomText" type="text" placeholder="यहाँ टेक्स्ट लिखें…" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white mb-2">
      <div class="flex justify-end gap-1.5">
        <button type="button" class="office-btn" onclick="closeWordPopover()">रद्द</button>
        <button type="button" class="office-btn bg-sky-600 text-white" onclick="wordConfirmCustomText()">डालें</button>
      </div>`;
    setTimeout(() => document.getElementById('popCustomText')?.focus(), 20);
  } else if (mode === 'freeTable') {
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-sky-300 mb-1.5">फ्री टेबल डालें (कहीं भी मूव करें)</div>
      <div class="flex items-center gap-2 mb-2 text-xs text-slate-200">
        <label class="flex items-center gap-1">रो: <input id="popFreeTblRows" type="number" min="1" max="15" value="3" class="w-12 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-white"></label>
        <label class="flex items-center gap-1">कॉलम: <input id="popFreeTblCols" type="number" min="1" max="12" value="3" class="w-12 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-white"></label>
      </div>
      <label class="flex items-center gap-1.5 text-[11px] text-slate-300 mb-2">
        <input id="popFreeTblBorder" type="checkbox" checked> बॉर्डर दिखाएँ
      </label>
      <div class="flex justify-end gap-1.5">
        <button type="button" class="office-btn" onclick="closeWordPopover()">रद्द</button>
        <button type="button" class="office-btn bg-sky-600 text-white" onclick="const r=+document.getElementById('popFreeTblRows').value||3,c=+document.getElementById('popFreeTblCols').value||3,b=document.getElementById('popFreeTblBorder').checked;closeWordPopover();if(typeof spawnFreeTable==='function')spawnFreeTable(r,c,b)">डालें</button>
      </div>`;
    setTimeout(() => document.getElementById('popFreeTblRows')?.focus(), 20);
  } else if (mode === 'sejdaLink') {
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-sky-300 mb-1.5">🔗 लिंक एरिया डालें (Web या Page Jump)</div>
      <input id="popSejdaLinkText" type="text" placeholder="लिंक टेक्स्ट (जैसे: यहाँ क्लिक करें)" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white mb-1.5">
      <input id="popSejdaLinkUrl" type="text" value="https://" placeholder="https://... या #page1 / #page2 / #page3" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white mb-2">
      <div class="flex gap-1 mb-2">
        <button type="button" class="office-btn text-[10px]" onclick="document.getElementById('popSejdaLinkUrl').value='#page1'">#Page1</button>
        <button type="button" class="office-btn text-[10px]" onclick="document.getElementById('popSejdaLinkUrl').value='#page2'">#Page2</button>
        <button type="button" class="office-btn text-[10px]" onclick="document.getElementById('popSejdaLinkUrl').value='#page3'">#Page3</button>
      </div>
      <div class="flex justify-end gap-1.5">
        <button type="button" class="office-btn" onclick="closeWordPopover()">रद्द</button>
        <button type="button" class="office-btn bg-sky-600 text-white" onclick="const t=document.getElementById('popSejdaLinkText').value,u=document.getElementById('popSejdaLinkUrl').value;closeWordPopover();sejdaSpawnLinkBox(u,t)">जोड़ें</button>
      </div>`;
    setTimeout(() => document.getElementById('popSejdaLinkText')?.focus(), 20);
  } else if (mode === 'sejdaForms') {
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-emerald-300 mb-2">☑️ Sejda फ़ॉर्म फ़ील्ड जोड़ें</div>
      <div class="grid grid-cols-2 gap-1.5 text-xs mb-2">
        <button type="button" class="office-btn" onclick="closeWordPopover();sejdaAddFormField('text')">▭ Text Field</button>
        <button type="button" class="office-btn" onclick="closeWordPopover();sejdaAddFormField('textarea')">▤ Textarea</button>
        <button type="button" class="office-btn" onclick="closeWordPopover();sejdaAddFormField('checkbox')">☑ Checkbox</button>
        <button type="button" class="office-btn" onclick="closeWordPopover();sejdaAddFormField('radio')">🔘 Radio</button>
        <button type="button" class="office-btn" onclick="closeWordPopover();sejdaAddFormField('check')">✓ Checkmark</button>
        <button type="button" class="office-btn" onclick="closeWordPopover();sejdaAddFormField('cross')">✗ Cross Mark</button>
      </div>
      <div class="border-t border-slate-800 pt-2">
        <input id="popFormOpts" type="text" value="Yes, No, Pending" placeholder="Dropdown विकल्प (comma से)" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-[11px] text-white mb-1.5">
        <button type="button" class="office-btn w-full bg-sky-600/30 text-sky-200" onclick="const o=document.getElementById('popFormOpts').value;closeWordPopover();sejdaAddFormField('dropdown',o)">▾ Dropdown List डालें</button>
      </div>`;
  } else if (mode === 'sejdaShapeStyle') {
    const cur = window.__sejdaShapeStyle || { fill: 'none', opacity: 1 };
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-sky-300 mb-1.5">▭ Shape Fill & Opacity</div>
      <div class="text-[10px] text-slate-400 mb-1">फ़िल रंग (Fill):</div>
      <div class="flex flex-wrap gap-1.5 mb-2">
        ${['none', '#ffffff', '#ffff00', '#bae6fd', '#bbf7d0', '#fecaca', '#fde68a', '#1e3a8a'].map(fc =>
          `<button type="button" class="word-swatch-chip" style="width:22px;height:22px;background:${fc === 'none' ? '#1e293b' : fc}" onclick="sejdaSetShapeFill('${fc}');closeWordPopover()" title="${fc}">${fc === 'none' ? '∅' : ''}</button>`
        ).join('')}
      </div>
      <div class="text-[10px] text-slate-400 mb-1">पारदर्शिता (Opacity): ${Math.round((cur.opacity ?? 1) * 100)}%</div>
      <div class="flex gap-1">
        ${[1, 0.75, 0.5, 0.25].map(op =>
          `<button type="button" class="office-btn flex-1" onclick="sejdaSetShapeOpacity(${op});closeWordPopover()">${Math.round(op * 100)}%</button>`
        ).join('')}
      </div>`;
  } else if (mode === 'docxStyles') {
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-sky-300 mb-2">📝 DOCX Paragraph & Heading Styles</div>
      <div class="grid grid-cols-2 gap-1.5 text-xs">
        <button type="button" class="office-btn" onpointerdown="event.preventDefault()" onclick="docxApplyStylePreset('normal');closeWordPopover()">Normal</button>
        <button type="button" class="office-btn font-bold" onpointerdown="event.preventDefault()" onclick="docxApplyStylePreset('title');closeWordPopover()">Title</button>
        <button type="button" class="office-btn italic" onpointerdown="event.preventDefault()" onclick="docxApplyStylePreset('subtitle');closeWordPopover()">Subtitle</button>
        <button type="button" class="office-btn text-sky-300 font-bold" onpointerdown="event.preventDefault()" onclick="docxApplyStylePreset('h1');closeWordPopover()">Heading 1</button>
        <button type="button" class="office-btn text-sky-200 font-semibold" onpointerdown="event.preventDefault()" onclick="docxApplyStylePreset('h2');closeWordPopover()">Heading 2</button>
        <button type="button" class="office-btn font-semibold" onpointerdown="event.preventDefault()" onclick="docxApplyStylePreset('h3');closeWordPopover()">Heading 3</button>
        <button type="button" class="office-btn italic text-slate-300" onpointerdown="event.preventDefault()" onclick="docxApplyStylePreset('quote');closeWordPopover()">Quote</button>
        <button type="button" class="office-btn font-extrabold" onpointerdown="event.preventDefault()" onclick="docxApplyStylePreset('strong');closeWordPopover()">Strong</button>
      </div>`;
  } else if (mode === 'docxPageSetup') {
    const l = window.__pmsDocxState?.layout || {};
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-sky-300 mb-2">📐 DOCX Page Setup</div>
      <label class="block text-[10px] text-slate-400 mb-1">Paper Size:</label>
      <select id="popDocxPaper" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white mb-2">
        <option value="A4" ${l.paper === 'A4' ? 'selected' : ''}>A4 Landscape (297×210 mm)</option>
        <option value="Letter" ${l.paper === 'Letter' ? 'selected' : ''}>Letter Landscape (279×216 mm)</option>
        <option value="Legal" ${l.paper === 'Legal' ? 'selected' : ''}>Legal Landscape (356×216 mm)</option>
      </select>
      <label class="block text-[10px] text-slate-400 mb-1">Margins:</label>
      <select id="popDocxMargins" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white mb-2">
        <option value="normal" ${l.margins === 'normal' ? 'selected' : ''}>Normal</option>
        <option value="narrow" ${l.margins === 'narrow' ? 'selected' : ''}>Narrow (कम मार्जिन)</option>
        <option value="moderate" ${l.margins === 'moderate' ? 'selected' : ''}>Moderate</option>
        <option value="wide" ${l.margins === 'wide' ? 'selected' : ''}>Wide (चौड़ा मार्जिन)</option>
      </select>
      <div class="flex items-center justify-between mb-2 text-xs">
        <span class="text-slate-300">Page Color:</span>
        <input id="popDocxBg" type="color" value="${l.bgColor || '#ffffff'}" class="w-10 h-6 bg-slate-950 border border-slate-700 rounded cursor-pointer">
      </div>
      <div class="flex justify-end gap-1.5">
        <button type="button" class="office-btn" onclick="closeWordPopover()">रद्द</button>
        <button type="button" class="office-btn bg-sky-600 text-white" onclick="const p=document.getElementById('popDocxPaper').value,m=document.getElementById('popDocxMargins').value,b=document.getElementById('popDocxBg').value;closeWordPopover();docxApplyPageSetup(p,m,b)">लागू करें</button>
      </div>`;
  } else if (mode === 'docxWatermark') {
    const cur = window.__pmsDocxState?.layout?.watermark || '';
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-sky-300 mb-1.5">💧 वॉटरमार्क (Watermark)</div>
      <input id="popDocxWm" type="text" value="${cur}" placeholder="जैसे: PMS RAEBARELI या DRAFT" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white mb-2">
      <div class="flex gap-1 mb-2">
        <button type="button" class="office-btn text-[10px]" onclick="document.getElementById('popDocxWm').value='PMS RAEBARELI'">PMS</button>
        <button type="button" class="office-btn text-[10px]" onclick="document.getElementById('popDocxWm').value='CONFIDENTIAL'">CONFIDENTIAL</button>
        <button type="button" class="office-btn text-[10px]" onclick="document.getElementById('popDocxWm').value='DRAFT'">DRAFT</button>
      </div>
      <div class="flex justify-end gap-1.5">
        <button type="button" class="office-btn text-rose-300" onclick="closeWordPopover();docxApplyWatermark('')">हटाएँ</button>
        <button type="button" class="office-btn bg-sky-600 text-white" onclick="const v=document.getElementById('popDocxWm').value;closeWordPopover();docxApplyWatermark(v)">लगाएँ</button>
      </div>`;
  } else if (mode === 'docxHeaderFooter') {
    const l = window.__pmsDocxState?.layout || {};
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-sky-300 mb-1.5">📄 Header / Footer & Page No.</div>
      <input id="popDocxHdr" type="text" value="${l.customHeader || ''}" placeholder="कस्टम Header टेक्स्ट…" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white mb-1.5">
      <input id="popDocxFtr" type="text" value="${l.customFooter || ''}" placeholder="कस्टम Footer टेक्स्ट…" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white mb-1.5">
      <label class="flex items-center gap-1.5 text-xs text-slate-300 mb-2">
        <input id="popDocxPgNum" type="checkbox" ${l.showPageNums ? 'checked' : ''}> पेज नंबर दिखाएँ (Page X of Y)
      </label>
      <div class="flex justify-end gap-1.5">
        <button type="button" class="office-btn" onclick="closeWordPopover()">रद्द</button>
        <button type="button" class="office-btn bg-sky-600 text-white" onclick="const h=document.getElementById('popDocxHdr').value,f=document.getElementById('popDocxFtr').value,n=document.getElementById('popDocxPgNum').checked;closeWordPopover();docxApplyHeaderFooter(h,f,n)">सेव</button>
      </div>`;
  } else if (mode === 'docxBookmark') {
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-amber-300 mb-1.5">🔖 Bookmark जोड़ें</div>
      <input id="popDocxBm" type="text" placeholder="Bookmark नाम (जैसे: Total_Expense)" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white mb-2">
      <div class="flex justify-end gap-1.5">
        <button type="button" class="office-btn" onclick="closeWordPopover()">रद्द</button>
        <button type="button" class="office-btn bg-sky-600 text-white" onclick="const v=document.getElementById('popDocxBm').value;closeWordPopover();docxInsertBookmark(v)">जोड़ें</button>
      </div>`;
    setTimeout(() => document.getElementById('popDocxBm')?.focus(), 20);
  } else if (mode === 'docxFootnote') {
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-sky-300 mb-1.5">¹ Footnote जोड़ें</div>
      <input id="popDocxFn" type="text" placeholder="फ़ुटनोट विवरण लिखें…" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white mb-2">
      <div class="flex justify-end gap-1.5">
        <button type="button" class="office-btn" onclick="closeWordPopover()">रद्द</button>
        <button type="button" class="office-btn bg-sky-600 text-white" onclick="const v=document.getElementById('popDocxFn').value;closeWordPopover();docxInsertFootnote(v)">जोड़ें</button>
      </div>`;
    setTimeout(() => document.getElementById('popDocxFn')?.focus(), 20);
  } else if (mode === 'docxComment') {
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-sky-300 mb-1.5">💬 नई टिप्पणी (Comment) जोड़ें</div>
      <textarea id="popDocxCmt" rows="3" placeholder="चयनित सेल या टेक्स्ट पर टिप्पणी लिखें…" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white mb-2"></textarea>
      <div class="flex justify-end gap-1.5">
        <button type="button" class="office-btn" onclick="closeWordPopover()">रद्द</button>
        <button type="button" class="office-btn bg-sky-600 text-white" onclick="const v=document.getElementById('popDocxCmt').value;closeWordPopover();docxAddComment(v)">जोड़ें</button>
      </div>`;
    setTimeout(() => document.getElementById('popDocxCmt')?.focus(), 20);
  } else if (mode === 'docxProtect') {
    const curMode = window.__pmsDocxState?.protection || 'none';
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-rose-300 mb-1.5">🔒 Document Protection (सुरक्षा)</div>
      <input id="popDocxPass" type="password" placeholder="वैकल्पिक पासकोड (Optional)" class="w-full bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-white mb-2">
      <div class="flex flex-col gap-1.5 text-xs">
        <button type="button" class="office-btn ${curMode === 'none' ? 'is-active' : ''}" onclick="const p=document.getElementById('popDocxPass').value;if(docxSetProtectionMode('none',p))closeWordPopover()">🔓 Unrestricted (सामान्य एडिट)</button>
        <button type="button" class="office-btn ${curMode === 'revisions' ? 'is-active' : ''}" onclick="const p=document.getElementById('popDocxPass').value;docxSetProtectionMode('revisions',p);closeWordPopover()">📝 Revisions Only (Track On)</button>
        <button type="button" class="office-btn ${curMode === 'readonly' ? 'is-active' : ''} text-rose-300" onclick="const p=document.getElementById('popDocxPass').value;docxSetProtectionMode('readonly',p);closeWordPopover()">🔒 Read-Only (संपादन बंद)</button>
      </div>`;
  } else if (mode === 'docxInsertTable') {
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-emerald-300 mb-1.5">▦ Inline / Free टेबल डालें</div>
      <div class="flex items-center gap-2 mb-2 text-xs text-slate-200">
        <label class="flex items-center gap-1">रो: <input id="popDocxTR" type="number" min="1" max="12" value="3" class="w-12 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-white"></label>
        <label class="flex items-center gap-1">कॉलम: <input id="popDocxTC" type="number" min="1" max="10" value="3" class="w-12 bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-white"></label>
      </div>
      <div class="flex justify-end gap-1.5">
        <button type="button" class="office-btn" onclick="closeWordPopover()">रद्द</button>
        <button type="button" class="office-btn bg-sky-600 text-white" onclick="const r=+document.getElementById('popDocxTR').value||3,c=+document.getElementById('popDocxTC').value||3;closeWordPopover();docxInsertInlineTable(r,c)">डालें</button>
      </div>`;
  } else if (mode === 'docxNewCanvas') {
    const drafts = typeof window.pmsGetAutoDrafts === 'function' ? window.pmsGetAutoDrafts() : [];
    const draftsHtml = drafts.length ? `
      <div class="border-t border-slate-700/60 my-1"></div>
      <div class="text-[10px] font-bold text-amber-300 px-1">💾 Auto-Saved Drafts (${drafts.length})</div>
      ${drafts.slice(0, 3).map((d, i) => `
        <button type="button" class="office-btn justify-between px-2 text-amber-200 hover:text-white" onclick="closeWordPopover();pmsRestoreAutoDraft(${i})">
          <span class="truncate max-w-[165px]">↺ ${d.label || 'Auto Draft'}</span>
          <span class="text-[9px] opacity-75 ml-1">${d.savedTimeLabel || ''}</span>
        </button>
      `).join('')}
    ` : '';
    pop.innerHTML = `
      <div class="text-[11px] font-bold text-sky-300 mb-2">📄 Pure Blank Canvas & Pages</div>
      <div class="text-[10px] text-emerald-300/90 mb-1.5 px-0.5">नया खाली कैनवास खोलने से पहले वर्तमान कार्य Auto-Draft में सेव होगा</div>
      <div class="flex flex-col gap-1.5 text-xs">
        <button type="button" class="office-btn justify-start px-2.5 font-bold" onclick="closeWordPopover();docxStartEmptyCanvas('portrait')">📄 Pure Blank Portrait (210 × 297 mm)</button>
        <button type="button" class="office-btn justify-start px-2.5 font-bold" onclick="closeWordPopover();docxStartEmptyCanvas('landscape')">🖼️ Pure Blank Landscape (297 × 210 mm)</button>
        <button type="button" class="office-btn justify-start px-2.5 text-emerald-300 font-bold" onclick="closeWordPopover();docxAddBlankPage()">➕ नया पेज जोड़ें (+ Add Page)</button>
        ${document.querySelector('.a4-landscape-page[data-sejda-extra="1"]') ? `<button type="button" class="office-btn justify-start px-2.5 text-rose-300 font-bold" onclick="closeWordPopover();docxRemoveActiveOrLastExtraPage()">🗑️ अतिरिक्त पेज हटाएँ (− Remove Page)</button>` : ''}
        <div class="border-t border-slate-700/50 my-0.5"></div>
        <button type="button" class="office-btn justify-start px-2.5 text-sky-300" onclick="closeWordPopover();docxStartEmptyCanvas('portrait', null, null, { includeLetterhead: true })">🏫 School Letterhead सहित Blank (Portrait)</button>
        ${document.body.classList.contains('docx-blank-mode') ? `<button type="button" class="office-btn justify-start px-2.5 text-sky-200" onclick="closeWordPopover();docxTogglePageLetterhead()">🏫 वर्तमान पेज पर Letterhead टॉगल करें</button>` : ''}
        ${draftsHtml}
        <div class="border-t border-slate-700/50 my-0.5"></div>
        <button type="button" class="office-btn justify-start px-2.5 text-emerald-400" onclick="closeWordPopover();docxRestoreReportTemplate()">↺ मासिक रिपोर्ट टेम्पलेट पर लौटें</button>
      </div>`;
  }

  window.__wordPopoverOpenedAt = Date.now();
  pop.classList.add('open');
  const btnRect = e.currentTarget.getBoundingClientRect();
  const popRect = pop.getBoundingClientRect();
  const left = Math.max(8, Math.min(window.innerWidth - (popRect.width || 240) - 8, btnRect.left));
  const top = Math.min(window.innerHeight - (popRect.height || 180) - 8, btnRect.bottom + 6);
  pop.style.left = left + 'px';
  pop.style.top = top + 'px';
};

window.wordSetTextColor = function (c) { richColor('foreColor', c); };

window.wordApplyCellBorder = function (preset, width, color) {
  const cell = getWordCell();
  if (!cell) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  wordRecordUndo();
  if (preset === 'none') {
    cell.style.setProperty('border', 'none', 'important');
  } else if (preset === 'bottom') {
    cell.style.setProperty('border', 'none', 'important');
    cell.style.setProperty('border-bottom', `${width}px solid ${color}`, 'important');
  } else {
    cell.style.setProperty('border', `${width}px solid ${color}`, 'important');
  }
  richAfterEdit();
  closeWordPopover();
  showToast('बॉर्डर स्टाइल अपडेट हुआ', 'info');
};

window.wordConfirmLink = function () {
  const url = document.getElementById('popLinkUrl')?.value?.trim();
  closeWordPopover();
  if (!url || !richFocus()) return;
  wordRecordUndo();
  richRestoreSelection();
  document.execCommand('createLink', false, url);
  richAfterEdit();
};

window.wordConfirmCustomText = function () {
  const t = document.getElementById('popCustomText')?.value;
  closeWordPopover();
  if (!t || !richFocus()) return;
  wordRecordUndo();
  richRestoreSelection();
  document.execCommand('insertText', false, t);
  richAfterEdit();
};

/* ================= FIND & REPLACE ENGINE ================= */
window.wordFindSearch = function (query) {
  document.querySelectorAll('.word-find-focus').forEach(x => x.classList.remove('word-find-focus'));
  wordFindMatches = [];
  wordFindIdx = -1;
  const q = String(query || '').trim().toLowerCase();
  const countEl = document.getElementById('wordFindCount');
  if (!q) { if (countEl) countEl.textContent = '0/0'; return; }
  const nodes = [...document.querySelectorAll('.a4-landscape-page [contenteditable="true"]')];
  wordFindMatches = nodes.filter(el => (el.innerText || '').toLowerCase().includes(q));
  if (countEl) countEl.textContent = wordFindMatches.length ? `1/${wordFindMatches.length}` : '0/0';
  if (wordFindMatches.length) wordFindJump(0);
};

function wordFindJump(idx) {
  document.querySelectorAll('.word-find-focus').forEach(x => x.classList.remove('word-find-focus'));
  if (!wordFindMatches.length) return;
  wordFindIdx = (idx + wordFindMatches.length) % wordFindMatches.length;
  const el = wordFindMatches[wordFindIdx];
  el.classList.add('word-find-focus');
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const countEl = document.getElementById('wordFindCount');
  if (countEl) countEl.textContent = `${wordFindIdx + 1}/${wordFindMatches.length}`;
}

window.wordFindStep = function (delta) {
  if (!wordFindMatches.length) {
    const q = document.getElementById('wordFindInput')?.value;
    if (q) wordFindSearch(q);
    return;
  }
  wordFindJump(wordFindIdx + delta);
};

window.wordReplaceCurrent = function () {
  const q = document.getElementById('wordFindInput')?.value || '';
  const rep = document.getElementById('wordReplaceInput')?.value ?? '';
  if (!q) { showToast('खोजने के लिए शब्द लिखें', 'warning'); return; }
  if (!wordFindMatches.length) wordFindSearch(q);
  if (!wordFindMatches.length) { showToast('कोई मिलान नहीं मिला', 'warning'); return; }
  const el = wordFindMatches[Math.max(0, wordFindIdx)];
  wordRecordUndo();
  const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  el.innerText = el.innerText.replace(re, rep);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  richAfterEdit();
  wordFindSearch(q);
  showToast('1 स्थान पर शब्द बदला गया', 'success');
};

window.wordReplaceAll = function () {
  const q = document.getElementById('wordFindInput')?.value || '';
  const rep = document.getElementById('wordReplaceInput')?.value ?? '';
  if (!q) { showToast('खोजने के लिए शब्द लिखें', 'warning'); return; }
  wordFindSearch(q);
  if (!wordFindMatches.length) { showToast('कोई मिलान नहीं मिला', 'warning'); return; }
  wordRecordUndo();
  const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  let count = 0;
  wordFindMatches.forEach(el => {
    const matches = el.innerText.match(re);
    if (matches) count += matches.length;
    el.innerText = el.innerText.replace(re, rep);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  richAfterEdit();
  wordFindSearch(q);
  showToast(`कुल ${count} स्थानों पर शब्द बदला गया ✓`, 'success');
};

window.wordFindClear = function () {
  const fi = document.getElementById('wordFindInput');
  const ri = document.getElementById('wordReplaceInput');
  if (fi) fi.value = '';
  if (ri) ri.value = '';
  wordFindSearch('');
};

function richLineHeight(v) {
  if (!richFocus()) return;
  wordRecordUndo(); richRestoreSelection();
  let n = getSelection()?.anchorNode?.parentElement?.closest('p,h1,h2,h3,div,td,th') || officeTarget;
  if (!officeTarget.contains(n)) n = officeTarget;
  n.style.setProperty('line-height', v, 'important');
  richAfterEdit();
}
function getCleanRichHtml(el) {
  if (!el.querySelector('.table-col-resizer, .table-row-resizer, .v4-row-grip')) return el.innerHTML;
  const clone = el.cloneNode(true);
  clone.querySelectorAll('.table-col-resizer, .table-row-resizer, .v4-row-grip').forEach(n => n.remove());
  return clone.innerHTML;
}
function richSaveStyles() {
  const map = {};
  document.querySelectorAll('.a4-landscape-page [contenteditable="true"]').forEach(el => {
    const id = el.dataset.richId || el.id;
    if (id) {
      map[id] = {
        html: getCleanRichHtml(el),
        text: el.innerText,
        styleCss: el.style.cssText || ''
      };
    }
  });
  localStorage.setItem(RICH_STYLE_KEY, JSON.stringify(map));
}
function richRestoreStyles() {
  let map = {};
  try { map = JSON.parse(localStorage.getItem(RICH_STYLE_KEY) || '{}'); } catch (e) { return; }
  document.querySelectorAll('.a4-landscape-page [contenteditable="true"]').forEach(el => {
    const saved = map[el.dataset.richId || el.id];
    if (!saved) return;
    const hasBoundInput = el.hasAttribute('oninput') || el.classList.contains('num-cell-input') || el.hasAttribute('data-field');
    if (saved.html && (!hasBoundInput || richNorm(saved.text) === richNorm(el.innerText))) {
      const handles = [...el.querySelectorAll(':scope > .table-col-resizer, :scope > .table-row-resizer, :scope > .v4-row-grip')];
      if (saved.html !== getCleanRichHtml(el)) {
        el.innerHTML = saved.html;
        handles.forEach(h => el.appendChild(h));
      }
    }
    if (saved.styleCss) {
      el.style.cssText = saved.styleCss;
      if ((el.tagName === 'TD' || el.tagName === 'TH') && el.querySelector('.table-col-resizer, .table-row-resizer, .v4-row-grip')) {
        el.style.position = 'relative';
      }
    }
  });
}
function richAfterEdit() { richSaveStyles(); window.__pmsFreeSaveOnly?.(); if (typeof uxMarkDirty === 'function') uxMarkDirty() }
function richCell() { return getWordCell() }
function richCellFill(c) {
  const scopeCells = getWordScopeCells();
  if (!scopeCells.length) { showToast('पहले table cell पर click करें', 'warning'); return; }
  wordRecordUndo();
  scopeCells.forEach(cell => cell.style.setProperty('background-color', c === 'transparent' ? '' : c, 'important'));
  activeCellFillColor = c;
  const b = document.getElementById('swatchBarCellFill');
  if (b && c !== 'transparent') b.style.background = c;
  richAfterEdit();
}
function richCellText(c) {
  const scopeCells = getWordScopeCells();
  if (!scopeCells.length) { showToast('पहले table cell पर click करें', 'warning'); return; }
  wordRecordUndo();
  scopeCells.forEach(cell => cell.style.setProperty('color', c, 'important'));
  activeCellTextColor = c;
  const b = document.getElementById('swatchBarCellText');
  if (b) b.style.background = c;
  richAfterEdit();
}
function richBorder() {
  const scopeCells = getWordScopeCells();
  if (!scopeCells.length) { showToast('पहले table cell पर click करें', 'warning'); return; }
  wordRecordUndo();
  const w = document.getElementById('officeBorderWidth')?.value || 1;
  const c = document.getElementById('officeBorderColor')?.value || '#000000';
  scopeCells.forEach(cell => cell.style.setProperty('border', `${w}px solid ${c}`, 'important'));
  richAfterEdit();
}
function richClearCell() {
  const scopeCells = getWordScopeCells();
  if (!scopeCells.length) { showToast('पहले table cell पर click करें', 'warning'); return; }
  wordRecordUndo();
  scopeCells.forEach(cell => {
    cell.style.backgroundColor = '';
    cell.style.color = '';
    cell.style.border = '1px solid #000';
    cell.style.borderColor = '#000';
    cell.style.fontWeight = '';
    cell.style.fontStyle = '';
    cell.style.textDecoration = '';
    cell.style.fontFamily = '';
    cell.style.textAlign = '';
    cell.style.verticalAlign = '';
  });
  richAfterEdit();
  showToast('सेल स्टाइल साफ़ किया गया', 'info');
}
function richLink() { openWordPopover({ preventDefault(){}, stopPropagation(){}, currentTarget: document.getElementById('officeInsertLink') || document.body }, 'link'); }
function richInsertText() { openWordPopover({ preventDefault(){}, stopPropagation(){}, currentTarget: document.getElementById('officeInsertText') || document.body }, 'customText'); }
function richInsertDate() { if (!richFocus()) { showToast('पहले टेक्स्ट/सेल चुनें', 'warning'); return } wordRecordUndo(); richRestoreSelection(); document.execCommand('insertText', false, new Date().toLocaleDateString('en-GB')); richAfterEdit() }
async function richPastePlain() { try { const t = await navigator.clipboard.readText(); if (!richFocus()) { showToast('पहले टेक्स्ट/सेल चुनें', 'warning'); return } wordRecordUndo(); richRestoreSelection(); document.execCommand('insertText', false, t); richAfterEdit() } catch (e) { showToast('Clipboard permission नहीं मिली — कीबोर्ड से Paste करें', 'warning') } }


window.captureWordSnapshot = captureWordSnapshot;
window.richSaveStyles = richSaveStyles;
window.richRestoreStyles = richRestoreStyles;
window.richEnsureEditable = richEnsureEditable;
window.richAfterEdit = richAfterEdit;
window.syncRibbonActiveStates = syncRibbonActiveStates;
window.getWordCell = getWordCell;
window.getWordTable = getWordTable;
window.updateWordContextFooter = updateWordContextFooter;
window.getWordScopeCells = getWordScopeCells;
window.getWordStyleScope = getWordStyleScope;
window.officeTarget = null;
