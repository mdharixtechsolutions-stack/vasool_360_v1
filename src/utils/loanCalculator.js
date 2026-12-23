// Core 5 Loan Engines & Real-Time Schedule / Penalty / Settlement Calculator
import { addDaysISO, addMonthsISO, diffDaysISO, getTodayISO } from './formatters.js';

export const LOAN_TYPES = {
  DAILY: 'Daily',
  WEEKLY: 'Weekly',
  BIWEEKLY: 'Biweekly',
  MONTHLY_EMI: 'Monthly EMI',
  MONTHLY_INT: 'Monthly Interest',
};

export const INTEREST_MODES = {
  PRE_DEDUCTED: 'Pre-deducted',
  FLAT: 'Flat',
  REDUCING: 'Reducing',
  INTEREST_ONLY: 'Interest Only',
};

export const DEFAULT_NO_PENALTY_RULE = {
  type: 'none',
  value: 0,
  graceDays: 0,
  basis: 'cycle',
};

/**
 * Safely converts an unknown numeric input into a finite number.
 * @param {*} value
 * @param {number} fallback
 * @returns {number}
 */
function safeNum(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

/**
 * Normalizes penalty configuration per loan engine.
 * Daily Collection NEVER accrues late penalty.
 * Monthly Interest defaults to a 5-day grace period unless overridden.
 * @param {string} loanType
 * @param {Object} penaltyRule
 * @returns {{ type: string, value: number, graceDays: number, basis: string }}
 */
export function normalizePenaltyRule(loanType, penaltyRule) {
  if (loanType === LOAN_TYPES.DAILY) {
    return { ...DEFAULT_NO_PENALTY_RULE };
  }
  const type = penaltyRule?.type || 'percent';
  if (type === 'none') {
    return { ...DEFAULT_NO_PENALTY_RULE };
  }
  const defaultGrace = loanType === LOAN_TYPES.MONTHLY_INT ? 5 : 0;
  return {
    type: type === 'fixed' ? 'fixed' : 'percent',
    value: Math.max(0, safeNum(penaltyRule?.value, 2)),
    graceDays: Math.max(0, Math.round(safeNum(penaltyRule?.graceDays, defaultGrace))),
    basis: penaltyRule?.basis === 'day' ? 'day' : 'cycle',
  };
}

/**
 * Rounds an amount to the nearest ₹1, ₹5, or ₹10 unit.
 * @param {number} amount
 * @param {number} rounding
 * @returns {number}
 */
export function roundToUnit(amount, rounding = 1) {
  const val = safeNum(amount, 0);
  const unit = Math.max(1, safeNum(rounding, 1));
  if (unit <= 1) return Math.round(val);
  return Math.round(val / unit) * unit;
}

/**
 * Computes summary financials & full installment schedule for any of the 5 loan engines.
 * Supports scheme rounding (₹1 / ₹5 / ₹10), dayBasis ('30-day' | 'actual'), and engine penalty rules.
 * @param {Object} params
 * @returns {Object} { principal, totalInterest, totalPayable, disbursedAmount, docCharges, installmentAmount, penaltyRule, schedule }
 */
export function generateLoanPlan(params = {}) {
  const {
    loanType = LOAN_TYPES.DAILY,
    principal = 10000,
    interestRate = 10,
    interestInputType = 'percent',
    interestAmountDirect = 0,
    tenure = 100,
    interestMode = INTEREST_MODES.PRE_DEDUCTED,
    docCharges = 0,
    startDate = getTodayISO(),
    collectionWeekday = 1,
    penaltyRule = { type: 'percent', value: 2 },
    rounding = 1,
    dayBasis = '30-day',
  } = params;

  const P = Math.max(0, safeNum(principal, 0));
  const N = Math.max(1, parseInt(tenure, 10) || 1);
  const docs = Math.max(0, safeNum(docCharges, 0));
  const rate = Math.max(0, safeNum(interestRate, 0));
  const dayFactor = dayBasis === 'actual' ? 365 / 360 : 1;
  const effectiveStartDate = startDate || getTodayISO();
  const effectivePenaltyRule = normalizePenaltyRule(loanType, penaltyRule);

  let totalInterest = 0;
  let totalPayable = 0;
  let disbursedAmount = Math.max(0, P - docs);
  const schedule = [];

  if (loanType === LOAN_TYPES.DAILY) {
    // Daily Collection: Pre-deducted (Thandal) OR Flat interest; penalty disabled
    totalInterest =
      interestInputType === 'amount'
        ? Math.max(0, Math.round(safeNum(interestAmountDirect, 0)))
        : Math.max(0, Math.round((P * rate) / 100));

    if (interestMode === INTEREST_MODES.PRE_DEDUCTED) {
      disbursedAmount = Math.max(0, P - totalInterest - docs);
      totalPayable = P;
      const baseInstallment = Math.floor(P / N);
      const remainder = P - baseInstallment * N;

      for (let i = 1; i <= N; i++) {
        const amt = i === N ? baseInstallment + remainder : baseInstallment;
        schedule.push({
          installmentNo: i,
          dueDate: addDaysISO(effectiveStartDate, i),
          principalDue: amt,
          interestDue: 0,
          dueAmount: amt,
          paidAmount: 0,
          paidPrincipal: 0,
          paidInterest: 0,
          penaltyPaid: 0,
          status: 'Pending',
          paidDate: null,
        });
      }
    } else {
      disbursedAmount = Math.max(0, P - docs);
      totalPayable = P + totalInterest;
      const baseP = Math.floor(P / N);
      const remP = P - baseP * N;
      const baseI = Math.floor(totalInterest / N);
      const remI = totalInterest - baseI * N;

      for (let i = 1; i <= N; i++) {
        const pPart = i === N ? baseP + remP : baseP;
        const iPart = i === N ? baseI + remI : baseI;
        schedule.push({
          installmentNo: i,
          dueDate: addDaysISO(effectiveStartDate, i),
          principalDue: pPart,
          interestDue: iPart,
          dueAmount: pPart + iPart,
          paidAmount: 0,
          paidPrincipal: 0,
          paidInterest: 0,
          penaltyPaid: 0,
          status: 'Pending',
          paidDate: null,
        });
      }
    }
  } else if (loanType === LOAN_TYPES.WEEKLY) {
    totalInterest =
      interestInputType === 'amount'
        ? Math.max(0, Math.round(safeNum(interestAmountDirect, 0)))
        : Math.max(0, Math.round((P * rate) / 100));
    if (interestMode === INTEREST_MODES.PRE_DEDUCTED) {
      disbursedAmount = Math.max(0, P - totalInterest - docs);
      totalPayable = P;
    } else {
      disbursedAmount = Math.max(0, P - docs);
      totalPayable = P + totalInterest;
    }

    const [sy, sm, sd] = String(effectiveStartDate).split('-').map(Number);
    const startDt = new Date(sy || 2026, (sm || 1) - 1, sd || 1);
    const currentDay = startDt.getDay();
    let offsetDays = ((safeNum(collectionWeekday, 1) % 7) - currentDay + 7) % 7;
    if (offsetDays === 0) offsetDays = 7;

    const baseP = Math.floor(P / N);
    const remP = P - baseP * N;
    const effInt = interestMode === INTEREST_MODES.PRE_DEDUCTED ? 0 : totalInterest;
    const baseI = Math.floor(effInt / N);
    const remI = effInt - baseI * N;

    for (let i = 1; i <= N; i++) {
      const pPart = i === N ? baseP + remP : baseP;
      const iPart = i === N ? baseI + remI : baseI;
      schedule.push({
        installmentNo: i,
        dueDate: addDaysISO(effectiveStartDate, offsetDays + (i - 1) * 7),
        principalDue: pPart,
        interestDue: iPart,
        dueAmount: pPart + iPart,
        paidAmount: 0,
        paidPrincipal: 0,
        paidInterest: 0,
        penaltyPaid: 0,
        status: 'Pending',
        paidDate: null,
      });
    }
  } else if (loanType === LOAN_TYPES.BIWEEKLY) {
    totalInterest =
      interestInputType === 'amount'
        ? Math.max(0, Math.round(safeNum(interestAmountDirect, 0)))
        : Math.max(0, Math.round((P * rate) / 100));
    if (interestMode === INTEREST_MODES.PRE_DEDUCTED) {
      disbursedAmount = Math.max(0, P - totalInterest - docs);
      totalPayable = P;
    } else {
      disbursedAmount = Math.max(0, P - docs);
      totalPayable = P + totalInterest;
    }

    const baseP = Math.floor(P / N);
    const remP = P - baseP * N;
    const effInt = interestMode === INTEREST_MODES.PRE_DEDUCTED ? 0 : totalInterest;
    const baseI = Math.floor(effInt / N);
    const remI = effInt - baseI * N;

    for (let i = 1; i <= N; i++) {
      const pPart = i === N ? baseP + remP : baseP;
      const iPart = i === N ? baseI + remI : baseI;
      schedule.push({
        installmentNo: i,
        dueDate: addDaysISO(effectiveStartDate, i * 14),
        principalDue: pPart,
        interestDue: iPart,
        dueAmount: pPart + iPart,
        paidAmount: 0,
        paidPrincipal: 0,
        paidInterest: 0,
        penaltyPaid: 0,
        status: 'Pending',
        paidDate: null,
      });
    }
  } else if (loanType === LOAN_TYPES.MONTHLY_EMI) {
    disbursedAmount = Math.max(0, P - docs);

    if (interestMode === INTEREST_MODES.REDUCING) {
      const r = (rate / 100) * dayFactor;
      let emi = 0;
      if (r <= 0) {
        emi = roundToUnit(P / N, rounding);
      } else {
        const pow = Math.pow(1 + r, N);
        const denom = pow - 1;
        emi = denom > 0 && Number.isFinite(pow) ? roundToUnit((P * r * pow) / denom, rounding) : roundToUnit(P / N, rounding);
      }

      let balance = P;
      let sumInt = 0;
      for (let i = 1; i <= N; i++) {
        const interestForMonth = Math.max(0, roundToUnit(balance * r, rounding));
        let principalForMonth = Math.max(0, emi - interestForMonth);
        if (i === N || principalForMonth > balance) {
          principalForMonth = balance;
        }
        const dueAmt = principalForMonth + interestForMonth;
        balance = Math.max(0, balance - principalForMonth);
        sumInt += interestForMonth;

        schedule.push({
          installmentNo: i,
          dueDate: addMonthsISO(effectiveStartDate, i),
          principalDue: principalForMonth,
          interestDue: interestForMonth,
          dueAmount: dueAmt,
          remainingBalanceAfter: balance,
          paidAmount: 0,
          paidPrincipal: 0,
          paidInterest: 0,
          penaltyPaid: 0,
          status: 'Pending',
          paidDate: null,
        });
      }
      totalInterest = sumInt;
      totalPayable = P + sumInt;
    } else {
      totalInterest =
        interestInputType === 'amount'
          ? Math.max(0, roundToUnit(safeNum(interestAmountDirect, 0), rounding))
          : Math.max(0, roundToUnit(((P * rate * N) / 100) * dayFactor, rounding));
      totalPayable = P + totalInterest;
      const baseP = Math.floor(P / N);
      const remP = P - baseP * N;
      const baseI = Math.floor(totalInterest / N);
      const remI = totalInterest - baseI * N;

      let balance = P;
      for (let i = 1; i <= N; i++) {
        const pPart = i === N ? baseP + remP : baseP;
        const iPart = i === N ? baseI + remI : baseI;
        balance = Math.max(0, balance - pPart);
        schedule.push({
          installmentNo: i,
          dueDate: addMonthsISO(effectiveStartDate, i),
          principalDue: pPart,
          interestDue: iPart,
          dueAmount: pPart + iPart,
          remainingBalanceAfter: balance,
          paidAmount: 0,
          paidPrincipal: 0,
          paidInterest: 0,
          penaltyPaid: 0,
          status: 'Pending',
          paidDate: null,
        });
      }
    }
  } else if (loanType === LOAN_TYPES.MONTHLY_INT) {
    // Monthly Interest: Principal stays open until settled; scheduled dues are interest only
    disbursedAmount = Math.max(0, P - docs);
    const monthlyInterest =
      interestInputType === 'amount'
        ? Math.max(0, roundToUnit(safeNum(interestAmountDirect, 0), rounding))
        : Math.max(0, roundToUnit(((P * rate) / 100) * dayFactor, rounding));

    totalInterest = monthlyInterest * N;
    totalPayable = P + totalInterest;

    for (let i = 1; i <= N; i++) {
      schedule.push({
        installmentNo: i,
        dueDate: addMonthsISO(effectiveStartDate, i),
        principalDue: 0,
        interestDue: monthlyInterest,
        dueAmount: monthlyInterest,
        paidAmount: 0,
        paidPrincipal: 0,
        paidInterest: 0,
        penaltyPaid: 0,
        status: 'Pending',
        paidDate: null,
      });
    }
  }

  const installmentAmount = schedule.length > 0 ? schedule[0].dueAmount : 0;

  return {
    principal: P,
    totalInterest,
    totalPayable,
    disbursedAmount,
    docCharges: docs,
    installmentAmount,
    penaltyRule: effectivePenaltyRule,
    schedule,
  };
}

/**
 * Calculates overdue penalty respecting loan-type business rules:
 * - Daily Collection: ALWAYS ₹0 (disabled)
 * - Monthly Interest: Only applies after overdue grace period (default 5 days) is exceeded
 * - Weekly / Bi-Weekly / Monthly EMI: Flat ₹ or % per overdue cycle or per late day after grace
 * @param {number} dueAmount
 * @param {string} dueDate
 * @param {string} asOfDate
 * @param {Object} penaltyRule
 * @param {string} loanType
 * @returns {number}
 */
export function calculateOverduePenalty(dueAmount, dueDate, asOfDate, penaltyRule, loanType = '') {
  if (loanType === LOAN_TYPES.DAILY) return 0;

  const amt = safeNum(dueAmount, 0);
  if (amt <= 0 || !dueDate || !asOfDate) return 0;

  const rule = normalizePenaltyRule(loanType, penaltyRule);
  if (rule.type === 'none' || rule.value <= 0) return 0;

  const daysLate = diffDaysISO(dueDate, asOfDate);
  if (daysLate <= rule.graceDays) return 0;

  const effectiveLateDays = Math.max(1, daysLate - rule.graceDays);
  const multiplier = rule.basis === 'day' ? effectiveLateDays : 1;

  if (rule.type === 'fixed') {
    const res = Math.round(rule.value * multiplier);
    return Number.isFinite(res) ? Math.max(0, res) : 0;
  }

  const perCycle = (amt * rule.value) / 100;
  const res = Math.round(perCycle * multiplier);
  return Number.isFinite(res) ? Math.max(0, res) : 0;
}

/**
 * Computes current outstanding Principal, Interest, Pending Dues & Pre-closure settlement for a loan.
 * @param {Object} loan
 * @param {string} asOfDate
 * @returns {Object}
 */
export function getLoanMetrics(loan = {}, asOfDate = getTodayISO()) {
  const schedule = Array.isArray(loan.schedule) ? loan.schedule : [];
  let totalPaid = 0;
  let totalPaidPrincipal = 0;
  let totalPaidInterest = 0;
  let totalPenaltyPaid = 0;
  let overdueAmount = 0;
  let overdueInterest = 0;
  let overdueInstallments = 0;
  let maxOverdueDays = 0;
  let todayDue = 0;

  schedule.forEach((inst) => {
    totalPaid += safeNum(inst.paidAmount, 0);
    totalPaidPrincipal += safeNum(inst.paidPrincipal, 0);
    totalPaidInterest += safeNum(inst.paidInterest, 0);
    totalPenaltyPaid += safeNum(inst.penaltyPaid, 0);

    const remainingDue = Math.max(0, safeNum(inst.dueAmount, 0) - safeNum(inst.paidAmount, 0));
    const remainingInt = Math.max(0, safeNum(inst.interestDue, 0) - safeNum(inst.paidInterest, 0));
    if (remainingDue > 0) {
      if (inst.dueDate === asOfDate) {
        todayDue += remainingDue;
      } else if (inst.dueDate && inst.dueDate < asOfDate) {
        overdueAmount += remainingDue;
        overdueInterest += Math.min(remainingDue, remainingInt);
        overdueInstallments += 1;
        const dLate = diffDaysISO(inst.dueDate, asOfDate);
        if (dLate > maxOverdueDays) maxOverdueDays = dLate;
      }
    }
  });

  const skippedNos = getSkippedInstallments(schedule).map((s) => s.installmentNo);
  const directPrincipalPaid = safeNum(loan.principalPaidDirect, 0);
  const outstandingPrincipal = Math.max(0, safeNum(loan.principal, 0) - totalPaidPrincipal - directPrincipalPaid);

  const scheduledInterestTotal = schedule.reduce((acc, s) => acc + safeNum(s.interestDue, 0), 0);
  const outstandingInterest = Math.max(0, scheduledInterestTotal - totalPaidInterest);

  const totalOutstanding =
    loan.status === 'Closed'
      ? 0
      : loan.loanType === LOAN_TYPES.MONTHLY_INT
      ? outstandingPrincipal + overdueAmount
      : Math.max(0, safeNum(loan.totalPayable, 0) - totalPaid - directPrincipalPaid);

  const preClosureAmount =
    loan.status === 'Closed'
      ? 0
      : outstandingPrincipal + overdueAmount;

  return {
    totalPaid: totalPaid + directPrincipalPaid,
    totalPaidPrincipal: totalPaidPrincipal + directPrincipalPaid,
    totalPaidInterest,
    totalPenaltyPaid,
    outstandingPrincipal,
    outstandingInterest,
    totalOutstanding,
    todayDue,
    overdueAmount,
    overdueInterest,
    overdueInstallments,
    maxOverdueDays,
    skippedInstallments: skippedNos.length,
    skippedNos,
    preClosureAmount,
  };
}

/**
 * Calculates late fee / penalty for a single schedule installment.
 * Daily Collection ALWAYS returns 0.
 * @param {Object} inst
 * @param {Object} loan
 * @param {string} asOfDate
 * @returns {number}
 */
export function calculateInstallmentPenalty(inst, loan, asOfDate = getTodayISO()) {
  if (!inst || !loan || loan.loanType === LOAN_TYPES.DAILY) return 0;
  const remaining = Math.max(0, safeNum(inst.dueAmount, 0) - safeNum(inst.paidAmount, 0));
  if (remaining <= 0 || !inst.dueDate || inst.dueDate >= asOfDate) return 0;
  return calculateOverduePenalty(remaining, inst.dueDate, asOfDate, loan.penaltyRule, loan.loanType);
}

/**
 * Finds earlier unpaid installments strictly prior to any later paid/partial installment.
 * @param {Array} schedule
 * @returns {Array}
 */
export function getSkippedInstallments(schedule = []) {
  const list = Array.isArray(schedule) ? schedule : [];
  let maxTouchedNo = 0;
  list.forEach((s) => {
    const isTouched = s.status === 'Paid' || safeNum(s.paidAmount, 0) > 0;
    if (isTouched && safeNum(s.installmentNo, 0) > maxTouchedNo) {
      maxTouchedNo = safeNum(s.installmentNo, 0);
    }
  });
  if (maxTouchedNo <= 1) return [];
  return list.filter(
    (s) =>
      safeNum(s.installmentNo, 0) < maxTouchedNo &&
      s.status !== 'Paid' &&
      safeNum(s.paidAmount, 0) < safeNum(s.dueAmount, 0)
  );
}

/**
 * Resolves the UI display status for an installment row ('Paid' | 'Partial' | 'Skipped' | 'Overdue' | 'Pending').
 * @param {Object} inst
 * @param {Array} schedule
 * @param {string} asOfDate
 * @returns {string}
 */
export function getInstallmentDisplayStatus(inst, schedule = [], asOfDate = getTodayISO()) {
  if (!inst) return 'Pending';
  const paid = safeNum(inst.paidAmount, 0);
  const due = safeNum(inst.dueAmount, 0);
  if (inst.status === 'Paid' || (due > 0 && paid >= due)) return 'Paid';
  if (paid > 0 && paid < due) return 'Partial';

  const instNo = safeNum(inst.installmentNo, 0);
  const hasLaterPaid = (schedule || []).some(
    (s) =>
      safeNum(s.installmentNo, 0) > instNo &&
      (s.status === 'Paid' || safeNum(s.paidAmount, 0) > 0)
  );
  if (hasLaterPaid) return 'Skipped';
  if (inst.dueDate && inst.dueDate < asOfDate) return 'Overdue';
  return 'Pending';
}

/**
 * Applies a Principal Part-Payment on a Monthly Interest loan
 * and recalculates all future unpaid monthly interest installments.
 * @param {Object} loan
 * @param {number} principalReduction
 * @returns {Object}
 */
export function applyMonthlyInterestPartPayment(loan, principalReduction) {
  const reduction = Math.max(0, safeNum(principalReduction, 0));
  const newDirectPaid = safeNum(loan.principalPaidDirect, 0) + reduction;
  const totalPaidPrincipalSoFar = (loan.schedule || []).reduce(
    (sum, s) => sum + safeNum(s.paidPrincipal, 0),
    0
  );
  const newOutstandingPrincipal = Math.max(
    0,
    safeNum(loan.principal, 0) - totalPaidPrincipalSoFar - newDirectPaid
  );
  const rate = Math.max(0, safeNum(loan.interestRate, 0));
  const rounding = safeNum(loan.rounding, 1);
  const dayFactor = loan.dayBasis === 'actual' ? 365 / 360 : 1;
  const newMonthlyInt = Math.max(0, roundToUnit(((newOutstandingPrincipal * rate) / 100) * dayFactor, rounding));

  const updatedSchedule = (loan.schedule || []).map((inst) => {
    if (inst.status === 'Paid' || safeNum(inst.paidAmount, 0) >= safeNum(inst.dueAmount, 0)) {
      return inst;
    }
    return {
      ...inst,
      interestDue: newMonthlyInt,
      dueAmount: newMonthlyInt,
    };
  });

  const isFullySettled = newOutstandingPrincipal <= 0;

  return {
    ...loan,
    principalPaidDirect: newDirectPaid,
    installmentAmount: newMonthlyInt,
    schedule: updatedSchedule,
    status: isFullySettled ? 'Closed' : loan.status,
    closedDate: isFullySettled ? getTodayISO() : loan.closedDate,
  };
}

/**
 * Applies a collection payment across a loan's schedule installments (FIFO, targeted installment, or selective installment IDs).
 * Supports options.deferredPrincipal ('Interest Only (Due Deferred)' mode) for non-Daily loans,
 * and options.selectedInstallmentNos ([1, 4]) to pay ONLY selected installments while keeping skipped dues pending/overdue.
 * @param {Object} loan
 * @param {number} amountPaid
 * @param {number} penaltyPaid
 * @param {string} paymentDate
 * @param {number|null} targetInstallmentNo
 * @param {{ deferredPrincipal?: boolean, selectedInstallmentNos?: number[] }} options
 * @returns {Object}
 */
export function applyCollectionToSchedule(
  loan,
  amountPaid,
  penaltyPaid = 0,
  paymentDate = getTodayISO(),
  targetInstallmentNo = null,
  options = {}
) {
  let remaining = Math.max(0, safeNum(amountPaid, 0));
  let penaltyLeft = loan.loanType === LOAN_TYPES.DAILY ? 0 : Math.max(0, safeNum(penaltyPaid, 0));
  const deferredPrincipal = Boolean(options?.deferredPrincipal) && loan.loanType !== LOAN_TYPES.DAILY;
  const rawSelected = Array.isArray(options?.selectedInstallmentNos)
    ? options.selectedInstallmentNos.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0)
    : [];
  const hasSelective = rawSelected.length > 0;
  const selectedSet = new Set(rawSelected);

  const schedule = (loan.schedule || []).map((inst) => ({ ...inst }));

  let indices = schedule.map((_, idx) => idx);
  if (hasSelective) {
    indices = indices
      .filter((idx) => selectedSet.has(Number(schedule[idx].installmentNo)))
      .sort((a, b) => Number(schedule[a].installmentNo) - Number(schedule[b].installmentNo));
  } else if (targetInstallmentNo !== null) {
    indices.sort((a, b) => {
      if (schedule[a].installmentNo === targetInstallmentNo) return -1;
      if (schedule[b].installmentNo === targetInstallmentNo) return 1;
      return schedule[a].installmentNo - schedule[b].installmentNo;
    });
  }

  for (let i = 0; i < indices.length; i += 1) {
    const idx = indices[i];
    if (remaining <= 0 && penaltyLeft <= 0) break;
    const inst = schedule[idx];
    const currentPaid = safeNum(inst.paidAmount, 0);
    const dueAmt = safeNum(inst.dueAmount, 0);
    const balanceDue = Math.max(0, dueAmt - currentPaid);
    const remInt = Math.max(0, safeNum(inst.interestDue, 0) - safeNum(inst.paidInterest, 0));

    if (deferredPrincipal) {
      // Interest-Only (Due Deferred): clear interest portion only, keep principal installment pending
      if (remInt > 0 && remaining > 0) {
        const payHere = Math.min(remaining, remInt);
        remaining -= payHere;
        inst.paidAmount = currentPaid + payHere;
        inst.paidInterest = safeNum(inst.paidInterest, 0) + payHere;
        inst.paidDate = paymentDate;
        inst.deferredPrincipal = true;
        inst.deferredDate = paymentDate;
        if (loan.loanType === LOAN_TYPES.MONTHLY_INT && inst.paidAmount >= dueAmt) {
          inst.status = 'Paid';
        } else if (inst.paidAmount > 0) {
          inst.status = inst.paidAmount >= dueAmt ? 'Paid' : 'Partial';
        }
      } else if (loan.loanType !== LOAN_TYPES.MONTHLY_INT && balanceDue > 0 && remaining > 0 && remInt === 0) {
        // If no scheduled interest remains on this due (e.g. Pre-deducted), do NOT wipe principal silently; flag deferral
        inst.deferredPrincipal = true;
        inst.deferredDate = paymentDate;
      }
    } else if (balanceDue > 0 && remaining > 0) {
      const payHere = Math.min(remaining, balanceDue);
      remaining -= payHere;

      const intPortion = Math.min(payHere, remInt);
      const prinPortion = payHere - intPortion;

      inst.paidAmount = currentPaid + payHere;
      inst.paidInterest = safeNum(inst.paidInterest, 0) + intPortion;
      inst.paidPrincipal = safeNum(inst.paidPrincipal, 0) + prinPortion;
      inst.paidDate = paymentDate;

      if (inst.paidAmount >= dueAmt) {
        inst.status = 'Paid';
      } else if (inst.paidAmount > 0) {
        inst.status = 'Partial';
      }
    }

    if (penaltyLeft > 0) {
      const isLastSelected = i === indices.length - 1;
      if (hasSelective && !isLastSelected) {
        const rowPen = calculateInstallmentPenalty(
          { ...inst, paidAmount: currentPaid },
          loan,
          paymentDate
        );
        const penHere = Math.min(penaltyLeft, rowPen > 0 ? rowPen : penaltyLeft);
        if (penHere > 0) {
          inst.penaltyPaid = safeNum(inst.penaltyPaid, 0) + penHere;
          penaltyLeft -= penHere;
        }
      } else {
        inst.penaltyPaid = safeNum(inst.penaltyPaid, 0) + penaltyLeft;
        penaltyLeft = 0;
      }
    }
  }

  const allPaid = schedule.every((s) => s.status === 'Paid');
  const totalPrinPaid =
    schedule.reduce((sum, s) => sum + safeNum(s.paidPrincipal, 0), 0) +
    safeNum(loan.principalPaidDirect, 0);
  const shouldClose = deferredPrincipal
    ? false
    : loan.loanType === LOAN_TYPES.MONTHLY_INT
    ? allPaid && totalPrinPaid >= safeNum(loan.principal, 0)
    : allPaid;

  return {
    ...loan,
    schedule,
    status: shouldClose ? 'Closed' : loan.status,
    closedDate: shouldClose ? paymentDate : loan.closedDate,
  };
}

