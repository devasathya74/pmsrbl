// PMS Monthly Report - Firebase Firestore Cloud Sync & Saved Reports Modal/Drawer
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  initializeFirestore,
  collection,
  doc,
  setDoc,
  getDocs,
  deleteDoc
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

// Firebase Configuration from PMS Environment
const firebaseConfig = {
  apiKey: "AIzaSyDsVKuptdW4jRWQ5rLX_h_fn53xuFoYVMI",
  authDomain: "abcreport-27dea.firebaseapp.com",
  projectId: "abcreport-27dea",
  storageBucket: "abcreport-27dea.firebasestorage.app",
  messagingSenderId: "1422972209",
  appId: "1:1422972209:web:82fbc39400d75566d8cc10"
};

const COLLECTION_NAME = 'pms_monthly_reports';
let app = null;
let db = null;
let isCloudConnected = false;

// Initialize Firebase
try {
  app = initializeApp(firebaseConfig);
  db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
  isCloudConnected = true;
  updateCloudStatusUI(true);
} catch (err) {
  console.warn("Firestore Init Warning:", err);
  isCloudConnected = false;
  updateCloudStatusUI(false);
}

function updateCloudStatusUI(connected) {
  const badge = document.getElementById('cloudStatusBadge');
  if (!badge) return;
  if (connected) {
    badge.className = "hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-950/80 border border-emerald-700/60 text-emerald-300 text-xs font-medium";
    badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span><span>क्लाउड सक्रिय</span>`;
  } else {
    badge.className = "hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-950/80 border border-rose-700/60 text-rose-300 text-xs font-medium";
    badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-rose-400"></span><span>ऑफलाइन बैकअप</span>`;
  }
}

