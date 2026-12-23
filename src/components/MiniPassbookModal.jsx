import React from 'react';
import { BookOpen, Calendar, MessageCircle, Printer } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { Modal, StatusIndicator } from './CommonUI.jsx';
import {
  buildWhatsAppMiniPassbook,
  buildWhatsAppUrl,
  formatDateDisplay,
  formatINR,
} from '../utils/formatters.js';
import { getLoanMetrics } from '../utils/loanCalculator.js';

/**
 * Customer-Safe Loan Mini Passbook Modal
 * Displays strictly borrower-safe account progress: Loan ID, dues ratio,
 * financial totals, next due date, and the last 5 active receipts — with zero
 * internal notes, zero PTP follow-ups, and zero risk/blacklist flags.
 */
export function MiniPassbookModal({ loan, onClose }) {
  const { state } = useApp();

  if (!loan) return null;

  const company = state.settings?.company || { name: 'Vasool360', address: '', phone: '' };
  const customer = (state.customers || []).find((c) => c.id === loan.customerId);
  const branch = (state.branches || []).find((b) => b.id === loan.branchId);
  const line = (state.lines || []).find((l) => l.id === loan.lineId);

  const metrics = getLoanMetrics(loan);
  const schedule = loan.schedule || [];
  const totalInst = schedule.length;
  const paidInst = schedule.filter((s) => s.status === 'Paid').length;
  const progressPct = totalInst > 0 ? Math.min(100, Math.round((paidInst / totalInst) * 100)) : 0;

  const nextPending = schedule.find((s) => Number(s.dueAmount || 0) > Number(s.paidAmount || 0));
  const nextDueAmt = nextPending
    ? Math.max(0, Number(nextPending.dueAmount || 0) - Number(nextPending.paidAmount || 0))
    : 0;

  const last5Receipts = (state.collections || [])
    .filter((c) => c.loanId === loan.id && !c.isVoided)
    .slice(0, 5);

  const handleWhatsAppShare = () => {
    const msg = buildWhatsAppMiniPassbook({
      companyName: company.name || 'Vasool360',
      customerName: customer?.name,
      customerId: customer?.id || loan.customerId,
      loanId: loan.id,
      loanType: loan.loanType,
      paidCount: paidInst,
      totalCount: totalInst,
      totalPaid: metrics.totalPaid,
      outstanding: metrics.totalOutstanding,
      lastReceipt: last5Receipts[0] || null,
      nextDueDate: nextPending?.dueDate || '',
    });
    window.open(buildWhatsAppUrl(customer?.mobile || '', msg), '_blank', 'noopener,noreferrer');
  };

  return (
    <Modal
      open={Boolean(loan)}
      onClose={onClose}
      title={`Mini Passbook — ${loan.id}`}
      subtitle={`${customer?.name || loan.customerId} · ${loan.loanType} (${loan.interestMode})`}
      size="lg"
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2 no-print">
          <button
            type="button"
            onClick={handleWhatsAppShare}
            className="inline-flex items-center gap-2 px-4 py-2 text-[13.5px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Share on WhatsApp</span>
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[13.5px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Passbook</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      }
    >
      <div id="printable-area" className="space-y-4">
        {/* Customer-Safe Passbook Header */}
        <div className="bg-gradient-to-r from-[#0F296B] to-[#2563EB] text-white rounded-xl p-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-blue-100 font-semibold">
                {company.name} — Customer Passbook Statement
              </div>
              <div className="text-lg font-extrabold mt-0.5">{customer?.name || loan.customerId}</div>
              <div className="text-xs text-blue-100 font-mono-num">
                {customer?.id || loan.customerId} · {customer?.mobile || '-'}
                {branch?.name ? ` · ${branch.name}` : ''}
                {line?.name ? ` (${line.name})` : ''}
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono-num text-sm font-bold bg-white/15 px-3 py-1 rounded-lg inline-block">
              {loan.id}
            </div>
            <div className="mt-1.5 flex items-center justify-end gap-2">
              <span className="text-xs text-blue-100">Disbursed: {formatDateDisplay(loan.disbursementDate)}</span>
              <StatusIndicator status={loan.status} />
            </div>
          </div>
        </div>

        {/* Dues Ratio & Next Due Highlight */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-1.5">
              <span>Installment Dues Ratio (Paid / Total)</span>
              <span className="font-mono-num font-bold text-[#2563EB]">{progressPct}%</span>
            </div>
            <div className="flex items-baseline justify-between mb-2">
              <span className="text-2xl font-extrabold font-mono-num text-slate-900">
                {paidInst} / {totalInst}
              </span>
              <span className="text-xs text-slate-500">
                {Math.max(0, totalInst - paidInst)} remaining
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#2563EB] transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3.5 flex flex-col justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0F296B]">
              <Calendar className="w-3.5 h-3.5 text-[#2563EB]" />
              <span>Next Upcoming Due</span>
            </div>
            {loan.status === 'Closed' || !nextPending ? (
              <div className="mt-2">
                <div className="text-lg font-extrabold text-emerald-700">Account Settled &amp; Closed</div>
                <div className="text-xs text-slate-600">No further installments due</div>
              </div>
            ) : (
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <div>
                  <div className="text-lg font-extrabold font-mono-num text-slate-900">
                    {formatDateDisplay(nextPending.dueDate)}
                  </div>
                  <div className="text-xs text-slate-600">
                    Installment #{nextPending.installmentNo} of {totalInst}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-slate-500">Due Amount</div>
                  <div className="text-lg font-extrabold font-mono-num text-[#2563EB]">
                    {formatINR(nextDueAmt)}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Customer-Safe Financial Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-white border border-slate-200 rounded-xl p-3.5 font-mono-num">
          <div>
            <div className="text-xs font-sans text-slate-500">Principal</div>
            <div className="text-base font-bold text-slate-900">{formatINR(loan.principal)}</div>
          </div>
          <div>
            <div className="text-xs font-sans text-slate-500">Total Repayable</div>
            <div className="text-base font-bold text-slate-900">{formatINR(loan.totalPayable)}</div>
          </div>
          <div>
            <div className="text-xs font-sans text-slate-500">Total Paid</div>
            <div className="text-base font-bold text-emerald-700">{formatINR(metrics.totalPaid)}</div>
          </div>
          <div>
            <div className="text-xs font-sans text-slate-500">Balance Outstanding</div>
            <div className="text-base font-bold text-[#2563EB]">{formatINR(metrics.totalOutstanding)}</div>
          </div>
        </div>

        {/* Last 5 Receipts */}
        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
              Last 5 Payment Receipts
            </span>
            <span className="text-xs text-slate-500 font-mono-num">
              Showing {last5Receipts.length} recent
            </span>
          </div>
          {last5Receipts.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-400">
              No payment receipts recorded yet for this loan account.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full font-mono-num">
                <thead>
                  <tr className="bg-slate-50/70 border-b border-slate-200 text-slate-600">
                    <th className="text-left px-3.5 py-2">Receipt No</th>
                    <th className="text-left px-3.5 py-2">Date</th>
                    <th className="text-left px-3.5 py-2 font-sans">Dues Paid</th>
                    <th className="text-left px-3.5 py-2 font-sans">Mode</th>
                    <th className="text-right px-3.5 py-2">Paid Amount</th>
                    <th className="text-right px-3.5 py-2">Late Fee</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {last5Receipts.map((r) => (
                    <tr key={r.id}>
                      <td className="px-3.5 py-2 font-bold text-[#2563EB]">{r.id}</td>
                      <td className="px-3.5 py-2 text-slate-700">{formatDateDisplay(r.date)}</td>
                      <td className="px-3.5 py-2 text-slate-700">
                        {Array.isArray(r.installmentIdsPaid) && r.installmentIdsPaid.length > 0
                          ? `#${r.installmentIdsPaid.join(', #')}`
                          : '-'}
                      </td>
                      <td className="px-3.5 py-2 font-sans text-slate-700">{r.paymentMode}</td>
                      <td className="px-3.5 py-2 text-right font-bold text-emerald-700">
                        {formatINR(r.paidAmount)}
                      </td>
                      <td className="px-3.5 py-2 text-right text-slate-600">
                        {formatINR(r.penaltyAmount || 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
