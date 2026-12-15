/**
 * Fee Payment Receipt Generator & Printable View Controller
 * Supports single and multi-item combined receipts (Tuition, Transport, Admission, Diary, Fee Card)
 */
const ReceiptModule = {
  _feeTypeLabel(feeType) {
    const map = {
      MONTHLY: 'Monthly Tuition Fee',
      TRANSPORT: 'Transport Service Fee',
      ADMISSION: 'Admission Fee',
      DIARY: 'School Diary Fee',
      FEE_CARD: 'Fee Card Charges'
    };
    return map[(feeType || 'MONTHLY').toUpperCase()] || feeType;
  },

  _periodLabel(payment) {
    const type = (payment.feeType || 'MONTHLY').toUpperCase();
    if (payment.monthKey) {
      const m = CONFIG.months.find(mo => mo.key === payment.monthKey);
      return m ? m.name : payment.monthKey;
    }
    if (type === 'ADMISSION') return 'One-time Admission';
    return 'Annual Charge';
  },

  renderReceiptModal(payment, student, feeSummary) {
    this.renderBatchReceiptModal(payment ? [payment] : [], student, feeSummary);
  },

  renderBatchReceiptModal(paymentsList, student, feeSummary) {
    const modalBody = document.getElementById('receipt-modal-body');
    if (!modalBody || !paymentsList || paymentsList.length === 0) return;

    const primaryPayment = paymentsList[0];
    const paymentDateStr = new Date(primaryPayment.createdAt || Date.now()).toLocaleDateString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric'
    });

    const primaryConcessionLabel = CONFIG.primaryConcessions[student.concessionType]?.label || 'None';
    const totalPaid = paymentsList.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const remainingDues = feeSummary ? (feeSummary.totalPendingAmount || 0) : 0;

    const rowsHtml = paymentsList.map((p, idx) => {
      const type = (p.feeType || 'MONTHLY').toUpperCase();
      const discountAmt = type === 'MONTHLY' ? (feeSummary?.monthlyDiscount || 0) : 0;
      const baseAmt = Number(p.amount || 0) + discountAmt;
      return `
        <tr>
          <td>${idx + 1}</td>
          <td>${this._feeTypeLabel(type)}</td>
          <td>${this._periodLabel(p)}</td>
          <td style="text-align:right;">₹${baseAmt.toLocaleString('en-IN')}</td>
          <td style="text-align:right;">${discountAmt > 0 ? `₹${discountAmt.toLocaleString('en-IN')}` : '—'}</td>
          <td style="text-align:right; font-weight:700;">₹${Number(p.amount || 0).toLocaleString('en-IN')}</td>
        </tr>
      `;
    }).join('');

    modalBody.innerHTML = `
      <div class="receipt-printable" id="printable-receipt-content">
        <div class="receipt-header">
          <img src="logo1.png" style="height:52px; margin-bottom:0.35rem; object-fit:contain;" alt="School Logo" onerror="this.style.display='none'">
          <div class="receipt-school-name">${CONFIG.school.name}</div>
          <div class="receipt-school-sub">${CONFIG.school.address} | Ph: ${CONFIG.school.phone}</div>
          <div class="receipt-title-pill">FEE PAYMENT RECEIPT</div>
        </div>

        <div class="receipt-grid">
          <div><strong>Receipt No:</strong> ${primaryPayment.receiptNo}</div>
          <div style="text-align:right;"><strong>Date:</strong> ${paymentDateStr}</div>
          <div><strong>Student Name:</strong> ${student.name}</div>
          <div style="text-align:right;"><strong>Class & Sec:</strong> ${student.className} - ${student.section || 'A'}</div>
          <div><strong>Father's Name:</strong> ${student.fatherName || '—'}</div>
          <div style="text-align:right;"><strong>Admission No:</strong> ${student.admissionNo || '—'}</div>
          <div><strong>Session:</strong> ${student.academicSession || CONFIG.defaultAcademicSession}</div>
          <div style="text-align:right;"><strong>Concession:</strong> ${primaryConcessionLabel}</div>
        </div>

        <table class="receipt-table">
          <thead>
            <tr>
              <th style="width:36px;">#</th>
              <th>Fee Particular</th>
              <th>Period / Month</th>
              <th style="text-align:right;">Base</th>
              <th style="text-align:right;">Discount</th>
              <th style="text-align:right;">Paid</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="receipt-summary-row">
          <div style="font-size:0.84rem; line-height:1.6;">
            <div><strong>Payment Mode:</strong> ${primaryPayment.paymentMode || 'Cash'}</div>
            ${primaryPayment.transactionId ? `<div><strong>Txn / Ref No:</strong> ${primaryPayment.transactionId}</div>` : ''}
            <div><strong>Collected By:</strong> ${primaryPayment.createdBy || 'Fee Manager'}</div>
            ${primaryPayment.notes ? `<div><strong>Notes:</strong> ${primaryPayment.notes}</div>` : ''}
          </div>
          <div style="text-align:right;">
            <div style="font-size:1.15rem; font-weight:800; color:#1e3a8a;">Total Paid: ₹${totalPaid.toLocaleString('en-IN')}</div>
            <div style="font-size:0.85rem; color:${remainingDues > 0 ? '#dc2626' : '#059669'}; font-weight:700; margin-top:0.2rem;">
              ${remainingDues > 0 ? `Remaining Session Dues: ₹${remainingDues.toLocaleString('en-IN')}` : '✓ All Session Dues Cleared'}
            </div>
          </div>
        </div>

        <div class="receipt-footer-sign">
          <div>This is a computer-generated receipt and requires no physical signature.</div>
          <div class="receipt-sign-line">Authorized Signatory</div>
        </div>
      </div>
    `;

    const waBtn = document.getElementById('receipt-whatsapp-share-btn');
    if (waBtn) {
      const phone = typeof WhatsAppModule !== 'undefined' ? WhatsAppModule.normalizePhoneNumber(student.guardianMobile) : null;
      if (phone) {
        waBtn.style.display = 'inline-flex';
        waBtn.onclick = () => {
          const itemLines = paymentsList.map(p => `• ${this._feeTypeLabel(p.feeType)} (${this._periodLabel(p)}): ₹${Number(p.amount || 0).toLocaleString('en-IN')}`).join('\n');
          const msg = `Dear Parent,\n\nFee payment received for *${student.name}* (${student.className}).\nReceipt No: *${primaryPayment.receiptNo}*\nDate: ${paymentDateStr}\n\n${itemLines}\n\n*Total Paid: ₹${totalPaid.toLocaleString('en-IN')}* (${primaryPayment.paymentMode || 'Cash'})\nRemaining Dues: ₹${remainingDues.toLocaleString('en-IN')}\n\nThank you,\n${CONFIG.school.name}`;
          window.open(WhatsAppModule.generateWaMeLink(phone, msg), '_blank');
        };
      } else {
        waBtn.style.display = 'none';
      }
    }

    document.getElementById('receipt-modal').classList.add('active');
  },

  openReceiptByGroup(studentId, receiptNo, fallbackPaymentId) {
    const student = Store.getStudentById(studentId);
    if (!student) return;
    const allPayments = Store.getPayments().filter(p => p.studentId === studentId && FeeEngine.isCoreFeePayment(p));
    const rcpt = String(receiptNo || '').trim();
    let groupPayments = rcpt
      ? allPayments.filter(p => String(p.receiptNo || '').trim() === rcpt)
      : allPayments.filter(p => p.id === fallbackPaymentId);
    if (groupPayments.length === 0 && fallbackPaymentId) {
      const single = allPayments.find(p => p.id === fallbackPaymentId);
      if (single) groupPayments = [single];
    }
    const feeSummary = FeeEngine.calculateStudentFee(
      student,
      Store.getPayments(),
      Store.getClassOverrides(),
      [],
      FeeEngine.getCurrentSessionMonthIndex()
    );
    this.renderBatchReceiptModal(groupPayments, student, feeSummary);
  },

  printCurrentReceipt() {
    document.body.classList.remove('printing-receipt-bundle');
    window.print();
  }
};

