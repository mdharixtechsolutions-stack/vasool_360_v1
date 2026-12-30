import { isMysqlConnected, getMemoryStore, getPool, withTransaction } from '../config/db.js';
import { addDaysISO, formatNextCode, getTodayISO } from '../../src/utils/formatters.js';
import {
  applyCollectionToSchedule,
  applyMonthlyInterestPartPayment,
  generateLoanPlan,
  getLoanMetrics,
  LOAN_TYPES,
  normalizeLoanTypeFilter,
  normalizePenaltyRule,
} from '../utils/loanCalculator.js';
import { postDoubleEntryVoucher } from '../utils/doubleEntryLedger.js';
import { recordActivityDiff } from '../utils/auditDiff.js';

function getPrefixForType(prefixes = {}, loanType) {
  if (loanType === LOAN_TYPES.DAILY) return prefixes.daily || 'DLY-';
  if (loanType === LOAN_TYPES.WEEKLY) return prefixes.weekly || 'WKL-';
  if (loanType === LOAN_TYPES.BIWEEKLY) return prefixes.biweekly || 'BWK-';
  if (loanType === LOAN_TYPES.MONTHLY_EMI) return prefixes.monthlyEmi || 'EMI-';
  return prefixes.monthlyInt || 'MNT-';
}

// The browser and loan engine use "Biweekly". Older production schemas use
// the MySQL ENUM label "Bi-Weekly", so translate at the database boundary.
function toDatabaseLoanType(loanType) {
  return loanType === LOAN_TYPES.BIWEEKLY ? 'Bi-Weekly' : loanType;
}

function fromDatabaseLoanType(loanType) {
  return normalizeLoanTypeFilter(loanType) || loanType;
}

