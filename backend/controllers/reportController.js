import { isMysqlConnected, getMemoryStore, getPool } from '../config/db.js';
import { addDaysISO, getTodayISO } from '../../src/utils/formatters.js';
import {
  doesLineMatchLoanType,
  getLoanMetrics,
  LOAN_TYPES,
  normalizeLoanTypeFilter,
} from '../utils/loanCalculator.js';

async function loadRuntimeProjection() {
  if (!isMysqlConnected()) {
    return getMemoryStore();
  }
  const pool = getPool();
  const [
    [branches],
    [lines],
    [customers],
    [loanRows],
    [schedRows],
    [colRows],
    [voucherRows],
    [linvRows],
    [staffRows],
  ] = await Promise.all([
    pool.execute('SELECT * FROM branches'),
    pool.execute('SELECT * FROM lines_master'),
    pool.execute('SELECT * FROM customers'),
    pool.execute('SELECT * FROM loans'),
    pool.execute('SELECT * FROM loan_schedules ORDER BY loan_id, installment_no ASC'),
    pool.execute('SELECT * FROM collections ORDER BY collection_date DESC, id DESC'),
    pool.execute('SELECT * FROM vouchers ORDER BY voucher_date DESC, id DESC'),
    pool.execute('SELECT * FROM line_investments ORDER BY entry_date DESC'),
    pool.execute('SELECT id, name, branch_id, line_id, role, status FROM staff_users'),
  ]);

  const schedMap = new Map();
  schedRows.forEach((s) => {
    if (!schedMap.has(s.loan_id)) schedMap.set(s.loan_id, []);
    schedMap.get(s.loan_id).push({
      installmentNo: s.installment_no,
      dueDate: s.due_date,
      principalDue: Number(s.principal_due),
      interestDue: Number(s.interest_due),
      dueAmount: Number(s.due_amount),
      paidAmount: Number(s.paid_amount),
      paidPrincipal: Number(s.paid_principal),
      paidInterest: Number(s.paid_interest),
      penaltyPaid: Number(s.penalty_paid),
      deferredPrincipal: Boolean(s.deferred_principal),
      paidDate: s.paid_date || '',
      status: s.status,
    });
  });

  return {
    branches: branches.map((b) => ({ id: b.id, name: b.name, code: b.code, status: b.status })),
    lines: lines.map((l) => ({
      id: l.id,
      name: l.name,
      branchId: l.branch_id,
      staffId: l.staff_id,
      frequency: l.frequency,
      status: l.status,
    })),
    customers: customers.map((c) => ({
      id: c.id,
      name: c.name,
      mobile: c.mobile,
      branchId: c.branch_id,
      lineId: c.line_id,
      isBlacklisted: Boolean(c.is_blacklisted),
    })),
    loans: loanRows.map((r) => ({
      id: r.id,
      customerId: r.customer_id,
      branchId: r.branch_id,
      lineId: r.line_id,
      staffId: r.staff_id,
      loanType: normalizeLoanTypeFilter(r.loan_type),
      disbursementDate: r.loan_date,
      principal: Number(r.principal),
      interestRate: Number(r.interest_rate),
      tenure: r.tenure_count,
      interestMode: r.interest_mode,
      docCharges: Number(r.doc_charges),
      disbursedAmount: Number(r.disbursed_amount),
      totalInterest: Number(r.total_interest),
      totalPayable: Number(r.total_payable),
      installmentAmount: Number(r.installment_amount),
      status: r.status,
      closedDate: r.closed_date || '',
      schedule: schedMap.get(r.id) || [],
    })),
    collections: colRows.map((c) => ({
      id: c.id,
      loanId: c.loan_id,
      customerId: c.customer_id,
      branchId: c.branch_id,
      lineId: c.line_id,
      staffId: c.staff_id,
      date: c.collection_date,
      paidAmount: Number(c.paid_amount),
      penaltyAmount: Number(c.penalty_amount),
      cashAmount: Number(c.cash_amount),
      bankAmount: Number(c.bank_amount),
      paymentMode: c.payment_mode,
      installmentIdsPaid:
        typeof c.schedule_ids_json === 'string' ? JSON.parse(c.schedule_ids_json) : c.schedule_ids_json || [],
      isVoided: Boolean(c.is_void),
    })),
    accountEntries: voucherRows.map((v) => ({
      id: v.id,
      date: v.voucher_date,
      type: v.voucher_type,
      branchId: v.branch_id,
      cashAmount: Number(v.cash_amount),
      bankAmount: Number(v.bank_amount),
      flow: v.flow,
    })),
    lineInvestments: linvRows.map((i) => ({
      id: i.id,
      lineId: i.line_id,
      branchId: i.branch_id,
      staffId: i.staff_id,
      date: i.entry_date,
      entryType: i.entry_type,
      amount: Number(i.invested_amount || i.expense_amount || 0),
    })),
    staff: staffRows.map((s) => ({ id: s.id, name: s.name, branchId: s.branch_id, role: s.role })),
  };
}

