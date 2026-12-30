import { randomBytes } from 'node:crypto';
import { isMysqlConnected, getMemoryStore, getPool, withTransaction } from '../config/db.js';
import { addDaysISO, formatINR, formatNextCode, getTodayISO } from '../../src/utils/formatters.js';
import {
  applyCollectionToSchedule,
  applyMonthlyInterestPartPayment,
  LOAN_TYPES,
  normalizeLoanTypeFilter,
} from '../utils/loanCalculator.js';
import { postDoubleEntryVoucher } from '../utils/doubleEntryLedger.js';
import { recordActivityDiff, recordGeoLog } from '../utils/auditDiff.js';

export async function listCollectionsHandler(req, res, next) {
  try {
    const { branchId = 'ALL', lineId = 'ALL', loanType = 'ALL', from = '', to = '' } = req.query;

    if (isMysqlConnected()) {
      const pool = getPool();
      const where = ['1=1'];
      const params = [];
      if (branchId && branchId !== 'ALL') {
        where.push('c.branch_id = ?');
        params.push(branchId);
      }
      if (lineId && lineId !== 'ALL') {
        where.push('c.line_id = ?');
        params.push(lineId);
      }
      if (loanType && loanType !== 'ALL') {
        where.push('l.loan_type = ?');
        const normalizedType = normalizeLoanTypeFilter(loanType);
        params.push(normalizedType === LOAN_TYPES.BIWEEKLY ? 'Bi-Weekly' : normalizedType);
      }
      if (from) {
        where.push('c.collection_date >= ?');
        params.push(from);
      }
      if (to) {
        where.push('c.collection_date <= ?');
        params.push(to);
      }
      const [rows] = await pool.execute(
        `SELECT c.*, l.loan_type FROM collections c
         LEFT JOIN loans l ON l.id = c.loan_id
         WHERE ${where.join(' AND ')}
         ORDER BY c.collection_date DESC, c.id DESC`,
        params
      );
      const collections = rows.map((r) => ({
        id: r.id,
        receiptNo: r.receipt_no,
        loanId: r.loan_id,
        customerId: r.customer_id,
        branchId: r.branch_id,
        lineId: r.line_id,
        staffId: r.staff_id,
        date: r.collection_date,
        installmentIdsPaid:
          typeof r.schedule_ids_json === 'string' ? JSON.parse(r.schedule_ids_json) : r.schedule_ids_json || [],
        skippedInstallmentIds:
          typeof r.skipped_ids_json === 'string' ? JSON.parse(r.skipped_ids_json) : r.skipped_ids_json || [],
        selectionMode: r.selection_mode,
        paymentMode: r.payment_mode,
        cashAmount: Number(r.cash_amount),
        bankAmount: Number(r.bank_amount),
        utrRef: r.utr_ref || '',
        dueAmount: Number(r.due_amount),
        paidAmount: Number(r.paid_amount),
        penaltyAmount: Number(r.penalty_amount),
        originalPenalty: Number(r.original_penalty),
        deferredPrincipal: Boolean(r.is_interest_only),
        penaltyWaived: Boolean(r.penalty_waived),
        principalReduction: Number(r.principal_reduction),
        remarks: r.remarks || '',
        reprintCount: Number(r.reprint_count || 0),
        isVoided: Boolean(r.is_void),
        voidReason: r.void_reason || '',
        gpsLat: r.gps_lat || '',
        gpsLng: r.gps_lng || '',
        clientTxnId: r.client_txn_id || '',
      }));
      return res.json({ ok: true, collections });
    }

    const store = getMemoryStore();
    const loanMap = new Map((store.loans || []).map((l) => [l.id, l]));
    const collections = (store.collections || []).filter((c) => {
      if (branchId !== 'ALL' && c.branchId !== branchId) return false;
      if (lineId !== 'ALL' && c.lineId !== lineId) return false;
      if (loanType !== 'ALL' && loanMap.get(c.loanId)?.loanType !== loanType) return false;
      if (from && c.date < from) return false;
      if (to && c.date > to) return false;
      return true;
    });
    return res.json({ ok: true, collections });
  } catch (err) {
    return next(err);
  }
}

