// PMS Monthly Report - Data Model, Defaults, Math & Render Engine

let currentZoomScale = 1.0;

// Default Class Matrix for Nursery to 8th (Police vs Other)
const DEFAULT_CLASS_MATRIX = [
  { id: 'Nur', label: 'Nur.', p: 0, o: 0, pStr: '-', oStr: '-' },
  { id: 'KG1', label: 'KG-1', p: 12, o: 21, pStr: '12', oStr: '21' },
  { id: 'KG2', label: 'KG-2', p: 4, o: 13, pStr: '04', oStr: '13' },
  { id: 'C1', label: '1', p: 5, o: 10, pStr: '05', oStr: '10' },
  { id: 'C2', label: '2', p: 4, o: 1, pStr: '04', oStr: '01' },
  { id: 'C3', label: '3', p: 2, o: 8, pStr: '02', oStr: '08' },
  { id: 'C4', label: '4', p: 3, o: 4, pStr: '03', oStr: '04' },
  { id: 'C5', label: '5', p: 0, o: 3, pStr: '00', oStr: '03' },
  { id: 'C6', label: '6', p: 0, o: 3, pStr: '00', oStr: '03' },
  { id: 'C7', label: '7', p: 0, o: 0, pStr: '00', oStr: '00' },
  { id: 'C8', label: '8', p: 0, o: 0, pStr: '00', oStr: '00' },
];

// Default Sample Report for July 2026 matching screenshots exactly
const DEFAULT_REPORT_JULY_2026 = {
  id: "report_july_2026",
  letterDate: "06-08-2026",
  month: "जुलाई",
  year: 2026,
  periodFrom: "01.07.2026",
  periodTo: "31.07.2026",
  refLetter: "पीएसी-तीन-556(पीएमएस-स0)/2025/437 दिनाँक: 13.03.2026",
  recipient: "सचिव, उ०प्र० पुलिस शिक्षा समिति/\nपुलिस महानिरीक्षक, पीएसी मुख्यालय\nउत्तर प्रदेश , लखनऊ।",
  signatory: "प्रभारी प्रधानाचार्या",
  schoolName: "कार्यालय पुलिस मॉडर्न स्कूल, रायबरेली",
  estYear: "1996",
  classRange: "प्ले ग्रुप से कक्षा 8 तक",
  totalStudents: 93,
  principalCount: "01",
  vicePrincipalCount: "00",
  teacherRequired: 7,
  teacherAvailable: 6,
  teacherVacant: "01",
  clerkCount: ".....",
  supportStaffCount: "01",
  prevSavings: "10,52,131.45",
  monthIncome: "172,488.00",
  salaryExpense: "23,800.00",
  stationaryExp: "2,930.00",
  libraryExp: "4,100.00",
  compPrintExp: "350.00",
  buildingMaintExp: "44,530.00",
  contingencyExp: "9,114.00",
  otherMicroExp: "12,216.00",
  totalExpenses: "97,040.00",
  col22Savings: "........",
  col23TotalSavings: "1,052,131.45",
  ownBuilding: "विद्यालय का अपना भवन नहीं है।",
  affiliationBoard: "बी०एस०ए० रायबरेली।",
  computerCount: "19",
  libraryBookCount: "00",
  extraCurricular: "01.04.2026 से कक्षा-के०जी०-1 से 06 तक कक्षाएं ऑफ लाइन संचालित हो रही हैं।",
  academicAchievement: "01.04.2026 से कक्षा-के०जी०-1 से 06 तक कक्षाएं ऑफ लाइन संचालित हो रही हैं।",
  sportsAchievement: ".......",
  teacherEfforts: "..........",
  teacherSurplus: "00",
  infraDev: "-----",
  surpriseInspection: "11.07.2026\nश्री अजय कुमार यादव\nसहायक सेनानायक\n25वीं वाहिनी पीएसी\nरायबरेली।",
  monthlyMeeting: ".............",
  quarterlyMeeting: ".............",
  auditStatus: "YES",
  auditDate: "05.08.2025",
  epfStatus: "NO",
  esiStatus: "NO",
  classMatrix: JSON.parse(JSON.stringify(DEFAULT_CLASS_MATRIX)),
  updatedAt: new Date().toISOString()
};

// Current State
window.currentReport = JSON.parse(JSON.stringify(DEFAULT_REPORT_JULY_2026));
window.savedReportsCache = [];
window.autoCalculationsEnabled = true;
window.pendingTriggerPrintAfterSave = false;
let pendingTriggerPrintAfterSave = false;


window.DEFAULT_CLASS_MATRIX = DEFAULT_CLASS_MATRIX;
window.DEFAULT_REPORT_JULY_2026 = DEFAULT_REPORT_JULY_2026;

// ================= TOAST NOTIFICATION UTILITY =================
window.showToast = function (message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  const colors = {
    success: 'bg-emerald-900/90 border-emerald-500/50 text-emerald-100',
    warning: 'bg-amber-900/90 border-amber-500/50 text-amber-100',
    error: 'bg-rose-900/90 border-rose-500/50 text-rose-100',
    info: 'bg-slate-900/95 border-sky-500/50 text-slate-100'
  };

  toast.className = `flex items-center gap-2.5 px-4 py-2 rounded-xl border shadow-2xl backdrop-blur-md text-xs font-medium transition transform duration-300 translate-y-2 opacity-0 ${colors[type] || colors.info}`;
  toast.innerHTML = `<span>${message}</span>`;
  container.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.remove('translate-y-2', 'opacity-0');
  });

  setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-x-4');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
};