// Helper to capture complete snapshot from DOM & inputs before saving
function captureCompleteReportPayload() {
  const getVal = (id, fallback = '') => {
    const el = document.getElementById(id);
    return el ? el.value.trim() : fallback;
  };

  const getText = (id, fallback = '') => {
    const el = document.getElementById(id);
    return el ? el.innerText.trim() : fallback;
  };

  const month = getText('docMonthTitle') || getVal('inputMonth') || window.currentReport.month || 'जुलाई';
  const year = parseInt(getText('docYearTitle') || getVal('inputYear') || window.currentReport.year || 2026, 10);
  const letterDate = getText('headerLetterDate') || getText('docLetterDate') || getVal('inputLetterDate') || window.currentReport.letterDate || '';
  const periodFrom = getText('docPeriodFromTitle') || getVal('inputPeriodFrom') || window.currentReport.periodFrom || '';
  const periodTo = getText('docPeriodToTitle') || getVal('inputPeriodTo') || window.currentReport.periodTo || '';
  const refLetter = getText('docRefLetterSpan') || getVal('inputRefLetter') || window.currentReport.refLetter || '';
  const recipient = getText('docRecipient') || getVal('inputRecipient') || window.currentReport.recipient || '';
  const signatory = getText('docSignatoryTitle') || getVal('inputSignatory') || window.currentReport.signatory || 'प्रभारी प्रधानाचार्या';
  const schoolName = getText('cell-col-1') || getVal('inputSchoolName') || window.currentReport.schoolName || 'कार्यालय पुलिस मॉडर्न स्कूल, रायबरेली';

  // Table 1: School & Staff
  const estYear = getVal('inputEstYear') || getText('cell-col-2') || window.currentReport.estYear || '1996';
  const classRange = getVal('inputClassRange') || getText('cell-col-3') || window.currentReport.classRange || 'प्ले ग्रुप से कक्षा 8 तक';
  const totalStudents = parseInt(getVal('inputTotalStudents') || getText('cell-col-4') || window.currentReport.totalStudents || 93, 10);
  const principalCount = getVal('inputPrincipalCount') || getText('cell-col-5') || window.currentReport.principalCount || '01';
  const vicePrincipalCount = getVal('inputVicePrincipalCount') || getText('cell-col-6') || window.currentReport.vicePrincipalCount || '00';
  const teacherRequired = parseInt(getVal('inputTeacherReq') || getText('cell-col-7') || window.currentReport.teacherRequired || 7, 10);
  const teacherAvailable = parseInt(getVal('inputTeacherAvail') || getText('cell-col-8') || window.currentReport.teacherAvailable || 6, 10);
  const teacherVacant = getVal('inputTeacherVacant') || getText('cell-col-9') || window.currentReport.teacherVacant || '01';
  const clerkCount = getVal('inputClerkCount') || getText('cell-col-10') || window.currentReport.clerkCount || '.....';
  const supportStaffCount = getVal('inputSupportStaffCount') || getText('cell-col-11') || window.currentReport.supportStaffCount || '01';

  // Table 2: Financials
  const prevSavings = getVal('inputPrevSavings') || getText('cell-col-12') || window.currentReport.prevSavings || '0.00';
  const monthIncome = getVal('inputMonthIncome') || getText('cell-col-13') || window.currentReport.monthIncome || '0.00';
  const salaryExpense = getVal('inputExpSalary') || getText('cell-col-14') || window.currentReport.salaryExpense || '0.00';
  const stationaryExp = getVal('inputExpStationery') || getText('cell-col-15') || window.currentReport.stationaryExp || '0.00';
  const libraryExp = getVal('inputExpLibrary') || getText('cell-col-16') || window.currentReport.libraryExp || '0.00';
  const compPrintExp = getVal('inputExpCompPrint') || getText('cell-col-17') || window.currentReport.compPrintExp || '0.00';
  const buildingMaintExp = getVal('inputExpBuilding') || getText('cell-col-18') || window.currentReport.buildingMaintExp || '0.00';
  const contingencyExp = getVal('inputExpContingency') || getText('cell-col-19') || window.currentReport.contingencyExp || '0.00';
  const otherMicroExp = getVal('inputExpOtherMicro') || getText('cell-col-20') || window.currentReport.otherMicroExp || '0.00';

  const salNum = parseRupees(salaryExpense);
  const statNum = parseRupees(stationaryExp);
  const libNum = parseRupees(libraryExp);
  const compNum = parseRupees(compPrintExp);
  const buildNum = parseRupees(buildingMaintExp);
  const contNum = parseRupees(contingencyExp);
  const otherNum = parseRupees(otherMicroExp);
  const calculatedTotalExp = salNum + statNum + libNum + compNum + buildNum + contNum + otherNum;
  const totalExpenses = formatRupees(calculatedTotalExp);

  // Table 3: Infrastructure & Achievements
  const col22Savings = getVal('inputCol22Savings') || getText('cell-col-22') || window.currentReport.col22Savings || '........';
  const col23TotalSavings = getVal('inputCol23TotalSavings') || getText('cell-col-23') || window.currentReport.col23TotalSavings || prevSavings;
  const ownBuilding = getVal('inputOwnBuilding') || getText('cell-col-24') || window.currentReport.ownBuilding || 'विद्यालय का अपना भवन नहीं है।';
  const affiliationBoard = getVal('inputAffiliationBoard') || getText('cell-col-25') || window.currentReport.affiliationBoard || 'बी०एस०ए० रायबरेली।';
  const computerCount = getVal('inputComputerCount') || getText('cell-col-26') || window.currentReport.computerCount || '19';
  const libraryBookCount = getVal('inputLibraryBookCount') || getText('cell-col-27') || window.currentReport.libraryBookCount || '00';
  const extraCurricular = getVal('inputExtraCurricular') || getText('cell-col-28') || window.currentReport.extraCurricular || '';
  const academicAchievement = getVal('inputAcademicAchievement') || getText('cell-col-29') || window.currentReport.academicAchievement || '';
  const sportsAchievement = getVal('inputSportsAchievement') || getText('cell-col-30') || window.currentReport.sportsAchievement || '.......';
  const teacherEfforts = getVal('inputTeacherEfforts') || getText('cell-col-31') || window.currentReport.teacherEfforts || '..........';

  // Table 4: Meetings, Inspection & Audit
  const teacherSurplus = getVal('inputTeacherSurplus') || getText('cell-col-32') || window.currentReport.teacherSurplus || '00';
  const infraDev = getVal('inputInfraDev') || getText('cell-col-33') || window.currentReport.infraDev || '-----';
  const surpriseInspection = getVal('inputSurpriseInspection') || getText('cell-col-34') || window.currentReport.surpriseInspection || '';
  const monthlyMeeting = getVal('inputMonthlyMeeting') || getText('cell-col-35') || window.currentReport.monthlyMeeting || '.............';
  const quarterlyMeeting = getVal('inputQuarterlyMeeting') || getText('cell-col-36') || window.currentReport.quarterlyMeeting || '.............';
  const auditStatus = getVal('inputAuditStatus') || getText('cell-col-37') || window.currentReport.auditStatus || 'YES';
  const auditDate = getVal('inputAuditDate') || getText('cell-col-38') || window.currentReport.auditDate || '';
  const epfStatus = getVal('inputEpfStatus') || getText('cell-col-39') || window.currentReport.epfStatus || 'NO';
  const esiStatus = getVal('inputEsiStatus') || getText('cell-col-40') || window.currentReport.esiStatus || 'NO';

  const classMatrix = JSON.parse(JSON.stringify(window.currentReport.classMatrix || DEFAULT_CLASS_MATRIX));
  const tableSizes = localStorage.getItem('pms_monthly_table_sizes_v2') || null;

  return {
    ...window.currentReport,
    month,
    year,
    letterDate,
    periodFrom,
    periodTo,
    refLetter,
    recipient,
    signatory,
    schoolName,
    estYear,
    classRange,
    totalStudents,
    principalCount,
    vicePrincipalCount,
    teacherRequired,
    teacherAvailable,
    teacherVacant,
    clerkCount,
    supportStaffCount,
    prevSavings,
    monthIncome,
    salaryExpense,
    stationaryExp,
    libraryExp,
    compPrintExp,
    buildingMaintExp,
    contingencyExp,
    otherMicroExp,
    totalExpenses,
    col22Savings,
    col23TotalSavings,
    ownBuilding,
    affiliationBoard,
    computerCount,
    libraryBookCount,
    extraCurricular,
    academicAchievement,
    sportsAchievement,
    teacherEfforts,
    teacherSurplus,
    infraDev,
    surpriseInspection,
    monthlyMeeting,
    quarterlyMeeting,
    auditStatus,
    auditDate,
    epfStatus,
    esiStatus,
    classMatrix,
    tableSizes,
    reportTitle: window.currentReport.reportTitle || `माह ${month} ${year} की मासिक आख्या`,
    updatedAt: new Date().toISOString()
  };
}