export async function commitCollectionTransaction(connOrStore, payload, user) {
  const {
    loanId,
    date = getTodayISO(),
    dueAmount = 0,
    paidAmount = 0,
    penaltyAmount = 0,
    paymentMode = 'Cash',
    cashAmount = 0,
    bankAmount = 0,
    utrRef = '',
    targetInstallmentNo = null,
    selectedInstallmentNos = [],
    selectionMode = 'FIFO',
    remarks = '',
    principalReduction = 0,
    payOption = 'Full',
    deferredPrincipal = false,
    penaltyWaived = false,
    originalPenalty = 0,
    clientTxnId = null,
    gpsLat = '',
    gpsLng = '',
  } = payload;

  const explicitNos =
    Array.isArray(selectedInstallmentNos) && selectedInstallmentNos.length > 0
      ? selectedInstallmentNos.map((n) => Number(n)).filter((n) => n > 0)
      : null;

  if (isMysqlConnected() && typeof connOrStore?.execute === 'function') {
    if (clientTxnId) {
      const [dup] = await connOrStore.execute('SELECT * FROM collections WHERE client_txn_id = ? LIMIT 1', [clientTxnId]);
      if (dup[0]) return { duplicate: true, receipt: dup[0] };
    }

    const [loanRows] = await connOrStore.execute('SELECT * FROM loans WHERE id = ? FOR UPDATE', [loanId]);
    const targetLoanRow = loanRows[0];
    if (!targetLoanRow) {
      const err = new Error('Loan account not found');
      err.statusCode = 404;
      throw err;
    }

    const [schedRows] = await connOrStore.execute(
      'SELECT * FROM loan_schedules WHERE loan_id = ? ORDER BY installment_no ASC FOR UPDATE',
      [loanId]
    );
    const targetLoan = {
      id: targetLoanRow.id,
      loanType: normalizeLoanTypeFilter(targetLoanRow.loan_type),
      customerId: targetLoanRow.customer_id,
      branchId: targetLoanRow.branch_id,
      lineId: targetLoanRow.line_id,
      staffId: targetLoanRow.staff_id,
      principal: Number(targetLoanRow.principal),
      interestRate: Number(targetLoanRow.interest_rate),
      totalPayable: Number(targetLoanRow.total_payable),
      status: targetLoanRow.status,
      schedule: schedRows.map((s) => ({
        installmentNo: s.installment_no,
        dueDate: s.due_date,
        principalDue: Number(s.principal_due),
        interestDue: Number(s.interest_due),
        dueAmount: Number(s.due_amount),
        paidAmount: Number(s.paid_amount),
        paidPrincipal: Number(s.paid_principal),
        paidInterest: Number(s.paid_interest),
        penaltyPaid: Number(s.penalty_paid),
        deferredPrincipal: Boolean(s.deferred_principal),
        paidDate: s.paid_date || '',
        status: s.status,
      })),
    };

    const effectivePenalty =
      targetLoan.loanType === LOAN_TYPES.DAILY ? 0 : Math.max(0, Number(penaltyAmount || 0));
    const isDeferred =
      Boolean(deferredPrincipal || payOption === 'InterestOnly') &&
      targetLoan.loanType !== LOAN_TYPES.DAILY;

    let updatedLoan = applyCollectionToSchedule(
      targetLoan,
      paidAmount,
      effectivePenalty,
      date,
      targetInstallmentNo,
      { deferredPrincipal: isDeferred, selectedInstallmentNos: explicitNos }
    );

    if (targetLoan.loanType === LOAN_TYPES.MONTHLY_INT && Number(principalReduction) > 0 && !isDeferred) {
      updatedLoan = applyMonthlyInterestPartPayment(updatedLoan, principalReduction);
    }

    const prevMap = new Map(targetLoan.schedule.map((s) => [Number(s.installmentNo), s]));
    const paidInstallmentNos = updatedLoan.schedule
      .filter((s) => {
        const prevS = prevMap.get(Number(s.installmentNo));
        return (
          prevS &&
          (Number(s.paidAmount || 0) > Number(prevS.paidAmount || 0) ||
            Number(s.penaltyPaid || 0) > Number(prevS.penaltyPaid || 0) ||
            (!prevS.deferredPrincipal && Boolean(s.deferredPrincipal)))
        );
      })
      .map((s) => Number(s.installmentNo))
      .sort((a, b) => a - b);

    const installmentIdsPaid = paidInstallmentNos.length > 0 ? paidInstallmentNos : explicitNos || [];
    const maxPaidNo = installmentIdsPaid.length > 0 ? Math.max(...installmentIdsPaid) : 0;
    const skippedInstallmentIds =
      maxPaidNo > 0
        ? updatedLoan.schedule
            .filter(
              (s) =>
                Number(s.installmentNo) < maxPaidNo &&
                s.status !== 'Paid' &&
                Number(s.dueAmount || 0) > Number(s.paidAmount || 0)
            )
            .map((s) => Number(s.installmentNo))
        : [];
    const isOutOfOrder = skippedInstallmentIds.length > 0;

    for (const s of updatedLoan.schedule) {
      const displayStatus =
        s.status !== 'Paid' &&
        Number(s.installmentNo) < maxPaidNo &&
        Number(s.dueAmount || 0) > Number(s.paidAmount || 0)
          ? 'Skipped'
          : s.status;

      await connOrStore.execute(
        `UPDATE loan_schedules
         SET paid_amount = ?, paid_principal = ?, paid_interest = ?, penalty_paid = ?,
             deferred_principal = ?, paid_date = ?, status = ?
         WHERE loan_id = ? AND installment_no = ?`,
        [
          s.paidAmount,
          s.paidPrincipal || 0,
          s.paidInterest || 0,
          s.penaltyPaid || 0,
          s.deferredPrincipal ? 1 : 0,
          s.paidDate || null,
          displayStatus,
          loanId,
          s.installmentNo,
        ]
      );
    }

    if (updatedLoan.status === 'Closed') {
      await connOrStore.execute('UPDATE loans SET status = ?, closed_date = ? WHERE id = ?', [
        'Closed',
        date,
        loanId,
      ]);
    }

    const [settingsRows] = await connOrStore.execute('SELECT prefixes FROM company_settings WHERE id = 1 LIMIT 1');
    const prefixes =
      typeof settingsRows[0]?.prefixes === 'string'
        ? JSON.parse(settingsRows[0].prefixes)
        : settingsRows[0]?.prefixes || {};
    const rcpPrefix = prefixes.receipt || 'RCP-';

    const [rcpRows] = await connOrStore.execute('SELECT id FROM collections ORDER BY id DESC LIMIT 1');
    const lastRcp = rcpRows[0]?.id || `${rcpPrefix}0000`;
    const nextNum = (parseInt(String(lastRcp).replace(/\D/g, ''), 10) || 0) + 1;
    const receiptId = `${rcpPrefix}${String(nextNum).padStart(4, '0')}`;

    const effectivePrincipalRed = isDeferred ? 0 : Number(principalReduction || 0);
    const totalCollected = Number(paidAmount || 0) + effectivePenalty + effectivePrincipalRed;
    const effCash =
      paymentMode === 'Cash' ? totalCollected : paymentMode === 'Split' ? Number(cashAmount || 0) : 0;
    const effBank =
      paymentMode === 'Bank' || paymentMode === 'UPI'
        ? totalCollected
        : paymentMode === 'Split'
        ? Number(bankAmount || 0)
        : 0;

    const [custRows] = await connOrStore.execute('SELECT name FROM customers WHERE id = ? LIMIT 1', [
      targetLoan.customerId,
    ]);
    const custName = custRows[0]?.name || targetLoan.customerId;

    await connOrStore.execute(
      `INSERT INTO collections
       (id, receipt_no, loan_id, customer_id, branch_id, line_id, staff_id, collection_date, schedule_ids_json, skipped_ids_json, selection_mode, payment_mode, cash_amount, bank_amount, utr_ref, due_amount, paid_amount, penalty_amount, original_penalty, is_interest_only, penalty_waived, principal_reduction, remarks, gps_lat, gps_lng, client_txn_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        receiptId,
        receiptId,
        loanId,
        targetLoan.customerId,
        targetLoan.branchId,
        targetLoan.lineId,
        user?.staffId || targetLoan.staffId,
        date,
        JSON.stringify(installmentIdsPaid),
        JSON.stringify(skippedInstallmentIds),
        isOutOfOrder ? 'Selective' : selectionMode || 'FIFO',
        paymentMode,
        effCash,
        effBank,
        utrRef || null,
        Number(dueAmount || 0),
        Number(paidAmount || 0) + effectivePrincipalRed,
        effectivePenalty,
        targetLoan.loanType === LOAN_TYPES.DAILY ? 0 : Number(originalPenalty || effectivePenalty),
        isDeferred ? 1 : 0,
        penaltyWaived && targetLoan.loanType !== LOAN_TYPES.DAILY ? 1 : 0,
        effectivePrincipalRed,
        remarks || (isDeferred ? 'Interest Only (Due Deferred)' : ''),
        gpsLat ? Number(gpsLat) : null,
        gpsLng ? Number(gpsLng) : null,
        clientTxnId || null,
      ]
    );

    const duesTag = installmentIdsPaid.length > 0 ? ` [Dues #${installmentIdsPaid.join(', #')}]` : '';
    await postDoubleEntryVoucher(connOrStore, {
      date,
      voucherType: 'Receipt',
      branchId: targetLoan.branchId,
      refId: receiptId,
      particulars: `Collection Receipt ${receiptId} - ${loanId} (${custName})${duesTag}`,
      cashAmount: effCash,
      bankAmount: effBank,
      debitAccount: effCash > 0 && effBank > 0 ? 'Cash & Bank' : effCash > 0 ? 'Cash in Hand' : 'HDFC Current Bank A/c',
      creditAccount: 'Loan Interest & Recovery Income',
      flow: 'IN',
      createdBy: user?.name || 'System',
    });

    if (isOutOfOrder || (selectionMode === 'Selective' && installmentIdsPaid.length > 0)) {
      await recordActivityDiff(connOrStore, {
        action: isOutOfOrder ? 'Selective Out-of-Order Payment' : 'Selective Installment Payment',
        entityType: 'collection',
        entityId: receiptId,
        loanId,
        customerId: targetLoan.customerId,
        receiptId,
        staffId: user?.staffId || '',
        staffName: user?.name || 'Staff',
        diff: { installmentIdsPaid, skippedInstallmentIds, amount: totalCollected },
        note: isOutOfOrder
          ? `Paid Due(s) #${installmentIdsPaid.join(', #')} while leaving earlier Due(s) #${skippedInstallmentIds.join(', #')} unpaid.`
          : `Manually selected Due(s) #${installmentIdsPaid.join(', #')}.`,
        date,
      });
    }

    if (gpsLat && gpsLng) {
      await recordGeoLog(connOrStore, {
        staffId: user?.staffId || null,
        username: user?.username || '',
        branchId: targetLoan.branchId,
        eventType: 'Collection',
        lat: gpsLat,
        lng: gpsLng,
        status: 'Success',
      });
    }

    return {
      receipt: {
        id: receiptId,
        receiptNo: receiptId,
        loanId,
        customerId: targetLoan.customerId,
        branchId: targetLoan.branchId,
        lineId: targetLoan.lineId,
        staffId: user?.staffId || targetLoan.staffId,
        date,
        dueAmount: Number(dueAmount || 0),
        paidAmount: Number(paidAmount || 0) + effectivePrincipalRed,
        penaltyAmount: effectivePenalty,
        installmentIdsPaid,
        skippedInstallmentIds,
        selectionMode: isOutOfOrder ? 'Selective' : selectionMode || 'FIFO',
        isOutOfOrder,
        paymentMode,
        cashAmount: effCash,
        bankAmount: effBank,
        utrRef,
        deferredPrincipal: isDeferred,
        penaltyWaived: Boolean(penaltyWaived && targetLoan.loanType !== LOAN_TYPES.DAILY),
        remarks,
        gpsLat,
        gpsLng,
      },
    };
  }

  // Synchronized runtime store mode
  const store = connOrStore;
  if (clientTxnId && (store.collections || []).some((c) => c.clientTxnId === clientTxnId)) {
    const existingRcp = store.collections.find((c) => c.clientTxnId === clientTxnId);
    return { duplicate: true, receipt: existingRcp };
  }

  const targetLoan = (store.loans || []).find((l) => l.id === loanId);
  if (!targetLoan) {
    const err = new Error('Loan account not found');
    err.statusCode = 404;
    throw err;
  }

  const customer = (store.customers || []).find((c) => c.id === targetLoan.customerId);
  const custName = customer?.name || targetLoan.customerId;
  const effectivePenalty =
    targetLoan.loanType === LOAN_TYPES.DAILY ? 0 : Math.max(0, Number(penaltyAmount || 0));
  const isDeferred =
    Boolean(deferredPrincipal || payOption === 'InterestOnly') &&
    targetLoan.loanType !== LOAN_TYPES.DAILY;

  let updatedLoan = applyCollectionToSchedule(
    targetLoan,
    paidAmount,
    effectivePenalty,
    date,
    targetInstallmentNo,
    { deferredPrincipal: isDeferred, selectedInstallmentNos: explicitNos }
  );

  if (targetLoan.loanType === LOAN_TYPES.MONTHLY_INT && Number(principalReduction) > 0 && !isDeferred) {
    updatedLoan = applyMonthlyInterestPartPayment(updatedLoan, principalReduction);
  }

  const prevMap = new Map((targetLoan.schedule || []).map((s) => [Number(s.installmentNo), s]));
  const paidInstallmentNos = (updatedLoan.schedule || [])
    .filter((s) => {
      const prevS = prevMap.get(Number(s.installmentNo));
      return (
        prevS &&
        (Number(s.paidAmount || 0) > Number(prevS.paidAmount || 0) ||
          Number(s.penaltyPaid || 0) > Number(prevS.penaltyPaid || 0) ||
          (!prevS.deferredPrincipal && Boolean(s.deferredPrincipal)))
      );
    })
    .map((s) => Number(s.installmentNo))
    .sort((a, b) => a - b);

  const installmentIdsPaid = paidInstallmentNos.length > 0 ? paidInstallmentNos : explicitNos || [];
  const maxPaidNo = installmentIdsPaid.length > 0 ? Math.max(...installmentIdsPaid) : 0;
  const skippedInstallmentIds =
    maxPaidNo > 0
      ? (updatedLoan.schedule || [])
          .filter(
            (s) =>
              Number(s.installmentNo) < maxPaidNo &&
              s.status !== 'Paid' &&
              Number(s.dueAmount || 0) > Number(s.paidAmount || 0)
          )
          .map((s) => Number(s.installmentNo))
      : [];
  const isOutOfOrder = skippedInstallmentIds.length > 0;

  if (isDeferred) {
    const ptp = {
      id: `PTP-${Date.now().toString().slice(-5)}`,
      date,
      note: `Interest Only (Due Deferred): Collected ${formatINR(paidAmount)}.`,
      nextReminderDate: addDaysISO(date, 7),
      loggedBy: user?.name || 'Staff',
    };
    updatedLoan = { ...updatedLoan, ptpLogs: [ptp, ...(updatedLoan.ptpLogs || [])] };
  }

  const rcpPrefix = store.settings?.prefixes?.receipt || 'RCP-';
  const receiptId = formatNextCode(rcpPrefix, store.collections || [], 'id', 4);
  const effectivePrincipalRed = isDeferred ? 0 : Number(principalReduction || 0);
  const totalCollected = Number(paidAmount || 0) + effectivePenalty + effectivePrincipalRed;
  const effCash =
    paymentMode === 'Cash' ? totalCollected : paymentMode === 'Split' ? Number(cashAmount || 0) : 0;
  const effBank =
    paymentMode === 'Bank' || paymentMode === 'UPI'
      ? totalCollected
      : paymentMode === 'Split'
      ? Number(bankAmount || 0)
      : 0;

  const receipt = {
    id: receiptId,
    receiptNo: receiptId,
    loanId,
    customerId: targetLoan.customerId,
    branchId: targetLoan.branchId,
    lineId: targetLoan.lineId,
    staffId: user?.staffId || targetLoan.staffId,
    date,
    dueAmount: Number(dueAmount || 0),
    paidAmount: Number(paidAmount || 0) + effectivePrincipalRed,
    penaltyAmount: effectivePenalty,
    originalPenalty: targetLoan.loanType === LOAN_TYPES.DAILY ? 0 : Number(originalPenalty || effectivePenalty),
    penaltyWaived: Boolean(penaltyWaived && targetLoan.loanType !== LOAN_TYPES.DAILY),
    principalReduction: effectivePrincipalRed,
    payOption: isDeferred ? 'InterestOnly' : payOption,
    deferredPrincipal: isDeferred,
    installmentIdsPaid,
    skippedInstallmentIds,
    selectionMode: isOutOfOrder ? 'Selective' : selectionMode || 'FIFO',
    isOutOfOrder,
    paymentMode,
    cashAmount: effCash,
    bankAmount: effBank,
    utrRef,
    remarks: remarks || (isDeferred ? 'Interest Only (Due Deferred)' : ''),
    reprintCount: 0,
    isVoided: false,
    gpsLat,
    gpsLng,
    clientTxnId: clientTxnId || undefined,
  };

  store.loans = (store.loans || []).map((l) => (l.id === loanId ? updatedLoan : l));
  store.collections = [receipt, ...(store.collections || [])];

  const duesTag = installmentIdsPaid.length > 0 ? ` [Dues #${installmentIdsPaid.join(', #')}]` : '';
  await postDoubleEntryVoucher(store, {
    date,
    voucherType: 'Receipt',
    branchId: targetLoan.branchId,
    refId: receiptId,
    particulars: `Collection Receipt ${receiptId} - ${loanId} (${custName})${duesTag}`,
    cashAmount: effCash,
    bankAmount: effBank,
    debitAccount: effCash > 0 && effBank > 0 ? 'Cash & Bank' : effCash > 0 ? 'Cash in Hand' : 'HDFC Current Bank A/c',
    creditAccount: 'Loan Interest & Recovery Income',
    flow: 'IN',
    createdBy: user?.name || 'System',
  });

  if (isOutOfOrder || (selectionMode === 'Selective' && installmentIdsPaid.length > 0)) {
    await recordActivityDiff(store, {
      action: isOutOfOrder ? 'Selective Out-of-Order Payment' : 'Selective Installment Payment',
      entityType: 'collection',
      entityId: receiptId,
      loanId,
      customerId: targetLoan.customerId,
      receiptId,
      staffId: user?.staffId || '',
      staffName: user?.name || 'Staff',
      diff: { installmentIdsPaid, skippedInstallmentIds, amount: totalCollected },
      note: isOutOfOrder
        ? `Paid Due(s) #${installmentIdsPaid.join(', #')} while leaving earlier Due(s) #${skippedInstallmentIds.join(', #')} unpaid.`
        : `Manually selected Due(s) #${installmentIdsPaid.join(', #')}.`,
      date,
    });
  }

  return { receipt };
}

export async function createCollectionHandler(req, res, next) {
  try {
    const payload = req.body || {};
    const store = getMemoryStore();
    const mcSettings = store.settings?.makerChecker || {};
    const guardMode = mcSettings.selectiveGuardMode || 'approval_required';
    const isSupervisor = req.user?.role === 'SuperAdmin' || req.user?.role === 'Manager';

    const selNos = Array.isArray(payload.selectedInstallmentNos)
      ? payload.selectedInstallmentNos.map((n) => Number(n)).filter((n) => n > 0)
      : [];

    if (selNos.length > 0 && !payload.bypassSelectiveApproval) {
      const result = await withTransaction(async (connOrStore, { isMysql }) => {
        let sched = [];
        let targetLoan = null;
        if (isMysql) {
          const [lRows] = await connOrStore.execute('SELECT * FROM loans WHERE id = ? LIMIT 1', [payload.loanId]);
          targetLoan = lRows[0];
          const [sRows] = await connOrStore.execute(
            'SELECT installment_no, due_amount, paid_amount, status FROM loan_schedules WHERE loan_id = ?',
            [payload.loanId]
          );
          sched = sRows.map((s) => ({
            installmentNo: s.installment_no,
            dueAmount: Number(s.due_amount),
            paidAmount: Number(s.paid_amount),
            status: s.status,
          }));
        } else {
          targetLoan = (connOrStore.loans || []).find((l) => l.id === payload.loanId);
          sched = targetLoan?.schedule || [];
        }

        const maxSel = Math.max(...selNos);
        const skipped = sched.filter(
          (s) =>
            Number(s.installmentNo) < maxSel &&
            !selNos.includes(Number(s.installmentNo)) &&
            s.status !== 'Paid' &&
            Number(s.dueAmount || 0) > Number(s.paidAmount || 0)
        );

        if (skipped.length > 0 && !isSupervisor) {
          if (guardMode === 'manager_only') {
            const err = new Error('Out-of-order installment payment requires Manager or SuperAdmin');
            err.statusCode = 403;
            throw err;
          }
          if (guardMode === 'approval_required') {
            const totalAmt =
              Number(payload.paidAmount || 0) +
              Number(payload.penaltyAmount || 0) +
              Number(payload.principalReduction || 0);
            const summary = `${payload.loanId} · Selective Dues #${selNos.join(', #')} (Skipping #${skipped
              .map((s) => s.installmentNo)
              .join(', #')})`;

            if (isMysql) {
              const [rows] = await connOrStore.execute('SELECT id FROM approvals ORDER BY id DESC LIMIT 1');
              const last = rows[0]?.id || 'MC-0000';
              const nextNum = (parseInt(String(last).replace(/\D/g, ''), 10) || 0) + 1;
              const mcId = `MC-${String(nextNum).padStart(4, '0')}`;
              await connOrStore.execute(
                `INSERT INTO approvals (id, type, ref_id, branch_id, payload, amount, summary, status, requested_by, requested_at)
                 VALUES (?, 'SelectiveDue', ?, ?, ?, ?, ?, 'Pending', ?, ?)`,
                [
                  mcId,
                  payload.loanId,
                  targetLoan?.branch_id || req.user.branchId || 'BR-01',
                  JSON.stringify({ ...payload, clientTxnId: payload.clientTxnId || `MC-${Date.now()}` }),
                  totalAmt,
                  summary,
                  req.user.name,
                  payload.date || getTodayISO(),
                ]
              );
              return { queued: true, approvalId: mcId };
            }

            const mcId = formatNextCode('MC-', connOrStore.makerCheckerApprovals || [], 'id', 4);
            const item = {
              id: mcId,
              actionType: 'Selective Collection',
              refId: payload.loanId,
              branchId: targetLoan?.branchId || req.user.branchId || 'BR-01',
              requestedBy: req.user.name,
              requestedAt: payload.date || getTodayISO(),
              amount: totalAmt,
              summary,
              status: 'Pending',
              payload: { ...payload, clientTxnId: payload.clientTxnId || `MC-${Date.now()}` },
            };
            connOrStore.makerCheckerApprovals = [item, ...(connOrStore.makerCheckerApprovals || [])];
            return { queued: true, approvalId: mcId };
          }
        }
        return null;
      });

      if (result?.queued) {
        return res.status(202).json({ ok: true, ...result });
      }
    }

    const out = await withTransaction((connOrStore) =>
      commitCollectionTransaction(connOrStore, payload, req.user)
    );
    return res.status(201).json({ ok: true, ...out });
  } catch (err) {
    return next(err);
  }
}

export async function voidCollectionHandler(req, res, next) {
  try {
    const { id } = req.params;
    const { reason = 'Voided by supervisor', managerPin = '' } = req.body || {};

    const result = await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        const [rows] = await connOrStore.execute('SELECT * FROM collections WHERE id = ? FOR UPDATE', [id]);
        const rcp = rows[0];
        if (!rcp || rcp.is_void) {
          const err = new Error('Receipt not found or already voided');
          err.statusCode = 404;
          throw err;
        }
        const [settingsRows] = await connOrStore.execute(
          'SELECT maker_checker_config FROM company_settings WHERE id = 1 LIMIT 1'
        );
        const makerChecker = typeof settingsRows[0]?.maker_checker_config === 'string'
          ? JSON.parse(settingsRows[0].maker_checker_config)
          : settingsRows[0]?.maker_checker_config || {};
        const configuredPin = String(makerChecker.managerApprovalPin || '');
        const needsApproval = makerChecker.requireVoidApproval !== false;
        const pinAuthorized = configuredPin && String(managerPin) === configuredPin;
        if (req.user?.role !== 'SuperAdmin' && needsApproval && !pinAuthorized) {
          const approvalId = `VOID-${randomBytes(9).toString('hex')}`;
          await connOrStore.execute(
            `INSERT INTO approvals (id, type, ref_id, branch_id, payload, amount, summary, status, requested_by, requested_at)
             VALUES (?, 'VoidReceipt', ?, ?, ?, ?, ?, 'Pending', ?, ?)`,
            [
              approvalId,
              id,
              rcp.branch_id,
              JSON.stringify({ receiptId: id, reason }),
              Number(rcp.paid_amount || 0) + Number(rcp.penalty_amount || 0),
              `Void receipt ${id}: ${reason}`,
              req.user?.name || 'Staff',
              getTodayISO(),
            ]
          );
          return { queued: true, approvalId, receiptId: id };
        }
        await connOrStore.execute('UPDATE collections SET is_void = 1, void_reason = ? WHERE id = ?', [
          reason,
          id,
        ]);
        await postDoubleEntryVoucher(connOrStore, {
          date: getTodayISO(),
          voucherType: 'Journal',
          branchId: rcp.branch_id,
          refId: id,
          particulars: `VOID REVERSAL ${id} - ${rcp.loan_id} (${reason})`,
          cashAmount: Number(rcp.cash_amount || 0),
          bankAmount: Number(rcp.bank_amount || 0),
          debitAccount: 'Loan Interest & Recovery Income',
          creditAccount: Number(rcp.cash_amount || 0) > 0 ? 'Cash in Hand' : 'HDFC Current Bank A/c',
          flow: 'OUT',
          createdBy: req.user?.name || 'Admin',
        });
        return { voided: true, receiptId: id };
      }

      const store = connOrStore;
      const rcp = (store.collections || []).find((c) => c.id === id);
      if (!rcp || rcp.isVoided) {
        const err = new Error('Receipt not found or already voided');
        err.statusCode = 404;
        throw err;
      }
      const mcPin = String(store.settings?.makerChecker?.managerApprovalPin || '');
      const needsApproval = store.settings?.makerChecker?.requireVoidApproval !== false;
      if (req.user?.role !== 'SuperAdmin' && needsApproval && (!mcPin || String(managerPin) !== mcPin)) {
        const mcId = formatNextCode('MC-', store.makerCheckerApprovals || [], 'id', 4);
        const item = {
          id: mcId,
          actionType: 'Void Receipt',
          refId: id,
          branchId: rcp.branchId,
          requestedBy: req.user?.name || 'Staff',
          requestedAt: getTodayISO(),
          amount: Number(rcp.paidAmount || 0) + Number(rcp.penaltyAmount || 0),
          summary: `Void ${id} (${rcp.loanId}): ${reason}`,
          status: 'Pending',
          payload: { receiptId: id, reason },
        };
        store.makerCheckerApprovals = [item, ...(store.makerCheckerApprovals || [])];
        return { queued: true, approvalId: mcId };
      }

      rcp.isVoided = true;
      rcp.voidReason = reason;
      rcp.voidedBy = req.user?.name || 'Admin';
      await postDoubleEntryVoucher(store, {
        date: getTodayISO(),
        voucherType: 'Journal',
        branchId: rcp.branchId,
        refId: id,
        particulars: `VOID REVERSAL ${id} - ${rcp.loanId} (${reason})`,
        cashAmount: Number(rcp.cashAmount || 0),
        bankAmount: Number(rcp.bankAmount || 0),
        debitAccount: 'Loan Interest & Recovery Income',
        creditAccount: Number(rcp.cashAmount || 0) > 0 ? 'Cash in Hand' : 'HDFC Current Bank A/c',
        flow: 'OUT',
        createdBy: req.user?.name || 'Admin',
      });
      return { voided: true, receiptId: id };
    });

    return res.json({ ok: true, ...result });
  } catch (err) {
    return next(err);
  }
}

export async function incrementReprintHandler(req, res, next) {
  try {
    const { id } = req.params;
    const out = await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        await connOrStore.execute('UPDATE collections SET reprint_count = reprint_count + 1 WHERE id = ?', [id]);
        const [rows] = await connOrStore.execute('SELECT reprint_count FROM collections WHERE id = ?', [id]);
        return { id, reprintCount: Number(rows[0]?.reprint_count || 0) };
      }
      const rcp = (connOrStore.collections || []).find((c) => c.id === id);
      if (rcp) rcp.reprintCount = Number(rcp.reprintCount || 0) + 1;
      return { id, reprintCount: rcp?.reprintCount || 0 };
    });
    return res.json({ ok: true, ...out });
  } catch (err) {
    return next(err);
  }
}