// ================= PAGE VIEW SWITCHER =================
window.setPageViewMode = function (mode) {
  document.body.classList.remove('page-view-mode-all', 'page-view-mode-p1', 'page-view-mode-p2', 'page-view-mode-p3');
  document.body.classList.add(`page-view-mode-${mode}`);

  const btns = {
    all: document.getElementById('btnViewAll'),
    p1: document.getElementById('btnViewP1'),
    p2: document.getElementById('btnViewP2'),
    p3: document.getElementById('btnViewP3'),
  };

  Object.keys(btns).forEach(k => {
    if (!btns[k]) return;
    btns[k].className = k === mode ? 'toolbar-nav-btn active' : 'toolbar-nav-btn';
  });

  // Smooth scroll to targeted page if single page mode
  if (mode === 'p1') {
    document.getElementById('page1')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (mode === 'p2') {
    document.getElementById('page2')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (mode === 'p3') {
    document.getElementById('page3')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
};

// ================= VIEW LAYOUT MODE (FULL DOCUMENT WORKSPACE) =================
window.setViewLayoutMode = function (mode) {
  const preview = document.getElementById('previewSection');
  if (preview) {
    preview.className = 'preview-col w-full flex flex-col items-center';
  }
};

window.toggleViewLayoutMode = function () {
  window.setViewLayoutMode('full');
};

// ================= OFFICE FORMATTING RIBBON TOGGLE =================
window.updateRibbonStickyOffsets = function () {
  const appHdr = document.getElementById('appHeader');
  const kpiBar = document.getElementById('kpiStatsBar');
  const isMobile = window.innerWidth < 768;
  const hdrH = appHdr ? appHdr.getBoundingClientRect().height : 56;
  const kpiH = (!isMobile && kpiBar) ? kpiBar.getBoundingClientRect().height : 0;
  document.documentElement.style.setProperty('--pms-ribbon-top', Math.round(hdrH + kpiH + 2) + 'px');
};

window.toggleOfficeRibbon = function (force) {
  const wrap = document.getElementById('officeRibbonWrap');
  const btn = document.getElementById('btnHeaderRibbonToggle');
  const uxBtn = document.getElementById('uxBtnToggleRibbon');
  const mDockBtn = document.getElementById('btnMobileDockRibbon');
  if (!wrap) return;
  const isCurrentlyHidden = wrap.classList.contains('hidden');
  const shouldShow = force !== undefined ? force : isCurrentlyHidden;
  wrap.classList.toggle('hidden', !shouldShow);
  document.body.classList.toggle('word-ribbon-open', shouldShow);
  window.updateRibbonStickyOffsets();
  if (mDockBtn) mDockBtn.classList.toggle('save', shouldShow);

  const activeClasses = ['bg-indigo-600', 'text-white', 'border-indigo-500'];
  const defaultClasses = ['bg-slate-800', 'text-slate-200', 'border-slate-700/70'];

  [btn, uxBtn].forEach(b => {
    if (!b) return;
    if (shouldShow) {
      b.classList.remove(...defaultClasses);
      b.classList.add(...activeClasses);
    } else {
      b.classList.remove(...activeClasses);
      b.classList.add(...defaultClasses);
    }
  });
  localStorage.setItem('pms_monthly_ribbon_open', shouldShow ? '1' : '0');
  if (shouldShow) {
    showToast("वर्ड फॉर्मेटिंग रिबन सक्रिय", 'info');
  } else if (typeof closeWordPopover === 'function') {
    closeWordPopover();
  }
};

// ================= YELLOW HIGHLIGHT TOGGLE =================
window.toggleYellowHighlights = function () {
  document.body.classList.toggle('hide-highlights');
  const isHidden = document.body.classList.contains('hide-highlights');
  localStorage.setItem('pms_monthly_hide_highlights', isHidden ? 'true' : 'false');
  showToast(`पीला हाइलाइट: ${isHidden ? 'छिपाया गया' : 'दिखाया गया'}`, 'info');
};

// ================= FONT SCALING & ZOOM =================
window.currentDocScale = parseFloat(localStorage.getItem('pms_monthly_doc_font_scale')) || 1.0;
window.changeDocFontScale = function (delta) {
  window.currentDocScale = Math.max(0.85, Math.min(1.30, Math.round(((window.currentDocScale || 1.0) + delta) * 100) / 100));
  applyDocFontScale();
};

function applyDocFontScale() {
  const p1 = document.getElementById('page1');
  const p2 = document.getElementById('page2');
  const p3 = document.getElementById('page3');
  const label = document.getElementById('fontScaleLabel');
  [p1, p2, p3].forEach(el => {
    if (el) el.style.setProperty('--doc-scale', window.currentDocScale);
  });
  if (label) label.innerText = `${Math.round(window.currentDocScale * 100)}%`;
  localStorage.setItem('pms_monthly_doc_font_scale', window.currentDocScale);
}

window.changeZoom = function (delta) {
  currentZoomScale = Math.max(0.25, Math.min(1.5, Math.round((currentZoomScale + delta) * 100) / 100));
  applyZoom();
};

window.resetZoom = function () {
  currentZoomScale = 1.0;
  applyZoom();
};

window.setZoomScale = function (z) {
  const num = parseFloat(z);
  if (!Number.isFinite(num)) return;
  currentZoomScale = Math.max(0.25, Math.min(1.5, Math.round(num * 100) / 100));
  applyZoom();
};

window.fitDocumentWidth = function (silent = false) {
  const wrapper = document.getElementById('reportDocumentWrapper');
  if (!wrapper) return;
  const pad = window.innerWidth < 768 ? 14 : 40;
  const availableW = Math.max(220, wrapper.clientWidth - pad);
  const pageW = 297 * 3.7795; // 297mm ≈ 1122.5px
  if (availableW > 180 && pageW > 0) {
    currentZoomScale = Math.max(0.25, Math.min(1.2, Math.floor((availableW / pageW) * 100) / 100));
    applyZoom();
    if (!silent) showToast(`स्क्रीन फिट ज़ूम: ${Math.round(currentZoomScale * 100)}%`, 'info');
  }
};

window.mobileQuickZoomToggle = function () {
  const isMobile = window.innerWidth < 768;
  const fitThreshold = isMobile ? 0.55 : 0.85;
  if (currentZoomScale < fitThreshold) {
    currentZoomScale = isMobile ? 0.8 : 1.0;
    applyZoom();
    showToast(`एडिट ज़ूम: ${Math.round(currentZoomScale * 100)}%`, 'info');
  } else {
    window.fitDocumentWidth(false);
  }
};

window.toggleMobileToolsDrawer = function (force) {
  const next = force !== undefined ? !!force : !document.body.classList.contains('mobile-tools-open');
  document.body.classList.toggle('mobile-tools-open', next);
  const btn = document.getElementById('btnMobileToolsToggle');
  if (btn) {
    btn.classList.toggle('bg-sky-600', next);
    btn.classList.toggle('text-white', next);
    btn.innerHTML = next ? '<span>⚙️ टूल्स ▲</span>' : '<span>⚙️ टूल्स ▾</span>';
  }
};

window.openMobileSearch = function () {
  const v3 = document.getElementById('v3Search');
  if (v3 && v3.offsetParent !== null) {
    v3.focus();
    return;
  }
  const ev = new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true });
  document.dispatchEvent(ev);
};

function applyZoom() {
  const label = document.getElementById('zoomLevelLabel');
  const mZoomBtn = document.getElementById('btnMobileZoomToggle');
  const pages = document.querySelectorAll('.a4-landscape-page');
  const supportsCssZoom = typeof CSS !== 'undefined' && CSS.supports && CSS.supports('zoom', '0.5');

  pages.forEach(p => {
    if (Math.abs(currentZoomScale - 1.0) < 0.01) {
      p.style.zoom = '';
      p.style.transform = 'none';
      p.style.marginBottom = '24px';
    } else if (supportsCssZoom) {
      p.style.transform = 'none';
      p.style.zoom = String(currentZoomScale);
      p.style.marginBottom = '20px';
    } else {
      p.style.zoom = '';
      p.style.transform = `scale(${currentZoomScale})`;
      p.style.transformOrigin = 'top left';
      const naturalHeightPx = 208 * 3.7795;
      const diff = naturalHeightPx * (currentZoomScale - 1);
      p.style.marginBottom = Math.max(12, Math.round(24 + diff)) + 'px';
    }
  });
  const pct = `${Math.round(currentZoomScale * 100)}%`;
  if (label) label.innerText = pct;
  const stLabel = document.getElementById('deStatusZoomLabel');
  if (stLabel) stLabel.innerText = pct;
  const stSlider = document.getElementById('deStatusZoomSlider');
  if (stSlider) stSlider.value = String(Math.round(currentZoomScale * 100));
  if (mZoomBtn) mZoomBtn.title = `ज़ूम (${pct})`;
  localStorage.setItem('pms_monthly_zoom_scale', currentZoomScale);
}

// ================= FINANCIAL CALCULATIONS =================
function parseRupees(val) {
  if (!val) return 0;
  const clean = val.toString().replace(/,/g, '').trim();
  return parseFloat(clean) || 0;
}

function formatRupees(num) {
  if (isNaN(num)) return '0.00';
  return Number(num).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

window.recalculateFinancials = function () {
  const getRupees = (cellId, fieldKey) => {
    const el = document.getElementById(cellId);
    const txt = el ? el.innerText.trim() : '';
    if (txt !== '') {
      return parseRupees(txt);
    }
    return parseRupees(window.currentReport[fieldKey]);
  };

  const prev = getRupees('cell-col-12', 'prevSavings');
  const income = getRupees('cell-col-13', 'monthIncome');

  const sal = getRupees('cell-col-14', 'salaryExpense');
  const stat = getRupees('cell-col-15', 'stationaryExp');
  const lib = getRupees('cell-col-16', 'libraryExp');
  const comp = getRupees('cell-col-17', 'compPrintExp');
  const build = getRupees('cell-col-18', 'buildingMaintExp');
  const cont = getRupees('cell-col-19', 'contingencyExp');
  const other = getRupees('cell-col-20', 'otherMicroExp');

  const totalExp = sal + stat + lib + comp + build + cont + other;
  const netSavings = income - totalExp;
  const endTotalSavings = prev + income - totalExp;

  // Update state
  window.currentReport.prevSavings = formatRupees(prev);
  window.currentReport.monthIncome = formatRupees(income);
  window.currentReport.salaryExpense = formatRupees(sal);
  window.currentReport.stationaryExp = formatRupees(stat);
  window.currentReport.libraryExp = formatRupees(lib);
  window.currentReport.compPrintExp = formatRupees(comp);
  window.currentReport.buildingMaintExp = formatRupees(build);
  window.currentReport.contingencyExp = formatRupees(cont);
  window.currentReport.otherMicroExp = formatRupees(other);

  if (window.autoCalculationsEnabled) {
    window.currentReport.totalExpenses = formatRupees(totalExp);
    const col21 = document.getElementById('cell-col-21');
    if (col21 && col21 !== document.activeElement) {
      col21.innerText = formatRupees(totalExp);
    }
    const col23 = document.getElementById('cell-col-23');
    if (col23 && col23 !== document.activeElement && (!window.currentReport.col23TotalSavings || window.currentReport.col23TotalSavings === window.currentReport.prevSavings)) {
      window.currentReport.col23TotalSavings = formatRupees(endTotalSavings);
      col23.innerText = formatRupees(endTotalSavings);
    }
  }

  // Update KPIs in top summary bar
  const kpiMonthIncome = document.getElementById('kpiMonthIncome');
  if (kpiMonthIncome) kpiMonthIncome.innerText = '₹' + formatRupees(income);

  const kpiTotalExpenses = document.getElementById('kpiTotalExpenses');
  if (kpiTotalExpenses) kpiTotalExpenses.innerText = '₹' + formatRupees(totalExp);

  const kpiTotalEndSavings = document.getElementById('kpiTotalEndSavings');
  if (kpiTotalEndSavings) kpiTotalEndSavings.innerText = '₹' + formatRupees(endTotalSavings);

  saveToLocalStorage();
};

function syncFinancialDocCells() {
  const r = window.currentReport;
  const setCell = (id, val) => {
    const el = document.getElementById(id);
    if (el && el !== document.activeElement) el.innerText = val;
  };

  setCell('cell-col-12', r.prevSavings);
  setCell('cell-col-13', r.monthIncome);
  setCell('cell-col-14', r.salaryExpense);
  setCell('cell-col-15', r.stationaryExp);
  setCell('cell-col-16', r.libraryExp);
  setCell('cell-col-17', r.compPrintExp);
  setCell('cell-col-18', r.buildingMaintExp);
  setCell('cell-col-19', r.contingencyExp);
  setCell('cell-col-20', r.otherMicroExp);
  setCell('cell-col-21', r.totalExpenses);
}

// ================= STUDENT CLASS MATRIX LOGIC =================
window.renderStudentClassEditor = function () {
  const container = document.getElementById('studentClassInputGrid');
  if (!container) return;
  container.innerHTML = '';

  const matrix = ensureClassMatrix();
  matrix.forEach((c, idx) => {
    const row = document.createElement('div');
    row.className = "grid grid-cols-12 gap-1 items-center p-1 rounded bg-slate-950 border border-slate-800 text-xs";
    row.innerHTML = `
      <div class="col-span-4 font-bold text-slate-200">${c.label}</div>
      <div class="col-span-4 flex items-center gap-1">
        <span class="text-[10px] text-sky-400 font-bold">P:</span>
        <input type="text" value="${c.pStr || c.p}" oninput="updateClassStudentVal(${idx}, 'p', this.value)"
          class="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-center font-mono font-bold text-sky-300 text-xs outline-none">
      </div>
      <div class="col-span-4 flex items-center gap-1">
        <span class="text-[10px] text-amber-400 font-bold">O:</span>
        <input type="text" value="${c.oStr || c.o}" oninput="updateClassStudentVal(${idx}, 'o', this.value)"
          class="w-full bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-center font-mono font-bold text-amber-300 text-xs outline-none">
      </div>
    `;
    container.appendChild(row);
  });

  recalculateStudentTotals();
};

window.updateClassStudentVal = function (idx, type, val) {
  const item = window.currentReport.classMatrix[idx];
  if (!item) return;

  if (type === 'p') {
    item.pStr = val;
    item.p = parseInt(val, 10) || 0;
  } else {
    item.oStr = val;
    item.o = parseInt(val, 10) || 0;
  }

  recalculateStudentTotals();
  syncStudentMatrixToDoc();
  saveToLocalStorage();
};

window.recalculateStudentTotals = function () {
  let sumP = 0;
  let sumO = 0;

  const matrix = ensureClassMatrix();
  matrix.forEach(c => {
    sumP += parseInt(c.p, 10) || 0;
    sumO += parseInt(c.o, 10) || 0;
  });

  const grand = sumP + sumO;
  window.currentReport.totalStudents = grand;

  const formTotal = document.getElementById('formTotalStudentsSum');
  if (formTotal) formTotal.innerText = grand;
  const formP = document.getElementById('formPoliceSum');
  if (formP) formP.innerText = sumP;
  const formO = document.getElementById('formOtherSum');
  if (formO) formO.innerText = sumO;

  const kpiTotal = document.getElementById('kpiTotalStudents');
  if (kpiTotal) kpiTotal.innerText = grand;
  const kpiP = document.getElementById('kpiPoliceStudents');
  if (kpiP) kpiP.innerText = sumP;
  const kpiO = document.getElementById('kpiOtherStudents');
  if (kpiO) kpiO.innerText = sumO;

  const col4 = document.getElementById('cell-col-4');
  if (col4) col4.innerText = grand;
  const docGrand = document.getElementById('docMatrixGrandTotal');
  if (docGrand) docGrand.innerText = grand;
};

function ensureClassMatrix() {
  if (!window.currentReport) window.currentReport = {};
  if (!Array.isArray(window.currentReport.classMatrix) || window.currentReport.classMatrix.length === 0) {
    window.currentReport.classMatrix = JSON.parse(JSON.stringify(DEFAULT_CLASS_MATRIX || []));
  }
  return window.currentReport.classMatrix;
}
window.ensureClassMatrix = ensureClassMatrix;

function syncStudentMatrixToDoc() {
  const row = document.getElementById('matrixRowValues');
  if (!row) return;

  const matrix = ensureClassMatrix();
  const cells = row.querySelectorAll('td');
  // Cell 0: School name, Cell 1: Class
  // Then pairs: (2,3), (4,5), (6,7)... up to class 8
  matrix.forEach((c, idx) => {
    const pCellIdx = 2 + (idx * 2);
    const oCellIdx = 3 + (idx * 2);
    if (cells[pCellIdx]) cells[pCellIdx].innerText = c.pStr || (c.p === 0 ? '-' : c.p);
    if (cells[oCellIdx]) cells[oCellIdx].innerText = c.oStr || (c.o === 0 ? '-' : c.o);
  });
}

window.onClassMatrixEdit = function (classId, type, text) {
  ensureClassMatrix();
  const item = window.currentReport.classMatrix.find(c => c.id === classId);
  if (!item) return;

  if (type === 'p') {
    item.pStr = text.trim();
    item.p = parseInt(text, 10) || 0;
  } else {
    item.oStr = text.trim();
    item.o = parseInt(text, 10) || 0;
  }

  recalculateStudentTotals();
  saveToLocalStorage();
};

window.resetStudentClassData = function () {
  if (confirm("क्या आप कक्षावार छात्र संख्या को डिफ़ॉल्ट पर रीसेट करना चाहते हैं?")) {
    window.currentReport.classMatrix = JSON.parse(JSON.stringify(DEFAULT_CLASS_MATRIX));
    renderStudentClassEditor();
    syncStudentMatrixToDoc();
    saveToLocalStorage();
    showToast("छात्र संख्या रीसेट की गई", 'info');
  }
};

// ================= TEACHER COUNT LOGIC =================
window.onTeacherCountChange = function () {
  const reqTxt = document.getElementById('cell-col-7')?.innerText ?? window.currentReport.teacherRequired;
  const availTxt = document.getElementById('cell-col-8')?.innerText ?? window.currentReport.teacherAvailable;
  const req = parseInt(reqTxt, 10) || 0;
  const avail = parseInt(availTxt, 10) || 0;
  const vacant = Math.max(0, req - avail);

  const vacantFormatted = vacant < 10 ? `0${vacant}` : vacant.toString();

  window.currentReport.teacherRequired = req;
  window.currentReport.teacherAvailable = avail;
  window.currentReport.teacherVacant = vacantFormatted;

  const cell9 = document.getElementById('cell-col-9');
  if (cell9 && cell9 !== document.activeElement) cell9.innerText = vacantFormatted;

  saveToLocalStorage();
};

// ================= MASTER RENDER & FORM SYNC =================
window.renderAll = function () {
  if (!window.currentReport) return;
  ensureClassMatrix();
  const r = window.currentReport;

  const setText = (id, txt) => {
    const el = document.getElementById(id);
    if (el && el !== document.activeElement) el.innerText = txt !== undefined && txt !== null ? txt : '';
  };

  // 1. Sync Document Header & Subheaders
  document.querySelectorAll('.hdr-letter-date, #headerLetterDate, #docLetterDate').forEach(el => {
    if (el !== document.activeElement) el.innerText = r.letterDate || '';
  });

  setText('docRecipient', r.recipient);
  setText('docSchoolName', r.schoolName || 'कार्यालय पुलिस मॉडर्न स्कूल, रायबरेली');
  setText('docRefLetterSpan', r.refLetter);
  setText('docMonthIntroSpan', `${r.month}, ${r.year}`);
  setText('docMonthTitle', r.month);
  setText('docPeriodFromTitle', r.periodFrom);
  setText('docPeriodToTitle', r.periodTo);
  setText('docYearTitle', r.year);
  setText('docSignatoryTitle', r.signatory || 'प्रभारी प्रधानाचार्या');

  const activeLabel = document.getElementById('activeReportLabel');
  if (activeLabel) activeLabel.innerText = `माह ${r.month} ${r.year} (${r.periodFrom} से ${r.periodTo})`;

  // Dynamic month and year text in table headers
  document.querySelectorAll('.hdr-month').forEach(el => {
    if (el !== document.activeElement) el.innerText = r.month;
  });
  document.querySelectorAll('.hdr-year').forEach(el => {
    if (el !== document.activeElement) el.innerText = r.year;
  });

  // 2. Sync Table 1 cells
  setText('cell-col-1', r.schoolName);
  setText('cell-col-2', r.estYear);
  setText('cell-col-3', r.classRange);
  setText('cell-col-4', r.totalStudents);
  setText('cell-col-5', r.principalCount);
  setText('cell-col-6', r.vicePrincipalCount);
  setText('cell-col-7', r.teacherRequired < 10 ? `0${r.teacherRequired}` : r.teacherRequired);
  setText('cell-col-8', r.teacherAvailable < 10 ? `0${r.teacherAvailable}` : r.teacherAvailable);
  setText('cell-col-9', r.teacherVacant);
  setText('cell-col-10', r.clerkCount);
  setText('cell-col-11', r.supportStaffCount);

  // 3. Sync Table 2 Financials
  syncFinancialDocCells();

  // 4. Sync Table 3 & 4 cells
  setText('cell-col-22', r.col22Savings);
  setText('cell-col-23', r.col23TotalSavings);
  setText('cell-col-24', r.ownBuilding);
  setText('cell-col-25', r.affiliationBoard);
  setText('cell-col-26', r.computerCount);
  setText('cell-col-27', r.libraryBookCount);
  setText('cell-col-28', r.extraCurricular);
  setText('cell-col-29', r.academicAchievement);
  setText('cell-col-30', r.sportsAchievement);
  setText('cell-col-31', r.teacherEfforts);

  setText('cell-col-32', r.teacherSurplus);
  setText('cell-col-33', r.infraDev);
  setText('cell-col-34', r.surpriseInspection);
  setText('cell-col-35', r.monthlyMeeting);
  setText('cell-col-36', r.quarterlyMeeting);
  setText('cell-col-37', r.auditStatus);
  setText('cell-col-38', r.auditDate);
  setText('cell-col-39', r.epfStatus);
  setText('cell-col-40', r.esiStatus);

  // 5. Sync Student Matrix & KPI
  syncStudentMatrixToDoc();
  recalculateStudentTotals();
  syncMonthSelectorUI(r.month, r.year);
};

// ================= HINDI MONTH & YEAR CALENDAR LOGIC =================
const HINDI_MONTHS = [
  { name: 'जनवरी', num: '01', days: 31 },
  { name: 'फ़रवरी', num: '02', days: 28 },
  { name: 'मार्च', num: '03', days: 31 },
  { name: 'अप्रैल', num: '04', days: 30 },
  { name: 'मई', num: '05', days: 31 },
  { name: 'जून', num: '06', days: 30 },
  { name: 'जुलाई', num: '07', days: 31 },
  { name: 'अगस्त', num: '08', days: 31 },
  { name: 'सितम्बर', num: '09', days: 30 },
  { name: 'अक्टूबर', num: '10', days: 31 },
  { name: 'नवम्बर', num: '11', days: 30 },
  { name: 'दिसम्बर', num: '12', days: 31 }
];

function getDaysInMonth(monthIndex, year) {
  if (monthIndex === 1) { // February
    const isLeap = ((year % 4 === 0 && year % 100 !== 0) || year % 400 === 0);
    return isLeap ? 29 : 28;
  }
  return HINDI_MONTHS[monthIndex].days;
}

function getMonthIndex(monthName) {
  if (!monthName) return 6; // default July
  const clean = monthName.toString().trim().replace(/[,\s]/g, '');
  const idx = HINDI_MONTHS.findIndex(m => clean.includes(m.name) || m.name.includes(clean));
  return idx !== -1 ? idx : 6;
}

window.syncMonthSelectorUI = function (month, year) {
  const targetMonth = month || window.currentReport.month || 'जुलाई';
  const targetYear = (year || window.currentReport.year || 2026).toString();

  const selMonth = document.getElementById('selectReportMonth');
  if (selMonth) {
    const idx = getMonthIndex(targetMonth);
    selMonth.value = HINDI_MONTHS[idx].name;
  }

  const selYear = document.getElementById('selectReportYear');
  if (selYear) {
    selYear.value = targetYear;
  }

  const activeLabel = document.getElementById('activeReportLabel');
  if (activeLabel) {
    activeLabel.innerText = `माह ${targetMonth} ${targetYear} (${window.currentReport.periodFrom || ''} से ${window.currentReport.periodTo || ''})`;
  }

  const meta = document.getElementById('v3ReportMeta');
  if (meta) {
    meta.textContent = `${targetMonth} ${targetYear} · 3 पृष्ठ · A4 Landscape`;
  }
};

window.switchReportToMonth = function (monthName, yearVal, forceNew = false) {
  const year = parseInt(yearVal, 10) || window.currentReport.year || 2026;
  const monthIdx = getMonthIndex(monthName);
  const monthObj = HINDI_MONTHS[monthIdx];
  const targetMonth = monthObj.name;
  const numDays = getDaysInMonth(monthIdx, year);
  const mm = monthObj.num;

  const periodFrom = `01.${mm}.${year}`;
  const periodTo = `${String(numDays).padStart(2, '0')}.${mm}.${year}`;

  // Check if an existing saved report exists for this month & year in saved cache
  const existing = !forceNew && window.savedReportsCache && window.savedReportsCache.find(r => {
    return (r.month && r.month.trim() === targetMonth) && (parseInt(r.year, 10) === year);
  });

  if (existing) {
    window.currentReport = JSON.parse(JSON.stringify(existing));
    if (existing.tableSizes && typeof restoreTableSizes === 'function') {
      restoreTableSizes();
    }
    renderAll();
    syncMonthSelectorUI(targetMonth, year);
    saveToLocalStorage();
    showToast(`माह ${targetMonth} ${year} की सहेजी गई रिपोर्ट लोड की गई ✓`, 'success');
    return;
  }

  // If no existing saved report, prepare a clean report for this month
  // Carry forward previous ending total savings into prevSavings (Col 12)
  const prevEndSavings = window.currentReport.col23TotalSavings || window.currentReport.prevSavings || '10,52,131.45';

  window.currentReport.id = `report_${year}_${monthObj.num}_${Date.now().toString().slice(-5)}`;
  window.currentReport.reportTitle = `माह ${targetMonth} ${year} की मासिक आख्या`;
  window.currentReport.month = targetMonth;
  window.currentReport.year = year;
  window.currentReport.periodFrom = periodFrom;
  window.currentReport.periodTo = periodTo;
  window.currentReport.prevSavings = prevEndSavings;
  window.currentReport.col23TotalSavings = prevEndSavings;
  window.currentReport.letterDate = `${String(new Date().getDate()).padStart(2, '0')}-${mm}-${year}`;
  window.currentReport.updatedAt = new Date().toISOString();

  if (forceNew) {
    window.currentReport.monthIncome = '0.00';
    window.currentReport.salaryExpense = '0.00';
    window.currentReport.stationaryExp = '0.00';
    window.currentReport.libraryExp = '0.00';
    window.currentReport.compPrintExp = '0.00';
    window.currentReport.buildingMaintExp = '0.00';
    window.currentReport.contingencyExp = '0.00';
    window.currentReport.otherMicroExp = '0.00';
    window.currentReport.totalExpenses = '0.00';
  }

  renderAll();
  syncMonthSelectorUI(targetMonth, year);
  saveToLocalStorage();
  showToast(`माह ${targetMonth} ${year} का प्रपत्र सेट किया गया (${periodFrom} से ${periodTo})`, 'info');
};

window.onManualMonthChange = function (monthVal) {
  const yearVal = document.getElementById('selectReportYear')?.value || window.currentReport.year || 2026;
  window.switchReportToMonth(monthVal, yearVal);
};

window.onManualYearChange = function (yearVal) {
  const monthVal = document.getElementById('selectReportMonth')?.value || window.currentReport.month || 'जुलाई';
  window.switchReportToMonth(monthVal, yearVal);
};

window.goToPreviousMonth = function () {
  const curMonthIdx = getMonthIndex(window.currentReport.month);
  let year = parseInt(window.currentReport.year, 10) || 2026;
  let newIdx = curMonthIdx - 1;
  if (newIdx < 0) {
    newIdx = 11;
    year -= 1;
  }
  window.switchReportToMonth(HINDI_MONTHS[newIdx].name, year);
};

window.goToNextMonth = function () {
  const curMonthIdx = getMonthIndex(window.currentReport.month);
  let year = parseInt(window.currentReport.year, 10) || 2026;
  let newIdx = curMonthIdx + 1;
  if (newIdx > 11) {
    newIdx = 0;
    year += 1;
  }
  window.switchReportToMonth(HINDI_MONTHS[newIdx].name, year);
};

window.onMonthTitleEdit = function (text) {
  const m = text.trim();
  if (!m) return;
  window.currentReport.month = m;
  document.querySelectorAll('.hdr-month').forEach(el => {
    if (el !== document.activeElement) el.innerText = m;
  });
  const intro = document.getElementById('docMonthIntroSpan');
  if (intro && intro !== document.activeElement) {
    intro.innerText = `${m}, ${window.currentReport.year || 2026}`;
  }

  const idx = getMonthIndex(m);
  if (idx !== -1) {
    const year = parseInt(window.currentReport.year, 10) || 2026;
    const numDays = getDaysInMonth(idx, year);
    const mm = HINDI_MONTHS[idx].num;
    window.currentReport.periodFrom = `01.${mm}.${year}`;
    window.currentReport.periodTo = `${String(numDays).padStart(2, '0')}.${mm}.${year}`;

    const pFrom = document.getElementById('docPeriodFromTitle');
    if (pFrom && pFrom !== document.activeElement) pFrom.innerText = window.currentReport.periodFrom;
    const pTo = document.getElementById('docPeriodToTitle');
    if (pTo && pTo !== document.activeElement) pTo.innerText = window.currentReport.periodTo;

    const selMonth = document.getElementById('selectReportMonth');
    if (selMonth) selMonth.value = HINDI_MONTHS[idx].name;
  }

  syncMonthSelectorUI(m, window.currentReport.year);
  saveToLocalStorage();
};

window.onYearTitleEdit = function (text) {
  const y = parseInt(text.trim(), 10) || window.currentReport.year || 2026;
  window.currentReport.year = y;
  document.querySelectorAll('.hdr-year').forEach(el => {
    if (el !== document.activeElement) el.innerText = y;
  });
  const intro = document.getElementById('docMonthIntroSpan');
  if (intro && intro !== document.activeElement) {
    intro.innerText = `${window.currentReport.month || 'जुलाई'}, ${y}`;
  }

  const selYear = document.getElementById('selectReportYear');
  if (selYear) selYear.value = y.toString();

  const idx = getMonthIndex(window.currentReport.month);
  const numDays = getDaysInMonth(idx, y);
  const mm = HINDI_MONTHS[idx].num;
  window.currentReport.periodFrom = `01.${mm}.${y}`;
  window.currentReport.periodTo = `${String(numDays).padStart(2, '0')}.${mm}.${y}`;

  const pFrom = document.getElementById('docPeriodFromTitle');
  if (pFrom && pFrom !== document.activeElement) pFrom.innerText = window.currentReport.periodFrom;
  const pTo = document.getElementById('docPeriodToTitle');
  if (pTo && pTo !== document.activeElement) pTo.innerText = window.currentReport.periodTo;

  syncMonthSelectorUI(window.currentReport.month, y);
  saveToLocalStorage();
};

window.onHeaderDateEdit = function (text) {
  const str = text.trim();
  window.currentReport.letterDate = str;
  document.querySelectorAll('.hdr-letter-date, #headerLetterDate, #headerLetterDateP2, #headerLetterDateP3').forEach(el => {
    if (el !== document.activeElement) el.innerText = str;
  });
  saveToLocalStorage();
};

window.setCurrentDate = function () {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const str = `${dd}-${mm}-${yyyy}`;
  window.currentReport.letterDate = str;
  document.querySelectorAll('.hdr-letter-date, #headerLetterDate, #headerLetterDateP2, #headerLetterDateP3').forEach(el => {
    el.innerText = str;
  });
  saveToLocalStorage();
  showToast("पत्र दिनांक अपडेट की गई: " + str, 'info');
};

window.onCellEdit = function (field, value) {
  window.currentReport[field] = value.trim();

  const finFields = ['prevSavings', 'monthIncome', 'salaryExpense', 'stationaryExp', 'libraryExp', 'compPrintExp', 'buildingMaintExp', 'contingencyExp', 'otherMicroExp'];
  if (finFields.includes(field)) {
    recalculateFinancials();
  }

  if (field === 'teacherRequired' || field === 'teacherAvailable') {
    onTeacherCountChange();
  }

  saveToLocalStorage();
  uxUpdateProgress();
};

window.onDocDirectEdit = function (field, value) {
  window.currentReport[field] = value.trim();
  saveToLocalStorage();
  uxUpdateProgress();
};

window.loadPresetData = function (key) {
  if (key === 'july_2026') {
    window.currentReport = JSON.parse(JSON.stringify(DEFAULT_REPORT_JULY_2026));
    renderAll();
    syncMonthSelectorUI('जुलाई', 2026);
    saveToLocalStorage();
    showToast("जुलाई 2026 की मासिक रिपोर्ट लोड की गई", 'success');
  }
};

window.createNewReport = function () {
  const curMonthIdx = getMonthIndex(window.currentReport.month);
  let year = parseInt(window.currentReport.year, 10) || 2026;
  let nextIdx = curMonthIdx + 1;
  if (nextIdx > 11) {
    nextIdx = 0;
    year += 1;
  }
  const nextMonth = HINDI_MONTHS[nextIdx].name;
  window.switchReportToMonth(nextMonth, year, true);
  showToast(`नया माह ${nextMonth} ${year} तैयार किया गया`, 'success');
};


window.HINDI_MONTHS = HINDI_MONTHS;

function saveToLocalStorage() {
  localStorage.setItem('pms_monthly_report_current', JSON.stringify(window.currentReport));
  if (typeof uxSetSaveStatus === 'function') uxSetSaveStatus('saved', 'स्थानीय ड्राफ्ट सुरक्षित');
}

function loadFromLocalStorage() {
  const saved = localStorage.getItem('pms_monthly_report_current');
  if (saved) {
    try { window.currentReport = JSON.parse(saved); } catch (e) { }
  }
  ensureClassMatrix();
}

window.saveToLocalStorage = saveToLocalStorage;
window.loadFromLocalStorage = loadFromLocalStorage;

// JSON Export / Import
window.exportAllAsJSON = function () {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(window.savedReportsCache, null, 2));
  const a = document.createElement('a');
  a.setAttribute("href", dataStr);
  a.setAttribute("download", `pms_monthly_reports_backup_${Date.now()}.json`);
  document.body.appendChild(a);
  a.click();
  a.remove();
  showToast("बैकअप JSON फाइल डाउनलोड हो गई", 'success');
};

window.importFromJSON = function (event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = async function (e) {
    try {
      const imported = JSON.parse(e.target.result);
      if (Array.isArray(imported)) {
        window.savedReportsCache = imported;
        localStorage.setItem('pms_monthly_reports_archive', JSON.stringify(imported));
        if (imported.length > 0) {
          window.currentReport = JSON.parse(JSON.stringify(imported[0]));
          ensureClassMatrix();
          renderAll();
        }
        showToast(`${imported.length} रिपोर्ट्स रीस्टोर की गईं`, 'success');
      } else {
        showToast("अमान्य JSON प्रारूप!", 'error');
      }
    } catch (err) {
      showToast("JSON फाइल पढ़ने में त्रुटि!", 'error');
    }
  };
  reader.readAsText(file);
};

// Export Monthly Report / Canvas to Microsoft Word / Google Docs (.docx OOXML + .doc fallback) with 1:1 WYSIWYG Parity
window.exportMonthToWord = function (format) {
  const pages = [...document.querySelectorAll('.a4-landscape-page')].filter(p => !p.classList.contains('docx-blank-hidden'));
  if (!pages || pages.length === 0) {
    if (typeof showToast === 'function') showToast('कोई रिपोर्ट पेज नहीं मिला!', 'warning');
    return;
  }

  // Temporarily render visible sheets at exact 1:1 scale (without mobile zoom/hidden view clipping) so computed px -> pt & table column measurements are 100% exact
  const prevViewClass = [...document.body.classList].find(c => c.startsWith('page-view-mode-')) || 'page-view-mode-all';
  const prevStyles = pages.map(p => ({ el: p, zoom: p.style.zoom, transform: p.style.transform, display: p.style.display }));
  try {
    document.body.classList.remove('page-view-mode-p1', 'page-view-mode-p2', 'page-view-mode-p3');
    document.body.classList.add('page-view-mode-all');
    pages.forEach(p => {
      p.style.zoom = '1';
      p.style.transform = 'none';
    });

    const first = pages[0];
    const rootStyle = getComputedStyle(document.documentElement);
    const pageW = parseFloat(rootStyle.getPropertyValue('--pms-page-w')) || (first.classList.contains('sejda-page-portrait') ? 210 : 297);
    const pageH = parseFloat(rootStyle.getPropertyValue('--pms-page-h')) || (first.classList.contains('sejda-page-portrait') ? 297 : 210);
    const isLandscape = pageW >= pageH;
    const pcs = getComputedStyle(first);
    const padStr = `${(parseFloat(pcs.paddingTop) * 0.264583).toFixed(1)}mm ${(parseFloat(pcs.paddingRight) * 0.264583).toFixed(1)}mm ${(parseFloat(pcs.paddingBottom) * 0.264583).toFixed(1)}mm ${(parseFloat(pcs.paddingLeft) * 0.264583).toFixed(1)}mm`;

    if (typeof window.exportElementToWord === 'function') {
      const isBlank = document.body.classList.contains('docx-blank-mode');
      window.exportElementToWord(pages, {
        title: isBlank ? 'PMS Document Canvas' : 'मासिक प्रगति व आय-व्यय रिपोर्ट - पुलिस मॉडर्न स्कूल',
        landscape: isLandscape,
        pageWidthMm: pageW,
        pageHeightMm: pageH,
        pageMarginCss: padStr,
        format: format === 'doc' ? 'doc' : 'docx',
        filename: `${isBlank ? 'PMS_Document' : 'PMS_Monthly_Report'}_${new Date().toISOString().slice(0, 10)}`
      });
      return;
    }
  } finally {
    document.body.classList.remove('page-view-mode-all', 'page-view-mode-p1', 'page-view-mode-p2', 'page-view-mode-p3');
    document.body.classList.add(prevViewClass);
    prevStyles.forEach(s => {
      s.el.style.zoom = s.zoom;
      s.el.style.transform = s.transform;
    });
    if (typeof applyZoom === 'function') { try { applyZoom(); } catch (_) { } }
  }

  let contentHtml = '';
  pages.forEach((page, idx) => {
    if (idx > 0) {
      contentHtml += `<br clear=all style='mso-special-character:line-break;page-break-before:always'>`;
    }
    contentHtml += page.innerHTML;
  });

  const wordHtml = `
    <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
    <head>
      <meta charset='utf-8'>
      <title>मासिक प्रगति व आय-व्यय रिपोर्ट - पुलिस मॉडर्न स्कूल</title>
      <!--[if gte mso 9]>
      <xml>
        <w:WordDocument>
          <w:View>Print</w:View>
          <w:Zoom>100</w:Zoom>
          <w:DoNotOptimizeForBrowser/>
        </w:WordDocument>
      </xml>
      <![endif]-->
      <style>
        @page { size: A4 landscape; margin: 1cm; }
        body { font-family: 'Mangal', 'Noto Sans Devanagari', 'Calibri', sans-serif; font-size: 10pt; color: #111; }
        table { border-collapse: collapse; width: 100%; margin-top: 6pt; }
        th, td { border: 0.5pt solid #333; padding: 4pt 6pt; font-size: 9pt; }
        th { background-color: #f1f5f9; font-weight: bold; }
        h1, h2, h3, h4 { text-align: center; margin: 3px 0; }
        .no-print { display: none !important; }
      </style>
</head>
    <body>
      ${contentHtml}
    </body>
    </html>
  `;

  const blob = new Blob(['\ufeff' + wordHtml], { type: 'application/msword;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `PMS_Monthly_Report_${new Date().toISOString().slice(0, 10)}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  if (typeof showToast === 'function') {
    showToast('Word (.doc) फ़ाइल सफलतापूर्वक डाउनलोड हुई!', 'success');
  }
};

// Print 3 Landscape Pages (with automatic A4 Shrink-to-Fit)
window.triggerPrintPDF = function () {
  // Ensure all 3 pages are visible for printing
  setPageViewMode('all');
  // Calculate and apply dynamic shrink to fit so no content is ever cut off on A4
  if (typeof autoShrinkToFitA4 === 'function') {
    autoShrinkToFitA4(false);
  }
  setTimeout(() => {
    window.print();
  }, 200);
};

// Keyboard Shortcuts
document.addEventListener('keydown', (e) => {
  const modal = document.getElementById('saveReportModal');
  const isModalOpen = modal && !modal.classList.contains('hidden');

  if (isModalOpen && e.key === 'Escape') {
    closeSaveReportModal();
    return;
  }

  if (isModalOpen && e.key === 'Enter' && e.target.id === 'modalReportTitle') {
    e.preventDefault();
    executeCloudSave(false);
    return;
  }

  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    e.preventDefault();
    openSaveReportModal();
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 'p') {
    e.preventDefault();
    triggerPrintPDF();
  }
});

