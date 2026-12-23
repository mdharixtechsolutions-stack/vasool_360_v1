import React, { useEffect, useMemo, useState } from 'react';
import { Trash2, Plus, Edit2, Download, Printer, BookOpen, ArrowLeftRight, Lock, Unlock, ShieldAlert, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { ActionMenu, ActiveFilterBanner, Modal, PageHeader, StatusIndicator } from '../components/CommonUI.jsx';
import { exportToCSV, formatDateDisplay, formatINR, getTodayISO } from '../utils/formatters.js';
import {
  doesAccountEntryMatchLoanType,
  getLoanMetrics,
  normalizeLoanTypeFilter,
} from '../utils/loanCalculator.js';

const LEDGER_GROUPS = ['Assets', 'Liabilities', 'Income', 'Expense', 'Capital', 'Cash', 'Bank'];

export function AccountsPage({ activeTab = 'daybook' }) {
  const {
    state,
    authUser,
    enabledLoanTypes,
    financialTotals,
    navFilter,
    clearNavFilter,
    addLedger,
    updateLedger,
    deleteLedger,
    addAccountEntry,
    addContraVoucher,
    deleteAccountEntry,
    updateSettings,
    showToast,
    t,
  } = useApp();

  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');

  useEffect(() => {
    if (navFilter?.nonce > 0) {
      setTypeFilter(normalizeLoanTypeFilter(navFilter.loanType) || 'ALL');
      setBranchFilter(navFilter.branchId || 'ALL');
    }
  }, [navFilter]);

  // Ledger Master modal
  const [ledgerModalOpen, setLedgerModalOpen] = useState(false);
  const [editingLedger, setEditingLedger] = useState(null);
  const [ledgerForm, setLedgerForm] = useState({
    name: '',
    group: 'Expense',
    code: '',
    openingBalance: 0,
    status: 'Active',
  });

  // Quick Voucher modal or inline Voucher Entry form
  const [voucherForm, setVoucherForm] = useState({
    voucherType: 'Payment', // Receipt | Payment | Contra | Journal
    date: getTodayISO(),
    branchId: state.branches[0]?.id || 'BR-01',
    paymentMode: 'Cash',
    contraDirection: 'Cash to Bank',
    debitAccount: 'Office Rent & Utilities',
    creditAccount: 'Cash in Hand',
    amount: 0,
    particulars: '',
  });
  const [voucherModalOpen, setVoucherModalOpen] = useState(false);

  const tabTitles = {
    'ledger-create': t('ledgerCreate'),
    'voucher-entry': t('voucherEntry'),
    daybook: t('dayBook'),
    cashbook: t('cashBook'),
    bankbook: t('bankBook'),
    trial: t('trialBalance'),
    pnl: t('profitLoss'),
    bs: t('balanceSheet'),
  };

  const dateFilteredEntries = useMemo(() => {
    return (state.accountEntries || []).filter((e) => {
      if (branchFilter !== 'ALL' && e.branchId !== branchFilter) return false;
      if (typeFilter !== 'ALL' && !doesAccountEntryMatchLoanType(e, state, typeFilter)) return false;
      if (fromDate && e.date < fromDate) return false;
      if (toDate && e.date > toDate) return false;
      const q = search.toLowerCase();
      if (q && !e.particulars.toLowerCase().includes(q) && !e.id.toLowerCase().includes(q)) {
        return false;
      }
      if (activeTab === 'cashbook') return Number(e.cashAmount || 0) > 0;
      if (activeTab === 'bankbook') return Number(e.bankAmount || 0) > 0;
      return true;
    });
  }, [state, activeTab, search, fromDate, toDate, branchFilter, typeFilter]);

  const filteredBookTotals = useMemo(() => {
    let cash = 0;
    let bank = 0;
    dateFilteredEntries.forEach((e) => {
      const sign = e.flow === 'IN' ? 1 : -1;
      cash += sign * Number(e.cashAmount || 0);
      bank += sign * Number(e.bankAmount || 0);
    });
    return { cash, bank };
  }, [dateFilteredEntries]);

  const statements = useMemo(() => {
    let capitalTotal = 0;
    let totalExpenses = 0;
    let totalOtherIncome = 0;
    let totalDisbursed = 0;
    let totalCollections = 0;

    (state.accountEntries || []).forEach((e) => {
      if (fromDate && e.date < fromDate) return;
      if (toDate && e.date > toDate) return;
      const amt = Number(e.cashAmount || 0) + Number(e.bankAmount || 0);
      if (e.type === 'Capital') capitalTotal += amt;
      else if (e.type === 'Expense') totalExpenses += amt;
      else if (e.type === 'Income') totalOtherIncome += amt;
      else if (e.type === 'Disbursement') totalDisbursed += amt;
      else if (e.type === 'Collection') totalCollections += amt;
    });

    let interestEarned = 0;
    let outstandingPrincipalTotal = 0;
    (state.loans || []).forEach((l) => {
      if (l.interestMode === 'Pre-deducted') {
        interestEarned += Number(l.totalInterest || 0);
      } else {
        interestEarned += (l.schedule || []).reduce((s, i) => s + Number(i.paidInterest || 0), 0);
      }
      if (l.status !== 'Closed') {
        outstandingPrincipalTotal += getLoanMetrics(l).outstandingPrincipal;
      }
    });

    const totalRevenue = interestEarned + totalOtherIncome;
    const netProfit = totalRevenue - totalExpenses;

    return {
      capitalTotal,
      totalExpenses,
      totalOtherIncome,
      totalDisbursed,
      totalCollections,
      interestEarned,
      totalRevenue,
      netProfit,
      outstandingPrincipalTotal,
    };
  }, [state.accountEntries, state.loans, fromDate, toDate]);

  // Ledger Master Handlers
  const openCreateLedger = () => {
    setEditingLedger(null);
    setLedgerForm({ name: '', group: 'Expense', code: '', openingBalance: 0, status: 'Active' });
    setLedgerModalOpen(true);
  };

  const openEditLedger = (l) => {
    setEditingLedger(l);
    setLedgerForm({ ...l });
    setLedgerModalOpen(true);
  };

  const handleSaveLedger = (e) => {
    e.preventDefault();
    if (editingLedger) updateLedger(editingLedger.id, ledgerForm);
    else addLedger(ledgerForm);
    setLedgerModalOpen(false);
  };

  // Voucher Submit Handler (Receipt, Payment, Contra, Journal)
  const handleVoucherSubmit = (e) => {
    e.preventDefault();
    const amt = Number(voucherForm.amount || 0);
    if (amt <= 0) return;

    if (voucherForm.voucherType === 'Contra') {
      addContraVoucher({
        date: voucherForm.date,
        branchId: voucherForm.branchId,
        fromMode: voucherForm.contraDirection,
        amount: amt,
        particulars: voucherForm.particulars || voucherForm.contraDirection,
      });
    } else {
      const isCash = voucherForm.paymentMode === 'Cash';
      const isReceipt = voucherForm.voucherType === 'Receipt';
      const isJournal = voucherForm.voucherType === 'Journal';

      const accType = isJournal
        ? 'Journal'
        : isReceipt
        ? voucherForm.creditAccount.toLowerCase().includes('capital')
          ? 'Capital'
          : 'Income'
        : 'Expense';

      addAccountEntry({
        date: voucherForm.date,
        type: accType,
        voucherType: voucherForm.voucherType,
        particulars: voucherForm.particulars,
        branchId: voucherForm.branchId,
        cashAmount: isJournal ? 0 : isCash ? amt : 0,
        bankAmount: isJournal ? 0 : isCash ? 0 : amt,
        journalAmount: isJournal ? amt : 0,
        debitAccount: voucherForm.debitAccount,
        creditAccount: voucherForm.creditAccount,
        flow: isReceipt ? 'IN' : 'OUT',
      });
    }

    setVoucherModalOpen(false);
    setVoucherForm((p) => ({ ...p, amount: 0, particulars: '' }));
  };

  const handleExportAccountCSV = () => {
    exportToCSV(
      `vasool360-${activeTab}-${getTodayISO()}.csv`,
      ['Voucher ID', 'Date', 'Voucher Type', 'Particulars', 'Debit Account', 'Credit Account', 'Flow', 'Cash', 'Bank'],
      dateFilteredEntries.map((e) => [
        e.id,
        e.date,
        e.voucherType || e.type,
        e.particulars,
        e.debitAccount || '',
        e.creditAccount || '',
        e.flow,
        e.cashAmount || 0,
        e.bankAmount || 0,
      ])
    );
    showToast('Accounting ledger exported to CSV');
  };

  const isBookView = ['daybook', 'cashbook', 'bankbook'].includes(activeTab);

  return (
    <div className="space-y-5">
      <PageHeader
        title={tabTitles[activeTab] || t('accounts')}
        subtitle={
          typeFilter !== 'ALL' || branchFilter !== 'ALL' || fromDate || toDate
            ? `Filtered Cash Net: ${formatINR(filteredBookTotals.cash)} · Bank Net: ${formatINR(filteredBookTotals.bank)} (${dateFilteredEntries.length} entries)`
            : `Live Cash in Hand: ${formatINR(financialTotals.cashInHand)} · Bank Balance: ${formatINR(financialTotals.bankBalance)} · Line Invest: ${formatINR(financialTotals.totalLineInvestment)}`
        }
        searchValue={isBookView || activeTab === 'ledger-create' ? search : undefined}
        onSearchChange={isBookView || activeTab === 'ledger-create' ? setSearch : undefined}
        searchPlaceholder={activeTab === 'ledger-create' ? 'Search ledger name or group...' : 'Search particulars or voucher ID...'}
        primaryActionLabel={activeTab === 'ledger-create' ? 'Create Ledger' : activeTab === 'voucher-entry' ? undefined : 'New Voucher'}
        onPrimaryAction={activeTab === 'ledger-create' ? openCreateLedger : activeTab === 'voucher-entry' ? undefined : () => setVoucherModalOpen(true)}
        secondaryActions={
          <div className="flex items-center gap-2">
            {isBookView && (
              <button
                type="button"
                onClick={handleExportAccountCSV}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-[13.5px] font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-4 h-4 text-emerald-600" />
                <span>{t('exportCsv')}</span>
              </button>
            )}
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
          activeTab !== 'ledger-create' &&
          activeTab !== 'voucher-entry' && (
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
              {isBookView && (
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
              )}
              <div className="flex items-center gap-1.5 text-[13px] text-slate-600">
                <span>{t('fromDate')}:</span>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
                />
                <span>{t('toDate')}:</span>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono-num"
                />
              </div>
            </div>
          )
        }
      />

      {isBookView && (
        <ActiveFilterBanner
          items={[
            typeFilter !== 'ALL' ? typeFilter : null,
            branchFilter !== 'ALL' ? state.branches.find((b) => b.id === branchFilter)?.name || branchFilter : null,
          ]}
          note={typeFilter !== 'ALL' ? 'Showing vouchers linked to this finance type' : ''}
          onClear={() => {
            setTypeFilter('ALL');
            setBranchFilter('ALL');
            setFromDate('');
            setToDate('');
            clearNavFilter();
          }}
        />
      )}

      {/* Audit Period Lock Banner */}
      {state.settings?.auditLock?.lockedThroughDate && (
        <div className="glass-panel rounded-xl px-4 py-3 border-amber-300/80 bg-amber-50/70 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-amber-900">
            <Lock className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>Audit Period Locked</strong> through{' '}
              <span className="font-mono-num font-bold">{formatDateDisplay(state.settings.auditLock.lockedThroughDate)}</span>.
              Backdated collections, loan entries, and voucher changes on or before this date are frozen.
            </span>
          </div>
          {(authUser?.role === 'SuperAdmin' || authUser?.role === 'Manager') && (
            <button
              type="button"
              onClick={() => updateSettings('auditLock', { enabled: false, lockedThroughDate: '' })}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-900 bg-white border border-amber-300 hover:bg-amber-100 rounded-lg cursor-pointer"
            >
              <Unlock className="w-3.5 h-3.5" />
              <span>Unlock Period</span>
            </button>
          )}
        </div>
      )}

      {/* 1. LEDGER CREATE / CHART OF ACCOUNTS */}
      {activeTab === 'ledger-create' && (
        <div className="glass-panel rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="text-left px-4 py-3">Ledger ID</th>
                  <th className="text-left px-4 py-3">Code</th>
                  <th className="text-left px-4 py-3">Ledger Account Name</th>
                  <th className="text-left px-4 py-3">Account Group</th>
                  <th className="text-right px-4 py-3">Opening Bal</th>
                  <th className="text-left px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(state.accountLedgers || [])
                  .filter((l) => !search || l.name.toLowerCase().includes(search.toLowerCase()) || l.group.toLowerCase().includes(search.toLowerCase()))
                  .map((l) => (
                    <tr key={l.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono-num font-bold text-[#2563EB]">{l.id}</td>
                      <td className="px-4 py-3 font-mono-num text-slate-500">{l.code || '-'}</td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{l.name}</td>
                      <td className="px-4 py-3 font-medium text-slate-700">{l.group}</td>
                      <td className="px-4 py-3 text-right font-mono-num">{formatINR(l.openingBalance)}</td>
                      <td className="px-4 py-3"><StatusIndicator status={l.status} /></td>
                      <td className="px-4 py-3 text-right">
                        <ActionMenu
                          items={[
                            { label: 'Edit Ledger', icon: Edit2, onClick: () => openEditLedger(l) },
                            { label: 'Delete Ledger', icon: Trash2, danger: true, onClick: () => deleteLedger(l.id) },
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. VOUCHER ENTRY (Receipt, Payment, Contra, Journal) */}
      {activeTab === 'voucher-entry' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <form onSubmit={handleVoucherSubmit} className="xl:col-span-5 glass-panel rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 font-bold text-slate-900 border-b border-slate-200 pb-3">
              <BookOpen className="w-4 h-4 text-[#2563EB]" />
              <span>Post Double-Entry Accounting Voucher</span>
            </div>

            <div className="grid grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-xl">
              {['Receipt', 'Payment', 'Contra', 'Journal'].map((vt) => (
                <button
                  key={vt}
                  type="button"
                  onClick={() => setVoucherForm({ ...voucherForm, voucherType: vt })}
                  className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                    voucherForm.voucherType === vt ? 'bg-[#2563EB] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {vt}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Voucher Date *</label>
                <input
                  type="date"
                  required
                  value={voucherForm.date}
                  onChange={(e) => setVoucherForm({ ...voucherForm, date: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Branch</label>
                <select
                  value={voucherForm.branchId}
                  onChange={(e) => setVoucherForm({ ...voucherForm, branchId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {state.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </div>
            </div>

            {voucherForm.voucherType === 'Contra' ? (
              <div className="bg-blue-50/60 border border-blue-200 rounded-xl p-3.5 space-y-2">
                <label className="block text-xs font-semibold text-slate-800">Contra Transfer Direction</label>
                <div className="grid grid-cols-2 gap-2">
                  {['Cash to Bank', 'Bank to Cash'].map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setVoucherForm({ ...voucherForm, contraDirection: dir })}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                        voucherForm.contraDirection === dir
                          ? 'bg-white border-[#2563EB] text-[#2563EB]'
                          : 'bg-white/60 border-slate-200 text-slate-600'
                      }`}
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>{dir}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Debit Ledger (Dr) *</label>
                  <select
                    value={voucherForm.debitAccount}
                    onChange={(e) => setVoucherForm({ ...voucherForm, debitAccount: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {(state.accountLedgers || []).map((l) => (
                      <option key={l.id} value={l.name}>{l.name} ({l.group})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Credit Ledger (Cr) *</label>
                  <select
                    value={voucherForm.creditAccount}
                    onChange={(e) => setVoucherForm({ ...voucherForm, creditAccount: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {(state.accountLedgers || []).map((l) => (
                      <option key={l.id} value={l.name}>{l.name} ({l.group})</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={voucherForm.amount}
                  onChange={(e) => setVoucherForm({ ...voucherForm, amount: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num font-bold text-base"
                />
              </div>
              {voucherForm.voucherType !== 'Contra' && voucherForm.voucherType !== 'Journal' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Cash / Bank Mode</label>
                  <select
                    value={voucherForm.paymentMode}
                    onChange={(e) => setVoucherForm({ ...voucherForm, paymentMode: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank">Bank / UPI</option>
                  </select>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Particulars / Narration *</label>
              <input
                type="text"
                required
                value={voucherForm.particulars}
                onChange={(e) => setVoucherForm({ ...voucherForm, particulars: e.target.value })}
                placeholder="e.g. Branch rent payment or cash deposit to HDFC"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 bg-[#2563EB] hover:bg-blue-700 text-white font-semibold rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Post {voucherForm.voucherType} Voucher</span>
            </button>
          </form>

          {/* Recent Vouchers Feed */}
          <div className="xl:col-span-7 glass-panel rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
              Recent Accounting Vouchers ({state.accountEntries.length})
            </div>
            <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="text-left px-3.5 py-2.5">Voucher</th>
                    <th className="text-left px-3.5 py-2.5">Date</th>
                    <th className="text-left px-3.5 py-2.5">Type</th>
                    <th className="text-left px-3.5 py-2.5">Dr / Cr & Narration</th>
                    <th className="text-right px-3.5 py-2.5">Amount</th>
                    <th className="text-right px-3.5 py-2.5">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.accountEntries.slice(0, 20).map((e) => {
                    const amt = Number(e.cashAmount || 0) + Number(e.bankAmount || 0) + Number(e.journalAmount || 0);
                    return (
                      <tr key={e.id} className="hover:bg-slate-50/70">
                        <td className="px-3.5 py-2.5 font-mono-num font-bold text-[#2563EB]">{e.id}</td>
                        <td className="px-3.5 py-2.5 font-mono-num text-slate-500 whitespace-nowrap">{formatDateDisplay(e.date)}</td>
                        <td className="px-3.5 py-2.5"><StatusIndicator status={e.voucherType || e.type} /></td>
                        <td className="px-3.5 py-2.5">
                          <div className="font-medium text-slate-900">{e.particulars}</div>
                          {(e.debitAccount || e.creditAccount) && (
                            <div className="text-xs text-slate-400">
                              Dr: {e.debitAccount} · Cr: {e.creditAccount}
                            </div>
                          )}
                        </td>
                        <td className={`px-3.5 py-2.5 text-right font-mono-num font-bold whitespace-nowrap ${e.flow === 'IN' ? 'text-emerald-700' : 'text-rose-600'}`}>
                          {formatINR(amt)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          {!e.refId && (
                            <button
                              type="button"
                              onClick={() => deleteAccountEntry(e.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. DAY BOOK / CASH BOOK / BANK BOOK */}
      {isBookView && (
        <div className="space-y-5">
          <div className="glass-panel rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="text-left px-4 py-3">Voucher</th>
                    <th className="text-left px-4 py-3">Date</th>
                    <th className="text-left px-4 py-3">Type</th>
                    <th className="text-left px-4 py-3">Particulars</th>
                    <th className="text-left px-4 py-3">Flow</th>
                    <th className="text-right px-4 py-3">Cash (₹)</th>
                    <th className="text-right px-4 py-3">Bank (₹)</th>
                    <th className="text-right px-4 py-3 no-print">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono-num">
                  {dateFilteredEntries.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-bold text-slate-700">{e.id}</td>
                      <td className="px-4 py-2.5 text-slate-500 whitespace-nowrap">{formatDateDisplay(e.date)}</td>
                      <td className="px-4 py-2.5 font-sans font-semibold text-slate-800">{e.voucherType || e.type}</td>
                      <td className="px-4 py-2.5 font-sans text-slate-700">{e.particulars}</td>
                      <td className="px-4 py-2.5 font-sans"><StatusIndicator status={e.flow} /></td>
                      <td className={`px-4 py-2.5 text-right font-bold ${e.flow === 'IN' ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {e.cashAmount > 0 ? `${e.flow === 'IN' ? '+' : '-'}${formatINR(e.cashAmount)}` : '-'}
                      </td>
                      <td className={`px-4 py-2.5 text-right font-bold ${e.flow === 'IN' ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {e.bankAmount > 0 ? `${e.flow === 'IN' ? '+' : '-'}${formatINR(e.bankAmount)}` : '-'}
                      </td>
                      <td className="px-4 py-2.5 text-right no-print">
                        {!e.refId && (
                          <button
                            type="button"
                            onClick={() => deleteAccountEntry(e.id)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title="Delete manual entry"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Audit Trails: Voided Receipts & Branch Transfer History */}
          {activeTab === 'daybook' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 no-print">
              <div className="glass-panel rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                    <ShieldAlert className="w-4 h-4 text-rose-600" />
                    <span>Void Receipt Audit Log ({(state.voidAuditLogs || []).length})</span>
                  </div>
                </div>
                <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {(state.voidAuditLogs || []).length === 0 ? (
                    <div className="p-5 text-xs text-slate-400 text-center">No voided receipts recorded.</div>
                  ) : (
                    (state.voidAuditLogs || []).map((v) => (
                      <div key={v.id} className="px-4 py-3 flex items-start justify-between gap-3 text-xs">
                        <div>
                          <div className="font-bold text-slate-900 font-mono-num">
                            {v.id} · Receipt {v.receiptId} ({v.loanId})
                          </div>
                          <div className="text-slate-600 mt-0.5">{v.reason}</div>
                          <div className="text-slate-400 mt-0.5">
                            By {v.voidedBy} on {formatDateDisplay(v.voidedAt)} · Rev: {v.reversalAccId}
                          </div>
                        </div>
                        <div className="font-mono-num font-bold text-rose-600 shrink-0">
                          {formatINR(v.amount)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="glass-panel rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                    <ArrowLeftRight className="w-4 h-4 text-[#2563EB]" />
                    <span>Branch Transfer Audit Log ({(state.branchTransferLogs || []).length})</span>
                  </div>
                </div>
                <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {(state.branchTransferLogs || []).length === 0 ? (
                    <div className="p-5 text-xs text-slate-400 text-center">No customer/loan transfers recorded.</div>
                  ) : (
                    (state.branchTransferLogs || []).map((tr) => {
                      const fromBr = state.branches.find((b) => b.id === tr.fromBranchId);
                      const toBr = state.branches.find((b) => b.id === tr.toBranchId);
                      return (
                        <div key={tr.id} className="px-4 py-3 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-slate-900 font-mono-num">
                              {tr.id} · {tr.entityType} {tr.entityId}
                            </span>
                            <span className="text-slate-400 font-mono-num">{formatDateDisplay(tr.date)}</span>
                          </div>
                          <div className="text-slate-700 font-medium mt-0.5 flex items-center gap-1.5">
                            <span>{fromBr?.name || tr.fromBranchId}</span>
                            <ArrowRight className="w-3 h-3 text-[#2563EB]" />
                            <span>{toBr?.name || tr.toBranchId}</span>
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            {tr.entityLabel} · {tr.reason} ({tr.transferredBy})
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. TRIAL BALANCE */}
      {activeTab === 'trial' && (
        <div className="glass-panel rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">Trial Balance (Real-Time Ledger Summary)</h2>
          </div>
          <table className="w-full font-mono-num">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <th className="text-left px-5 py-3 font-sans">Account Head</th>
                <th className="text-right px-5 py-3">Debit (₹)</th>
                <th className="text-right px-5 py-3">Credit (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="px-5 py-3 font-sans font-medium">Cash in Hand</td>
                <td className="px-5 py-3 text-right">{formatINR(Math.max(0, financialTotals.cashInHand))}</td>
                <td className="px-5 py-3 text-right">-</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-sans font-medium">Bank Account</td>
                <td className="px-5 py-3 text-right">{formatINR(Math.max(0, financialTotals.bankBalance))}</td>
                <td className="px-5 py-3 text-right">-</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-sans font-medium">Loan Portfolio (Outstanding Principal)</td>
                <td className="px-5 py-3 text-right">{formatINR(statements.outstandingPrincipalTotal)}</td>
                <td className="px-5 py-3 text-right">-</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-sans font-medium">Operating & Field Expenses</td>
                <td className="px-5 py-3 text-right">{formatINR(statements.totalExpenses)}</td>
                <td className="px-5 py-3 text-right">-</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-sans font-medium">Share Capital</td>
                <td className="px-5 py-3 text-right">-</td>
                <td className="px-5 py-3 text-right">{formatINR(statements.capitalTotal)}</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-sans font-medium">Interest & Processing Income</td>
                <td className="px-5 py-3 text-right">-</td>
                <td className="px-5 py-3 text-right">{formatINR(statements.totalRevenue)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* 5. PROFIT & LOSS */}
      {activeTab === 'pnl' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="glass-panel rounded-xl p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2">Income (Revenue)</h2>
            <div className="flex justify-between font-mono-num">
              <span className="text-slate-600 font-sans">Loan Interest Earned</span>
              <span className="font-semibold text-emerald-700">{formatINR(statements.interestEarned)}</span>
            </div>
            <div className="flex justify-between font-mono-num">
              <span className="text-slate-600 font-sans">Document Charges & Line Income</span>
              <span className="font-semibold text-emerald-700">{formatINR(statements.totalOtherIncome)}</span>
            </div>
            <div className="flex justify-between font-mono-num pt-3 border-t border-slate-200 font-bold text-base">
              <span className="font-sans">Total Revenue</span>
              <span className="text-emerald-700">{formatINR(statements.totalRevenue)}</span>
            </div>
          </div>

          <div className="glass-panel rounded-xl p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2">Expenses & Net Profit</h2>
            <div className="flex justify-between font-mono-num">
              <span className="text-slate-600 font-sans">Total Operating & Line Expenses</span>
              <span className="font-semibold text-rose-600">{formatINR(statements.totalExpenses)}</span>
            </div>
            <div className="flex justify-between font-mono-num pt-4 border-t border-slate-200 font-bold text-base">
              <span className="font-sans">Net Profit / (Loss)</span>
              <span className={statements.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'}>
                {formatINR(statements.netProfit)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 6. BALANCE SHEET */}
      {activeTab === 'bs' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="glass-panel rounded-xl p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2">Liabilities & Equity</h2>
            <div className="flex justify-between font-mono-num">
              <span className="text-slate-600 font-sans">Partner / Share Capital</span>
              <span className="font-semibold">{formatINR(statements.capitalTotal)}</span>
            </div>
            <div className="flex justify-between font-mono-num">
              <span className="text-slate-600 font-sans">Retained Earnings (Net Profit)</span>
              <span className="font-semibold">{formatINR(statements.netProfit)}</span>
            </div>
            <div className="flex justify-between font-mono-num pt-3 border-t border-slate-200 font-bold text-base">
              <span className="font-sans">Total Liabilities & Equity</span>
              <span>{formatINR(statements.capitalTotal + statements.netProfit)}</span>
            </div>
          </div>

          <div className="glass-panel rounded-xl p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2">Assets</h2>
            <div className="flex justify-between font-mono-num">
              <span className="text-slate-600 font-sans">Cash in Hand</span>
              <span className="font-semibold">{formatINR(financialTotals.cashInHand)}</span>
            </div>
            <div className="flex justify-between font-mono-num">
              <span className="text-slate-600 font-sans">Bank Balance</span>
              <span className="font-semibold">{formatINR(financialTotals.bankBalance)}</span>
            </div>
            <div className="flex justify-between font-mono-num">
              <span className="text-slate-600 font-sans">Line Capital Allocation</span>
              <span className="font-semibold">{formatINR(financialTotals.totalLineInvestment)}</span>
            </div>
            <div className="flex justify-between font-mono-num">
              <span className="text-slate-600 font-sans">Loans Receivable (Principal)</span>
              <span className="font-semibold">{formatINR(statements.outstandingPrincipalTotal)}</span>
            </div>
            <div className="flex justify-between font-mono-num pt-3 border-t border-slate-200 font-bold text-base">
              <span className="font-sans">Total Assets</span>
              <span>
                {formatINR(
                  financialTotals.cashInHand +
                    financialTotals.bankBalance +
                    financialTotals.totalLineInvestment +
                    statements.outstandingPrincipalTotal
                )}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Ledger Modal */}
      <Modal
        open={ledgerModalOpen}
        onClose={() => setLedgerModalOpen(false)}
        title={editingLedger ? `Edit Ledger — ${editingLedger.id}` : 'Create Account Ledger'}
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setLedgerModalOpen(false)} className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer">
              Cancel
            </button>
            <button type="submit" form="ledger-form" className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer">
              {editingLedger ? 'Save Ledger' : 'Create Ledger'}
            </button>
          </>
        }
      >
        <form id="ledger-form" onSubmit={handleSaveLedger} className="space-y-4">
          <div>
            <label className="block font-medium text-slate-700 mb-1">Ledger Name *</label>
            <input type="text" required value={ledgerForm.name} onChange={(e) => setLedgerForm({ ...ledgerForm, name: e.target.value })} placeholder="e.g. SBI Current Account" className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Account Group *</label>
              <select value={ledgerForm.group} onChange={(e) => setLedgerForm({ ...ledgerForm, group: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                {LEDGER_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Account Code</label>
              <input type="text" value={ledgerForm.code} onChange={(e) => setLedgerForm({ ...ledgerForm, code: e.target.value })} placeholder="e.g. 1005" className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Opening Balance (₹)</label>
              <input type="number" value={ledgerForm.openingBalance} onChange={(e) => setLedgerForm({ ...ledgerForm, openingBalance: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Status</label>
              <select value={ledgerForm.status} onChange={(e) => setLedgerForm({ ...ledgerForm, status: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>
        </form>
      </Modal>

      {/* Quick Voucher Modal from DayBook/CashBook/BankBook */}
      <Modal
        open={voucherModalOpen}
        onClose={() => setVoucherModalOpen(false)}
        title="Post Quick Voucher"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setVoucherModalOpen(false)} className="px-4 py-2 text-[13.5px] font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer">
              Cancel
            </button>
            <button type="submit" form="quick-voucher-form" className="px-4 py-2 text-[13.5px] font-semibold text-white bg-[#2563EB] rounded-lg cursor-pointer">
              Post Voucher
            </button>
          </>
        }
      >
        <form id="quick-voucher-form" onSubmit={handleVoucherSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Voucher Type</label>
              <select value={voucherForm.voucherType} onChange={(e) => setVoucherForm({ ...voucherForm, voucherType: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-semibold">
                <option value="Receipt">Receipt</option>
                <option value="Payment">Payment</option>
                <option value="Contra">Contra (Cash ↔ Bank)</option>
                <option value="Journal">Journal</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Date</label>
              <input type="date" value={voucherForm.date} onChange={(e) => setVoucherForm({ ...voucherForm, date: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Amount (₹)</label>
              <input type="number" min={1} required value={voucherForm.amount} onChange={(e) => setVoucherForm({ ...voucherForm, amount: Number(e.target.value) })} className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono-num font-bold" />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Mode</label>
              <select value={voucherForm.paymentMode} onChange={(e) => setVoucherForm({ ...voucherForm, paymentMode: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white">
                <option value="Cash">Cash</option>
                <option value="Bank">Bank / UPI</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Particulars</label>
            <input type="text" required value={voucherForm.particulars} onChange={(e) => setVoucherForm({ ...voucherForm, particulars: e.target.value })} className="w-full px-3 py-2 border border-slate-200 rounded-lg" />
          </div>
        </form>
      </Modal>
    </div>
  );
}
