import React from 'react';
import { Printer, X } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { formatDateDisplay, formatINR } from '../utils/formatters.js';

export function LoanApplicationPrintModal({ loan, onClose }) {
  const { state } = useApp();
  if (!loan) return null;

  const company = state.settings?.company || {};
  const design = state.settings?.loanAppDesign || {};
  const customer = state.customers.find((c) => c.id === loan.customerId);
  const branch = state.branches.find((b) => b.id === loan.branchId);
  const line = state.lines.find((l) => l.id === loan.lineId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xl max-w-4xl w-full flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 no-print">
          <h2 className="text-sm font-semibold text-slate-900">
            Loan Application & Agreement — {loan.id}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Application</span>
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

        <div className="p-6 bg-slate-100 overflow-y-auto flex justify-center">
          <div id="printable-area" className="w-full max-w-[780px] bg-white border border-slate-300 p-8 text-slate-900 text-xs space-y-5">
            {/* Company Header */}
            <div className="flex items-start justify-between border-b-2 border-slate-900 pb-4">
              <div>
                <h1 className="text-lg font-bold tracking-tight text-slate-900">{company.name}</h1>
                <p className="text-slate-600 mt-0.5">{company.address}</p>
                <p className="text-slate-600">
                  Phone: {company.phone} · License: {company.licenseNo} · GST: {company.gstNo}
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs font-semibold text-slate-900">Loan ID: {loan.id}</div>
                <div className="text-slate-500">Date: {formatDateDisplay(loan.disbursementDate)}</div>
                <div className="text-slate-500">Branch: {branch?.name || loan.branchId}</div>
              </div>
            </div>

            <div className="text-center">
              <h2 className="text-sm font-bold uppercase tracking-wide">{design.headerTitle}</h2>
              {design.subHeader && <p className="text-[11px] text-slate-500 mt-0.5">{design.subHeader}</p>}
            </div>

            {/* Applicant & Loan Summary Grid */}
            <div className="grid grid-cols-2 gap-6 border border-slate-200 rounded-lg p-4">
              <div className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 border-b border-slate-200 pb-1 mb-2">
                  Applicant Details
                </h3>
                <div><span className="text-slate-500">Customer ID:</span> <span className="font-medium">{customer?.id}</span></div>
                <div><span className="text-slate-500">Full Name:</span> <span className="font-medium">{customer?.name}</span></div>
                <div><span className="text-slate-500">Mobile:</span> <span className="font-medium">{customer?.mobile}</span></div>
                <div><span className="text-slate-500">Aadhaar:</span> <span className="font-medium font-mono-num">{customer?.aadhaar}</span></div>
                <div><span className="text-slate-500">PAN:</span> <span className="font-medium font-mono-num">{customer?.pan || 'N/A'}</span></div>
                <div><span className="text-slate-500">Address:</span> <span>{customer?.address}</span></div>
                <div><span className="text-slate-500">Line / Route:</span> <span>{line?.name || loan.lineId}</span></div>
                {(customer?.lat || customer?.lng) && (
                  <div><span className="text-slate-500">GPS:</span> <span className="font-mono-num">{customer.lat}, {customer.lng}</span></div>
                )}
              </div>

              <div className="space-y-1.5">
                <h3 className="font-semibold text-slate-900 border-b border-slate-200 pb-1 mb-2">
                  Sanctioned Facility Terms
                </h3>
                <div className="flex justify-between"><span className="text-slate-500">Loan Scheme:</span> <span className="font-medium">{loan.loanType} ({loan.interestMode})</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Sanctioned Principal:</span> <span className="font-semibold font-mono-num">{formatINR(loan.principal)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Interest Rate:</span> <span className="font-mono-num">{loan.interestRate}%</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Tenure:</span> <span className="font-mono-num">{loan.tenure} installments</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Installment Amount:</span> <span className="font-semibold font-mono-num">{formatINR(loan.installmentAmount)}</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Doc Charges:</span> <span className="font-mono-num">{formatINR(loan.docCharges)}</span></div>
                <div className="flex justify-between border-t border-slate-200 pt-1"><span className="text-slate-700 font-medium">Net Disbursed:</span> <span className="font-bold font-mono-num">{formatINR(loan.disbursedAmount)}</span></div>
                <div className="flex justify-between"><span className="text-slate-700 font-medium">Total Repayable:</span> <span className="font-bold font-mono-num">{formatINR(loan.totalPayable)}</span></div>
              </div>
            </div>

            {/* Nominee Details */}
            {loan.nominee?.name && (
              <div className="border border-slate-200 rounded-lg p-3.5">
                <h3 className="font-semibold text-slate-900 mb-1.5">Nominee Details</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div><span className="text-slate-500">Name:</span> {loan.nominee.name}</div>
                  <div><span className="text-slate-500">Relation:</span> {loan.nominee.relation || '-'}</div>
                  <div><span className="text-slate-500">Mobile:</span> {loan.nominee.mobile || '-'}</div>
                  <div><span className="text-slate-500">ID / Aadhaar:</span> {loan.nominee.aadhaar || '-'}</div>
                </div>
                {loan.nominee.address && (
                  <div className="mt-1"><span className="text-slate-500">Address:</span> {loan.nominee.address}</div>
                )}
              </div>
            )}

            {design.showGuarantorBlock && (
              <div className="border border-slate-200 rounded-lg p-3.5">
                <h3 className="font-semibold text-slate-900 mb-1.5">Guarantor Declaration</h3>
                <div className="grid grid-cols-3 gap-4">
                  <div><span className="text-slate-500">Name:</span> {customer?.guarantorName || '-'}</div>
                  <div><span className="text-slate-500">Mobile:</span> {customer?.guarantorMobile || '-'}</div>
                  <div><span className="text-slate-500">Relation:</span> {customer?.guarantorRelation || '-'}</div>
                </div>
              </div>
            )}

            {/* Terms & Conditions */}
            <div className="border border-slate-200 rounded-lg p-3.5">
              <h3 className="font-semibold text-slate-900 mb-1.5">Terms & Conditions</h3>
              <p className="whitespace-pre-line text-[11px] text-slate-600 leading-relaxed">
                {design.termsText}
              </p>
            </div>

            {/* First 8 Schedule Preview */}
            <div>
              <h3 className="font-semibold text-slate-900 mb-2">Repayment Schedule (Excerpt)</h3>
              <table className="w-full border-collapse border border-slate-200 text-[11px] font-mono-num">
                <thead>
                  <tr className="bg-slate-50 text-slate-700">
                    <th className="border border-slate-200 px-2 py-1 text-left">#</th>
                    <th className="border border-slate-200 px-2 py-1 text-left">Due Date</th>
                    <th className="border border-slate-200 px-2 py-1 text-right">Principal</th>
                    <th className="border border-slate-200 px-2 py-1 text-right">Interest</th>
                    <th className="border border-slate-200 px-2 py-1 text-right">Total Due</th>
                  </tr>
                </thead>
                <tbody>
                  {(loan.schedule || []).slice(0, 8).map((s) => (
                    <tr key={s.installmentNo}>
                      <td className="border border-slate-200 px-2 py-1">{s.installmentNo}</td>
                      <td className="border border-slate-200 px-2 py-1">{formatDateDisplay(s.dueDate)}</td>
                      <td className="border border-slate-200 px-2 py-1 text-right">{formatINR(s.principalDue)}</td>
                      <td className="border border-slate-200 px-2 py-1 text-right">{formatINR(s.interestDue)}</td>
                      <td className="border border-slate-200 px-2 py-1 text-right font-semibold">{formatINR(s.dueAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {(loan.schedule || []).length > 8 && (
                <p className="text-[10px] text-slate-500 mt-1">
                  Showing first 8 of {loan.schedule.length} total installments.
                </p>
              )}
            </div>

            {/* Signatures */}
            <div className={`grid ${design.showWitnessBlock ? 'grid-cols-3' : 'grid-cols-2'} gap-6 pt-10`}>
              <div className="border-t border-slate-400 pt-1.5 text-center text-[11px] text-slate-600">
                Borrower Signature
              </div>
              {design.showGuarantorBlock && (
                <div className="border-t border-slate-400 pt-1.5 text-center text-[11px] text-slate-600">
                  Guarantor Signature
                </div>
              )}
              {design.showWitnessBlock && (
                <div className="border-t border-slate-400 pt-1.5 text-center text-[11px] text-slate-600">
                  Authorized Officer ({company.brandTitle || 'Vasool360'})
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