/**
 * Receipt Bundle Manager — Filter-Wise Bundle Preview, Multi-Page Print, PDF, Word & CSV Export
 */
const ReceiptBundleModule = {
  scopedStudentIds: null,
  selectedKeys: new Set(),
  filteredBundles: [],
  _afterPrintBound: false,

  _esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  _pdfSafe(val) {
    return String(val ?? '')
      .replace(/₹/g, 'Rs. ')
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  },

  _monthOrder(key) {
    const idx = CONFIG.months.findIndex(m => m.key === String(key || '').toUpperCase());
    return idx === -1 ? 99 : idx;
  },

  _parseReceiptNumeric(rcpt) {
    const str = String(rcpt || '').trim();
    if (/^\d+$/.test(str)) return parseInt(str, 10);
    const tail = str.match(/(\d+)$/);
    return tail ? parseInt(tail[1], 10) : NaN;
  },

  _toLocalDateISO(dateVal) {
    const d = new Date(dateVal || Date.now());
    if (isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  },

  _buildParticularsText(items) {
    const byType = new Map();
    items.forEach(p => {
      const t = (p.feeType || 'MONTHLY').toUpperCase();
      if (!byType.has(t)) byType.set(t, []);
      if (p.monthKey) byType.get(t).push(String(p.monthKey).toUpperCase());
    });

    const parts = [];
    byType.forEach((months, type) => {
      const label = type === 'MONTHLY' ? 'Tuition' : (type === 'TRANSPORT' ? 'Transport' : (type === 'ADMISSION' ? 'Admission' : type));
      const uniqueSorted = [...new Set(months)].sort((a, b) => this._monthOrder(a) - this._monthOrder(b));
      parts.push(uniqueSorted.length > 0 ? `${label} (${uniqueSorted.join(', ')})` : label);
    });
    return parts.join(' + ') || 'Fee Payment';
  },

  _buildAllReceiptGroups() {
    const students = Store.getStudents();
    const studentMap = new Map();
    students.forEach(s => studentMap.set(s.id, s));

    const payments = Store.getPayments().filter(p => FeeEngine.isCoreFeePayment(p));
    const groupsMap = new Map();

    payments.forEach(p => {
      const student = studentMap.get(p.studentId);
      if (!student) return;

      const rawRcpt = String(p.receiptNo || '').trim();
      const groupKey = `${p.studentId}__${rawRcpt || p.id}`;

      if (!groupsMap.has(groupKey)) {
        const d = new Date(p.createdAt || Date.now());
        groupsMap.set(groupKey, {
          groupKey,
          receiptNo: rawRcpt || 'N/A',
          receiptNumeric: this._parseReceiptNumeric(rawRcpt),
          studentId: student.id,
          student,
          studentName: student.name || '—',
          fatherName: student.fatherName || '—',
          className: FirebaseService.normalizeClassName(student.className),
          section: student.section || 'A',
          admissionNo: student.admissionNo || '',
          mobile: student.guardianMobile || '',
          createdAt: p.createdAt || d.toISOString(),
          timestamp: isNaN(d.getTime()) ? 0 : d.getTime(),
          dateISO: this._toLocalDateISO(p.createdAt),
          dateDisplay: isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
          paymentMode: p.paymentMode || 'Cash',
          collectedBy: p.createdBy || 'Fee Manager',
          notes: p.notes || '',
          feeTypes: new Set(),
          monthsSet: new Set(),
          items: [],
          totalAmount: 0
        });
      }

      const g = groupsMap.get(groupKey);
      g.items.push(p);
      g.totalAmount += Number(p.amount || 0);
      g.feeTypes.add((p.feeType || 'MONTHLY').toUpperCase());
      if (p.monthKey) g.monthsSet.add(String(p.monthKey).toUpperCase());
      if (!g.notes && p.notes) g.notes = p.notes;
    });

    return Array.from(groupsMap.values()).map(g => {
      g.months = Array.from(g.monthsSet).sort((a, b) => this._monthOrder(a) - this._monthOrder(b));
      g.particularsText = this._buildParticularsText(g.items);
      return g;
    });
  },

  _getFilterState() {
    return {
      query: (document.getElementById('rb-search-input')?.value || '').toLowerCase().trim(),
      className: document.getElementById('receipt-bundle-class-filter')?.value || '',
      feeType: document.getElementById('rb-feetype-filter')?.value || 'all',
      month: document.getElementById('rb-month-filter')?.value || 'all',
      mode: document.getElementById('rb-mode-filter')?.value || 'all',
      dateFrom: document.getElementById('rb-date-from')?.value || '',
      dateTo: document.getElementById('rb-date-to')?.value || '',
      rcptFrom: (document.getElementById('rb-rcpt-from')?.value || '').trim(),
      rcptTo: (document.getElementById('rb-rcpt-to')?.value || '').trim(),
      sortBy: document.getElementById('rb-sort-select')?.value || 'receipt_asc'
    };
  },

  _getFilterTagText() {
    const f = this._getFilterState();
    const tags = [];
    if (f.className) tags.push(f.className);
    if (f.feeType !== 'all') tags.push(f.feeType);
    if (f.month !== 'all') tags.push(f.month);
    if (f.mode !== 'all') tags.push(f.mode);
    if (f.dateFrom || f.dateTo) tags.push(`${f.dateFrom || '...'} to ${f.dateTo || '...'}`);
    if (f.rcptFrom || f.rcptTo) tags.push(`Rcpt ${f.rcptFrom || '...'}–${f.rcptTo || '...'}`);
    return tags.length > 0 ? tags.join(' | ') : 'All Receipts';
  },

  renderView() {
    const tbody = document.getElementById('rb-table-tbody');
    if (!tbody) return;

    const allGroups = this._buildAllReceiptGroups();
    const f = this._getFilterState();

    const rcptFromNum = this._parseReceiptNumeric(f.rcptFrom);
    const rcptToNum = this._parseReceiptNumeric(f.rcptTo);

    let filtered = allGroups.filter(g => {
      if (this.scopedStudentIds && !this.scopedStudentIds.has(g.studentId)) return false;

      if (f.query) {
        const hay = `${g.studentName} ${g.fatherName} ${g.receiptNo} ${g.admissionNo} ${g.mobile}`.toLowerCase();
        if (!hay.includes(f.query)) return false;
      }

      if (f.className && g.className !== f.className) return false;
      if (f.feeType !== 'all' && !g.feeTypes.has(f.feeType)) return false;

      if (f.month !== 'all') {
        if (f.month === 'ONETIME') {
          if (!g.items.some(i => !i.monthKey)) return false;
        } else if (!g.months.includes(f.month)) {
          return false;
        }
      }

      if (f.mode !== 'all') {
        const gm = g.paymentMode.toLowerCase();
        const fm = f.mode.toLowerCase();
        if (gm !== fm && !(fm === 'upi' && gm.includes('upi'))) return false;
      }

      if (f.dateFrom && g.dateISO && g.dateISO < f.dateFrom) return false;
      if (f.dateTo && g.dateISO && g.dateISO > f.dateTo) return false;

      if (f.rcptFrom) {
        if (!isNaN(rcptFromNum) && !isNaN(g.receiptNumeric)) {
          if (g.receiptNumeric < rcptFromNum) return false;
        } else if (g.receiptNo.localeCompare(f.rcptFrom, undefined, { numeric: true }) < 0) {
          return false;
        }
      }
      if (f.rcptTo) {
        if (!isNaN(rcptToNum) && !isNaN(g.receiptNumeric)) {
          if (g.receiptNumeric > rcptToNum) return false;
        } else if (g.receiptNo.localeCompare(f.rcptTo, undefined, { numeric: true }) > 0) {
          return false;
        }
      }

      return true;
    });

    const classOrder = {};
    CONFIG.classes.forEach((c, idx) => { classOrder[c.name] = idx + 1; });

    filtered.sort((a, b) => {
      if (f.sortBy === 'receipt_desc') {
        if (!isNaN(a.receiptNumeric) && !isNaN(b.receiptNumeric) && a.receiptNumeric !== b.receiptNumeric) {
          return b.receiptNumeric - a.receiptNumeric;
        }
        return b.receiptNo.localeCompare(a.receiptNo, undefined, { numeric: true });
      }
      if (f.sortBy === 'date_desc') {
        return b.timestamp - a.timestamp;
      }
      if (f.sortBy === 'student_asc') {
        const ca = classOrder[a.className] || 99;
        const cb = classOrder[b.className] || 99;
        if (ca !== cb) return ca - cb;
        const nameCmp = a.studentName.localeCompare(b.studentName);
        if (nameCmp !== 0) return nameCmp;
      }
      if (!isNaN(a.receiptNumeric) && !isNaN(b.receiptNumeric) && a.receiptNumeric !== b.receiptNumeric) {
        return a.receiptNumeric - b.receiptNumeric;
      }
      return a.receiptNo.localeCompare(b.receiptNo, undefined, { numeric: true });
    });

    this.filteredBundles = filtered;

    // Prune stale selections
    const validKeys = new Set(filtered.map(g => g.groupKey));
    Array.from(this.selectedKeys).forEach(k => {
      if (!validKeys.has(k)) this.selectedKeys.delete(k);
    });

    const scopedBanner = document.getElementById('rb-selected-students-banner');
    const scopedCount = document.getElementById('rb-scoped-stu-count');
    if (scopedBanner) {
      scopedBanner.style.display = this.scopedStudentIds ? 'flex' : 'none';
      if (scopedCount && this.scopedStudentIds) scopedCount.textContent = this.scopedStudentIds.size;
    }

    this._updateSummaryStrip();

    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="10"><div class="empty-state"><h3>No matching receipts found</h3><p>Try adjusting class, month, date, or receipt range filters.</p></div></td></tr>';
      return;
    }

    tbody.innerHTML = filtered.map(g => {
      const checked = this.selectedKeys.has(g.groupKey);
      return `
        <tr>
          <td style="text-align:center;">
            <input type="checkbox" data-key="${this._esc(g.groupKey)}" ${checked ? 'checked' : ''} onchange="ReceiptBundleModule.toggleRowSelect(this.dataset.key, this.checked)">
          </td>
          <td><code><strong>${this._esc(g.receiptNo)}</strong></code></td>
          <td style="white-space:nowrap;">${this._esc(g.dateDisplay)}</td>
          <td><strong>${this._esc(g.studentName)}</strong>${g.admissionNo ? `<div style="font-size:0.72rem;color:var(--text-muted);">ADM: ${this._esc(g.admissionNo)}</div>` : ''}</td>
          <td>${this._esc(g.fatherName)}</td>
          <td><span class="badge badge-secondary">${this._esc(g.className)}</span></td>
          <td style="font-size:0.79rem;color:var(--text-muted);">${this._esc(g.particularsText)}</td>
          <td>${this._esc(g.paymentMode)}</td>
          <td class="tabular" style="text-align:right;"><strong class="text-success">₹${g.totalAmount.toLocaleString('en-IN')}</strong></td>
          <td style="text-align:right;white-space:nowrap;">
            <button type="button" class="btn btn-xs btn-secondary" data-sid="${this._esc(g.studentId)}" data-rcpt="${this._esc(g.receiptNo)}" data-pid="${this._esc(g.items[0]?.id || '')}" onclick="ReceiptModule.openReceiptByGroup(this.dataset.sid, this.dataset.rcpt, this.dataset.pid)">View / Print</button>
          </td>
        </tr>
      `;
    }).join('');
  },

  _updateSummaryStrip() {
    const target = this._getTargetBundles();
    const targetItems = target.flatMap(g => g.items || []);
    const totals = FeeEngine.splitCollectionTotals(targetItems);
    const uniqueStudents = new Set(target.map(g => g.studentId)).size;

    const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setEl('rb-kpi-count', this.filteredBundles.length);
    setEl('rb-kpi-students', uniqueStudents);
    setEl('rb-kpi-school', `₹${totals.school.toLocaleString('en-IN')}`);
    setEl('rb-kpi-transport', `₹${totals.transport.toLocaleString('en-IN')}`);
    setEl('rb-kpi-amount', `₹${totals.total.toLocaleString('en-IN')}`);
    setEl('rb-kpi-target', this.selectedKeys.size > 0
      ? `${this.selectedKeys.size} Selected`
      : `All Filtered (${this.filteredBundles.length})`);

    const allCb = document.getElementById('rb-select-all-cb');
    if (allCb) {
      allCb.checked = this.filteredBundles.length > 0 && this.selectedKeys.size === this.filteredBundles.length;
    }
  },

  toggleRowSelect(key, checked) {
    if (checked) this.selectedKeys.add(key);
    else this.selectedKeys.delete(key);
    this._updateSummaryStrip();
  },

  toggleSelectAll(checked) {
    if (checked) {
      this.filteredBundles.forEach(g => this.selectedKeys.add(g.groupKey));
    } else {
      this.selectedKeys.clear();
    }
    this.renderView();
  },

  _getTargetBundles() {
    if (this.selectedKeys.size > 0) {
      return this.filteredBundles.filter(g => this.selectedKeys.has(g.groupKey));
    }
    return this.filteredBundles;
  },

  openForSelectedStudents() {
    if (typeof StudentsModule !== 'undefined' && StudentsModule.selectedIds.size > 0) {
      this.scopedStudentIds = new Set(StudentsModule.selectedIds);
    } else {
      this.scopedStudentIds = null;
    }
    this.selectedKeys.clear();
    App.switchView('receipts', true);
  },

  clearStudentScope() {
    this.scopedStudentIds = null;
    this.selectedKeys.clear();
    this.renderView();
  },

  resetFilters() {
    ['rb-search-input', 'receipt-bundle-class-filter', 'rb-date-from', 'rb-date-to', 'rb-rcpt-from', 'rb-rcpt-to'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });
    const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; };
    setVal('rb-feetype-filter', 'all');
    setVal('rb-month-filter', 'all');
    setVal('rb-mode-filter', 'all');
    setVal('rb-sort-select', 'receipt_asc');
    this.scopedStudentIds = null;
    this.selectedKeys.clear();
    this.renderView();
  },

  _renderSlipHtml(g, isFullDetail = false) {
    const itemRows = g.items.map((p, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td>${this._esc(ReceiptModule._feeTypeLabel(p.feeType))}</td>
        <td>${this._esc(ReceiptModule._periodLabel(p))}</td>
        <td style="text-align:right;font-weight:700;">₹${Number(p.amount || 0).toLocaleString('en-IN')}</td>
      </tr>
    `).join('');

    const displayRows = isFullDetail || g.items.length <= 4
      ? itemRows
      : `
        <tr>
          <td>1</td>
          <td colspan="2">${this._esc(g.particularsText)}</td>
          <td style="text-align:right;font-weight:700;">₹${g.totalAmount.toLocaleString('en-IN')}</td>
        </tr>
      `;

    return `
      <div class="rb-slip">
        <div>
          <div class="rb-slip-head">
            <div style="display:flex;align-items:center;gap:6px;">
              <img src="logo1.png" style="height:28px;width:28px;object-fit:contain;" alt="" onerror="this.style.display='none'">
              <div>
                <div class="rb-slip-school">${this._esc(CONFIG.school.name)}</div>
                <div class="rb-slip-sub">${this._esc(CONFIG.school.address)} | Ph: ${this._esc(CONFIG.school.phone)}</div>
              </div>
            </div>
            <div class="rb-slip-badge">FEE RECEIPT</div>
          </div>

          <div class="rb-slip-meta">
            <div><strong>Receipt No:</strong> ${this._esc(g.receiptNo)}</div>
            <div style="text-align:right;"><strong>Date:</strong> ${this._esc(g.dateDisplay)}</div>
            <div><strong>Student Name:</strong> ${this._esc(g.studentName)}</div>
            <div style="text-align:right;"><strong>Class:</strong> ${this._esc(g.className)}${g.admissionNo ? ` (${this._esc(g.admissionNo)})` : ''}</div>
            <div><strong>Father's Name:</strong> ${this._esc(g.fatherName)}</div>
            <div style="text-align:right;"><strong>Mode:</strong> ${this._esc(g.paymentMode)}</div>
          </div>

          <table class="rb-slip-table">
            <thead>
              <tr>
                <th style="width:24px;">#</th>
                <th>Fee Type</th>
                <th>Month / Period</th>
                <th style="text-align:right;">Amount</th>
              </tr>
            </thead>
            <tbody>${displayRows}</tbody>
          </table>
        </div>

        <div class="rb-slip-foot">
          <div>
            <div style="font-size:0.68rem;color:#475569;">Session: ${this._esc(g.student?.academicSession || CONFIG.defaultAcademicSession)}</div>
            <div class="rb-slip-amount-box" style="margin-top:3px;">Total Paid: ₹${g.totalAmount.toLocaleString('en-IN')}</div>
          </div>
          <div style="text-align:center;min-width:110px;border-top:1px solid #0f172a;padding-top:2px;font-weight:700;font-size:0.72rem;">
            Authorized Signatory
          </div>
        </div>
      </div>
    `;
  },

  printBundle() {
    const target = this._getTargetBundles();
    if (target.length === 0) {
      if (typeof App !== 'undefined') App.toast('No receipts match the current filter to print.', 'warning');
      return;
    }

    const perPage = parseInt(document.getElementById('rb-layout-select')?.value || '4', 10);
    const gridCls = perPage === 1 ? 'rb-grid-1' : (perPage === 2 ? 'rb-grid-2' : 'rb-grid-4');
    const area = document.getElementById('receipt-bundle-print-area');
    if (!area) return;

    const pagesHtml = [];
    for (let i = 0; i < target.length; i += perPage) {
      const chunk = target.slice(i, i + perPage);
      pagesHtml.push(`
        <div class="rb-print-page">
          <div class="${gridCls}">
            ${chunk.map(g => this._renderSlipHtml(g, perPage === 1)).join('')}
          </div>
        </div>
      `);
    }

    area.innerHTML = pagesHtml.join('');

    if (!this._afterPrintBound) {
      window.addEventListener('afterprint', () => {
        document.body.classList.remove('printing-receipt-bundle');
      });
      this._afterPrintBound = true;
    }

    document.body.classList.add('printing-receipt-bundle');
    setTimeout(() => {
      window.print();
    }, 60);
  },

  downloadBundlePDF() {
    const target = this._getTargetBundles();
    if (target.length === 0) {
      if (typeof App !== 'undefined') App.toast('No receipts match the current filter to download.', 'warning');
      return;
    }

    if (typeof window.jspdf === 'undefined' || !window.jspdf.jsPDF) {
      if (typeof App !== 'undefined') App.toast('PDF library offline — opening print dialog.', 'info');
      this.printBundle();
      return;
    }

    const perPage = parseInt(document.getElementById('rb-layout-select')?.value || '4', 10);
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = 210;
    const pageH = 297;
    const margin = 8;
    const gap = 5;

    const cols = perPage === 4 ? 2 : 1;
    const rows = perPage === 1 ? 1 : 2;
    const cardW = (pageW - margin * 2 - gap * (cols - 1)) / cols;
    const cardH = (pageH - margin * 2 - gap * (rows - 1)) / rows;

    const fitText = (str, maxW) => {
      const s = this._pdfSafe(str);
      if (doc.getTextWidth(s) <= maxW) return s;
      let out = s;
      while (out.length > 3 && doc.getTextWidth(out + '...') > maxW) {
        out = out.slice(0, -1);
      }
      return out + '...';
    };

    target.forEach((g, idx) => {
      const posInPage = idx % perPage;
      if (idx > 0 && posInPage === 0) doc.addPage();

      const col = posInPage % cols;
      const row = Math.floor(posInPage / cols);
      const x = margin + col * (cardW + gap);
      const y = margin + row * (cardH + gap);

      // Outer slip border
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.45);
      doc.roundedRect(x, y, cardW, cardH, 2, 2);

      const pad = 4;
      const innerW = cardW - pad * 2;
      let cy = y + 6;

      // School Header
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(perPage === 1 ? 14 : 9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(fitText(CONFIG.school.name, innerW - 22), x + pad, cy);

      doc.setFillColor(15, 23, 42);
      doc.rect(x + cardW - pad - 21, y + 2.5, 21, 5, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(6.5);
      doc.text('RECEIPT', x + cardW - pad - 10.5, y + 5.8, { align: 'center' });

      cy += 3.5;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(perPage === 1 ? 9 : 6.8);
      doc.setTextColor(71, 85, 105);
      doc.text(fitText(`${CONFIG.school.address} | Ph: ${CONFIG.school.phone}`, innerW), x + pad, cy);

      cy += 2.5;
      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.35);
      doc.line(x + pad, cy, x + cardW - pad, cy);
      cy += 4.5;

      // Metadata Box (Receipt No, Date, Student Name, Father Name, Class, Mode)
      const metaH = perPage === 1 ? 26 : 21;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.25);
      doc.rect(x + pad, cy - 3.2, innerW, metaH, 'FD');

      const fs = perPage === 1 ? 10 : 7.8;
      const lineStep = perPage === 1 ? 6 : 4.8;

      doc.setFontSize(fs);
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.text(fitText(`Receipt No: ${g.receiptNo}`, innerW * 0.54), x + pad + 2, cy);
      doc.setFont('helvetica', 'normal');
      doc.text(fitText(`Date: ${g.dateDisplay}`, innerW * 0.42), x + cardW - pad - 2, cy, { align: 'right' });

      cy += lineStep;
      doc.setFont('helvetica', 'bold');
      doc.text(fitText(`Student: ${g.studentName}`, innerW * 0.54), x + pad + 2, cy);
      doc.setFont('helvetica', 'normal');
      doc.text(fitText(`Class: ${g.className}${g.admissionNo ? ` (${g.admissionNo})` : ''}`, innerW * 0.42), x + cardW - pad - 2, cy, { align: 'right' });

      cy += lineStep;
      doc.text(fitText(`Father: ${g.fatherName}`, innerW * 0.54), x + pad + 2, cy);
      doc.text(fitText(`Mode: ${g.paymentMode}`, innerW * 0.42), x + cardW - pad - 2, cy, { align: 'right' });

      cy += lineStep;
      doc.setFontSize(perPage === 1 ? 9 : 7.2);
      doc.setTextColor(51, 65, 85);
      doc.text(fitText(`Session: ${g.student?.academicSession || CONFIG.defaultAcademicSession}`, innerW - 4), x + pad + 2, cy);

      cy += (perPage === 1 ? 8 : 6);

      // Particulars Table Header
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(203, 213, 225);
      doc.rect(x + pad, cy - 3.5, innerW, 5.5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(perPage === 1 ? 9.5 : 7.2);
      doc.setTextColor(15, 23, 42);
      doc.text('Particulars / Months', x + pad + 2, cy);
      doc.text('Amount', x + cardW - pad - 2, cy, { align: 'right' });
      cy += 5;

      // Particular rows (compact up to 6 lines)
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(perPage === 1 ? 9.5 : 7.3);
      const maxItems = perPage === 1 ? 14 : 6;
      const lines = g.items.length <= maxItems
        ? g.items.map((p, i) => ({
            text: `${i + 1}. ${ReceiptModule._feeTypeLabel(p.feeType)} (${ReceiptModule._periodLabel(p)})`,
            amt: `Rs. ${Number(p.amount || 0).toLocaleString('en-IN')}`
          }))
        : [{
            text: g.particularsText,
            amt: `Rs. ${g.totalAmount.toLocaleString('en-IN')}`
          }];

      lines.forEach(ln => {
        if (cy > y + cardH - 20) return;
        doc.text(fitText(ln.text, innerW - 24), x + pad + 2, cy);
        doc.text(ln.amt, x + cardW - pad - 2, cy, { align: 'right' });
        cy += (perPage === 1 ? 5.5 : 4.2);
      });

      // Footer Amount + Signature
      const footY = y + cardH - 8;
      doc.setFillColor(239, 246, 255);
      doc.setDrawColor(191, 219, 254);
      doc.roundedRect(x + pad, footY - 5, perPage === 1 ? 65 : 42, 7.5, 1, 1, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(perPage === 1 ? 11.5 : 8.5);
      doc.setTextColor(30, 58, 138);
      doc.text(`Total: Rs. ${g.totalAmount.toLocaleString('en-IN')}`, x + pad + 2.5, footY);

      doc.setDrawColor(15, 23, 42);
      doc.setLineWidth(0.25);
      doc.line(x + cardW - pad - 32, footY - 3, x + cardW - pad, footY - 3);
      doc.setFontSize(perPage === 1 ? 8.5 : 6.8);
      doc.setTextColor(15, 23, 42);
      doc.text('Authorized Signatory', x + cardW - pad - 16, footY + 1, { align: 'center' });
    });

    const tag = this._getFilterTagText().replace(/[^a-z0-9]/gi, '_').replace(/_+/g, '_').slice(0, 32);
    doc.save(`Receipt_Bundle_${tag || 'All'}_${new Date().toISOString().slice(0, 10)}.pdf`);
    if (typeof App !== 'undefined') App.toast(`Downloaded PDF bundle (${target.length} receipts).`, 'success');
  },

  downloadBundleWord() {
    const target = this._getTargetBundles();
    if (target.length === 0) {
      if (typeof App !== 'undefined') App.toast('No receipts match the current filter to export.', 'warning');
      return;
    }

    const totalAmt = target.reduce((s, g) => s + g.totalAmount, 0);
    const filterTag = this._getFilterTagText();

    const slipsHtml = target.map(g => `
      <div class="slip">
        <div class="slip-head">
          <strong>${this._esc(CONFIG.school.name)}</strong>
          <span class="badge">FEE RECEIPT</span>
        </div>
        <div class="slip-sub">${this._esc(CONFIG.school.address)} | Ph: ${this._esc(CONFIG.school.phone)}</div>
        <table class="meta-tbl">
          <tr>
            <td><strong>Receipt No:</strong> ${this._esc(g.receiptNo)}</td>
            <td style="text-align:right;"><strong>Date:</strong> ${this._esc(g.dateDisplay)}</td>
          </tr>
          <tr>
            <td><strong>Student Name:</strong> ${this._esc(g.studentName)}</td>
            <td style="text-align:right;"><strong>Class:</strong> ${this._esc(g.className)} ${g.admissionNo ? `(${this._esc(g.admissionNo)})` : ''}</td>
          </tr>
          <tr>
            <td><strong>Father's Name:</strong> ${this._esc(g.fatherName)}</td>
            <td style="text-align:right;"><strong>Mode:</strong> ${this._esc(g.paymentMode)}</td>
          </tr>
        </table>
        <div class="part-line"><strong>Particulars:</strong> ${this._esc(g.particularsText)}</div>
        <div class="slip-foot">
          <span class="amt">Total Paid: ₹${g.totalAmount.toLocaleString('en-IN')}</span>
          <span style="float:right;border-top:1px solid #0f172a;padding-top:2px;">Authorized Signatory</span>
        </div>
      </div>
    `).join('');

    const docHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office"
            xmlns:w="urn:schemas-microsoft-com:office:word"
            xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8">
        <title>Receipt Bundle - ${this._esc(CONFIG.school.name)}</title>
        <style>
          @page { size: A4 portrait; margin: 10mm; }
          body { font-family: Arial, sans-serif; color: #0f172a; font-size: 9.5pt; }
          h2 { margin: 0 0 4px; font-size: 14pt; }
          .meta { font-size: 8.5pt; color: #475569; margin-bottom: 10px; }
          table.reg { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 8.5pt; }
          table.reg th, table.reg td { border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; }
          table.reg th { background: #1e293b; color: #ffffff; }
          .slip { border: 1.5px solid #0f172a; padding: 8px 10px; margin-bottom: 10px; page-break-inside: avoid; }
          .slip-head { display: flex; justify-content: space-between; font-size: 10.5pt; }
          .badge { background: #0f172a; color: #fff; padding: 1px 6px; font-size: 8pt; float: right; }
          .slip-sub { font-size: 7.5pt; color: #475569; border-bottom: 1px solid #0f172a; padding-bottom: 3px; margin-bottom: 5px; }
          table.meta-tbl { width: 100%; border-collapse: collapse; font-size: 8.5pt; margin-bottom: 4px; }
          table.meta-tbl td { padding: 2px 0; }
          .part-line { font-size: 8.5pt; background: #f8fafc; padding: 4px 6px; border: 1px solid #cbd5e1; margin-bottom: 6px; }
          .slip-foot { font-size: 9pt; padding-top: 4px; overflow: hidden; }
          .amt { font-weight: bold; color: #1e3a8a; font-size: 10pt; }
        </style>
      </head>
      <body>
        <h2>${this._esc(CONFIG.school.name)} — Receipt Bundle</h2>
        <div class="meta">
          <strong>Filter:</strong> ${this._esc(filterTag)} &nbsp;|&nbsp;
          <strong>Total Receipts:</strong> ${target.length} &nbsp;|&nbsp;
          <strong>Total Amount:</strong> ₹${totalAmt.toLocaleString('en-IN')} &nbsp;|&nbsp;
          <strong>Generated:</strong> ${new Date().toLocaleDateString('en-IN')}
        </div>
        <table class="reg">
          <thead>
            <tr>
              <th>#</th>
              <th>Receipt No</th>
              <th>Date</th>
              <th>Student Name</th>
              <th>Father's Name</th>
              <th>Class</th>
              <th>Particulars</th>
              <th>Mode</th>
              <th style="text-align:right;">Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            ${target.map((g, i) => `
              <tr>
                <td>${i + 1}</td>
                <td><strong>${this._esc(g.receiptNo)}</strong></td>
                <td>${this._esc(g.dateDisplay)}</td>
                <td><strong>${this._esc(g.studentName)}</strong></td>
                <td>${this._esc(g.fatherName)}</td>
                <td>${this._esc(g.className)}</td>
                <td>${this._esc(g.particularsText)}</td>
                <td>${this._esc(g.paymentMode)}</td>
                <td style="text-align:right;"><strong>₹${g.totalAmount.toLocaleString('en-IN')}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        <div style="page-break-before: always;"></div>
        ${slipsHtml}
      </body>
      </html>
    `;

    const tag = filterTag.replace(/[^a-z0-9]/gi, '_').replace(/_+/g, '_').slice(0, 32);
    ReportsModule._downloadWordHtml(docHtml, `Receipt_Bundle_${tag || 'All'}_${new Date().toISOString().slice(0, 10)}.doc`);
    if (typeof App !== 'undefined') App.toast(`Downloaded Word bundle (${target.length} receipts).`, 'success');
  },

  downloadBundleCSV() {
    const target = this._getTargetBundles();
    if (target.length === 0) {
      if (typeof App !== 'undefined') App.toast('No receipts match the current filter to export.', 'warning');
      return;
    }

    const escCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['S.No', 'Receipt No', 'Date', 'Student Name', 'Father Name', 'Class', 'ADM No', 'Particulars / Months', 'Payment Mode', 'Amount']
    ];

    target.forEach((g, idx) => {
      rows.push([
        idx + 1,
        g.receiptNo,
        g.dateDisplay,
        g.studentName,
        g.fatherName,
        g.className,
        g.admissionNo || '',
        g.particularsText,
        g.paymentMode,
        g.totalAmount
      ]);
    });

    const csv = '\uFEFF' + rows.map(r => r.map(escCsv).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const tag = this._getFilterTagText().replace(/[^a-z0-9]/gi, '_').replace(/_+/g, '_').slice(0, 32);
    link.href = URL.createObjectURL(blob);
    link.download = `Receipt_Bundle_${tag || 'All'}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (typeof App !== 'undefined') App.toast(`Downloaded CSV bundle (${target.length} receipts).`, 'success');
  }
};
