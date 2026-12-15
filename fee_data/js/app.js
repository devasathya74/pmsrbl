/**
 * School Fee Desk — Main Application Controller
 * Clean 3-Tab Architecture: Fee Desk (KPIs + Students + Collect Popup) | Due / WhatsApp | Settings
 */
const App = {
  activeView: 'desk',
  deskSubTab: 'students',
  duesSubTab: 'pending',
  settingsSubTab: 'general',
  kpiCollapsed: false,
  collectHeadTab: 'all',
  selectedCollectionStudent: null,
  selectedTuitionMonths: [],
  selectedTransportMonths: [],
  selectedOtherFees: [],
  selectedStudentIds: new Set(),
  _confirmResolver: null,

  init() {
    this.initTheme();
    this.populateClassFilters();
    this.bindNavigation();
    this.bindStudentFilters();
    this.bindGlobalSearch();
    this.bindCollectionSearch();
    this.bindKeyboardShortcuts();
    this.bindOutsideClicks();

    if (typeof Store !== 'undefined') {
      Store.init();
    }

    this.applySchoolBranding();

    const hashView = window.location.hash ? window.location.hash.replace('#', '') : '';
    const mapped = ['dashboard', 'students', 'collection'].includes(hashView) ? 'desk' : hashView;
    const validViews = ['desk', 'dues', 'receipts', 'settings'];
    this.switchView(validViews.includes(mapped) ? mapped : 'desk', false);
    if (hashView === 'collection') {
      this.openCollectFeeModal();
    }
  },

  // ===== THEME & BRANDING =====
  initTheme() {
    let theme = 'light';
    try {
      const saved = localStorage.getItem('pms_theme');
      if (saved === 'dark' || saved === 'light') theme = saved;
    } catch (e) {}
    document.documentElement.setAttribute('data-theme', theme);
  },

  toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'light';
    const next = current === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('pms_theme', next); } catch (e) {}
    if (this.activeView === 'desk' && this.deskSubTab === 'analytics' && typeof DashboardChartsModule !== 'undefined') {
      DashboardChartsModule.renderCharts();
    }
    this.toast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} theme.`, 'info', 1800);
  },

  applySchoolBranding() {
    const sbName = document.getElementById('sidebar-school-name');
    const mbName = document.getElementById('mobile-school-name');
    if (sbName) sbName.textContent = CONFIG.school.name;
    if (mbName) mbName.textContent = CONFIG.school.name;
  },

  // ===== UI FEEDBACK HELPERS =====
  toast(message, type = 'info', duration = 3200) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.2s ease';
      setTimeout(() => el.remove(), 220);
    }, duration);
  },

  showLoading(text = 'Syncing with Cloud Firestore...') {
    const overlay = document.getElementById('loading-overlay');
    const txt = document.getElementById('loading-text');
    if (txt) txt.textContent = text;
    if (overlay) overlay.style.display = 'flex';
  },

  hideLoading() {
    const overlay = document.getElementById('loading-overlay');
    if (overlay) overlay.style.display = 'none';
  },

  confirmDialog(title, messageHtml, okLabel = 'Confirm') {
    return new Promise((resolve) => {
      this._confirmResolver = resolve;
      const modal = document.getElementById('confirm-modal');
      document.getElementById('confirm-modal-title').textContent = title;
      document.getElementById('confirm-modal-message').innerHTML = messageHtml;
      document.getElementById('confirm-modal-ok-btn').textContent = okLabel;
      modal.classList.add('active');
    });
  },

  resolveConfirm(result) {
    document.getElementById('confirm-modal').classList.remove('active');
    if (this._confirmResolver) {
      const res = this._confirmResolver;
      this._confirmResolver = null;
      res(result);
    }
  },

  // ===== NAVIGATION =====
  bindNavigation() {
    document.querySelectorAll('.nav-item[data-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.switchView(btn.getAttribute('data-view'), true);
      });
    });

    window.addEventListener('hashchange', () => {
      const target = window.location.hash.replace('#', '');
      if (target && target !== this.activeView) {
        this.switchView(target, false);
      }
    });
  },

  switchView(viewName, pushHash = true) {
    if (['dashboard', 'students', 'collection'].includes(viewName)) viewName = 'desk';
    const valid = ['desk', 'dues', 'receipts', 'settings'];
    if (!valid.includes(viewName)) viewName = 'desk';
    this.activeView = viewName;

    document.querySelectorAll('.view-section').forEach(sec => {
      sec.classList.toggle('active', sec.id === `view-${viewName}`);
    });
    document.querySelectorAll('.nav-item[data-view], .mobile-nav-item[data-view]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-view') === viewName);
    });

    this.toggleMobileSidebar(false);
    if (pushHash) window.location.hash = viewName;

    this.renderCurrentView();
  },

  openReceiptBundles() {
    if (typeof ReceiptBundleModule !== 'undefined') {
      ReceiptBundleModule.scopedStudentIds = StudentsModule.selectedIds.size > 0
        ? new Set(StudentsModule.selectedIds)
        : null;
      const clsEl = document.getElementById('receipt-bundle-class-filter');
      if (clsEl && StudentsModule.classFilter && StudentsModule.classFilter !== 'all') {
        clsEl.value = StudentsModule.classFilter;
      }
    }
    this.switchView('receipts', true);
  },

  switchDeskSubTab(sub) {
    this.deskSubTab = sub;
    document.getElementById('desk-tab-students')?.classList.toggle('active', sub === 'students');
    document.getElementById('desk-tab-analytics')?.classList.toggle('active', sub === 'analytics');
    const stuPanel = document.getElementById('desk-panel-students');
    const anaPanel = document.getElementById('desk-panel-analytics');
    if (stuPanel) stuPanel.style.display = sub === 'students' ? 'block' : 'none';
    if (anaPanel) anaPanel.style.display = sub === 'analytics' ? 'block' : 'none';
    if (sub === 'analytics' && typeof DashboardChartsModule !== 'undefined') {
      setTimeout(() => DashboardChartsModule.renderCharts(), 40);
    }
  },

  toggleMobileSidebar(open) {
    const sidebar = document.getElementById('app-sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    if (!sidebar || !overlay) return;
    const isOpen = typeof open === 'boolean' ? open : !sidebar.classList.contains('mobile-open');
    sidebar.classList.toggle('mobile-open', isOpen);
    overlay.classList.toggle('active', isOpen);
  },

  refreshActiveView(silent = false) {
    // Avoid disrupting open modals or active typing during live snapshot updates
    if (silent && document.querySelector('.modal-overlay.active')) return;
    const active = document.activeElement;
    if (silent && active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA') && active.value.length > 0) {
      return;
    }
    this.renderCurrentView();
  },

  renderCurrentView() {
    this.updateSidebarBadges();
    switch (this.activeView) {
      case 'desk':
        this.renderDashboard();
        StudentsModule.renderView();
        break;
      case 'dues':
        this.renderDuesView();
        break;
      case 'receipts':
        if (typeof ReceiptBundleModule !== 'undefined') ReceiptBundleModule.renderView();
        break;
      case 'settings':
        this.renderSettingsView();
        break;
    }
    if (document.getElementById('collect-fee-modal')?.classList.contains('active') && this.selectedCollectionStudent) {
      this.selectStudentForCollection(this.selectedCollectionStudent.id, false);
    }
  },

  updateSidebarBadges() {
    const students = Store.getStudents();
    const payments = Store.getPayments();
    const overrides = Store.getClassOverrides();
    const curIdx = FeeEngine.getCurrentSessionMonthIndex();

    const stuBadge = document.getElementById('sidebar-students-count');
    if (stuBadge) stuBadge.textContent = students.length;

    let dueCount = 0;
    students.forEach(s => {
      const sum = FeeEngine.calculateStudentFee(s, payments, overrides, [], curIdx);
      if (sum.totalPendingAmount > 0) dueCount++;
    });

    const duesBadge = document.getElementById('sidebar-dues-count');
    if (duesBadge) {
      duesBadge.textContent = dueCount;
      duesBadge.style.display = dueCount > 0 ? 'inline-block' : 'none';
    }
  },

  populateClassFilters() {
    ['defaulter-class-filter', 'receipt-bundle-class-filter'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.innerHTML = '<option value="">All Classes</option>' +
        CONFIG.classes.map(c => `<option value="${c.name}">${c.name}</option>`).join('');
    });
  },

  bindStudentFilters() {
    const stuSearch = document.getElementById('student-search-input');
    if (stuSearch && !stuSearch._bound) {
      stuSearch.addEventListener('input', () => StudentsModule.renderView());
      stuSearch._bound = true;
    }

    const applyDue = () => this.renderDuesView();
    ['defaulter-search-input', 'defaulter-class-filter'].forEach(id => {
      const el = document.getElementById(id);
      if (el && !el._bound) {
        el.addEventListener(id.includes('search') ? 'input' : 'change', applyDue);
        el._bound = true;
      }
    });
  },

  bindOutsideClicks() {
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.action-menu-wrap')) {
        document.querySelectorAll('.action-menu.active').forEach(m => m.classList.remove('active'));
      }
      if (!e.target.closest('.quick-search')) {
        document.getElementById('global-search-dropdown')?.classList.remove('active');
      }
      if (!e.target.closest('.collect-modal-search-wrap')) {
        document.getElementById('collection-search-dropdown')?.classList.remove('active');
      }
    });
  },

  bindKeyboardShortcuts() {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const activeModals = document.querySelectorAll('.modal-overlay.active');
        if (activeModals.length > 0) {
          const topModal = activeModals[activeModals.length - 1];
          if (topModal.id === 'confirm-modal') this.resolveConfirm(false);
          else if (topModal.id === 'collect-fee-modal') this.closeCollectFeeModal();
          else topModal.classList.remove('active');
          return;
        }
        document.getElementById('student-drawer')?.classList.remove('active');
        this.toggleCommandPalette(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        this.toggleCommandPalette(true);
      }
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        if (document.getElementById('collect-fee-modal')?.classList.contains('active')) {
          document.getElementById('collection-quick-search-input')?.focus();
        } else {
          this.toggleCommandPalette(true);
        }
      }
    });
  },

  // ===== 1. DASHBOARD =====
  renderDashboard() {
    const students = Store.getStudents().filter(s => s.status === 'Active');
    const payments = Store.getPayments().filter(p => FeeEngine.isCoreFeePayment(p));
    const classOverrides = Store.getClassOverrides();
    const curMonthIdx = FeeEngine.getCurrentSessionMonthIndex();
    const curMonth = FeeEngine.getCurrentSessionMonth();

    const todayStr = new Date().toISOString().split('T')[0];
    const todayPayments = payments.filter(p => String(p.createdAt || '').startsWith(todayStr));
    const todayTotals = FeeEngine.splitCollectionTotals(todayPayments);
    const sessionTotals = FeeEngine.splitCollectionTotals(payments);

    let totalPending = 0;
    let schoolPending = 0;
    let transportPending = 0;
    let transportStudentCount = 0;
    const summaryMap = new Map();
    students.forEach(s => {
      const sum = FeeEngine.calculateStudentFee(s, payments, classOverrides, [], curMonthIdx);
      summaryMap.set(s.id, sum);
      totalPending += sum.totalPendingAmount;
      schoolPending += (sum.monthlyFeePendingTotal + sum.admissionFeePendingTotal);
      transportPending += sum.transportFeePendingTotal;
      if (sum.transport?.isAvailed) transportStudentCount++;
    });

    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setTxt('dashboard-subtitle', `Session 2026–27 · Dues till ${curMonth.name.slice(0, 3)}`);
    setTxt('kpi-summary-pill', `Today ₹${todayTotals.total.toLocaleString('en-IN')} · ${students.length} Students`);
    setTxt('kpi-pending-label', `Pending Dues (Till ${curMonth.name.slice(0, 3)})`);
    setTxt('kpi-total-students', students.length.toLocaleString('en-IN'));
    setTxt('kpi-transport-students', `${transportStudentCount} on Transport`);
    setTxt('kpi-school-collection', '₹' + sessionTotals.school.toLocaleString('en-IN'));
    setTxt('kpi-school-today', `Today: ₹${todayTotals.school.toLocaleString('en-IN')}`);
    setTxt('kpi-transport-collection', '₹' + sessionTotals.transport.toLocaleString('en-IN'));
    setTxt('kpi-transport-today', `Today: ₹${todayTotals.transport.toLocaleString('en-IN')}`);
    setTxt('kpi-total-collection', '₹' + sessionTotals.total.toLocaleString('en-IN'));
    setTxt('kpi-today-collection', `Today: ₹${todayTotals.total.toLocaleString('en-IN')}`);
    setTxt('kpi-total-pending', '₹' + totalPending.toLocaleString('en-IN'));
    setTxt('kpi-pending-split', `School: ₹${schoolPending.toLocaleString('en-IN')} · Bus: ₹${transportPending.toLocaleString('en-IN')}`);

    // Recent Payments
    const recentEl = document.getElementById('dashboard-recent-payments');
    if (recentEl) {
      const recent = [...payments]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 7);

      if (recent.length === 0) {
        recentEl.innerHTML = `<div class="empty-state" style="padding:1.5rem 0;">No payments recorded yet.</div>`;
      } else {
        recentEl.innerHTML = recent.map(p => {
          const s = Store.getStudentById(p.studentId);
          const isTrans = FeeEngine.isTransportPayment(p);
          const headLabel = isTrans ? 'Transport Fee' : (String(p.feeType || '').toUpperCase() === 'ADMISSION' ? 'School Admission' : 'School Tuition');
          return `
            <div class="recent-pay-item">
              <div>
                <strong>${StudentsModule._esc(s ? s.name : 'Student')}</strong>
                <div style="font-size:0.74rem;color:var(--text-muted);">
                  <span class="badge ${isTrans ? 'badge-warning' : 'badge-success'}" style="font-size:0.65rem;padding:1px 5px;">${headLabel}</span>
                  ${p.monthKey ? `(${StudentsModule._esc(p.monthKey)})` : ''} · ${StudentsModule._esc(p.paymentMode)}
                </div>
              </div>
              <div style="text-align:right;">
                <strong class="${isTrans ? 'text-info' : 'text-success'} tabular">₹${Number(p.amount || 0).toLocaleString('en-IN')}</strong>
                <div style="font-size:0.72rem;color:var(--text-muted);">${new Date(p.createdAt).toLocaleDateString('en-IN')}</div>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    // Class Summary Table (School vs Transport vs Total Collected)
    const tbody = document.getElementById('dashboard-class-summary-tbody');
    if (tbody) {
      let grandStu = 0, grandPaid = 0, grandSchool = 0, grandTrans = 0, grandPend = 0;
      const rows = CONFIG.classes.map(c => {
        const clsStudents = students.filter(s => FirebaseService.normalizeClassName(s.className) === c.name);
        if (clsStudents.length === 0) return '';
        let paidCnt = 0, pendingSum = 0;
        const clsStuIds = new Set();

        clsStudents.forEach(s => {
          clsStuIds.add(s.id);
          const sum = summaryMap.get(s.id);
          if (sum && sum.totalPendingAmount === 0) paidCnt++;
          if (sum) pendingSum += sum.totalPendingAmount;
        });

        const clsTotals = FeeEngine.splitCollectionTotals(payments.filter(p => clsStuIds.has(p.studentId)));
        grandStu += clsStudents.length;
        grandPaid += paidCnt;
        grandSchool += clsTotals.school;
        grandTrans += clsTotals.transport;
        grandPend += pendingSum;

        return `
          <tr>
            <td><strong>${c.name}</strong></td>
            <td class="tabular">${clsStudents.length}</td>
            <td><span class="badge badge-success tabular">${paidCnt}</span></td>
            <td><span class="badge badge-danger tabular">${clsStudents.length - paidCnt}</span></td>
            <td class="tabular text-success" style="text-align:right;font-weight:700;">₹${clsTotals.school.toLocaleString('en-IN')}</td>
            <td class="tabular text-info" style="text-align:right;font-weight:700;">₹${clsTotals.transport.toLocaleString('en-IN')}</td>
            <td class="tabular" style="text-align:right;font-weight:800;">₹${clsTotals.total.toLocaleString('en-IN')}</td>
            <td class="tabular" style="text-align:right;"><strong class="${pendingSum > 0 ? 'text-danger' : 'text-success'}">₹${pendingSum.toLocaleString('en-IN')}</strong></td>
          </tr>
        `;
      }).filter(Boolean).join('');

      const totalRow = rows ? `
        <tr style="background:var(--surface-2);font-weight:800;border-top:2px solid var(--border);">
          <td>Total</td>
          <td class="tabular">${grandStu}</td>
          <td class="tabular text-success">${grandPaid}</td>
          <td class="tabular text-danger">${grandStu - grandPaid}</td>
          <td class="tabular text-success" style="text-align:right;">₹${grandSchool.toLocaleString('en-IN')}</td>
          <td class="tabular text-info" style="text-align:right;">₹${grandTrans.toLocaleString('en-IN')}</td>
          <td class="tabular" style="text-align:right;">₹${(grandSchool + grandTrans).toLocaleString('en-IN')}</td>
          <td class="tabular text-danger" style="text-align:right;">₹${grandPend.toLocaleString('en-IN')}</td>
        </tr>
      ` : '';

      tbody.innerHTML = (rows + totalRow) || `<tr><td colspan="8" style="text-align:center;padding:1.5rem;color:var(--text-muted);">No student records loaded yet.</td></tr>`;
    }

    if (this.deskSubTab === 'analytics' && typeof DashboardChartsModule !== 'undefined') {
      setTimeout(() => DashboardChartsModule.renderCharts(), 50);
    }
  },

  openReportsTab() {
    this.switchView('settings', true);
    this.switchSettingsSubTab('reports');
  },

  toggleKpiCollapse() {
    this.kpiCollapsed = !this.kpiCollapsed;
    const wrap = document.getElementById('kpi-grid-wrap');
    const btn = document.getElementById('kpi-collapse-btn');
    if (wrap) wrap.style.display = this.kpiCollapsed ? 'none' : 'block';
    if (btn) btn.textContent = this.kpiCollapsed ? 'Show ▾' : 'Hide ▴';
  },

  openToolsModal() {
    document.getElementById('desk-tools-modal')?.classList.add('active');
  },

  closeToolsModal() {
    document.getElementById('desk-tools-modal')?.classList.remove('active');
  },

  setCollectHeadTab(tab) {
    this.collectHeadTab = ['tuition', 'transport', 'admission'].includes(tab) ? tab : 'all';
    document.querySelectorAll('#collect-head-tabs .pill-switch-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.head === this.collectHeadTab);
    });
    const tWrap = document.getElementById('collect-tuition-wrap');
    const trWrap = document.getElementById('collection-transport-section');
    const aWrap = document.getElementById('collect-admission-wrap');
    if (tWrap) tWrap.style.display = (this.collectHeadTab === 'all' || this.collectHeadTab === 'tuition') ? 'block' : 'none';
    if (trWrap) trWrap.style.display = (this.collectHeadTab === 'all' || this.collectHeadTab === 'transport') ? 'block' : 'none';
    if (aWrap) aWrap.style.display = (this.collectHeadTab === 'all' || this.collectHeadTab === 'admission') ? 'block' : 'none';
  },

  // ===== 2. COLLECT FEE POPUP WORKSTATION =====
  openFeeCollectionForStudent(studentId) {
    this.openCollectFeeModal(studentId);
  },

  openCollectFeeModal(studentId = null, preselectMonthKey = null, feeScope = 'all') {
    const modal = document.getElementById('collect-fee-modal');
    if (!modal) return;

    const receiptInput = document.getElementById('collection-receipt-input');
    if (receiptInput) receiptInput.value = '';

    if (studentId) {
      this.selectStudentForCollection(studentId, true);
    } else if (this.selectedCollectionStudent) {
      this.selectStudentForCollection(this.selectedCollectionStudent.id, true);
    } else {
      const students = Store.getStudents();
      if (students.length > 0) {
        this.selectStudentForCollection(students[0].id, true);
      } else {
        this.renderFeeCollection();
      }
    }

    if (preselectMonthKey && this._activeFeeSummary) {
      const keyUpper = String(preselectMonthKey).toUpperCase();
      if (feeScope === 'all' || feeScope === 'tuition') {
        const tm = this._activeFeeSummary.monthlyLedger.find(m => m.monthKey === keyUpper && !m.isExempt && m.balance > 0);
        if (tm) this.selectedTuitionMonths.push({ monthKey: tm.monthKey, amount: tm.balance });
      }
      if (feeScope === 'all' || feeScope === 'transport') {
        const tr = this._activeFeeSummary.transport?.ledger?.find(m => m.monthKey === keyUpper && m.status !== 'Nil' && m.status !== 'Not Applicable' && m.balance > 0);
        if (tr) this.selectedTransportMonths.push({ monthKey: tr.monthKey, amount: tr.balance });
      }
      this.selectStudentForCollection(this.selectedCollectionStudent.id, false);
    }

    this.setCollectHeadTab(feeScope === 'tuition' ? 'tuition' : (feeScope === 'transport' ? 'transport' : 'all'));
    modal.classList.add('active');
    this.validateReceiptInput();

    setTimeout(() => {
      if (this.selectedCollectionStudent) {
        document.getElementById('collection-receipt-input')?.focus();
      } else {
        document.getElementById('collection-quick-search-input')?.focus();
      }
    }, 60);
  },

  closeCollectFeeModal() {
    document.getElementById('collect-fee-modal')?.classList.remove('active');
  },

  renderFeeCollection() {
    const emptyEl = document.getElementById('collection-empty-prompt');
    const workEl = document.getElementById('collection-workstation-content');
    const paybarEl = document.getElementById('collect-sticky-paybar');

    if (!this.selectedCollectionStudent) {
      const students = Store.getStudents();
      if (students.length > 0) {
        this.selectStudentForCollection(students[0].id);
        return;
      }
      if (emptyEl) emptyEl.style.display = 'block';
      if (workEl) workEl.style.display = 'none';
      if (paybarEl) paybarEl.style.display = 'none';
      return;
    }

    if (emptyEl) emptyEl.style.display = 'none';
    if (workEl) workEl.style.display = 'block';
    if (paybarEl) paybarEl.style.display = 'flex';
    this.selectStudentForCollection(this.selectedCollectionStudent.id, false);
  },

  _formatMonthReceipts(paymentsList) {
    if (!Array.isArray(paymentsList) || paymentsList.length === 0) return '';
    const unique = [...new Set(
      paymentsList
        .map(p => String(p.receiptNo || '').trim())
        .filter(Boolean)
    )];
    if (unique.length === 0) return '';
    return unique.map(r => `#${StudentsModule._esc(r)}`).join(', ');
  },

  _getStudentReceiptGroups(studentId, allPayments) {
    const list = (allPayments || Store.getPayments())
      .filter(p => p && p.studentId === studentId && FeeEngine.isCoreFeePayment(p));
    const map = new Map();
    list.forEach(p => {
      const rcpt = String(p.receiptNo || '').trim();
      const key = rcpt || p.id;
      if (!map.has(key)) {
        const dt = p.createdAt ? new Date(p.createdAt) : null;
        map.set(key, {
          receiptNo: rcpt || 'N/A',
          rawRcpt: rcpt,
          fallbackId: p.id,
          amount: 0,
          ts: dt && !isNaN(dt.getTime()) ? dt.getTime() : 0,
          dateLabel: dt && !isNaN(dt.getTime()) ? dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }) : ''
        });
      }
      const g = map.get(key);
      g.amount += Number(p.amount || 0);
    });
    return Array.from(map.values()).sort((a, b) => b.ts - a.ts);
  },

  selectStudentForCollection(studentId, resetSelection = true) {
    const student = Store.getStudentById(studentId);
    if (!student) return;

    const changedStudent = !this.selectedCollectionStudent || this.selectedCollectionStudent.id !== student.id;
    this.selectedCollectionStudent = student;

    if (changedStudent || resetSelection) {
      this.selectedTuitionMonths = [];
      this.selectedTransportMonths = [];
      this.selectedOtherFees = [];
      const notesEl = document.getElementById('collection-notes-input');
      if (notesEl) notesEl.value = '';
    }

    const emptyEl = document.getElementById('collection-empty-prompt');
    const workEl = document.getElementById('collection-workstation-content');
    const paybarEl = document.getElementById('collect-sticky-paybar');
    if (emptyEl) emptyEl.style.display = 'none';
    if (workEl) workEl.style.display = 'block';
    if (paybarEl) paybarEl.style.display = 'flex';

    const payments = Store.getPayments();
    const overrides = Store.getClassOverrides();
    const feeSummary = FeeEngine.calculateStudentFee(student, payments, overrides, [], 12);
    this._activeFeeSummary = feeSummary;

    // 1. Compact Student Banner + Previous Receipts Strip
    const concLabel = CONFIG.primaryConcessions[student.concessionType]?.label || 'None';
    const prevReceipts = this._getStudentReceiptGroups(student.id, payments);
    const prevReceiptsHtml = prevReceipts.length > 0
      ? `
        <div class="prev-receipts-strip">
          <span class="prev-receipts-label">Prev Receipts:</span>
          <div class="prev-receipts-chips">
            ${prevReceipts.slice(0, 6).map(g => `
              <button type="button" class="prev-rcpt-chip" data-sid="${StudentsModule._esc(student.id)}" data-rcpt="${StudentsModule._esc(g.rawRcpt)}" data-pid="${StudentsModule._esc(g.fallbackId)}" onclick="ReceiptModule.openReceiptByGroup(this.dataset.sid, this.dataset.rcpt, this.dataset.pid)" title="Tap to view receipt #${StudentsModule._esc(g.receiptNo)}">
                <strong>#${StudentsModule._esc(g.receiptNo)}</strong> · ₹${g.amount.toLocaleString('en-IN')}${g.dateLabel ? ` · ${g.dateLabel}` : ''}
              </button>
            `).join('')}
          </div>
        </div>
      `
      : '';
    const cardEl = document.getElementById('collection-student-card');
    if (cardEl) {
      cardEl.innerHTML = `
        <div class="student-banner">
          <div>
            <div class="student-banner-name">${StudentsModule._esc(student.name)}</div>
            <div class="student-banner-meta">
              ${StudentsModule._esc(student.className)} (${StudentsModule._esc(student.section || 'A')}) ·
              ADM: <strong>${StudentsModule._esc(student.admissionNo || '—')}</strong> ·
              Father: ${StudentsModule._esc(student.fatherName || '—')} ·
              Mob: ${StudentsModule._esc(student.guardianMobile || '—')}
            </div>
            <div class="student-banner-badges">
              <span class="badge badge-primary">Monthly: ₹${feeSummary.finalMonthlyPayable}</span>
              ${student.concessionType !== 'NONE' ? `<span class="badge badge-secondary">${StudentsModule._esc(concLabel)}</span>` : ''}
              ${student.customMonthlyFee != null ? `<span class="badge badge-warning">Custom ₹${student.customMonthlyFee}/mo</span>` : ''}
              ${student.transportRequired ? `<span class="badge badge-warning">Transport ₹${feeSummary.transport.monthlyRate}/mo</span>` : ''}
              ${feeSummary.startMonthIdx > 1 ? `<span class="badge badge-secondary">Fees from ${feeSummary.startMonthName}</span>` : ''}
              ${feeSummary.admissionFee.isWaived ? `<span class="badge badge-success">Adm Exempt</span>` : ''}
            </div>
            <div class="student-banner-actions">
              <button type="button" class="btn btn-xs btn-secondary" onclick="StudentsModule.openEditModal('${student.id}')">Edit Profile</button>
              <button type="button" class="btn btn-xs btn-secondary" onclick="StudentsModule.openDiscountModal('${student.id}')">Discounts & Waivers</button>
              <button type="button" class="btn btn-xs btn-secondary" onclick="StudentsModule.openDrawer('${student.id}')">Full Ledger</button>
              ${feeSummary.totalPendingAmount > 0 ? `<button type="button" class="btn btn-xs btn-whatsapp" onclick="WhatsAppModule.openReminderPreview('${student.id}')">WhatsApp Due</button>` : ''}
            </div>
          </div>
          <div style="text-align:right;">
            <span class="kpi-label">Session Balance</span>
            <strong style="font-size:1.35rem;" class="${feeSummary.totalPendingAmount > 0 ? 'text-danger' : 'text-success'}">
              ₹${feeSummary.totalPendingAmount.toLocaleString('en-IN')}
            </strong>
          </div>
        </div>
        ${prevReceiptsHtml}
      `;
    }

    // 2. Tuition Month Grid
    const monthGrid = document.getElementById('collection-month-grid');
    if (monthGrid) {
      monthGrid.innerHTML = feeSummary.monthlyLedger.map(m => {
        const isSelected = this.selectedTuitionMonths.some(x => x.monthKey === m.monthKey);
        const stateCls = m.isExempt ? 'exempt' : (m.status === 'Paid' ? 'paid' : (m.status === 'Waived' ? 'waived' : (isSelected ? 'selected' : '')));
        const clickAttr = (!m.isExempt && m.status !== 'Paid' && m.status !== 'Waived')
          ? `onclick="App.toggleTuitionMonth('${m.monthKey}', ${m.balance})"`
          : '';
        const rcptText = !m.isExempt ? this._formatMonthReceipts(m.payments) : '';

        return `
          <div class="month-card ${stateCls}" ${clickAttr}>
            <div class="month-card-top">
              <span>${m.monthName.slice(0, 3)}</span>
              ${m.status === 'Paid'
                ? `<button type="button" class="undo-mini-btn" title="Unmark ${m.monthName}" onclick="event.stopPropagation(); App.unmarkMonth('${student.id}', '${m.monthKey}', 'MONTHLY')">↺</button>`
                : (isSelected ? '<span style="color:var(--primary);">✓</span>' : '')}
            </div>
            <div class="month-card-amount">
              ${m.isExempt ? '₹0' : (m.status === 'Paid' ? `₹${m.paid}` : `₹${m.balance}`)}
            </div>
            <div class="month-card-status ${m.status === 'Paid' ? 'text-success' : (m.isExempt ? '' : 'text-warning')}">
              ${m.isExempt ? 'Nil' : (m.status === 'Paid' ? 'Paid ✓' : (m.status === 'Partially Paid' ? `Due (Paid ₹${m.paid})` : m.status))}
            </div>
            ${rcptText ? `<div class="month-rcpt-tag" title="Receipt No: ${rcptText}">Rcpt ${rcptText}</div>` : ''}
          </div>
        `;
      }).join('');
    }

    // 3. Transport Section
    const transSection = document.getElementById('collection-transport-section');
    if (transSection) {
      if (!feeSummary.transport.isAvailed) {
        transSection.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.75rem;">
            <div>
              <strong style="font-size:0.94rem;">Transport Fee</strong>
              <span class="card-hint">Not enrolled in school bus / van service</span>
            </div>
            <button type="button" class="btn btn-xs btn-secondary" onclick="StudentsModule.openTransportEditModal('${student.id}')">Enable Transport</button>
          </div>
        `;
      } else {
        transSection.innerHTML = `
          <div class="card-header">
            <div>
              <h3 class="card-title">Transport Fee (₹${feeSummary.transport.monthlyRate}/mo)</h3>
              <span class="card-hint">${student.transportRoute ? StudentsModule._esc(student.transportRoute) : 'Click pending months to collect transport fee'}</span>
            </div>
            <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
              <button type="button" class="btn btn-xs btn-secondary" onclick="StudentsModule.openTransportEditModal('${student.id}')">Setup</button>
              <button type="button" class="btn btn-xs btn-primary" onclick="App.selectDueTransportUpToCurrent()">Select Due</button>
              <button type="button" class="btn btn-xs btn-secondary" onclick="App.clearTransportSelection()">Clear</button>
            </div>
          </div>
          <div class="month-grid">
            ${feeSummary.transport.ledger.map(tm => {
              const isSel = this.selectedTransportMonths.some(x => x.monthKey === tm.monthKey);
              const isNA = tm.status === 'Not Applicable' || tm.status === 'Waived' || tm.status === 'Nil' || tm.status === 'Exempt';
              const stateCls = isNA ? 'exempt' : (tm.status === 'Paid' ? 'paid' : (isSel ? 'selected' : ''));
              const clickAttr = (!isNA && tm.status !== 'Paid')
                ? `onclick="App.toggleTransportMonth('${tm.monthKey}', ${tm.balance})"`
                : '';

              const statusLabel = tm.status === 'Nil' ? (tm.isJuneVacation ? 'Nil (Jun)' : 'Nil') : (tm.status === 'Not Applicable' ? 'N/A' : (tm.status === 'Paid' ? 'Paid ✓' : tm.status));
              const trRcpt = !isNA ? this._formatMonthReceipts(tm.payments) : '';
              return `
                <div class="month-card ${stateCls}" ${clickAttr}>
                  <div class="month-card-top">
                    <span>${tm.monthName.slice(0, 3)}</span>
                    ${tm.status === 'Paid'
                      ? `<button type="button" class="undo-mini-btn" title="Unmark ${tm.monthName} Transport" onclick="event.stopPropagation(); App.unmarkMonth('${student.id}', '${tm.monthKey}', 'TRANSPORT')">↺</button>`
                      : (isSel ? '<span style="color:var(--primary);">✓</span>' : '')}
                  </div>
                  <div class="month-card-amount">${tm.status === 'Nil' ? '₹0' : (isNA ? '—' : `₹${tm.status === 'Paid' ? tm.paid : tm.balance}`)}</div>
                  <div class="month-card-status ${tm.status === 'Paid' ? 'text-success' : ''}">${statusLabel}</div>
                  ${trRcpt ? `<div class="month-rcpt-tag" title="Receipt No: ${trRcpt}">Rcpt ${trRcpt}</div>` : ''}
                </div>
              `;
            }).join('')}
          </div>
        `;
      }
    }

    // 4. Admission Fee (Diary & Fee Card removed from collection)
    const otherGrid = document.getElementById('collection-other-fees-grid');
    if (otherGrid) {
      const otherItems = [
        {
          feeType: 'ADMISSION',
          label: 'Admission Fee',
          status: feeSummary.admissionFee.status,
          isWaived: feeSummary.admissionFee.isWaived,
          sub: feeSummary.admissionFee.isWaived ? feeSummary.admissionFee.waiverReason : 'One-Time Admission',
          balance: feeSummary.admissionFee.balance,
          paid: feeSummary.admissionFee.paid,
          rcptText: this._formatMonthReceipts(feeSummary.admissionFee.payments)
        }
      ];

      otherGrid.innerHTML = otherItems.map(item => {
        const isPaid = item.status === 'Paid';
        const isSel = this.selectedOtherFees.some(x => x.feeType === item.feeType);
        const cls = item.isWaived ? 'waived' : (isPaid ? 'paid' : (isSel ? 'selected' : ''));
        const clickAttr = (!item.isWaived && !isPaid && item.balance > 0)
          ? `onclick="App.toggleOtherFee('${item.feeType}', ${item.balance}, '${item.label}')"`
          : '';

        return `
          <div class="other-fee-card ${cls}" ${clickAttr}>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.25rem;">
              <strong style="font-size:0.88rem;">${item.label}</strong>
              ${isPaid
                ? `<button type="button" class="undo-mini-btn" title="Unmark ${item.label}" onclick="event.stopPropagation(); App.unmarkOther('${student.id}', '${item.feeType}')">↺</button>`
                : (isSel ? '<span style="color:var(--primary);font-weight:800;">✓</span>' : '')}
            </div>
            <div style="font-size:1.05rem;font-weight:800;font-family:var(--font-mono);">
              ${item.isWaived ? '₹0' : `₹${isPaid ? item.paid : item.balance}`}
            </div>
            <div style="font-size:0.74rem;color:var(--text-muted);margin-top:2px;">
              ${item.isWaived ? 'Waived' : (isPaid ? 'Paid ✓' : item.sub)}
            </div>
            ${item.rcptText ? `<div class="month-rcpt-tag" title="Receipt No: ${item.rcptText}">Rcpt ${item.rcptText}</div>` : ''}
          </div>
        `;
      }).join('');
    }

    document.getElementById('collection-total-due').textContent = '₹' + feeSummary.totalPendingAmount.toLocaleString('en-IN');
    this.updateCheckoutDock();
  },

  toggleTuitionMonth(monthKey, amount) {
    const idx = this.selectedTuitionMonths.findIndex(m => m.monthKey === monthKey);
    if (idx !== -1) this.selectedTuitionMonths.splice(idx, 1);
    else this.selectedTuitionMonths.push({ monthKey, amount: Number(amount) });
    this.selectStudentForCollection(this.selectedCollectionStudent.id, false);
  },

  selectDueUpToCurrentMonth() {
    if (!this._activeFeeSummary) return;
    const curIdx = FeeEngine.getCurrentSessionMonthIndex();
    this.selectedTuitionMonths = this._activeFeeSummary.monthlyLedger
      .filter(m => !m.isExempt && m.monthIndex <= curIdx && (m.status === 'Pending' || m.status === 'Partially Paid') && m.balance > 0)
      .map(m => ({ monthKey: m.monthKey, amount: m.balance }));
    this.selectStudentForCollection(this.selectedCollectionStudent.id, false);
  },

  selectAllDueMonths() {
    if (!this._activeFeeSummary) return;
    this.selectedTuitionMonths = this._activeFeeSummary.monthlyLedger
      .filter(m => !m.isExempt && (m.status === 'Pending' || m.status === 'Partially Paid') && m.balance > 0)
      .map(m => ({ monthKey: m.monthKey, amount: m.balance }));
    this.selectStudentForCollection(this.selectedCollectionStudent.id, false);
  },

  clearMonthSelection() {
    this.selectedTuitionMonths = [];
    this.selectStudentForCollection(this.selectedCollectionStudent.id, false);
  },

  toggleTransportMonth(monthKey, amount) {
    const idx = this.selectedTransportMonths.findIndex(m => m.monthKey === monthKey);
    if (idx !== -1) this.selectedTransportMonths.splice(idx, 1);
    else this.selectedTransportMonths.push({ monthKey, amount: Number(amount) });
    this.selectStudentForCollection(this.selectedCollectionStudent.id, false);
  },

  selectDueTransportUpToCurrent() {
    if (!this._activeFeeSummary?.transport?.isAvailed) return;
    const curIdx = FeeEngine.getCurrentSessionMonthIndex();
    this.selectedTransportMonths = this._activeFeeSummary.transport.ledger
      .filter(m => m.monthIndex <= curIdx && (m.status === 'Pending' || m.status === 'Partially Paid') && m.balance > 0)
      .map(m => ({ monthKey: m.monthKey, amount: m.balance }));
    this.selectStudentForCollection(this.selectedCollectionStudent.id, false);
  },

  clearTransportSelection() {
    this.selectedTransportMonths = [];
    this.selectStudentForCollection(this.selectedCollectionStudent.id, false);
  },

  toggleOtherFee(feeType, amount, label) {
    const idx = this.selectedOtherFees.findIndex(x => x.feeType === feeType);
    if (idx !== -1) this.selectedOtherFees.splice(idx, 1);
    else this.selectedOtherFees.push({ feeType, amount: Number(amount), label });
    this.selectStudentForCollection(this.selectedCollectionStudent.id, false);
  },

  updateCheckoutDock() {
    const tTotal = this.selectedTuitionMonths.reduce((s, x) => s + x.amount, 0);
    const trTotal = this.selectedTransportMonths.reduce((s, x) => s + x.amount, 0);
    const oTotal = this.selectedOtherFees.reduce((s, x) => s + x.amount, 0);
    const grandTotal = tTotal + trTotal + oTotal;
    const count = this.selectedTuitionMonths.length + this.selectedTransportMonths.length + this.selectedOtherFees.length;

    const badge = document.getElementById('collection-selected-count-badge');
    if (badge) badge.textContent = `${count} Selected`;

    const amountInput = document.getElementById('collection-amount-input');
    if (amountInput) amountInput.value = grandTotal > 0 ? grandTotal : '';

    // Auto-Nil preview notice when student has no prior payments and earliest selected month > April
    const noticeEl = document.getElementById('collection-autonil-notice');
    if (noticeEl && this._activeFeeSummary) {
      const hasPriorPayments = Boolean(this._activeFeeSummary.firstPaidMonthIdx);
      const selectedIndices = [
        ...this.selectedTuitionMonths.map(x => CONFIG.months.find(m => m.key === x.monthKey)?.index),
        ...this.selectedTransportMonths.map(x => CONFIG.months.find(m => m.key === x.monthKey)?.index)
      ].filter(Boolean);
      const earliestSelIdx = selectedIndices.length > 0 ? Math.min(...selectedIndices) : null;

      if (!hasPriorPayments && this._activeFeeSummary.startMonthIdx === 1 && earliestSelIdx && earliestSelIdx > 1) {
        const priorNames = CONFIG.months.filter(m => m.index < earliestSelIdx).map(m => m.name.slice(0, 3));
        const rangeLabel = priorNames.length > 1 ? `${priorNames[0]}–${priorNames[priorNames.length - 1]}` : priorNames[0];
        noticeEl.textContent = `ℹ️ First payment starts in ${CONFIG.months.find(m => m.index === earliestSelIdx)?.name}: Prior months ${rangeLabel} will auto-set to Nil.`;
        noticeEl.style.display = 'block';
      } else {
        noticeEl.style.display = 'none';
      }
    }

    const breakdownEl = document.getElementById('collection-dock-breakdown');
    if (breakdownEl) {
      if (count === 0) {
        breakdownEl.innerHTML = `<div class="dock-empty-hint">Select months or fees on the left to add to receipt.</div>`;
      } else {
        const rows = [];
        if (this.selectedTuitionMonths.length > 0) {
          rows.push(`<div class="dock-breakdown-row"><span>Tuition (${this.selectedTuitionMonths.map(x => x.monthKey).join(', ')})</span><strong>₹${tTotal.toLocaleString('en-IN')}</strong></div>`);
        }
        if (this.selectedTransportMonths.length > 0) {
          rows.push(`<div class="dock-breakdown-row"><span>Transport (${this.selectedTransportMonths.map(x => x.monthKey).join(', ')})</span><strong>₹${trTotal.toLocaleString('en-IN')}</strong></div>`);
        }
        this.selectedOtherFees.forEach(o => {
          rows.push(`<div class="dock-breakdown-row"><span>${o.label}</span><strong>₹${o.amount.toLocaleString('en-IN')}</strong></div>`);
        });
        breakdownEl.innerHTML = rows.join('');
      }
    }

    this.validateReceiptInput();
  },

  validateReceiptInput() {
    const input = document.getElementById('collection-receipt-input');
    const errorEl = document.getElementById('collection-receipt-error');
    const submitBtn = document.getElementById('collection-submit-btn');

    const receiptNo = input ? input.value.trim() : '';
    const hasReceipt = receiptNo.length > 0;
    const itemCount = this.selectedTuitionMonths.length + this.selectedTransportMonths.length + this.selectedOtherFees.length;

    if (input) input.classList.toggle('invalid', !hasReceipt);
    if (errorEl) errorEl.style.display = hasReceipt ? 'none' : 'block';
    if (submitBtn) submitBtn.disabled = !hasReceipt || itemCount === 0;

    return hasReceipt;
  },

  async unmarkMonth(studentId, monthKey, feeType) {
    const label = feeType === 'TRANSPORT' ? `Transport (${monthKey})` : `Tuition (${monthKey})`;
    const ok = await this.confirmDialog('Unmark Paid Fee', `Remove payment for <strong>${label}</strong> from Cloud Firestore?`, 'Unmark Fee');
    if (!ok) return;
    await Store.unmarkMonthFee(studentId, monthKey, 'Fee Manager', feeType);
    this.toast(`Unmarked ${label}.`, 'info');
    this.selectStudentForCollection(studentId, false);
  },

  async unmarkOther(studentId, feeType) {
    const ok = await this.confirmDialog('Unmark Fee', `Remove payment record for <strong>${feeType}</strong> from Cloud Firestore?`, 'Unmark Fee');
    if (!ok) return;
    await Store.unmarkOtherFee(studentId, feeType, 'Fee Manager');
    this.toast(`Unmarked ${feeType}.`, 'info');
    this.selectStudentForCollection(studentId, false);
  },

  async submitFeePayment() {
    if (!this.selectedCollectionStudent) {
      this.toast('Select a student first.', 'error');
      return;
    }

    const receiptInput = document.getElementById('collection-receipt-input');
    const receiptNo = receiptInput ? receiptInput.value.trim() : '';
    if (!receiptNo) {
      this.validateReceiptInput();
      receiptInput?.focus();
      this.toast('Receipt number is required to mark fee.', 'error');
      return;
    }

    const items = [
      ...this.selectedTuitionMonths.map(m => ({ feeType: 'MONTHLY', monthKey: m.monthKey, amount: m.amount })),
      ...this.selectedTransportMonths.map(m => ({ feeType: 'TRANSPORT', monthKey: m.monthKey, amount: m.amount })),
      ...this.selectedOtherFees.map(o => ({ feeType: o.feeType, monthKey: null, amount: o.amount, label: o.label }))
    ];

    if (items.length === 0) {
      this.toast('Select at least one pending month or fee item.', 'warning');
      return;
    }

    const enteredTotal = Number(document.getElementById('collection-amount-input')?.value || 0);
    if (!enteredTotal || enteredTotal <= 0) {
      this.toast('Enter a valid amount.', 'error');
      return;
    }

    // If user entered a custom partial amount for a single selected item, apply it cleanly
    if (items.length === 1) {
      items[0].amount = enteredTotal;
    }

    const paymentMode = document.getElementById('collection-mode-select')?.value || 'Cash';
    const notes = document.getElementById('collection-notes-input')?.value.trim() || '';

    this.showLoading('Recording payment in Cloud Firestore...');
    try {
      const result = await Store.recordBatchPayments(items, {
        studentId: this.selectedCollectionStudent.id,
        receiptNo,
        paymentMode,
        notes
      }, 'Fee Manager');

      this.hideLoading();

      const updatedSummary = FeeEngine.calculateStudentFee(
        this.selectedCollectionStudent,
        Store.getPayments(),
        Store.getClassOverrides(),
        [],
        12
      );

      this.selectedTuitionMonths = [];
      this.selectedTransportMonths = [];
      this.selectedOtherFees = [];
      this.closeCollectFeeModal();
      this.renderCurrentView();

      ReceiptModule.renderBatchReceiptModal(result.payments, this.selectedCollectionStudent, updatedSummary);
      this.toast(`Collected ₹${result.payments.reduce((s, p) => s + p.amount, 0).toLocaleString('en-IN')} (${result.receiptNo})`, 'success');
    } catch (err) {
      this.hideLoading();
      console.error(err);
      this.toast('Payment failed: ' + err.message, 'error');
    }
  },

  // ===== 3. DUE & WHATSAPP VIEW =====
  switchDuesSubTab(tab) {
    this.duesSubTab = tab;
    document.getElementById('dues-tab-pending')?.classList.toggle('active', tab === 'pending');
    document.getElementById('dues-tab-logs')?.classList.toggle('active', tab === 'logs');
    document.getElementById('dues-panel-pending').style.display = tab === 'pending' ? 'block' : 'none';
    document.getElementById('dues-panel-logs').style.display = tab === 'logs' ? 'block' : 'none';
    if (tab === 'logs') this.renderWhatsAppLogs();
    else this.renderDuesView();
  },

  renderDuesView() {
    if (this.duesSubTab === 'logs') {
      this.renderWhatsAppLogs();
      return;
    }

    const tbody = document.getElementById('defaulters-table-tbody');
    if (!tbody) return;

    const query = (document.getElementById('defaulter-search-input')?.value || '').toLowerCase().trim();
    const filterClass = document.getElementById('defaulter-class-filter')?.value || '';
    const feeTypeFilter = document.getElementById('defaulter-feetype-filter')?.value || 'all';
    const scope = document.getElementById('defaulter-scope-select')?.value || 'current';
    const targetMonthIdx = scope === 'full' ? 12 : FeeEngine.getCurrentSessionMonthIndex();

    const students = StudentsModule.sortClasswise(Store.getStudents());
    const payments = Store.getPayments();
    const overrides = Store.getClassOverrides();

    const pendingList = [];
    students.forEach(s => {
      const sum = FeeEngine.calculateStudentFee(s, payments, overrides, [], targetMonthIdx);
      if (feeTypeFilter === 'tuition') {
        if ((sum.monthlyFeePendingTotal || 0) > 0) pendingList.push({ student: s, summary: sum });
      } else if (feeTypeFilter === 'transport') {
        if ((sum.transportFeePendingTotal || 0) > 0) pendingList.push({ student: s, summary: sum });
      } else if (sum.totalPendingAmount > 0) {
        pendingList.push({ student: s, summary: sum });
      }
    });

    const filtered = pendingList.filter(({ student }) => {
      const matchQ = !query ||
        (student.name || '').toLowerCase().includes(query) ||
        (student.fatherName || '').toLowerCase().includes(query) ||
        (student.guardianMobile || '').includes(query);
      const matchCls = !filterClass || FirebaseService.normalizeClassName(student.className) === filterClass;
      return matchQ && matchCls;
    });

    const badge = document.getElementById('defaulters-count-badge');
    if (badge) badge.textContent = `${filtered.length} Pending`;

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><h3>All Clear!</h3><p>No pending dues found for the selected filter.</p></div></td></tr>`;
      return;
    }

    const renderMonthPills = (monthsList, badgeClass) => {
      if (!monthsList || monthsList.length === 0) {
        return '<span class="badge badge-success">Clear</span>';
      }
      const shown = monthsList.slice(0, 5).map(m => `<span class="badge ${badgeClass}">${m.slice(0, 3)}</span>`).join('');
      const extra = monthsList.length > 5 ? `<span class="badge badge-secondary">+${monthsList.length - 5}</span>` : '';
      return shown + extra;
    };

    tbody.innerHTML = filtered.map(({ student: s, summary: sum }) => {
      const tuitionMonths = sum.pendingMonthsList || [];
      const tuitionDue = sum.monthlyFeePendingTotal || 0;
      const hasTransport = Boolean(sum.transport && sum.transport.isAvailed);
      const transportMonths = (sum.transport && sum.transport.pendingMonthsList) || [];
      const transportDue = sum.transportFeePendingTotal || 0;
      const admissionDue = sum.admissionFeePendingTotal || 0;

      const displayDue = feeTypeFilter === 'tuition'
        ? tuitionDue
        : (feeTypeFilter === 'transport' ? transportDue : sum.totalPendingAmount);

      const tuitionBlock = feeTypeFilter !== 'transport' ? `
        <div class="due-split-row">
          <span class="due-head-tag tuition">Tuition (₹${tuitionDue.toLocaleString('en-IN')})</span>
          ${renderMonthPills(tuitionMonths, 'badge-primary')}
        </div>
      ` : '';

      const transportBlock = (feeTypeFilter !== 'tuition' && (hasTransport || transportDue > 0)) ? `
        <div class="due-split-row">
          <span class="due-head-tag transport">Transport (₹${transportDue.toLocaleString('en-IN')})</span>
          ${renderMonthPills(transportMonths, 'badge-warning')}
        </div>
      ` : '';

      const admissionBlock = (feeTypeFilter === 'all' && admissionDue > 0) ? `
        <div class="due-split-row">
          <span class="due-head-tag admission">Admission (₹${admissionDue.toLocaleString('en-IN')})</span>
        </div>
      ` : '';

      return `
        <tr>
          <td>
            <strong>${StudentsModule._esc(s.name)}</strong>
            <div style="font-size:0.75rem;color:var(--text-muted);">${StudentsModule._esc(s.admissionNo || '')}</div>
          </td>
          <td><span class="badge badge-secondary">${StudentsModule._esc(FirebaseService.normalizeClassName(s.className))}</span></td>
          <td>
            <div>${StudentsModule._esc(s.fatherName || '—')}</div>
            <div style="font-size:0.76rem;color:var(--text-muted);">${StudentsModule._esc(s.guardianMobile || '—')}</div>
          </td>
          <td>
            <div class="due-split-stack">
              ${tuitionBlock}
              ${transportBlock}
              ${admissionBlock}
            </div>
          </td>
          <td style="text-align:right;"><strong class="text-danger">₹${displayDue.toLocaleString('en-IN')}</strong></td>
          <td style="text-align:right;">
            <div style="display:inline-flex;gap:0.4rem;">
              <button type="button" class="btn btn-xs btn-primary" onclick="App.openFeeCollectionForStudent('${s.id}')">Collect</button>
              <button type="button" class="btn btn-xs btn-whatsapp" onclick="WhatsAppModule.openReminderPreview('${s.id}', ${targetMonthIdx})">WhatsApp</button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  },

  renderWhatsAppLogs() {
    const tbody = document.getElementById('whatsapp-logs-tbody');
    if (!tbody) return;
    const logs = Store.getWhatsAppLogs();
    if (logs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><h3>No Reminders Sent Yet</h3><p>Sent WhatsApp fee reminders will appear here.</p></div></td></tr>`;
      return;
    }

    tbody.innerHTML = logs.map(l => `
      <tr>
        <td>${new Date(l.sentAt).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
        <td><strong>${StudentsModule._esc(l.studentName || '—')}</strong></td>
        <td>${StudentsModule._esc(l.guardianMobile || '—')}</td>
        <td><strong>₹${Number(l.pendingAmount || 0).toLocaleString('en-IN')}</strong></td>
        <td style="font-size:0.78rem;color:var(--text-muted);">${StudentsModule._esc(l.pendingMonths || '—')}</td>
        <td><span class="badge badge-success">${StudentsModule._esc(l.status || 'SENT')}</span></td>
      </tr>
    `).join('');
  },

  // ===== 4. SETTINGS & ADMIN =====
  switchSettingsSubTab(sub) {
    this.settingsSubTab = sub;
    document.querySelectorAll('#settings-subtabs .pill-switch-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.sub === sub);
    });
    ['general', 'fees', 'reports', 'trash'].forEach(key => {
      const panel = document.getElementById(`settings-panel-${key}`);
      if (panel) panel.style.display = key === sub ? 'block' : 'none';
    });
    this.renderSettingsView();
  },

  renderSettingsView() {
    if (this.settingsSubTab === 'general') {
      const nameEl = document.getElementById('setting-school-name');
      const addrEl = document.getElementById('setting-address');
      const phoneEl = document.getElementById('setting-phone');
      if (nameEl) nameEl.value = CONFIG.school.name;
      if (addrEl) addrEl.value = CONFIG.school.address;
      if (phoneEl) phoneEl.value = CONFIG.school.phone;
    } else if (this.settingsSubTab === 'fees') {
      const tbody = document.getElementById('dashboard-class-override-tbody');
      if (tbody) {
        const overrides = Store.getClassOverrides();
        tbody.innerHTML = CONFIG.classes.map(c => {
          const activeOverride = overrides.find(co => co.className === c.name && co.active);
          const currentAmount = activeOverride ? activeOverride.monthlyFee : c.defaultMonthlyFee;
          const inputId = `class-fee-input-${c.name.replace(/\s+/g, '-')}`;
          return `
            <tr>
              <td><strong>${c.name}</strong></td>
              <td>₹${c.defaultMonthlyFee}/mo</td>
              <td><input type="number" id="${inputId}" class="form-control form-control-sm" style="width:120px;font-weight:700;" value="${currentAmount}"></td>
              <td style="text-align:right;"><button type="button" class="btn btn-xs btn-primary" onclick="App.saveClassFeeOverride('${c.name}')">Save</button></td>
            </tr>
          `;
        }).join('');
      }
    } else if (this.settingsSubTab === 'reports') {
      ReportsModule.renderReport(ReportsModule.activeReportType);
    } else if (this.settingsSubTab === 'trash') {
      this.renderRecycleBinAndAudit();
    }
  },

  saveSchoolInfoSettings() {
    const name = document.getElementById('setting-school-name')?.value.trim();
    const address = document.getElementById('setting-address')?.value.trim();
    const phone = document.getElementById('setting-phone')?.value.trim();
    Store.saveSchoolSettings({ name, address, phone });
    this.applySchoolBranding();
    this.toast('School profile updated for receipts & reminders.', 'success');
  },

  async saveClassFeeOverride(className) {
    const inputEl = document.getElementById(`class-fee-input-${className.replace(/\s+/g, '-')}`);
    if (!inputEl) return;
    const newFee = Number(inputEl.value);
    if (isNaN(newFee) || newFee < 0) {
      this.toast('Enter a valid monthly fee amount.', 'error');
      return;
    }
    await Store.saveClassOverride(className, newFee);
    this.toast(`Updated ${className} monthly fee to ₹${newFee}.`, 'success');
    this.refreshActiveView(false);
  },

  renderRecycleBinAndAudit() {
    const deleted = Store.getDeletedStudents();
    const trashBadge = document.getElementById('trash-count-badge');
    if (trashBadge) trashBadge.textContent = `${deleted.length} Deleted`;

    const trashTbody = document.getElementById('recycle-bin-tbody');
    if (trashTbody) {
      trashTbody.innerHTML = deleted.length === 0
        ? `<tr><td colspan="4" style="text-align:center;padding:1.25rem;color:var(--text-muted);">Recycle Bin is empty.</td></tr>`
        : deleted.map(s => `
            <tr>
              <td><strong>${StudentsModule._esc(s.name)}</strong> <span style="font-size:0.75rem;color:var(--text-muted);">(${StudentsModule._esc(s.admissionNo || '')})</span></td>
              <td>${StudentsModule._esc(s.className)}</td>
              <td>${s.deletedAt ? new Date(s.deletedAt).toLocaleDateString('en-IN') : '—'}</td>
              <td style="text-align:right;">
                <button type="button" class="btn btn-xs btn-primary" onclick="StudentsModule.restoreFromTrash('${s.id}')">Restore</button>
                <button type="button" class="btn btn-xs btn-danger" onclick="StudentsModule.permanentlyDelete('${s.id}')">Delete</button>
              </td>
            </tr>
          `).join('');
    }

    const auditTbody = document.getElementById('audit-logs-tbody');
    if (auditTbody) {
      const logs = Store.getAuditLogs().slice(0, 50);
      auditTbody.innerHTML = logs.length === 0
        ? `<tr><td colspan="4" style="text-align:center;padding:1.25rem;color:var(--text-muted);">No audit logs yet.</td></tr>`
        : logs.map(a => `
            <tr>
              <td style="font-size:0.76rem;white-space:nowrap;">${new Date(a.timestamp).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
              <td>${StudentsModule._esc(a.user || 'Admin')}</td>
              <td><span class="badge badge-secondary">${StudentsModule._esc(a.action || '')}</span></td>
              <td style="font-size:0.82rem;">${StudentsModule._esc(a.reason || '')}</td>
            </tr>
          `).join('');
    }
  },

  // ===== LIVE SEARCH DROPDOWNS & COMMAND PALETTE =====
  _searchStudents(query) {
    const q = query.toLowerCase().trim();
    if (!q) return [];
    return Store.getStudents().filter(s =>
      (s.name || '').toLowerCase().includes(q) ||
      (s.fatherName || '').toLowerCase().includes(q) ||
      (s.admissionNo || '').toLowerCase().includes(q) ||
      (s.guardianMobile || '').includes(q)
    ).slice(0, 8);
  },

  _renderSearchDropdown(dropdownEl, results, onPick) {
    if (!dropdownEl) return;
    if (results.length === 0) {
      dropdownEl.innerHTML = `<div style="padding:0.85rem;text-align:center;color:var(--text-muted);font-size:0.84rem;">No matching students</div>`;
      dropdownEl.classList.add('active');
      return;
    }
    dropdownEl.innerHTML = results.map(s => `
      <div class="search-result-item" data-stu-id="${s.id}">
        <div>
          <strong>${StudentsModule._esc(s.name)}</strong>
          <div style="font-size:0.76rem;color:var(--text-muted);">${StudentsModule._esc(s.className)} · Father: ${StudentsModule._esc(s.fatherName || '—')} · ${StudentsModule._esc(s.admissionNo || '')}</div>
        </div>
        <span class="badge badge-primary">Select →</span>
      </div>
    `).join('');
    dropdownEl.querySelectorAll('.search-result-item').forEach(item => {
      item.addEventListener('click', () => {
        dropdownEl.classList.remove('active');
        onPick(item.getAttribute('data-stu-id'));
      });
    });
    dropdownEl.classList.add('active');
  },

  bindGlobalSearch() {
    const input = document.getElementById('global-search-input');
    const dropdown = document.getElementById('global-search-dropdown');
    if (!input || !dropdown) return;
    input.addEventListener('input', () => {
      const val = input.value.trim();
      if (!val) { dropdown.classList.remove('active'); return; }
      this._renderSearchDropdown(dropdown, this._searchStudents(val), (id) => {
        input.value = '';
        this.openFeeCollectionForStudent(id);
      });
    });
  },

  bindCollectionSearch() {
    const input = document.getElementById('collection-quick-search-input');
    const dropdown = document.getElementById('collection-search-dropdown');
    if (!input || !dropdown) return;
    input.addEventListener('input', () => {
      const val = input.value.trim();
      if (!val) { dropdown.classList.remove('active'); return; }
      this._renderSearchDropdown(dropdown, this._searchStudents(val), (id) => {
        input.value = '';
        this.selectStudentForCollection(id, true);
      });
    });
  },

  toggleCommandPalette(show = true) {
    const overlay = document.getElementById('command-palette');
    const input = document.getElementById('command-search-input');
    if (!overlay) return;
    overlay.classList.toggle('active', show);
    if (show && input) {
      input.value = '';
      this.handleCommandPaletteSearch('');
      setTimeout(() => input.focus(), 50);
    }
  },

  handleCommandPaletteSearch(query = '') {
    const container = document.getElementById('command-results-container');
    if (!container) return;
    const q = query.toLowerCase().trim();

    if (!q) {
      const actions = [
        { label: 'Open Collect Fee Popup', action: () => App.openCollectFeeModal() },
        { label: 'Fee Desk (Dashboard + Students)', action: () => App.switchView('desk') },
        { label: 'Due & WhatsApp Reminders', action: () => App.switchView('dues') },
        { label: 'Settings & Reports', action: () => App.switchView('settings') }
      ];
      container.innerHTML = actions.map((a, idx) => `
        <div class="search-result-item" data-cmd-idx="${idx}">
          <strong>${a.label}</strong>
          <span class="badge badge-secondary">Go</span>
        </div>
      `).join('');
      container.querySelectorAll('.search-result-item').forEach(el => {
        el.addEventListener('click', () => {
          this.toggleCommandPalette(false);
          actions[Number(el.dataset.cmdIdx)].action();
        });
      });
      return;
    }

    const matches = this._searchStudents(q);
    if (matches.length === 0) {
      container.innerHTML = `<div style="padding:1rem;text-align:center;color:var(--text-muted);font-size:0.86rem;">No matching students</div>`;
      return;
    }
    container.innerHTML = matches.map(s => `
      <div class="search-result-item" onclick="App.toggleCommandPalette(false); App.openFeeCollectionForStudent('${s.id}')">
        <div>
          <strong>${StudentsModule._esc(s.name)}</strong>
          <div style="font-size:0.76rem;color:var(--text-muted);">${StudentsModule._esc(s.className)} · ${StudentsModule._esc(s.fatherName || '—')} · ${StudentsModule._esc(s.guardianMobile || '')}</div>
        </div>
        <span class="badge badge-primary">Collect Fee →</span>
      </div>
    `).join('');
  }
};

window.addEventListener('DOMContentLoaded', () => App.init());
