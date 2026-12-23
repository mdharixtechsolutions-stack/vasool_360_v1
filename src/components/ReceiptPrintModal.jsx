import React, { useState } from 'react';
import { Ban, MessageCircle, Printer, X } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { buildWhatsAppUrl, formatDateDisplay, formatINR } from '../utils/formatters.js';

export function ReceiptPrintModal({ receipt, onClose }) {
  const { state, authUser, incrementReceiptReprint, voidReceipt } = useApp();
  const [paperSize, setPaperSize] = useState(state.settings?.receiptDesign?.paperSize || '80mm');
  const [voidPanelOpen, setVoidPanelOpen] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [managerPin, setManagerPin] = useState('');

  if (!receipt) return null;

  // Read live receipt from state so reprintCount / isVoided updates immediately
  const liveReceipt = state.collections.find((c) => c.id === receipt.id) || receipt;
  const company = state.settings?.company || {};
  const design = state.settings?.receiptDesign || {};
  const customer = state.customers.find((c) => c.id === liveReceipt.customerId);
  const loan = state.loans.find((l) => l.id === liveReceipt.loanId);
  const branch = state.branches.find((b) => b.id === liveReceipt.branchId);
  const staff = state.staff.find((s) => s.id === liveReceipt.staffId);

  const totalPaid = Number(liveReceipt.paidAmount || 0) + Number(liveReceipt.penaltyAmount || 0);
  const reprintCount = Number(liveReceipt.reprintCount || 0);

  const handlePrint = () => {
    incrementReceiptReprint(liveReceipt.id);
    window.print();
  };

  const handleWhatsAppShare = () => {
    const duesText =
      Array.isArray(liveReceipt.installmentIdsPaid) && liveReceipt.installmentIdsPaid.length > 0
        ? `\nDues Paid: #${liveReceipt.installmentIdsPaid.join(', #')}`
        : '';
    const msg = `*${company.name || 'Vasool360'}*\n${design.headerText || 'COLLECTION RECEIPT'}\n\nReceipt No: ${liveReceipt.id}${
      reprintCount > 0 ? ` (Duplicate Copy #${reprintCount})` : ''
    }\nDate: ${formatDateDisplay(liveReceipt.date)}\nCustomer: ${customer?.name || liveReceipt.customerId} (${
      liveReceipt.customerId
    })\nLoan ID: ${liveReceipt.loanId} (${loan?.loanType || ''})${duesText}\nAmount Paid: ${formatINR(liveReceipt.paidAmount)}${
      liveReceipt.penaltyAmount > 0 ? `\nLate Fee: ${formatINR(liveReceipt.penaltyAmount)}` : ''
    }\nTotal Received: ${formatINR(totalPaid)}\nMode: ${liveReceipt.paymentMode}\n\nThank you for your payment!`;
    const url = buildWhatsAppUrl(customer?.mobile || '', msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleVoidSubmit = (e) => {
    e.preventDefault();
    if (!voidReason.trim()) return;
    const res = voidReceipt({
      receiptId: liveReceipt.id,
      reason: voidReason.trim(),
      managerPin: managerPin.trim(),
    });
    if (res.ok) {
      setVoidPanelOpen(false);
      setVoidReason('');
      setManagerPin('');
    }
  };

  const widthClass =
    paperSize === '54mm'
      ? 'w-[240px] text-[11px]'
      : paperSize === '80mm'
      ? 'w-[320px] text-xs'
      : 'w-full max-w-[680px] text-sm';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
      <div className="bg-white/95 backdrop-blur-xl border border-white/70 rounded-2xl shadow-2xl max-w-3xl w-full flex flex-col max-h-[92vh]">
        {/* Modal Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 no-print">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-bold text-slate-900">
              Receipt Preview {reprintCount > 0 ? `(Reprints: ${reprintCount})` : ''}
            </h2>
            <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
              {['54mm', '80mm', 'A4'].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setPaperSize(sz)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    paperSize === sz ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!liveReceipt.isVoided && (
              <button
                type="button"
                onClick={() => setVoidPanelOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Void Receipt</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp Share</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Receipt</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Inline Void Receipt Form */}
        {voidPanelOpen && !liveReceipt.isVoided && (
          <form onSubmit={handleVoidSubmit} className="px-5 py-3 bg-rose-50 border-b border-rose-200 space-y-2 no-print">
            <div className="text-xs font-bold text-rose-800">
              Void Receipt {liveReceipt.id} &amp; Post Accounts Reversal
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                required
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="Reason for voiding receipt (required)..."
                className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-white border border-rose-200 rounded-lg"
              />
              {authUser?.role !== 'SuperAdmin' && (
                <input
                  type="password"
                  value={managerPin}
                  onChange={(e) => setManagerPin(e.target.value)}
                  placeholder="Manager PIN (optional -> Approvals)"
                  className="w-52 px-3 py-1.5 text-xs bg-white border border-rose-200 rounded-lg"
                />
              )}
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
              >
                {authUser?.role === 'SuperAdmin' ? 'Confirm Void' : 'Void / Send Approval'}
              </button>
            </div>
          </form>
        )}

        {/* Receipt Paper Preview */}
        <div className="p-6 bg-slate-100 overflow-y-auto flex justify-center">
          <div
            id="printable-area"
            className={`${widthClass} relative bg-white border border-slate-300 shadow-sm p-5 font-mono-num text-slate-900 overflow-hidden`}
          >
            {/* VOIDED Stamp Watermark */}
            {liveReceipt.isVoided && (
              <div className="mb-3 p-2 border-2 border-rose-600 text-center text-rose-700 font-extrabold uppercase tracking-widest bg-rose-50">
                *** VOIDED RECEIPT ***
                <div className="text-[10px] font-normal normal-case mt-0.5">{liveReceipt.voidReason}</div>
              </div>
            )}

            {/* DUPLICATE COPY Watermark */}
            {!liveReceipt.isVoided && reprintCount > 0 && (
              <div className="mb-3 py-1 border border-amber-500 text-center text-amber-800 font-bold text-[11px] uppercase tracking-wider bg-amber-50">
                DUPLICATE COPY #{reprintCount}
              </div>
            )}

            {/* Header */}
            <div className="text-center border-b border-dashed border-slate-300 pb-3 mb-3">
              {design.showLogo && company.logo && (
                <img
                  src={company.logo}
                  alt={company.name}
                  className="h-10 mx-auto mb-2 object-contain"
                />
              )}
              <div className="font-bold text-sm uppercase tracking-tight">{company.name}</div>
              <div className="text-[11px] text-slate-600 mt-0.5">{branch?.name || ''}</div>
              <div className="text-[10px] text-slate-500">{company.address}</div>
              <div className="text-[10px] text-slate-500">Ph: {company.phone}</div>
              <div className="mt-2 pt-1.5 border-t border-dashed border-slate-300 font-semibold uppercase tracking-wide">
                {design.headerText || 'OFFICIAL COLLECTION RECEIPT'}
              </div>
            </div>

            {/* Meta Info */}
            <div className="space-y-1 border-b border-dashed border-slate-300 pb-3 mb-3">
              <div className="flex justify-between">
                <span className="text-slate-500">Receipt No:</span>
                <span className="font-semibold">{liveReceipt.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date:</span>
                <span>{formatDateDisplay(liveReceipt.date)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Customer:</span>
                <span className="font-semibold text-right">{customer?.name || liveReceipt.customerId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Cust ID:</span>
                <span>{liveReceipt.customerId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Loan No:</span>
                <span>{liveReceipt.loanId} ({loan?.loanType || ''})</span>
              </div>
              {Array.isArray(liveReceipt.installmentIdsPaid) && liveReceipt.installmentIdsPaid.length > 0 && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Dues Paid:</span>
                  <span className="font-semibold">#{liveReceipt.installmentIdsPaid.join(', #')}</span>
                </div>
              )}
            </div>

            {/* Amounts */}
            <div className="space-y-1.5 border-b border-dashed border-slate-300 pb-3 mb-3">
              <div className="flex justify-between">
                <span>Installment / Principal:</span>
                <span className="font-medium">{formatINR(liveReceipt.paidAmount)}</span>
              </div>
              {Number(liveReceipt.penaltyAmount || 0) > 0 && (
                <div className="flex justify-between">
                  <span>Late Fee / Penalty:</span>
                  <span className="font-medium">{formatINR(liveReceipt.penaltyAmount)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1.5 border-t border-slate-200 font-bold text-sm">
                <span>TOTAL PAID:</span>
                <span>{formatINR(totalPaid)}</span>
              </div>
              <div className="flex justify-between text-[11px] text-slate-600 pt-1">
                <span>Payment Mode:</span>
                <span>{liveReceipt.paymentMode}</span>
              </div>
              {liveReceipt.paymentMode === 'Split' && (
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>Cash: {formatINR(liveReceipt.cashAmount)}</span>
                  <span>Bank/UPI: {formatINR(liveReceipt.bankAmount)}</span>
                </div>
              )}
              {liveReceipt.deferredPrincipal && (
                <div className="mt-1.5 py-1 px-2 border border-indigo-300 bg-indigo-50 text-indigo-800 text-[10px] font-bold text-center">
                  INTEREST ONLY — PRINCIPAL DUE DEFERRED
                </div>
              )}
              {liveReceipt.penaltyWaived && (
                <div className="mt-1 text-[10px] text-amber-700 text-center">
                  Penalty Waived (Auto: {formatINR(liveReceipt.originalPenalty || 0)})
                </div>
              )}
            </div>

            {/* Collector & Footer */}
            <div className="text-center space-y-2">
              <div className="flex justify-between text-[11px]">
                <span className="text-slate-500">Collected By:</span>
                <span>{staff?.name || 'Office'}</span>
              </div>
              {design.showSignature && (
                <div className="pt-6 flex justify-end">
                  <div className="border-t border-slate-400 pt-1 px-3 text-[10px] text-slate-600">
                    {design.signatureLabel || 'Authorized Signatory'}
                  </div>
                </div>
              )}
              {design.footerTerms && (
                <p className="text-[10px] text-slate-500 pt-2 border-t border-dashed border-slate-300 leading-relaxed">
                  {design.footerTerms}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