export async function listLoansHandler(req, res, next) {
  try {
    const { loanType = 'ALL', status = 'ALL', branchId = 'ALL', lineId = 'ALL', search = '' } = req.query;
    const normType = normalizeLoanTypeFilter(loanType);

    if (isMysqlConnected()) {
      const pool = getPool();
      const where = ['1=1'];
      const params = [];
      if (normType && normType !== 'ALL') {
        where.push('l.loan_type = ?');
        params.push(toDatabaseLoanType(normType));
      }
      if (status && status !== 'ALL') {
        where.push('l.status = ?');
        params.push(status);
      }
      if (branchId && branchId !== 'ALL') {
        where.push('l.branch_id = ?');
        params.push(branchId);
      }
      if (lineId && lineId !== 'ALL') {
        where.push('l.line_id = ?');
        params.push(lineId);
      }
      if (search) {
        where.push('(l.loan_no LIKE ? OR c.name LIKE ? OR c.mobile LIKE ?)');
        const q = `%${search}%`;
        params.push(q, q, q);
      }

      const [loanRows] = await pool.execute(
        `SELECT l.*, c.name AS customer_name, c.mobile AS customer_mobile
         FROM loans l
         LEFT JOIN customers c ON c.id = l.customer_id
         WHERE ${where.join(' AND ')}
         ORDER BY l.loan_date DESC, l.id DESC`,
        params
      );
      const loanIds = loanRows.map((l) => l.id);
      let scheduleRows = [];
      if (loanIds.length > 0) {
        const placeholders = loanIds.map(() => '?').join(',');
        const [sRows] = await pool.execute(
          `SELECT * FROM loan_schedules WHERE loan_id IN (${placeholders}) ORDER BY loan_id, installment_no ASC`,
          loanIds
        );
        scheduleRows = sRows;
      }

      const schedByLoan = new Map();
      scheduleRows.forEach((s) => {
        if (!schedByLoan.has(s.loan_id)) schedByLoan.set(s.loan_id, []);
        schedByLoan.get(s.loan_id).push({
          installmentNo: s.installment_no,
          dueDate: s.due_date,
          principalDue: Number(s.principal_due),
          interestDue: Number(s.interest_due),
          penaltyDue: Number(s.penalty_due || 0),
          dueAmount: Number(s.due_amount),
          paidAmount: Number(s.paid_amount),
          paidPrincipal: Number(s.paid_principal),
          paidInterest: Number(s.paid_interest),
          penaltyPaid: Number(s.penalty_paid),
          deferredPrincipal: Boolean(s.deferred_principal),
          paidDate: s.paid_date || '',
          status: s.status,
        });
      });

      const loans = loanRows.map((r) => ({
        id: r.id,
        loanNo: r.loan_no,
        customerId: r.customer_id,
        customerName: r.customer_name,
        customerMobile: r.customer_mobile,
        branchId: r.branch_id,
        lineId: r.line_id,
        staffId: r.staff_id,
        loanType: fromDatabaseLoanType(r.loan_type),
        disbursementDate: r.loan_date,
        startDate: r.loan_date,
        principal: Number(r.principal),
        interestRate: Number(r.interest_rate),
        tenure: r.tenure_count,
        interestMode: r.interest_mode,
        docCharges: Number(r.doc_charges),
        disbursedAmount: Number(r.disbursed_amount),
        totalInterest: Number(r.total_interest),
        totalPayable: Number(r.total_payable),
        installmentAmount: Number(r.installment_amount),
        disbursementMode: r.disbursement_mode,
        penaltyEnabled: Boolean(r.penalty_enabled),
        penaltyRule: typeof r.penalty_rule_json === 'string' ? JSON.parse(r.penalty_rule_json) : r.penalty_rule_json,
        nominee: typeof r.nominee_json === 'string' ? JSON.parse(r.nominee_json) : r.nominee_json,
        guarantorCheques:
          typeof r.guarantor_cheques_json === 'string'
            ? JSON.parse(r.guarantor_cheques_json)
            : r.guarantor_cheques_json || [],
        ptpLogs: typeof r.ptp_logs_json === 'string' ? JSON.parse(r.ptp_logs_json) : r.ptp_logs_json || [],
        renewedFromLoanId: r.parent_loan_id || '',
        status: r.status,
        closedDate: r.closed_date || '',
        schedule: schedByLoan.get(r.id) || [],
      }));

      return res.json({ ok: true, loans });
    }

    const store = getMemoryStore();
    const custMap = new Map((store.customers || []).map((c) => [c.id, c]));
    const loans = (store.loans || []).filter((l) => {
      if (normType && normType !== 'ALL' && l.loanType !== normType) return false;
      if (status && status !== 'ALL' && l.status !== status) return false;
      if (branchId && branchId !== 'ALL' && l.branchId !== branchId) return false;
      if (lineId && lineId !== 'ALL' && l.lineId !== lineId) return false;
      if (search) {
        const q = String(search).toLowerCase();
        const c = custMap.get(l.customerId);
        return (
          l.id.toLowerCase().includes(q) ||
          (c?.name || '').toLowerCase().includes(q) ||
          (c?.mobile || '').includes(q)
        );
      }
      return true;
    });
    return res.json({ ok: true, loans });
  } catch (err) {
    return next(err);
  }
}

export async function getLoanByIdHandler(req, res, next) {
  try {
    const { id } = req.params;
    if (isMysqlConnected()) {
      const pool = getPool();
      const [rows] = await pool.execute('SELECT * FROM loans WHERE id = ? LIMIT 1', [id]);
      if (!rows[0]) return res.status(404).json({ ok: false, error: 'Loan not found' });
      const [sched] = await pool.execute(
        'SELECT * FROM loan_schedules WHERE loan_id = ? ORDER BY installment_no ASC',
        [id]
      );
      return res.json({
        ok: true,
        loan: { ...rows[0], loan_type: fromDatabaseLoanType(rows[0].loan_type), schedule: sched },
      });
    }
    const store = getMemoryStore();
    const loan = (store.loans || []).find((l) => l.id === id);
    if (!loan) return res.status(404).json({ ok: false, error: 'Loan not found' });
    return res.json({ ok: true, loan });
  } catch (err) {
    return next(err);
  }
}

