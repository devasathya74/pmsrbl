/**
 * Centralized Fee Calculation Engine
 * Single source of truth for tuition months and other fees (Admission, Diary, Fee Card, Transport)
 */
const FeeEngine = {
  /**
   * Determine the month index (1-12) for a given date in April-March session.
   * April = 1, May = 2, ..., August = 5, ..., December = 9, January = 10, March = 12
   */
  getMonthIndexFromDate(dateStr) {
    if (!dateStr) return 1;
    let month;
    const isoMatch = String(dateStr).match(/^\d{4}-(\d{2})/);
    if (isoMatch) {
      month = parseInt(isoMatch[1], 10) - 1; // 0-11
    } else {
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) return 1;
      month = date.getMonth();
    }
    if (month >= 3) return month - 2;
    return month + 10;
  },

  /**
   * Get current calendar month index (1-12) in the April-March academic session.
   */
  getCurrentSessionMonthIndex() {
    const now = new Date();
    const month = now.getMonth(); // 0-11 (Jan=0, Apr=3, Dec=11)
    return month >= 3 ? month - 2 : month + 10;
  },

  /**
   * Get current month metadata object from CONFIG.months
   */
  getCurrentSessionMonth() {
    const idx = this.getCurrentSessionMonthIndex();
    return CONFIG.months.find(m => m.index === idx) || CONFIG.months[0];
  },

  /**
   * Calculate effective monthly base fee considering class default & overrides
   */
  getBaseMonthlyFee(student, classOverrides = [], studentOverrides = []) {
    // 1. Check active student-specific fee override from store
    const studentOverride = studentOverrides.find(o => o.studentId === student.id && o.active);
    if (studentOverride && studentOverride.amount) {
      return studentOverride.amount;
    }

    // 2. Check class-level preset override
    const classOverride = classOverrides.find(c => c.className === student.className && c.active);
    if (classOverride && classOverride.monthlyFee) {
      return classOverride.monthlyFee;
    }

    // 3. Fallback to default class fee config
    const classObj = CONFIG.classes.find(c => c.name === student.className);
    return classObj ? classObj.defaultMonthlyFee : 800;
  },

  /**
   * Calculate monthly concession discount for a given primary concession type & custom override
   */
  calculateMonthlyDiscount(student, baseFee) {
    if (student.customMonthlyFee !== undefined && student.customMonthlyFee !== null && student.customMonthlyFee !== '') {
      const customPayable = Math.max(0, Number(student.customMonthlyFee));
      return Math.max(0, baseFee - customPayable);
    }

    const concession = CONFIG.primaryConcessions[student.concessionType] || CONFIG.primaryConcessions.NONE;
    const percent = concession.monthlyDiscountPercent || 0;
    
    if (percent === 0) return 0;
    if (percent === 100) return baseFee;
    
    const rawDiscount = (baseFee * percent) / 100;
    return Math.round(rawDiscount);
  },

  /**
   * Determine if admission fee is waived based on concessions & rules
   */
  isAdmissionFeeWaived(student) {
    // 1. Promoted / Old Student (Previous session student promoted in same school) -> 100% Admission Fee Exempt
    if (student.isPromoted || student.studentType === 'PROMOTED' || student.promotedStudent || student.admissionFeeExempt) {
      return { waived: true, reason: 'Promoted / Old Student (पुन: प्रवेश)' };
    }

    const primaryConcession = CONFIG.primaryConcessions[student.concessionType] || CONFIG.primaryConcessions.NONE;
    if (primaryConcession.waivesAdmission) {
      return { waived: true, reason: primaryConcession.label };
    }

    // Check income certificate admission fee waiver for after-July admission
    if (student.incomeCertificateSubmitted && student.incomeCertificateApproved) {
      const admissionMonthIdx = this.getMonthIndexFromDate(student.admissionDate);
      if (admissionMonthIdx >= 5) {
        return { waived: true, reason: 'Income Certificate (After-July Waiver)' };
      }
    }

    return { waived: false, reason: null };
  },

  /**
   * Exclude reversed, diary, and fee card records from core fee collection totals.
   */
  isCoreFeePayment(p) {
    if (!p || p.status === 'REVERSED') return false;
    const feeType = String(p.feeType || '').trim().toUpperCase();
    const monthKey = String(p.monthKey || p.month || '').trim().toUpperCase();
    const excluded = ['DIARY', 'FEE_CARD', 'FEECARD'];
    return !excluded.includes(feeType) && !excluded.includes(monthKey);
  },

  /**
   * True when a payment record belongs to Transport Fee.
   */
  isTransportPayment(p) {
    if (!this.isCoreFeePayment(p)) return false;
    return String(p.feeType || '').trim().toUpperCase() === 'TRANSPORT';
  },

  /**
   * Split core payments into School Fee (Tuition + Admission), Transport Fee, and Combined Total.
   */
  splitCollectionTotals(payments = []) {
    let school = 0;
    let transport = 0;
    for (const p of payments) {
      if (!this.isCoreFeePayment(p)) continue;
      const amt = Number(p.amount) || 0;
      if (this.isTransportPayment(p)) transport += amt;
      else school += amt;
    }
    return { school, transport, total: school + transport };
  },

  /**
   * Determine the fee starting month index (1-12) for a student in the April-March session.
   * Priority: explicit feeStartMonth / lateAdmissionStartMonth -> admissionDate (if within session >= 2026-04-01) -> 1 (April).
   */
  getFeeStartMonthIndex(student) {
    if (!student) return 1;
    const explicitKey = student.feeStartMonth || (student.lateAdmissionMonthlyWaiver ? student.lateAdmissionStartMonth : null);
    if (explicitKey) {
      const mObj = CONFIG.months.find(m => m.key === String(explicitKey).toUpperCase());
      if (mObj) return mObj.index;
    }
    if (student.admissionDate && String(student.admissionDate) >= '2026-04-01') {
      return this.getMonthIndexFromDate(student.admissionDate);
    }
    return 1;
  },

  /**
   * Determine the earliest paid month index (1-12) from active MONTHLY or TRANSPORT payments.
   */
  getFirstPaidMonthIndex(studentId, payments = []) {
    if (!studentId || !Array.isArray(payments) || payments.length === 0) return null;
    let minIdx = null;
    for (const p of payments) {
      if (!p || p.studentId !== studentId || p.status === 'REVERSED') continue;
      if ((Number(p.amount) || 0) <= 0) continue;
      const fType = String(p.feeType || 'MONTHLY').toUpperCase();
      if (fType !== 'MONTHLY' && fType !== 'TRANSPORT') continue;
      const pKey = String(p.monthKey || p.month || p.rawMonth || '').trim().toLowerCase();
      if (!pKey) continue;
      const mObj = CONFIG.months.find(m => m.key.toLowerCase() === pKey || m.name.toLowerCase() === pKey);
      if (mObj && (minIdx === null || mObj.index < minIdx)) {
        minIdx = mObj.index;
      }
    }
    return minIdx;
  },

  /**
   * Determine effective fee starting month index (1-12) combining explicit settings,
   * admissionDate, and earliest recorded payment (firstPaidMonthIdx).
   */
  getEffectiveStartMonthInfo(student, payments = []) {
    if (!student) return { startMonthIdx: 1, startMonthName: 'April', source: 'default', firstPaidMonthIdx: null };

    let baseStartIdx = 1;
    let source = 'default';
    const explicitKey = (student.feeStartMonth && student.feeStartMonth !== 'APR')
      ? student.feeStartMonth
      : (student.lateAdmissionMonthlyWaiver ? student.lateAdmissionStartMonth : null);

    if (explicitKey) {
      const mObj = CONFIG.months.find(m => m.key === String(explicitKey).toUpperCase());
      if (mObj) {
        baseStartIdx = mObj.index;
        source = 'explicit';
      }
    } else if (student.admissionDate && String(student.admissionDate) > '2026-04-30') {
      baseStartIdx = this.getMonthIndexFromDate(student.admissionDate);
      if (baseStartIdx > 1) source = 'admission';
    }

    const firstPaidMonthIdx = this.getFirstPaidMonthIndex(student.id, payments);
    let effectiveStartIdx = baseStartIdx;

    // If student has an explicit April override, keep April; otherwise earliest payment sets prior months to Nil
    const hasExplicitAprilOverride = Boolean(student.forceAprilStart);
    if (!hasExplicitAprilOverride && firstPaidMonthIdx && firstPaidMonthIdx > effectiveStartIdx) {
      effectiveStartIdx = firstPaidMonthIdx;
      source = 'first_payment';
    }

    const mObj = CONFIG.months.find(m => m.index === effectiveStartIdx) || CONFIG.months[0];
    return {
      startMonthIdx: effectiveStartIdx,
      startMonthName: mObj.name,
      source,
      firstPaidMonthIdx
    };
  },

  /**
   * Main calculation function to generate complete fee ledger and outstanding summary
   */
  calculateStudentFee(student, payments = [], classOverrides = [], studentOverrides = [], targetMonthIdx = 12) {
    const baseMonthlyFee = this.getBaseMonthlyFee(student, classOverrides, studentOverrides);
    const monthlyDiscount = this.calculateMonthlyDiscount(student, baseMonthlyFee);
    const finalMonthlyPayable = Math.max(0, baseMonthlyFee - monthlyDiscount);

    // All months strictly before effective starting month are Nil (₹0 / Exempt) for both Tuition & Transport
    const startInfo = this.getEffectiveStartMonthInfo(student, payments);
    const startMonthIdx = startInfo.startMonthIdx;

    // 1. Build Monthly Tuition Ledger (12 Months)
    const monthlyLedger = CONFIG.months.map(m => {
      const isExempt = m.index < startMonthIdx;
      const monthBase = isExempt ? 0 : baseMonthlyFee;
      const monthDiscount = isExempt ? 0 : monthlyDiscount;
      const monthPayable = isExempt ? 0 : finalMonthlyPayable;

      // Find payments for this month
      const monthPayments = payments.filter(p => {
        if (p.studentId !== student.id || p.status === 'REVERSED') return false;
        if (p.feeType && p.feeType !== 'MONTHLY') return false;
        const pKey = String(p.monthKey || p.month || p.rawMonth || '').trim().toLowerCase();
        const mKey = m.key.toLowerCase();
        const mName = m.name.toLowerCase();
        return pKey === mKey || pKey === mName;
      });

      const totalPaid = isExempt ? 0 : monthPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

      let status = 'Pending';
      if (isExempt) {
        status = 'Nil';
      } else if (totalPaid >= monthPayable && monthPayable > 0) {
        status = 'Paid';
      } else if (totalPaid > 0) {
        status = 'Partially Paid';
      } else if (monthPayable === 0) {
        status = 'Waived';
      }

      return {
        monthKey: m.key,
        monthName: m.name,
        monthIndex: m.index,
        isExempt,
        baseFee: monthBase,
        discount: monthDiscount,
        payable: monthPayable,
        paid: totalPaid,
        balance: Math.max(0, monthPayable - totalPaid),
        status,
        payments: monthPayments
      };
    });

    // 2. Admission Fee Calculation
    const admissionFeeWaiver = this.isAdmissionFeeWaived(student);
    const baseAdmissionFee = CONFIG.defaultCharges.admissionFee || 2000;
    const admissionFeePayable = admissionFeeWaiver.waived ? 0 : baseAdmissionFee;

    const admissionPayments = payments.filter(p => {
      if (p.studentId !== student.id || p.status === 'REVERSED') return false;
      const feeType = (p.feeType || '').toUpperCase();
      const monthKey = (p.monthKey || p.month || '').toUpperCase();
      return feeType === 'ADMISSION' || monthKey === 'ADMISSION';
    });
    const admissionPaid = admissionPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
    const admissionBalance = Math.max(0, admissionFeePayable - admissionPaid);
    let admissionStatus = 'Pending';
    if (admissionFeeWaiver.waived) {
      admissionStatus = 'Waived';
    } else if (admissionPaid >= admissionFeePayable && admissionFeePayable > 0) {
      admissionStatus = 'Paid';
    } else if (admissionPaid > 0) {
      admissionStatus = 'Partially Paid';
    }

    // 3. Transport Service Calculation (June & pre-admission months are Nil / ₹0 for all students)
    const isTransportAvailed = Boolean(student.transportRequired || student.isTransportAvailed || student.transportService);
    const monthlyTransportRate = isTransportAvailed ? (Number(student.transportMonthlyFee) || CONFIG.defaultCharges.transportFee || 300) : 0;

    const transportLedger = CONFIG.months.map(m => {
      const isJuneVacation = m.key === 'JUN';
      const isPreStart = m.index < startMonthIdx;
      const isExempt = !isTransportAvailed || isJuneVacation || isPreStart;
      const payable = isExempt ? 0 : monthlyTransportRate;

      // Find transport payments for this month
      const monthTransPayments = payments.filter(p => {
        if (p.studentId !== student.id || p.status === 'REVERSED') return false;
        const feeType = (p.feeType || '').toUpperCase();
        if (feeType !== 'TRANSPORT') return false;
        const pKey = String(p.monthKey || p.month || p.rawMonth || '').trim().toLowerCase();
        const mKey = m.key.toLowerCase();
        const mName = m.name.toLowerCase();
        return pKey === mKey || pKey === mName;
      });

      const totalPaid = isExempt ? 0 : monthTransPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

      let status = 'Pending';
      if (!isTransportAvailed) {
        status = 'Not Applicable';
      } else if (isJuneVacation || isPreStart) {
        status = 'Nil';
      } else if (totalPaid >= payable && payable > 0) {
        status = 'Paid';
      } else if (totalPaid > 0) {
        status = 'Partially Paid';
      } else if (payable === 0) {
        status = 'Waived';
      }

      return {
        monthKey: m.key,
        monthName: m.name,
        monthIndex: m.index,
        isJuneVacation,
        payable,
        paid: totalPaid,
        balance: Math.max(0, payable - totalPaid),
        status,
        payments: monthTransPayments
      };
    });

    const pendingTransportList = transportLedger.filter(m => m.monthIndex <= targetMonthIdx && (m.status === 'Pending' || m.status === 'Partially Paid'));
    const transportFeePendingTotal = pendingTransportList.reduce((sum, m) => sum + m.balance, 0);
    const transportTotalPaid = transportLedger.reduce((sum, m) => sum + m.paid, 0);

    // Outstanding Monthly Dues up to Target Month Index
    const applicableMonthsUpToTarget = monthlyLedger.filter(m => m.monthIndex <= targetMonthIdx && !m.isExempt);
    const pendingMonthlyList = applicableMonthsUpToTarget.filter(m => m.status === 'Pending' || m.status === 'Partially Paid');
    const monthlyFeePendingTotal = pendingMonthlyList.reduce((sum, m) => sum + m.balance, 0);
    
    // Total pending excludes Diary and Fee Card
    const totalPendingAmount = monthlyFeePendingTotal + transportFeePendingTotal + admissionBalance;

    return {
      student,
      startMonthIdx,
      startMonthName: startInfo.startMonthName,
      startMonthSource: startInfo.source,
      firstPaidMonthIdx: startInfo.firstPaidMonthIdx,
      baseMonthlyFee,
      monthlyDiscount,
      finalMonthlyPayable,
      admissionFee: {
        baseAmount: baseAdmissionFee,
        isWaived: admissionFeeWaiver.waived,
        waiverReason: admissionFeeWaiver.reason,
        payable: admissionFeePayable,
        paid: admissionPaid,
        balance: admissionBalance,
        status: admissionStatus,
        payments: admissionPayments
      },
      diaryFee: {
        baseAmount: 0,
        payable: 0,
        paid: 0,
        balance: 0,
        status: 'Disabled',
        payments: []
      },
      feeCard: {
        baseAmount: 0,
        payable: 0,
        paid: 0,
        balance: 0,
        status: 'Disabled',
        payments: []
      },
      transport: {
        isAvailed: isTransportAvailed,
        monthlyRate: monthlyTransportRate,
        ledger: transportLedger,
        paid: transportTotalPaid || 0,
        totalPaid: transportTotalPaid || 0,
        pendingTotal: transportFeePendingTotal || 0,
        totalPending: transportFeePendingTotal || 0,
        pendingMonthsList: pendingTransportList.map(m => m.monthName)
      },
      transportMonthly: monthlyTransportRate,
      monthlyLedger,
      applicableMonthsCount: monthlyLedger.filter(m => !m.isExempt).length,
      paidMonthsCount: monthlyLedger.filter(m => m.status === 'Paid').length,
      pendingMonthsList: pendingMonthlyList.map(m => m.monthName),
      monthlyFeePendingTotal,
      transportFeePendingTotal,
      admissionFeePendingTotal: admissionBalance,
      diaryFeePendingTotal: 0,
      feeCardPendingTotal: 0,
      totalPendingAmount
    };
  }
};
