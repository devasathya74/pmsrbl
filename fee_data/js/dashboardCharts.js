/**
 * Interactive Analytics & Charts Module
 * Uses Chart.js to render Monthly Collection vs Pending Trend in Light & Dark modes.
 */
const DashboardChartsModule = {
  feeTrendChart: null,

  renderCharts() {
    if (typeof Chart === 'undefined') return;

    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)';
    const textColor = isDark ? '#94a3b8' : '#475569';
    const tooltipBg = isDark ? '#1e293b' : '#ffffff';
    const tooltipTitle = isDark ? '#f1f5f9' : '#0f172a';

    const students = Store.getStudents();
    const payments = Store.getPayments();
    const classOverrides = Store.getClassOverrides();

    const monthLabels = CONFIG.months.map(m => m.name.substring(0, 3));
    const schoolCollectedData = new Array(12).fill(0);
    const transportCollectedData = new Array(12).fill(0);
    const monthPendingData = new Array(12).fill(0);

    // Pre-calculate student ledgers once (O(N) instead of 12*O(N))
    const summaries = students.map(s => {
      try {
        return FeeEngine.calculateStudentFee(s, payments, classOverrides, [], 12);
      } catch (e) {
        return null;
      }
    }).filter(Boolean);

    CONFIG.months.forEach((m, idx) => {
      payments.forEach(p => {
        if (!FeeEngine.isCoreFeePayment(p)) return;
        const fType = String(p.feeType || 'MONTHLY').toUpperCase();
        if (fType !== 'MONTHLY' && fType !== 'TRANSPORT') return;
        const pKey = String(p.monthKey || p.month || '').trim().toUpperCase();
        if (pKey === m.key || pKey === m.name.toUpperCase().substring(0, 3)) {
          const amt = Number(p.amount) || 0;
          if (fType === 'TRANSPORT') transportCollectedData[idx] += amt;
          else schoolCollectedData[idx] += amt;
        }
      });

      summaries.forEach(sum => {
        const item = sum.monthlyLedger.find(i => i.monthKey === m.key);
        if (item && item.status !== 'Paid' && !item.isExempt) {
          monthPendingData[idx] += Math.max(0, item.balance || 0);
        }
        if (sum.transport?.isAvailed) {
          const tItem = sum.transport.ledger.find(i => i.monthKey === m.key);
          if (tItem && tItem.status !== 'Paid' && tItem.status !== 'Not Applicable' && tItem.status !== 'Nil' && tItem.status !== 'Exempt') {
            monthPendingData[idx] += Math.max(0, tItem.balance || 0);
          }
        }
      });
    });

    const trendCtx = document.getElementById('chart-fee-trend');
    if (trendCtx) {
      if (this.feeTrendChart) this.feeTrendChart.destroy();

      this.feeTrendChart = new Chart(trendCtx, {
        type: 'bar',
        data: {
          labels: monthLabels,
          datasets: [
            {
              label: 'School Fee (₹)',
              data: schoolCollectedData,
              backgroundColor: isDark ? 'rgba(50,201,138,0.8)' : 'rgba(5,150,105,0.85)',
              borderRadius: 4,
              borderSkipped: false
            },
            {
              label: 'Transport Fee (₹)',
              data: transportCollectedData,
              backgroundColor: isDark ? 'rgba(56,189,248,0.8)' : 'rgba(2,132,199,0.85)',
              borderRadius: 4,
              borderSkipped: false
            },
            {
              label: 'Pending Dues (₹)',
              data: monthPendingData,
              backgroundColor: isDark ? 'rgba(239,98,98,0.65)' : 'rgba(220,38,38,0.72)',
              borderRadius: 4,
              borderSkipped: false
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              labels: {
                color: textColor,
                font: { family: "'Plus Jakarta Sans', sans-serif", size: 11, weight: '600' },
                boxWidth: 10, boxHeight: 10
              }
            },
            tooltip: {
              backgroundColor: tooltipBg,
              borderColor: gridColor,
              borderWidth: 1,
              titleColor: tooltipTitle,
              bodyColor: textColor,
              callbacks: {
                label: ctx => ` ${ctx.dataset.label}: ₹${ctx.raw.toLocaleString('en-IN')}`
              }
            }
          },
          scales: {
            x: {
              ticks: { color: textColor, font: { size: 11 } },
              grid: { display: false }
            },
            y: {
              ticks: {
                color: textColor,
                font: { size: 11 },
                callback: v => v >= 1000 ? '₹' + Math.round(v / 1000) + 'k' : '₹' + v
              },
              grid: { color: gridColor }
            }
          }
        }
      });
    }
  }
};
