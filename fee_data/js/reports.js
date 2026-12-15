/**
 * Reports Module - Financial Reports + CSV / Word (.doc) / PDF Exports
 */
const ReportsModule = {
  activeReportType: 'collection_daily',

  _esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  renderReport(reportType) {
    this.activeReportType = reportType || this.activeReportType;
    const container = document.getElementById('report-output-container');
    if (!container) return;

    const students = Store.getStudents();
    const payments = Store.getPayments().filter(p => FeeEngine.isCoreFeePayment(p));
    const classOverrides = Store.getClassOverrides();
    const currentMonthIdx = FeeEngine.getCurrentSessionMonthIndex();

    let html = '';

    switch (this.activeReportType) {
      case 'collection_daily': {
        const todayStr = new Date().toISOString().split('T')[0];
        const dailyPayments = payments.filter(p => {
          if (!p || !p.createdAt) return false;
          const str = typeof p.createdAt === 'string' ? p.createdAt : String(p.createdAt);
          return str.startsWith(todayStr);
        });
        const totals = FeeEngine.splitCollectionTotals(dailyPayments);

        html = `
          <div class="card-header">
            <h3 class="card-title">Daily Fee Collection (${todayStr})</h3>
            <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
              <span class="badge badge-success">School: ₹${totals.school.toLocaleString('en-IN')}</span>
              <span class="badge badge-warning">Transport: ₹${totals.transport.toLocaleString('en-IN')}</span>
              <span class="badge badge-primary">Total Today: ₹${totals.total.toLocaleString('en-IN')}</span>
            </div>
          </div>
          <div class="table-container">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Receipt #</th>
                  <th>Student</th>
                  <th>Class</th>
                  <th>Fee Type</th>
                  <th>Period</th>
                  <th>Mode</th>
                  <th style="text-align:right;">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${dailyPayments.length === 0 ? '<tr><td colspan="7" style="text-align:center;padding:1.5rem;color:var(--text-muted);">No payments recorded today.</td></tr>' :
                  dailyPayments.map(p => {
                    const s = students.find(st => st.id === p.studentId);
                    return `
                      <tr>
                        <td><code>${this._esc(p.receiptNo)}</code></td>
                        <td><strong>${this._esc(s ? s.name : 'Unknown')}</strong></td>
                        <td>${this._esc(s ? s.className : '-')}</td>
                        <td>${this._esc(p.feeType)}</td>
                        <td>${this._esc(p.monthKey || 'One-Time')}</td>
                        <td>${this._esc(p.paymentMode)}</td>
                        <td style="text-align:right;"><strong>₹${Number(p.amount || 0).toLocaleString('en-IN')}</strong></td>
                      </tr>
                    `;
                  }).join('')
                }
              </tbody>
            </table>
          </div>
        `;
        break;
      }

      case 'concession_impact': {
        const concessionStats = {};
        Object.keys(CONFIG.primaryConcessions).forEach(key => {
          concessionStats[key] = { label: CONFIG.primaryConcessions[key].label, count: 0, totalDiscount: 0 };
        });

        students.forEach(s => {
          const type = s.concessionType || 'NONE';
          const summary = FeeEngine.calculateStudentFee(s, payments, classOverrides, [], 12);
          if (!concessionStats[type]) {
            concessionStats[type] = { label: type, count: 0, totalDiscount: 0 };
          }
          concessionStats[type].count += 1;
          concessionStats[type].totalDiscount += (summary.monthlyDiscount * summary.applicableMonthsCount);
        });

        html = `
          <div class="card-header">
            <h3 class="card-title">Concession Financial Impact (Annual)</h3>
          </div>
          <div class="table-container">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Concession Category</th>
                  <th>Policy</th>
                  <th>Students</th>
                  <th style="text-align:right;">Annual Discount</th>
                </tr>
              </thead>
              <tbody>
                ${Object.keys(concessionStats).map(key => {
                  const item = concessionStats[key];
                  const conf = CONFIG.primaryConcessions[key] || {};
                  return `
                    <tr>
                      <td><strong>${this._esc(item.label)}</strong></td>
                      <td>${conf.monthlyDiscountPercent || 0}% Monthly Off ${conf.waivesAdmission ? '+ Free Admission' : ''}</td>
                      <td>${item.count}</td>
                      <td style="text-align:right;"><strong style="color:var(--warning);">₹${item.totalDiscount.toLocaleString('en-IN')}</strong></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `;
        break;
      }

      case 'class_pending': {
        const classSummary = CONFIG.classes.map(c => {
          const classStudents = students.filter(s => FirebaseService.normalizeClassName(s.className) === c.name);
          let paidCount = 0;
          let pendingTotal = 0;
          const stuIds = new Set();

          classStudents.forEach(s => {
            stuIds.add(s.id);
            const sum = FeeEngine.calculateStudentFee(s, payments, classOverrides, [], currentMonthIdx);
            if (sum.totalPendingAmount === 0) paidCount++;
            pendingTotal += sum.totalPendingAmount;
          });

          const clsTotals = FeeEngine.splitCollectionTotals(payments.filter(p => stuIds.has(p.studentId)));
          return {
            className: c.name,
            totalStudents: classStudents.length,
            paidStudents: paidCount,
            defaultersCount: classStudents.length - paidCount,
            schoolCollected: clsTotals.school,
            transportCollected: clsTotals.transport,
            totalCollected: clsTotals.total,
            pendingTotal
          };
        });

        const curMonth = FeeEngine.getCurrentSessionMonth();
        const grandTotals = FeeEngine.splitCollectionTotals(payments);
        html = `
          <div class="card-header">
            <h3 class="card-title">Class-Wise Collection &amp; Dues (Up to ${curMonth.name})</h3>
            <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
              <span class="badge badge-success">School: ₹${grandTotals.school.toLocaleString('en-IN')}</span>
              <span class="badge badge-warning">Transport: ₹${grandTotals.transport.toLocaleString('en-IN')}</span>
              <span class="badge badge-primary">Total: ₹${grandTotals.total.toLocaleString('en-IN')}</span>
            </div>
          </div>
          <div class="table-container">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Class</th>
                  <th>Students</th>
                  <th>Clear</th>
                  <th>Pending</th>
                  <th style="text-align:right;">School Fee</th>
                  <th style="text-align:right;">Transport Fee</th>
                  <th style="text-align:right;">Total Collected</th>
                  <th style="text-align:right;">Total Due</th>
                </tr>
              </thead>
              <tbody>
                ${classSummary.map(cs => `
                  <tr>
                    <td><strong>${cs.className}</strong></td>
                    <td>${cs.totalStudents}</td>
                    <td><span class="badge badge-success">${cs.paidStudents}</span></td>
                    <td><span class="badge badge-danger">${cs.defaultersCount}</span></td>
                    <td style="text-align:right;"><strong class="text-success">₹${cs.schoolCollected.toLocaleString('en-IN')}</strong></td>
                    <td style="text-align:right;"><strong class="text-info">₹${cs.transportCollected.toLocaleString('en-IN')}</strong></td>
                    <td style="text-align:right;"><strong>₹${cs.totalCollected.toLocaleString('en-IN')}</strong></td>
                    <td style="text-align:right;"><strong style="color:var(--danger);">₹${cs.pendingTotal.toLocaleString('en-IN')}</strong></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `;
        break;
      }

      default: {
        const sortedPayments = [...payments]
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
          .slice(0, 150);
        const histTotals = FeeEngine.splitCollectionTotals(payments);

        html = `
          <div class="card-header">
            <h3 class="card-title">Payment History Ledger (Latest ${sortedPayments.length})</h3>
            <div style="display:flex;gap:0.4rem;flex-wrap:wrap;">
              <span class="badge badge-success">School: ₹${histTotals.school.toLocaleString('en-IN')}</span>
              <span class="badge badge-warning">Transport: ₹${histTotals.transport.toLocaleString('en-IN')}</span>
              <span class="badge badge-primary">Total: ₹${histTotals.total.toLocaleString('en-IN')}</span>
            </div>
          </div>
          <div class="table-container">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Receipt #</th>
                  <th>Date</th>
                  <th>Student</th>
                  <th>Fee Type</th>
                  <th>Mode</th>
                  <th style="text-align:right;">Amount</th>
                </tr>
              </thead>
              <tbody>
                ${sortedPayments.length === 0 ? '<tr><td colspan="6" style="text-align:center;padding:1.5rem;color:var(--text-muted);">No payments recorded yet.</td></tr>' :
                  sortedPayments.map(p => {
                    const s = students.find(st => st.id === p.studentId);
                    return `
                      <tr>
                        <td><code>${this._esc(p.receiptNo)}</code></td>
                        <td>${new Date(p.createdAt).toLocaleDateString('en-IN')}</td>
                        <td><strong>${this._esc(s ? s.name : p.studentId)}</strong> ${s ? `<span style="color:var(--text-muted);font-size:0.75rem;">(${this._esc(s.className)})</span>` : ''}</td>
                        <td>${this._esc(p.feeType)} (${this._esc(p.monthKey || 'One-Time')})</td>
                        <td>${this._esc(p.paymentMode)}</td>
                        <td style="text-align:right;"><strong>₹${Number(p.amount || 0).toLocaleString('en-IN')}</strong></td>
                      </tr>
                    `;
                  }).join('')
                }
              </tbody>
            </table>
          </div>
        `;
      }
    }

    container.innerHTML = html;
  },

  // ===== REGISTER DATA BUILDER (FOR WORD & PDF EXPORTS) =====
  _buildRegisterExportData() {
    const hasStudentsMod = typeof StudentsModule !== 'undefined';
    const classFilter = hasStudentsMod ? (StudentsModule.classFilter || 'all') : 'all';
    const feeType = hasStudentsMod ? (StudentsModule.feeTypeFilter || 'all') : 'all';
    const statusFilter = hasStudentsMod ? (StudentsModule.statusFilter || 'all') : 'all';

    const studentsList = hasStudentsMod && StudentsModule.lazyState?.filtered?.length
      ? StudentsModule.lazyState.filtered
      : (hasStudentsMod ? StudentsModule.sortClasswise(Store.getStudents()) : Store.getStudents());

    const payments = Store.getPayments();
    const overrides = Store.getClassOverrides();
    const curIdx = FeeEngine.getCurrentSessionMonthIndex();

    const rows = studentsList.map((s, idx) => {
      const sum = FeeEngine.calculateStudentFee(s, payments, overrides, [], curIdx);
      const fullSum = FeeEngine.calculateStudentFee(s, payments, overrides, [], 12);

      const monthCells = CONFIG.months.map(m => {
        const tm = fullSum.monthlyLedger.find(x => x.monthKey === m.key);
        const tr = fullSum.transport.ledger.find(x => x.monthKey === m.key);

        if (feeType === 'tuition') {
          if (!tm || tm.status === 'Nil' || tm.isExempt) return { label: 'NIL', tone: 'nil' };
          if (tm.status === 'Paid') {
            const rc = tm.payments?.[0]?.receiptNo ? ` (${tm.payments[0].receiptNo})` : '';
            return { label: `Paid${rc}`, tone: 'paid' };
          }
          if (tm.status === 'Partially Paid') return { label: `Part ₹${tm.balance}`, tone: 'part' };
          return { label: `Due ₹${tm.balance}`, tone: 'due' };
        }

        if (feeType === 'transport') {
          if (!fullSum.transport.isAvailed || !tr || tr.status === 'Nil' || tr.status === 'Not Applicable') {
            return { label: 'NIL', tone: 'nil' };
          }
          if (tr.status === 'Paid') {
            const rc = tr.payments?.[0]?.receiptNo ? ` (${tr.payments[0].receiptNo})` : '';
            return { label: `Paid${rc}`, tone: 'paid' };
          }
          if (tr.status === 'Partially Paid') return { label: `Part ₹${tr.balance}`, tone: 'part' };
          return { label: `Due ₹${tr.balance}`, tone: 'due' };
        }

        // Combined 'all'
        const tNil = !tm || tm.status === 'Nil' || tm.isExempt;
        const trNil = !fullSum.transport.isAvailed || !tr || tr.status === 'Nil' || tr.status === 'Not Applicable';
        if (tNil && trNil) return { label: 'NIL', tone: 'nil' };

        const tPaid = tNil || tm.status === 'Paid' || tm.status === 'Waived';
        const trPaid = trNil || tr.status === 'Paid' || tr.status === 'Waived';
        if (tPaid && trPaid) {
          const rc = tm?.payments?.[0]?.receiptNo || tr?.payments?.[0]?.receiptNo || '';
          return { label: rc ? `Paid (${rc})` : 'Paid', tone: 'paid' };
        }

        const totalBal = (tNil ? 0 : tm.balance) + (trNil ? 0 : tr.balance);
        const anyPaid = (!tNil && tm.paid > 0) || (!trNil && tr.paid > 0);
        return { label: `${anyPaid ? 'Part' : 'Due'} ₹${totalBal}`, tone: anyPaid ? 'part' : 'due' };
      });

      const dueAmount = feeType === 'tuition'
        ? sum.monthlyFeePendingTotal
        : (feeType === 'transport' ? sum.transportFeePendingTotal : sum.totalPendingAmount);

      return {
        sNo: idx + 1,
        name: s.name || '',
        fatherName: s.fatherName || '',
        admNo: s.admissionNo || '',
        className: FirebaseService.normalizeClassName(s.className),
        months: monthCells,
        dueAmount
      };
    });

    const feeTypeLabel = feeType === 'tuition' ? 'Tuition Fee' : (feeType === 'transport' ? 'Transport Fee' : 'All Fees (Tuition + Transport)');
    const classLabel = classFilter === 'all' ? 'All Classes' : classFilter;
    const statusLabel = statusFilter === 'all' ? 'All Statuses' : statusFilter.toUpperCase();

    return { rows, classLabel, feeTypeLabel, statusLabel, dateStr: new Date().toLocaleDateString('en-IN') };
  },

  _downloadWordHtml(htmlDoc, filename) {
    const blob = new Blob(['\ufeff', htmlDoc], { type: 'application/msword;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  },

  exportRegisterToWord() {
    const { rows, classLabel, feeTypeLabel, statusLabel, dateStr } = this._buildRegisterExportData();
    if (rows.length === 0) {
      if (typeof App !== 'undefined') App.toast('No student records to export.', 'warning');
      return;
    }

    const totalDue = rows.reduce((s, r) => s + r.dueAmount, 0);
    const cellStyle = (tone) => {
      if (tone === 'paid') return 'background:#dcfce7;color:#166534;font-weight:bold;';
      if (tone === 'due') return 'background:#ffe4e6;color:#9f1239;font-weight:bold;';
      if (tone === 'part') return 'background:#fef3c7;color:#92400e;font-weight:bold;';
      return 'background:#f1f5f9;color:#64748b;';
    };

    const docHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office"
            xmlns:w="urn:schemas-microsoft-com:office:word"
            xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8">
        <title>Fee Register - ${this._esc(CONFIG.school.name)}</title>
        <style>
          @page { size: A4 landscape; margin: 10mm; }
          body { font-family: Arial, sans-serif; color: #0f172a; font-size: 10pt; }
          h2 { margin: 0 0 4px; font-size: 15pt; }
          .meta { font-size: 9pt; color: #475569; margin-bottom: 10px; }
          table { width: 100%; border-collapse: collapse; font-size: 8pt; }
          th, td { border: 1px solid #cbd5e1; padding: 4px 5px; text-align: center; }
          th { background: #1e293b; color: #ffffff; font-weight: bold; }
          td.left, th.left { text-align: left; }
          td.right, th.right { text-align: right; }
        </style>
      </head>
      <body>
        <h2>${this._esc(CONFIG.school.name)} — Fee Register (${CONFIG.defaultAcademicSession})</h2>
        <div class="meta">
          <strong>Class:</strong> ${this._esc(classLabel)} &nbsp;|&nbsp;
          <strong>Fee Head:</strong> ${this._esc(feeTypeLabel)} &nbsp;|&nbsp;
          <strong>Status:</strong> ${this._esc(statusLabel)} &nbsp;|&nbsp;
          <strong>Generated:</strong> ${this._esc(dateStr)} &nbsp;|&nbsp;
          <strong>Students:</strong> ${rows.length} &nbsp;|&nbsp;
          <strong>Total Due:</strong> ₹${totalDue.toLocaleString('en-IN')}
        </div>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th class="left">Student Name</th>
              <th class="left">Father</th>
              <th>Class</th>
              ${CONFIG.months.map(m => `<th>${m.key}</th>`).join('')}
              <th class="right">Due (₹)</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map(r => `
              <tr>
                <td>${r.sNo}</td>
                <td class="left"><strong>${this._esc(r.name)}</strong><br><span style="color:#64748b;font-size:7pt;">${this._esc(r.admNo)}</span></td>
                <td class="left">${this._esc(r.fatherName || '—')}</td>
                <td>${this._esc(r.className)}</td>
                ${r.months.map(c => `<td style="${cellStyle(c.tone)}">${this._esc(c.label)}</td>`).join('')}
                <td class="right"><strong>₹${r.dueAmount.toLocaleString('en-IN')}</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </body>
      </html>
    `;

    const safeClass = classLabel.replace(/[^a-z0-9]/gi, '_');
    this._downloadWordHtml(docHtml, `Fee_Register_${safeClass}_${new Date().toISOString().slice(0, 10)}.doc`);
    if (typeof App !== 'undefined') App.toast('Exported Fee Register to Word (.doc).', 'success');
  },

  exportRegisterToPDF() {
    const { rows, classLabel, feeTypeLabel, statusLabel, dateStr } = this._buildRegisterExportData();
    if (rows.length === 0) {
      if (typeof App !== 'undefined') App.toast('No student records to export.', 'warning');
      return;
    }

    const totalDue = rows.reduce((s, r) => s + r.dueAmount, 0);

    if (typeof window.jspdf !== 'undefined' && window.jspdf.jsPDF) {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

      doc.setFontSize(14);
      doc.text(`${CONFIG.school.name} — Fee Register (${CONFIG.defaultAcademicSession})`, 14, 14);
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text(`Class: ${classLabel}  |  Fee Head: ${feeTypeLabel}  |  Status: ${statusLabel}  |  Date: ${dateStr}  |  Total Due: Rs. ${totalDue.toLocaleString('en-IN')}`, 14, 20);

      const head = [['#', 'Student', 'Class', ...CONFIG.months.map(m => m.key), 'Due']];
      const body = rows.map(r => [
        r.sNo,
        `${r.name}${r.admNo ? ` (${r.admNo})` : ''}`,
        r.className,
        ...r.months.map(c => c.label.replace('₹', 'Rs.')),
        `Rs.${r.dueAmount.toLocaleString('en-IN')}`
      ]);

      if (typeof doc.autoTable === 'function') {
        doc.autoTable({
          startY: 24,
          head,
          body,
          styles: { fontSize: 6.8, cellPadding: 1.5, halign: 'center' },
          columnStyles: { 1: { halign: 'left', cellWidth: 34 }, 15: { halign: 'right', fontStyle: 'bold' } },
          headStyles: { fillColor: [30, 41, 59], textColor: 255 },
          didParseCell(data) {
            if (data.section === 'body' && data.column.index >= 3 && data.column.index <= 14) {
              const txt = String(data.cell.raw || '');
              if (txt.startsWith('Paid')) {
                data.cell.styles.fillColor = [220, 252, 231];
                data.cell.styles.textColor = [22, 101, 52];
              } else if (txt.startsWith('Due')) {
                data.cell.styles.fillColor = [255, 228, 230];
                data.cell.styles.textColor = [159, 18, 57];
              } else if (txt.startsWith('Part')) {
                data.cell.styles.fillColor = [254, 243, 199];
                data.cell.styles.textColor = [146, 64, 14];
              } else if (txt === 'NIL') {
                data.cell.styles.fillColor = [241, 245, 249];
                data.cell.styles.textColor = [100, 116, 139];
              }
            }
          }
        });
      }

      const safeClass = classLabel.replace(/[^a-z0-9]/gi, '_');
      doc.save(`Fee_Register_${safeClass}_${new Date().toISOString().slice(0, 10)}.pdf`);
      if (typeof App !== 'undefined') App.toast('Exported Fee Register to PDF.', 'success');
      return;
    }

    // Fallback if jsPDF CDN is unavailable offline
    if (typeof App !== 'undefined') App.toast('PDF library offline — opening print dialog.', 'info');
    window.print();
  },

  exportActiveReportToWord() {
    const container = document.getElementById('report-output-container');
    const table = container?.querySelector('table');
    if (!table) {
      if (typeof App !== 'undefined') App.toast('No report table to export.', 'warning');
      return;
    }
    const title = container.querySelector('.card-title')?.innerText || 'Fee Report';
    const docHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office"
            xmlns:w="urn:schemas-microsoft-com:office:word"
            xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="utf-8"><style>
        @page { size: A4 landscape; margin: 12mm; }
        body { font-family: Arial, sans-serif; font-size: 10pt; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 9pt; }
        th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
        th { background: #1e293b; color: #fff; }
      </style></head>
      <body>
        <h2>${this._esc(CONFIG.school.name)} — ${this._esc(title)}</h2>
        <div>Generated: ${new Date().toLocaleDateString('en-IN')}</div>
        ${table.outerHTML}
      </body></html>
    `;
    this._downloadWordHtml(docHtml, `Report_${this.activeReportType}_${new Date().toISOString().slice(0, 10)}.doc`);
    if (typeof App !== 'undefined') App.toast('Exported report to Word (.doc).', 'success');
  },

  exportActiveReportToPDF() {
    const container = document.getElementById('report-output-container');
    const table = container?.querySelector('table');
    if (!table) {
      if (typeof App !== 'undefined') App.toast('No report table to export.', 'warning');
      return;
    }
    if (typeof window.jspdf !== 'undefined' && window.jspdf.jsPDF) {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const title = container.querySelector('.card-title')?.innerText || 'Fee Report';
      doc.setFontSize(13);
      doc.text(`${CONFIG.school.name} — ${title}`, 14, 14);
      if (typeof doc.autoTable === 'function') {
        doc.autoTable({ html: table, startY: 20, styles: { fontSize: 8.5 } });
      }
      doc.save(`Report_${this.activeReportType}_${new Date().toISOString().slice(0, 10)}.pdf`);
      if (typeof App !== 'undefined') App.toast('Exported report to PDF.', 'success');
      return;
    }
    window.print();
  },

  exportToCSV() {
    const table = document.querySelector('#report-output-container table');
    if (!table) {
      if (typeof App !== 'undefined') App.toast('No report table to export.', 'warning');
      return;
    }

    const csv = [];
    table.querySelectorAll('tr').forEach(tr => {
      const row = [];
      tr.querySelectorAll('td, th').forEach(cell => {
        const text = cell.innerText.replace(/(\r\n|\n|\r)/gm, ' ').trim().replace(/"/g, '""');
        row.push('"' + text + '"');
      });
      csv.push(row.join(','));
    });

    const csvFile = new Blob([csv.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const downloadLink = document.createElement('a');
    downloadLink.download = `School_Fee_Report_${this.activeReportType}_${new Date().toISOString().slice(0, 10)}.csv`;
    downloadLink.href = window.URL.createObjectURL(csvFile);
    downloadLink.style.display = 'none';
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
  }
};