// Open Save Modal
window.openSaveReportModal = function (triggerPrint = false) {
  window.pendingTriggerPrintAfterSave = triggerPrint;
  pendingTriggerPrintAfterSave = triggerPrint;
  const payload = captureCompleteReportPayload();

  const modal = document.getElementById('saveReportModal');
  const titleInput = document.getElementById('modalReportTitle');
  const monthInput = document.getElementById('modalReportMonth');
  const yearInput = document.getElementById('modalReportYear');
  const dateInput = document.getElementById('modalReportDate');
  const studentsInput = document.getElementById('modalReportStudents');
  const finSpan = document.getElementById('modalReportFinancials');
  const docIndicator = document.getElementById('modalActiveDocIndicator');

  if (titleInput) {
    titleInput.value = payload.reportTitle || `माह ${payload.month} ${payload.year} की मासिक आख्या`;
  }
  if (monthInput) monthInput.value = payload.month || '';
  if (yearInput) yearInput.value = payload.year || '2026';
  if (dateInput) dateInput.value = payload.letterDate || 'दिनांक अनिर्दिष्ट';
  if (studentsInput) studentsInput.value = payload.totalStudents || '93';
  if (finSpan) {
    finSpan.innerText = `व्यय: ₹${payload.totalExpenses || '0.00'} | बचत: ₹${payload.col23TotalSavings || payload.prevSavings || '0.00'}`;
  }
  if (docIndicator) {
    docIndicator.innerText = `सक्रिय ID: ${window.currentReport.id || 'नई रिपोर्ट'}`;
  }

  if (modal) modal.classList.remove('hidden');
  if (titleInput) {
    setTimeout(() => {
      titleInput.focus();
      titleInput.select();
    }, 80);
  }
  if (window.feather) { try { feather.replace(); } catch (e) { } }
};