export async function executeLoanCreation(connOrStore, payload, user) {
  const {
    customerMode = 'existing',
    customerId: existingCustomerId,
    newCustomer,
    loanType,
    principal,
    interestRate,
    tenure,
    interestMode,
    docCharges = 0,
    startDate = getTodayISO(),
    disbursementDate,
    branchId,
    lineId,
    staffId,
    disbursementMode = 'Cash',
    disbCashAmount = 0,
    disbBankAmount = 0,
    penaltyRule,
    nominee = {},
    guarantorCheques = [],
    renewedFromLoanId = null,
  } = payload;

  const loanDate = disbursementDate || startDate || getTodayISO();
  const plan = generateLoanPlan({
    loanType,
    principal: Number(principal),
    interestRate: Number(interestRate),
    tenure: Number(tenure),
    interestMode,
    docCharges: Number(docCharges || 0),
    startDate: loanDate,
  });

  const normalizedRule = normalizePenaltyRule(loanType, penaltyRule);
  const penaltyEnabled = loanType !== LOAN_TYPES.DAILY;

  const cashDisb =
    disbursementMode === 'Cash'
      ? plan.disbursedAmount
      : disbursementMode === 'Split'
      ? Number(disbCashAmount || 0)
      : 0;
  const bankDisb =
    disbursementMode === 'Bank' || disbursementMode === 'UPI'
      ? plan.disbursedAmount
      : disbursementMode === 'Split'
      ? Number(disbBankAmount || 0)
      : 0;

  if (isMysqlConnected() && typeof connOrStore?.execute === 'function') {
    const [settingsRows] = await connOrStore.execute(
      'SELECT prefixes, enabled_loan_types FROM company_settings WHERE id = 1 LIMIT 1'
    );
    const prefixes =
      typeof settingsRows[0]?.prefixes === 'string'
        ? JSON.parse(settingsRows[0].prefixes)
        : settingsRows[0]?.prefixes || {};

    let custId = existingCustomerId;
    let custName = '';
    if (customerMode === 'new' && newCustomer) {
      const [custRows] = await connOrStore.execute('SELECT id FROM customers ORDER BY id DESC LIMIT 1');
      const lastCust = custRows[0]?.id || 'CUS-0000';
      const nextCustNum = (parseInt(String(lastCust).replace(/\D/g, ''), 10) || 0) + 1;
      const cPrefix = prefixes.customer || 'CUS-';
      custId = `${cPrefix}${String(nextCustNum).padStart(4, '0')}`;
      custName = newCustomer.name;

      await connOrStore.execute(
        `INSERT INTO customers
         (id, customer_code, name, mobile, aadhaar, pan, dob, age, relation_tag, address, branch_id, line_id, lat, lng, photo_url, id_proof_url, signature_url, is_blacklisted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [
          custId,
          custId,
          newCustomer.name,
          newCustomer.mobile,
          newCustomer.aadhaar || null,
          newCustomer.pan || null,
          newCustomer.dob || null,
          newCustomer.age || null,
          newCustomer.relationTag || null,
          newCustomer.address || null,
          branchId,
          lineId,
          newCustomer.lat ? Number(newCustomer.lat) : null,
          newCustomer.lng ? Number(newCustomer.lng) : null,
          newCustomer.photo || null,
          newCustomer.idProof || null,
          newCustomer.signature || null,
        ]
      );
    } else {
      const [cRows] = await connOrStore.execute('SELECT name FROM customers WHERE id = ? LIMIT 1', [custId]);
      if (!cRows[0]) {
        const err = new Error('Selected customer does not exist');
        err.statusCode = 400;
        throw err;
      }
      custName = cRows[0].name;
    }

    const prefix = getPrefixForType(prefixes, loanType);
    const [loanIdRows] = await connOrStore.execute(
      'SELECT id FROM loans WHERE id LIKE ? ORDER BY id DESC LIMIT 1',
      [`${prefix}%`]
    );
    const lastLoanId = loanIdRows[0]?.id || `${prefix}0000`;
    const nextLoanNum = (parseInt(String(lastLoanId).replace(/\D/g, ''), 10) || 0) + 1;
    const loanId = `${prefix}${String(nextLoanNum).padStart(4, '0')}`;

    await connOrStore.execute(
      `INSERT INTO loans
       (id, loan_no, customer_id, branch_id, line_id, staff_id, loan_type, loan_date, principal, interest_rate, tenure_count, interest_mode, doc_charges, disbursed_amount, total_interest, total_payable, installment_amount, disbursement_mode, penalty_enabled, penalty_rule_json, nominee_json, guarantor_cheques_json, parent_loan_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active')`,
      [
        loanId,
        loanId,
        custId,
        branchId,
        lineId,
        staffId || user?.staffId || null,
        toDatabaseLoanType(loanType),
        loanDate,
        plan.principal,
        Number(interestRate),
        Number(tenure),
        interestMode,
        plan.docCharges,
        plan.disbursedAmount,
        plan.totalInterest,
        plan.totalPayable,
        plan.installmentAmount,
        disbursementMode,
        penaltyEnabled ? 1 : 0,
        JSON.stringify(normalizedRule),
        JSON.stringify(nominee || {}),
        JSON.stringify(guarantorCheques || []),
        renewedFromLoanId || null,
      ]
    );

    for (const s of plan.schedule) {
      await connOrStore.execute(
        `INSERT INTO loan_schedules
         (loan_id, installment_no, due_date, principal_due, interest_due, penalty_due, due_amount, paid_amount, paid_principal, paid_interest, penalty_paid, deferred_principal, status)
         VALUES (?, ?, ?, ?, ?, 0, ?, 0, 0, 0, 0, 0, 'Pending')`,
        [loanId, s.installmentNo, s.dueDate, s.principalDue, s.interestDue, s.dueAmount]
      );
    }

    await postDoubleEntryVoucher(connOrStore, {
      date: loanDate,
      voucherType: 'Disbursement',
      branchId,
      refId: loanId,
      particulars: `Loan Disbursed - ${loanId} (${custName})`,
      cashAmount: cashDisb,
      bankAmount: bankDisb,
      debitAccount: 'Loan Portfolio Receivable',
      creditAccount: cashDisb > 0 && bankDisb > 0 ? 'Cash & Bank' : cashDisb > 0 ? 'Cash in Hand' : 'HDFC Current Bank A/c',
      flow: 'OUT',
      createdBy: user?.name || 'System',
    });

    if (plan.docCharges > 0) {
      await postDoubleEntryVoucher(connOrStore, {
        date: loanDate,
        voucherType: 'Income',
        branchId,
        refId: loanId,
        particulars: `Document Charges - ${loanId} (${custName})`,
        cashAmount: plan.docCharges,
        bankAmount: 0,
        debitAccount: 'Cash in Hand',
        creditAccount: 'Document & Processing Fee Income',
        flow: 'IN',
        createdBy: user?.name || 'System',
      });
    }

    await recordActivityDiff(connOrStore, {
      action: 'Loan Disbursed',
      entityType: 'loan',
      entityId: loanId,
      loanId,
      customerId: custId,
      staffId: user?.staffId || '',
      staffName: user?.name || 'System',
      diff: { loanType, principal: plan.principal, disbursementMode },
      note: `Created ${loanType} loan ${loanId} for ${custName}`,
      date: loanDate,
    });

    return {
      id: loanId,
      loanNo: loanId,
      customerId: custId,
      branchId,
      lineId,
      staffId: staffId || user?.staffId || '',
      loanType,
      disbursementDate: loanDate,
      startDate: loanDate,
      ...plan,
      disbursementMode,
      penaltyEnabled,
      penaltyRule: normalizedRule,
      nominee,
      guarantorCheques,
      status: 'Active',
    };
  }

  // Runtime store mode
  const store = connOrStore;
  const prefixes = store.settings?.prefixes || {};
  let custId = existingCustomerId;
  let custName = '';

  if (customerMode === 'new' && newCustomer) {
    custId = formatNextCode(prefixes.customer || 'CUS-', store.customers || [], 'id', 4);
    custName = newCustomer.name;
    const custObj = {
      id: custId,
      ...newCustomer,
      branchId,
      lineId,
      isBlacklisted: false,
    };
    store.customers = [custObj, ...(store.customers || [])];
  } else {
    const found = (store.customers || []).find((c) => c.id === custId);
    if (!found) {
      const err = new Error('Selected customer does not exist');
      err.statusCode = 400;
      throw err;
    }
    custName = found.name;
  }

  const prefix = getPrefixForType(prefixes, loanType);
  const matching = (store.loans || []).filter((l) => l.id.startsWith(prefix));
  const loanId = formatNextCode(prefix, matching, 'id', 4);

  const newLoan = {
    id: loanId,
    loanNo: loanId,
    customerId: custId,
    branchId,
    lineId,
    staffId: staffId || user?.staffId || 'STF-001',
    loanType,
    disbursementDate: loanDate,
    startDate: loanDate,
    principal: plan.principal,
    interestRate: Number(interestRate),
    tenure: Number(tenure),
    interestMode,
    docCharges: plan.docCharges,
    disbursedAmount: plan.disbursedAmount,
    totalInterest: plan.totalInterest,
    totalPayable: plan.totalPayable,
    installmentAmount: plan.installmentAmount,
    disbursementMode,
    penaltyEnabled,
    penaltyRule: normalizedRule,
    nominee: nominee || {},
    guarantorCheques: guarantorCheques || [],
    ptpLogs: [],
    renewedFromLoanId: renewedFromLoanId || '',
    status: 'Active',
    schedule: plan.schedule,
  };
  store.loans = [newLoan, ...(store.loans || [])];

  await postDoubleEntryVoucher(store, {
    date: loanDate,
    voucherType: 'Disbursement',
    branchId,
    refId: loanId,
    particulars: `Loan Disbursed - ${loanId} (${custName})`,
    cashAmount: cashDisb,
    bankAmount: bankDisb,
    debitAccount: 'Loan Portfolio Receivable',
    creditAccount: cashDisb > 0 && bankDisb > 0 ? 'Cash & Bank' : cashDisb > 0 ? 'Cash in Hand' : 'HDFC Current Bank A/c',
    flow: 'OUT',
    createdBy: user?.name || 'System',
  });

  if (plan.docCharges > 0) {
    await postDoubleEntryVoucher(store, {
      date: loanDate,
      voucherType: 'Income',
      branchId,
      refId: loanId,
      particulars: `Document Charges - ${loanId} (${custName})`,
      cashAmount: plan.docCharges,
      bankAmount: 0,
      debitAccount: 'Cash in Hand',
      creditAccount: 'Document & Processing Fee Income',
      flow: 'IN',
      createdBy: user?.name || 'System',
    });
  }

  await recordActivityDiff(store, {
    action: 'Loan Disbursed',
    entityType: 'loan',
    entityId: loanId,
    loanId,
    customerId: custId,
    staffId: user?.staffId || '',
    staffName: user?.name || 'System',
    diff: { loanType, principal: plan.principal, disbursementMode },
    note: `Created ${loanType} loan ${loanId} for ${custName}`,
    date: loanDate,
  });

  return newLoan;
}

export async function createLoanHandler(req, res, next) {
  try {
    const payload = req.body || {};
    const store = getMemoryStore();
    const mcConfig = store.settings?.makerChecker || {};
    const threshold = Number(mcConfig.disbursementThreshold || 50000);

    // Non-SuperAdmin loans above threshold route to Approvals Hub inside transaction
    if (
      !payload.bypassMakerChecker &&
      req.user?.role !== 'SuperAdmin' &&
      Number(payload.principal || 0) > threshold
    ) {
      const result = await withTransaction(async (connOrStore, { isMysql }) => {
        if (isMysql) {
          const [rows] = await connOrStore.execute('SELECT id FROM approvals ORDER BY id DESC LIMIT 1');
          const last = rows[0]?.id || 'MC-0000';
          const nextNum = (parseInt(String(last).replace(/\D/g, ''), 10) || 0) + 1;
          const mcId = `MC-${String(nextNum).padStart(4, '0')}`;
          const summary = `New ${payload.loanType} loan disbursement ₹${Number(payload.principal).toLocaleString('en-IN')}`;
          await connOrStore.execute(
            `INSERT INTO approvals (id, type, ref_id, branch_id, payload, amount, summary, status, requested_by, requested_at)
             VALUES (?, 'LoanDisburse', 'NEW', ?, ?, ?, ?, 'Pending', ?, ?)`,
            [
              mcId,
              payload.branchId || req.user.branchId || 'BR-01',
              JSON.stringify(payload),
              Number(payload.principal),
              summary,
              req.user.name,
              getTodayISO(),
            ]
          );
          return { queued: true, approvalId: mcId };
        }
        const mcId = formatNextCode('MC-', connOrStore.makerCheckerApprovals || [], 'id', 4);
        const item = {
          id: mcId,
          actionType: 'Loan Disbursement',
          refId: 'NEW',
          branchId: payload.branchId || req.user.branchId || 'BR-01',
          requestedBy: req.user.name,
          requestedAt: getTodayISO(),
          amount: Number(payload.principal),
          summary: `New ${payload.loanType} loan disbursement (${payload.newCustomer?.name || payload.customerId})`,
          status: 'Pending',
          payload,
        };
        connOrStore.makerCheckerApprovals = [item, ...(connOrStore.makerCheckerApprovals || [])];
        return { queued: true, approvalId: mcId };
      });
      return res.status(202).json({ ok: true, ...result });
    }

    const loan = await withTransaction((connOrStore) =>
      executeLoanCreation(connOrStore, payload, req.user)
    );
    return res.status(201).json({ ok: true, loan });
  } catch (err) {
    return next(err);
  }
}

export async function updateLoanHandler(req, res, next) {
  try {
    const { id } = req.params;
    const payload = req.body || {};

    const updated = await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        const [rows] = await connOrStore.execute('SELECT * FROM loans WHERE id = ? LIMIT 1', [id]);
        const existing = rows[0];
        if (!existing) {
          const err = new Error('Loan not found');
          err.statusCode = 404;
          throw err;
        }
        const nextType = payload.loanType || fromDatabaseLoanType(existing.loan_type);
        const nextPrincipal = Number(payload.principal ?? existing.principal);
        const nextRate = Number(payload.interestRate ?? existing.interest_rate);
        const nextTenure = Number(payload.tenure ?? existing.tenure_count);
        const nextMode = payload.interestMode || existing.interest_mode;
        const nextDoc = Number(payload.docCharges ?? existing.doc_charges);
        const nextDate = payload.disbursementDate || payload.startDate || existing.loan_date;
        const plan = generateLoanPlan({
          loanType: nextType,
          principal: nextPrincipal,
          interestRate: nextRate,
          tenure: nextTenure,
          interestMode: nextMode,
          docCharges: nextDoc,
          startDate: nextDate,
        });
        const penaltyRule = normalizePenaltyRule(nextType, payload.penaltyRule);

        await connOrStore.execute(
          `UPDATE loans
           SET branch_id = ?, line_id = ?, staff_id = ?, loan_type = ?, loan_date = ?, principal = ?,
               interest_rate = ?, tenure_count = ?, interest_mode = ?, doc_charges = ?, disbursed_amount = ?,
               total_interest = ?, total_payable = ?, installment_amount = ?, disbursement_mode = ?,
               penalty_enabled = ?, penalty_rule_json = ?, nominee_json = ?, guarantor_cheques_json = ?
           WHERE id = ?`,
          [
            payload.branchId || existing.branch_id,
            payload.lineId || existing.line_id,
            payload.staffId || existing.staff_id,
            toDatabaseLoanType(nextType),
            nextDate,
            plan.principal,
            nextRate,
            nextTenure,
            nextMode,
            plan.docCharges,
            plan.disbursedAmount,
            plan.totalInterest,
            plan.totalPayable,
            plan.installmentAmount,
            payload.disbursementMode || existing.disbursement_mode,
            nextType !== LOAN_TYPES.DAILY ? 1 : 0,
            JSON.stringify(penaltyRule),
            JSON.stringify(payload.nominee || JSON.parse(existing.nominee_json || '{}')),
            JSON.stringify(payload.guarantorCheques || JSON.parse(existing.guarantor_cheques_json || '[]')),
            id,
          ]
        );

        if (payload.editedCustomer) {
          const customer = payload.editedCustomer;
          const kyc = payload.kycSnapshot || {};
          await connOrStore.execute(
            `UPDATE customers
             SET name = ?, mobile = ?, aadhaar = ?, address = ?, branch_id = ?, line_id = ?,
                 lat = ?, lng = ?, photo_url = ?, id_proof_url = ?, signature_url = ?
             WHERE id = ?`,
            [
              customer.name || '',
              customer.mobile || '',
              customer.aadhaar || null,
              customer.address || null,
              customer.branchId || payload.branchId || existing.branch_id,
              customer.lineId || payload.lineId || existing.line_id,
              customer.lat ? Number(customer.lat) : null,
              customer.lng ? Number(customer.lng) : null,
              kyc.photo || customer.photo || null,
              kyc.idProof || customer.idProof || null,
              kyc.signature || customer.signature || null,
              existing.customer_id,
            ]
          );
        } else if (payload.kycSnapshot) {
          await connOrStore.execute(
            `UPDATE customers SET photo_url = ?, id_proof_url = ?, signature_url = ? WHERE id = ?`,
            [
              payload.kycSnapshot.photo || null,
              payload.kycSnapshot.idProof || null,
              payload.kycSnapshot.signature || null,
              existing.customer_id,
            ]
          );
        }

        // Keep the durable schedule in sync with edited loan terms. Reapply
        // non-void receipts so editing a loan does not erase payment history.
        let rebuilt = {
          id,
          loanType: nextType,
          principal: plan.principal,
          totalPayable: plan.totalPayable,
          schedule: plan.schedule,
        };
        const [receiptRows] = await connOrStore.execute(
          `SELECT collection_date, paid_amount, penalty_amount, principal_reduction,
                  is_interest_only, schedule_ids_json, is_void
           FROM collections WHERE loan_id = ? AND is_void = 0 ORDER BY collection_date, id`,
          [id]
        );
        for (const receipt of receiptRows) {
          const deferredPrincipal = Boolean(receipt.is_interest_only);
          const principalReduction = deferredPrincipal ? 0 : Number(receipt.principal_reduction || 0);
          const regularPaid = Math.max(0, Number(receipt.paid_amount || 0) - principalReduction);
          let selectedInstallmentNos = receipt.schedule_ids_json;
          if (typeof selectedInstallmentNos === 'string') {
            try { selectedInstallmentNos = JSON.parse(selectedInstallmentNos); } catch { selectedInstallmentNos = []; }
          }
          rebuilt = applyCollectionToSchedule(
            rebuilt,
            regularPaid,
            Number(receipt.penalty_amount || 0),
            receipt.collection_date,
            null,
            {
              deferredPrincipal,
              selectedInstallmentNos: Array.isArray(selectedInstallmentNos) ? selectedInstallmentNos : null,
            }
          );
          if (nextType === LOAN_TYPES.MONTHLY_INT && principalReduction > 0 && !deferredPrincipal) {
            rebuilt = applyMonthlyInterestPartPayment(rebuilt, principalReduction);
          }
        }
        await connOrStore.execute('DELETE FROM loan_schedules WHERE loan_id = ?', [id]);
        for (const installment of rebuilt.schedule) {
          await connOrStore.execute(
            `INSERT INTO loan_schedules
             (loan_id, installment_no, due_date, principal_due, interest_due, penalty_due,
              due_amount, paid_amount, paid_principal, paid_interest, penalty_paid,
              deferred_principal, paid_date, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              installment.installmentNo,
              installment.dueDate,
              installment.principalDue,
              installment.interestDue,
              installment.penaltyDue || 0,
              installment.dueAmount,
              installment.paidAmount || 0,
              installment.paidPrincipal || 0,
              installment.paidInterest || 0,
              installment.penaltyPaid || 0,
              installment.deferredPrincipal ? 1 : 0,
              installment.paidDate || null,
              installment.status || 'Pending',
            ]
          );
        }

        await recordActivityDiff(connOrStore, {
          action: 'Loan Updated',
          entityType: 'loan',
          entityId: id,
          loanId: id,
          customerId: existing.customer_id,
          staffId: req.user?.staffId || '',
          staffName: req.user?.name || 'Admin',
          diff: { principal: nextPrincipal, interestRate: nextRate, tenure: nextTenure },
          note: `Updated loan ${id}`,
          date: getTodayISO(),
        });

        const [refetched] = await connOrStore.execute('SELECT * FROM loans WHERE id = ? LIMIT 1', [id]);
        return refetched[0];
      }

      const store = connOrStore;
      const idx = (store.loans || []).findIndex((l) => l.id === id);
      if (idx === -1) {
        const err = new Error('Loan not found');
        err.statusCode = 404;
        throw err;
      }
      const existing = store.loans[idx];
      const nextType = payload.loanType || existing.loanType;
      const nextPrincipal = Number(payload.principal ?? existing.principal);
      const nextRate = Number(payload.interestRate ?? existing.interestRate);
      const nextTenure = Number(payload.tenure ?? existing.tenure);
      const nextMode = payload.interestMode || existing.interestMode;
      const nextDoc = Number(payload.docCharges ?? existing.docCharges);
      const nextDate = payload.disbursementDate || payload.startDate || existing.disbursementDate;

      const plan = generateLoanPlan({
        loanType: nextType,
        principal: nextPrincipal,
        interestRate: nextRate,
        tenure: nextTenure,
        interestMode: nextMode,
        docCharges: nextDoc,
        startDate: nextDate,
      });

      let rebuilt = {
        ...existing,
        ...payload,
        loanType: nextType,
        disbursementDate: nextDate,
        startDate: nextDate,
        principal: plan.principal,
        interestRate: nextRate,
        tenure: nextTenure,
        interestMode: nextMode,
        docCharges: plan.docCharges,
        disbursedAmount: plan.disbursedAmount,
        totalInterest: plan.totalInterest,
        totalPayable: plan.totalPayable,
        installmentAmount: plan.installmentAmount,
        penaltyEnabled: nextType !== LOAN_TYPES.DAILY,
        penaltyRule: normalizePenaltyRule(nextType, payload.penaltyRule || existing.penaltyRule),
        schedule: plan.schedule,
      };

      const receipts = (store.collections || [])
        .filter((c) => c.loanId === id && !c.isVoided)
        .sort((a, b) => a.date.localeCompare(b.date));
      receipts.forEach((rcp) => {
        const isDef = Boolean(rcp.deferredPrincipal || rcp.payOption === 'InterestOnly');
        const prinRed = isDef ? 0 : Number(rcp.principalReduction || 0);
        const regPaid = Math.max(0, Number(rcp.paidAmount || 0) - prinRed);
        rebuilt = applyCollectionToSchedule(rebuilt, regPaid, Number(rcp.penaltyAmount || 0), rcp.date, null, {
          deferredPrincipal: isDef,
          selectedInstallmentNos:
            Array.isArray(rcp.installmentIdsPaid) && rcp.installmentIdsPaid.length > 0
              ? rcp.installmentIdsPaid
              : null,
        });
        if (rebuilt.loanType === LOAN_TYPES.MONTHLY_INT && prinRed > 0 && !isDef) {
          rebuilt = applyMonthlyInterestPartPayment(rebuilt, prinRed);
        }
      });

      store.loans[idx] = rebuilt;
      await recordActivityDiff(store, {
        action: 'Loan Updated',
        entityType: 'loan',
        entityId: id,
        loanId: id,
        customerId: existing.customerId,
        staffId: req.user?.staffId || '',
        staffName: req.user?.name || 'Admin',
        diff: { principal: nextPrincipal, interestRate: nextRate, tenure: nextTenure },
        note: `Updated loan ${id}`,
        date: getTodayISO(),
      });
      return rebuilt;
    });

    return res.json({ ok: true, loan: updated });
  } catch (err) {
    return next(err);
  }
}

export async function deleteLoanHandler(req, res, next) {
  try {
    const { id } = req.params;
    await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        await connOrStore.execute('DELETE FROM collections WHERE loan_id = ?', [id]);
        await connOrStore.execute('DELETE FROM vouchers WHERE ref_id = ?', [id]);
        await connOrStore.execute('DELETE FROM loans WHERE id = ?', [id]);
        return;
      }
      connOrStore.loans = (connOrStore.loans || []).filter((l) => l.id !== id);
      connOrStore.collections = (connOrStore.collections || []).filter((c) => c.loanId !== id);
      connOrStore.accountEntries = (connOrStore.accountEntries || []).filter((a) => a.refId !== id);
    });
    return res.json({ ok: true, deletedLoanId: id });
  } catch (err) {
    return next(err);
  }
}
