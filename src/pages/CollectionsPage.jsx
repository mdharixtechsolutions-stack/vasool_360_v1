import React, { useEffect, useMemo, useState } from 'react';
import { IndianRupee, Printer, MessageCircle, CheckCircle2, Ban, HandCoins, ClipboardCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { ActionMenu, ActiveFilterBanner, EmptyState, Modal, PageHeader, StatusIndicator } from '../components/CommonUI.jsx';
import { TableToolbar } from '../components/TableToolbar.jsx';
import { ReceiptPrintModal } from '../components/ReceiptPrintModal.jsx';
import { CollectPaymentModal } from '../components/CollectPaymentModal.jsx';
import {
  buildDueReminderMessage,
  buildWhatsAppMiniPassbook,
  buildWhatsAppUrl,
  exportToCSV,
  formatDateDisplay,
  formatINR,
  getTodayISO,
} from '../utils/formatters.js';
import {
  getLoanMetrics,
  normalizeLoanTypeFilter,
} from '../utils/loanCalculator.js';

export function CollectionsPage({ preselectedLoanId, onClearPreselected, onOpenApprovals }) {
  const {
    state,
    authUser,
    enabledLoanTypes,
    isLoanTypeEnabled,
    submitLineHandoverBatch,
    voidReceipt,
    isOnline,
    navFilter,
    clearNavFilter,
    t,
  } = useApp();
  const [selectedDate, setSelectedDate] = useState(getTodayISO());
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [lineFilter, setLineFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [viewMode, setViewMode] = useState('demand'); // 'demand' | 'history'

  useEffect(() => {
    if (navFilter?.nonce > 0) {
      const todayIso = getTodayISO();
      setTypeFilter(normalizeLoanTypeFilter(navFilter.loanType) || 'ALL');
      setBranchFilter(navFilter.branchId || 'ALL');
      setLineFilter('ALL');
      if (navFilter.datePreset === 'Today') {
        setSelectedDate(todayIso);
        setFromDate(todayIso);
        setToDate(todayIso);
        setViewMode('demand');
      } else {
        setFromDate('');
        setToDate('');
      }
    }
  }, [navFilter]);

  useEffect(() => {
    if (typeFilter !== 'ALL' && !enabledLoanTypes.includes(typeFilter)) {
      setTypeFilter('ALL');
    }
  }, [enabledLoanTypes, typeFilter]);

  const [collectModalOpen, setCollectModalOpen] = useState(false);
  const [collectLoanId, setCollectLoanId] = useState('');
  const [activeReceipt, setActiveReceipt] = useState(null);

  // Day-End Cash Handover Modal State
  const [handoverOpen, setHandoverOpen] = useState(false);
  const [handoverForm, setHandoverForm] = useState({
    date: getTodayISO(),
    branchId: state.branches[0]?.id || 'BR-01',
    lineId: state.lines[0]?.id || 'LN-01',
    staffId: authUser?.staffId || state.staff[0]?.id || 'STF-001',
    fuelExpense: 150,
    teaExpense: 50,
    actualCashHandedOver: 0,
    remarks: '',
  });

  // Void Receipt Modal State
  const [voidTarget, setVoidTarget] = useState(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidPin, setVoidPin] = useState('');

  const openCollectForLoan = (loanId) => {
    setCollectLoanId(loanId);
    setCollectModalOpen(true);
  };

  useEffect(() => {
    if (preselectedLoanId) {
      openCollectForLoan(preselectedLoanId);
      if (onClearPreselected) onClearPreselected();
    }
  }, [preselectedLoanId]);

  const demandRows = useMemo(() => {
    const custMap = new Map((state.customers || []).map((c) => [c.id, c]));
    return (state.loans || [])
      .filter((l) => l.status !== 'Closed' && isLoanTypeEnabled(l.loanType))
      .filter((l) => {
        if (branchFilter !== 'ALL' && l.branchId !== branchFilter) return false;
        if (lineFilter !== 'ALL' && l.lineId !== lineFilter) return false;
        if (typeFilter !== 'ALL' && l.loanType !== typeFilter) return false;
        const q = search.toLowerCase();
        const cName = custMap.get(l.customerId)?.name?.toLowerCase() || '';
        return l.id.toLowerCase().includes(q) || cName.includes(q);
      })
      .map((l) => {
        const cust = custMap.get(l.customerId);
        const metrics = getLoanMetrics(l, selectedDate);
        const dueForDate = (l.schedule || [])
          .filter((s) => s.dueDate === selectedDate)
          .reduce((acc, s) => acc + Math.max(0, Number(s.dueAmount) - Number(s.paidAmount || 0)), 0);
        return {
          loan: l,
          customer: cust,
          metrics,
          dueForDate,
        };
      })
      .sort((a, b) => (b.dueForDate > 0 ? 1 : 0) - (a.dueForDate > 0 ? 1 : 0) || b.metrics.overdueAmount - a.metrics.overdueAmount);
  }, [state.loans, state.customers, branchFilter, lineFilter, typeFilter, search, selectedDate, isLoanTypeEnabled]);

  const filteredReceipts = useMemo(() => {
    const custMap = new Map((state.customers || []).map((c) => [c.id, c]));
    const loanMap = new Map((state.loans || []).map((l) => [l.id, l]));
    return (state.collections || []).filter((c) => {
      if (branchFilter !== 'ALL' && c.branchId !== branchFilter) return false;
      if (lineFilter !== 'ALL' && c.lineId !== lineFilter) return false;
      if (typeFilter !== 'ALL') {
        const ln = loanMap.get(c.loanId);
        if (!ln || ln.loanType !== typeFilter) return false;
      }
      if (fromDate && c.date < fromDate) return false;
      if (toDate && c.date > toDate) return false;
      const q = search.toLowerCase();
      const cName = custMap.get(c.customerId)?.name?.toLowerCase() || '';
      return c.id.toLowerCase().includes(q) || c.loanId.toLowerCase().includes(q) || cName.includes(q);
    });
  }, [state.collections, state.customers, state.loans, branchFilter, lineFilter, typeFilter, fromDate, toDate, search]);


  // Auto-compute Day-End Handover Summary for selected Date/Line
  const handoverStats = useMemo(() => {
    const matching = (state.collections || []).filter(
      (c) =>
        !c.isVoided &&
        c.lineId === handoverForm.lineId &&
        c.date === handoverForm.date
    );
    const cashCollected = matching.reduce((s, c) => s + Number(c.cashAmount || 0), 0);
    const bankUpiCollected = matching.reduce((s, c) => s + Number(c.bankAmount || 0), 0);
    const totalExp = Number(handoverForm.fuelExpense || 0) + Number(handoverForm.teaExpense || 0);
    const expectedCash = Math.max(0, cashCollected - totalExp);
    const varianceAmount = Number(handoverForm.actualCashHandedOver || 0) - expectedCash;
    return {
      receiptCount: matching.length,
      cashCollected,
      bankUpiCollected,
      totalExp,
      expectedCash,
      varianceAmount,
    };
  }, [state.collections, handoverForm]);

  const openHandoverModal = () => {
    const defaultLine = lineFilter !== 'ALL' ? lineFilter : state.lines[0]?.id || 'LN-01';
    const lineObj = state.lines.find((l) => l.id === defaultLine);
    const matching = (state.collections || []).filter(
      (c) => !c.isVoided && c.lineId === defaultLine && c.date === selectedDate
    );
    const cashSum = matching.reduce((s, c) => s + Number(c.cashAmount || 0), 0);
    const fuel = 150;
    const tea = 50;
    setHandoverForm({
      date: selectedDate,
      branchId: lineObj?.branchId || state.branches[0]?.id || 'BR-01',
      lineId: defaultLine,
      staffId: lineObj?.staffId || authUser?.staffId || state.staff[0]?.id || 'STF-001',
      fuelExpense: fuel,
      teaExpense: tea,
      actualCashHandedOver: Math.max(0, cashSum - fuel - tea),
      remarks: '',
    });
    setHandoverOpen(true);
  };

  const handleSubmitHandover = (e) => {
    e.preventDefault();
    submitLineHandoverBatch({
      date: handoverForm.date,
      branchId: handoverForm.branchId,
      lineId: handoverForm.lineId,
      staffId: handoverForm.staffId,
      receiptCount: handoverStats.receiptCount,
      cashCollected: handoverStats.cashCollected,
      bankUpiCollected: handoverStats.bankUpiCollected,
      fuelExpense: Number(handoverForm.fuelExpense || 0),
      teaExpense: Number(handoverForm.teaExpense || 0),
      actualCashHandedOver: Number(handoverForm.actualCashHandedOver || 0),
      varianceAmount: handoverStats.varianceAmount,
      remarks: handoverForm.remarks,
    });
    setHandoverOpen(false);
  };

  return (
    <div>
      <PageHeader
        title={t('quickCollections')}
        subtitle={
          isOnline
            ? 'Field demand sheet, split payments, thermal receipts & Day-End cash handover'
            : 'OFFLINE MODE ACTIVE — Receipts are safely queued in IndexedDB until synced'
        }
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search loan ID, receipt, or customer..."
        primaryActionLabel={t('quickCollections')}
        onPrimaryAction={() => {
          const firstActive = state.loans.find((l) => l.status !== 'Closed' && isLoanTypeEnabled(l.loanType));
          if (firstActive) openCollectForLoan(firstActive.id);
        }}
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openHandoverModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer"
            >
              <HandCoins className="w-4 h-4" />
              <span>Day-End Cash Handover</span>
            </button>
            {onOpenApprovals && (
              <button
                type="button"
                onClick={onOpenApprovals}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-semibold text-slate-700 bg-white/85 hover:bg-white border border-slate-200 rounded-lg cursor-pointer"
              >
                <ClipboardCheck className="w-4 h-4 text-[#2563EB]" />
                <span>Approvals Hub</span>
              </button>
            )}
            <div className="flex items-center gap-1 p-1 bg-white/85 border border-slate-200 rounded-lg">
              <button
                type="button"
                onClick={() => setViewMode('demand')}
                className={`px-3 py-1.5 text-[13px] font-semibold rounded-md cursor-pointer ${
                  viewMode === 'demand' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Demand Sheet
              </button>
              <button
                type="button"
                onClick={() => setViewMode('history')}
                className={`px-3 py-1.5 text-[13px] font-semibold rounded-md cursor-pointer ${
                  viewMode === 'history' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Receipts ({filteredReceipts.length})
              </button>
            </div>
          </div>
        }
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-2 text-[13.5px] font-mono-num bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            />
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-3 py-2 text-[13.5px] font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="ALL">All Branches</option>
              {state.branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <select
              value={lineFilter}
              onChange={(e) => setLineFilter(e.target.value)}
              className="px-3 py-2 text-[13.5px] font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="ALL">All Lines</option>
              {state.lines.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 text-[13.5px] font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="ALL">All Enabled Types</option>
              {enabledLoanTypes.map((lt) => (
                <option key={lt} value={lt}>{lt}</option>
              ))}
            </select>
          </div>
        }
      />

      <ActiveFilterBanner
        items={[
          typeFilter !== 'ALL' ? typeFilter : null,
          branchFilter !== 'ALL' ? state.branches.find((b) => b.id === branchFilter)?.name || branchFilter : null,
          lineFilter !== 'ALL' ? state.lines.find((l) => l.id === lineFilter)?.name || lineFilter : null,
          fromDate && toDate && fromDate === toDate ? `Date: ${formatDateDisplay(fromDate)}` : null,
        ]}
        onClear={() => {
          setTypeFilter('ALL');
          setBranchFilter('ALL');
          setLineFilter('ALL');
          setFromDate('');
          setToDate('');
          clearNavFilter();
        }}
      />

      {viewMode === 'demand' ? (
        <div className="glass-panel rounded-xl overflow-hidden">
          {demandRows.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No active demand items match filter"
              description="Adjust your branch, line, or loan type filter to inspect active schedules."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="text-left px-4 py-3">Loan ID</th>
                    <th className="text-left px-4 py-3">Customer</th>
                    <th className="text-left px-4 py-3">Line / Type</th>
                    <th className="text-right px-4 py-3">Installment</th>
                    <th className="text-right px-4 py-3">Today Due</th>
                    <th className="text-right px-4 py-3">Overdue</th>
                    <th className="text-right px-4 py-3">Total Bal</th>
                    <th className="text-right px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {demandRows.map(({ loan, customer, metrics, dueForDate }) => {
                    const line = state.lines.find((l) => l.id === loan.lineId);
                    return (
                      <tr key={loan.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono-num font-bold text-[#2563EB]">{loan.id}</td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{customer?.name || loan.customerId}</div>
                          <div className="text-xs text-slate-500 font-mono-num">{customer?.mobile}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-800">{loan.loanType}</div>
                          <div className="text-xs text-slate-500">{line?.name || loan.lineId}</div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-slate-700">
                          {formatINR(loan.installmentAmount)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-semibold text-amber-700">
                          {formatINR(dueForDate)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-bold text-rose-600">
                          {formatINR(metrics.overdueAmount)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-semibold text-slate-900">
                          {formatINR(metrics.totalOutstanding)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const sched = loan.schedule || [];
                                const paidCnt = sched.filter((s) => s.status === 'Paid').length;
                                const msg = buildDueReminderMessage({
                                  lang: state.settings?.language || 'en',
                                  companyName: state.settings?.company?.name || 'Vasool360',
                                  customerName: customer?.name,
                                  loanId: loan.id,
                                  loanType: loan.loanType,
                                  dueAmount: metrics.overdueAmount || dueForDate || loan.installmentAmount,
                                  overdueDays: metrics.maxOverdueDays,
                                  paidCount: paidCnt,
                                  totalCount: sched.length,
                                });
                                window.open(buildWhatsAppUrl(customer?.mobile || '', msg), '_blank', 'noopener,noreferrer');
                              }}
                              title="Send WhatsApp Reminder"
                              className="p-2 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openCollectForLoan(loan.id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                            >
                              <IndianRupee className="w-3.5 h-3.5" />
                              <span>Collect</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <>
          <TableToolbar
            fromDate={fromDate}
            toDate={toDate}
            onDateChange={(f, tVal) => {
              setFromDate(f);
              setToDate(tVal);
            }}
            onExportCSV={() => {
              exportToCSV(
                `vasool360-receipts-${getTodayISO()}.csv`,
                ['Receipt No', 'Date', 'Loan ID', 'Customer', 'Dues Paid', 'Mode', 'Cash', 'Bank/UPI', 'Paid', 'Penalty', 'GPS', 'Status'],
                filteredReceipts.map((r) => {
                  const cust = state.customers.find((c) => c.id === r.customerId);
                  return [
                    r.id,
                    r.date,
                    r.loanId,
                    cust?.name || r.customerId,
                    Array.isArray(r.installmentIdsPaid) && r.installmentIdsPaid.length > 0
                      ? r.installmentIdsPaid.map((n) => `#${n}`).join(', ')
                      : '',
                    r.paymentMode,
                    r.cashAmount || 0,
                    r.bankAmount || 0,
                    r.paidAmount || 0,
                    r.penaltyAmount || 0,
                    r.gpsLat && r.gpsLng ? `${r.gpsLat},${r.gpsLng}` : '',
                    r.isVoided ? 'Voided' : 'Paid',
                  ];
                })
              );
            }}
          />
          <div className="glass-panel rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-600">
                  <th className="text-left px-4 py-3">Receipt No</th>
                  <th className="text-left px-4 py-3">Date</th>
                  <th className="text-left px-4 py-3">Loan ID</th>
                  <th className="text-left px-4 py-3">Customer</th>
                  <th className="text-left px-4 py-3">Status &amp; Dues</th>
                  <th className="text-right px-4 py-3">Paid</th>
                  <th className="text-right px-4 py-3">Penalty</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredReceipts.map((r) => {
                  const cust = state.customers.find((c) => c.id === r.customerId);
                  return (
                    <tr key={r.id} className={`hover:bg-slate-50/70 ${r.isVoided ? 'opacity-65 bg-rose-50/30' : ''}`}>
                      <td className="px-4 py-3 font-mono-num font-bold text-[#2563EB]">
                        <div>{r.id}</div>
                        {Number(r.reprintCount || 0) > 0 && (
                          <div className="text-[11px] font-semibold text-amber-700">
                            Reprint ×{r.reprintCount}
                          </div>
                        )}
                        {r.gpsLat && r.gpsLng && (
                          <div className="text-[10.5px] font-normal text-slate-400">
                            GPS {r.gpsLat}, {r.gpsLng}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{formatDateDisplay(r.date)}</td>
                      <td className="px-4 py-3 font-mono-num text-slate-800">{r.loanId}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{cust?.name || r.customerId}</td>
                      <td className="px-4 py-3">
                        <StatusIndicator status={r.isVoided ? 'Voided' : 'Paid'} />
                        <span className="ml-1.5 text-slate-500">({r.paymentMode})</span>
                        {Array.isArray(r.installmentIdsPaid) && r.installmentIdsPaid.length > 0 && (
                          <div className="text-[11px] font-mono-num font-semibold text-[#2563EB] mt-0.5">
                            Dues: #{r.installmentIdsPaid.join(', #')}
                            {Array.isArray(r.skippedInstallmentIds) && r.skippedInstallmentIds.length > 0 && (
                              <span className="ml-1.5 text-amber-700">
                                (Skipped #{r.skippedInstallmentIds.join(', #')})
                              </span>
                            )}
                          </div>
                        )}
                        {r.deferredPrincipal && (
                          <div className="text-[11px] font-semibold text-indigo-700 mt-0.5">
                            Interest Only · Due Deferred
                          </div>
                        )}
                        {r.penaltyWaived && (
                          <div className="text-[11px] font-semibold text-amber-700 mt-0.5">
                            Penalty Waived ({formatINR(r.originalPenalty || 0)})
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-bold text-emerald-700">
                        {formatINR(r.paidAmount)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-rose-600">
                        {formatINR(r.penaltyAmount)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <ActionMenu
                          items={[
                            {
                              label: 'Print Thermal Receipt',
                              icon: Printer,
                              onClick: () => setActiveReceipt(r),
                            },
                            {
                              label: 'WhatsApp Receipt Share',
                              icon: MessageCircle,
                              onClick: () => {
                                const msg = `Receipt ${r.id} for Loan ${r.loanId}: Paid ${formatINR(Number(r.paidAmount) + Number(r.penaltyAmount || 0))} on ${formatDateDisplay(r.date)} via ${r.paymentMode}.${r.deferredPrincipal ? ' (Interest Only — Principal Due Deferred)' : ''} Thank you!`;
                                window.open(buildWhatsAppUrl(cust?.mobile || '', msg), '_blank', 'noopener,noreferrer');
                              },
                            },
                            {
                              label: 'WhatsApp Mini Passbook',
                              icon: MessageCircle,
                              onClick: () => {
                                const ln = state.loans.find((x) => x.id === r.loanId);
                                if (!ln) return;
                                const m = getLoanMetrics(ln);
                                const paidCnt = (ln.schedule || []).filter((s) => s.status === 'Paid').length;
                                const nextUnpaid = (ln.schedule || []).find((s) => s.status !== 'Paid');
                                const msg = buildWhatsAppMiniPassbook({
                                  companyName: state.settings?.company?.name || 'Vasool360',
                                  customerName: cust?.name,
                                  customerId: cust?.id || ln.customerId,
                                  loanId: ln.id,
                                  loanType: ln.loanType,
                                  totalPaid: m.totalPaid,
                                  outstanding: m.totalOutstanding,
                                  paidCount: paidCnt,
                                  totalCount: (ln.schedule || []).length,
                                  lastReceipt: r,
                                  nextDueDate: nextUnpaid?.dueDate || '',
                                });
                                window.open(buildWhatsAppUrl(cust?.mobile || '', msg), '_blank', 'noopener,noreferrer');
                              },
                            },
                            ...(!r.isVoided
                              ? [
                                  {
                                    label: 'Void / Cancel Receipt',
                                    icon: Ban,
                                    danger: true,
                                    onClick: () => {
                                      setVoidTarget(r);
                                      setVoidReason('');
                                      setVoidPin('');
                                    },
                                  },
                                ]
                              : []),
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>
        </>
      )}

      <CollectPaymentModal
        open={collectModalOpen}
        loanId={collectLoanId}
        defaultDate={selectedDate}
        allowLoanSwitch
        onClose={() => setCollectModalOpen(false)}
        onSuccess={(rcp) => {
          if (rcp && !rcp.queuedOffline && !rcp.queued) {
            setActiveReceipt(rcp);
          }
        }}
      />

      {/* Agent Day-End Cash Handover & Settlement Modal */}
      <Modal
        open={handoverOpen}
        onClose={() => setHandoverOpen(false)}
        title="Agent Day-End Cash Handover & Settlement"
        subtitle="Reconcile Cash vs Bank/UPI, Fuel/Tea expenses, and submit batch for Line-wise Collection Approval"
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setHandoverOpen(false)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="handover-form"
              className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              Submit for Line Approval
            </button>
          </>
        }
      >
        <form id="handover-form" onSubmit={handleSubmitHandover} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Settlement Date</label>
              <input
                type="date"
                value={handoverForm.date}
                onChange={(e) => setHandoverForm({ ...handoverForm, date: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Collection Line</label>
              <select
                value={handoverForm.lineId}
                onChange={(e) => {
                  const ln = state.lines.find((l) => l.id === e.target.value);
                  setHandoverForm({
                    ...handoverForm,
                    lineId: e.target.value,
                    branchId: ln?.branchId || handoverForm.branchId,
                    staffId: ln?.staffId || handoverForm.staffId,
                  });
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                {state.lines.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Field Agent</label>
              <select
                value={handoverForm.staffId}
                onChange={(e) => setHandoverForm({ ...handoverForm, staffId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                {state.staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Receipts Count</label>
              <div className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg font-mono-num font-bold">
                {handoverStats.receiptCount} receipt(s)
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3 font-mono-num">
            <div>
              <div className="text-xs font-sans text-slate-500">Cash Collected</div>
              <div className="text-base font-bold text-slate-900">{formatINR(handoverStats.cashCollected)}</div>
            </div>
            <div>
              <div className="text-xs font-sans text-slate-500">Bank / UPI Collected</div>
              <div className="text-base font-bold text-[#2563EB]">{formatINR(handoverStats.bankUpiCollected)}</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Fuel Exp (₹)</label>
              <input
                type="number"
                min={0}
                value={handoverForm.fuelExpense}
                onChange={(e) => setHandoverForm({ ...handoverForm, fuelExpense: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Tea / Misc (₹)</label>
              <input
                type="number"
                min={0}
                value={handoverForm.teaExpense}
                onChange={(e) => setHandoverForm({ ...handoverForm, teaExpense: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Cash Handed (₹)</label>
              <input
                type="number"
                min={0}
                value={handoverForm.actualCashHandedOver}
                onChange={(e) => setHandoverForm({ ...handoverForm, actualCashHandedOver: Number(e.target.value) || 0 })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num font-bold"
              />
            </div>
          </div>

          <div className="flex items-center justify-between bg-blue-50/70 border border-blue-200 rounded-xl px-4 py-2.5 text-xs">
            <span>
              Expected Net Cash: <strong className="font-mono-num">{formatINR(handoverStats.expectedCash)}</strong>
            </span>
            <span
              className={`font-mono-num font-extrabold ${
                handoverStats.varianceAmount === 0
                  ? 'text-emerald-700'
                  : handoverStats.varianceAmount < 0
                  ? 'text-rose-700'
                  : 'text-amber-700'
              }`}
            >
              Variance: {handoverStats.varianceAmount > 0 ? '+' : ''}
              {formatINR(handoverStats.varianceAmount)}
            </span>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Handover Remarks</label>
            <input
              type="text"
              value={handoverForm.remarks}
              onChange={(e) => setHandoverForm({ ...handoverForm, remarks: e.target.value })}
              placeholder="Denominations or variance note..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
        </form>
      </Modal>

      {/* Void Receipt Modal */}
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={voidTarget ? `Void Receipt — ${voidTarget.id}` : ''}
        subtitle="Posts a reversal entry in Accounts & Audit Log (or routes to Maker–Checker Approvals)"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setVoidTarget(null)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="void-receipt-form"
              className="px-4 py-2 text-[13.5px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
            >
              {authUser?.role === 'SuperAdmin' ? 'Confirm Void' : 'Submit Void Request'}
            </button>
          </>
        }
      >
        <form
          id="void-receipt-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!voidTarget || !voidReason.trim()) return;
            voidReceipt({
              receiptId: voidTarget.id,
              reason: voidReason.trim(),
              managerPin: voidPin.trim(),
            });
            setVoidTarget(null);
          }}
          className="space-y-3"
        >
          <div>
            <label className="block font-medium text-slate-700 mb-1">Reason for Voiding *</label>
            <input
              type="text"
              required
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="e.g. Wrong loan ID selected or bounced UPI"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          {authUser?.role !== 'SuperAdmin' && (
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Manager PIN (leave blank to route to Approvals Hub)
              </label>
              <input
                type="password"
                value={voidPin}
                onChange={(e) => setVoidPin(e.target.value)}
                placeholder="Default PIN: 9999"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
          )}
        </form>
      </Modal>

      <ReceiptPrintModal receipt={activeReceipt} onClose={() => setActiveReceipt(null)} />
    </div>
  );
}
