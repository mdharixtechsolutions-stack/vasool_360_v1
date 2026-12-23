import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckSquare, ListOrdered, MapPin, ShieldAlert } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { Modal, StatusIndicator } from './CommonUI.jsx';
import {
  captureBrowserLocationSnapshot,
  formatDateDisplay,
  formatINR,
  getTodayISO,
} from '../utils/formatters.js';
import {
  calculateInstallmentPenalty,
  calculateOverduePenalty,
  getInstallmentDisplayStatus,
  getLoanMetrics,
  LOAN_TYPES,
} from '../utils/loanCalculator.js';

/**
 * Shared Collect Payment Modal with FIFO & Selective Installment Payment,
 * auto-calculated due & penalty, Interest-Only (Due Deferred) mode,
 * Manager penalty waiver, Split Cash/Bank, Role/Approval guard, and GPS tagging.
 */
export function CollectPaymentModal({
  open,
  loanId,
  defaultDate,
  initialSelectedInstallmentNo = null,
  allowLoanSwitch = true,
  onClose,
  onSuccess,
}) {
  const { state, authUser, isLoanTypeEnabled, recordCollection } = useApp();

  const canOverridePenalty = authUser?.role === 'SuperAdmin' || authUser?.role === 'Manager';
  const isSupervisor = authUser?.role === 'SuperAdmin' || authUser?.role === 'Manager';
  const mcSettings = state.settings?.makerChecker || {};
  const allowSelectiveSetting = mcSettings.allowSelectiveDue !== false || authUser?.role === 'SuperAdmin';
  const selectiveGuardMode = mcSettings.selectiveGuardMode || 'approval_required';

  const [capturingGps, setCapturingGps] = useState(false);
  const [formError, setFormError] = useState('');
  const [selectionMode, setSelectionMode] = useState('FIFO'); // 'FIFO' | 'Selective'
  const [selectedNos, setSelectedNos] = useState([]);
  const [collectForm, setCollectForm] = useState({
    loanId: '',
    date: defaultDate || getTodayISO(),
    dueAmount: 0,
    paidAmount: 0,
    autoPenalty: 0,
    penaltyAmount: 0,
    penaltyWaived: false,
    deferredPrincipal: false,
    principalReduction: 0,
    paymentMode: 'Cash',
    cashAmount: 0,
    bankAmount: 0,
    payOption: 'Full',
    remarks: '',
    gpsLat: '',
    gpsLng: '',
  });

  const computeFifoPenalty = (loan, asOfDate) => {
    if (!loan || loan.loanType === LOAN_TYPES.DAILY) return 0;
    const metrics = getLoanMetrics(loan, asOfDate);
    if (metrics.overdueAmount <= 0) return 0;
    const firstOverdue = (loan.schedule || []).find(
      (s) => Number(s.dueAmount || 0) > Number(s.paidAmount || 0) && s.dueDate < asOfDate
    );
    if (!firstOverdue) return 0;
    return calculateOverduePenalty(
      metrics.overdueAmount,
      firstOverdue.dueDate,
      asOfDate,
      loan.penaltyRule,
      loan.loanType
    );
  };

  const computeSelectionTotals = (loan, mode, nos, asOfDate, payOpt, waived, prevPenaltyAmt = 0) => {
    if (!loan) {
      return { dueNow: 0, autoPen: 0, nextPaid: 0, deferred: false, pen: 0 };
    }
    const schedule = loan.schedule || [];
    const isDaily = loan.loanType === LOAN_TYPES.DAILY;
    const deferred = Boolean(payOpt === 'InterestOnly' && !isDaily);

    let dueNow = 0;
    let autoPen = 0;
    let intDueSum = 0;

    if (mode === 'Selective') {
      const chosen = schedule.filter(
        (s) =>
          nos.includes(Number(s.installmentNo)) &&
          Number(s.dueAmount || 0) > Number(s.paidAmount || 0)
      );
      dueNow = chosen.reduce(
        (sum, s) => sum + Math.max(0, Number(s.dueAmount || 0) - Number(s.paidAmount || 0)),
        0
      );
      autoPen = isDaily
        ? 0
        : chosen.reduce((sum, s) => sum + calculateInstallmentPenalty(s, loan, asOfDate), 0);
      intDueSum = chosen.reduce(
        (sum, s) => sum + Math.max(0, Number(s.interestDue || 0) - Number(s.paidInterest || 0)),
        0
      );
    } else {
      const metrics = getLoanMetrics(loan, asOfDate);
      const nextPending = schedule.find((s) => Number(s.dueAmount) > Number(s.paidAmount || 0));
      dueNow =
        metrics.overdueAmount > 0
          ? metrics.overdueAmount + metrics.todayDue
          : nextPending
          ? Number(nextPending.dueAmount) - Number(nextPending.paidAmount || 0)
          : loan.installmentAmount;
      autoPen = computeFifoPenalty(loan, asOfDate);
      const overdueIntSum = schedule
        .filter((s) => s.dueDate <= asOfDate)
        .reduce(
          (sum, s) => sum + Math.max(0, Number(s.interestDue || 0) - Number(s.paidInterest || 0)),
          0
        );
      const nextInt = nextPending
        ? Math.max(0, Number(nextPending.interestDue || 0) - Number(nextPending.paidInterest || 0))
        : 0;
      intDueSum = overdueIntSum > 0 ? overdueIntSum : nextInt;
    }

    let nextPaid = dueNow;
    if (payOpt === 'Partial') {
      nextPaid = Math.round(dueNow / 2);
    } else if (deferred) {
      nextPaid = intDueSum;
    }

    const pen = isDaily ? 0 : waived ? 0 : autoPen || Number(prevPenaltyAmt || 0);
    return { dueNow, autoPen, nextPaid, deferred, pen: isDaily ? 0 : waived ? 0 : autoPen };
  };

  const populateForLoan = (targetLoanId, targetDate, explicitInstallmentNo = null) => {
    const loan = (state.loans || []).find((l) => l.id === targetLoanId);
    if (!loan) return;
    const effectiveDate = targetDate || getTodayISO();
    const useSelective = Boolean(explicitInstallmentNo && allowSelectiveSetting);
    const initMode = useSelective ? 'Selective' : 'FIFO';
    const initNos = useSelective ? [Number(explicitInstallmentNo)] : [];

    const { dueNow, autoPen, nextPaid, deferred, pen } = computeSelectionTotals(
      loan,
      initMode,
      initNos,
      effectiveDate,
      'Full',
      false
    );

    setFormError('');
    setSelectionMode(initMode);
    setSelectedNos(initNos);
    setCollectForm({
      loanId: loan.id,
      date: effectiveDate,
      dueAmount: dueNow,
      paidAmount: nextPaid,
      autoPenalty: autoPen,
      penaltyAmount: pen,
      penaltyWaived: false,
      deferredPrincipal: deferred,
      principalReduction: 0,
      paymentMode: 'Cash',
      cashAmount: nextPaid + pen,
      bankAmount: 0,
      payOption: 'Full',
      remarks: '',
      gpsLat: '',
      gpsLng: '',
    });
  };

  useEffect(() => {
    if (open && loanId) {
      populateForLoan(loanId, defaultDate || getTodayISO(), initialSelectedInstallmentNo);
    }
  }, [open, loanId, initialSelectedInstallmentNo]);

  const selectedLoanObj = (state.loans || []).find((l) => l.id === collectForm.loanId);
  const isDailyLoan = selectedLoanObj?.loanType === LOAN_TYPES.DAILY;

  const scheduleRows = useMemo(() => {
    if (!selectedLoanObj) return [];
    const sched = selectedLoanObj.schedule || [];
    return sched.map((inst) => ({
      ...inst,
      balance: Math.max(0, Number(inst.dueAmount || 0) - Number(inst.paidAmount || 0)),
      autoPen: calculateInstallmentPenalty(inst, selectedLoanObj, collectForm.date),
      displayStatus: getInstallmentDisplayStatus(inst, sched, collectForm.date),
    }));
  }, [selectedLoanObj, collectForm.date]);

  const skippedEarlierNos = useMemo(() => {
    if (selectionMode !== 'Selective' || selectedNos.length === 0 || !selectedLoanObj) return [];
    const maxSel = Math.max(...selectedNos);
    return (selectedLoanObj.schedule || [])
      .filter(
        (s) =>
          Number(s.installmentNo) < maxSel &&
          !selectedNos.includes(Number(s.installmentNo)) &&
          s.status !== 'Paid' &&
          Number(s.dueAmount || 0) > Number(s.paidAmount || 0)
      )
      .map((s) => Number(s.installmentNo));
  }, [selectionMode, selectedNos, selectedLoanObj]);

  const isBlockedManagerOnly =
    selectionMode === 'Selective' &&
    skippedEarlierNos.length > 0 &&
    selectiveGuardMode === 'manager_only' &&
    !isSupervisor;

  const willRouteToApprovals =
    selectionMode === 'Selective' &&
    skippedEarlierNos.length > 0 &&
    selectiveGuardMode === 'approval_required' &&
    !isSupervisor;

  const applyModeOrSelection = (nextMode, nextNos, nextDate = collectForm.date) => {
    if (!selectedLoanObj) return;
    setSelectionMode(nextMode);
    setSelectedNos(nextNos);
    const { dueNow, autoPen, nextPaid, deferred, pen } = computeSelectionTotals(
      selectedLoanObj,
      nextMode,
      nextNos,
      nextDate,
      collectForm.payOption,
      collectForm.penaltyWaived
    );
    setCollectForm((prev) => ({
      ...prev,
      date: nextDate,
      dueAmount: dueNow,
      paidAmount: nextPaid,
      autoPenalty: autoPen,
      penaltyAmount: pen,
      deferredPrincipal: deferred,
      cashAmount: nextPaid + pen + (deferred ? 0 : Number(prev.principalReduction || 0)),
      bankAmount: 0,
    }));
  };

  const handleToggleInstallment = (instNo) => {
    if (selectionMode !== 'Selective') return;
    const no = Number(instNo);
    const exists = selectedNos.includes(no);
    const nextNos = exists ? selectedNos.filter((n) => n !== no) : [...selectedNos, no].sort((a, b) => a - b);
    applyModeOrSelection('Selective', nextNos);
  };

  const handleCollectionDateChange = (newDate) => {
    if (!selectedLoanObj) {
      setCollectForm((prev) => ({ ...prev, date: newDate }));
      return;
    }
    applyModeOrSelection(selectionMode, selectedNos, newDate);
  };

  const handlePayOptionChange = (opt) => {
    if (!selectedLoanObj) return;
    if (opt === 'InterestOnly' && selectedLoanObj.loanType === LOAN_TYPES.DAILY) return;

    const { nextPaid, deferred } = computeSelectionTotals(
      selectedLoanObj,
      selectionMode,
      selectedNos,
      collectForm.date,
      opt,
      collectForm.penaltyWaived
    );

    setCollectForm((prev) => ({
      ...prev,
      payOption: opt,
      deferredPrincipal: deferred,
      principalReduction: deferred ? 0 : prev.principalReduction,
      paidAmount: nextPaid,
      cashAmount: nextPaid + Number(prev.penaltyAmount || 0),
      bankAmount: 0,
    }));
  };

  const handleTogglePenaltyWaiver = (waive) => {
    if (!canOverridePenalty || isDailyLoan) return;
    setCollectForm((prev) => {
      const pen = waive ? 0 : prev.autoPenalty;
      return {
        ...prev,
        penaltyWaived: waive,
        penaltyAmount: pen,
        cashAmount: Number(prev.paidAmount || 0) + Number(prev.principalReduction || 0) + pen,
      };
    });
  };

  const handleSubmitCollection = async (e) => {
    e.preventDefault();
    setFormError('');

    if (selectionMode === 'Selective' && selectedNos.length === 0) {
      setFormError('Select at least 1 pending installment in Selective Mode, or switch to FIFO Mode.');
      return;
    }
    if (isBlockedManagerOnly) {
      setFormError('Out-of-order installment payment requires a Manager or SuperAdmin role.');
      return;
    }

    const effectivePenalty = isDailyLoan ? 0 : Number(collectForm.penaltyAmount || 0);
    const total =
      Number(collectForm.paidAmount || 0) +
      effectivePenalty +
      (collectForm.deferredPrincipal ? 0 : Number(collectForm.principalReduction || 0));

    if (total <= 0) {
      setFormError('Collection amount must be greater than ₹0');
      return;
    }

    if (collectForm.paymentMode === 'Split') {
      const splitSum = Number(collectForm.cashAmount || 0) + Number(collectForm.bankAmount || 0);
      if (Math.round(splitSum) !== Math.round(total)) {
        setFormError(
          `Split Cash + Bank (${formatINR(splitSum)}) must equal Total Received (${formatINR(total)})`
        );
        return;
      }
    }

    let gpsPayload = { gpsLat: collectForm.gpsLat, gpsLng: collectForm.gpsLng };
    if (!gpsPayload.gpsLat || !gpsPayload.gpsLng) {
      const snap = await captureBrowserLocationSnapshot({ timeoutMs: 2500 });
      if (snap.ok) {
        gpsPayload = { gpsLat: snap.lat, gpsLng: snap.lng, gpsCapturedAt: snap.capturedAt };
      }
    }

    const rcp = await recordCollection({
      ...collectForm,
      selectionMode,
      selectedInstallmentNos: selectionMode === 'Selective' ? selectedNos : [],
      penaltyAmount: effectivePenalty,
      originalPenalty: collectForm.autoPenalty,
      ...gpsPayload,
    });
    if (!rcp) return;
    onClose?.();
    if (!rcp.queuedOffline && !rcp.queued) {
      onSuccess?.(rcp);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Record Collection — ${collectForm.loanId}`}
      subtitle={
        selectedLoanObj
          ? `${selectedLoanObj.loanType} · Customer: ${
              state.customers.find((c) => c.id === selectedLoanObj.customerId)?.name || ''
            }`
          : ''
      }
      size="lg"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="shared-collection-form"
            disabled={isBlockedManagerOnly}
            className="px-4 py-2 text-[13.5px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 rounded-lg cursor-pointer disabled:cursor-not-allowed"
          >
            {willRouteToApprovals ? 'Submit Selective Request' : 'Save & Generate Receipt'}
          </button>
        </>
      }
    >
      <form id="shared-collection-form" onSubmit={handleSubmitCollection} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Loan Account</label>
            <select
              disabled={!allowLoanSwitch}
              value={collectForm.loanId}
              onChange={(e) => populateForLoan(e.target.value, collectForm.date)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono-num disabled:bg-slate-50"
            >
              {state.loans
                .filter((l) => l.status !== 'Closed' && (isLoanTypeEnabled(l.loanType) || l.id === collectForm.loanId))
                .map((l) => {
                  const c = state.customers.find((cu) => cu.id === l.customerId);
                  return (
                    <option key={l.id} value={l.id}>
                      {l.id} — {c?.name} ({l.loanType})
                    </option>
                  );
                })}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Collection Date</label>
            <input
              type="date"
              value={collectForm.date}
              onChange={(e) => handleCollectionDateChange(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
            />
          </div>
        </div>

        {/* Installment Selection Mode: FIFO vs Selective Installment Checkboxes */}
        <div className="border border-slate-200 rounded-xl bg-slate-50/70 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyModeOrSelection('FIFO', [])}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border cursor-pointer ${
                  selectionMode === 'FIFO'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <ListOrdered className="w-3.5 h-3.5" />
                <span>FIFO Auto-Allocate</span>
              </button>
              <button
                type="button"
                disabled={!allowSelectiveSetting}
                onClick={() => {
                  const firstPending = scheduleRows.find((r) => r.balance > 0);
                  const nextNos =
                    selectedNos.length > 0
                      ? selectedNos
                      : firstPending
                      ? [Number(firstPending.installmentNo)]
                      : [];
                  applyModeOrSelection('Selective', nextNos);
                }}
                title={
                  allowSelectiveSetting
                    ? 'Pay specific installments (e.g., #1 and #4 while keeping #2 & #3 in arrears)'
                    : 'Disabled in Company Settings'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg border cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  selectionMode === 'Selective'
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>Selective Due Selection (Pay Any Installment)</span>
              </button>
            </div>

            {selectionMode === 'Selective' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const overdueNos = scheduleRows
                      .filter((r) => r.balance > 0 && r.dueDate < collectForm.date)
                      .map((r) => Number(r.installmentNo));
                    applyModeOrSelection('Selective', overdueNos);
                  }}
                  className="px-2 py-1 text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 rounded-md hover:bg-rose-100 cursor-pointer"
                >
                  Select Overdue
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextRow = scheduleRows.find((r) => r.balance > 0);
                    applyModeOrSelection('Selective', nextRow ? [Number(nextRow.installmentNo)] : []);
                  }}
                  className="px-2 py-1 text-[11px] font-semibold bg-blue-50 text-[#2563EB] border border-blue-200 rounded-md hover:bg-blue-100 cursor-pointer"
                >
                  Next Due
                </button>
                <button
                  type="button"
                  onClick={() => applyModeOrSelection('Selective', [])}
                  className="px-2 py-1 text-[11px] font-semibold bg-white text-slate-600 border border-slate-200 rounded-md hover:bg-slate-100 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          {/* Interactive Repayment Schedule Table */}
          <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-lg bg-white">
            <table className="w-full text-xs font-mono-num">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 z-10">
                <tr>
                  <th className="px-2.5 py-2 text-center w-9 font-sans">
                    {selectionMode === 'Selective' ? 'Pick' : 'FIFO'}
                  </th>
                  <th className="px-2.5 py-2 text-left">Due #</th>
                  <th className="px-2.5 py-2 text-left">Due Date</th>
                  <th className="px-2.5 py-2 text-right">Principal</th>
                  <th className="px-2.5 py-2 text-right">Interest</th>
                  <th className="px-2.5 py-2 text-right">Penalty</th>
                  <th className="px-2.5 py-2 text-right">Paid</th>
                  <th className="px-2.5 py-2 text-right">Balance</th>
                  <th className="px-2.5 py-2 text-left font-sans">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {scheduleRows.map((row) => {
                  const isPaid = row.status === 'Paid' || row.balance <= 0;
                  const isChecked =
                    selectionMode === 'Selective' && selectedNos.includes(Number(row.installmentNo));
                  return (
                    <tr
                      key={row.installmentNo}
                      onClick={() => {
                        if (selectionMode === 'Selective' && !isPaid) {
                          handleToggleInstallment(row.installmentNo);
                        }
                      }}
                      className={`${
                        isChecked
                          ? 'bg-blue-50/70'
                          : isPaid
                          ? 'bg-slate-50/50 text-slate-400'
                          : selectionMode === 'Selective'
                          ? 'hover:bg-slate-50 cursor-pointer'
                          : ''
                      }`}
                    >
                      <td className="px-2.5 py-1.5 text-center" onClick={(e) => e.stopPropagation()}>
                        {selectionMode === 'Selective' ? (
                          <input
                            type="checkbox"
                            disabled={isPaid}
                            checked={isChecked}
                            onChange={() => handleToggleInstallment(row.installmentNo)}
                            className="w-4 h-4 accent-[#2563EB] cursor-pointer disabled:cursor-not-allowed"
                          />
                        ) : (
                          <span className="text-[10px] font-sans text-slate-400">
                            {isPaid ? '✓' : 'Auto'}
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 font-bold text-slate-800">#{row.installmentNo}</td>
                      <td className="px-2.5 py-1.5">{formatDateDisplay(row.dueDate)}</td>
                      <td className="px-2.5 py-1.5 text-right">{formatINR(row.principalDue)}</td>
                      <td className="px-2.5 py-1.5 text-right">{formatINR(row.interestDue)}</td>
                      <td className="px-2.5 py-1.5 text-right text-rose-600">
                        {isDailyLoan ? '₹0' : formatINR(row.autoPen)}
                      </td>
                      <td className="px-2.5 py-1.5 text-right text-emerald-700">{formatINR(row.paidAmount)}</td>
                      <td className="px-2.5 py-1.5 text-right font-bold">{formatINR(row.balance)}</td>
                      <td className="px-2.5 py-1.5 font-sans">
                        <StatusIndicator status={row.displayStatus} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {selectionMode === 'Selective' && skippedEarlierNos.length > 0 && (
            <div
              className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
                isBlockedManagerOnly
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              {isBlockedManagerOnly ? (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              )}
              <div>
                <strong>Out-of-Order Payment Notice:</strong> Earlier unpaid Due(s){' '}
                <span className="font-mono-num font-bold">#{skippedEarlierNos.join(', #')}</span> will stay in
                Overdue Arrears with intact overdue days &amp; penalty accrual.
                {isBlockedManagerOnly && (
                  <span className="block mt-0.5 font-semibold text-rose-700">
                    Blocked: Company policy requires a Manager or SuperAdmin to skip earlier dues.
                  </span>
                )}
                {willRouteToApprovals && (
                  <span className="block mt-0.5 font-semibold text-amber-800">
                    Governance Guard: Submitting will route to Top-Bar Approvals Hub for checker approval.
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        <div>
          <label className="block font-medium text-slate-700 mb-1.5">Payment Option</label>
          <div className={`grid gap-2 ${isDailyLoan ? 'grid-cols-2' : 'grid-cols-3'}`}>
            {[
              { id: 'Full', label: 'Full Due' },
              { id: 'Partial', label: 'Partial Pay' },
              ...(!isDailyLoan ? [{ id: 'InterestOnly', label: 'Interest Only (Due Deferred)' }] : []),
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => handlePayOptionChange(opt.id)}
                className={`py-2 px-2.5 text-xs sm:text-[13px] rounded-lg border font-semibold cursor-pointer ${
                  collectForm.payOption === opt.id
                    ? 'bg-blue-50 border-[#2563EB] text-[#2563EB]'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          {collectForm.deferredPrincipal && (
            <div className="mt-2 p-2.5 bg-indigo-50 border border-indigo-200 rounded-lg text-xs text-indigo-900 font-medium">
              <strong>Due Deferred Mode:</strong> Records interest receipt only, preserves principal installment pending with an audit flag, and logs a 7-day PTP follow-up automatically.
            </div>
          )}
        </div>

        {/* Pending Due / Auto-Calculated Penalty / Total Payable Summary Card */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
          <div className="grid grid-cols-3 gap-2 font-mono-num text-center">
            <div className="bg-white border border-slate-200/80 rounded-lg p-2">
              <div className="text-[11px] font-sans text-slate-500">
                {selectionMode === 'Selective' ? `Selected (${selectedNos.length} Dues)` : 'Pending Due'}
              </div>
              <div className="text-sm font-bold text-slate-900">{formatINR(collectForm.dueAmount)}</div>
            </div>
            <div className="bg-white border border-slate-200/80 rounded-lg p-2">
              <div className="text-[11px] font-sans text-slate-500">Auto Penalty</div>
              <div className={`text-sm font-bold ${isDailyLoan ? 'text-slate-400' : 'text-rose-600'}`}>
                {isDailyLoan ? '₹0 (Daily)' : formatINR(collectForm.autoPenalty)}
              </div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2">
              <div className="text-[11px] font-sans text-emerald-700 font-semibold">Total Payable</div>
              <div className="text-sm font-extrabold text-emerald-700">
                {formatINR(
                  Number(collectForm.paidAmount || 0) +
                    (isDailyLoan ? 0 : Number(collectForm.penaltyAmount || 0)) +
                    (collectForm.deferredPrincipal ? 0 : Number(collectForm.principalReduction || 0))
                )}
              </div>
            </div>
          </div>

          {!isDailyLoan && collectForm.autoPenalty > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80 text-xs">
              <span className="text-slate-600">
                Overdue penalty auto-calculated per {selectedLoanObj?.loanType} scheme rule.
              </span>
              {canOverridePenalty ? (
                <label className="inline-flex items-center gap-1.5 font-semibold text-amber-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(collectForm.penaltyWaived)}
                    onChange={(e) => handleTogglePenaltyWaiver(e.target.checked)}
                    className="w-4 h-4 accent-amber-600"
                  />
                  <span>Waive / Override Penalty</span>
                </label>
              ) : (
                <span className="text-slate-500 font-medium">Waiver requires Manager / SuperAdmin</span>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Due Amount (₹)</label>
            <input
              type="number"
              readOnly
              value={collectForm.dueAmount}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 font-mono-num"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Paid Amount (₹) *</label>
            <input
              type="number"
              min={0}
              required
              value={collectForm.paidAmount}
              onChange={(e) => {
                const val = Number(e.target.value) || 0;
                setCollectForm((p) => ({
                  ...p,
                  paidAmount: val,
                  cashAmount: val + (isDailyLoan ? 0 : Number(p.penaltyAmount || 0)),
                }));
              }}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num font-bold"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Late Fee / Penalty (₹)</label>
            {isDailyLoan ? (
              <div className="px-3 py-2 border border-slate-200 rounded-lg bg-slate-100 font-mono-num text-xs text-slate-500 font-semibold">
                ₹0 (Disabled on Daily)
              </div>
            ) : (
              <input
                type="number"
                min={0}
                readOnly={!canOverridePenalty || Boolean(collectForm.penaltyWaived)}
                value={collectForm.penaltyAmount}
                onChange={(e) => {
                  if (!canOverridePenalty) return;
                  const pen = Math.max(0, Number(e.target.value) || 0);
                  setCollectForm((p) => ({
                    ...p,
                    penaltyAmount: pen,
                    penaltyWaived: pen < p.autoPenalty,
                    cashAmount: Number(p.paidAmount || 0) + pen,
                  }));
                }}
                className={`w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num text-rose-600 ${
                  !canOverridePenalty || collectForm.penaltyWaived ? 'bg-slate-50 cursor-not-allowed' : 'bg-white'
                }`}
              />
            )}
          </div>
        </div>

        {selectedLoanObj?.loanType === LOAN_TYPES.MONTHLY_INT && !collectForm.deferredPrincipal && (
          <div className="bg-blue-50/70 border border-blue-200 rounded-lg p-3">
            <label className="block text-xs font-semibold text-slate-800 mb-1">
              Optional Principal Part-Payment (₹) — Recalculates future monthly interest
            </label>
            <input
              type="number"
              min={0}
              max={getLoanMetrics(selectedLoanObj).outstandingPrincipal}
              value={collectForm.principalReduction}
              onChange={(e) =>
                setCollectForm({ ...collectForm, principalReduction: Number(e.target.value) || 0 })
              }
              className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg font-mono-num"
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Payment Mode</label>
            <select
              value={collectForm.paymentMode}
              onChange={(e) => setCollectForm({ ...collectForm, paymentMode: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
            >
              <option value="Cash">Cash</option>
              <option value="UPI">UPI / GPay / PhonePe</option>
              <option value="Bank">Bank Transfer</option>
              <option value="Credit">Credit Adjustment</option>
              <option value="Split">Split (Cash + Bank/UPI)</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Total Received</label>
            <div className="px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg font-mono-num font-bold text-emerald-700">
              {formatINR(
                Number(collectForm.paidAmount || 0) +
                  (isDailyLoan ? 0 : Number(collectForm.penaltyAmount || 0)) +
                  (collectForm.deferredPrincipal ? 0 : Number(collectForm.principalReduction || 0))
              )}
            </div>
          </div>
        </div>

        {collectForm.paymentMode === 'Split' && (
          <div className="grid grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-lg p-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Cash Component (₹)</label>
              <input
                type="number"
                min={0}
                value={collectForm.cashAmount}
                onChange={(e) => setCollectForm({ ...collectForm, cashAmount: Number(e.target.value) })}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-white font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Bank / UPI Component (₹)</label>
              <input
                type="number"
                min={0}
                value={collectForm.bankAmount}
                onChange={(e) => setCollectForm({ ...collectForm, bankAmount: Number(e.target.value) })}
                className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-white font-mono-num"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="block font-medium text-slate-700 mb-1">Remarks</label>
            <input
              type="text"
              value={collectForm.remarks}
              onChange={(e) => setCollectForm({ ...collectForm, remarks: e.target.value })}
              placeholder="Optional collector note..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <button
              type="button"
              disabled={capturingGps}
              onClick={async () => {
                setCapturingGps(true);
                const snap = await captureBrowserLocationSnapshot({ timeoutMs: 5000 });
                setCapturingGps(false);
                if (snap.ok) {
                  setCollectForm((p) => ({ ...p, gpsLat: snap.lat, gpsLng: snap.lng }));
                }
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>
                {capturingGps
                  ? 'Locating...'
                  : collectForm.gpsLat
                  ? `${collectForm.gpsLat}, ${collectForm.gpsLng}`
                  : 'Tag Receipt GPS'}
              </span>
            </button>
          </div>
        </div>

        {formError && (
          <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg font-medium">
            {formError}
          </div>
        )}
      </form>
    </Modal>
  );
}