window.closeSaveReportModal = function () {
  const modal = document.getElementById('saveReportModal');
  if (modal) modal.classList.add('hidden');
  window.pendingTriggerPrintAfterSave = false;
  pendingTriggerPrintAfterSave = false;
};

// Execute Save to Firestore and LocalStorage
window.executeCloudSave = async function (saveAsNew = false) {
  const titleInput = document.getElementById('modalReportTitle');
  const titleVal = titleInput ? titleInput.value.trim() : '';

  const payload = captureCompleteReportPayload();
  if (titleVal) payload.reportTitle = titleVal;

  let docId = window.currentReport.id;
  if (saveAsNew || !docId) {
    const cleanMonth = (payload.month || 'month').replace(/[^a-zA-Z0-9_\u0900-\u097F-]/g, '_');
    docId = `report_${payload.year || '2026'}_${cleanMonth}_${Date.now().toString().slice(-6)}`;
  }

  payload.id = docId;
  payload.updatedAt = new Date().toISOString();
  window.currentReport = JSON.parse(JSON.stringify(payload));

  // Local draft save
  saveToLocalStorage();

  // UI button state
  const btnExisting = document.getElementById('btnModalSaveExisting');
  const btnNew = document.getElementById('btnModalSaveNew');
  const activeBtn = saveAsNew ? btnNew : btnExisting;
  const originalText = activeBtn ? activeBtn.innerHTML : '';
  if (activeBtn) {
    activeBtn.innerHTML = `<span class="animate-spin mr-1">⏳</span> <span>Firestore में सहेज रहे हैं...</span>`;
    activeBtn.disabled = true;
  }

  if (isCloudConnected && db) {
    try {
      const docRef = doc(db, COLLECTION_NAME, docId);
      await setDoc(docRef, payload, { merge: true });

      // Register in Universal Portal Search Index
      if (window.PMS_DOC_INDEX) {
        try {
          window.PMS_DOC_INDEX.registerDocument({
            id: `monthly_${docId}`,
            title: `मासिक आख्या: ${payload.reportTitle || (payload.month + ' ' + payload.year)}`,
            category: "मासिक आख्या (Monthly Reports)",
            desc: `माह: ${payload.month} ${payload.year} | पत्रांक: ${payload.refLetter || '-'} | छात्र: ${payload.totalStudents} | बचत: ₹${payload.col23TotalSavings || payload.prevSavings}`,
            url: "pms_monthly_report.html",
            icon: "fa-solid fa-file-invoice"
          });
        } catch (e) { }
      }

      showToast(`क्लाउड पर सुरक्षित: "${payload.reportTitle}"`, 'success');
      const lastSaved = document.getElementById('lastSavedIndicator');
      if (lastSaved) lastSaved.innerText = `अंतिम सेव: ${new Date().toLocaleTimeString('hi-IN')}`;

      await syncAllFromCloud();
    } catch (err) {
      console.error("Firestore Cloud Save Error:", err);
      showToast(`क्लाउड त्रुटि! लोकल ड्राफ्ट सुरक्षित है। (${err.message || ''})`, 'warning');
    }
  } else {
    showToast("ऑफलाइन मोड: रिपोर्ट लोकल स्टोरेज में सुरक्षित की गई", 'info');
  }

  if (activeBtn) {
    activeBtn.innerHTML = originalText;
    activeBtn.disabled = false;
  }

  const shouldPrintAfterSave = Boolean(window.pendingTriggerPrintAfterSave || pendingTriggerPrintAfterSave);
  closeSaveReportModal();

  if (shouldPrintAfterSave) {
    setTimeout(() => {
      window.triggerPrintPDF();
    }, 300);
  }
};

