import React, { useEffect, useMemo, useState } from 'react';
import { Phone, MessageCircle, IndianRupee, Clock, CalendarClock, Scale, Send } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { ActiveFilterBanner, EmptyState, Modal, PageHeader, StatusIndicator } from '../components/CommonUI.jsx';
import { TableToolbar } from '../components/TableToolbar.jsx';
import { PromissoryNoticeModal } from '../components/PromissoryNoticeModal.jsx';
import {
  addDaysISO,
  buildDueReminderMessage,
  buildScheduledReminderMessage,
  buildWhatsAppMiniPassbook,
  buildWhatsAppUrl,
  exportToCSV,
  formatDateDisplay,
  formatINR,
  getTodayISO,
} from '../utils/formatters.js';
import { getLoanMetrics, normalizeLoanTypeFilter } from '../utils/loanCalculator.js';

export function PendingListPage({ onQuickCollect }) {
  const { state, enabledLoanTypes, isLoanTypeEnabled, addLoanPTP, navFilter, clearNavFilter, t } = useApp();
  const [tab, setTab] = useState('today'); // 'today' | 'overdue' | 'critical' | 'reminders'
  const [reminderBucket, setReminderBucket] = useState('Due Today'); // 'Due Tomorrow' | 'Due Today' | 'Overdue' | 'PTP Follow-Up'
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [lineFilter, setLineFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [minDaysOverdue, setMinDaysOverdue] = useState(0);

  useEffect(() => {
    if (navFilter?.nonce > 0) {
      setTypeFilter(normalizeLoanTypeFilter(navFilter.loanType) || 'ALL');
      setBranchFilter(navFilter.branchId || 'ALL');
      setLineFilter('ALL');
      setStaffFilter('ALL');
      setMinDaysOverdue(0);
      if (navFilter.pendingTab === 'Today Pending') {
        setTab('today');
      } else if (navFilter.pendingTab === 'Overdue') {
        setTab('overdue');
      }
    }
  }, [navFilter]);

  const [ptpLoan, setPtpLoan] = useState(null);
  const [ptpForm, setPtpForm] = useState({ date: getTodayISO(), note: '', nextReminderDate: getTodayISO() });
  const [legalLoan, setLegalLoan] = useState(null);

  const today = getTodayISO();
  const tomorrow = addDaysISO(today, 1);

  useEffect(() => {
    if (typeFilter !== 'ALL' && !isLoanTypeEnabled(typeFilter)) {
      setTypeFilter('ALL');
    }
  }, [typeFilter, isLoanTypeEnabled]);

  const rows = useMemo(() => {
    const custMap = new Map((state.customers || []).map((c) => [c.id, c]));
    return (state.loans || [])
      .filter((l) => l.status !== 'Closed' && isLoanTypeEnabled(l.loanType))
      .map((l) => {
        const cust = custMap.get(l.customerId);
        const m = getLoanMetrics(l, today);
        return {
          loan: l,
          customer: cust,
          metrics: m,
        };
      })
      .filter(({ loan, customer, metrics }) => {
        if (branchFilter !== 'ALL' && loan.branchId !== branchFilter) return false;
        if (lineFilter !== 'ALL' && loan.lineId !== lineFilter) return false;
        if (typeFilter !== 'ALL' && loan.loanType !== typeFilter) return false;
        if (staffFilter !== 'ALL' && loan.staffId !== staffFilter) return false;

        if (tab === 'today' && metrics.todayDue <= 0) return false;
        if (tab === 'overdue' && metrics.overdueAmount <= 0) return false;
        if (tab === 'critical' && (metrics.overdueAmount <= 0 || metrics.maxOverdueDays < 10)) {
          return false;
        }
        if (tab === 'reminders') {
          const tomorrowDue = (loan.schedule || []).some(
            (s) => s.dueDate === tomorrow && Number(s.dueAmount) > Number(s.paidAmount || 0)
          );
          const hasPtpTodayOrPast = (loan.ptpLogs || []).some((p) => p.nextReminderDate >= today);
          if (reminderBucket === 'Due Tomorrow' && !tomorrowDue) return false;
          if (reminderBucket === 'Due Today' && metrics.todayDue <= 0) return false;
          if (reminderBucket === 'Overdue' && metrics.overdueAmount <= 0) return false;
          if (reminderBucket === 'PTP Follow-Up' && !hasPtpTodayOrPast) return false;
        }

        if (minDaysOverdue > 0 && metrics.maxOverdueDays < Number(minDaysOverdue)) return false;

        const q = search.toLowerCase();
        return (
          loan.id.toLowerCase().includes(q) ||
          (customer?.name || '').toLowerCase().includes(q) ||
          (customer?.mobile || '').includes(q)
        );
      })
      .sort((a, b) => b.metrics.maxOverdueDays - a.metrics.maxOverdueDays);
  }, [
    state.loans,
    state.customers,
    isLoanTypeEnabled,
    tab,
    reminderBucket,
    branchFilter,
    lineFilter,
    typeFilter,
    staffFilter,
    minDaysOverdue,
    search,
    today,
    tomorrow,
  ]);

  const sendReminder = (customer, loan, metrics) => {
    const amt = metrics.overdueAmount > 0 ? metrics.overdueAmount : metrics.todayDue;
    const msg = buildDueReminderMessage({
      lang: state.settings?.language || 'en',
      companyName: state.settings?.company?.name || 'Vasool360',
      customerName: customer?.name,
      loanId: loan.id,
      loanType: loan.loanType,
      dueAmount: amt,
      overdueDays: metrics.maxOverdueDays,
    });
    window.open(buildWhatsAppUrl(customer?.mobile || '', msg), '_blank', 'noopener,noreferrer');
  };

  const handleSavePTP = (e) => {
    e.preventDefault();
    if (!ptpLoan || !ptpForm.note.trim()) return;
    addLoanPTP(ptpLoan.id, ptpForm);
    setPtpLoan(null);
    setPtpForm({ date: getTodayISO(), note: '', nextReminderDate: getTodayISO() });
  };

  return (
    <div>
      <PageHeader
        title={t('pendingList')}
        subtitle="Track Today Pending, Overdue Arrears, Critical NPA, Promise-to-Pay (PTP) follow-ups & multi-language WhatsApp reminders"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search Loan ID, customer name, or mobile..."
        secondaryActions={
          <div className="flex flex-wrap items-center gap-1 p-1 bg-white/85 border border-slate-200 rounded-lg">
            {[
              { id: 'today', label: 'Today Pending' },
              { id: 'overdue', label: 'Overdue / Arrears' },
              { id: 'critical', label: 'Critical / NPA (10d+)' },
              { id: 'reminders', label: 'WhatsApp Reminder Queue' },
            ].map((tb) => (
              <button
                key={tb.id}
                type="button"
                onClick={() => setTab(tb.id)}
                className={`px-3 py-1.5 text-[13px] font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                  tab === tb.id ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tb.label}
              </button>
            ))}
          </div>
        }
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-3 py-2 text-[13.5px] bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="ALL">All Branches</option>
              {state.branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <select
              value={lineFilter}
              onChange={(e) => setLineFilter(e.target.value)}
              className="px-3 py-2 text-[13.5px] bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="ALL">All Lines</option>
              {state.lines.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 text-[13.5px] bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="ALL">All Loan Types</option>
              {enabledLoanTypes.map((lt) => (
                <option key={lt} value={lt}>{lt}</option>
              ))}
            </select>
            <select
              value={staffFilter}
              onChange={(e) => setStaffFilter(e.target.value)}
              className="px-3 py-2 text-[13.5px] bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="ALL">All Staff</option>
              {state.staff.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <select
              value={minDaysOverdue}
              onChange={(e) => setMinDaysOverdue(Number(e.target.value))}
              className="px-3 py-2 text-[13.5px] bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value={0}>Any Overdue Days</option>
              <option value={3}>3+ Days Overdue</option>
              <option value={7}>7+ Days Overdue</option>
              <option value={15}>15+ Days Overdue</option>
              <option value={30}>30+ Days Overdue</option>
            </select>
          </div>
        }
      />

      <ActiveFilterBanner
        items={[
          typeFilter !== 'ALL' ? typeFilter : null,
          tab === 'today' ? 'Today Pending' : tab === 'overdue' ? 'Overdue' : tab === 'critical' ? 'Critical (10d+)' : null,
          branchFilter !== 'ALL' ? state.branches.find((b) => b.id === branchFilter)?.name || branchFilter : null,
          lineFilter !== 'ALL' ? state.lines.find((l) => l.id === lineFilter)?.name || lineFilter : null,
        ]}
        onClear={() => {
          setTypeFilter('ALL');
          setBranchFilter('ALL');
          setLineFilter('ALL');
          setStaffFilter('ALL');
          setMinDaysOverdue(0);
          clearNavFilter();
        }}
      />

      {tab === 'reminders' && (
        <div className="glass-panel rounded-xl p-3.5 mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-600 uppercase">Queue Bucket:</span>
            {['Due Tomorrow', 'Due Today', 'Overdue', 'PTP Follow-Up'].map((bkt) => (
              <button
                key={bkt}
                type="button"
                onClick={() => setReminderBucket(bkt)}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                  reminderBucket === bkt
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {bkt}
              </button>
            ))}
          </div>
          <div className="text-xs text-slate-500">
            Language: <strong className="uppercase">{state.settings?.language || 'en'}</strong> · {rows.length} queued
          </div>
        </div>
      )}

      <TableToolbar
        showDateFilter={false}
        extraLeft={
          <div className="text-xs font-semibold text-slate-600">
            Showing <span className="font-mono-num text-[#2563EB] font-bold">{rows.length}</span> recovery account(s)
          </div>
        }
        onExportCSV={() =>
          exportToCSV(
            `vasool360-pending-${tab}-${today}.csv`,
            ['Loan ID', 'Customer', 'Mobile', 'Line', 'Loan Type', 'Today Due', 'Overdue Amount', 'Overdue Days', 'Total Balance'],
            rows.map(({ loan, customer, metrics }) => {
              const ln = state.lines.find((l) => l.id === loan.lineId);
              return [
                loan.id,
                customer?.name || loan.customerId,
                customer?.mobile || '',
                ln?.name || loan.lineId,
                loan.loanType,
                metrics.todayDue,
                metrics.overdueAmount,
                metrics.maxOverdueDays,
                metrics.totalOutstanding,
              ];
            })
          )
        }
      />

      <div className="glass-panel rounded-xl overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            icon={Clock}
            title="No pending or overdue accounts in this tab"
            description="Great work! No matching accounts require follow-up under the selected criteria."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="text-left px-4 py-3">Loan ID</th>
                  <th className="text-left px-4 py-3">Customer</th>
                  <th className="text-left px-4 py-3">Line / Latest PTP</th>
                  <th className="text-right px-4 py-3">Today Due</th>
                  <th className="text-right px-4 py-3">Overdue Amt</th>
                  <th className="text-left px-4 py-3">Severity</th>
                  <th className="text-right px-4 py-3">Follow-up Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(({ loan, customer, metrics }) => {
                  const line = state.lines.find((l) => l.id === loan.lineId);
                  const st = state.staff.find((s) => s.id === loan.staffId);
                  const latestPtp = (loan.ptpLogs || [])[0];
                  const statusLbl =
                    metrics.maxOverdueDays >= 10
                      ? 'Critical'
                      : metrics.overdueAmount > 0
                      ? 'Overdue'
                      : 'Pending';

                  return (
                    <tr key={loan.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono-num font-bold text-[#2563EB]">{loan.id}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <span>{customer?.name || loan.customerId}</span>
                          {customer?.isBlacklisted && (
                            <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded">
                              BLACKLISTED
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 font-mono-num">{customer?.mobile}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">{line?.name || loan.lineId}</div>
                        <div className="text-xs text-slate-500">{st?.name || '-'} · {loan.loanType}</div>
                        {latestPtp && (
                          <div className="mt-1 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-0.5 inline-block">
                            PTP ({formatDateDisplay(latestPtp.nextReminderDate)}): {latestPtp.note}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-semibold text-amber-700">
                        {formatINR(metrics.todayDue)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-bold text-rose-600">
                        {formatINR(metrics.overdueAmount)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusIndicator status={statusLbl} />
                        {metrics.maxOverdueDays > 0 && (
                          <div className="text-xs text-slate-500 mt-0.5 font-mono-num">
                            {metrics.maxOverdueDays}d · {metrics.overdueInstallments} inst
                          </div>
                        )}
                        {Array.isArray(metrics.skippedNos) && metrics.skippedNos.length > 0 && (
                          <div className="mt-1 inline-block px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10.5px] font-mono-num font-semibold">
                            Skipped Dues: #{metrics.skippedNos.join(', #')}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <a
                            href={`tel:${customer?.mobile || ''}`}
                            title="Call Borrower"
                            className="p-2 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg"
                          >
                            <Phone className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setPtpLoan(loan);
                              setPtpForm({ date: today, note: '', nextReminderDate: today });
                            }}
                            title="Log Promise to Pay (PTP)"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer"
                          >
                            <CalendarClock className="w-3.5 h-3.5" />
                            <span>PTP</span>
                          </button>
                          {metrics.overdueAmount > 0 && (
                            <button
                              type="button"
                              onClick={() => setLegalLoan(loan)}
                              title="Generate Legal Demand Notice"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
                            >
                              <Scale className="w-3.5 h-3.5" />
                              <span>Notice</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (tab === 'reminders') {
                                const msg = buildScheduledReminderMessage({
                                  lang: state.settings?.language || 'en',
                                  companyName: state.settings?.company?.name || 'Vasool360',
                                  customerName: customer?.name,
                                  loanId: loan.id,
                                  loanType: loan.loanType,
                                  dueAmount: metrics.overdueAmount || metrics.todayDue || loan.installmentAmount,
                                  dueDate: reminderBucket === 'Due Tomorrow' ? tomorrow : today,
                                  overdueDays: metrics.maxOverdueDays,
                                  bucket: reminderBucket,
                                });
                                window.open(buildWhatsAppUrl(customer?.mobile || '', msg), '_blank', 'noopener,noreferrer');
                              } else {
                                sendReminder(customer, loan, metrics);
                              }
                            }}
                            title="Send Multi-Language WhatsApp Reminder"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
                          >
                            {tab === 'reminders' ? <Send className="w-3.5 h-3.5" /> : <MessageCircle className="w-3.5 h-3.5" />}
                            <span>{tab === 'reminders' ? 'Send Queue' : 'Remind'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const paidCnt = (loan.schedule || []).filter((s) => s.status === 'Paid').length;
                              const lastReceipt = (state.collections || []).find((c) => c.loanId === loan.id && !c.isVoided) || null;
                              const nextPending = (loan.schedule || []).find(
                                (s) => Number(s.dueAmount || 0) > Number(s.paidAmount || 0)
                              );
                              const msg = buildWhatsAppMiniPassbook({
                                companyName: state.settings?.company?.name || 'Vasool360',
                                customerName: customer?.name,
                                customerId: customer?.id,
                                loanId: loan.id,
                                loanType: loan.loanType,
                                totalPaid: metrics.totalPaid,
                                outstanding: metrics.totalOutstanding,
                                paidCount: paidCnt,
                                totalCount: (loan.schedule || []).length,
                                lastReceipt,
                                nextDueDate: nextPending?.dueDate || '',
                              });
                              window.open(buildWhatsAppUrl(customer?.mobile || '', msg), '_blank', 'noopener,noreferrer');
                            }}
                            title="Send WhatsApp Mini Passbook"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>Passbook</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onQuickCollect(loan.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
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

      {/* PTP Follow-up Modal */}
      <Modal
        open={Boolean(ptpLoan)}
        onClose={() => setPtpLoan(null)}
        title={ptpLoan ? `Log PTP Follow-Up — ${ptpLoan.id}` : ''}
        subtitle="Record borrower Promise-to-Pay commitment and next reminder date"
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPtpLoan(null)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="pending-ptp-form"
              className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              Save Follow-Up
            </button>
          </>
        }
      >
        <form id="pending-ptp-form" onSubmit={handleSavePTP} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Follow-Up Date</label>
              <input
                type="date"
                value={ptpForm.date}
                onChange={(e) => setPtpForm({ ...ptpForm, date: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Next Promise / Reminder Date</label>
              <input
                type="date"
                value={ptpForm.nextReminderDate}
                onChange={(e) => setPtpForm({ ...ptpForm, nextReminderDate: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Follow-Up Note *</label>
            <textarea
              rows={3}
              required
              value={ptpForm.note}
              onChange={(e) => setPtpForm({ ...ptpForm, note: e.target.value })}
              placeholder="e.g. Borrower confirmed UPI payment after 5 PM..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
        </form>
      </Modal>
      <PromissoryNoticeModal
        loan={legalLoan}
        initialMode="legal"
        onClose={() => setLegalLoan(null)}
      />
    </div>
  );
}
