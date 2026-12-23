import React, { useState } from 'react';
import { Upload, RotateCcw, Globe, Save, ShieldCheck, Lock, Layers } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { PageHeader } from '../components/CommonUI.jsx';
import { SUPPORTED_LANGUAGES } from '../utils/translations.js';
import { LOAN_TYPES } from '../utils/loanCalculator.js';
import { readFileAsOptimizedDataUrl } from '../utils/formatters.js';

const FINANCE_TYPE_META = [
  { key: LOAN_TYPES.DAILY, label: 'Daily Collection', desc: 'Thandal / Flat daily schedule (penalty disabled)' },
  { key: LOAN_TYPES.WEEKLY, label: 'Weekly EMI', desc: 'Fixed weekday collection with configurable late penalty' },
  { key: LOAN_TYPES.BIWEEKLY, label: 'Bi-Weekly EMI', desc: '14-day cycle installment engine' },
  { key: LOAN_TYPES.MONTHLY_EMI, label: 'Monthly EMI', desc: 'Reducing balance or flat monthly EMI engine' },
  { key: LOAN_TYPES.MONTHLY_INT, label: 'Monthly Interest', desc: 'Open principal monthly interest-only with grace period' },
];

export function CompanyProfilePage() {
  const { state, enabledLoanTypes, updateSettings, resetDemoData, authUser, showToast, t } = useApp();
  const [form, setForm] = useState(state.settings?.company || {});
  const [mcForm, setMcForm] = useState({
    disbursementThreshold: 50000,
    requireVoidApproval: true,
    managerApprovalPin: '9999',
    allowSelectiveDue: true,
    selectiveGuardMode: 'approval_required',
    ...(state.settings?.makerChecker || {}),
  });
  const [lockForm, setLockForm] = useState(
    state.settings?.auditLock || {
      enabled: true,
      lockedThroughDate: '',
    }
  );

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsOptimizedDataUrl(file, { maxDim: 512, quality: 0.78 });
      setForm((p) => ({ ...p, logo: dataUrl }));
    } catch {
      showToast('Unable to read logo image file', 'error');
    }
  };

  const handleToggleFinanceType = (loanType) => {
    const isActive = enabledLoanTypes.includes(loanType);
    if (isActive && enabledLoanTypes.length <= 1) {
      showToast('At least 1 finance type must remain enabled', 'error');
      return;
    }
    const allOrdered = Object.values(LOAN_TYPES);
    const next = isActive
      ? enabledLoanTypes.filter((lt) => lt !== loanType)
      : allOrdered.filter((lt) => enabledLoanTypes.includes(lt) || lt === loanType);
    updateSettings('enabledLoanTypes', next);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    updateSettings('company', form);
  };

  const handleGovernanceSave = (e) => {
    e.preventDefault();
    updateSettings('makerChecker', {
      ...mcForm,
      disbursementThreshold: Number(mcForm.disbursementThreshold || 50000),
    });
    updateSettings('auditLock', {
      enabled: Boolean(lockForm.lockedThroughDate),
      lockedThroughDate: lockForm.lockedThroughDate || '',
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('companyProfile')}
        subtitle="Configure organization identity, GST/License numbers, Maker–Checker controls & Audit Period Lock"
        secondaryActions={
          <button
            type="button"
            onClick={resetDemoData}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-[13.5px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Demo Data</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSubmit} className="xl:col-span-7 glass-panel rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-4 pb-4 border-b border-slate-200">
            {form.logo ? (
              <img src={form.logo} alt="Company Logo" className="h-16 w-16 object-contain rounded-xl border border-slate-200 p-1 bg-white" />
            ) : (
              <div className="h-16 w-16 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center font-bold text-slate-500">
                V360
              </div>
            )}
            <div>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg text-xs cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload Company Logo</span>
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
              <p className="text-xs text-slate-500 mt-1">Displayed on thermal receipts, passbooks, and loan agreements</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Legal Company Name *</label>
              <input type="text" required value={form.name || ''} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">App Brand Title</label>
              <input type="text" value={form.brandTitle || ''} onChange={(e) => setForm({ ...form, brandTitle: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">GST Number</label>
              <input type="text" value={form.gstNo || ''} onChange={(e) => setForm({ ...form, gstNo: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num bg-white" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">MFI / NBFC License No</label>
              <input type="text" value={form.licenseNo || ''} onChange={(e) => setForm({ ...form, licenseNo: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num bg-white" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Contact Phone</label>
              <input type="text" value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num bg-white" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Support Email</label>
              <input type="email" value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white" />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Registered Office Address</label>
            <textarea rows={2} value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white" />
          </div>

          <div className="pt-2">
            <button type="submit" className="inline-flex items-center gap-1.5 px-5 py-2.5 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer">
              <Save className="w-4 h-4" />
              <span>Save Company Profile</span>
            </button>
          </div>
        </form>

        {/* Right Column: Enabled Finance Types + Maker-Checker Governance & Audit Period Lock */}
        <div className="xl:col-span-5 space-y-6">
          <div className="glass-panel rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Layers className="w-4.5 h-4.5 text-[#2563EB]" />
                <span>Enabled Finance Types</span>
              </div>
              <span className="text-xs font-mono-num font-bold text-[#2563EB]">
                {enabledLoanTypes.length} / {FINANCE_TYPE_META.length} Active
              </span>
            </div>

            <div className="space-y-2.5">
              {FINANCE_TYPE_META.map((item) => {
                const checked = enabledLoanTypes.includes(item.key);
                const isLastActive = checked && enabledLoanTypes.length <= 1;
                return (
                  <label
                    key={item.key}
                    className={`flex items-start justify-between gap-3 p-3 rounded-xl border transition-colors cursor-pointer ${
                      checked
                        ? 'bg-blue-50/50 border-blue-200'
                        : 'bg-slate-50/70 border-slate-200 opacity-75'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-bold text-slate-900">{item.label}</div>
                      <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={isLastActive}
                      onChange={() => handleToggleFinanceType(item.key)}
                      title={isLastActive ? 'At least 1 finance type must stay enabled' : `Toggle ${item.label}`}
                      className="w-4.5 h-4.5 mt-0.5 accent-[#2563EB] shrink-0 cursor-pointer disabled:cursor-not-allowed"
                    />
                  </label>
                );
              })}
            </div>

            <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-lg p-2.5 leading-relaxed">
              Changes cascade immediately across Dashboard, Line Master, Loan Schemes, New Loan Entry, Collections, and Pending List. Historical loans and receipts of disabled types remain safely archived for reporting.
            </p>
          </div>

          <form onSubmit={handleGovernanceSave} className="glass-panel rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-2 font-bold text-slate-900 border-b border-slate-200 pb-3">
              <ShieldCheck className="w-4.5 h-4.5 text-[#2563EB]" />
              <span>Maker–Checker &amp; Audit Period Lock</span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Loan Disbursement Checker Threshold (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={mcForm.disbursementThreshold}
                  onChange={(e) => setMcForm({ ...mcForm, disbursementThreshold: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono-num font-bold"
                />
                <p className="text-xs text-slate-500 mt-1">
                  Non-SuperAdmin loan entries above this principal route to the Top-Bar Approvals Hub.
                </p>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Manager Approval PIN (Receipt Void)</label>
                <input
                  type="text"
                  maxLength={8}
                  value={mcForm.managerApprovalPin || ''}
                  onChange={(e) => setMcForm({ ...mcForm, managerApprovalPin: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono-num"
                />
              </div>

              <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(mcForm.requireVoidApproval)}
                  onChange={(e) => setMcForm({ ...mcForm, requireVoidApproval: e.target.checked })}
                  className="w-4 h-4 accent-[#2563EB]"
                />
                <span className="font-medium text-slate-800">Require Checker Approval or PIN to Void Receipts</span>
              </label>

              <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={mcForm.allowSelectiveDue !== false}
                    onChange={(e) => setMcForm({ ...mcForm, allowSelectiveDue: e.target.checked })}
                    className="w-4 h-4 accent-[#2563EB]"
                  />
                  <span className="font-medium text-slate-800">
                    Allow Selective Installment Payment (Pay Any Due)
                  </span>
                </label>

                {mcForm.allowSelectiveDue !== false && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Out-of-Order Payment Guard (When Earlier Dues Are Skipped)
                    </label>
                    <select
                      value={mcForm.selectiveGuardMode || 'approval_required'}
                      onChange={(e) => setMcForm({ ...mcForm, selectiveGuardMode: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white text-xs font-medium"
                    >
                      <option value="all_staff">Allow All Staff (Log in Activity Audit Trail)</option>
                      <option value="approval_required">
                        Collectors Require Checker Approval (Approvals Hub)
                      </option>
                      <option value="manager_only">Restrict Out-of-Order Skipping to Manager / SuperAdmin</option>
                    </select>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Lock className="w-4 h-4 text-amber-600" />
                <span>Month / Audit Period Freeze</span>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Lock Entries On or Before Date</label>
                <input
                  type="date"
                  value={lockForm.lockedThroughDate || ''}
                  onChange={(e) => setLockForm({ ...lockForm, lockedThroughDate: e.target.value })}
                  disabled={authUser?.role !== 'SuperAdmin' && authUser?.role !== 'Manager'}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono-num"
                />
                <p className="text-xs text-slate-500 mt-1">
                  Prevents backdated collections, disbursements, or voucher edits on locked dates. Clear date to unlock.
                </p>
              </div>
            </div>

            <button type="submit" className="w-full inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-[13.5px] font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer">
              <Save className="w-4 h-4" />
              <span>Save Governance &amp; Audit Lock</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export function PrefixSettingsPage() {
  const { state, updateSettings, t } = useApp();
  const [form, setForm] = useState(state.settings?.prefixes || {});

  const fields = [
    { key: 'customer', label: 'Customer ID Prefix' },
    { key: 'daily', label: 'Daily Loan Prefix' },
    { key: 'weekly', label: 'Weekly Loan Prefix' },
    { key: 'biweekly', label: 'Biweekly Loan Prefix' },
    { key: 'monthlyEmi', label: 'Monthly EMI Prefix' },
    { key: 'monthlyInt', label: 'Monthly Interest Prefix' },
    { key: 'receipt', label: 'Collection Receipt Prefix' },
  ];

  const handleSave = (e) => {
    e.preventDefault();
    updateSettings('prefixes', form);
  };

  return (
    <div>
      <PageHeader title={t('prefixSettings')} subtitle="Customize automatic document numbering prefixes across all modules" />
      <form onSubmit={handleSave} className="glass-panel rounded-xl p-6 max-w-2xl space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {fields.map((f) => (
            <div key={f.key}>
              <label className="block font-medium text-slate-700 mb-1">{f.label}</label>
              <input
                type="text"
                required
                value={form[f.key] || ''}
                onChange={(e) => setForm({ ...form, [f.key]: e.target.value.toUpperCase() })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num uppercase"
              />
              <div className="text-xs text-slate-400 mt-0.5 font-mono-num">
                Preview: {(form[f.key] || '')}0001
              </div>
            </div>
          ))}
        </div>
        <button type="submit" className="inline-flex items-center gap-1.5 px-5 py-2.5 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer">
          <Save className="w-4 h-4" />
          <span>Save Prefixes</span>
        </button>
      </form>
    </div>
  );
}

export function MultiLanguagePage() {
  const { state, setLanguage, t } = useApp();
  const current = state.settings?.language || 'en';

  const descriptions = {
    en: 'Default commercial banking terminology',
    ta: 'தமிழ் இடைமுகம் — கிளை, வாடிக்கையாளர், வசூல்',
    ml: 'മലയാളം ഇന്റർഫേസ് — വായ്പ, കളക്ഷൻ, റിപ്പോർട്ടുകൾ',
    te: 'తెలుగు ఇంటర్‌ఫేస్ — రుణం, కలెక్షన్, ఖాతాలు',
    kn: 'ಕನ್ನಡ ಇಂಟರ್‌ಫೇಸ್ — ಸಾಲ, ಸಂಗ್ರಹ, ವರದಿಗಳು',
    hi: 'हिन्दी इंटरफ़ेस — लोन, वसूली, रिपोर्ट और खाते',
  };

  return (
    <div>
      <PageHeader
        title={t('multiLanguage')}
        subtitle="Switch Vasool360 interface & WhatsApp reminders across all 6 Indian languages"
      />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 max-w-4xl">
        {SUPPORTED_LANGUAGES.map((lang) => (
          <button
            key={lang.code}
            type="button"
            onClick={() => setLanguage(lang.code)}
            className={`p-5 rounded-xl border text-left transition-all cursor-pointer ${
              current === lang.code
                ? 'bg-blue-50/80 border-[#2563EB] ring-2 ring-blue-500/20 backdrop-blur-md'
                : 'glass-panel hover:bg-white'
            }`}
          >
            <div className="flex items-center justify-between">
              <div className="text-base font-bold text-slate-900">
                {lang.native} <span className="text-xs font-normal text-slate-500">({lang.label})</span>
              </div>
              <Globe className={`w-4 h-4 ${current === lang.code ? 'text-[#2563EB]' : 'text-slate-400'}`} />
            </div>
            <p className="text-xs text-slate-500 mt-1.5">{descriptions[lang.code]}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

export function ReceiptDesignPage() {
  const { state, updateSettings, t } = useApp();
  const [form, setForm] = useState(state.settings?.receiptDesign || {});
  const company = state.settings?.company || {};

  const handleSave = (e) => {
    e.preventDefault();
    updateSettings('receiptDesign', form);
  };

  return (
    <div>
      <PageHeader title={t('receiptDesign')} subtitle="Customize 54mm / 80mm thermal and A4 collection receipt layout with live preview" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleSave} className="lg:col-span-6 glass-panel rounded-xl p-5 space-y-4">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Default Paper Format</label>
            <select value={form.paperSize || '80mm'} onChange={(e) => setForm({ ...form, paperSize: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
              <option value="54mm">54mm Thermal Roll</option>
              <option value="80mm">80mm Thermal Roll</option>
              <option value="A4">A4 Standard Sheet</option>
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Header Title</label>
            <input type="text" value={form.headerText || ''} onChange={(e) => setForm({ ...form, headerText: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Footer Terms</label>
            <textarea rows={2} value={form.footerTerms || ''} onChange={(e) => setForm({ ...form, footerTerms: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Signature Label</label>
            <input type="text" value={form.signatureLabel || ''} onChange={(e) => setForm({ ...form, signatureLabel: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div className="flex items-center gap-6 pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={Boolean(form.showLogo)} onChange={(e) => setForm({ ...form, showLogo: e.target.checked })} className="accent-[#2563EB]" />
              <span>Show Company Logo</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={Boolean(form.showSignature)} onChange={(e) => setForm({ ...form, showSignature: e.target.checked })} className="accent-[#2563EB]" />
              <span>Show Signature Line</span>
            </label>
          </div>
          <button type="submit" className="inline-flex items-center gap-1.5 px-5 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer">
            <Save className="w-4 h-4" />
            <span>Save Receipt Design</span>
          </button>
        </form>

        <div className="lg:col-span-6 bg-slate-100 border border-slate-200 rounded-xl p-6 flex items-center justify-center">
          <div className={`${form.paperSize === '54mm' ? 'w-[230px]' : 'w-[310px]'} bg-white border border-slate-300 shadow-sm p-5 font-mono-num text-xs`}>
            <div className="text-center border-b border-dashed border-slate-300 pb-2 mb-2">
              {form.showLogo && company.logo && <img src={company.logo} alt="" className="h-8 mx-auto mb-1 object-contain" />}
              <div className="font-bold text-xs uppercase">{company.name}</div>
              <div className="text-[11px] text-slate-500">{company.phone}</div>
              <div className="mt-1.5 pt-1 border-t border-dashed border-slate-300 font-semibold">{form.headerText}</div>
            </div>
            <div className="space-y-1 border-b border-dashed border-slate-300 pb-2 mb-2">
              <div className="flex justify-between"><span>Receipt:</span><span>RCP-0009</span></div>
              <div className="flex justify-between"><span>Customer:</span><span>Muruganandam S</span></div>
              <div className="flex justify-between"><span>Loan ID:</span><span>DLY-0001</span></div>
              <div className="flex justify-between font-bold text-sm pt-1"><span>TOTAL PAID:</span><span>₹300</span></div>
            </div>
            {form.showSignature && (
              <div className="pt-5 text-right">
                <span className="border-t border-slate-400 pt-0.5 px-2 text-[11px] text-slate-600">{form.signatureLabel}</span>
              </div>
            )}
            <p className="text-[11px] text-slate-500 text-center mt-3">{form.footerTerms}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LoanAppDesignPage() {
  const { state, updateSettings, t } = useApp();
  const [form, setForm] = useState(state.settings?.loanAppDesign || {});
  const company = state.settings?.company || {};

  const handleSave = (e) => {
    e.preventDefault();
    updateSettings('loanAppDesign', form);
  };

  return (
    <div>
      <PageHeader title={t('loanAppDesign')} subtitle="Customize printable loan agreement header, terms & witness blocks with live preview" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleSave} className="lg:col-span-5 glass-panel rounded-xl p-5 space-y-4">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Agreement Title</label>
            <input type="text" value={form.headerTitle || ''} onChange={(e) => setForm({ ...form, headerTitle: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Jurisdiction / Sub-Header</label>
            <input type="text" value={form.subHeader || ''} onChange={(e) => setForm({ ...form, subHeader: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Terms & Conditions</label>
            <textarea rows={6} value={form.termsText || ''} onChange={(e) => setForm({ ...form, termsText: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div className="flex flex-col gap-2">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={Boolean(form.showGuarantorBlock)} onChange={(e) => setForm({ ...form, showGuarantorBlock: e.target.checked })} className="accent-[#2563EB]" />
              <span>Include Guarantor Block</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={Boolean(form.showWitnessBlock)} onChange={(e) => setForm({ ...form, showWitnessBlock: e.target.checked })} className="accent-[#2563EB]" />
              <span>Include Authorized Officer Signature</span>
            </label>
          </div>
          <button type="submit" className="inline-flex items-center gap-1.5 px-5 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer">
            <Save className="w-4 h-4" />
            <span>Save Agreement Template</span>
          </button>
        </form>

        <div className="lg:col-span-7 bg-slate-100 border border-slate-200 rounded-xl p-6">
          <div className="bg-white border border-slate-300 p-6 text-xs space-y-4">
            <div className="flex justify-between border-b-2 border-slate-900 pb-2">
              <div>
                <div className="font-bold text-sm">{company.name}</div>
                <div className="text-slate-500">{company.address}</div>
              </div>
              <div className="text-right font-mono-num">
                <div className="font-semibold">DLY-0001</div>
                <div className="text-slate-500">Sample Preview</div>
              </div>
            </div>
            <div className="text-center">
              <div className="font-bold text-xs uppercase">{form.headerTitle}</div>
              <div className="text-[11px] text-slate-500">{form.subHeader}</div>
            </div>
            {form.showGuarantorBlock && (
              <div className="border border-slate-200 p-2.5 rounded">
                <div className="font-semibold mb-1">Guarantor Declaration</div>
                <div className="text-slate-500">Name: Subramanian S · Mobile: 9840100199 · Relation: Brother</div>
              </div>
            )}
            <div className="border border-slate-200 p-2.5 rounded">
              <div className="font-semibold mb-1">Terms & Conditions</div>
              <p className="whitespace-pre-line text-slate-600 leading-relaxed text-[11px]">{form.termsText}</p>
            </div>
            <div className={`grid ${form.showWitnessBlock ? 'grid-cols-3' : 'grid-cols-2'} gap-4 pt-8 text-center text-[11px] text-slate-500`}>
              <div className="border-t border-slate-400 pt-1">Borrower</div>
              {form.showGuarantorBlock && <div className="border-t border-slate-400 pt-1">Guarantor</div>}
              {form.showWitnessBlock && <div className="border-t border-slate-400 pt-1">Authorized Officer</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