export async function getDashboardHandler(req, res, next) {
  try {
    const today = getTodayISO();
    const { loanType = 'ALL', branchId = 'ALL' } = req.query;
    const normType = normalizeLoanTypeFilter(loanType) || 'ALL';
    const data = await loadRuntimeProjection();

    const scopedLoans = (data.loans || []).filter(
      (l) =>
        (branchId === 'ALL' || l.branchId === branchId) &&
        (normType === 'ALL' || l.loanType === normType)
    );
    const loanMap = new Map((data.loans || []).map((l) => [l.id, l]));

    const activeLoans = scopedLoans.filter((l) => l.status !== 'Closed');
    const closedLoans = scopedLoans.filter((l) => l.status === 'Closed');
    const totalDisbursed = scopedLoans.reduce((s, l) => s + Number(l.principal || 0), 0);

    let todayDemand = 0;
    let totalOutstanding = 0;
    let overdueAmount = 0;
    let pendingTodayCount = 0;
    let highRiskCount = 0;

    activeLoans.forEach((l) => {
      const m = getLoanMetrics(l, today);
      todayDemand += m.todayDue;
      totalOutstanding += m.totalOutstanding;
      overdueAmount += m.overdueAmount;
      if (m.todayDue > 0) pendingTodayCount += 1;
      if (m.maxOverdueDays >= 10) highRiskCount += 1;
    });

    const todayCollected = (data.collections || [])
      .filter((c) => {
        if (c.isVoided || c.date !== today) return false;
        if (branchId !== 'ALL' && c.branchId !== branchId) return false;
        if (normType !== 'ALL' && loanMap.get(c.loanId)?.loanType !== normType) return false;
        return true;
      })
      .reduce((s, c) => s + Number(c.paidAmount || 0) + Number(c.penaltyAmount || 0), 0);

    let cashInHand = 0;
    let bankBalance = 0;
    (data.accountEntries || []).forEach((e) => {
      if (branchId !== 'ALL' && e.branchId !== branchId) return;
      const sign = e.flow === 'IN' ? 1 : -1;
      cashInHand += sign * Number(e.cashAmount || 0);
      bankBalance += sign * Number(e.bankAmount || 0);
    });

    const totalLineInvestment = (data.lineInvestments || [])
      .filter((i) => i.entryType === 'Invest' && (branchId === 'ALL' || i.branchId === branchId))
      .reduce((s, i) => s + Number(i.amount || 0), 0);

    return res.json({
      ok: true,
      scope: { loanType: normType, branchId },
      kpis: {
        activeLoansCount: activeLoans.length,
        closedLoansCount: closedLoans.length,
        totalDisbursed,
        todayDemand,
        todayCollected,
        pendingTodayCount,
        overdueAmount,
        totalOutstanding,
        highRiskCount,
        cashInHand,
        bankBalance,
        totalLineInvestment,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getReportHandler(req, res, next) {
  try {
    const { type = 'collection' } = req.params;
    const today = getTodayISO();
    const {
      from = addDaysISO(today, -30),
      to = today,
      branchId = 'ALL',
      lineId = 'ALL',
      staffId = 'ALL',
      loanType = 'ALL',
    } = req.query;

    const normType = normalizeLoanTypeFilter(loanType) || 'ALL';
    const data = await loadRuntimeProjection();
    const loanMap = new Map((data.loans || []).map((l) => [l.id, l]));
    const custMap = new Map((data.customers || []).map((c) => [c.id, c]));

    const filteredLoans = (data.loans || []).filter((l) => {
      if (branchId !== 'ALL' && l.branchId !== branchId) return false;
      if (lineId !== 'ALL' && l.lineId !== lineId) return false;
      if (staffId !== 'ALL' && l.staffId !== staffId) return false;
      if (normType !== 'ALL' && l.loanType !== normType) return false;
      return true;
    });

    const filteredCollections = (data.collections || []).filter((c) => {
      if (c.isVoided) return false;
      if (from && c.date < from) return false;
      if (to && c.date > to) return false;
      if (branchId !== 'ALL' && c.branchId !== branchId) return false;
      if (lineId !== 'ALL' && c.lineId !== lineId) return false;
      if (staffId !== 'ALL' && c.staffId !== staffId) return false;
      if (normType !== 'ALL' && loanMap.get(c.loanId)?.loanType !== normType) return false;
      return true;
    });

    let rows = [];
    if (type === 'collection') {
      rows = filteredCollections.map((c) => ({
        ...c,
        customerName: custMap.get(c.customerId)?.name || c.customerId,
      }));
    } else if (type === 'outstanding') {
      rows = filteredLoans
        .filter((l) => l.status !== 'Closed')
        .map((l) => ({
          loanId: l.id,
          customerName: custMap.get(l.customerId)?.name || l.customerId,
          loanType: l.loanType,
          principal: l.principal,
          ...getLoanMetrics(l, today),
        }));
    } else if (type === 'demand-vs-collection') {
      rows = (data.lines || [])
        .filter(
          (ln) =>
            (branchId === 'ALL' || ln.branchId === branchId) &&
            (lineId === 'ALL' || ln.id === lineId) &&
            (normType === 'ALL' || doesLineMatchLoanType(ln, data.loans, normType))
        )
        .map((ln) => {
          let demand = 0;
          filteredLoans
            .filter((l) => l.lineId === ln.id)
            .forEach((l) => {
              (l.schedule || []).forEach((s) => {
                if (s.dueDate >= from && s.dueDate <= to) demand += Number(s.dueAmount || 0);
              });
            });
          const collected = filteredCollections
            .filter((c) => c.lineId === ln.id)
            .reduce((s, c) => s + Number(c.paidAmount || 0), 0);
          return { line: ln, demand, collected, shortfall: Math.max(0, demand - collected) };
        });
    } else if (type === 'closed') {
      rows = filteredLoans
        .filter((l) => l.status === 'Closed')
        .map((l) => ({ ...l, customerName: custMap.get(l.customerId)?.name || l.customerId }));
    } else {
      rows = filteredLoans;
    }

    return res.json({ ok: true, reportType: type, rows });
  } catch (err) {
    return next(err);
  }
}