// Quick save shortcut handler
window.saveCurrentReportToCloud = function () {
  openSaveReportModal();
};

// Fetch and Sync all reports from Firestore
window.syncAllFromCloud = async function (showToastFeedback = false) {
  let records = [];

  if (isCloudConnected && db) {
    try {
      const querySnapshot = await getDocs(collection(db, COLLECTION_NAME));
      querySnapshot.forEach(d => {
        records.push({ id: d.id, ...d.data() });
      });
      isCloudConnected = true;
      updateCloudStatusUI(true);
    } catch (err) {
      console.warn("Firestore Read Failed, fallback to local:", err);
      if (err.message && err.message.includes('offline')) {
        updateCloudStatusUI(false);
      }
    }
  }

  // Check local storage archive for any offline entries
  const local = localStorage.getItem('pms_monthly_reports_archive');
  if (local) {
    try {
      const localRecords = JSON.parse(local);
      if (Array.isArray(localRecords)) {
        localRecords.forEach(lr => {
          if (!records.some(r => r.id === lr.id)) {
            records.push(lr);
          }
        });
      }
    } catch (e) { }
  }

  // If absolutely no records exist, save default July 2026 report
  if (records.length === 0) {
    records = [window.DEFAULT_REPORT_JULY_2026];
    if (isCloudConnected && db) {
      try {
        await setDoc(doc(db, COLLECTION_NAME, window.DEFAULT_REPORT_JULY_2026.id), window.DEFAULT_REPORT_JULY_2026);
      } catch (e) { }
    }
  }

  // Sort newest first
  records.sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0));
  window.savedReportsCache = records;
  localStorage.setItem('pms_monthly_reports_archive', JSON.stringify(records));

  const badge = document.getElementById('savedCountBadge');
  if (badge) badge.innerText = records.length;
  const drawerCount = document.getElementById('drawerTotalCount');
  if (drawerCount) drawerCount.innerText = records.length;

  renderSavedDrawerList(records);

  if (showToastFeedback) {
    showToast(`क्लाउड से ${records.length} रिपोर्ट्स लोड हुईं`, 'info');
  }
};

window.refreshFromCloud = async function () {
  const btn = document.getElementById('btnDrawerRefresh');
  if (btn) btn.classList.add('animate-spin');
  await syncAllFromCloud(true);
  if (btn) setTimeout(() => btn.classList.remove('animate-spin'), 600);
};

// Saved Reports Drawer
window.toggleSavedDrawer = function (show) {
  const drawer = document.getElementById('savedDrawer');
  if (drawer) {
    if (show) {
      drawer.classList.remove('hidden');
      renderSavedDrawerList(window.savedReportsCache);
    } else {
      drawer.classList.add('hidden');
    }
  }
};

