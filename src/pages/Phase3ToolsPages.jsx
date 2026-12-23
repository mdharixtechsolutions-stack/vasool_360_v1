import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Database,
  Download,
  Edit2,
  Eye,
  FileCheck,
  FileText,
  FolderLock,
  HardDrive,
  Laptop,
  Layers,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { ActionMenu, EmptyState, Modal, PageHeader, StatusIndicator } from '../components/CommonUI.jsx';
import { TableToolbar } from '../components/TableToolbar.jsx';
import {
  formatDateDisplay,
  formatINR,
  getClientDeviceSummary,
  getTodayISO,
  readFileAsOptimizedDataUrl,
} from '../utils/formatters.js';
import { downloadJSONFile, exportStateToSQL, exportToCSV } from '../utils/exportImport.js';
import { generateLoanPlan, INTEREST_MODES, LOAN_TYPES, normalizePenaltyRule } from '../utils/loanCalculator.js';

const VAULT_CATEGORIES = ['KYC', 'Agreement', 'Collateral', 'Other'];

/* =========================================================================
   1. DOCUMENT VAULT PAGE (master-vault)
   ========================================================================= */
export function DocumentVaultPage() {
  const { state, addDocumentVaultItem, deleteDocumentVaultItem, showToast, t } = useApp();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);

  const [form, setForm] = useState({
    title: '',
    category: 'KYC',
    customerId: state.customers[0]?.id || '',
    loanId: '',
    fileName: '',
    mimeType: '',
    dataUrl: '',
    notes: '',
  });

  const custMap = useMemo(() => new Map((state.customers || []).map((c) => [c.id, c])), [state.customers]);

  const docs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (state.documentVault || []).filter((d) => {
      if (categoryFilter !== 'ALL' && d.category !== categoryFilter) return false;
      if (!q) return true;
      const custName = custMap.get(d.customerId)?.name || '';
      return (
        d.id.toLowerCase().includes(q) ||
        d.title.toLowerCase().includes(q) ||
        (d.loanId || '').toLowerCase().includes(q) ||
        custName.toLowerCase().includes(q) ||
        (d.fileName || '').toLowerCase().includes(q)
      );
    });
  }, [state.documentVault, categoryFilter, search, custMap]);

  const counts = useMemo(() => {
    const all = state.documentVault || [];
    return {
      total: all.length,
      kyc: all.filter((d) => d.category === 'KYC').length,
      agreement: all.filter((d) => d.category === 'Agreement').length,
      collateral: all.filter((d) => d.category === 'Collateral').length,
    };
  }, [state.documentVault]);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isImage = String(file.type || '').startsWith('image/');
    if (!isImage && file.size > 2 * 1024 * 1024) {
      showToast('File size must be under 2 MB for browser vault storage', 'error');
      return;
    }
    try {
      const dataUrl = await readFileAsOptimizedDataUrl(file, { maxDim: 1200, quality: 0.74 });
      setForm((prev) => ({
        ...prev,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        dataUrl,
        title: prev.title || file.name.replace(/\.[^/.]+$/, ''),
      }));
    } catch {
      showToast('Unable to read document file', 'error');
    }
  };

  const handleSaveDoc = (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    addDocumentVaultItem({
      ...form,
      fileName: form.fileName || `${form.category.toLowerCase()}_doc.pdf`,
      mimeType: form.mimeType || 'application/pdf',
    });
    setForm({
      title: '',
      category: 'KYC',
      customerId: state.customers[0]?.id || '',
      loanId: '',
      fileName: '',
      mimeType: '',
      dataUrl: '',
      notes: '',
    });
    setUploadOpen(false);
  };

  const handleExportCSV = () => {
    exportToCSV(
      `vasool360-document-vault-${getTodayISO()}.csv`,
      ['Doc ID', 'Title', 'Category', 'Customer', 'Loan ID', 'File Name', 'Uploaded By', 'Uploaded Date', 'Notes'],
      docs.map((d) => [
        d.id,
        d.title,
        d.category,
        custMap.get(d.customerId)?.name || d.customerId,
        d.loanId || '-',
        d.fileName || '-',
        d.uploadedBy || '-',
        d.uploadedAt,
        d.notes || '',
      ])
    );
    showToast('Document Vault register exported');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('documentVault')}
        subtitle="Centralized encrypted archive for customer KYC proofs, signed promissory agreements, and collateral scans"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search document ID, title, customer, or loan ID..."
        primaryActionLabel="Upload Document"
        onPrimaryAction={() => setUploadOpen(true)}
        filters={
          <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {['ALL', ...VAULT_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat === 'ALL' ? 'All Categories' : cat}
              </button>
            ))}
          </div>
        }
      />

      {/* KPI Row — zero corner pills */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-panel rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">Total Vault Documents</div>
          <div className="text-2xl font-extrabold font-mono-num text-slate-900 mt-1">{counts.total}</div>
        </div>
        <div className="glass-panel rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">KYC Identity Packs</div>
          <div className="text-2xl font-extrabold font-mono-num text-[#2563EB] mt-1">{counts.kyc}</div>
        </div>
        <div className="glass-panel rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">Signed Agreements</div>
          <div className="text-2xl font-extrabold font-mono-num text-emerald-700 mt-1">{counts.agreement}</div>
        </div>
        <div className="glass-panel rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">Collateral & Asset Proofs</div>
          <div className="text-2xl font-extrabold font-mono-num text-amber-700 mt-1">{counts.collateral}</div>
        </div>
      </div>

      <TableToolbar showDateFilter={false} onExportCSV={handleExportCSV} />

      <div id="printable-area" className="glass-panel rounded-xl overflow-hidden">
        {docs.length === 0 ? (
          <EmptyState
            icon={FolderLock}
            title="No documents match your filter"
            description="Upload customer KYC documents, signed loan agreements, or vehicle/asset collateral proofs to keep records audit-ready."
            actionLabel="Upload First Document"
            onAction={() => setUploadOpen(true)}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="text-left px-4 py-3">Doc ID</th>
                  <th className="text-left px-4 py-3">Document Title</th>
                  <th className="text-left px-4 py-3">Category</th>
                  <th className="text-left px-4 py-3">Customer / Loan</th>
                  <th className="text-left px-4 py-3">File</th>
                  <th className="text-left px-4 py-3">Uploaded</th>
                  <th className="text-right px-4 py-3 no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {docs.map((doc) => {
                  const cust = custMap.get(doc.customerId);
                  return (
                    <tr key={doc.id} className="hover:bg-slate-50/75">
                      <td className="px-4 py-3 font-mono-num font-bold text-[#2563EB] whitespace-nowrap">
                        {doc.id}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{doc.title}</div>
                        {doc.notes && <div className="text-xs text-slate-500 mt-0.5">{doc.notes}</div>}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-700">{doc.category}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {cust?.name || doc.customerId || '-'}
                        </div>
                        <div className="text-xs font-mono-num text-slate-500">
                          {doc.customerId} {doc.loanId ? `· ${doc.loanId}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-mono-num text-slate-600">
                        {doc.fileName || '-'}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <div className="font-mono-num text-slate-700">{formatDateDisplay(doc.uploadedAt)}</div>
                        <div className="text-slate-400">{doc.uploadedBy}</div>
                      </td>
                      <td className="px-4 py-3 text-right no-print">
                        <ActionMenu
                          items={[
                            { label: 'Preview Document', icon: Eye, onClick: () => setPreviewDoc(doc) },
                            {
                              label: 'Delete Document',
                              icon: Trash2,
                              danger: true,
                              confirmTitle: `Delete ${doc.id}?`,
                              confirmMessage: `Are you sure you want to remove "${doc.title}" from the Document Vault?`,
                              onClick: () => deleteDocumentVaultItem(doc.id),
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

      {/* Upload Modal */}
      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Document to Vault"
        subtitle="Attach KYC image, PDF agreement, or collateral copy (max 2 MB)"
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="vault-upload-form"
              className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              Save to Vault
            </button>
          </>
        }
      >
        <form id="vault-upload-form" onSubmit={handleSaveDoc} className="space-y-4">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Select Image or PDF File</label>
            <input
              type="file"
              accept="image/*,.pdf"
              onChange={handleFileChange}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-slate-50 text-xs"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Document Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Borrower Aadhaar + Signed Pronote"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                {VAULT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Customer</label>
              <select
                value={form.customerId}
                onChange={(e) => setForm({ ...form, customerId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="">General / Branch</option>
                {state.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} · {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Linked Loan ID</label>
              <select
                value={form.loanId}
                onChange={(e) => setForm({ ...form, loanId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Optional</option>
                {state.loans.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.id} ({l.loanType})
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Verification Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Original verified by manager / locker reference..."
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
        </form>
      </Modal>

      {/* Preview Modal */}
      <Modal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc ? `${previewDoc.id} — ${previewDoc.title}` : ''}
        subtitle={previewDoc ? `${previewDoc.category} · ${previewDoc.fileName}` : ''}
        size="lg"
        footer={
          previewDoc?.dataUrl ? (
            <a
              href={previewDoc.dataUrl}
              download={previewDoc.fileName || 'document'}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] rounded-lg"
            >
              <Download className="w-4 h-4" />
              <span>Download File</span>
            </a>
          ) : null
        }
      >
        {previewDoc && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs">
              <div>
                <div className="text-slate-400">Customer</div>
                <div className="font-bold text-slate-900">
                  {custMap.get(previewDoc.customerId)?.name || previewDoc.customerId || '-'}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Loan Reference</div>
                <div className="font-bold font-mono-num text-[#2563EB]">{previewDoc.loanId || '-'}</div>
              </div>
              <div>
                <div className="text-slate-400">Uploaded By</div>
                <div className="font-bold text-slate-900">{previewDoc.uploadedBy}</div>
              </div>
              <div>
                <div className="text-slate-400">Upload Date</div>
                <div className="font-bold font-mono-num text-slate-900">
                  {formatDateDisplay(previewDoc.uploadedAt)}
                </div>
              </div>
            </div>

            {previewDoc.dataUrl && String(previewDoc.mimeType || '').startsWith('image/') ? (
              <div className="border border-slate-200 rounded-xl p-3 bg-slate-50 flex justify-center">
                <img
                  src={previewDoc.dataUrl}
                  alt={previewDoc.title}
                  className="max-h-[55vh] object-contain rounded-lg"
                />
              </div>
            ) : previewDoc.dataUrl ? (
              <iframe
                src={previewDoc.dataUrl}
                title={previewDoc.title}
                className="w-full h-[55vh] border border-slate-200 rounded-xl"
              />
            ) : (
              <div className="border border-dashed border-slate-300 rounded-xl p-8 text-center bg-slate-50 space-y-2">
                <FileText className="w-10 h-10 text-[#2563EB] mx-auto" />
                <div className="font-bold text-slate-900">{previewDoc.fileName}</div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Verified physical/demo document record archived in branch register. {previewDoc.notes}
                </p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

/* =========================================================================
   2. REFERRAL & COMMISSION TRACKER (staff-referrals)
   ========================================================================= */
export function ReferralTrackerPage() {
  const { state, addReferralEntry, payReferralCommission, deleteReferralEntry, showToast, t } = useApp();
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [payoutTarget, setPayoutTarget] = useState(null);
  const [payoutMode, setPayoutMode] = useState('Cash');

  const [form, setForm] = useState({
    referrerName: '',
    referrerPhone: '',
    customerId: state.customers[0]?.id || '',
    loanId: '',
    branchId: state.branches[0]?.id || 'BR-01',
    loanPrincipal: 30000,
    commissionAmount: 300,
    date: getTodayISO(),
    notes: '',
  });

  const custMap = useMemo(() => new Map((state.customers || []).map((c) => [c.id, c])), [state.customers]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (state.referrals || []).filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (fromDate && r.date < fromDate) return false;
      if (toDate && r.date > toDate) return false;
      if (!q) return true;
      const custName = custMap.get(r.customerId)?.name || '';
      return (
        r.id.toLowerCase().includes(q) ||
        r.referrerName.toLowerCase().includes(q) ||
        (r.loanId || '').toLowerCase().includes(q) ||
        custName.toLowerCase().includes(q)
      );
    });
  }, [state.referrals, statusFilter, fromDate, toDate, search, custMap]);

  const summary = useMemo(() => {
    const all = state.referrals || [];
    const pendingAmt = all
      .filter((r) => r.status !== 'Paid')
      .reduce((s, r) => s + Number(r.commissionAmount || 0), 0);
    const paidAmt = all
      .filter((r) => r.status === 'Paid')
      .reduce((s, r) => s + Number(r.commissionAmount || 0), 0);
    const totalPrincipal = all.reduce((s, r) => s + Number(r.loanPrincipal || 0), 0);
    return { count: all.length, pendingAmt, paidAmt, totalPrincipal };
  }, [state.referrals]);

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.referrerName.trim()) return;
    addReferralEntry(form);
    setModalOpen(false);
    setForm({
      referrerName: '',
      referrerPhone: '',
      customerId: state.customers[0]?.id || '',
      loanId: '',
      branchId: state.branches[0]?.id || 'BR-01',
      loanPrincipal: 30000,
      commissionAmount: 300,
      date: getTodayISO(),
      notes: '',
    });
  };

  const handleExportCSV = () => {
    exportToCSV(
      `vasool360-referrals-${getTodayISO()}.csv`,
      ['Ref ID', 'Date', 'Referrer Name', 'Phone', 'Customer', 'Loan ID', 'Loan Principal', 'Commission', 'Status', 'Paid Date'],
      rows.map((r) => [
        r.id,
        r.date,
        r.referrerName,
        r.referrerPhone || '',
        custMap.get(r.customerId)?.name || r.customerId,
        r.loanId || '-',
        r.loanPrincipal || 0,
        r.commissionAmount || 0,
        r.status,
        r.paidDate || '-',
      ])
    );
    showToast('Referral commission register exported');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('referralTracker')}
        subtitle="Track customer introducers, SHG leaders & field agent commissions with automatic Accounts voucher payout"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search referrer, customer, or loan ID..."
        primaryActionLabel="Add Referral"
        onPrimaryAction={() => setModalOpen(true)}
        filters={
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
            {['ALL', 'Pending', 'Paid'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  statusFilter === st ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'ALL' ? 'All Referrals' : st}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-panel rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">Total Referrals</div>
          <div className="text-2xl font-extrabold font-mono-num text-slate-900 mt-1">{summary.count}</div>
        </div>
        <div className="glass-panel rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">Pending Commission</div>
          <div className="text-2xl font-extrabold font-mono-num text-amber-700 mt-1">
            {formatINR(summary.pendingAmt)}
          </div>
        </div>
        <div className="glass-panel rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">Commission Paid</div>
          <div className="text-2xl font-extrabold font-mono-num text-emerald-700 mt-1">
            {formatINR(summary.paidAmt)}
          </div>
        </div>
        <div className="glass-panel rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">Referred Loan Volume</div>
          <div className="text-2xl font-extrabold font-mono-num text-[#2563EB] mt-1">
            {formatINR(summary.totalPrincipal)}
          </div>
        </div>
      </div>

      <TableToolbar
        fromDate={fromDate}
        toDate={toDate}
        onDateChange={(f, t2) => {
          setFromDate(f);
          setToDate(t2);
        }}
        onExportCSV={handleExportCSV}
      />

      <div id="printable-area" className="glass-panel rounded-xl overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            icon={UserPlus}
            title="No referral records found"
            description="Record customer or agent referrals during loan entry or manually here to track commission payouts."
            actionLabel="Add Referral"
            onAction={() => setModalOpen(true)}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="text-left px-4 py-3">Ref ID</th>
                  <th className="text-left px-4 py-3">Date</th>
                  <th className="text-left px-4 py-3">Introducer / Referrer</th>
                  <th className="text-left px-4 py-3">Borrower & Loan</th>
                  <th className="text-right px-4 py-3">Principal</th>
                  <th className="text-right px-4 py-3">Commission</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3 no-print">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono-num font-bold text-[#2563EB]">{r.id}</td>
                    <td className="px-4 py-3 font-mono-num text-xs text-slate-500 whitespace-nowrap">
                      {formatDateDisplay(r.date)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{r.referrerName}</div>
                      <div className="text-xs font-mono-num text-slate-500">{r.referrerPhone || '-'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {custMap.get(r.customerId)?.name || r.customerId}
                      </div>
                      <div className="text-xs font-mono-num text-slate-500">{r.loanId || 'Direct'}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num">{formatINR(r.loanPrincipal)}</td>
                    <td className="px-4 py-3 text-right font-mono-num font-bold text-slate-900">
                      {formatINR(r.commissionAmount)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusIndicator status={r.status} />
                      {r.paidDate && (
                        <div className="text-[11px] font-mono-num text-slate-400">
                          {r.paymentMode} · {formatDateDisplay(r.paidDate)}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right no-print">
                      <ActionMenu
                        items={[
                          ...(r.status !== 'Paid'
                            ? [
                                {
                                  label: 'Pay Commission',
                                  icon: Wallet,
                                  onClick: () => {
                                    setPayoutMode('Cash');
                                    setPayoutTarget(r);
                                  },
                                },
                              ]
                            : []),
                          {
                            label: 'Delete Record',
                            icon: Trash2,
                            danger: true,
                            confirmTitle: `Delete Referral ${r.id}?`,
                            confirmMessage: 'Remove this referral tracking entry? Accounting vouchers already posted remain untouched.',
                            onClick: () => deleteReferralEntry(r.id),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Referral Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Record Referral & Introducer Commission"
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="add-referral-form"
              className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] rounded-lg cursor-pointer"
            >
              Save Referral
            </button>
          </>
        }
      >
        <form id="add-referral-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Referrer Name *</label>
              <input
                type="text"
                required
                value={form.referrerName}
                onChange={(e) => setForm({ ...form, referrerName: e.target.value })}
                placeholder="e.g. Madurai Textiles Assoc"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Referrer Phone</label>
              <input
                type="text"
                value={form.referrerPhone}
                onChange={(e) => setForm({ ...form, referrerPhone: e.target.value })}
                placeholder="9840011223"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Referred Customer</label>
              <select
                value={form.customerId}
                onChange={(e) => setForm({ ...form, customerId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                {state.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} · {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Linked Loan Account</label>
              <select
                value={form.loanId}
                onChange={(e) => {
                  const loan = state.loans.find((l) => l.id === e.target.value);
                  setForm({
                    ...form,
                    loanId: e.target.value,
                    loanPrincipal: loan ? loan.principal : form.loanPrincipal,
                    branchId: loan ? loan.branchId : form.branchId,
                  });
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="">Select Loan (optional)</option>
                {state.loans.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.id} · {formatINR(l.principal)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Principal (₹)</label>
              <input
                type="number"
                min={0}
                value={form.loanPrincipal}
                onChange={(e) => setForm({ ...form, loanPrincipal: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Commission (₹) *</label>
              <input
                type="number"
                min={1}
                required
                value={form.commissionAmount}
                onChange={(e) => setForm({ ...form, commissionAmount: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num font-bold"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Date</label>
              <input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Notes</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="e.g. 1% introduction bonus"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
        </form>
      </Modal>

      {/* Payout Confirmation Modal */}
      <Modal
        open={Boolean(payoutTarget)}
        onClose={() => setPayoutTarget(null)}
        title="Settle Referral Commission"
        subtitle={payoutTarget ? `${payoutTarget.id} · ${payoutTarget.referrerName}` : ''}
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPayoutTarget(null)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                payReferralCommission(payoutTarget.id, payoutMode);
                setPayoutTarget(null);
              }}
              className="px-4 py-2 text-[13.5px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
            >
              Confirm Payout ({formatINR(payoutTarget?.commissionAmount)})
            </button>
          </>
        }
      >
        {payoutTarget && (
          <div className="space-y-4">
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-xs space-y-1">
              <div className="text-slate-600">Commission Payable</div>
              <div className="text-2xl font-extrabold font-mono-num text-emerald-700">
                {formatINR(payoutTarget.commissionAmount)}
              </div>
              <div className="text-slate-500">
                Automatically posts a Payment Voucher to Day Book & {payoutMode === 'Cash' ? 'Cash Book' : 'Bank Book'}.
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Payout Mode</label>
              <select
                value={payoutMode}
                onChange={(e) => setPayoutMode(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="Cash">Cash</option>
                <option value="Bank">Bank Transfer</option>
                <option value="UPI">UPI</option>
              </select>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* =========================================================================
   3. DEVICE SECURITY & LOGIN AUDIT PAGE (staff-devices)
   ========================================================================= */
export function DeviceSecurityPage() {
  const {
    state,
    registerCurrentDevice,
    approveDevice,
    revokeDevice,
    deleteDevice,
    updateSettings,
    showToast,
    t,
  } = useApp();

  const [terminalLabel, setTerminalLabel] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [auditSearch, setAuditSearch] = useState('');

  const currentDev = useMemo(() => getClientDeviceSummary(), []);
  const registeredMatch = (state.authorizedDevices || []).find((d) => d.fingerprint === currentDev.fingerprint);
  const sec = state.settings?.deviceSecurity || {
    enforceRegisteredDevice: false,
    allowNewDeviceAutoRegister: true,
  };

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return (state.loginAuditLogs || []).filter((log) => {
      const logDate = String(log.timestamp || '').slice(0, 10);
      if (fromDate && logDate < fromDate) return false;
      if (toDate && logDate > toDate) return false;
      if (!q) return true;
      return (
        log.username.toLowerCase().includes(q) ||
        log.staffName.toLowerCase().includes(q) ||
        log.deviceFingerprint.toLowerCase().includes(q) ||
        log.status.toLowerCase().includes(q)
      );
    });
  }, [state.loginAuditLogs, fromDate, toDate, auditSearch]);

  const handleExportAuditCSV = () => {
    exportToCSV(
      `vasool360-login-audit-${getTodayISO()}.csv`,
      ['Log ID', 'Timestamp', 'Staff Name', 'Username', 'Role', 'Device ID', 'Device Label', 'GPS Lat', 'GPS Lng', 'Status', 'Note'],
      filteredLogs.map((l) => [
        l.id,
        l.timestamp,
        l.staffName,
        l.username,
        l.role,
        l.deviceFingerprint,
        l.deviceLabel,
        l.gpsLat || '',
        l.gpsLng || '',
        l.status,
        l.note || '',
      ])
    );
    showToast('Login audit trail exported to CSV');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('deviceSecurity')}
        subtitle="Terminal whitelist authorization, unregistered-device lock policy, and immutable login audit history"
      />

      {/* Current Browser Terminal + Policy Switches */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 glass-panel rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0">
                <Laptop className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500">Current Browser Terminal</div>
                <div className="text-lg font-extrabold font-mono-num text-slate-900">
                  {currentDev.fingerprint}
                </div>
                <div className="text-xs text-slate-600 mt-0.5">{currentDev.label}</div>
              </div>
            </div>
            <StatusIndicator status={registeredMatch?.status || 'Pending'} />
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <input
              type="text"
              value={terminalLabel}
              onChange={(e) => setTerminalLabel(e.target.value)}
              placeholder="Optional terminal alias (e.g. T. Nagar Counter PC)"
              className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            />
            <button
              type="button"
              onClick={() => {
                registerCurrentDevice(terminalLabel.trim());
                setTerminalLabel('');
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg whitespace-nowrap cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{registeredMatch?.status === 'Approved' ? 'Update Terminal Label' : 'Authorize This Terminal'}</span>
            </button>
          </div>
        </div>

        <div className="xl:col-span-5 glass-panel rounded-xl p-5 space-y-3.5">
          <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-600" />
            <span>Access Enforcement Policy</span>
          </div>

          <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
            <div className="text-xs">
              <div className="font-bold text-slate-900">Enforce Registered Device Lock</div>
              <div className="text-slate-500 mt-0.5">
                Block non-SuperAdmin staff from logging in on unapproved terminals or mobile browsers.
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(sec.enforceRegisteredDevice)}
              onChange={(e) => updateSettings('deviceSecurity', { enforceRegisteredDevice: e.target.checked })}
              className="mt-1 w-4 h-4 accent-[#2563EB]"
            />
          </label>

          <label className="flex items-start justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
            <div className="text-xs">
              <div className="font-bold text-slate-900">Auto-Capture New Terminals</div>
              <div className="text-slate-500 mt-0.5">
                Automatically queue unknown logins in the device list for admin approval.
              </div>
            </div>
            <input
              type="checkbox"
              checked={sec.allowNewDeviceAutoRegister !== false}
              onChange={(e) => updateSettings('deviceSecurity', { allowNewDeviceAutoRegister: e.target.checked })}
              className="mt-1 w-4 h-4 accent-[#2563EB]"
            />
          </label>
        </div>
      </div>

      {/* Authorized Devices Table */}
      <div className="glass-panel rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
            <Smartphone className="w-4 h-4 text-[#2563EB]" />
            <span>Registered Terminals & Handhelds ({(state.authorizedDevices || []).length})</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="text-left px-4 py-3">Device ID</th>
                <th className="text-left px-4 py-3">Fingerprint & Label</th>
                <th className="text-left px-4 py-3">Platform / Client</th>
                <th className="text-left px-4 py-3">Last Staff</th>
                <th className="text-left px-4 py-3">Last Seen</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-right px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(state.authorizedDevices || []).map((dev) => (
                <tr key={dev.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono-num font-bold text-[#2563EB]">{dev.id}</td>
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{dev.label}</div>
                    <div className="text-xs font-mono-num text-slate-500">
                      {dev.fingerprint}
                      {dev.fingerprint === currentDev.fingerprint ? ' · This Browser' : ''}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {dev.platform} · {dev.browser}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">{dev.staffName}</td>
                  <td className="px-4 py-3 font-mono-num text-xs text-slate-500">{dev.lastSeenAt}</td>
                  <td className="px-4 py-3">
                    <StatusIndicator status={dev.status} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <ActionMenu
                      items={[
                        ...(dev.status !== 'Approved'
                          ? [{ label: 'Approve Terminal', icon: CheckCircle2, onClick: () => approveDevice(dev.id) }]
                          : []),
                        ...(dev.status !== 'Revoked'
                          ? [{ label: 'Revoke Access', icon: ShieldAlert, danger: true, onClick: () => revokeDevice(dev.id) }]
                          : []),
                        {
                          label: 'Remove Device',
                          icon: Trash2,
                          danger: true,
                          confirmTitle: `Remove ${dev.id}?`,
                          confirmMessage: 'Delete this terminal record from the whitelist?',
                          onClick: () => deleteDevice(dev.id),
                        },
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Login Audit Log */}
      <TableToolbar
        fromDate={fromDate}
        toDate={toDate}
        onDateChange={(f, t2) => {
          setFromDate(f);
          setToDate(t2);
        }}
        onExportCSV={handleExportAuditCSV}
        extraLeft={
          <input
            type="text"
            value={auditSearch}
            onChange={(e) => setAuditSearch(e.target.value)}
            placeholder="Filter audit user / fingerprint..."
            className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
          />
        }
      />

      <div id="printable-area" className="glass-panel rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
          Login & Security Audit Log ({filteredLogs.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="text-left px-4 py-3">Log ID</th>
                <th className="text-left px-4 py-3">Timestamp</th>
                <th className="text-left px-4 py-3">Staff & Role</th>
                <th className="text-left px-4 py-3">Terminal</th>
                <th className="text-left px-4 py-3">GPS Pin</th>
                <th className="text-left px-4 py-3">Outcome</th>
                <th className="text-left px-4 py-3">Security Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-mono-num font-bold text-slate-700">{l.id}</td>
                  <td className="px-4 py-2.5 font-mono-num text-xs text-slate-500 whitespace-nowrap">
                    {l.timestamp}
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-slate-900">{l.staffName}</div>
                    <div className="text-xs text-slate-500">
                      @{l.username} · {l.role}
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-xs">
                    <div className="font-mono-num font-bold text-[#2563EB]">{l.deviceFingerprint}</div>
                    <div className="text-slate-500">{l.deviceLabel}</div>
                  </td>
                  <td className="px-4 py-2.5 text-xs">
                    {l.gpsLat && l.gpsLng ? (
                      <a
                        href={`https://www.google.com/maps?q=${l.gpsLat},${l.gpsLng}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-mono-num"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>{l.gpsLat}, {l.gpsLng}</span>
                      </a>
                    ) : (
                      <span className="text-slate-400">On-Demand N/A</span>
                    )}
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusIndicator status={l.status} />
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{l.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* =========================================================================
   4. LOAN SCHEME BUILDER PAGE (settings-schemes)
   ========================================================================= */
export function LoanSchemeBuilderPage() {
  const { state, enabledLoanTypes, isLoanTypeEnabled, addLoanScheme, updateLoanScheme, deleteLoanScheme, t } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);

  const defaultType = enabledLoanTypes[0] || LOAN_TYPES.DAILY;
  const getDefaultsForSchemeType = (lt) => {
    const norm = normalizePenaltyRule(lt, lt === LOAN_TYPES.MONTHLY_INT ? { type: 'percent', value: 2, graceDays: 5 } : { type: 'percent', value: 2, graceDays: 0 });
    return {
      interestMode:
        lt === LOAN_TYPES.DAILY
          ? INTEREST_MODES.PRE_DEDUCTED
          : lt === LOAN_TYPES.MONTHLY_INT
          ? INTEREST_MODES.INTEREST_ONLY
          : lt === LOAN_TYPES.MONTHLY_EMI
          ? INTEREST_MODES.REDUCING
          : INTEREST_MODES.FLAT,
      penaltyType: norm.type,
      penaltyValue: norm.value,
      penaltyBasis: norm.basis,
      penaltyGraceDays: norm.graceDays,
    };
  };

  const initialDefs = getDefaultsForSchemeType(defaultType);
  const [form, setForm] = useState({
    name: '',
    loanType: defaultType,
    interestMode: initialDefs.interestMode,
    interestRate: 10,
    tenure: defaultType === LOAN_TYPES.DAILY ? 100 : 12,
    docCharges: 300,
    rounding: 10,
    dayBasis: '30-day',
    status: 'Active',
    notes: '',
    penaltyType: initialDefs.penaltyType,
    penaltyValue: initialDefs.penaltyValue,
    penaltyBasis: initialDefs.penaltyBasis,
    penaltyGraceDays: initialDefs.penaltyGraceDays,
  });

  const samplePreview = useMemo(() => {
    return generateLoanPlan({
      loanType: form.loanType,
      principal: 50000,
      interestRate: form.interestRate,
      tenure: form.tenure,
      interestMode: form.interestMode,
      docCharges: form.docCharges,
      rounding: form.rounding,
      dayBasis: form.dayBasis,
    });
  }, [form]);

  const openCreate = () => {
    setEditing(null);
    const lt = enabledLoanTypes[0] || LOAN_TYPES.DAILY;
    const defs = getDefaultsForSchemeType(lt);
    setForm({
      name: '',
      loanType: lt,
      interestMode: defs.interestMode,
      interestRate: lt === LOAN_TYPES.DAILY ? 10 : lt === LOAN_TYPES.MONTHLY_EMI ? 2 : 12,
      tenure: lt === LOAN_TYPES.DAILY ? 100 : 12,
      docCharges: 300,
      rounding: 10,
      dayBasis: '30-day',
      status: 'Active',
      notes: '',
      penaltyType: defs.penaltyType,
      penaltyValue: defs.penaltyValue,
      penaltyBasis: defs.penaltyBasis,
      penaltyGraceDays: defs.penaltyGraceDays,
    });
    setModalOpen(true);
  };

  const openEdit = (scheme) => {
    setEditing(scheme);
    const norm = normalizePenaltyRule(scheme.loanType, scheme.penaltyRule);
    setForm({
      ...scheme,
      penaltyType: norm.type,
      penaltyValue: norm.value,
      penaltyBasis: norm.basis,
      penaltyGraceDays: norm.graceDays,
    });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const { penaltyType, penaltyValue, penaltyBasis, penaltyGraceDays, ...rest } = form;
    const payload = {
      ...rest,
      interestRate: Number(form.interestRate),
      tenure: Number(form.tenure),
      docCharges: Number(form.docCharges),
      rounding: Number(form.rounding),
      penaltyRule: normalizePenaltyRule(form.loanType, {
        type: penaltyType,
        value: Number(penaltyValue) || 0,
        basis: penaltyBasis || 'cycle',
        graceDays: Number(penaltyGraceDays) || 0,
      }),
    };
    if (editing) updateLoanScheme(editing.id, payload);
    else addLoanScheme(payload);
    setModalOpen(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('loanSchemes')}
        subtitle="Configure reusable loan products with installment rounding (₹1 / ₹5 / ₹10) & day-count basis (30-day / actual)"
        primaryActionLabel="Create Loan Scheme"
        onPrimaryAction={openCreate}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {(state.loanSchemes || []).map((sch) => {
          const sample = generateLoanPlan({
            loanType: sch.loanType,
            principal: 50000,
            interestRate: sch.interestRate,
            tenure: sch.tenure,
            interestMode: sch.interestMode,
            docCharges: sch.docCharges,
            rounding: sch.rounding,
            dayBasis: sch.dayBasis,
          });
          return (
            <div key={sch.id} className="glass-panel rounded-xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono-num font-bold text-[#2563EB]">{sch.id}</span>
                      {!isLoanTypeEnabled(sch.loanType) && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                          Disabled in Profile
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{sch.name}</h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusIndicator status={sch.status} />
                    <ActionMenu
                      items={[
                        { label: 'Edit Scheme', icon: Edit2, onClick: () => openEdit(sch) },
                        {
                          label: 'Delete Scheme',
                          icon: Trash2,
                          danger: true,
                          confirmTitle: `Delete ${sch.name}?`,
                          confirmMessage: 'Existing disbursed loans will keep their terms, but this preset will be removed.',
                          onClick: () => deleteLoanScheme(sch.id),
                        },
                      ]}
                    />
                  </div>
                </div>

                <div className="text-xs text-slate-500">
                  {sch.loanType} · {sch.interestMode} · {sch.dayBasis} basis
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    <div className="text-slate-400">Interest Rate</div>
                    <div className="font-bold font-mono-num text-slate-900">{sch.interestRate}%</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Tenure</div>
                    <div className="font-bold font-mono-num text-slate-900">{sch.tenure} Terms</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Doc Charges</div>
                    <div className="font-bold font-mono-num text-slate-900">{formatINR(sch.docCharges)}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">EMI Rounding</div>
                    <div className="font-bold font-mono-num text-[#2563EB]">Nearest ₹{sch.rounding || 1}</div>
                  </div>
                </div>

                {sch.notes && <p className="text-xs text-slate-500">{sch.notes}</p>}
              </div>

              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-3 text-xs space-y-1">
                <div className="font-bold text-slate-700">₹50,000 Sample Preview</div>
                <div className="flex justify-between font-mono-num">
                  <span className="text-slate-500 font-sans">Installment Due:</span>
                  <span className="font-bold text-[#2563EB]">{formatINR(sample.installmentAmount)}</span>
                </div>
                <div className="flex justify-between font-mono-num">
                  <span className="text-slate-500 font-sans">Net Disbursed:</span>
                  <span className="font-bold text-emerald-700">{formatINR(sample.disbursedAmount)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Scheme Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Loan Scheme — ${editing.id}` : 'Create Loan Scheme Preset'}
        subtitle="Automatically appears in Dashboard Calculator & Loan Entry preset selector"
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="scheme-builder-form"
              className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] rounded-lg cursor-pointer"
            >
              {editing ? 'Update Scheme' : 'Save Scheme'}
            </button>
          </>
        }
      >
        <form id="scheme-builder-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Scheme Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Festival Special Daily 100"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Loan Type</label>
              <select
                value={form.loanType}
                onChange={(e) => {
                  const lt = e.target.value;
                  const defs = getDefaultsForSchemeType(lt);
                  setForm({
                    ...form,
                    loanType: lt,
                    interestMode: defs.interestMode,
                    penaltyType: defs.penaltyType,
                    penaltyValue: defs.penaltyValue,
                    penaltyBasis: defs.penaltyBasis,
                    penaltyGraceDays: defs.penaltyGraceDays,
                  });
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                {Array.from(new Set([...enabledLoanTypes, ...(editing?.loanType ? [editing.loanType] : [])])).map((lt) => (
                  <option key={lt} value={lt}>
                    {lt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Interest Mode</label>
              <select
                value={form.interestMode}
                onChange={(e) => setForm({ ...form, interestMode: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                {Object.values(INTEREST_MODES).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Rate (%)</label>
              <input
                type="number"
                step="0.1"
                min={0}
                value={form.interestRate}
                onChange={(e) => setForm({ ...form, interestRate: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Default Tenure</label>
              <input
                type="number"
                min={1}
                value={form.tenure}
                onChange={(e) => setForm({ ...form, tenure: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Doc Charges (₹)</label>
              <input
                type="number"
                min={0}
                value={form.docCharges}
                onChange={(e) => setForm({ ...form, docCharges: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Installment Rounding</label>
              <select
                value={form.rounding}
                onChange={(e) => setForm({ ...form, rounding: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value={1}>Exact (₹1)</option>
                <option value={5}>Nearest ₹5</option>
                <option value={10}>Nearest ₹10</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Day-Count Basis</label>
              <select
                value={form.dayBasis}
                onChange={(e) => setForm({ ...form, dayBasis: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="30-day">30/360 Standard</option>
                <option value="actual">Actual / 365 Days</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1">Scheme Notes</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Usage instructions for branch staff"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>

          {form.loanType === LOAN_TYPES.DAILY ? (
            <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-800">Late Penalty Rule:</span>
              <span className="font-semibold text-emerald-700">Daily Collection — Penalty permanently disabled (₹0)</span>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-amber-50/50 border border-amber-200 rounded-lg p-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Penalty Type</label>
                <select
                  value={form.penaltyType || 'none'}
                  onChange={(e) => setForm({ ...form, penaltyType: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-xs font-semibold"
                >
                  <option value="none">No Penalty (₹0)</option>
                  <option value="percent">% of Overdue</option>
                  <option value="fixed">Flat ₹ Fee</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {form.penaltyType === 'fixed' ? 'Amount (₹)' : 'Rate (%)'}
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  disabled={form.penaltyType === 'none'}
                  value={form.penaltyType === 'none' ? 0 : form.penaltyValue ?? 0}
                  onChange={(e) => setForm({ ...form, penaltyValue: Number(e.target.value) || 0 })}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white font-mono-num text-xs disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Basis</label>
                <select
                  disabled={form.penaltyType === 'none'}
                  value={form.penaltyBasis || 'cycle'}
                  onChange={(e) => setForm({ ...form, penaltyBasis: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-xs disabled:opacity-50"
                >
                  <option value="cycle">Per Cycle</option>
                  <option value="day">Per Day</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Grace Days</label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  disabled={form.penaltyType === 'none'}
                  value={form.penaltyType === 'none' ? 0 : form.penaltyGraceDays ?? 0}
                  onChange={(e) => setForm({ ...form, penaltyGraceDays: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white font-mono-num text-xs disabled:opacity-50"
                />
              </div>
            </div>
          )}

          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <div className="text-slate-500">₹50k Sample Installment</div>
              <div className="text-base font-extrabold font-mono-num text-[#2563EB]">
                {formatINR(samplePreview.installmentAmount)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Total Interest</div>
              <div className="text-base font-extrabold font-mono-num text-slate-900">
                {formatINR(samplePreview.totalInterest)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Total Payable</div>
              <div className="text-base font-extrabold font-mono-num text-slate-900">
                {formatINR(samplePreview.totalPayable)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Net Disbursed</div>
              <div className="text-base font-extrabold font-mono-num text-emerald-700">
                {formatINR(samplePreview.disbursedAmount)}
              </div>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/* =========================================================================
   5. BACKUP, RESTORE & SQL EXPORT CONSOLE (settings-backup)
   ========================================================================= */
export function BackupRestorePage() {
  const { state, restoreBackupState, resetDemoData, showToast, t } = useApp();
  const fileRef = useRef(null);
  const [parsedBackup, setParsedBackup] = useState(null);
  const [backupFileName, setBackupFileName] = useState('');
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const inventory = [
    { label: 'Branches', count: (state.branches || []).length },
    { label: 'Collection Lines', count: (state.lines || []).length },
    { label: 'Customers', count: (state.customers || []).length },
    { label: 'Loans', count: (state.loans || []).length },
    { label: 'Receipts', count: (state.collections || []).length },
    { label: 'Ledgers', count: (state.accountLedgers || []).length },
    { label: 'Accounting Entries', count: (state.accountEntries || []).length },
    { label: 'Document Vault', count: (state.documentVault || []).length },
    { label: 'Referrals', count: (state.referrals || []).length },
    { label: 'Loan Schemes', count: (state.loanSchemes || []).length },
    { label: 'Authorized Devices', count: (state.authorizedDevices || []).length },
    { label: 'Login Audit Logs', count: (state.loginAuditLogs || []).length },
  ];

  const handleDownloadJson = () => {
    downloadJSONFile(`vasool360-backup-${getTodayISO()}.json`, state);
    showToast('Full JSON workspace backup downloaded');
  };

  const handleDownloadSQL = () => {
    exportStateToSQL(state);
    showToast('MySQL / MariaDB .sql snapshot downloaded');
  };

  const handleUploadBackup = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupFileName(file.name);
    try {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '{}'));
          if (!Array.isArray(parsed.branches) || !Array.isArray(parsed.customers) || !Array.isArray(parsed.loans)) {
            showToast('Invalid Vasool360 backup JSON (missing core arrays)', 'error');
            setParsedBackup(null);
            return;
          }
          setParsedBackup(parsed);
        } catch {
          showToast('Unable to parse JSON backup file', 'error');
          setParsedBackup(null);
        }
      };
      reader.onerror = () => {
        showToast('Unable to read backup file', 'error');
        setParsedBackup(null);
      };
      reader.readAsText(file);
    } catch {
      showToast('Backup file load failed', 'error');
    }
  };

  const handleConfirmRestore = () => {
    if (!parsedBackup) return;
    const ok = restoreBackupState(parsedBackup);
    if (ok) {
      setParsedBackup(null);
      setBackupFileName('');
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('backupRestore')}
        subtitle="Full JSON workspace backup/restore, MySQL/MariaDB .sql snapshot export, and demo reset controls"
      />

      {/* Export Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="glass-panel rounded-xl p-5 space-y-3 flex flex-col justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <Archive className="w-5 h-5 text-[#2563EB]" />
              <span>Full Workspace JSON Backup</span>
            </div>
            <p className="text-xs text-slate-500">
              Download complete state (branches, customers, schedules, receipts, accounts, vault & settings) for instant disaster recovery.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadJson}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download Full Backup (.json)</span>
          </button>
        </div>

        <div className="glass-panel rounded-xl p-5 space-y-3 flex flex-col justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <Database className="w-5 h-5 text-emerald-600" />
              <span>MySQL / MariaDB SQL Snapshot</span>
            </div>
            <p className="text-xs text-slate-500">
              Generate ready-to-import INSERT statements for Express + MySQL / MariaDB server deployment.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadSQL}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
          >
            <HardDrive className="w-4 h-4" />
            <span>Export SQL Snapshot (.sql)</span>
          </button>
        </div>

        <div className="glass-panel rounded-xl p-5 space-y-3 flex flex-col justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-slate-900">
              <RotateCcw className="w-5 h-5 text-rose-600" />
              <span>Reset Workspace to Demo</span>
            </div>
            <p className="text-xs text-slate-500">
              Clear local edits and restore the initial Harix Microfin multi-branch sample dataset.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setResetConfirmOpen(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Restore Demo Seed Data</span>
          </button>
        </div>
      </div>

      {/* Restore JSON Panel */}
      <div className="glass-panel rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2 font-bold text-slate-900">
          <Upload className="w-4 h-4 text-[#2563EB]" />
          <span>Restore Workspace from Backup (.json)</span>
        </div>

        <div className="border-2 border-dashed border-slate-300 rounded-xl p-5 bg-slate-50/70 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs text-slate-600">
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              onChange={handleUploadBackup}
              className="block text-xs text-slate-700"
            />
            <div className="mt-1.5 text-slate-500">
              {backupFileName
                ? `Selected "${backupFileName}"`
                : 'Select a Vasool360 .json backup file to inspect record counts before restoring.'}
            </div>
          </div>

          {parsedBackup && (
            <button
              type="button"
              onClick={handleConfirmRestore}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg shrink-0 cursor-pointer"
            >
              <FileCheck className="w-4 h-4" />
              <span>Confirm &amp; Restore Workspace</span>
            </button>
          )}
        </div>

        {parsedBackup && (
          <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 text-xs grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <div className="text-slate-500">Backup Tenant</div>
              <div className="font-bold text-slate-900">
                {parsedBackup.settings?.company?.name || 'Vasool360'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Customers</div>
              <div className="font-bold font-mono-num text-[#2563EB]">
                {(parsedBackup.customers || []).length}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Loans</div>
              <div className="font-bold font-mono-num text-[#2563EB]">
                {(parsedBackup.loans || []).length}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Receipts</div>
              <div className="font-bold font-mono-num text-emerald-700">
                {(parsedBackup.collections || []).length}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Live Table Record Inventory */}
      <div className="glass-panel rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
          <Layers className="w-4 h-4 text-[#2563EB]" />
          <span>Live Workspace Record Inventory</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {inventory.map((item) => (
            <div key={item.label} className="border border-slate-200 rounded-lg p-3 bg-white/70">
              <div className="text-xs text-slate-500">{item.label}</div>
              <div className="text-xl font-extrabold font-mono-num text-slate-900 mt-0.5">{item.count}</div>
            </div>
          ))}
        </div>
      </div>

      <Modal
        open={resetConfirmOpen}
        onClose={() => setResetConfirmOpen(false)}
        title="Restore Demo Dataset?"
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setResetConfirmOpen(false)}
              className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                resetDemoData();
                setResetConfirmOpen(false);
              }}
              className="px-4 py-2 text-[13.5px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer"
            >
              Yes, Reset Workspace
            </button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          This replaces all current local records with the factory demo dataset. Download a JSON backup first if you want to keep your changes.
        </p>
      </Modal>
    </div>
  );
}
