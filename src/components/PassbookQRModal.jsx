import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  MessageCircle,
  Printer,
  QrCode,
  Search,
  ShieldAlert,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { QRCodeBox } from './QRCodeBox.jsx';
import { StatusIndicator } from './CommonUI.jsx';
import { buildWhatsAppMiniPassbook, buildWhatsAppUrl, formatDateDisplay, formatINR, getTodayISO } from '../utils/formatters.js';
import { getLoanMetrics } from '../utils/loanCalculator.js';

export function PassbookQRModal({ open, onClose, initialQuery = '' }) {
  const { state, t } = useApp();
  const [query, setQuery] = useState(initialQuery || '');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const today = getTodayISO();

  useEffect(() => {
    if (open) {
      setQuery(initialQuery || '');
      if (initialQuery) {
        const q = initialQuery.toLowerCase();
        const foundCust = state.customers.find(
          (c) => c.id.toLowerCase() === q || c.mobile === initialQuery
        );
        const foundLoan = state.loans.find((l) => l.id.toLowerCase() === q);
        if (foundCust) {
          setSelectedCustomerId(foundCust.id);
        } else if (foundLoan) {
          setSelectedCustomerId(foundLoan.customerId);
        }
      } else if (!selectedCustomerId && state.customers.length > 0) {
        setSelectedCustomerId(state.customers[0].id);
      }
    }
  }, [open, initialQuery, state.customers, state.loans, selectedCustomerId]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return state.customers.slice(0, 8);
    const loanCustIds = new Set(
      state.loans.filter((l) => l.id.toLowerCase().includes(q)).map((l) => l.customerId)
    );
    return state.customers
      .filter(
        (c) =>
          c.id.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          c.mobile.includes(q) ||
          loanCustIds.has(c.id)
      )
      .slice(0, 10);
  }, [query, state.customers, state.loans]);

  const customer = useMemo(
    () => state.customers.find((c) => c.id === selectedCustomerId) || matches[0] || null,
    [state.customers, selectedCustomerId, matches]
  );

  const customerLoans = useMemo(() => {
    if (!customer) return [];
    return state.loans
      .filter((l) => l.customerId === customer.id)
      .map((l) => ({ loan: l, metrics: getLoanMetrics(l, today) }));
  }, [customer, state.loans, today]);

  const customerReceipts = useMemo(() => {
    if (!customer) return [];
    return state.collections
      .filter((r) => r.customerId === customer.id && !r.isVoided)
      .slice(0, 5);
  }, [customer, state.collections]);

  const latestPTPs = useMemo(() => {
    return customerLoans
      .flatMap(({ loan }) =>
        (loan.ptpLogs || []).map((p) => ({ ...p, loanId: loan.id }))
      )
      .sort((a, b) => (b.date > a.date ? 1 : -1))
      .slice(0, 4);
  }, [customerLoans]);

  if (!open) return null;

  const branch = customer ? state.branches.find((b) => b.id === customer.branchId) : null;
  const line = customer ? state.lines.find((l) => l.id === customer.lineId) : null;
  const totalPayableAll = customerLoans.reduce((s, x) => s + Number(x.loan.totalPayable || 0), 0);
  const totalPaidAll = customerLoans.reduce((s, x) => s + x.metrics.totalPaid, 0);
  const totalOutstandingAll = customerLoans.reduce((s, x) => s + x.metrics.totalOutstanding, 0);
  const duesRatio = totalPayableAll > 0 ? Math.round((totalPaidAll / totalPayableAll) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-sm no-print">
      <div className="w-full max-w-5xl bg-white/95 backdrop-blur-xl border border-white/70 rounded-2xl shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">{t('passbookQrLookup')}</h2>
              <p className="text-xs text-slate-500">
                Instant Customer Passbook, QR Verification, Dues Ratio &amp; Recent Receipts
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {customer && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const primaryLoan = customerLoans[0]?.loan;
                    const paidCnt = primaryLoan ? (primaryLoan.schedule || []).filter((s) => s.status === 'Paid').length : 0;
                    const totalCnt = primaryLoan ? (primaryLoan.schedule || []).length : 0;
                    const lastReceipt = primaryLoan
                      ? (state.collections || []).find((c) => c.loanId === primaryLoan.id && !c.isVoided) || null
                      : null;
                    const nextPending = primaryLoan
                      ? (primaryLoan.schedule || []).find((s) => Number(s.dueAmount || 0) > Number(s.paidAmount || 0))
                      : null;
                    const msg = buildWhatsAppMiniPassbook({
                      companyName: state.settings?.company?.name || 'Vasool360',
                      customerName: customer.name,
                      customerId: customer.id,
                      loanId: primaryLoan ? primaryLoan.id : customer.id,
                      loanType: primaryLoan ? primaryLoan.loanType : 'Portfolio Summary',
                      totalPaid: totalPaidAll,
                      outstanding: totalOutstandingAll,
                      paidCount: paidCnt,
                      totalCount: totalCnt,
                      lastReceipt,
                      nextDueDate: nextPending?.dueDate || '',
                    });
                    window.open(buildWhatsAppUrl(customer.mobile || '', msg), '_blank', 'noopener,noreferrer');
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>WhatsApp Mini Passbook</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Print Passbook</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Lookup List */}
          <div className="lg:col-span-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Scan or type Customer / Loan ID / Mobile..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#2563EB]"
              />
            </div>

            <div className="border border-slate-200/80 rounded-xl divide-y divide-slate-100 max-h-[420px] overflow-y-auto bg-white">
              {matches.length === 0 ? (
                <div className="p-4 text-xs text-slate-400 text-center">No matching customers found.</div>
              ) : (
                matches.map((c) => {
                  const active = customer?.id === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setSelectedCustomerId(c.id)}
                      className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        active ? 'bg-blue-50/90' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-1.5">
                          <span>{c.name}</span>
                          {c.isBlacklisted && (
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          )}
                        </div>
                        <div className="text-xs text-slate-500 font-mono-num">
                          {c.id} · {c.mobile}
                        </div>
                      </div>
                      <span className="text-xs font-semibold text-[#2563EB] shrink-0">View</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Printable Passbook Card */}
          <div id="printable-area" className="lg:col-span-8 space-y-4">
            {customer ? (
              <>
                {/* Customer + QR Header */}
                <div className="bg-slate-50/80 border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-mono-num font-bold text-[#2563EB]">{customer.id}</span>
                      {customer.isBlacklisted ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-md">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>BLACKLISTED</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>KYC Verified</span>
                        </span>
                      )}
                    </div>
                    <h3 className="text-xl font-extrabold text-slate-900">{customer.name}</h3>
                    <div className="text-xs text-slate-600 space-y-0.5">
                      <div>
                        Mobile: <strong className="font-mono-num text-slate-900">{customer.mobile}</strong> · Branch:{' '}
                        <strong>{branch?.name || customer.branchId}</strong>
                      </div>
                      <div>
                        Route Line: <strong>{line?.name || customer.lineId}</strong> · Address: {customer.address}
                      </div>
                      {customer.isBlacklisted && customer.blacklistReason && (
                        <div className="text-rose-700 font-semibold pt-1">
                          Flag Reason: {customer.blacklistReason}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 flex justify-center">
                    <QRCodeBox
                      value={`VASOOL360|${customer.id}|${customer.mobile}`}
                      size={104}
                      label={`PASSBOOK: ${customer.id}`}
                    />
                  </div>
                </div>

                {/* Overall Dues Ratio & Totals */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-white border border-slate-200 rounded-xl p-3">
                    <div className="text-xs text-slate-500">Total Payable</div>
                    <div className="text-base font-extrabold font-mono-num text-slate-900 mt-0.5">
                      {formatINR(totalPayableAll)}
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-3">
                    <div className="text-xs text-slate-500">Total Collected</div>
                    <div className="text-base font-extrabold font-mono-num text-emerald-600 mt-0.5">
                      {formatINR(totalPaidAll)}
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-3">
                    <div className="text-xs text-slate-500">Outstanding</div>
                    <div className="text-base font-extrabold font-mono-num text-rose-600 mt-0.5">
                      {formatINR(totalOutstandingAll)}
                    </div>
                  </div>
                  <div className="bg-white border border-slate-200 rounded-xl p-3">
                    <div className="text-xs text-slate-500">Repayment Ratio</div>
                    <div className="text-base font-extrabold font-mono-num text-[#2563EB] mt-0.5">
                      {duesRatio}%
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                      <div
                        className="h-full bg-[#2563EB]"
                        style={{ width: `${Math.min(100, duesRatio)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Active & Closed Loans */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-600">
                    Loan Accounts ({customerLoans.length})
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-bold text-slate-500">
                          <th className="py-2 px-3">Loan ID</th>
                          <th className="py-2 px-3">Type</th>
                          <th className="py-2 px-3 text-right">Principal</th>
                          <th className="py-2 px-3 text-right">Paid / Total</th>
                          <th className="py-2 px-3 text-right">Balance</th>
                          <th className="py-2 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {customerLoans.map(({ loan, metrics }) => {
                          const paidCnt = (loan.schedule || []).filter((s) => s.status === 'Paid').length;
                          const totalCnt = (loan.schedule || []).length;
                          return (
                            <tr key={loan.id}>
                              <td className="py-2 px-3 font-mono-num font-bold text-[#2563EB]">{loan.id}</td>
                              <td className="py-2 px-3">{loan.loanType}</td>
                              <td className="py-2 px-3 text-right font-mono-num">{formatINR(loan.principal)}</td>
                              <td className="py-2 px-3 text-right font-mono-num">
                                {paidCnt}/{totalCnt || '-'}
                              </td>
                              <td className="py-2 px-3 text-right font-mono-num font-semibold text-rose-600">
                                {formatINR(metrics.totalOutstanding)}
                              </td>
                              <td className="py-2 px-3">
                                <StatusIndicator status={loan.status} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Last 5 Receipts + PTP Logs */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-600">
                      Last 5 Receipts
                    </div>
                    <div className="divide-y divide-slate-100">
                      {customerReceipts.length === 0 ? (
                        <div className="p-3 text-xs text-slate-400">No receipts posted yet.</div>
                      ) : (
                        customerReceipts.map((r) => (
                          <div key={r.id} className="px-3.5 py-2 flex items-center justify-between text-xs">
                            <div>
                              <span className="font-mono-num font-bold text-slate-900">{r.id}</span>
                              <span className="text-slate-500 ml-2">{formatDateDisplay(r.date)}</span>
                              <span className="text-slate-400 ml-1">· {r.paymentMode}</span>
                            </div>
                            <span className="font-mono-num font-bold text-emerald-700">
                              {formatINR(Number(r.paidAmount) + Number(r.penaltyAmount || 0))}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-600">
                      Latest PTP &amp; Follow-Up Notes
                    </div>
                    <div className="divide-y divide-slate-100">
                      {latestPTPs.length === 0 ? (
                        <div className="p-3 text-xs text-slate-400">No PTP remarks logged.</div>
                      ) : (
                        latestPTPs.map((p) => (
                          <div key={p.id} className="px-3.5 py-2 text-xs space-y-0.5">
                            <div className="flex justify-between font-semibold text-slate-800">
                              <span className="font-mono-num text-[#2563EB]">{p.loanId}</span>
                              <span className="text-slate-500">{formatDateDisplay(p.date)}</span>
                            </div>
                            <div className="text-slate-600">{p.note}</div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="p-8 text-center text-sm text-slate-400">Select a customer to view passbook.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