/**
 * Normalizes loan type labels (e.g. 'Bi-Weekly' -> 'Biweekly').
 * @param {string} val
 * @returns {string}
 */
export function normalizeLoanTypeFilter(val) {
  if (!val || val === 'ALL') return 'ALL';
  if (val === 'Bi-Weekly') return LOAN_TYPES.BIWEEKLY;
  return val;
}

/**
 * Determines whether a collection line matches a given loanType filter.
 * @param {Object} line
 * @param {Array} loans
 * @param {string} loanType
 * @returns {boolean}
 */
export function doesLineMatchLoanType(line, loans = [], loanType = 'ALL') {
  const norm = normalizeLoanTypeFilter(loanType);
  if (!norm || norm === 'ALL') return true;
  if (!line) return false;

  const lineLoans = (loans || []).filter((l) => l.lineId === line.id);
  if (lineLoans.some((l) => l.loanType === norm)) return true;

  const freq = String(line.frequency || '').toLowerCase();
  const name = String(line.name || '').toLowerCase();
  if (norm === LOAN_TYPES.DAILY) return freq === 'daily';
  if (norm === LOAN_TYPES.WEEKLY) return freq === 'weekly';
  if (norm === LOAN_TYPES.BIWEEKLY) return freq === 'biweekly' || freq === 'bi-weekly';
  if (norm === LOAN_TYPES.MONTHLY_INT) return freq === 'monthly' && name.includes('interest');
  if (norm === LOAN_TYPES.MONTHLY_EMI) return freq === 'monthly' && !name.includes('interest');
  return false;
}

