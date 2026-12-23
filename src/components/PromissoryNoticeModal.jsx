import React, { useState } from 'react';
import { FileText, MessageCircle, Printer, Scale, X } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import {
  buildLegalNoticeMessage,
  buildWhatsAppUrl,
  formatDateDisplay,
  formatINR,
  getTodayISO,
} from '../utils/formatters.js';
import { getLoanMetrics } from '../utils/loanCalculator.js';

export function PromissoryNoticeModal({ loan, initialMode = 'promissory', onClose }) {
  const { state } = useApp();
  const [docMode, setDocMode] = useState(initialMode); // 'promissory' | 'legal'
  const [docLang, setDocLang] = useState(state.settings?.language === 'ta' ? 'ta' : 'en');

  if (!loan) return null;

  const today = getTodayISO();
  const company = state.settings?.company || {};
  const customer = state.customers.find((c) => c.id === loan.customerId) || {};
  const branch = state.branches.find((b) => b.id === loan.branchId) || {};
  const metrics = getLoanMetrics(loan, today);

  const handleWhatsAppNotice = () => {
    const msg = buildLegalNoticeMessage({
      companyName: company.name || 'Vasool360 Finance',
      customerName: customer.name || loan.customerId,
      loanId: loan.id,
      overdueDays: metrics.maxOverdueDays || 1,
      outstandingAmount: metrics.overdueAmount || metrics.totalOutstanding,
      lang: docLang,
    });
    window.open(buildWhatsAppUrl(customer.mobile || '', msg), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-sm">
      <div className="bg-white/95 backdrop-blur-xl border border-white/70 rounded-2xl shadow-2xl max-w-4xl w-full flex flex-col max-h-[92vh]">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 no-print">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setDocMode('promissory')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                docMode === 'promissory'
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Promissory Note</span>
            </button>
            <button
              type="button"
              onClick={() => setDocMode('legal')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                docMode === 'legal'
                  ? 'bg-rose-600 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Legal Demand Notice</span>
            </button>

            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg ml-1">
              <button
                type="button"
                onClick={() => setDocLang('en')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  docLang === 'en' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setDocLang('ta')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  docLang === 'ta' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                தமிழ்
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleWhatsAppNotice}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp Share</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document */}
        <div className="p-5 sm:p-8 bg-slate-100 overflow-y-auto flex justify-center">
          <div id="printable-area" className="w-full max-w-[740px] bg-white border border-slate-300 p-7 sm:p-9 text-slate-900 space-y-5 shadow-sm">
            {/* Letterhead */}
            <div className="flex items-start justify-between border-b-2 border-slate-800 pb-4">
              <div>
                <h2 className="text-xl font-extrabold uppercase tracking-tight text-slate-900">
                  {company.name}
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {branch.name} · {company.address}
                </p>
                <p className="text-xs text-slate-600">
                  Ph: {company.phone} {company.gstin ? `· GSTIN: ${company.gstin}` : ''}
                </p>
              </div>
              <div className="text-right text-xs font-mono-num">
                <div className="font-bold text-slate-900">Ref: {loan.id}</div>
                <div className="text-slate-500">Date: {formatDateDisplay(today)}</div>
              </div>
            </div>

            {docMode === 'promissory' ? (
              <>
                <div className="text-center">
                  <h3 className="text-lg font-extrabold uppercase tracking-wide underline">
                    {docLang === 'ta' ? 'கடன் உறுதிப் பத்திரம் (ON DEMAND PROMISSORY NOTE)' : 'ON DEMAND PROMISSORY NOTE'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Amount: <strong className="font-mono-num text-slate-900 text-sm">{formatINR(loan.principal)}</strong>
                  </p>
                </div>

                {docLang === 'ta' ? (
                  <p className="text-sm leading-relaxed text-slate-800 text-justify">
                    கடன் பெற்றவர்: <strong>{customer.name}</strong> (வாடிக்கையாளர் எண்: <span className="font-mono-num">{customer.id}</span>,
                    தொலைபேசி: <span className="font-mono-num">{customer.mobile}</span>), முகவரி: {customer.address}.
                    மேற்கண்ட நான், <strong>{company.name}</strong> ({branch.name}) நிறுவனத்திடமிருந்து இன்று ({formatDateDisplay(loan.disbursementDate)})
                    கடன் எண் <strong className="font-mono-num">{loan.id}</strong> கீழ் ரூ.{' '}
                    <strong className="font-mono-num">{formatINR(loan.principal)}</strong> ({loan.loanType}, வட்டி {loan.interestRate}%,
                    தவணை {loan.tenure}) ரொக்கமாக / வங்கி கணக்கில் பெற்றுக்கொண்டேன். கேட்கும் போது அசல் மற்றும் நிலுவை வட்டியுடன்
                    முழுமையாக திருப்பிச் செலுத்த உறுதியளிக்கிறேன்.
                  </p>
                ) : (
                  <p className="text-sm leading-relaxed text-slate-800 text-justify">
                    On demand, I/We <strong>{customer.name}</strong> (Customer ID:{' '}
                    <span className="font-mono-num">{customer.id}</span>, Mobile:{' '}
                    <span className="font-mono-num">{customer.mobile}</span>), residing at {customer.address}, unconditionally promise to pay{' '}
                    <strong>{company.name}</strong> ({branch.name}) or order the sum of{' '}
                    <strong className="font-mono-num">{formatINR(loan.principal)}</strong> received on{' '}
                    <strong>{formatDateDisplay(loan.disbursementDate)}</strong> under Loan Account{' '}
                    <strong className="font-mono-num">{loan.id}</strong> ({loan.loanType} @ {loan.interestRate}% for {loan.tenure} installments),
                    together with applicable interest and penal charges upon default.
                  </p>
                )}

                <div className="grid grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs">
                  <div>
                    <div className="font-bold text-slate-700 uppercase mb-1">Borrower &amp; KYC</div>
                    <div>Name: {customer.name}</div>
                    <div>Mobile: {customer.mobile}</div>
                    <div>Aadhaar/ID: {customer.aadhaar || 'Verified on file'}</div>
                  </div>
                  <div>
                    <div className="font-bold text-slate-700 uppercase mb-1">Guarantor &amp; Nominee</div>
                    <div>Guarantor: {customer.guarantorName || customer.guarantor?.name || '-'} ({customer.guarantorMobile || customer.guarantor?.mobile || '-'})</div>
                    <div>Nominee: {loan.nominee?.name || '-'} ({loan.nominee?.relation || '-'})</div>
                    <div>Current Balance: <strong className="font-mono-num">{formatINR(metrics.totalOutstanding)}</strong></div>
                  </div>
                </div>

                <div className="pt-8 grid grid-cols-3 gap-6 text-center text-xs">
                  <div className="border-t border-slate-400 pt-2">
                    <div className="font-bold">Borrower Signature</div>
                    <div className="text-slate-500">({customer.name})</div>
                  </div>
                  <div className="border-t border-slate-400 pt-2">
                    <div className="font-bold">Guarantor / Witness</div>
                    <div className="text-slate-500">({customer.guarantorName || customer.guarantor?.name || 'Witness'})</div>
                  </div>
                  <div className="border-t border-slate-400 pt-2">
                    <div className="font-bold">For {company.name}</div>
                    <div className="text-slate-500">Authorized Signatory</div>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="text-center">
                  <h3 className="text-lg font-extrabold uppercase tracking-wide text-rose-700 underline">
                    {docLang === 'ta' ? 'சட்டபூர்வ நிலுவை கோரிக்கை அறிவிப்பு (LEGAL DEMAND NOTICE)' : 'OVERDUE LOAN DEMAND & LEGAL NOTICE'}
                  </h3>
                </div>

                <div className="text-xs space-y-1 bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div><strong>To (Borrower):</strong> {customer.name} ({customer.id}) · Ph: {customer.mobile}</div>
                  <div><strong>Address:</strong> {customer.address}</div>
                  <div><strong>CC (Guarantor / Nominee):</strong> {customer.guarantorName || customer.guarantor?.name || loan.nominee?.name || '-'} ({customer.guarantorMobile || customer.guarantor?.mobile || loan.nominee?.mobile || '-'})</div>
                </div>

                {docLang === 'ta' ? (
                  <p className="text-sm leading-relaxed text-slate-800 text-justify">
                    பொருள்: கடன் எண் <strong className="font-mono-num">{loan.id}</strong> ({loan.loanType}) நிலுவைத் தொகை செலுத்த இறுதி அறிவிப்பு.
                    நீங்கள் பெற்ற கடன் ரூ. <strong className="font-mono-num">{formatINR(loan.principal)}</strong>-க்கு தற்போது{' '}
                    <strong className="text-rose-700 font-mono-num">{metrics.maxOverdueDays} நாட்கள்</strong> தாமதமாக{' '}
                    <strong className="text-rose-700 font-mono-num">{formatINR(metrics.overdueAmount || metrics.totalOutstanding)}</strong> நிலுவையில் உள்ளது
                    (மொத்த நிலுவை: <strong className="font-mono-num">{formatINR(metrics.totalOutstanding)}</strong>). இந்த அறிவிப்பு கிடைத்த 7 நாட்களுக்குள்
                    முழு நிலுவைத் தொகையையும் செலுத்தாவிடில் சட்டரீதியான நடவடிக்கை மேற்கொள்ளப்படும் என்பதைத் தெரிவித்துக்கொள்கிறோம்.
                  </p>
                ) : (
                  <p className="text-sm leading-relaxed text-slate-800 text-justify">
                    Subject: Final Demand Notice for Overdue Loan Account <strong className="font-mono-num">{loan.id}</strong> ({loan.loanType}).
                    Despite prior reminders, your installment dues of{' '}
                    <strong className="text-rose-700 font-mono-num">{formatINR(metrics.overdueAmount || metrics.totalOutstanding)}</strong> remain
                    unpaid for <strong className="text-rose-700 font-mono-num">{metrics.maxOverdueDays} day(s)</strong> (Total Outstanding:{' '}
                    <strong className="font-mono-num">{formatINR(metrics.totalOutstanding)}</strong>). You and your guarantor are hereby called upon
                    to remit the overdue dues within 7 days from the date of this notice, failing which recovery and legal proceedings shall be initiated at your cost.
                  </p>
                )}

                <div className="grid grid-cols-3 gap-3 text-center bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs">
                  <div>
                    <div className="text-slate-600">Overdue Dues</div>
                    <div className="text-base font-extrabold font-mono-num text-rose-700">
                      {formatINR(metrics.overdueAmount || metrics.totalOutstanding)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-600">Days Past Due</div>
                    <div className="text-base font-extrabold font-mono-num text-rose-700">
                      {metrics.maxOverdueDays} Days
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-600">Total Balance</div>
                    <div className="text-base font-extrabold font-mono-num text-slate-900">
                      {formatINR(metrics.totalOutstanding)}
                    </div>
                  </div>
                </div>

                <div className="pt-8 flex justify-end text-xs">
                  <div className="text-center border-t border-slate-400 pt-2 px-6">
                    <div className="font-bold">Authorized Recovery Officer</div>
                    <div className="text-slate-500">{company.name} ({branch.code})</div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
