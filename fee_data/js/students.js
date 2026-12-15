/**
 * Students Module
 * Handles Students Directory, Add/Edit Profile, Concessions Modal, Transport Modal, Drawer, Bulk Import & Trash
 */
const StudentsModule = {
  classFilter: 'all',
  feeTypeFilter: 'all',
  statusFilter: 'all',
  viewMode: 'cards',
  selectedIds: new Set(),
  lazyState: {
    filtered: [],
    renderedCount: 0,
    pageSize: 500,
    scrollBound: false
  },
  editingDiscountStudentId: null,
  editingTransportStudentId: null,
  parsedImportRows: [],

  _esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  sortClasswise(students) {
    const classOrder = {};
    CONFIG.classes.forEach((c, idx) => { classOrder[c.name] = idx + 1; });
    return [...students].sort((a, b) => {
      const ca = FirebaseService.normalizeClassName(a.className);
      const cb = FirebaseService.normalizeClassName(b.className);
      const oa = classOrder[ca] || 99;
      const ob = classOrder[cb] || 99;
      if (oa !== ob) return oa - ob;
      const sa = Number(a.serial);
      const sb = Number(b.serial);
      if (!isNaN(sa) && !isNaN(sb) && sa > 0 && sb > 0 && sa !== sb) return sa - sb;
      return String(a.name || '').localeCompare(String(b.name || ''));
    });
  },

  setViewMode(mode) {
    this.viewMode = mode === 'matrix' ? 'matrix' : 'cards';
    document.querySelectorAll('#desk-view-mode-toggle .pill-switch-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.viewmode === this.viewMode);
    });
    this.renderView();
  },

  setClassFilter(cls) {
    this.classFilter = cls || 'all';
    const sel = document.getElementById('student-class-select');
    if (sel && sel.value !== this.classFilter) sel.value = this.classFilter;
    this.renderView();
  },

  setFeeTypeFilter(feeType) {
    this.feeTypeFilter = feeType;
    document.querySelectorAll('#fee-type-filter-toggle .pill-switch-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.feetype === feeType);
    });
    this.renderView();
  },

  setStatusFilter(status) {
    this.statusFilter = status;
    document.querySelectorAll('#student-status-pills .filter-pill').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.status === status);
    });
    this.renderView();
  },

  _getStudentFeeMetrics(s, payments, classOverrides, currentMonthIdx) {
    const curSum = FeeEngine.calculateStudentFee(s, payments, classOverrides, [], currentMonthIdx);
    const fullSum = FeeEngine.calculateStudentFee(s, payments, classOverrides, [], 12);

    let pending = curSum.totalPendingAmount;
    let totalPaid = 0;
    let hasPartial = false;

    if (this.feeTypeFilter === 'tuition') {
      pending = curSum.monthlyFeePendingTotal;
      totalPaid = fullSum.monthlyLedger.reduce((acc, m) => acc + m.paid, 0);
      hasPartial = curSum.monthlyLedger.some(m => m.monthIndex <= currentMonthIdx && m.status === 'Partially Paid');
    } else if (this.feeTypeFilter === 'transport') {
      pending = curSum.transportFeePendingTotal;
      totalPaid = fullSum.transport.totalPaid;
      hasPartial = curSum.transport.ledger.some(m => m.monthIndex <= currentMonthIdx && m.status === 'Partially Paid');
    } else {
      totalPaid = fullSum.monthlyLedger.reduce((acc, m) => acc + m.paid, 0) + fullSum.transport.totalPaid + fullSum.admissionFee.paid;
      hasPartial = curSum.monthlyLedger.some(m => m.monthIndex <= currentMonthIdx && m.status === 'Partially Paid') ||
                   curSum.transport.ledger.some(m => m.monthIndex <= currentMonthIdx && m.status === 'Partially Paid');
    }

    const isPaid = pending === 0;
    const isPartial = pending > 0 && (totalPaid > 0 || hasPartial);
    const isPending = pending > 0;

    return { curSum, fullSum, pending, isPaid, isPartial, isPending };
  },

  _renderClassFilterPills(scopedStudents) {
    const counts = {};
    CONFIG.classes.forEach(c => { counts[c.name] = 0; });
    scopedStudents.forEach(s => {
      const cls = FirebaseService.normalizeClassName(s.className);
      counts[cls] = (counts[cls] || 0) + 1;
    });

    const selectEl = document.getElementById('student-class-select');
    if (selectEl) {
      const opts = [
        `<option value="all" ${this.classFilter === 'all' ? 'selected' : ''}>All Classes (${scopedStudents.length})</option>`,
        ...CONFIG.classes.map(c => `<option value="${this._esc(c.name)}" ${this.classFilter === c.name ? 'selected' : ''}>${this._esc(c.name)} (${counts[c.name] || 0})</option>`)
      ];
      selectEl.innerHTML = opts.join('');
    }

    const container = document.getElementById('class-filter-pills');
    if (!container) return;

    const pills = [
      `<button type="button" class="filter-pill ${this.classFilter === 'all' ? 'active' : ''}" onclick="StudentsModule.setClassFilter('all')">All <span>${scopedStudents.length}</span></button>`,
      ...CONFIG.classes.map(c => `
        <button type="button" class="filter-pill ${this.classFilter === c.name ? 'active' : ''}" onclick="StudentsModule.setClassFilter('${c.name}')">
          ${c.name} <span>${counts[c.name] || 0}</span>
        </button>
      `)
    ];
    container.innerHTML = pills.join('');
  },

  renderView() {
    const cardsEl = document.getElementById('students-cards-container');
    const matrixWrap = document.getElementById('students-matrix-card');
    const tbody = document.getElementById('students-table-tbody');
    if (!tbody && !cardsEl) return;

    const isMatrix = this.viewMode === 'matrix';
    if (cardsEl) cardsEl.style.display = isMatrix ? 'none' : 'grid';
    if (matrixWrap) matrixWrap.style.display = isMatrix ? 'block' : 'none';

    const query = (document.getElementById('student-search-input')?.value || '').toLowerCase().trim();
    const allStudents = Store.getStudents();
    const payments = Store.getPayments();
    const classOverrides = Store.getClassOverrides();
    const currentMonthIdx = FeeEngine.getCurrentSessionMonthIndex();

    const setCount = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setCount('sidebar-students-count', allStudents.length);

    // Scope by Fee Type first (if transport filter is active, scope to transport students)
    const feeScopedStudents = this.feeTypeFilter === 'transport'
      ? allStudents.filter(s => Boolean(s.transportRequired || s.isTransportAvailed || s.transportService))
      : allStudents;

    this._renderClassFilterPills(feeScopedStudents);

    const metricsMap = new Map();
    let countPaid = 0, countPartial = 0, countPending = 0;

    const classAndSearchFiltered = feeScopedStudents.filter(s => {
      const matchSearch = !query ||
        (s.name || '').toLowerCase().includes(query) ||
        (s.fatherName || '').toLowerCase().includes(query) ||
        (s.guardianMobile || '').includes(query) ||
        (s.admissionNo || '').toLowerCase().includes(query);
      const normClass = FirebaseService.normalizeClassName(s.className);
      const matchClass = this.classFilter === 'all' || normClass === this.classFilter;
      return matchSearch && matchClass;
    });

    classAndSearchFiltered.forEach(s => {
      const m = this._getStudentFeeMetrics(s, payments, classOverrides, currentMonthIdx);
      metricsMap.set(s.id, m);
      if (m.isPaid) countPaid++;
      if (m.isPartial) countPartial++;
      if (m.isPending) countPending++;
    });

    setCount('tab-count-all', classAndSearchFiltered.length);
    setCount('tab-count-paid', countPaid);
    setCount('tab-count-partial', countPartial);
    setCount('tab-count-pending', countPending);

    let filtered = classAndSearchFiltered.filter(s => {
      const m = metricsMap.get(s.id);
      if (this.statusFilter === 'paid') return m.isPaid;
      if (this.statusFilter === 'partial') return m.isPartial;
      if (this.statusFilter === 'pending') return m.isPending;
      return true;
    });

    filtered = this.sortClasswise(filtered);
    this._metricsMap = metricsMap;
    this.lazyState.filtered = filtered;
    this.lazyState.renderedCount = 0;
    if (cardsEl) cardsEl.innerHTML = '';
    if (tbody) tbody.innerHTML = '';

    const countBadge = document.getElementById('student-filter-count');
    if (countBadge) {
      countBadge.textContent = filtered.length === allStudents.length
        ? `${allStudents.length} Students`
        : `${filtered.length} of ${allStudents.length}`;
    }

    this.updateBulkBar();

    if (filtered.length === 0) {
      if (this.viewMode === 'matrix' && tbody) {
        tbody.innerHTML = `<tr><td colspan="16"><div class="empty-state"><h3>No students found</h3><p>Try clearing search or changing class/status filters.</p></div></td></tr>`;
      } else if (cardsEl) {
        cardsEl.innerHTML = `<div class="card empty-state" style="grid-column:1 / -1;"><h3>No students found</h3><p>Try clearing search or changing class/status filters.</p></div>`;
      }
      const ind = document.getElementById('students-lazy-indicator');
      if (ind) ind.innerHTML = '';
      return;
    }

    this.loadNextBatch();

    if (!this.lazyState.scrollBound) {
      window.addEventListener('scroll', () => {
        const stuPanel = document.getElementById('desk-panel-students');
        if (!stuPanel || stuPanel.style.display === 'none') return;
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 250) {
          this.loadNextBatch();
        }
      }, { passive: true });
      this.lazyState.scrollBound = true;
    }
  },

  _renderMonthCell(student, mObj, fullSum) {
    const tm = fullSum.monthlyLedger.find(x => x.monthKey === mObj.key);
    const tr = fullSum.transport.ledger.find(x => x.monthKey === mObj.key);
    const ft = this.feeTypeFilter;

    if (ft === 'tuition') {
      if (!tm || tm.status === 'Nil' || tm.isExempt) {
        return `<td class="col-month" data-month="${mObj.key}" style="text-align:center;"><span class="m-pill nil" title="${mObj.name}: Nil">NIL</span></td>`;
      }
      if (tm.status === 'Paid' || tm.status === 'Waived') {
        const rc = tm.payments?.[0]?.receiptNo ? ` · ${tm.payments[0].receiptNo}` : '';
        return `<td class="col-month" data-month="${mObj.key}" style="text-align:center;"><span class="m-pill paid" title="${mObj.name}: Paid ₹${tm.paid}${rc}">Paid</span></td>`;
      }
      const cls = tm.status === 'Partially Paid' ? 'part' : 'due';
      const lbl = tm.status === 'Partially Paid' ? 'Part' : 'Due';
      return `<td class="col-month" data-month="${mObj.key}" style="text-align:center;"><button type="button" class="m-pill ${cls}" title="Click to collect ${mObj.name} Tuition (₹${tm.balance})" onclick="App.openCollectFeeModal('${student.id}', '${mObj.key}', 'tuition')">${lbl}</button></td>`;
    }

    if (ft === 'transport') {
      if (!fullSum.transport.isAvailed || !tr || tr.status === 'Nil' || tr.status === 'Not Applicable') {
        return `<td class="col-month" data-month="${mObj.key}" style="text-align:center;"><span class="m-pill nil" title="${mObj.name}: Nil">NIL</span></td>`;
      }
      if (tr.status === 'Paid' || tr.status === 'Waived') {
        const rc = tr.payments?.[0]?.receiptNo ? ` · ${tr.payments[0].receiptNo}` : '';
        return `<td class="col-month" data-month="${mObj.key}" style="text-align:center;"><span class="m-pill paid" title="${mObj.name} Transport: Paid ₹${tr.paid}${rc}">Paid</span></td>`;
      }
      const cls = tr.status === 'Partially Paid' ? 'part' : 'due';
      const lbl = tr.status === 'Partially Paid' ? 'Part' : 'Due';
      return `<td class="col-month" data-month="${mObj.key}" style="text-align:center;"><button type="button" class="m-pill ${cls}" title="Click to collect ${mObj.name} Transport (₹${tr.balance})" onclick="App.openCollectFeeModal('${student.id}', '${mObj.key}', 'transport')">${lbl}</button></td>`;
    }

    // Combined ('all')
    const tNil = !tm || tm.status === 'Nil' || tm.isExempt;
    const trNil = !fullSum.transport.isAvailed || !tr || tr.status === 'Nil' || tr.status === 'Not Applicable';
    if (tNil && trNil) {
      return `<td class="col-month" data-month="${mObj.key}" style="text-align:center;"><span class="m-pill nil" title="${mObj.name}: Nil">NIL</span></td>`;
    }
    const tPaid = tNil || tm.status === 'Paid' || tm.status === 'Waived';
    const trPaid = trNil || tr.status === 'Paid' || tr.status === 'Waived';
    if (tPaid && trPaid) {
      const paidAmt = (tNil ? 0 : tm.paid) + (trNil ? 0 : tr.paid);
      const rc = tm?.payments?.[0]?.receiptNo || tr?.payments?.[0]?.receiptNo || '';
      return `<td class="col-month" data-month="${mObj.key}" style="text-align:center;"><span class="m-pill paid" title="${mObj.name}: Paid ₹${paidAmt}${rc ? ` · ${rc}` : ''}">Paid</span></td>`;
    }
    const bal = (tNil ? 0 : tm.balance) + (trNil ? 0 : tr.balance);
    const anyPaid = (!tNil && tm.paid > 0) || (!trNil && tr.paid > 0);
    const cls = anyPaid ? 'part' : 'due';
    const lbl = anyPaid ? 'Part' : 'Due';
    return `<td class="col-month" data-month="${mObj.key}" style="text-align:center;"><button type="button" class="m-pill ${cls}" title="Click to collect ${mObj.name} (₹${bal})" onclick="App.openCollectFeeModal('${student.id}', '${mObj.key}', 'all')">${lbl}</button></td>`;
  },

  _getMonthSegmentStatus(mObj, fullSum) {
    const tm = fullSum.monthlyLedger.find(x => x.monthKey === mObj.key);
    const tr = fullSum.transport.ledger.find(x => x.monthKey === mObj.key);
    const ft = this.feeTypeFilter;

    if (ft === 'tuition') {
      if (!tm || tm.status === 'Nil' || tm.isExempt) return { cls: 'nil', label: 'Nil' };
      if (tm.status === 'Paid' || tm.status === 'Waived') return { cls: 'paid', label: 'Paid' };
      return { cls: tm.status === 'Partially Paid' ? 'part' : 'due', label: `₹${tm.balance} Due` };
    }
    if (ft === 'transport') {
      if (!fullSum.transport.isAvailed || !tr || tr.status === 'Nil' || tr.status === 'Not Applicable') return { cls: 'nil', label: 'Nil' };
      if (tr.status === 'Paid' || tr.status === 'Waived') return { cls: 'paid', label: 'Paid' };
      return { cls: tr.status === 'Partially Paid' ? 'part' : 'due', label: `₹${tr.balance} Due` };
    }
    const tNil = !tm || tm.status === 'Nil' || tm.isExempt;
    const trNil = !fullSum.transport.isAvailed || !tr || tr.status === 'Nil' || tr.status === 'Not Applicable';
    if (tNil && trNil) return { cls: 'nil', label: 'Nil' };
    const tPaid = tNil || tm.status === 'Paid' || tm.status === 'Waived';
    const trPaid = trNil || tr.status === 'Paid' || tr.status === 'Waived';
    if (tPaid && trPaid) return { cls: 'paid', label: 'Paid' };
    const bal = (tNil ? 0 : tm.balance) + (trNil ? 0 : tr.balance);
    const anyPaid = (!tNil && tm.paid > 0) || (!trNil && tr.paid > 0);
    return { cls: anyPaid ? 'part' : 'due', label: `₹${bal} Due` };
  },

  _renderStudentCard(s, m, curIdx) {
    const dues = m.pending;
    const normClass = FirebaseService.normalizeClassName(s.className);
    const isChecked = this.selectedIds.has(s.id);
    const initials = (s.name || 'ST').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || 'ST';
    const concLabel = s.concessionType && s.concessionType !== 'NONE'
      ? `<span class="stu-tag">${this._esc(CONFIG.primaryConcessions[s.concessionType]?.label || s.concessionType)}</span>`
      : '';
    const transBadge = s.transportRequired
      ? `<span class="stu-tag bus">Bus ₹${m.fullSum.transport.monthlyRate || s.transportMonthlyFee || 0}</span>`
      : '';

    let dueMonthsCount = 0;
    const dotsHtml = CONFIG.months.map(mo => {
      const seg = this._getMonthSegmentStatus(mo, m.fullSum);
      if (mo.index <= curIdx && (seg.cls === 'due' || seg.cls === 'part')) dueMonthsCount++;
      const isCur = mo.index === curIdx;
      return `<span class="stu-dot ${seg.cls}${isCur ? ' current' : ''}" title="${mo.name}: ${seg.label}"></span>`;
    }).join('');

    const subDueText = dues > 0
      ? (dueMonthsCount > 0 ? `${dueMonthsCount} mo due` : 'Due')
      : 'All clear';

    const statusCardCls = dues === 0 ? 'status-clear' : (m.isPartial ? 'status-partial' : 'status-due');
    const rcpts = typeof App !== 'undefined' && typeof App._getStudentReceiptGroups === 'function'
      ? App._getStudentReceiptGroups(s.id, Store.getPayments())
      : [];
    const rcptChip = rcpts.length > 0
      ? `<span class="stu-tag rcpt" title="Last Receipt #${this._esc(rcpts[0].receiptNo)}">Rcpt #${this._esc(rcpts[0].receiptNo)} · ₹${rcpts[0].amount.toLocaleString('en-IN')}</span>`
      : '';

    return `
      <article class="stu-card ${statusCardCls} ${isChecked ? 'selected' : ''}" onclick="App.openCollectFeeModal('${s.id}')">
        <div class="stu-card-top">
          <div class="stu-card-identity">
            <label class="stu-cb-wrap" onclick="event.stopPropagation()">
              <input type="checkbox" ${isChecked ? 'checked' : ''} onchange="StudentsModule.handleSelectChange('${s.id}', this.checked)">
            </label>
            <div class="avatar">${this._esc(initials)}</div>
            <div class="stu-card-text">
              <strong class="stu-card-name">${this._esc(s.name)}</strong>
              <span class="stu-card-sub">${this._esc(normClass)} · ${this._esc(s.fatherName || '—')}${s.admissionNo ? ` · #${this._esc(s.admissionNo)}` : ''}</span>
              ${(concLabel || transBadge || rcptChip) ? `<div class="stu-card-tags">${rcptChip}${transBadge}${concLabel}</div>` : ''}
            </div>
          </div>
          <div class="stu-card-balance">
            <strong class="tabular ${dues > 0 ? 'text-danger' : 'text-success'}">${dues > 0 ? `₹${dues.toLocaleString('en-IN')}` : 'Clear ✓'}</strong>
            <span class="${dues > 0 ? 'text-muted' : 'text-success'}">${subDueText}</span>
          </div>
        </div>

        <div class="stu-card-strip-wrap">
          <div class="stu-card-dots" aria-label="April to March fee progress">${dotsHtml}</div>
          <div class="stu-card-strip-labels"><span>Apr</span><span>Sep</span><span>Mar</span></div>
        </div>

        <div class="stu-card-footer" onclick="event.stopPropagation()">
          <button type="button" class="btn btn-xs btn-secondary" onclick="StudentsModule.openDrawer('${s.id}')">Ledger</button>
          <div style="display:flex;gap:0.35rem;align-items:center;margin-left:auto;">
            <div class="action-menu-wrap">
              <button type="button" class="btn btn-xs btn-secondary" onclick="StudentsModule.toggleActionMenu(event, '${s.id}')" aria-label="More options">⋮</button>
              <div class="action-menu" id="stu-menu-${s.id}">
                <button type="button" onclick="StudentsModule.openDrawer('${s.id}')">View Ledger</button>
                <button type="button" onclick="StudentsModule.openEditModal('${s.id}')">Edit Profile</button>
                <button type="button" onclick="StudentsModule.openDiscountModal('${s.id}')">Discounts &amp; Waivers</button>
                <button type="button" onclick="StudentsModule.openTransportEditModal('${s.id}')">Transport Setup</button>
                ${dues > 0 ? `<button type="button" onclick="WhatsAppModule.openReminderPreview('${s.id}')" class="text-success">WhatsApp Reminder</button>` : ''}
                <hr>
                <button type="button" class="danger" onclick="StudentsModule.moveToRecycleBin('${s.id}')">Move to Trash</button>
              </div>
            </div>
            <button type="button" class="btn btn-xs ${dues > 0 ? 'btn-primary' : 'btn-secondary'}" onclick="App.openCollectFeeModal('${s.id}')">
              ${dues > 0 ? '₹ Collect' : 'Receipt / Pay'}
            </button>
          </div>
        </div>
      </article>
    `;
  },

  loadNextBatch() {
    const cardsEl = document.getElementById('students-cards-container');
    const tbody = document.getElementById('students-table-tbody');
    const isMatrix = this.viewMode === 'matrix';
    if (isMatrix && !tbody) return;
    if (!isMatrix && !cardsEl && !tbody) return;

    const { filtered, renderedCount, pageSize } = this.lazyState;
    const ind = document.getElementById('students-lazy-indicator');

    if (renderedCount >= filtered.length) {
      if (ind) ind.textContent = `Showing all ${filtered.length} students`;
      return;
    }

    const chunk = filtered.slice(renderedCount, renderedCount + pageSize);
    const curIdx = FeeEngine.getCurrentSessionMonthIndex();

    if (!isMatrix && cardsEl) {
      const cardsHtml = chunk.map(s => {
        const m = this._metricsMap?.get(s.id) || this._getStudentFeeMetrics(s, Store.getPayments(), Store.getClassOverrides(), curIdx);
        return this._renderStudentCard(s, m, curIdx);
      }).join('');
      cardsEl.insertAdjacentHTML('beforeend', cardsHtml);
    } else if (tbody) {
      const html = chunk.map(s => {
        const m = this._metricsMap?.get(s.id) || this._getStudentFeeMetrics(s, Store.getPayments(), Store.getClassOverrides(), curIdx);
        const dues = m.pending;
        const normClass = FirebaseService.normalizeClassName(s.className);
        const isChecked = this.selectedIds.has(s.id);
        const initials = (s.name || 'ST').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || 'ST';
        const concLabel = s.concessionType && s.concessionType !== 'NONE'
          ? `<span class="badge badge-primary" style="font-size:0.65rem;padding:1px 5px;">${this._esc(CONFIG.primaryConcessions[s.concessionType]?.label || s.concessionType)}</span>`
          : '';
        const transBadge = s.transportRequired ? `<span class="badge badge-warning" style="font-size:0.65rem;padding:1px 5px;">Bus</span>` : '';
        const monthCells = CONFIG.months.map(mo => this._renderMonthCell(s, mo, m.fullSum)).join('');

        return `
          <tr>
            <td class="col-cb" style="text-align:center;">
              <input type="checkbox" ${isChecked ? 'checked' : ''} onchange="StudentsModule.handleSelectChange('${s.id}', this.checked)">
            </td>
            <td class="col-stu">
              <div class="student-cell">
                <div class="avatar">${this._esc(initials)}</div>
                <div style="min-width:0;">
                  <strong onclick="StudentsModule.openDrawer('${s.id}')" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${this._esc(s.name)}</strong>
                  <span style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${this._esc(normClass)} · ${this._esc(s.fatherName || '—')}${s.admissionNo ? ` · ${this._esc(s.admissionNo)}` : ''}</span>
                  ${(concLabel || transBadge) ? `<div style="display:flex;flex-wrap:wrap;gap:0.2rem;margin-top:2px;">${concLabel}${transBadge}</div>` : ''}
                </div>
              </div>
            </td>
            <td class="col-due tabular" style="text-align:right;">
              <strong class="${dues > 0 ? 'text-danger' : 'text-success'}">${dues > 0 ? `₹${dues.toLocaleString('en-IN')}` : 'Clear'}</strong>
            </td>
            ${monthCells}
            <td class="col-action" style="text-align:right;white-space:nowrap;">
              <div style="display:inline-flex;gap:0.22rem;align-items:center;">
                <button type="button" class="btn btn-xs btn-primary" onclick="App.openCollectFeeModal('${s.id}')">Collect</button>
                <div class="action-menu-wrap">
                  <button type="button" class="btn btn-xs btn-secondary" onclick="StudentsModule.toggleActionMenu(event, '${s.id}')">⋮</button>
                  <div class="action-menu" id="stu-menu-${s.id}">
                    <button type="button" onclick="StudentsModule.openDrawer('${s.id}')">View Ledger</button>
                    <button type="button" onclick="StudentsModule.openEditModal('${s.id}')">Edit Profile</button>
                    <button type="button" onclick="StudentsModule.openDiscountModal('${s.id}')">Discounts & Waivers</button>
                    <button type="button" onclick="StudentsModule.openTransportEditModal('${s.id}')">Transport Setup</button>
                    ${dues > 0 ? `<button type="button" onclick="WhatsAppModule.openReminderPreview('${s.id}')" class="text-success">WhatsApp Reminder</button>` : ''}
                    <hr>
                    <button type="button" class="danger" onclick="StudentsModule.moveToRecycleBin('${s.id}')">Move to Trash</button>
                  </div>
                </div>
              </div>
            </td>
          </tr>
        `;
      }).join('');
      tbody.insertAdjacentHTML('beforeend', html);
    }

    this.lazyState.renderedCount += chunk.length;

    if (ind) {
      const rem = filtered.length - this.lazyState.renderedCount;
      ind.innerHTML = rem > 0
        ? `Showing ${this.lazyState.renderedCount} of ${filtered.length} — <button type="button" class="btn btn-xs btn-secondary" onclick="StudentsModule.loadNextBatch()">Load More (+${Math.min(pageSize, rem)})</button>`
        : `Showing all ${filtered.length} students`;
    }
  },

  toggleActionMenu(e, studentId) {
    e.stopPropagation();
    const target = document.getElementById(`stu-menu-${studentId}`);
    const isOpen = target && target.classList.contains('active');
    document.querySelectorAll('.action-menu.active').forEach(m => m.classList.remove('active'));
    if (target && !isOpen) target.classList.add('active');
  },

  toggleSelectAll(checked) {
    this.lazyState.filtered.forEach(s => {
      if (checked) this.selectedIds.add(s.id);
      else this.selectedIds.delete(s.id);
    });
    this.renderView();
  },

  handleSelectChange(studentId, checked) {
    if (checked) this.selectedIds.add(studentId);
    else this.selectedIds.delete(studentId);
    this.updateBulkBar();
  },

  deselectAll() {
    this.selectedIds.clear();
    const cb = document.getElementById('select-all-students-cb');
    if (cb) cb.checked = false;
    this.renderView();
  },

  updateBulkBar() {
    const bar = document.getElementById('students-bulk-action-bar');
    const countEl = document.getElementById('bulk-selected-count');
    if (!bar) return;
    if (this.selectedIds.size > 0) {
      bar.style.display = 'flex';
      if (countEl) countEl.textContent = this.selectedIds.size;
      App.selectedStudentIds = this.selectedIds;
    } else {
      bar.style.display = 'none';
    }
  },

  async moveToRecycleBin(studentId) {
    const s = Store.getStudentById(studentId);
    if (!s) return;
    const ok = await App.confirmDialog('Move to Trash', `Move <strong>${this._esc(s.name)}</strong> to the Recycle Bin? You can restore them anytime from Settings → Trash & Audit.`, 'Move to Trash');
    if (!ok) return;
    await Store.moveToRecycleBin(studentId);
    this.selectedIds.delete(studentId);
    App.toast(`${s.name} moved to Recycle Bin.`, 'info');
    App.refreshActiveView(false);
  },

  async bulkMoveToTrash() {
    if (this.selectedIds.size === 0) return;
    const ok = await App.confirmDialog('Bulk Move to Trash', `Move <strong>${this.selectedIds.size}</strong> selected students to Recycle Bin?`, 'Move All');
    if (!ok) return;
    App.showLoading('Moving students to Recycle Bin...');
    for (const id of Array.from(this.selectedIds)) {
      await Store.moveToRecycleBin(id);
    }
    this.selectedIds.clear();
    App.hideLoading();
    App.toast('Selected students moved to Recycle Bin.', 'info');
    App.refreshActiveView(false);
  },

  async restoreFromTrash(studentId) {
    await Store.restoreFromRecycleBin(studentId);
    App.toast('Student restored from Recycle Bin.', 'success');
    App.refreshActiveView(false);
  },

  async permanentlyDelete(studentId) {
    const ok = await App.confirmDialog('Permanent Delete', 'Permanently delete this student from Cloud Firestore? This cannot be undone.', 'Delete Forever');
    if (!ok) return;
    await Store.deleteStudent(studentId);
    App.toast('Student permanently deleted.', 'info');
    App.refreshActiveView(false);
  },

  // ===== ADD / EDIT STUDENT MODAL (SINGLE CLEAN FORM) =====
  openAddModal() {
    document.getElementById('student-modal-title').textContent = 'Add New Student';
    this._renderStudentForm(null);
    document.getElementById('student-modal').classList.add('active');
  },

  openEditModal(studentId) {
    const student = Store.getStudentById(studentId);
    if (!student) return;
    document.getElementById('student-modal-title').textContent = `Edit Student — ${student.name}`;
    this._renderStudentForm(student);
    document.getElementById('student-modal').classList.add('active');
  },

  _renderStudentForm(student = null) {
    const body = document.getElementById('student-modal-body');
    if (!body) return;
    const today = new Date().toISOString().split('T')[0];
    const normClass = student ? FirebaseService.normalizeClassName(student.className) : 'Class 1';

    body.innerHTML = `
      <input type="hidden" id="edit-stu-id" value="${student ? this._esc(student.id) : ''}">
      <div class="grid-2">
        <div class="form-group">
          <label class="form-label">Student Full Name *</label>
          <input type="text" id="stu-name" class="form-control" placeholder="e.g. Aarav Sharma" value="${student ? this._esc(student.name) : ''}">
        </div>
        <div class="form-group">
          <label class="form-label">Class *</label>
          <select id="stu-class" class="form-control">
            ${CONFIG.classes.map(c => `<option value="${c.name}" ${normClass === c.name ? 'selected' : ''}>${c.name} (₹${c.defaultMonthlyFee}/mo)</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Father's Name *</label>
          <input type="text" id="stu-father" class="form-control" placeholder="e.g. Rajiv Sharma" value="${student ? this._esc(student.fatherName || '') : ''}">
        </div>
        <div class="form-group">
          <label class="form-label">Guardian WhatsApp / Mobile *</label>
          <input type="tel" id="stu-mobile" class="form-control" placeholder="10-digit mobile number" value="${student ? this._esc(student.guardianMobile || '') : ''}">
        </div>
        <div class="form-group">
          <label class="form-label">Section</label>
          <input type="text" id="stu-section" class="form-control" value="${student ? this._esc(student.section || 'A') : 'A'}">
        </div>
        <div class="form-group">
          <label class="form-label">Admission No (Optional)</label>
          <input type="text" id="stu-adm-no" class="form-control" placeholder="Auto-generated if blank" value="${student ? this._esc(student.admissionNo || '') : ''}">
        </div>
        <div class="form-group">
          <label class="form-label">Admission Date</label>
          <input type="date" id="stu-adm-date" class="form-control" value="${student && student.admissionDate ? this._esc(student.admissionDate) : today}" onchange="StudentsModule._syncStartMonthFromDate(this.value)">
        </div>
        <div class="form-group">
          <label class="form-label">Fee Starting Month (Prior Months Nil)</label>
          <select id="stu-fee-start-month" class="form-control">
            ${CONFIG.months.map(m => {
              const curStartIdx = student ? FeeEngine.getFeeStartMonthIndex(student) : 1;
              return `<option value="${m.key}" ${curStartIdx === m.index ? 'selected' : ''}>${m.name}${m.index === 1 ? ' (Full Session)' : ' (Prior Nil)'}</option>`;
            }).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Concession Category</label>
          <select id="stu-concession" class="form-control">
            ${Object.keys(CONFIG.primaryConcessions).map(k => `<option value="${k}" ${student && student.concessionType === k ? 'selected' : ''}>${CONFIG.primaryConcessions[k].label} (${CONFIG.primaryConcessions[k].monthlyDiscountPercent}% off)</option>`).join('')}
          </select>
        </div>
      </div>

      <div style="background:var(--surface-2);padding:0.85rem;border-radius:var(--radius-sm);border:1px solid var(--border);display:flex;flex-direction:column;gap:0.6rem;">
        <label class="checkbox-label">
          <input type="checkbox" id="stu-promoted" ${student && (student.isPromoted || student.studentType === 'PROMOTED') ? 'checked' : ''}>
          <span>Promoted / Old Student (100% Admission Fee Exempt)</span>
        </label>
        <label class="checkbox-label">
          <input type="checkbox" id="stu-transport" ${student && student.transportRequired ? 'checked' : ''}>
          <span>Transport Service Active (₹${student?.transportMonthlyFee || CONFIG.defaultCharges.transportFee}/mo)</span>
        </label>
      </div>
    `;
  },

  _syncStartMonthFromDate(dateStr) {
    const sel = document.getElementById('stu-fee-start-month');
    if (!sel || !dateStr) return;
    if (String(dateStr) >= '2026-04-01') {
      const idx = FeeEngine.getMonthIndexFromDate(dateStr);
      const mObj = CONFIG.months.find(m => m.index === idx);
      if (mObj) sel.value = mObj.key;
    } else {
      sel.value = 'APR';
    }
  },

  async saveStudentForm() {
    const editId = document.getElementById('edit-stu-id')?.value || '';
    const name = document.getElementById('stu-name')?.value.trim() || '';
    const fatherName = document.getElementById('stu-father')?.value.trim() || '';
    const mobile = document.getElementById('stu-mobile')?.value.trim() || '';

    if (!name || !fatherName || !mobile) {
      App.toast('Student Name, Father Name, and Mobile are required.', 'error');
      return;
    }

    const isPromoted = Boolean(document.getElementById('stu-promoted')?.checked);
    const feeStartMonth = document.getElementById('stu-fee-start-month')?.value || 'APR';
    const isLateStart = feeStartMonth !== 'APR';

    const payload = {
      name,
      fatherName,
      guardianName: fatherName,
      guardianMobile: mobile,
      className: document.getElementById('stu-class')?.value || 'Class 1',
      section: document.getElementById('stu-section')?.value.trim() || 'A',
      admissionNo: document.getElementById('stu-adm-no')?.value.trim() || '',
      admissionDate: document.getElementById('stu-adm-date')?.value || new Date().toISOString().split('T')[0],
      feeStartMonth,
      lateAdmissionMonthlyWaiver: isLateStart,
      lateAdmissionStartMonth: isLateStart ? feeStartMonth : null,
      concessionType: document.getElementById('stu-concession')?.value || 'NONE',
      transportRequired: Boolean(document.getElementById('stu-transport')?.checked),
      isPromoted,
      studentType: isPromoted ? 'PROMOTED' : 'NEW'
    };

    if (editId) payload.id = editId;

    App.showLoading('Saving student profile...');
    try {
      const saved = await Store.saveStudent(payload);
      App.hideLoading();
      document.getElementById('student-modal').classList.remove('active');
      App.toast(`Saved "${saved.name}" to Cloud Firestore.`, 'success');
      App.refreshActiveView(false);
    } catch (err) {
      App.hideLoading();
      App.toast('Failed to save student: ' + err.message, 'error');
    }
  },

  // ===== DISCOUNTS & CONCESSIONS MODAL =====
  openDiscountModal(studentId) {
    const student = Store.getStudentById(studentId);
    if (!student) return;
    this.editingDiscountStudentId = studentId;

    const feeSummary = FeeEngine.calculateStudentFee(student, Store.getPayments(), Store.getClassOverrides(), [], 12);
    const body = document.getElementById('discount-modal-body');
    if (!body) return;

    body.innerHTML = `
      <div style="background:var(--surface-2);padding:0.85rem;border-radius:var(--radius-sm);margin-bottom:1rem;display:flex;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;">
        <div><strong>${this._esc(student.name)}</strong> · ${this._esc(student.className)}</div>
        <div>Base Fee: <strong>₹${feeSummary.baseMonthlyFee}/mo</strong> → Payable: <strong class="text-success">₹${feeSummary.finalMonthlyPayable}/mo</strong></div>
      </div>

      <div class="grid-2">
        <div class="form-group">
          <label class="form-label">Primary Concession Category</label>
          <select id="disc-concession-type" class="form-control">
            ${Object.keys(CONFIG.primaryConcessions).map(k => {
              const item = CONFIG.primaryConcessions[k];
              return `<option value="${k}" ${student.concessionType === k ? 'selected' : ''}>${item.label} (${item.monthlyDiscountPercent}% off${item.waivesAdmission ? ' + Free Adm' : ''})</option>`;
            }).join('')}
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">Custom Fixed Monthly Fee (₹ Optional)</label>
          <input type="number" id="disc-custom-fee" class="form-control" placeholder="Leave blank for standard" value="${student.customMonthlyFee != null ? student.customMonthlyFee : ''}">
        </div>
      </div>

      <div style="background:var(--surface-2);padding:0.9rem;border-radius:var(--radius-sm);border:1px solid var(--border);margin-bottom:1rem;display:flex;flex-direction:column;gap:0.65rem;">
        <label class="checkbox-label">
          <input type="checkbox" id="disc-late-adm" ${student.lateAdmissionMonthlyWaiver ? 'checked' : ''} onchange="document.getElementById('disc-late-month-wrap').style.display=this.checked?'block':'none'">
          <span>Late Admission Waiver (exempt months prior to admission)</span>
        </label>
        <div id="disc-late-month-wrap" style="margin-left:1.5rem;display:${student.lateAdmissionMonthlyWaiver ? 'block' : 'none'};">
          <label class="form-label">Admission Start Month</label>
          <select id="disc-late-start-month" class="form-control form-control-sm">
            ${CONFIG.months.map(m => {
              const defKey = student.lateAdmissionStartMonth || 'AUG';
              return `<option value="${m.key}" ${defKey === m.key ? 'selected' : ''}>${m.name}</option>`;
            }).join('')}
          </select>
        </div>
        <label class="checkbox-label">
          <input type="checkbox" id="disc-promoted" ${student.isPromoted || student.studentType === 'PROMOTED' ? 'checked' : ''}>
          <span>Promoted / Old Student (100% Admission Fee Waived)</span>
        </label>
        <label class="checkbox-label">
          <input type="checkbox" id="disc-income-cert" ${student.incomeCertificateApproved ? 'checked' : ''}>
          <span>Income Certificate Approved (After-July Admission Waiver)</span>
        </label>
      </div>

      <div class="form-group" style="margin-bottom:0;">
        <label class="form-label">Audit Note / Reason</label>
        <input type="text" id="disc-reason" class="form-control" placeholder="e.g. Sibling discount approved by Principal">
      </div>
    `;

    document.getElementById('discount-modal').classList.add('active');
  },

  async saveDiscountAssignment() {
    const student = Store.getStudentById(this.editingDiscountStudentId);
    if (!student) return;

    const customVal = document.getElementById('disc-custom-fee')?.value;
    const isLate = Boolean(document.getElementById('disc-late-adm')?.checked);
    const isPromoted = Boolean(document.getElementById('disc-promoted')?.checked);
    const isIncome = Boolean(document.getElementById('disc-income-cert')?.checked);

    const startMonthKey = isLate ? (document.getElementById('disc-late-start-month')?.value || 'JUL') : 'APR';
    const updated = {
      ...student,
      concessionType: document.getElementById('disc-concession-type')?.value || 'NONE',
      customMonthlyFee: customVal !== '' && customVal != null ? Number(customVal) : null,
      feeStartMonth: startMonthKey,
      lateAdmissionMonthlyWaiver: isLate,
      lateAdmissionStartMonth: isLate ? startMonthKey : null,
      isPromoted,
      studentType: isPromoted ? 'PROMOTED' : 'NEW',
      admissionFeeExempt: isPromoted,
      incomeCertificateSubmitted: isIncome,
      incomeCertificateApproved: isIncome
    };

    App.showLoading('Updating concessions...');
    try {
      await Store.saveStudent(updated, 'Fee Manager');
      App.hideLoading();
      document.getElementById('discount-modal').classList.remove('active');
      App.toast(`Concessions updated for ${student.name}.`, 'success');
      App.refreshActiveView(false);
    } catch (err) {
      App.hideLoading();
      App.toast('Failed to save concession: ' + err.message, 'error');
    }
  },

  // ===== TRANSPORT EDIT MODAL =====
  openTransportEditModal(studentId) {
    const student = Store.getStudentById(studentId);
    if (!student) return;
    this.editingTransportStudentId = studentId;

    const body = document.getElementById('transport-edit-modal-body');
    if (!body) return;

    body.innerHTML = `
      <div style="margin-bottom:1rem;font-weight:700;">${this._esc(student.name)} (${this._esc(student.className)})</div>
      <div class="form-group">
        <label class="checkbox-label">
          <input type="checkbox" id="trans-edit-active" ${student.transportRequired ? 'checked' : ''}>
          <span>Transport Service Active</span>
        </label>
      </div>
      <div class="form-group">
        <label class="form-label">Monthly Transport Fee (₹)</label>
        <input type="number" id="trans-edit-fee" class="form-control" value="${student.transportMonthlyFee || CONFIG.defaultCharges.transportFee || 300}">
      </div>
      <div class="form-group" style="margin-bottom:0;">
        <label class="form-label">Bus / Van Route (Optional)</label>
        <input type="text" id="trans-edit-route" class="form-control" placeholder="e.g. Route 2 - Sector 4" value="${this._esc(student.transportRoute || '')}">
      </div>
    `;
    document.getElementById('transport-edit-modal').classList.add('active');
  },

  async saveTransportDetails() {
    const student = Store.getStudentById(this.editingTransportStudentId);
    if (!student) return;

    const updated = {
      ...student,
      transportRequired: Boolean(document.getElementById('trans-edit-active')?.checked),
      transportMonthlyFee: Number(document.getElementById('trans-edit-fee')?.value || 300),
      transportRoute: document.getElementById('trans-edit-route')?.value.trim() || ''
    };

    App.showLoading('Saving transport setup...');
    try {
      await Store.saveStudent(updated);
      App.hideLoading();
      document.getElementById('transport-edit-modal').classList.remove('active');
      App.toast(`Transport updated for ${student.name}.`, 'success');
      App.refreshActiveView(false);
    } catch (err) {
      App.hideLoading();
      App.toast('Error saving transport: ' + err.message, 'error');
    }
  },

  // ===== SLIDE-OVER STUDENT DRAWER =====
  openDrawer(studentId) {
    const student = Store.getStudentById(studentId);
    if (!student) return;
    const payments = Store.getPayments();
    const classOverrides = Store.getClassOverrides();
    const sum = FeeEngine.calculateStudentFee(student, payments, classOverrides, [], 12);
    const curSum = FeeEngine.calculateStudentFee(student, payments, classOverrides, [], FeeEngine.getCurrentSessionMonthIndex());
    const studentPayments = Store.getPaymentsForStudent(studentId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    const initials = (student.name || 'ST').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase();
    document.getElementById('drawer-avatar').textContent = initials;
    document.getElementById('drawer-student-name').textContent = student.name;
    document.getElementById('drawer-student-sub').textContent = `${student.className} (${student.section || 'A'}) · ${student.admissionNo || ''}`;

    const body = document.getElementById('drawer-body-content');
    body.innerHTML = `
      <div style="background:var(--surface-2);padding:0.9rem;border-radius:var(--radius-sm);margin-bottom:1rem;font-size:0.84rem;display:grid;grid-template-columns:1fr 1fr;gap:0.45rem;">
        <div><span style="color:var(--text-muted);">Father:</span> <strong>${this._esc(student.fatherName || '—')}</strong></div>
        <div><span style="color:var(--text-muted);">Mobile:</span> <strong>${this._esc(student.guardianMobile || '—')}</strong></div>
        <div><span style="color:var(--text-muted);">Monthly Tuition:</span> <strong>₹${sum.finalMonthlyPayable}</strong></div>
        <div><span style="color:var(--text-muted);">Due Till Now:</span> <strong class="text-danger">₹${curSum.totalPendingAmount.toLocaleString('en-IN')}</strong></div>
      </div>

      <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:1.1rem;">
        <button type="button" class="btn btn-sm btn-primary" onclick="StudentsModule.closeDrawer(); App.openFeeCollectionForStudent('${student.id}')">Collect Fee</button>
        <button type="button" class="btn btn-sm btn-secondary" onclick="StudentsModule.openEditModal('${student.id}')">Edit Profile</button>
        <button type="button" class="btn btn-sm btn-secondary" onclick="StudentsModule.openDiscountModal('${student.id}')">Discounts</button>
        ${curSum.totalPendingAmount > 0 ? `<button type="button" class="btn btn-sm btn-whatsapp" onclick="WhatsAppModule.openReminderPreview('${student.id}')">WhatsApp</button>` : ''}
      </div>

      <h4 style="font-size:0.88rem;font-weight:800;margin-bottom:0.6rem;">Payment History (${studentPayments.length})</h4>
      ${studentPayments.length === 0
        ? '<p style="font-size:0.84rem;color:var(--text-muted);">No payments recorded yet.</p>'
        : `<div style="display:flex;flex-direction:column;gap:0.5rem;">
            ${studentPayments.map(p => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:0.6rem 0.75rem;border:1px solid var(--border);border-radius:var(--radius-sm);font-size:0.82rem;">
                <div>
                  <strong>${this._esc(p.feeType)} ${p.monthKey ? `(${this._esc(p.monthKey)})` : ''}</strong>
                  <div style="color:var(--text-muted);font-size:0.74rem;">${this._esc(p.receiptNo)} · ${new Date(p.createdAt).toLocaleDateString('en-IN')} · ${this._esc(p.paymentMode)}</div>
                </div>
                <div style="display:flex;align-items:center;gap:0.5rem;">
                  <strong class="text-success">₹${Number(p.amount).toLocaleString('en-IN')}</strong>
                  <button type="button" class="btn btn-xs btn-secondary" onclick="ReceiptModule.openReceiptByGroup('${student.id}', '${this._esc(p.receiptNo || '')}', '${p.id}')">Receipt</button>
                  <button type="button" class="undo-mini-btn" title="Delete / Reverse Payment" onclick="StudentsModule.deleteSinglePayment('${p.id}', '${student.id}')">✕</button>
                </div>
              </div>
            `).join('')}
          </div>`
      }
    `;

    document.getElementById('student-drawer').classList.add('active');
  },

  closeDrawer() {
    document.getElementById('student-drawer').classList.remove('active');
  },

  async deleteSinglePayment(paymentId, studentId) {
    const ok = await App.confirmDialog('Reverse Payment', 'Delete this payment record from Cloud Firestore? The student dues will update immediately.', 'Delete Payment');
    if (!ok) return;
    await Store.deletePayment(paymentId);
    App.toast('Payment removed from Firestore.', 'info');
    this.openDrawer(studentId);
    App.refreshActiveView(false);
  },

  // ===== EXCEL EXPORT & BULK IMPORT =====
  exportExcel() {
    if (typeof XLSX === 'undefined') {
      App.toast('Excel library not loaded yet.', 'error');
      return;
    }
    const students = this.sortClasswise(Store.getStudents());
    const payments = Store.getPayments();
    const classOverrides = Store.getClassOverrides();
    const curIdx = FeeEngine.getCurrentSessionMonthIndex();

    const rows = students.map((s, idx) => {
      const sum = FeeEngine.calculateStudentFee(s, payments, classOverrides, [], curIdx);
      return {
        '#': idx + 1,
        'Admission No': s.admissionNo || '',
        'Student Name': s.name || '',
        'Father Name': s.fatherName || '',
        'Class': FirebaseService.normalizeClassName(s.className),
        'Section': s.section || 'A',
        'Mobile': s.guardianMobile || '',
        'Monthly Payable': sum.finalMonthlyPayable,
        'Transport': s.transportRequired ? 'Yes' : 'No',
        'Concession': CONFIG.primaryConcessions[s.concessionType]?.label || 'None',
        'Pending Dues': sum.totalPendingAmount
      };
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students');
    XLSX.writeFile(wb, `Students_Fee_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
  },

  openImportModal() {
    this.parsedImportRows = [];
    document.getElementById('import-preview-section').style.display = 'none';
    document.getElementById('import-progress-container').style.display = 'none';
    document.getElementById('import-start-btn').disabled = true;
    document.getElementById('import-modal').classList.add('active');
  },

  switchImportTab(tab) {
    document.getElementById('import-tab-file').style.display = tab === 'file' ? 'block' : 'none';
    document.getElementById('import-tab-text').style.display = tab === 'text' ? 'block' : 'none';
    document.getElementById('import-tab-file-btn').className = tab === 'file' ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-secondary';
    document.getElementById('import-tab-text-btn').className = tab === 'text' ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-secondary';
  },

  downloadSampleCsvTemplate() {
    const csv = 'Name,Father Name,Class,Mobile,AdmissionNo\nAarav Singh,Rajesh Singh,Class 1,9876543210,ADM-2026-101\nPriya Verma,Suresh Verma,Class 4,9812345678,ADM-2026-102';
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'sample_students_import.csv';
    a.click();
  },

  handleImportFileSelect(e) {
    const file = e.target.files?.[0];
    if (file) this._readImportFile(file);
  },

  handleImportFileDrop(e) {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (file) this._readImportFile(file);
  },

  _readImportFile(file) {
    if (typeof XLSX === 'undefined') {
      App.toast('Excel parser not available.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const wb = XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      this._previewImportRows(rows);
    };
    reader.readAsArrayBuffer(file);
  },

  parsePastedImportText() {
    const raw = document.getElementById('import-text-input')?.value.trim();
    if (!raw) return App.toast('Paste some rows first.', 'warning');
    const lines = raw.split(/\r?\n/).filter(Boolean);
    const sep = lines[0].includes('\t') ? '\t' : ',';
    const headers = lines[0].split(sep).map(h => h.trim());
    const rows = lines.slice(1).map(line => {
      const cols = line.split(sep);
      const obj = {};
      headers.forEach((h, i) => { obj[h] = (cols[i] || '').trim(); });
      return obj;
    });
    this._previewImportRows(rows);
  },

  _previewImportRows(rawRows) {
    const defaultCls = document.getElementById('import-default-class')?.value || 'Class 1';
    const isPromoted = Boolean(document.getElementById('import-default-promoted')?.checked);
    const pick = (row, keys) => {
      for (const k of Object.keys(row)) {
        if (keys.some(t => k.toLowerCase().includes(t))) return String(row[k]).trim();
      }
      return '';
    };

    this.parsedImportRows = rawRows.map(r => {
      const name = pick(r, ['student', 'name']);
      const fatherName = pick(r, ['father', 'guardian']);
      const cls = FirebaseService.normalizeClassName(pick(r, ['class', 'std', 'grade']) || defaultCls);
      const mobile = pick(r, ['mobile', 'phone', 'whatsapp', 'contact']);
      const admNo = pick(r, ['adm', 'pen', 'roll', 'id']);
      return {
        name,
        fatherName,
        guardianName: fatherName,
        className: cls,
        guardianMobile: mobile || '9876543210',
        admissionNo: admNo,
        isPromoted,
        studentType: isPromoted ? 'PROMOTED' : 'NEW'
      };
    }).filter(r => r.name);

    const tbody = document.getElementById('import-preview-tbody');
    tbody.innerHTML = this.parsedImportRows.slice(0, 50).map((r, i) => `
      <tr>
        <td>${i + 1}</td>
        <td><strong>${this._esc(r.name)}</strong></td>
        <td>${this._esc(r.fatherName || '—')}</td>
        <td>${this._esc(r.className)}</td>
        <td>${this._esc(r.guardianMobile)}</td>
        <td>${this._esc(r.admissionNo || 'Auto')}</td>
        <td><span class="badge badge-success">Ready</span></td>
      </tr>
    `).join('');

    document.getElementById('import-preview-badge').textContent = `${this.parsedImportRows.length} Ready`;
    document.getElementById('import-preview-section').style.display = 'block';
    document.getElementById('import-start-btn').disabled = this.parsedImportRows.length === 0;
  },

  async executeBulkStudentImport() {
    if (this.parsedImportRows.length === 0) return;
    const updateExisting = Boolean(document.getElementById('import-update-existing')?.checked);
    const progWrap = document.getElementById('import-progress-container');
    const progBar = document.getElementById('import-progress-bar');
    const progPct = document.getElementById('import-progress-percent');
    progWrap.style.display = 'block';
    document.getElementById('import-start-btn').disabled = true;

    const existingStudents = Store.getStudents();
    const total = this.parsedImportRows.length;

    for (let i = 0; i < total; i++) {
      const row = { ...this.parsedImportRows[i] };
      if (updateExisting && row.admissionNo) {
        const match = existingStudents.find(s => s.admissionNo && s.admissionNo.toLowerCase() === row.admissionNo.toLowerCase());
        if (match) row.id = match.id;
      }
      await Store.saveStudent(row, 'Bulk Import');
      const pct = Math.round(((i + 1) / total) * 100);
      if (progBar) progBar.style.width = `${pct}%`;
      if (progPct) progPct.textContent = `${pct}%`;
    }

    document.getElementById('import-modal').classList.remove('active');
    App.toast(`Imported ${total} students to Cloud Firestore.`, 'success');
    App.refreshActiveView(false);
  }
};