/**
 * Determines whether an account entry belongs to a specific loanType via linked loan, receipt, line investment, or batch.
 * @param {Object} entry
 * @param {Object} state
 * @param {string} loanType
 * @returns {boolean}
 */
export function doesAccountEntryMatchLoanType(entry, state = {}, loanType = 'ALL') {
  const norm = normalizeLoanTypeFilter(loanType);
  if (!norm || norm === 'ALL') return true;
  if (!entry) return false;
  if (entry.loanType) return normalizeLoanTypeFilter(entry.loanType) === norm;

  const loans = state.loans || [];
  const lines = state.lines || [];
  const refId = entry.refId;

  if (refId) {
    const directLoan = loans.find((l) => l.id === refId);
    if (directLoan) return directLoan.loanType === norm;

    const rcp = (state.collections || []).find((c) => c.id === refId);
    if (rcp) {
      const rcpLoan = loans.find((l) => l.id === rcp.loanId);
      if (rcpLoan) return rcpLoan.loanType === norm;
    }

    const inv = (state.lineInvestments || []).find((i) => i.id === refId);
    if (inv) {
      const ln = lines.find((l) => l.id === inv.lineId);
      return doesLineMatchLoanType(ln, loans, norm);
    }

    const voidLog = (state.voidAuditLogs || []).find((v) => v.id === refId);
    if (voidLog) {
      const vLoan = loans.find((l) => l.id === voidLog.loanId);
      if (vLoan) return vLoan.loanType === norm;
    }

    const refEntry = (state.referrals || []).find((r) => r.id === refId);
    if (refEntry) {
      const rLoan = loans.find((l) => l.id === refEntry.loanId);
      if (rLoan) return rLoan.loanType === norm;
    }

    const batch = (state.lineCollectionApprovals || []).find((b) => b.id === refId);
    if (batch) {
      const bLine = lines.find((l) => l.id === batch.lineId);
      return doesLineMatchLoanType(bLine, loans, norm);
    }
  }

  return false;
}

