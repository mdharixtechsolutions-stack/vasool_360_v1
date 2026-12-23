import React, { useEffect, useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { ActiveFilterBanner, PageHeader, StatusIndicator } from '../components/CommonUI.jsx';
import { addDaysISO, exportToCSV, formatDateDisplay, formatINR, getTodayISO } from '../utils/formatters.js';
import { doesLineMatchLoanType, getLoanMetrics, LOAN_TYPES, normalizeLoanTypeFilter } from '../utils/loanCalculator.js';

export function ReportsPage({ reportType = 'collection' }) {
  const { state, isLoanTypeEnabled, navFilter, clearNavFilter, t } = useApp();
  const today = getTodayISO();

  const [fromDate, setFromDate] = useState(addDaysISO(today, -30));
  const [toDate, setToDate] = useState(today);
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [lineFilter, setLineFilter] = useState('ALL');
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [loanTypeFilter, setLoanTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedCustomerId, setSelectedCustomerId] = useState(state.customers[0]?.id || '');

  useEffect(() => {
    if (navFilter?.nonce > 0) {
      setLoanTypeFilter(normalizeLoanTypeFilter(navFilter.loanType) || 'ALL');
      setBranchFilter(navFilter.branchId || 'ALL');
      setLineFilter('ALL');
      setStaffFilter('ALL');
      setStatusFilter(navFilter.status || 'ALL');
      if (navFilter.datePreset === 'Today') {
        setFromDate(today);
        setToDate(today);
      } else {
        setFromDate(addDaysISO(today, -30));
        setToDate(today);
      }
    }
  }, [navFilter, today]);

  const reportTitles = {
    collection: t('collectionReport'),
    'demand-vs-collection': t('demandVsCollection'),
    outstanding: t('outstandingReport'),
    'paid-nonpaid': t('paidNonPaidList'),
    'customer-ledger': t('customerLedger'),
    closed: t('loanClosedReport'),
    'branch-summary': t('branchSummary'),
    'line-investment': t('lineInvestmentReport'),
  };

  const custMap = useMemo(() => new Map((state.customers || []).map((c) => [c.id, c])), [state.customers]);
  const loanMap = useMemo(() => new Map((state.loans || []).map((l) => [l.id, l])), [state.loans]);

  const filteredLoans = useMemo(() => {
    return (state.loans || []).filter((l) => {
      if (branchFilter !== 'ALL' && l.branchId !== branchFilter) return false;
      if (lineFilter !== 'ALL' && l.lineId !== lineFilter) return false;
      if (staffFilter !== 'ALL' && l.staffId !== staffFilter) return false;
      if (loanTypeFilter !== 'ALL' && l.loanType !== loanTypeFilter) return false;
      if (statusFilter !== 'ALL' && l.status !== statusFilter) return false;
      return true;
    });
  }, [state.loans, branchFilter, lineFilter, staffFilter, loanTypeFilter, statusFilter]);

  const collectionRows = useMemo(() => {
    return (state.collections || []).filter((c) => {
      if (c.date < fromDate || c.date > toDate) return false;
      if (branchFilter !== 'ALL' && c.branchId !== branchFilter) return false;
      if (lineFilter !== 'ALL' && c.lineId !== lineFilter) return false;
      if (staffFilter !== 'ALL' && c.staffId !== staffFilter) return false;
      if (loanTypeFilter !== 'ALL') {
        const l = loanMap.get(c.loanId);
        if (!l || l.loanType !== loanTypeFilter) return false;
      }
      return true;
    });
  }, [state.collections, fromDate, toDate, branchFilter, lineFilter, staffFilter, loanTypeFilter, loanMap]);

  const demandVsCollectionRows = useMemo(() => {
    return (state.lines || [])
      .filter(
        (ln) =>
          (branchFilter === 'ALL' || ln.branchId === branchFilter) &&
          (lineFilter === 'ALL' || ln.id === lineFilter) &&
          (loanTypeFilter === 'ALL' || doesLineMatchLoanType(ln, state.loans, loanTypeFilter))
      )
      .map((ln) => {
        const lnLoans = filteredLoans.filter((l) => l.lineId === ln.id);
        let demand = 0;
        lnLoans.forEach((l) => {
          (l.schedule || []).forEach((s) => {
            if (s.dueDate >= fromDate && s.dueDate <= toDate) {
              demand += Number(s.dueAmount || 0);
            }
          });
        });
        const collected = collectionRows
          .filter((c) => c.lineId === ln.id)
          .reduce((acc, c) => acc + Number(c.paidAmount || 0), 0);
        const pct = demand > 0 ? Math.round((collected / demand) * 100) : collected > 0 ? 100 : 0;
        return {
          line: ln,
          demand,
          collected,
          variance: Math.max(0, demand - collected),
          pct,
        };
      });
  }, [state.lines, filteredLoans, collectionRows, branchFilter, lineFilter, fromDate, toDate]);

  const branchSummaryRows = useMemo(() => {
    return (state.branches || [])
      .filter((b) => branchFilter === 'ALL' || b.id === branchFilter)
      .map((b) => {
        const bLoans = filteredLoans.filter((l) => l.branchId === b.id);
        const active = bLoans.filter((l) => l.status !== 'Closed');
        const closed = bLoans.filter((l) => l.status === 'Closed');
        const disbursed = bLoans.reduce((s, l) => s + Number(l.principal || 0), 0);
        const outstanding = active.reduce((s, l) => s + getLoanMetrics(l, today).totalOutstanding, 0);
        const collected = collectionRows
          .filter((c) => c.branchId === b.id)
          .reduce((s, c) => s + Number(c.paidAmount || 0), 0);
        return {
          branch: b,
          activeCount: active.length,
          closedCount: closed.length,
          disbursed,
          collected,
          outstanding,
        };
      });
  }, [state.branches, filteredLoans, collectionRows, branchFilter, today]);

  const lineInvestmentRows = useMemo(() => {
    return (state.lines || [])
      .filter(
        (ln) =>
          (branchFilter === 'ALL' || ln.branchId === branchFilter) &&
          (lineFilter === 'ALL' || ln.id === lineFilter) &&
          (loanTypeFilter === 'ALL' || doesLineMatchLoanType(ln, state.loans, loanTypeFilter))
      )
      .map((ln) => {
        const invs = (state.lineInvestments || []).filter(
          (i) => i.lineId === ln.id && i.date >= fromDate && i.date <= toDate
        );
        const invested = invs.filter((i) => i.entryType === 'Invest').reduce((s, i) => s + Number(i.amount || 0), 0);
        const income = invs.filter((i) => i.entryType === 'Line Income').reduce((s, i) => s + Number(i.amount || 0), 0);
        const expenses = invs.filter((i) => i.entryType === 'Line Expense').reduce((s, i) => s + Number(i.amount || 0), 0);
        const disbursed = filteredLoans
          .filter((l) => l.lineId === ln.id)
          .reduce((s, l) => s + Number(l.disbursedAmount || 0), 0);
        const collected = collectionRows
          .filter((c) => c.lineId === ln.id)
          .reduce((s, c) => s + Number(c.paidAmount || 0) + Number(c.penaltyAmount || 0), 0);
        const available = invested + income + collected - disbursed - expenses;
        const staffMem = state.staff.find((st) => st.id === ln.staffId);
        return {
          line: ln,
          staffName: staffMem?.name || '-',
          invested,
          disbursed,
          collected,
          income,
          expenses,
          available,
        };
      });
  }, [state.lines, state.lineInvestments, state.staff, filteredLoans, collectionRows, branchFilter, lineFilter, fromDate, toDate]);

  const handleExportCSV = () => {
    if (reportType === 'collection') {
      exportToCSV(
        `collection-report-${fromDate}-to-${toDate}.csv`,
        ['Receipt ID', 'Date', 'Loan ID', 'Customer', 'Dues Paid', 'Mode', 'Paid', 'Penalty'],
        collectionRows.map((c) => [
          c.id,
          c.date,
          c.loanId,
          custMap.get(c.customerId)?.name || c.customerId,
          Array.isArray(c.installmentIdsPaid) && c.installmentIdsPaid.length > 0
            ? c.installmentIdsPaid.map((n) => `#${n}`).join(', ')
            : '',
          c.paymentMode,
          c.paidAmount,
          c.penaltyAmount || 0,
        ])
      );
    } else if (reportType === 'outstanding') {
      exportToCSV(
        `outstanding-report-${today}.csv`,
        ['Loan ID', 'Customer', 'Type', 'Principal', 'Paid', 'Outstanding Principal', 'Total Outstanding'],
        filteredLoans
          .filter((l) => l.status !== 'Closed')
          .map((l) => {
            const m = getLoanMetrics(l, today);
            return [
              l.id,
              custMap.get(l.customerId)?.name || l.customerId,
              l.loanType,
              l.principal,
              m.totalPaid,
              m.outstandingPrincipal,
              m.totalOutstanding,
            ];
          })
      );
    } else if (reportType === 'branch-summary') {
      exportToCSV(
        `branch-summary-${today}.csv`,
        ['Branch', 'Active Loans', 'Closed Loans', 'Total Principal', 'Period Collected', 'Total Outstanding'],
        branchSummaryRows.map((r) => [
          r.branch.name,
          r.activeCount,
          r.closedCount,
          r.disbursed,
          r.collected,
          r.outstanding,
        ])
      );
    } else if (reportType === 'line-investment') {
      exportToCSV(
        `line-investment-report-${today}.csv`,
        ['Line', 'Agent', 'Invested', 'Disbursed', 'Collected', 'Line Income', 'Line Expenses', 'Available Balance'],
        lineInvestmentRows.map((r) => [
          r.line.name,
          r.staffName,
          r.invested,
          r.disbursed,
          r.collected,
          r.income,
          r.expenses,
          r.available,
        ])
      );
    } else {
      exportToCSV(
        `vasool360-${reportType}-${today}.csv`,
        ['Loan ID', 'Customer', 'Loan Type', 'Principal', 'Status'],
        filteredLoans.map((l) => [
          l.id,
          custMap.get(l.customerId)?.name || l.customerId,
          l.loanType,
          l.principal,
          l.status,
        ])
      );
    }
  };

  return (
    <div>
      <PageHeader
        title={reportTitles[reportType] || t('reports')}
        subtitle="Audit-ready financial & portfolio report with date, branch, line & staff filters"
        secondaryActions={
          <div className="flex items-center gap-2 no-print">
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t('exportCsv')}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t('print')}</span>
            </button>
          </div>
        }
        filters={
          <div className="flex flex-wrap items-center gap-2.5 w-full">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono-num bg-slate-50 border border-slate-200 rounded-lg"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono-num bg-slate-50 border border-slate-200 rounded-lg"
            />
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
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
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="ALL">All Lines</option>
              {state.lines.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
            <select
              value={staffFilter}
              onChange={(e) => setStaffFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="ALL">All Staff</option>
              {state.staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={loanTypeFilter}
              onChange={(e) => setLoanTypeFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="ALL">All Loan Types</option>
              {Object.values(LOAN_TYPES).map((lt) => (
                <option key={lt} value={lt}>
                  {isLoanTypeEnabled(lt) ? lt : `${lt} (Archived)`}
                </option>
              ))}
            </select>
          </div>
        }
      />

      <ActiveFilterBanner
        items={[
          loanTypeFilter !== 'ALL' ? loanTypeFilter : null,
          statusFilter !== 'ALL' ? statusFilter : null,
          fromDate === toDate ? `Date: ${formatDateDisplay(fromDate)}` : null,
          branchFilter !== 'ALL' ? state.branches.find((b) => b.id === branchFilter)?.name || branchFilter : null,
          lineFilter !== 'ALL' ? state.lines.find((l) => l.id === lineFilter)?.name || lineFilter : null,
        ]}
        onClear={() => {
          setLoanTypeFilter('ALL');
          setStatusFilter('ALL');
          setBranchFilter('ALL');
          setLineFilter('ALL');
          setStaffFilter('ALL');
          setFromDate(addDaysISO(today, -30));
          setToDate(today);
          clearNavFilter();
        }}
      />

      <div id="printable-area" className="glass-panel rounded-xl overflow-hidden">
        {reportType === 'collection' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="text-left px-4 py-3">Receipt</th>
                  <th className="text-left px-4 py-3">Date</th>
                  <th className="text-left px-4 py-3">Loan ID</th>
                  <th className="text-left px-4 py-3">Customer</th>
                  <th className="text-left px-4 py-3">Dues Paid</th>
                  <th className="text-left px-4 py-3">Mode</th>
                  <th className="text-right px-4 py-3">Paid Amt</th>
                  <th className="text-right px-4 py-3">Penalty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                {collectionRows.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5 font-semibold text-[#2563EB]">{c.id}</td>
                    <td className="px-4 py-2.5 text-slate-600">{formatDateDisplay(c.date)}</td>
                    <td className="px-4 py-2.5">{c.loanId}</td>
                    <td className="px-4 py-2.5 font-sans text-slate-900">{custMap.get(c.customerId)?.name}</td>
                    <td className="px-4 py-2.5 text-[#2563EB] font-semibold">
                      {Array.isArray(c.installmentIdsPaid) && c.installmentIdsPaid.length > 0
                        ? `#${c.installmentIdsPaid.join(', #')}`
                        : '-'}
                    </td>
                    <td className="px-4 py-2.5 font-sans">{c.paymentMode}</td>
                    <td className="px-4 py-2.5 text-right font-semibold text-emerald-700">{formatINR(c.paidAmount)}</td>
                    <td className="px-4 py-2.5 text-right text-rose-600">{formatINR(c.penaltyAmount)}</td>
                  </tr>
                ))}
                <tr className="bg-slate-50 font-bold">
                  <td colSpan={6} className="px-4 py-3 text-right">Total Period Collection:</td>
                  <td className="px-4 py-3 text-right text-emerald-700">
                    {formatINR(collectionRows.reduce((s, c) => s + Number(c.paidAmount || 0), 0))}
                  </td>
                  <td className="px-4 py-3 text-right text-rose-600">
                    {formatINR(collectionRows.reduce((s, c) => s + Number(c.penaltyAmount || 0), 0))}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {reportType === 'demand-vs-collection' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="text-left px-4 py-3">Line / Route</th>
                  <th className="text-left px-4 py-3">Frequency</th>
                  <th className="text-right px-4 py-3">Scheduled Demand</th>
                  <th className="text-right px-4 py-3">Actual Collected</th>
                  <th className="text-right px-4 py-3">Shortfall</th>
                  <th className="text-right px-4 py-3">Efficiency %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                {demandVsCollectionRows.map((r) => (
                  <tr key={r.line.id}>
                    <td className="px-4 py-3 font-sans font-semibold text-slate-900">{r.line.name}</td>
                    <td className="px-4 py-3 font-sans text-slate-600">{r.line.frequency}</td>
                    <td className="px-4 py-3 text-right">{formatINR(r.demand)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-emerald-700">{formatINR(r.collected)}</td>
                    <td className="px-4 py-3 text-right text-rose-600">{formatINR(r.variance)}</td>
                    <td className="px-4 py-3 text-right font-bold">{r.pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {reportType === 'outstanding' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="text-left px-4 py-3">Loan ID</th>
                  <th className="text-left px-4 py-3">Customer</th>
                  <th className="text-left px-4 py-3">Loan Type</th>
                  <th className="text-right px-4 py-3">Principal</th>
                  <th className="text-right px-4 py-3">Total Paid</th>
                  <th className="text-right px-4 py-3">Out. Principal</th>
                  <th className="text-right px-4 py-3">Out. Interest</th>
                  <th className="text-right px-4 py-3">Total Outstanding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                {filteredLoans
                  .filter((l) => l.status !== 'Closed')
                  .map((l) => {
                    const m = getLoanMetrics(l, today);
                    return (
                      <tr key={l.id}>
                        <td className="px-4 py-2.5 font-semibold text-[#2563EB]">{l.id}</td>
                        <td className="px-4 py-2.5 font-sans text-slate-900">{custMap.get(l.customerId)?.name}</td>
                        <td className="px-4 py-2.5 font-sans">{l.loanType}</td>
                        <td className="px-4 py-2.5 text-right">{formatINR(l.principal)}</td>
                        <td className="px-4 py-2.5 text-right text-emerald-700">{formatINR(m.totalPaid)}</td>
                        <td className="px-4 py-2.5 text-right">{formatINR(m.outstandingPrincipal)}</td>
                        <td className="px-4 py-2.5 text-right">{formatINR(m.outstandingInterest)}</td>
                        <td className="px-4 py-2.5 text-right font-bold text-rose-600">{formatINR(m.totalOutstanding)}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}

        {reportType === 'paid-nonpaid' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="text-left px-4 py-3">Loan ID</th>
                  <th className="text-left px-4 py-3">Customer</th>
                  <th className="text-left px-4 py-3">Type</th>
                  <th className="text-right px-4 py-3">Paid Today</th>
                  <th className="text-right px-4 py-3">Pending Today</th>
                  <th className="text-left px-4 py-3">Today Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLoans
                  .filter((l) => l.status !== 'Closed')
                  .map((l) => {
                    const paidToday = state.collections
                      .filter((c) => c.loanId === l.id && c.date === toDate)
                      .reduce((s, c) => s + Number(c.paidAmount || 0), 0);
                    const m = getLoanMetrics(l, toDate);
                    return (
                      <tr key={l.id}>
                        <td className="px-4 py-2.5 font-mono-num font-semibold text-[#2563EB]">{l.id}</td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{custMap.get(l.customerId)?.name}</td>
                        <td className="px-4 py-2.5">{l.loanType}</td>
                        <td className="px-4 py-2.5 text-right font-mono-num text-emerald-700 font-semibold">
                          {formatINR(paidToday)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono-num text-amber-700">
                          {formatINR(m.todayDue + m.overdueAmount)}
                        </td>
                        <td className="px-4 py-2.5">
                          <StatusIndicator status={paidToday > 0 ? 'Paid' : 'Pending'} />
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}

        {reportType === 'customer-ledger' && (
          <div className="p-5 space-y-4">
            <div className="flex items-center gap-3">
              <label className="text-xs font-medium text-slate-700">Select Customer:</label>
              <select
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50"
              >
                {state.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.id} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <table className="w-full text-xs border border-slate-200">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="text-left px-4 py-2.5">Date</th>
                  <th className="text-left px-4 py-2.5">Ref / Receipt</th>
                  <th className="text-left px-4 py-2.5">Loan ID</th>
                  <th className="text-left px-4 py-2.5">Transaction</th>
                  <th className="text-right px-4 py-2.5">Debit (Disbursed)</th>
                  <th className="text-right px-4 py-2.5">Credit (Paid)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                {state.loans
                  .filter((l) => l.customerId === selectedCustomerId)
                  .map((l) => (
                    <tr key={`d-${l.id}`}>
                      <td className="px-4 py-2.5">{formatDateDisplay(l.disbursementDate)}</td>
                      <td className="px-4 py-2.5">{l.id}</td>
                      <td className="px-4 py-2.5">{l.id}</td>
                      <td className="px-4 py-2.5 font-sans">Loan Sanctioned ({l.loanType})</td>
                      <td className="px-4 py-2.5 text-right text-rose-600">{formatINR(l.totalPayable)}</td>
                      <td className="px-4 py-2.5 text-right">-</td>
                    </tr>
                  ))}
                {state.collections
                  .filter((c) => c.customerId === selectedCustomerId)
                  .map((c) => (
                    <tr key={`c-${c.id}`}>
                      <td className="px-4 py-2.5">{formatDateDisplay(c.date)}</td>
                      <td className="px-4 py-2.5 text-[#2563EB]">{c.id}</td>
                      <td className="px-4 py-2.5">{c.loanId}</td>
                      <td className="px-4 py-2.5 font-sans">
                        Collection ({c.paymentMode})
                        {Array.isArray(c.installmentIdsPaid) && c.installmentIdsPaid.length > 0
                          ? ` — Dues #${c.installmentIdsPaid.join(', #')}`
                          : ''}
                      </td>
                      <td className="px-4 py-2.5 text-right">-</td>
                      <td className="px-4 py-2.5 text-right text-emerald-700">{formatINR(c.paidAmount)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        {reportType === 'closed' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="text-left px-4 py-3">Loan ID</th>
                  <th className="text-left px-4 py-3">Customer</th>
                  <th className="text-left px-4 py-3">Type</th>
                  <th className="text-left px-4 py-3">Closed Date</th>
                  <th className="text-right px-4 py-3">Principal</th>
                  <th className="text-right px-4 py-3">Total Collected</th>
                  <th className="text-left px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                {filteredLoans
                  .filter((l) => l.status === 'Closed')
                  .map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3 font-semibold text-[#2563EB]">{l.id}</td>
                      <td className="px-4 py-3 font-sans text-slate-900">{custMap.get(l.customerId)?.name}</td>
                      <td className="px-4 py-3 font-sans">{l.loanType}</td>
                      <td className="px-4 py-3">{formatDateDisplay(l.closedDate)}</td>
                      <td className="px-4 py-3 text-right">{formatINR(l.principal)}</td>
                      <td className="px-4 py-3 text-right text-emerald-700 font-semibold">
                        {formatINR(getLoanMetrics(l).totalPaid)}
                      </td>
                      <td className="px-4 py-3 font-sans">
                        <StatusIndicator status="Closed" />
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        {reportType === 'branch-summary' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="text-left px-4 py-3">Branch</th>
                  <th className="text-right px-4 py-3">Active Loans</th>
                  <th className="text-right px-4 py-3">Closed Loans</th>
                  <th className="text-right px-4 py-3">Disbursed Principal</th>
                  <th className="text-right px-4 py-3">Period Collected</th>
                  <th className="text-right px-4 py-3">Active Outstanding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                {branchSummaryRows.map((r) => (
                  <tr key={r.branch.id}>
                    <td className="px-4 py-3 font-sans font-semibold text-slate-900">{r.branch.name}</td>
                    <td className="px-4 py-3 text-right">{r.activeCount}</td>
                    <td className="px-4 py-3 text-right">{r.closedCount}</td>
                    <td className="px-4 py-3 text-right">{formatINR(r.disbursed)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700 font-semibold">{formatINR(r.collected)}</td>
                    <td className="px-4 py-3 text-right text-rose-600 font-semibold">{formatINR(r.outstanding)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {reportType === 'line-investment' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="text-left px-4 py-3">Line / Route</th>
                  <th className="text-left px-4 py-3">Assigned Staff</th>
                  <th className="text-right px-4 py-3">Invested Capital</th>
                  <th className="text-right px-4 py-3">Disbursed</th>
                  <th className="text-right px-4 py-3">Collections</th>
                  <th className="text-right px-4 py-3">Line Income</th>
                  <th className="text-right px-4 py-3">Line Expenses</th>
                  <th className="text-right px-4 py-3">Available Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono-num">
                {lineInvestmentRows.map((r) => (
                  <tr key={r.line.id}>
                    <td className="px-4 py-3 font-sans font-semibold text-slate-900">{r.line.name}</td>
                    <td className="px-4 py-3 font-sans text-slate-700">{r.staffName}</td>
                    <td className="px-4 py-3 text-right font-semibold text-[#2563EB]">{formatINR(r.invested)}</td>
                    <td className="px-4 py-3 text-right">{formatINR(r.disbursed)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700">{formatINR(r.collected)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700">{formatINR(r.income)}</td>
                    <td className="px-4 py-3 text-right text-rose-600">{formatINR(r.expenses)}</td>
                    <td className={`px-4 py-3 text-right font-bold ${r.available >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                      {formatINR(r.available)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