window.renderSavedDrawerList = function (records) {
  const container = document.getElementById('drawerRecordsContainer');
  const totalCount = document.getElementById('drawerTotalCount');
  if (!container) return;

  if (totalCount) totalCount.innerText = records.length;
  container.innerHTML = '';

  if (records.length === 0) {
    container.innerHTML = `
      <div class="text-center py-12 text-slate-500 text-xs">
        <i data-feather="folder-minus" class="w-10 h-10 mx-auto mb-2.5 text-slate-600"></i>
        <p class="font-bold text-slate-400 text-sm">कोई सुरक्षित रिपोर्ट नहीं मिली</p>
        <p class="mt-1 text-[11px] text-slate-500">ऊपर 'क्लाउड सेव' बटन दबाकर नई रिपोर्ट सहेजें</p>
      </div>
    `;
    if (window.feather) { try { feather.replace(); } catch (e) { } }
    return;
  }

  records.forEach(rec => {
    const isCurrent = window.currentReport && (window.currentReport.id === rec.id);
    const card = document.createElement('div');
    card.className = `p-3.5 rounded-xl border transition ${isCurrent ? 'bg-sky-950/40 border-sky-500/70 ring-1 ring-sky-500/30' : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'}`;

    const titleText = rec.reportTitle || `माह ${rec.month || ''} ${rec.year || ''} की मासिक आख्या`;
    const dateText = rec.letterDate || 'दिनांक अनिर्दिष्ट';
    const studCount = rec.totalStudents || 93;
    const totalExp = Number(parseRupees(rec.totalExpenses || 0)).toLocaleString('en-IN', { maximumFractionDigits: 0 });
    const savings = Number(parseRupees(rec.col23TotalSavings || rec.prevSavings || 0)).toLocaleString('en-IN', { maximumFractionDigits: 0 });
    const updatedTime = rec.updatedAt ? new Date(rec.updatedAt).toLocaleDateString('hi-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'पूर्व सुरक्षित';

    card.innerHTML = `
      <div class="flex items-start justify-between gap-2 mb-2">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-1.5 flex-wrap">
            <h4 class="text-sm font-bold text-white font-martel truncate">${titleText}</h4>
            ${isCurrent ? '<span class="text-[9px] bg-sky-500 text-white font-bold px-1.5 py-0.2 rounded-full uppercase tracking-wider">सक्रिय</span>' : ''}
          </div>
          <p class="text-[11px] text-slate-400 mt-0.5">दिनांक: <span class="text-slate-300 font-medium">${dateText}</span> | छात्र: <b class="text-sky-300 font-mono">${studCount}</b></p>
          ${rec.refLetter ? `<p class="text-[10px] text-slate-500 truncate mt-0.5" title="${rec.refLetter}">पत्रांक: ${rec.refLetter}</p>` : ''}
        </div>
        <div class="text-right shrink-0">
          <span class="text-sm font-extrabold text-amber-400 font-mono">₹${savings}</span>
          <div class="text-[10px] text-slate-500">व्यय: ₹${totalExp}</div>
        </div>
      </div>

      <div class="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs gap-2">
        <span class="text-[10px] text-slate-500 truncate">${updatedTime}</span>
        <div class="flex items-center gap-1.5 shrink-0">
          <button onclick="loadSavedReportRecord('${rec.id}')" class="px-2.5 py-1 bg-sky-600/25 hover:bg-sky-600 text-sky-200 hover:text-white rounded border border-sky-500/40 text-xs font-semibold transition flex items-center gap-1 active:scale-95" title="इस रिपोर्ट को प्रपत्र में लोड करें">
            <i data-feather="download" class="w-3 h-3"></i> <span>लोड करें</span>
          </button>
          <button onclick="cloneSavedReportRecord('${rec.id}')" class="p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 rounded transition" title="इस रिपोर्ट की प्रतिलिपि बनाकर नया माह शुरू करें">
            <i data-feather="copy" class="w-3.5 h-3.5"></i>
          </button>
          <button onclick="quickPrintReportRecord('${rec.id}')" class="p-1.5 text-slate-400 hover:text-emerald-400 hover:bg-slate-800 rounded transition" title="सीधा प्रिंट करें">
            <i data-feather="printer" class="w-3.5 h-3.5"></i>
          </button>
          <button onclick="deleteSavedReportRecord('${rec.id}')" class="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded transition" title="हटाएं">
            <i data-feather="trash-2" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      </div>
    `;
    container.appendChild(card);
  });

  if (window.feather) { try { feather.replace(); } catch (e) { } }
};

window.filterSavedDrawerList = function () {
  const q = document.getElementById('drawerSearchInput').value.toLowerCase().trim();
  if (!q) {
    renderSavedDrawerList(window.savedReportsCache);
    return;
  }
  const filtered = window.savedReportsCache.filter(r => {
    return (r.reportTitle && r.reportTitle.toLowerCase().includes(q)) ||
      (r.month && r.month.toLowerCase().includes(q)) ||
      (r.year && r.year.toString().includes(q)) ||
      (r.refLetter && r.refLetter.toLowerCase().includes(q)) ||
      (r.letterDate && r.letterDate.toLowerCase().includes(q));
  });
  renderSavedDrawerList(filtered);
};

// Load Saved Report into Document & Form
window.loadSavedReportRecord = function (recordId) {
  const target = window.savedReportsCache.find(r => r.id === recordId);
  if (target) {
    window.currentReport = JSON.parse(JSON.stringify(target));
    ensureClassMatrix();
    if (target.tableSizes) {
      localStorage.setItem('pms_monthly_table_sizes_v2', target.tableSizes);
      if (typeof restoreTableSizes === 'function') restoreTableSizes();
    }
    renderAll();
    syncMonthSelectorUI(target.month, target.year);
    saveToLocalStorage();
    toggleSavedDrawer(false);
    showToast(`माह ${target.month || ''} ${target.year || ''} की रिपोर्ट लोड की गई`, 'success');
  }
};

// Clone Report to start a new month easily
window.cloneSavedReportRecord = function (recordId) {
  const target = window.savedReportsCache.find(r => r.id === recordId);
  if (!target) return;

  const clone = JSON.parse(JSON.stringify(target));
  const now = new Date();
  const monthsHi = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितम्बर', 'अक्टूबर', 'नवम्बर', 'दिसम्बर'];
  const curMonth = monthsHi[now.getMonth()];
  const curYear = now.getFullYear();

  clone.id = `report_${curYear}_${Date.now().toString().slice(-6)}`;
  clone.reportTitle = `माह ${curMonth} ${curYear} की मासिक आख्या (प्रतिलिपि)`;
  clone.month = curMonth;
  clone.year = curYear;
  clone.letterDate = `${String(now.getDate()).padStart(2, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${curYear}`;
  clone.periodFrom = `01.${String(now.getMonth() + 1).padStart(2, '0')}.${curYear}`;
  clone.periodTo = `30.${String(now.getMonth() + 1).padStart(2, '0')}.${curYear}`;
  clone.updatedAt = new Date().toISOString();

  window.currentReport = clone;
  ensureClassMatrix();
  renderAll();
  saveToLocalStorage();
  toggleSavedDrawer(false);
  showToast(`माह ${target.month || ''} ${target.year || ''} से नए माह का प्रपत्र तैयार है`, 'success');
};

window.quickPrintReportRecord = function (recordId) {
  window.loadSavedReportRecord(recordId);
  setTimeout(() => {
    window.triggerPrintPDF();
  }, 300);
};

window.deleteSavedReportRecord = async function (recordId) {
  if (!confirm("क्या आप वाकई इस मासिक रिपोर्ट को हटाना चाहते हैं?")) return;

  if (isCloudConnected && db) {
    try {
      await deleteDoc(doc(db, COLLECTION_NAME, recordId));
    } catch (e) {
      console.error("Cloud delete error:", e);
    }
  }

  window.savedReportsCache = window.savedReportsCache.filter(r => r.id !== recordId);
  localStorage.setItem('pms_monthly_reports_archive', JSON.stringify(window.savedReportsCache));
  renderSavedDrawerList(window.savedReportsCache);
  const badge = document.getElementById('savedCountBadge');
  if (badge) badge.innerText = window.savedReportsCache.length;
  showToast("रिपोर्ट हटाई गई", 'info');
};

window.captureCompleteReportPayload = captureCompleteReportPayload;
