import React, { useMemo, useRef, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import {
  Eye,
  Edit2,
  Trash2,
  Users,
  Upload,
  MapPin,
  ShieldCheck,
  Download,
  Printer,
  FileSpreadsheet,
  PenTool,
  IdCard,
  ShieldAlert,
  ArrowRightLeft,
  QrCode,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { ActionMenu, EmptyState, Modal, PageHeader, StatusIndicator } from '../components/CommonUI.jsx';
import { TableToolbar } from '../components/TableToolbar.jsx';
import { QRCodeBox } from '../components/QRCodeBox.jsx';
import {
  calculateAgeFromDOB,
  exportToCSV,
  formatDateDisplay,
  formatINR,
  formatNextCode,
  getTodayISO,
  parseCSVText,
  readFileAsOptimizedDataUrl,
  validateAadhaar,
  validateMobile,
  validatePAN,
} from '../utils/formatters.js';
import { getLoanMetrics } from '../utils/loanCalculator.js';
import { getNameSuggestions, NAME_SCRIPT_MAPS, transliterateName } from '../utils/nameTransliteration.js';

export function CustomerPage({ onOpenPassbookQR }) {
  const {
    state,
    addCustomer,
    addCustomersBulk,
    updateCustomer,
    toggleCustomerBlacklist,
    transferBranch,
    deleteCustomer,
    showToast,
    t,
  } = useApp();
  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [lineFilter, setLineFilter] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importPreview, setImportPreview] = useState([]);
  const [editing, setEditing] = useState(null);
  const [viewingCustomer, setViewingCustomer] = useState(null);
  const [blacklistTarget, setBlacklistTarget] = useState(null);
  const [blacklistReason, setBlacklistReason] = useState('');
  const [transferTarget, setTransferTarget] = useState(null);
  const [transferForm, setTransferForm] = useState({ targetBranchId: '', targetLineId: '', reason: '' });
  const [errors, setErrors] = useState({});
  const [locating, setLocating] = useState(false);
  const [nameLanguage, setNameLanguage] = useState('ta');
  const [nameSuggestions, setNameSuggestions] = useState([]);
  const [nameSuggestionsOpen, setNameSuggestionsOpen] = useState(false);
  const [nameRomanDraft, setNameRomanDraft] = useState('');
  const [addressLanguage, setAddressLanguage] = useState('ta');
  const [addressRomanDraft, setAddressRomanDraft] = useState('');
  const csvInputRef = useRef(null);

  const emptyForm = {
    name: '',
    mobile: '',
    altMobile: '',
    aadhaar: '',
    pan: '',
    dob: '',
    gender: 'Male',
    customerType: 'Individual',
    referredBy: '',
    address: '',
    branchId: state.branches[0]?.id || '',
    lineId: state.lines[0]?.id || '',
    lat: '',
    lng: '',
    photo: '',
    idProof: '',
    signature: '',
    guarantorName: '',
    guarantorMobile: '',
    guarantorRelation: 'Spouse',
  };

  const [form, setForm] = useState(emptyForm);

  const liveNameSuggestions = useMemo(() => {
    if (!nameSuggestionsOpen || editing || !NAME_SCRIPT_MAPS[nameLanguage] || !nameRomanDraft.trim() || !form.name.trim()) return [];
    return [...new Set([...nameSuggestions, form.name])].slice(0, 3);
  }, [editing, form.name, nameLanguage, nameRomanDraft, nameSuggestions, nameSuggestionsOpen]);

  const updateNameFromRoman = (sourceName) => {
    const translatedName = transliterateName(sourceName, nameLanguage);
    setNameRomanDraft(sourceName);
    setForm((prev) => ({ ...prev, name: translatedName }));
    setNameSuggestions(getNameSuggestions(sourceName, translatedName, nameLanguage));
    setNameSuggestionsOpen(true);
  };

  const nextIdPreview = useMemo(() => {
    const prefix = state.settings?.prefixes?.customer || 'CUS-';
    return formatNextCode(prefix, state.customers, 'id', 4);
  }, [state.customers, state.settings?.prefixes?.customer]);

  const filtered = useMemo(() => {
    return (state.customers || []).filter((c) => {
      if (branchFilter !== 'ALL' && c.branchId !== branchFilter) return false;
      if (lineFilter !== 'ALL' && c.lineId !== lineFilter) return false;
      if (fromDate && c.createdAt && c.createdAt < fromDate) return false;
      if (toDate && c.createdAt && c.createdAt > toDate) return false;
      const q = search.toLowerCase();
      return (
        c.id.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.mobile.includes(q) ||
        (c.aadhaar || '').includes(q)
      );
    });
  }, [state.customers, search, branchFilter, lineFilter, fromDate, toDate]);

  const openCreate = () => {
    setEditing(null);
    setErrors({});
    setNameLanguage('ta');
    setNameSuggestions([]);
    setNameSuggestionsOpen(false);
    setNameRomanDraft('');
    setAddressLanguage('ta');
    setAddressRomanDraft('');
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setErrors({});
    setNameSuggestions([]);
    setNameSuggestionsOpen(false);
    const existingName = c.name || '';
    const existingScript = Object.entries(NAME_SCRIPT_MAPS).find(([, script]) => script.range.test(existingName))?.[0];
    setNameLanguage(existingScript || 'en');
    setNameRomanDraft('');
    const existingAddress = c.address || '';
    const existingAddressScript = Object.entries(NAME_SCRIPT_MAPS).find(([, script]) => script.range.test(existingAddress))?.[0];
    setAddressLanguage(existingAddressScript || 'en');
    setAddressRomanDraft('');
    setForm({ ...emptyForm, ...c });
    setModalOpen(true);
  };

  const handleFileUpload = (field) => async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsOptimizedDataUrl(file, { maxDim: 960, quality: 0.72 });
      setForm((prev) => ({ ...prev, [field]: dataUrl }));
    } catch {
      showToast('Unable to read image file', 'error');
    }
  };

  const handleCSVSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = parseCSVText(reader.result);
          const mapped = parsed.map((row) => ({
            name: row.name || row['customer name'] || '',
            mobile: row.mobile || row.phone || '',
            aadhaar: row.aadhaar || '',
            pan: row.pan || '',
            address: row.address || '',
            branchId: row.branchid || row.branch || state.branches[0]?.id || '',
            lineId: row.lineid || row.line || state.lines[0]?.id || '',
            lat: row.lat || '',
            lng: row.lng || '',
            guarantorName: row.guarantor || row.guarantorname || '',
            guarantorMobile: row.guarantormobile || '',
          }));
          setImportPreview(mapped.filter((m) => m.name && m.mobile));
        } catch {
          showToast('Unable to parse CSV file', 'error');
        }
      };
      reader.onerror = () => showToast('Unable to read CSV file', 'error');
      reader.readAsText(file);
    } catch {
      showToast('CSV import error', 'error');
    }
  };

  const handleDownloadSampleCSV = () => {
    exportToCSV(
      'vasool360-customer-import-template.csv',
      ['name', 'mobile', 'aadhaar', 'pan', 'address', 'branchId', 'lineId', 'lat', 'lng', 'guarantorName', 'guarantorMobile'],
      []
    );
  };

  const handleConfirmImport = async () => {
    if (importPreview.length === 0) return;
    await addCustomersBulk(importPreview);
    setImportPreview([]);
    setImportOpen(false);
    if (csvInputRef.current) csvInputRef.current.value = '';
  };

  const handleExportCustomers = () => {
    exportToCSV(
      `vasool360-customers-${getTodayISO()}.csv`,
      ['Cust ID', 'Created Date', 'Name', 'Mobile', 'Alt Mobile', 'Aadhaar', 'PAN', 'Branch', 'Line', 'Latitude', 'Longitude', 'Address', 'Guarantor'],
      filtered.map((c) => [
        c.id,
        c.createdAt || '',
        c.name,
        c.mobile,
        c.altMobile || '',
        c.aadhaar,
        c.pan || '',
        state.branches.find((b) => b.id === c.branchId)?.name || c.branchId,
        state.lines.find((l) => l.id === c.lineId)?.name || c.lineId,
        c.lat || '',
        c.lng || '',
        c.address,
        `${c.guarantorName || ''} (${c.guarantorMobile || ''})`,
      ])
    );
    showToast('Customers exported to CSV');
  };

  const captureGPS = () => {
    if (!navigator.geolocation) {
      showToast('GPS not supported on this browser; enter coordinates manually', 'error');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6),
        }));
        setLocating(false);
        showToast('GPS coordinates captured');
      },
      () => {
        setLocating(false);
        setForm((prev) => ({
          ...prev,
          lat: prev.lat || '13.082700',
          lng: prev.lng || '80.270700',
        }));
        showToast('Default Chennai coordinates filled for edit');
      },
      { timeout: 6000 }
    );
  };

  const handleSave = (e) => {
    e.preventDefault();
    const errs = {};
    if (!validateMobile(form.mobile)) errs.mobile = 'Enter valid 10-digit Indian mobile number';
    if (!validateAadhaar(form.aadhaar)) errs.aadhaar = 'Aadhaar must be exactly 12 digits';
    if (!validatePAN(form.pan)) errs.pan = 'Invalid PAN format (e.g. ABCDE1234F)';
    if (form.guarantorMobile && !validateMobile(form.guarantorMobile)) {
      errs.guarantorMobile = 'Enter valid 10-digit guarantor mobile';
    }
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    const payload = { ...form, pan: (form.pan || '').toUpperCase().trim() };
    if (editing) {
      updateCustomer(editing.id, payload);
    } else {
      addCustomer(payload);
    }
    setModalOpen(false);
  };

  const viewLoansForCustomer = useMemo(() => {
    if (!viewingCustomer) return [];
    return (state.loans || []).filter((l) => l.customerId === viewingCustomer.id);
  }, [viewingCustomer, state.loans]);

  // Customer Credit Score & Repayment History Analytics Computation
  const creditAnalytics = useMemo(() => {
    if (!viewingCustomer) return null;
    const today = getTodayISO();
    const loans = viewLoansForCustomer;
    let totalDueToDate = 0;
    let paidInstallments = 0;
    let onTimeCount = 0;
    let partialCount = 0;
    let overdueCount = 0;
    let totalPaidAmt = 0;
    let totalOverdueAmt = 0;
    let maxLateDays = 0;
    let closedCount = 0;

    loans.forEach((loan) => {
      if (loan.status === 'Closed') closedCount += 1;
      const m = getLoanMetrics(loan, today);
      totalPaidAmt += m.totalPaid;
      totalOverdueAmt += m.overdueAmount;
      if (m.maxOverdueDays > maxLateDays) maxLateDays = m.maxOverdueDays;

      (loan.schedule || []).forEach((s) => {
        if (s.dueDate <= today || s.status === 'Paid' || s.status === 'Partial') {
          totalDueToDate += 1;
          if (s.status === 'Paid') {
            paidInstallments += 1;
            if (!s.paidDate || s.paidDate <= s.dueDate) onTimeCount += 1;
          } else if (s.status === 'Partial') {
            partialCount += 1;
          } else if (s.dueDate < today) {
            overdueCount += 1;
          }
        }
      });
    });

    const onTimeRate = totalDueToDate > 0 ? Math.round((paidInstallments / totalDueToDate) * 100) : 100;
    let score = 740;
    if (loans.length === 0) {
      score = 680;
    } else {
      score = Math.round(
        520 +
          onTimeRate * 3.0 +
          Math.min(60, closedCount * 25) -
          Math.min(180, overdueCount * 14 + maxLateDays * 4)
      );
      score = Math.max(300, Math.min(900, score));
    }

    let tier = 'Good';
    let tierColor = 'text-[#2563EB]';
    let barColor = 'bg-[#2563EB]';
    if (score >= 780) {
      tier = 'Excellent';
      tierColor = 'text-emerald-700';
      barColor = 'bg-emerald-500';
    } else if (score >= 660) {
      tier = 'Good';
      tierColor = 'text-[#2563EB]';
      barColor = 'bg-[#2563EB]';
    } else if (score >= 550) {
      tier = 'Fair';
      tierColor = 'text-amber-700';
      barColor = 'bg-amber-500';
    } else {
      tier = 'High Risk';
      tierColor = 'text-rose-700';
      barColor = 'bg-rose-500';
    }

    const chartData = [
      { label: 'Paid', count: paidInstallments },
      { label: 'On-Time', count: onTimeCount },
      { label: 'Partial', count: partialCount },
      { label: 'Overdue', count: overdueCount },
    ];

    return {
      score,
      tier,
      tierColor,
      barColor,
      pct: Math.round(((score - 300) / 600) * 100),
      onTimeRate,
      paidInstallments,
      overdueCount,
      totalPaidAmt,
      totalOverdueAmt,
      closedCount,
      chartData,
    };
  }, [viewingCustomer, viewLoansForCustomer]);

  return (
    <div>
      <PageHeader
        title={t('customer')}
        subtitle="KYC verified borrowers with Photo, ID Proof, Signature, GPS coordinates, credit scores & bulk import/export"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by Customer ID, name, mobile, or Aadhaar..."
        primaryActionLabel={t('create')}
        onPrimaryAction={openCreate}
        secondaryActions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-[13.5px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[#2563EB]" />
              <span>{t('importCsv')}</span>
            </button>
            <button
              type="button"
              onClick={handleExportCustomers}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-[13.5px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Download className="w-4 h-4 text-emerald-600" />
              <span>{t('exportCsv')}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-[13.5px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-4 h-4 text-slate-600" />
              <span>{t('print')}</span>
            </button>
          </div>
        }
        filters={
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-3 py-2 text-[13.5px] font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="ALL">All Branches</option>
              {state.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <select
              value={lineFilter}
              onChange={(e) => setLineFilter(e.target.value)}
              className="px-3 py-2 text-[13.5px] font-medium bg-slate-50 border border-slate-200 rounded-lg text-slate-700"
            >
              <option value="ALL">All Lines</option>
              {state.lines.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
        }
      />

      <TableToolbar
        fromDate={fromDate}
        toDate={toDate}
        onDateChange={(f, tVal) => {
          setFromDate(f);
          setToDate(tVal);
        }}
        onExportCSV={handleExportCustomers}
        onImportRows={(rows) => {
          const mapped = rows
            .map((row) => ({
              name: row.name || row['customer name'] || '',
              mobile: row.mobile || row.phone || '',
              aadhaar: row.aadhaar || '',
              pan: row.pan || '',
              address: row.address || '',
              branchId: row.branchid || row.branch || state.branches[0]?.id || '',
              lineId: row.lineid || row.line || state.lines[0]?.id || '',
              lat: row.lat || '',
              lng: row.lng || '',
              guarantorName: row.guarantor || row.guarantorname || '',
              guarantorMobile: row.guarantormobile || '',
            }))
            .filter((m) => m.name && m.mobile);
          if (mapped.length > 0) addCustomersBulk(mapped);
        }}
        onDownloadSampleCSV={handleDownloadSampleCSV}
        importTitle="Import Customers via CSV"
        importSubtitle="Headers: name, mobile, aadhaar, pan, address, branchId, lineId, lat, lng"
      />

      <div className="glass-panel rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No customers found"
            description="Register borrowers with Aadhaar/PAN KYC, GPS location, and guarantor details."
            actionLabel="Add Customer"
            onAction={openCreate}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="text-left px-4 py-3">Cust ID</th>
                  <th className="text-left px-4 py-3">Customer Name</th>
                  <th className="text-left px-4 py-3">Mobile</th>
                  <th className="text-left px-4 py-3">Aadhaar / PAN</th>
                  <th className="text-left px-4 py-3">Branch / Line</th>
                  <th className="text-left px-4 py-3">KYC / GPS</th>
                  <th className="text-right px-4 py-3">Active Loans</th>
                  <th className="text-right px-4 py-3 no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => {
                  const br = state.branches.find((b) => b.id === c.branchId);
                  const ln = state.lines.find((l) => l.id === c.lineId);
                  const activeCount = state.loans.filter(
                    (l) => l.customerId === c.id && l.status !== 'Closed'
                  ).length;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono-num font-bold text-[#2563EB] whitespace-nowrap">
                        <div>{c.id}</div>
                        <div className="text-[11px] font-normal text-slate-400">
                          {formatDateDisplay(c.createdAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {c.photo ? (
                            <img
                              src={c.photo}
                              alt={c.name}
                              className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-blue-50 text-[#2563EB] font-bold flex items-center justify-center shrink-0 text-xs">
                              {c.name.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                              <span>{c.name}</span>
                              {c.isBlacklisted && (
                                <span
                                  title={c.blacklistReason || 'Blacklisted'}
                                  className="text-[11px] font-bold text-rose-700 bg-rose-100 px-1.5 py-0.5 rounded"
                                >
                                  BLACKLISTED
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 max-w-[200px] truncate">{c.address}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono-num text-slate-700">
                        <div>{c.mobile}</div>
                        {c.altMobile && <div className="text-xs text-slate-400">{c.altMobile}</div>}
                      </td>
                      <td className="px-4 py-3 font-mono-num text-slate-600">
                        <div>{c.aadhaar}</div>
                        {c.pan && <div className="text-xs text-slate-400">{c.pan}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">{br?.name || c.branchId}</div>
                        <div className="text-xs text-slate-500">{ln?.name || c.lineId}</div>
                      </td>
                      <td className="px-4 py-3 font-mono-num text-xs text-slate-600">
                        <div>{c.lat && c.lng ? `${c.lat}, ${c.lng}` : 'No GPS'}</div>
                        <div className="text-[11px] text-slate-400">
                          {c.idProof ? 'ID ✓' : 'ID —'} · {c.signature ? 'Sign ✓' : 'Sign —'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-bold text-slate-900">
                        {activeCount}
                      </td>
                      <td className="px-4 py-3 text-right no-print">
                        <ActionMenu
                          items={[
                            {
                              label: 'View Profile & Credit Score',
                              icon: Eye,
                              onClick: () => setViewingCustomer(c),
                            },
                            ...(onOpenPassbookQR
                              ? [
                                  {
                                    label: 'Passbook & QR Code',
                                    icon: QrCode,
                                    onClick: () => onOpenPassbookQR(c.id),
                                  },
                                ]
                              : []),
                            { label: 'Edit Customer', icon: Edit2, onClick: () => openEdit(c) },
                            {
                              label: 'Branch Transfer',
                              icon: ArrowRightLeft,
                              onClick: () => {
                                setTransferTarget(c);
                                setTransferForm({
                                  targetBranchId: c.branchId,
                                  targetLineId: c.lineId,
                                  reason: '',
                                });
                              },
                            },
                            {
                              label: c.isBlacklisted ? 'Remove Blacklist Flag' : 'Flag as Blacklisted',
                              icon: ShieldAlert,
                              danger: !c.isBlacklisted,
                              onClick: () => {
                                setBlacklistTarget(c);
                                setBlacklistReason(c.blacklistReason || '');
                              },
                            },
                            {
                              label: 'Delete Customer',
                              icon: Trash2,
                              danger: true,
                              onClick: () => deleteCustomer(c.id),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Bulk CSV Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Customers via CSV / Excel"
        subtitle="Upload CSV with headers: name, mobile, aadhaar, pan, address, branchId, lineId, lat, lng"
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={handleDownloadSampleCSV}
              className="mr-auto inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-semibold text-[#2563EB] bg-blue-50 rounded-lg hover:bg-blue-100 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Download Sample CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={importPreview.length === 0}
              onClick={handleConfirmImport}
              className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] disabled:opacity-40 hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              Import {importPreview.length} Customers
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="border-2 border-dashed border-slate-300 rounded-xl p-6 text-center bg-slate-50">
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCSVSelect}
              className="block mx-auto text-sm text-slate-600"
            />
            <p className="text-xs text-slate-500 mt-2">
              Export your Excel sheet as <strong>.csv</strong> and select it above to preview before importing.
            </p>
          </div>
          {importPreview.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="text-left px-3 py-2">Name</th>
                    <th className="text-left px-3 py-2">Mobile</th>
                    <th className="text-left px-3 py-2">Aadhaar</th>
                    <th className="text-left px-3 py-2">Branch / Line</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {importPreview.map((r, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 font-semibold">{r.name}</td>
                      <td className="px-3 py-2 font-mono-num">{r.mobile}</td>
                      <td className="px-3 py-2 font-mono-num">{r.aadhaar}</td>
                      <td className="px-3 py-2 font-mono-num">{r.branchId} / {r.lineId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </Modal>

      {/* Create / Edit Customer Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Customer — ${editing.id}` : `New Customer (${nextIdPreview})`}
        subtitle="Aadhaar, Mobile, PAN, Photo, ID Proof, Digital Signature & GPS Coordinates"
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="customer-form"
              className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              {editing ? 'Save Changes' : 'Register Customer'}
            </button>
          </>
        }
      >
        <form id="customer-form" onSubmit={handleSave} className="space-y-5 text-[13.5px]">
          {/* Photo, ID Proof, Signature Upload Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-4 border-b border-slate-200">
            <div className="border border-slate-200 rounded-xl p-3 flex items-center gap-3 bg-slate-50/70">
              {form.photo ? (
                <img src={form.photo} alt="Borrower" className="w-12 h-12 rounded-lg object-cover border border-slate-200" />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-400">
                  <Users className="w-5 h-5" />
                </div>
              )}
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-medium rounded-lg text-xs cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Photo</span>
                <input type="file" accept="image/*" onChange={handleFileUpload('photo')} className="hidden" />
              </label>
            </div>

            <div className="border border-slate-200 rounded-xl p-3 flex items-center gap-3 bg-slate-50/70">
              {form.idProof ? (
                <img src={form.idProof} alt="ID Proof" className="w-12 h-12 rounded-lg object-cover border border-slate-200" />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-400">
                  <IdCard className="w-5 h-5" />
                </div>
              )}
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-medium rounded-lg text-xs cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>ID Proof</span>
                <input type="file" accept="image/*" onChange={handleFileUpload('idProof')} className="hidden" />
              </label>
            </div>

            <div className="border border-slate-200 rounded-xl p-3 flex items-center gap-3 bg-slate-50/70">
              {form.signature ? (
                <img src={form.signature} alt="Signature" className="w-12 h-12 rounded-lg object-contain bg-white border border-slate-200 p-1" />
              ) : (
                <div className="w-12 h-12 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-400">
                  <PenTool className="w-5 h-5" />
                </div>
              )}
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-medium rounded-lg text-xs cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Signature</span>
                <input type="file" accept="image/*" onChange={handleFileUpload('signature')} className="hidden" />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <div className="mb-1 flex items-center justify-between gap-2">
                <label htmlFor="customer-full-name" className="font-medium text-slate-700">Full Name *</label>
                <select
                  aria-label="Name input language"
                  value={nameLanguage}
                  onChange={(e) => {
                    const nextLanguage = e.target.value;
                    const sourceName = nameRomanDraft || form.name;
                    setNameLanguage(nextLanguage);
                    if (NAME_SCRIPT_MAPS[nextLanguage] && !editing) {
                      setNameSuggestionsOpen(true);
                      setNameRomanDraft(sourceName);
                      setForm((prev) => ({ ...prev, name: transliterateName(sourceName, nextLanguage) }));
                      setNameSuggestions(getNameSuggestions(sourceName, transliterateName(sourceName, nextLanguage), nextLanguage));
                    } else {
                      setNameRomanDraft(sourceName);
                      setNameSuggestions([]);
                      setNameSuggestionsOpen(false);
                      if (!editing && sourceName) {
                        setForm((prev) => ({ ...prev, name: sourceName }));
                      }
                    }
                  }}
                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:outline-none focus:border-[#2563EB]"
                >
                  <option value="ta">தமிழ்</option>
                  <option value="ml">മലയാളം</option>
                  <option value="hi">हिन्दी</option>
                  <option value="kn">ಕನ್ನಡ</option>
                  <option value="te">తెలుగు</option>
                  <option value="en">English</option>
                </select>
              </div>
              <div className="relative">
                <input
                  id="customer-full-name"
                  type="text"
                  required
                  lang={nameLanguage}
                  value={form.name}
                  onChange={(e) => {
                    if (NAME_SCRIPT_MAPS[nameLanguage] && !editing) {
                      updateNameFromRoman(e.target.value);
                    } else {
                      setForm({ ...form, name: e.target.value });
                      setNameRomanDraft(e.target.value);
                      setNameSuggestions([]);
                      setNameSuggestionsOpen(false);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (!NAME_SCRIPT_MAPS[nameLanguage] || editing) return;
                    if (e.key === 'Backspace' || e.key === 'Delete') {
                      e.preventDefault();
                      const nextSource = e.ctrlKey || e.metaKey ? '' : nameRomanDraft.slice(0, -1);
                      updateNameFromRoman(nextSource);
                    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                      e.preventDefault();
                      const nextSource = `${nameRomanDraft}${e.key}`;
                      updateNameFromRoman(nextSource);
                    }
                  }}
                  onPaste={(e) => {
                    if (!NAME_SCRIPT_MAPS[nameLanguage] || editing) return;
                    e.preventDefault();
                    const pastedText = e.clipboardData.getData('text');
                    const nextSource = `${nameRomanDraft}${pastedText}`;
                    updateNameFromRoman(nextSource);
                  }}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 focus:outline-none focus:border-[#2563EB]"
                />
                {liveNameSuggestions.length > 0 && (
                  <div
                    className="absolute left-0 top-full z-30 mt-1 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
                    role="listbox"
                    aria-label={nameLanguage === 'ta' ? 'Tamil name suggestions' : 'Name spelling suggestions'}
                  >
                    <div className="border-b border-slate-100 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      {nameLanguage === 'ta' ? 'Tamil name suggestions' : 'Name suggestions'}
                    </div>
                    {liveNameSuggestions.map((suggestion, index) => (
                      <button
                        key={`${suggestion}-${index}`}
                        type="button"
                        role="option"
                        aria-selected={suggestion === form.name}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          setForm((prev) => ({ ...prev, name: suggestion }));
                          setNameSuggestions([]);
                          setNameSuggestionsOpen(false);
                        }}
                        className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-2.5 text-left text-sm text-slate-800 last:border-b-0 hover:bg-blue-50"
                      >
                        <span>{suggestion}</span>
                      <span className="text-[11px] text-slate-400">{suggestion === form.name ? 'Current' : 'Choose'}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {NAME_SCRIPT_MAPS[nameLanguage]
                  ? `Type the name in English letters and choose the ${nameLanguage === 'ta' ? 'Tamil' : 'selected language'} spelling below.`
                  : 'Enter the name in English letters.'}
              </p>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Mobile (10-digit) *</label>
              <input
                type="text"
                required
                maxLength={10}
                value={form.mobile}
                onChange={(e) => setForm({ ...form, mobile: e.target.value.replace(/\D/g, '') })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num focus:outline-none focus:border-[#2563EB]"
              />
              {errors.mobile && <p className="text-xs text-rose-600 mt-1">{errors.mobile}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Alternate Mobile</label>
              <input
                type="text"
                maxLength={10}
                value={form.altMobile}
                onChange={(e) => setForm({ ...form, altMobile: e.target.value.replace(/\D/g, '') })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Aadhaar (12-digit) *</label>
              <input
                type="text"
                required
                maxLength={12}
                value={form.aadhaar}
                onChange={(e) => setForm({ ...form, aadhaar: e.target.value.replace(/\D/g, '') })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num focus:outline-none focus:border-[#2563EB]"
              />
              {errors.aadhaar && <p className="text-xs text-rose-600 mt-1">{errors.aadhaar}</p>}
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">PAN Number</label>
              <input
                type="text"
                maxLength={10}
                value={form.pan}
                onChange={(e) => setForm({ ...form, pan: e.target.value.toUpperCase() })}
                placeholder="ABCDE1234F"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num uppercase"
              />
              {errors.pan && <p className="text-xs text-rose-600 mt-1">{errors.pan}</p>}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-medium text-slate-700">Date of Birth</label>
                {form.dob && (
                  <span className="text-[11px] font-bold text-[#2563EB] font-mono-num">
                    Age: {calculateAgeFromDOB(form.dob)} yrs
                  </span>
                )}
              </div>
              <input
                type="date"
                value={form.dob || ''}
                onChange={(e) => setForm({ ...form, dob: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Gender</label>
              <select
                value={form.gender || 'Male'}
                onChange={(e) => setForm({ ...form, gender: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Customer Type</label>
              <select
                value={form.customerType || 'Individual'}
                onChange={(e) => setForm({ ...form, customerType: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="Individual">Individual</option>
                <option value="Business">Business / Merchant</option>
                <option value="SHG">SHG / Group</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Introducer / Referral</label>
              <input
                type="text"
                value={form.referredBy || ''}
                onChange={(e) => setForm({ ...form, referredBy: e.target.value })}
                placeholder="Agent or member name"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Branch *</label>
              <select
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                {state.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Collection Line *</label>
              <select
                value={form.lineId}
                onChange={(e) => setForm({ ...form, lineId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                {state.lines.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.frequency})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* GPS Latitude & Longitude Capture */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Latitude</label>
              <input
                type="text"
                value={form.lat || ''}
                onChange={(e) => setForm({ ...form, lat: e.target.value })}
                placeholder="13.082700"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Longitude</label>
              <input
                type="text"
                value={form.lng || ''}
                onChange={(e) => setForm({ ...form, lng: e.target.value })}
                placeholder="80.270700"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono-num"
              />
            </div>
            <div>
              <button
                type="button"
                onClick={captureGPS}
                disabled={locating}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-900 rounded-lg cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>{locating ? 'Locating...' : 'Capture Current GPS'}</span>
              </button>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor="customer-address" className="font-medium text-slate-700">Residential / Shop Address *</label>
              <select
                aria-label="Address language"
                value={addressLanguage}
                onChange={(e) => {
                  const nextLanguage = e.target.value;
                  const sourceAddress = addressRomanDraft || form.address;
                  setAddressLanguage(nextLanguage);
                  setAddressRomanDraft(sourceAddress);
                  setForm((prev) => ({
                    ...prev,
                    address: NAME_SCRIPT_MAPS[nextLanguage]
                      ? transliterateName(sourceAddress, nextLanguage)
                      : sourceAddress,
                  }));
                }}
                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:outline-none focus:border-[#2563EB]"
              >
                <option value="ta">தமிழ்</option>
                <option value="ml">മലയാളം</option>
                <option value="hi">हिन्दी</option>
                <option value="kn">ಕನ್ನಡ</option>
                <option value="te">తెలుగు</option>
                <option value="en">English</option>
              </select>
            </div>
            <textarea
              id="customer-address"
              rows={2}
              required
              lang={addressLanguage}
              value={form.address}
              onChange={(e) => {
                const inputValue = e.target.value;
                setAddressRomanDraft(inputValue);
                setForm((prev) => ({
                  ...prev,
                  address: NAME_SCRIPT_MAPS[addressLanguage]
                    ? transliterateName(inputValue, addressLanguage)
                    : inputValue,
                }));
              }}
              onKeyDown={(e) => {
                if (!NAME_SCRIPT_MAPS[addressLanguage]) return;
                if (e.key === 'Backspace' || e.key === 'Delete') {
                  e.preventDefault();
                  const nextSource = e.ctrlKey || e.metaKey ? '' : addressRomanDraft.slice(0, -1);
                  setAddressRomanDraft(nextSource);
                  setForm((prev) => ({ ...prev, address: transliterateName(nextSource, addressLanguage) }));
                } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
                  e.preventDefault();
                  const nextSource = `${addressRomanDraft}${e.key}`;
                  setAddressRomanDraft(nextSource);
                  setForm((prev) => ({ ...prev, address: transliterateName(nextSource, addressLanguage) }));
                }
              }}
              onPaste={(e) => {
                if (!NAME_SCRIPT_MAPS[addressLanguage]) return;
                e.preventDefault();
                const nextSource = `${addressRomanDraft}${e.clipboardData.getData('text')}`;
                setAddressRomanDraft(nextSource);
                setForm((prev) => ({ ...prev, address: transliterateName(nextSource, addressLanguage) }));
              }}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
            {NAME_SCRIPT_MAPS[addressLanguage] && (
              <p className="mt-1 text-xs text-slate-500">English letters type pannumbodhe selected language script-la varum. Address-ai save panna munnadi check pannunga.</p>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200">
            <h3 className="font-semibold text-slate-900 mb-3">Guarantor Details</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Guarantor Name</label>
                <input
                  type="text"
                  value={form.guarantorName}
                  onChange={(e) => setForm({ ...form, guarantorName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Guarantor Mobile</label>
                <input
                  type="text"
                  maxLength={10}
                  value={form.guarantorMobile}
                  onChange={(e) => setForm({ ...form, guarantorMobile: e.target.value.replace(/\D/g, '') })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                />
                {errors.guarantorMobile && (
                  <p className="text-xs text-rose-600 mt-1">{errors.guarantorMobile}</p>
                )}
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Relationship</label>
                <input
                  type="text"
                  value={form.guarantorRelation}
                  onChange={(e) => setForm({ ...form, guarantorRelation: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>
        </form>
      </Modal>

      {/* Customer Profile + Credit Score & Repayment History Analytics Modal */}
      <Modal
        open={Boolean(viewingCustomer)}
        onClose={() => setViewingCustomer(null)}
        title={viewingCustomer ? `${viewingCustomer.name} (${viewingCustomer.id})` : ''}
        subtitle="Customer KYC, Credit Score & Repayment History Analytics"
        size="xl"
      >
        {viewingCustomer && creditAnalytics && (
          <div className="space-y-5 text-[13.5px]">
            {/* Credit Score & Repayment Analytics Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                      <span>Customer Credit Score & Repayment Analytics</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Real-time score computed from installment punctuality, overdue days & closed loans
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-3xl font-extrabold font-mono-num text-slate-900">
                      {creditAnalytics.score}
                      <span className="text-xs font-normal text-slate-400"> / 900</span>
                    </div>
                    <div className={`text-xs font-bold ${creditAnalytics.tierColor}`}>
                      {creditAnalytics.tier} Standing
                    </div>
                  </div>
                </div>

                <div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${creditAnalytics.barColor}`}
                      style={{ width: `${creditAnalytics.pct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-400 font-mono-num mt-1">
                    <span>300 (High Risk)</span>
                    <span>600 (Fair)</span>
                    <span>750 (Good)</span>
                    <span>900 (Prime)</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 font-mono-num">
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div className="text-[11px] text-slate-500 font-sans">Payment Rate</div>
                    <div className="text-base font-bold text-emerald-700 mt-0.5">
                      {creditAnalytics.onTimeRate}%
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div className="text-[11px] text-slate-500 font-sans">Total Repaid</div>
                    <div className="text-base font-bold text-slate-900 mt-0.5">
                      {formatINR(creditAnalytics.totalPaidAmt)}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div className="text-[11px] text-slate-500 font-sans">Overdue Bal</div>
                    <div className="text-base font-bold text-rose-600 mt-0.5">
                      {formatINR(creditAnalytics.totalOverdueAmt)}
                    </div>
                  </div>
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    <div className="text-[11px] text-slate-500 font-sans">Closed Loans</div>
                    <div className="text-base font-bold text-[#2563EB] mt-0.5">
                      {creditAnalytics.closedCount}
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 flex flex-col">
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  Installment Repayment Distribution
                </div>
                <div className="h-44 w-full flex-1">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={creditAnalytics.chartData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={{ fontSize: '12px', borderRadius: '8px' }} />
                      <Bar dataKey="count" fill="#2563EB" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* KYC, Documents, QR & GPS Summary */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4 items-center">
              <div className="md:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  {viewingCustomer.isBlacklisted && (
                    <div className="text-xs font-bold text-rose-700 bg-rose-100 px-2.5 py-1 rounded-md">
                      BLACKLISTED: {viewingCustomer.blacklistReason}
                    </div>
                  )}
                  <div><span className="text-slate-500">Mobile:</span> <span className="font-mono-num font-semibold">{viewingCustomer.mobile}</span></div>
                  <div><span className="text-slate-500">Aadhaar:</span> <span className="font-mono-num font-semibold">{viewingCustomer.aadhaar}</span></div>
                  <div><span className="text-slate-500">PAN:</span> <span className="font-mono-num font-semibold">{viewingCustomer.pan || 'N/A'}</span></div>
                  <div>
                    <span className="text-slate-500">Profile:</span>{' '}
                    <span className="font-semibold">
                      {viewingCustomer.customerType || 'Individual'} · {viewingCustomer.gender || 'N/A'}
                      {viewingCustomer.dob ? ` · ${calculateAgeFromDOB(viewingCustomer.dob)} yrs` : ''}
                    </span>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div><span className="text-slate-500">Address:</span> {viewingCustomer.address}</div>
                  <div><span className="text-slate-500">Guarantor:</span> {viewingCustomer.guarantorName} ({viewingCustomer.guarantorRelation}) · {viewingCustomer.guarantorMobile}</div>
                  {viewingCustomer.referredBy && (
                    <div><span className="text-slate-500">Referred By:</span> <span className="font-semibold text-[#2563EB]">{viewingCustomer.referredBy}</span></div>
                  )}
                  <div>
                    <span className="text-slate-500">GPS:</span>{' '}
                    <span className="font-mono-num font-semibold">
                      {viewingCustomer.lat && viewingCustomer.lng ? `${viewingCustomer.lat}, ${viewingCustomer.lng}` : 'Not tagged'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="md:col-span-6 flex flex-wrap items-center gap-3 justify-end">
                {viewingCustomer.photo && (
                  <img src={viewingCustomer.photo} alt="Photo" className="w-16 h-16 rounded-lg object-cover border border-slate-300" />
                )}
                {viewingCustomer.idProof && (
                  <img src={viewingCustomer.idProof} alt="ID Proof" className="w-16 h-16 rounded-lg object-cover border border-slate-300" />
                )}
                {viewingCustomer.signature && (
                  <img src={viewingCustomer.signature} alt="Signature" className="w-24 h-16 rounded-lg object-contain bg-white border border-slate-300 p-1" />
                )}
                <QRCodeBox value={`VASOOL360|${viewingCustomer.id}|${viewingCustomer.mobile}`} size={74} label={viewingCustomer.id} />
              </div>
            </div>

            {/* Loan History */}
            <div>
              <h3 className="font-bold text-slate-900 mb-2">Loan History ({viewLoansForCustomer.length})</h3>
              {viewLoansForCustomer.length === 0 ? (
                <div className="p-6 text-center text-slate-400 border border-slate-200 rounded-xl">
                  No loans issued to this customer yet.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <th className="text-left px-3 py-2.5">Loan ID</th>
                        <th className="text-left px-3 py-2.5">Type</th>
                        <th className="text-left px-3 py-2.5">Date</th>
                        <th className="text-right px-3 py-2.5">Principal</th>
                        <th className="text-right px-3 py-2.5">Paid</th>
                        <th className="text-right px-3 py-2.5">Outstanding</th>
                        <th className="text-left px-3 py-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {viewLoansForCustomer.map((l) => {
                        const m = getLoanMetrics(l);
                        return (
                          <tr key={l.id}>
                            <td className="px-3 py-2.5 font-mono-num font-bold text-[#2563EB]">{l.id}</td>
                            <td className="px-3 py-2.5">{l.loanType}</td>
                            <td className="px-3 py-2.5 text-slate-500">{formatDateDisplay(l.disbursementDate)}</td>
                            <td className="px-3 py-2.5 text-right font-mono-num">{formatINR(l.principal)}</td>
                            <td className="px-3 py-2.5 text-right font-mono-num text-emerald-700">{formatINR(m.totalPaid)}</td>
                            <td className="px-3 py-2.5 text-right font-mono-num font-bold text-rose-600">{formatINR(m.totalOutstanding)}</td>
                            <td className="px-3 py-2.5"><StatusIndicator status={l.status} /></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Blacklist / Defaulter Flag Modal */}
      <Modal
        open={Boolean(blacklistTarget)}
        onClose={() => setBlacklistTarget(null)}
        title={
          blacklistTarget
            ? blacklistTarget.isBlacklisted
              ? `Remove Blacklist Flag — ${blacklistTarget.name}`
              : `Flag Customer as Blacklisted — ${blacklistTarget.name}`
            : ''
        }
        subtitle="Warns staff during future loan creation & highlights defaulter risk across lists"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setBlacklistTarget(null)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="blacklist-form"
              className={`px-4 py-2 text-[13.5px] font-semibold text-white rounded-lg cursor-pointer ${
                blacklistTarget?.isBlacklisted ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
              }`}
            >
              {blacklistTarget?.isBlacklisted ? 'Remove Flag' : 'Confirm Blacklist'}
            </button>
          </>
        }
      >
        <form
          id="blacklist-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!blacklistTarget) return;
            toggleCustomerBlacklist(blacklistTarget.id, !blacklistTarget.isBlacklisted, blacklistReason.trim());
            setBlacklistTarget(null);
          }}
          className="space-y-3"
        >
          {!blacklistTarget?.isBlacklisted && (
            <div>
              <label className="block font-medium text-slate-700 mb-1">Blacklist Reason *</label>
              <textarea
                rows={3}
                required
                value={blacklistReason}
                onChange={(e) => setBlacklistReason(e.target.value)}
                placeholder="e.g. Repeated cheque bounce or willful overdue default > 60 days"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
          )}
          {blacklistTarget?.isBlacklisted && (
            <p className="text-sm text-slate-600">
              Current flag reason: <strong>{blacklistTarget.blacklistReason || 'Default risk'}</strong>. Removing
              this flag restores normal loan eligibility.
            </p>
          )}
        </form>
      </Modal>

      {/* Customer Branch Transfer Modal */}
      <Modal
        open={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        title={transferTarget ? `Branch Transfer — ${transferTarget.name}` : ''}
        subtitle="Moves customer, active loans, and route sequence to target branch & logs audit trail"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setTransferTarget(null)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="cust-transfer-form"
              className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              Execute Transfer
            </button>
          </>
        }
      >
        <form
          id="cust-transfer-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!transferTarget) return;
            transferBranch({
              entityType: 'Customer',
              id: transferTarget.id,
              targetBranchId: transferForm.targetBranchId,
              targetLineId: transferForm.targetLineId,
              reason: transferForm.reason,
            });
            setTransferTarget(null);
          }}
          className="space-y-3"
        >
          <div>
            <label className="block font-medium text-slate-700 mb-1">Target Branch</label>
            <select
              value={transferForm.targetBranchId}
              onChange={(e) => setTransferForm({ ...transferForm, targetBranchId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
            >
              {state.branches.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Target Collection Line</label>
            <select
              value={transferForm.targetLineId}
              onChange={(e) => setTransferForm({ ...transferForm, targetLineId: e.target.value })}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
            >
              {state.lines.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Transfer Reason</label>
            <input
              type="text"
              value={transferForm.reason}
              onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
              placeholder="e.g. Shop relocated to South branch territory"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}
