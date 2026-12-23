import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Filter,
  History,
  Lock,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { StatusIndicator } from './CommonUI.jsx';
import { formatDateDisplay, formatINR } from '../utils/formatters.js';

export function ApprovalsHubModal({ open, onClose }) {
  const {
    state,
    pendingApprovalCounts,
    approveLineCollectionBatch,
    rejectLineCollectionBatch,
    approveSettlementRequest,
    rejectSettlementRequest,
    approveMakerCheckerItem,
    rejectMakerCheckerItem,
  } = useApp();

  const [tab, setTab] = useState('line'); // 'line' | 'settlement' | 'maker'
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [lineFilter, setLineFilter] = useState('ALL');
  const [staffFilter, setStaffFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('Pending');
  const [reviewNotes, setReviewNotes] = useState({});

  const lineBatches = useMemo(() => {
    return (state.lineCollectionApprovals || []).filter((b) => {
      if (branchFilter !== 'ALL' && b.branchId !== branchFilter) return false;
      if (lineFilter !== 'ALL' && b.lineId !== lineFilter) return false;
      if (staffFilter !== 'ALL' && b.staffId !== staffFilter) return false;
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      return true;
    });
  }, [state.lineCollectionApprovals, branchFilter, lineFilter, staffFilter, statusFilter]);

  const settlements = useMemo(() => {
    return (state.settlementApprovals || []).filter((s) => {
      if (branchFilter !== 'ALL' && s.branchId !== branchFilter) return false;
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      return true;
    });
  }, [state.settlementApprovals, branchFilter, statusFilter]);

  const makerItems = useMemo(() => {
    return (state.makerCheckerApprovals || []).filter((m) => {
      if (branchFilter !== 'ALL' && m.branchId !== branchFilter) return false;
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      return true;
    });
  }, [state.makerCheckerApprovals, branchFilter, statusFilter]);

  const auditLogs = useMemo(() => {
    return (state.activityAuditLogs || []).filter((a) => {
      if (branchFilter === 'ALL') return true;
      const ln = (state.loans || []).find((l) => l.id === a.loanId);
      return !ln || ln.branchId === branchFilter;
    });
  }, [state.activityAuditLogs, state.loans, branchFilter]);

  if (!open) return null;

  const getNote = (id) => reviewNotes[id] || '';
  const setNote = (id, val) => setReviewNotes((prev) => ({ ...prev, [id]: val }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-sm no-print">
      <div className="w-full max-w-6xl bg-white/95 backdrop-blur-xl border border-white/70 rounded-2xl shadow-2xl flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-200/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <span>Approvals Hub</span>
                <span className="text-xs font-mono-num font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800">
                  {pendingApprovalCounts.total} Pending
                </span>
              </h2>
              <p className="text-xs text-slate-500">
                Line-wise Collection Handovers, Foreclosure &amp; Part-Payment Settlements, and Maker–Checker Queue
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3 Approval Tabs + Shared Filters */}
        <div className="px-6 pt-3 pb-3 border-b border-slate-200/80 bg-slate-50/70 space-y-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('line')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer ${
                tab === 'line'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span>Line-wise Collection Approval</span>
              <span
                className={`font-mono-num text-xs px-1.5 py-0.5 rounded ${
                  tab === 'line' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {pendingApprovalCounts.lineCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab('settlement')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer ${
                tab === 'settlement'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span>Settlement Approval</span>
              <span
                className={`font-mono-num text-xs px-1.5 py-0.5 rounded ${
                  tab === 'settlement' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {pendingApprovalCounts.settlementCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab('maker')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer ${
                tab === 'maker'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <span>Other Maker–Checker Items</span>
              <span
                className={`font-mono-num text-xs px-1.5 py-0.5 rounded ${
                  tab === 'maker' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                }`}
              >
                {pendingApprovalCounts.makerCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTab('audit')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-bold rounded-xl transition-colors cursor-pointer ${
                tab === 'audit'
                  ? 'bg-[#2563EB] text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Selective Payment Audit Trail</span>
              <span
                className={`font-mono-num text-xs px-1.5 py-0.5 rounded ${
                  tab === 'audit' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                }`}
              >
                {auditLogs.length}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
              <Filter className="w-3.5 h-3.5" />
              <span>Filter:</span>
            </div>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="ALL">All Branches</option>
              {state.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            {tab === 'line' && (
              <>
                <select
                  value={lineFilter}
                  onChange={(e) => setLineFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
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
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  <option value="ALL">All Agents</option>
                  {state.staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </>
            )}

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="Pending">Pending Only</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
              <option value="ALL">All Status</option>
            </select>
          </div>
        </div>

        {/* Tab Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-3">
          {tab === 'line' && (
            <>
              {lineBatches.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-400">
                  No line-wise collection batches match this filter.
                </div>
              ) : (
                lineBatches.map((b) => {
                  const line = state.lines.find((l) => l.id === b.lineId);
                  const branch = state.branches.find((br) => br.id === b.branchId);
                  const staff = state.staff.find((s) => s.id === b.staffId);
                  const totalCollected = Number(b.cashCollected || 0) + Number(b.bankUpiCollected || 0);
                  const totalExpense = Number(b.fuelExpense || 0) + Number(b.teaExpense || 0);
                  const variance = Number(b.varianceAmount || 0);

                  return (
                    <div
                      key={b.id}
                      className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num text-xs font-bold text-[#2563EB]">{b.id}</span>
                            <span className="text-sm font-extrabold text-slate-900">
                              {line?.name || b.lineId}
                            </span>
                            {b.locked && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                                <Lock className="w-3 h-3" /> Locked &amp; Synced
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {branch?.name} · Agent: <strong>{staff?.name || b.staffId}</strong> · Date:{' '}
                            {formatDateDisplay(b.date)} · Receipts: <strong>{b.receiptCount}</strong>
                          </div>
                        </div>
                        <StatusIndicator status={b.status} />
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 bg-slate-50 rounded-xl p-3 text-xs">
                        <div>
                          <div className="text-slate-500">Cash Collected</div>
                          <div className="font-mono-num font-bold text-slate-900">{formatINR(b.cashCollected)}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">UPI / Bank</div>
                          <div className="font-mono-num font-bold text-[#2563EB]">{formatINR(b.bankUpiCollected)}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">Total Collected</div>
                          <div className="font-mono-num font-bold text-emerald-700">{formatINR(totalCollected)}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">Fuel + Tea Exp</div>
                          <div className="font-mono-num font-bold text-amber-700">{formatINR(totalExpense)}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">Actual Cash Handover</div>
                          <div className="font-mono-num font-bold text-slate-900">{formatINR(b.actualCashHandedOver)}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">Short / Excess</div>
                          <div
                            className={`font-mono-num font-extrabold ${
                              variance === 0
                                ? 'text-emerald-600'
                                : variance < 0
                                ? 'text-rose-600'
                                : 'text-amber-600'
                            }`}
                          >
                            {variance === 0 ? '₹0 (Matched)' : `${variance > 0 ? '+' : ''}${formatINR(variance)}`}
                          </div>
                        </div>
                      </div>

                      {b.status === 'Pending' ? (
                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                          <input
                            type="text"
                            value={getNote(b.id)}
                            onChange={(e) => setNote(b.id, e.target.value)}
                            placeholder="Optional checker verification note..."
                            className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => approveLineCollectionBatch(b.id, getNote(b.id))}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve &amp; Lock Day Book</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectLineCollectionBatch(b.id, getNote(b.id) || 'Cash recount needed')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      ) : (
                        b.reviewNote && (
                          <div className="text-xs text-slate-500">
                            Reviewed by <strong>{b.reviewedBy}</strong> ({formatDateDisplay(b.reviewedAt)}): {b.reviewNote}
                          </div>
                        )
                      )}
                    </div>
                  );
                })
              )}
            </>
          )}

          {tab === 'settlement' && (
            <>
              {settlements.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-400">
                  No settlement approval requests match this filter.
                </div>
              ) : (
                settlements.map((s) => {
                  const cust = state.customers.find((c) => c.id === s.customerId);
                  return (
                    <div
                      key={s.id}
                      className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num text-xs font-bold text-[#2563EB]">{s.id}</span>
                            <span className="text-sm font-extrabold text-slate-900">
                              {s.settlementType} — {s.loanId}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            Customer: <strong>{cust?.name || s.customerId}</strong> · Requested by:{' '}
                            <strong>{s.requestedBy}</strong> ({formatDateDisplay(s.requestedDate)}) · Mode:{' '}
                            <strong>{s.paymentMode}</strong>
                          </div>
                        </div>
                        <StatusIndicator status={s.status} />
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50 rounded-xl p-3 text-xs">
                        <div>
                          <div className="text-slate-500">Principal / Gross Due</div>
                          <div className="font-mono-num font-bold text-slate-900">{formatINR(s.principalBalance)}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">Interest Rebate</div>
                          <div className="font-mono-num font-bold text-amber-700">{formatINR(s.rebateAmount)}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">Penalty Waiver</div>
                          <div className="font-mono-num font-bold text-amber-700">{formatINR(s.penaltyWaiver)}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">Net Payable</div>
                          <div className="font-mono-num font-extrabold text-emerald-700 text-sm">
                            {formatINR(s.netPayable)}
                          </div>
                        </div>
                      </div>

                      {s.remarks && <div className="text-xs text-slate-600">Reason: {s.remarks}</div>}

                      {s.status === 'Pending' ? (
                        <div className="flex flex-wrap items-center gap-2.5 pt-1">
                          <input
                            type="text"
                            value={getNote(s.id)}
                            onChange={(e) => setNote(s.id, e.target.value)}
                            placeholder="Approval / waiver remarks..."
                            className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                          />
                          <button
                            type="button"
                            onClick={() => approveSettlementRequest(s.id, getNote(s.id))}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Approve &amp; Post Settlement</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectSettlementRequest(s.id, getNote(s.id) || 'Waiver declined')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      ) : (
                        s.reviewNote && (
                          <div className="text-xs text-slate-500">
                            Reviewed by <strong>{s.reviewedBy}</strong>: {s.reviewNote}
                          </div>
                        )
                      )}
                    </div>
                  );
                })
              )}
            </>
          )}

          {tab === 'maker' && (
            <>
              {makerItems.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-400">
                  No maker–checker items match this filter.
                </div>
              ) : (
                makerItems.map((m) => (
                  <div
                    key={m.id}
                    className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <ShieldCheck className="w-5 h-5 text-[#2563EB] shrink-0 mt-0.5" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num text-xs font-bold text-[#2563EB]">{m.id}</span>
                            <span className="text-sm font-extrabold text-slate-900">{m.actionType}</span>
                            <span className="font-mono-num text-xs font-bold text-slate-700">
                              {formatINR(m.amount)}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 mt-0.5">{m.summary}</div>
                          <div className="text-xs text-slate-400 mt-0.5">
                            Requested by <strong>{m.requestedBy}</strong> on {formatDateDisplay(m.requestedAt)}
                          </div>
                        </div>
                      </div>
                      <StatusIndicator status={m.status} />
                    </div>

                    {m.status === 'Pending' ? (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <input
                          type="text"
                          value={getNote(m.id)}
                          onChange={(e) => setNote(m.id, e.target.value)}
                          placeholder="Checker approval note..."
                          className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => approveMakerCheckerItem(m.id, getNote(m.id))}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Approve &amp; Execute</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => rejectMakerCheckerItem(m.id, getNote(m.id) || 'Declined by Manager')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    ) : (
                      m.reviewNote && (
                        <div className="text-xs text-slate-500">
                          Reviewed by <strong>{m.reviewedBy}</strong>: {m.reviewNote}
                        </div>
                      )
                    )}
                  </div>
                ))
              )}
            </>
          )}

          {tab === 'audit' && (
            <>
              {auditLogs.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-400">
                  No selective or out-of-order installment payment logs recorded yet.
                </div>
              ) : (
                auditLogs.map((log) => {
                  const cust = state.customers.find((c) => c.id === log.customerId);
                  return (
                    <div
                      key={log.id}
                      className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono-num text-xs font-bold text-[#2563EB]">{log.id}</span>
                          <span className="text-sm font-extrabold text-slate-900">{log.action}</span>
                          <span className="font-mono-num text-xs font-semibold text-slate-700">
                            {log.loanId} · {log.receiptId}
                          </span>
                        </div>
                        <div className="font-mono-num text-sm font-extrabold text-emerald-700">
                          {formatINR(log.amount)}
                        </div>
                      </div>
                      <div className="text-xs text-slate-700">{log.note}</div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-1 border-t border-slate-100">
                        <div>
                          Customer: <strong>{cust?.name || log.customerId}</strong> · Paid:{' '}
                          <span className="font-mono-num font-bold text-[#2563EB]">
                            #{(log.installmentIdsPaid || []).join(', #')}
                          </span>
                          {(log.skippedInstallmentIds || []).length > 0 && (
                            <span className="ml-2 font-mono-num font-bold text-amber-700">
                              Skipped Earlier: #{log.skippedInstallmentIds.join(', #')}
                            </span>
                          )}
                        </div>
                        <div className="font-mono-num">
                          {formatDateDisplay(log.date)} · Staff: {log.staffName}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
