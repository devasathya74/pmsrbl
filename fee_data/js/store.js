/**
 * School Fee Management System - Data Store Module
 * Direct Cloud Firestore Integration - No LocalStorage for Student / Fee Records
 */
const Store = {
  students: [],
  payments: [],
  classOverrides: [],
  auditLogs: [],
  whatsappLogs: [],

  init() {
    ['fee_app_students', 'fee_app_payments', 'fee_app_cloud_imported'].forEach(k => {
      try { localStorage.removeItem(k); } catch (e) {}
    });

    this.loadSchoolSettings();

    if (typeof FirebaseService !== 'undefined') {
      FirebaseService.init();
    }
  },

  loadSchoolSettings() {
    try {
      const saved = localStorage.getItem('pms_school_settings');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.name) CONFIG.school.name = parsed.name;
        if (parsed.address) CONFIG.school.address = parsed.address;
        if (parsed.phone) CONFIG.school.phone = parsed.phone;
      }
    } catch (e) {}
  },

  saveSchoolSettings({ name, address, phone }) {
    if (name) CONFIG.school.name = name.trim();
    if (address) CONFIG.school.address = address.trim();
    if (phone) CONFIG.school.phone = phone.trim();
    try {
      localStorage.setItem('pms_school_settings', JSON.stringify({
        name: CONFIG.school.name,
        address: CONFIG.school.address,
        phone: CONFIG.school.phone
      }));
    } catch (e) {}
  },

  // In-memory setters from Realtime Firestore Listeners
  setStudentsInMemory(studentsList) {
    this.students = studentsList || [];
  },

  setPaymentsInMemory(paymentsList) {
    this.payments = paymentsList || [];
  },

  setClassOverridesInMemory(overridesList) {
    this.classOverrides = overridesList || [];
  },

  setWhatsAppLogsInMemory(logsList) {
    this.whatsappLogs = logsList || [];
  },

  setAuditLogsInMemory(logsList) {
    this.auditLogs = logsList || [];
  },

  // Students Getters
  getStudents() {
    return this.students.filter(s => !s.isDeleted && s.status !== 'DELETED');
  },

  getAllStudentsRaw() {
    return this.students;
  },

  getDeletedStudents() {
    return this.students.filter(s => s.isDeleted === true || s.status === 'DELETED');
  },

  getStudentById(id) {
    return this.students.find(s => s.id === id || s.admissionNo === id);
  },

  async moveToRecycleBin(studentId, currentUser = 'Admin') {
    const student = this.students.find(s => s.id === studentId);
    if (!student) return;
    const updated = {
      ...student,
      isDeleted: true,
      status: 'DELETED',
      deletedAt: new Date().toISOString()
    };
    await FirebaseService.saveStudentToFirestore(updated);
    const idx = this.students.findIndex(s => s.id === studentId);
    if (idx !== -1) this.students[idx] = updated;
    this.addAuditLog({
      user: currentUser,
      action: 'STUDENT_MOVED_TO_TRASH',
      entity: 'Student',
      entityId: studentId,
      oldValue: student.name,
      newValue: 'DELETED',
      reason: `Moved ${student.name} to Recycle Bin`
    });
    return updated;
  },

  async restoreFromRecycleBin(studentId, currentUser = 'Admin') {
    const student = this.students.find(s => s.id === studentId);
    if (!student) return;
    const updated = {
      ...student,
      isDeleted: false,
      status: 'Active',
      deletedAt: null
    };
    await FirebaseService.saveStudentToFirestore(updated);
    const idx = this.students.findIndex(s => s.id === studentId);
    if (idx !== -1) this.students[idx] = updated;
    this.addAuditLog({
      user: currentUser,
      action: 'STUDENT_RESTORED',
      entity: 'Student',
      entityId: studentId,
      oldValue: 'DELETED',
      newValue: 'Active',
      reason: `Restored ${student.name} from Recycle Bin`
    });
    return updated;
  },

  async saveStudent(studentData, currentUser = 'Admin') {
    let isEdit = false;
    let oldStudent = null;

    if (studentData.id) {
      const existing = this.getStudentById(studentData.id);
      if (existing) {
        isEdit = true;
        oldStudent = { ...existing };
      }
    }

    if (!isEdit && !studentData.admissionNo) {
      const count = this.getStudents().length + 1;
      studentData.admissionNo = 'ADM-2026-' + String(count).padStart(3, '0');
    }

    const payload = {
      status: 'Active',
      isDeleted: false,
      academicSession: CONFIG.defaultAcademicSession,
      concessionType: 'NONE',
      transportRequired: false,
      incomeCertificateSubmitted: false,
      incomeCertificateApproved: false,
      ...studentData
    };

    const saved = await FirebaseService.saveStudentToFirestore(payload);

    if (isEdit) {
      const idx = this.students.findIndex(s => s.id === saved.id);
      if (idx !== -1) this.students[idx] = { ...this.students[idx], ...saved };
    } else {
      const idx = this.students.findIndex(s => s.id === saved.id);
      if (idx === -1) this.students.push(saved);
    }

    this.addAuditLog({
      user: currentUser,
      action: isEdit ? 'STUDENT_UPDATED' : 'STUDENT_CREATED',
      entity: 'Student',
      entityId: saved.id,
      oldValue: oldStudent ? oldStudent.name : null,
      newValue: saved.name,
      reason: isEdit ? `Updated student profile (${saved.name})` : `Created new student (${saved.name})`
    });

    return saved;
  },

  async deleteStudent(studentId, currentUser = 'Admin') {
    const student = this.students.find(s => s.id === studentId);
    await FirebaseService.deleteStudentFromFirestore(studentId);
    this.students = this.students.filter(s => s.id !== studentId);
    this.addAuditLog({
      user: currentUser,
      action: 'STUDENT_PERMANENTLY_DELETED',
      entity: 'Student',
      entityId: studentId,
      oldValue: student ? student.name : null,
      newValue: null,
      reason: 'Permanently deleted student profile from Cloud Firestore'
    });
  },

  // Payments & Ledger
  getPayments() {
    return this.payments;
  },

  getPaymentsForStudent(studentId) {
    return this.payments.filter(p => p.studentId === studentId && p.status !== 'REVERSED');
  },

  generateReceiptNo() {
    const uniqueSuffix = String(Date.now()).slice(-4);
    const seq = this.payments.length + 5001;
    return `RCP-2026-${seq}-${uniqueSuffix}`;
  },

  async recordPayment(paymentData, currentUser = 'Fee Manager') {
    const receiptNo = paymentData.receiptNo || this.generateReceiptNo();
    const newPayment = {
      id: paymentData.id || ('PAY-' + Date.now() + '-' + Math.floor(Math.random() * 1000)),
      receiptNo,
      studentId: paymentData.studentId,
      monthKey: paymentData.monthKey || null,
      feeType: (paymentData.feeType || 'MONTHLY').toUpperCase(),
      amount: Number(paymentData.amount || 0),
      paymentMode: paymentData.paymentMode || 'Cash',
      transactionId: paymentData.transactionId || null,
      notes: paymentData.notes || '',
      status: 'SUCCESS',
      createdBy: currentUser,
      createdAt: paymentData.createdAt || new Date().toISOString()
    };

    const saved = await FirebaseService.saveFeeToFirestore(newPayment);

    const existingIdx = this.payments.findIndex(p => p.id === saved.id);
    if (existingIdx === -1) this.payments.push(saved);

    this.addAuditLog({
      user: currentUser,
      action: 'PAYMENT_COLLECTED',
      entity: 'Payment',
      entityId: saved.id,
      oldValue: null,
      newValue: receiptNo,
      reason: `Collected ₹${saved.amount} for ${saved.feeType} ${saved.monthKey || ''} via ${saved.paymentMode}`
    });

    return saved;
  },

  /**
   * Record multiple fee items under a single mandatory user-entered receipt number
   */
  async recordBatchPayments(items, commonMeta = {}, currentUser = 'Fee Manager') {
    const rawReceipt = commonMeta.receiptNo != null ? String(commonMeta.receiptNo).trim() : '';
    if (!rawReceipt) {
      throw new Error('Receipt number is required to mark fee.');
    }

    const sharedReceiptNo = rawReceipt;
    const timestamp = new Date().toISOString();
    const savedPayments = [];

    for (const item of items) {
      const saved = await this.recordPayment({
        studentId: commonMeta.studentId,
        monthKey: item.monthKey || null,
        feeType: item.feeType,
        amount: item.amount,
        paymentMode: commonMeta.paymentMode || 'Cash',
        notes: commonMeta.notes || item.label || '',
        receiptNo: sharedReceiptNo,
        createdAt: timestamp
      }, currentUser);
      savedPayments.push(saved);
    }

    return { receiptNo: sharedReceiptNo, payments: savedPayments };
  },

  async unmarkMonthFee(studentId, monthKey, currentUser = 'Fee Manager', feeType = 'MONTHLY') {
    const targetType = String(feeType).toUpperCase();
    await FirebaseService.deleteFeesForMonthFromFirestore(studentId, monthKey, targetType);
    this.payments = this.payments.filter(p => {
      if (p.studentId !== studentId || String(p.feeType || 'MONTHLY').toUpperCase() !== targetType) return true;
      const pKey = String(p.monthKey || p.month || '').trim().toUpperCase();
      return pKey !== String(monthKey).trim().toUpperCase();
    });

    this.addAuditLog({
      user: currentUser,
      action: 'FEE_UNMARKED_MONTH',
      entity: 'Payment',
      entityId: `${studentId}_${targetType}_${monthKey}`,
      oldValue: 'Paid',
      newValue: 'Pending',
      reason: `Unmarked ${targetType} fee for month ${monthKey}`
    });
  },

  async unmarkOtherFee(studentId, feeType, currentUser = 'Fee Manager') {
    const targetType = String(feeType).trim().toUpperCase();
    await FirebaseService.deleteFeesForOtherTypeFromFirestore(studentId, targetType);
    this.payments = this.payments.filter(p => {
      if (p.studentId !== studentId) return true;
      const pType = String(p.feeType || '').trim().toUpperCase();
      return pType !== targetType;
    });

    this.addAuditLog({
      user: currentUser,
      action: 'FEE_UNMARKED_OTHER',
      entity: 'Payment',
      entityId: `${studentId}_${targetType}`,
      oldValue: 'Paid',
      newValue: 'Pending',
      reason: `Unmarked ${targetType} fee`
    });
  },

  async deletePayment(feeId, currentUser = 'Fee Manager') {
    await FirebaseService.deleteFeeFromFirestore(feeId);
    this.payments = this.payments.filter(p => p.id !== feeId);
    this.addAuditLog({
      user: currentUser,
      action: 'PAYMENT_DELETED',
      entity: 'Payment',
      entityId: feeId,
      oldValue: null,
      newValue: null,
      reason: 'Deleted payment record from Firestore'
    });
  },

  // Fee Overrides
  getClassOverrides() {
    return this.classOverrides;
  },

  async saveClassOverride(className, monthlyFee, currentUser = 'Admin', reason = '') {
    await FirebaseService.saveClassOverrideToFirestore(className, monthlyFee, reason);
    const existingIdx = this.classOverrides.findIndex(o => o.className === className);
    const overrideObj = {
      id: className.replace(/[\/\s]/g, '_'),
      className,
      monthlyFee: Number(monthlyFee),
      active: true,
      reason
    };
    if (existingIdx !== -1) {
      this.classOverrides[existingIdx] = overrideObj;
    } else {
      this.classOverrides.push(overrideObj);
    }

    this.addAuditLog({
      user: currentUser,
      action: 'CLASS_FEE_OVERRIDE',
      entity: 'FeeStructure',
      entityId: className,
      oldValue: null,
      newValue: `₹${monthlyFee}/mo`,
      reason: reason || `Updated base fee for ${className} to ₹${monthlyFee}`
    });
  },

  // WhatsApp Logs
  getWhatsAppLogs() {
    return this.whatsappLogs;
  },

  async recordWhatsAppLog(logEntry) {
    const newLog = {
      id: 'WA-' + Date.now(),
      status: 'SENT',
      sentAt: new Date().toISOString(),
      ...logEntry
    };
    this.whatsappLogs.unshift(newLog);
    await FirebaseService.saveWhatsAppLogToFirestore(newLog);
    return newLog;
  },

  // Audit Logs
  getAuditLogs() {
    return this.auditLogs;
  },

  async addAuditLog(entry) {
    const newEntry = {
      id: 'AUD-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      timestamp: new Date().toISOString(),
      ...entry
    };
    this.auditLogs.unshift(newEntry);
    await FirebaseService.saveAuditLogToFirestore(newEntry);
  }
};
