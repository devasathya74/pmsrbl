/**
 * WhatsApp Fee Reminder Module
 * Integrated fee reminder generator (Dual / Hindi / English), preview modal controller, and wa.me deep link launcher.
 */
const WhatsAppModule = {
  normalizePhoneNumber(mobile) {
    if (!mobile) return null;
    let cleaned = String(mobile).replace(/\D/g, '');
    if (cleaned.length === 10) {
      cleaned = '91' + cleaned;
    } else if (cleaned.length === 12 && cleaned.startsWith('91')) {
      // already includes 91
    } else {
      return null;
    }
    return '+' + cleaned;
  },

  isDuplicateReminder(studentId, thresholdHours = CONFIG.whatsapp.duplicateProtectionHours) {
    const logs = Store.getWhatsAppLogs();
    const recentLog = logs.find(l => l.studentId === studentId);
    if (!recentLog) return { isDuplicate: false };

    const lastSentTime = new Date(recentLog.sentAt).getTime();
    const now = Date.now();
    const hoursPassed = (now - lastSentTime) / (1000 * 60 * 60);

    return hoursPassed < thresholdHours ? { isDuplicate: true, hoursAgo: hoursPassed.toFixed(1) } : { isDuplicate: false };
  },

  currentLanguage: 'dual',
  activeFeeSummary: null,
  activeTargetMonthIdx: null,

  hindiMonthMap: {
    'April': 'अप्रैल', 'May': 'मई', 'June': 'जून', 'July': 'जुलाई',
    'August': 'अगस्त', 'September': 'सितंबर', 'October': 'अक्टूबर',
    'November': 'नवंबर', 'December': 'दिसंबर', 'January': 'जनवरी',
    'February': 'फरवरी', 'March': 'मार्च'
  },

  _getMonthLabel(targetMonthIdx, lang) {
    const mObj = CONFIG.months.find(m => m.index === targetMonthIdx) || FeeEngine.getCurrentSessionMonth();
    const engName = mObj.name;
    const hiName = this.hindiMonthMap[engName] || engName;
    const year = mObj.index >= 10 ? '2027' : '2026';
    if (lang === 'hi') return `${hiName} ${year}`;
    if (lang === 'dual') return `${hiName} / ${engName} ${year}`;
    return `${engName} ${year}`;
  },

  generateMessage(feeSummary, lang = this.currentLanguage, targetMonthIdx = FeeEngine.getCurrentSessionMonthIndex()) {
    const s = feeSummary.student;
    const isHindi = lang === 'hi';
    const isDual = lang === 'dual';
    const currentMonthName = this._getMonthLabel(targetMonthIdx, lang);

    const hasTransport = Boolean(feeSummary.transport && feeSummary.transport.isAvailed && feeSummary.transportFeePendingTotal > 0);

    let tuitionMonthsList = feeSummary.pendingMonthsList || [];
    if (isHindi && tuitionMonthsList.length > 0) {
      tuitionMonthsList = tuitionMonthsList.map(m => this.hindiMonthMap[m] || m);
    } else if (isDual && tuitionMonthsList.length > 0) {
      tuitionMonthsList = tuitionMonthsList.map(m => `${this.hindiMonthMap[m] || m} (${m.slice(0, 3)})`);
    }
    const tuitionMonthsStr = tuitionMonthsList.length > 0 ? tuitionMonthsList.join(', ') : (isHindi ? 'कोई नहीं (अद्यतन)' : 'None / Paid');

    let transMonthsList = (feeSummary.transport && feeSummary.transport.pendingMonthsList) || [];
    if (isHindi && transMonthsList.length > 0) {
      transMonthsList = transMonthsList.map(m => this.hindiMonthMap[m] || m);
    } else if (isDual && transMonthsList.length > 0) {
      transMonthsList = transMonthsList.map(m => `${this.hindiMonthMap[m] || m} (${m.slice(0, 3)})`);
    }
    const transMonthsStr = transMonthsList.length > 0 ? transMonthsList.join(', ') : (isHindi ? 'कोई नहीं' : 'None / Paid');

    let templateText;
    if (isDual) {
      templateText = hasTransport
        ? CONFIG.whatsapp.dualTemplateWithTransport
        : CONFIG.whatsapp.dualTemplateTuitionOnly;
    } else if (isHindi) {
      templateText = hasTransport
        ? CONFIG.whatsapp.hindiTemplateWithTransport
        : CONFIG.whatsapp.hindiTemplateTuitionOnly;
    } else {
      templateText = hasTransport
        ? CONFIG.whatsapp.englishTemplateWithTransport
        : CONFIG.whatsapp.englishTemplateTuitionOnly;
    }

    const tuitionPendingStr = (feeSummary.monthlyFeePendingTotal || 0).toLocaleString('en-IN');
    const transportPendingStr = (feeSummary.transportFeePendingTotal || 0).toLocaleString('en-IN');
    const otherDues = (feeSummary.admissionFeePendingTotal || 0) + (feeSummary.diaryFeePendingTotal || 0) + (feeSummary.feeCardPendingTotal || 0);
    const totalVal = feeSummary.monthlyFeePendingTotal + (hasTransport ? feeSummary.transportFeePendingTotal : 0) + otherDues;
    const totalPendingStr = totalVal.toLocaleString('en-IN');

    return templateText
      .replace(/{{student_name}}/g, s.name)
      .replace(/{{class_name}}/g, s.className)
      .replace(/{{current_month}}/g, currentMonthName)
      .replace(/{{tuition_pending}}/g, tuitionPendingStr)
      .replace(/{{tuition_months}}/g, tuitionMonthsStr)
      .replace(/{{transport_pending}}/g, transportPendingStr)
      .replace(/{{transport_months}}/g, transMonthsStr)
      .replace(/{{total_pending}}/g, totalPendingStr)
      .replace(/{{school_name}}/g, CONFIG.school.name)
      .replace(/{{school_phone}}/g, CONFIG.school.phone);
  },

  setReminderLanguage(lang) {
    this.currentLanguage = lang;
    document.querySelectorAll('.wa-lang-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.lang === lang);
    });

    if (this.activeFeeSummary) {
      const targetIdx = this.activeTargetMonthIdx || FeeEngine.getCurrentSessionMonthIndex();
      const newMsg = this.generateMessage(this.activeFeeSummary, lang, targetIdx);
      const textarea = document.getElementById('wa-message-text');
      if (textarea) textarea.value = newMsg;
    }
  },

  generateWaMeLink(phoneFormatted, messageText) {
    const digitsOnly = phoneFormatted.replace(/\D/g, '');
    return `https://wa.me/${digitsOnly}?text=${encodeURIComponent(messageText)}`;
  },

  openReminderPreview(studentId, targetMonthIdx = FeeEngine.getCurrentSessionMonthIndex()) {
    const student = Store.getStudentById(studentId);
    if (!student) {
      if (typeof App !== 'undefined') App.toast('Student record not found.', 'error');
      return;
    }

    const phoneFormatted = this.normalizePhoneNumber(student.guardianMobile);
    if (!phoneFormatted) {
      if (typeof App !== 'undefined') App.toast(`Guardian WhatsApp number (${student.guardianMobile || 'Empty'}) is missing or invalid.`, 'warning');
      return;
    }

    const payments = Store.getPayments();
    const classOverrides = Store.getClassOverrides();
    const feeSummary = FeeEngine.calculateStudentFee(student, payments, classOverrides, [], targetMonthIdx);

    if (feeSummary.totalPendingAmount === 0) {
      if (typeof App !== 'undefined') App.toast(`${student.name} has no pending dues up to current month.`, 'info');
      return;
    }

    this.activeFeeSummary = feeSummary;
    this.activeTargetMonthIdx = targetMonthIdx;

    const duplicateCheck = this.isDuplicateReminder(student.id);
    const duplicateWarning = duplicateCheck.isDuplicate
      ? `⚠️ Reminder already sent ${duplicateCheck.hoursAgo} hours ago.`
      : '';

    const initialLang = this.currentLanguage || 'dual';
    const messageText = this.generateMessage(feeSummary, initialLang, targetMonthIdx);

    const modalBody = document.getElementById('whatsapp-modal-body');
    if (modalBody) {
      modalBody.innerHTML = `
        ${duplicateWarning ? `<div class="wa-dup-banner">${duplicateWarning}</div>` : ''}

        <div class="wa-student-summary">
          <div class="wa-summary-grid">
            <div><span>Student:</span> <strong>${student.name}</strong></div>
            <div><span>Class:</span> <strong>${student.className}</strong></div>
            <div><span>Father:</span> <strong>${student.fatherName || student.guardianName || '—'}</strong></div>
            <div><span>WhatsApp:</span> <strong>${phoneFormatted}</strong></div>
          </div>
          <div class="wa-dues-strip">
            <span>Tuition Due: ₹${feeSummary.monthlyFeePendingTotal.toLocaleString('en-IN')} (${feeSummary.pendingMonthsList.length}m)</span>
            ${feeSummary.transport?.isAvailed ? `<span>Transport: ₹${feeSummary.transportFeePendingTotal.toLocaleString('en-IN')}</span>` : ''}
            <strong>Total Due: ₹${feeSummary.totalPendingAmount.toLocaleString('en-IN')}</strong>
          </div>
        </div>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.6rem; flex-wrap:wrap; gap:0.5rem;">
          <label class="form-label" style="margin-bottom:0;">Template Language:</label>
          <div class="pill-switch">
            <button type="button" class="pill-switch-btn wa-lang-btn ${initialLang === 'dual' ? 'active' : ''}" data-lang="dual" onclick="WhatsAppModule.setReminderLanguage('dual')">
              Dual (हिंदी + Eng)
            </button>
            <button type="button" class="pill-switch-btn wa-lang-btn ${initialLang === 'hi' ? 'active' : ''}" data-lang="hi" onclick="WhatsAppModule.setReminderLanguage('hi')">
              हिंदी
            </button>
            <button type="button" class="pill-switch-btn wa-lang-btn ${initialLang === 'en' ? 'active' : ''}" data-lang="en" onclick="WhatsAppModule.setReminderLanguage('en')">
              English
            </button>
          </div>
        </div>

        <div class="form-group" style="margin-bottom:0;">
          <textarea id="wa-message-text" rows="10" class="form-control" style="font-size:0.86rem; line-height:1.5;">${messageText}</textarea>
        </div>
      `;
    }

    const confirmBtn = document.getElementById('wa-confirm-send-btn');
    if (confirmBtn) {
      confirmBtn.onclick = () => {
        const editedMessage = document.getElementById('wa-message-text')?.value || messageText;
        const finalWaUrl = this.generateWaMeLink(phoneFormatted, editedMessage);
        const mObj = CONFIG.months.find(m => m.index === targetMonthIdx);

        Store.recordWhatsAppLog({
          studentId: student.id,
          studentName: student.name,
          guardianMobile: phoneFormatted,
          pendingAmount: feeSummary.totalPendingAmount,
          pendingMonths: feeSummary.pendingMonthsList.join(', '),
          currentMonth: mObj ? mObj.name : 'Current',
          status: 'SENT',
          sentBy: 'Fee Manager',
          apiMessageId: 'wa-' + Date.now()
        });

        document.getElementById('whatsapp-modal').classList.remove('active');
        window.open(finalWaUrl, '_blank');
        if (typeof App !== 'undefined') App.toast(`Opened WhatsApp for ${student.name}.`, 'success');
      };
    }

    document.getElementById('whatsapp-modal').classList.add('active');
  },

  openBulkReminderModal() {
    const selectedIds = Array.from(App.selectedStudentIds || []);
    if (selectedIds.length === 0) {
      App.toast('Select at least one student first.', 'warning');
      return;
    }
    if (selectedIds.length > 1) {
      App.toast(`Opening WhatsApp reminder for first of ${selectedIds.length} selected students.`, 'info', 2500);
    }
    this.openReminderPreview(selectedIds[0]);
  }
};
