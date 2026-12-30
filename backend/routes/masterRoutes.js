import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { getMemoryStore, getPool, isMysqlConnected, withTransaction } from '../config/db.js';
import { formatNextCode } from '../../src/utils/formatters.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { loginWindowGuard } from '../middleware/loginWindowGuard.js';
import { requirePermission } from '../middleware/permissionGuard.js';
import { normalizeLoanTypeFilter } from '../utils/loanCalculator.js';

const router = Router();
router.use(authMiddleware, loginWindowGuard);

function stripStaffSecrets(staffList = []) {
  return staffList.map((s) => {
    const clean = { ...s };
    delete clean.password;
    delete clean.passwordHash;
    delete clean.password_hash;
    return clean;
  });
}

function parseJsonOr(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

// Hydrate complete workspace snapshot for signed-in session
router.get('/bootstrap', async (req, res, next) => {
  try {
    if (isMysqlConnected()) {
      const pool = getPool();
      const [
        [settingsRows],
        [branchRows],
        [lineRows],
        [staffRows],
        [customerRows],
        [routeRows],
        [loanRows],
        [schedRows],
        [colRows],
        [appRows],
        [ledgerRows],
        [voucherRows],
        [linvRows],
        [attRows],
        [salRows],
        [lockRows],
      ] = await Promise.all([
        pool.execute('SELECT * FROM company_settings WHERE id = 1 LIMIT 1'),
        pool.execute('SELECT * FROM branches ORDER BY id ASC'),
        pool.execute('SELECT * FROM lines_master ORDER BY id ASC'),
        pool.execute(
          'SELECT id, name, mobile, branch_id, line_id, role, username, basic_salary, login_from, login_to, permissions, device_id, status, join_date FROM staff_users ORDER BY id ASC'
        ),
        pool.execute('SELECT * FROM customers ORDER BY created_at DESC'),
        pool.execute('SELECT * FROM line_route_points ORDER BY line_id, route_order ASC'),
        pool.execute('SELECT * FROM loans ORDER BY loan_date DESC, id DESC'),
        pool.execute('SELECT * FROM loan_schedules ORDER BY loan_id, installment_no ASC'),
        pool.execute('SELECT * FROM collections ORDER BY collection_date DESC, id DESC'),
        pool.execute('SELECT * FROM approvals ORDER BY requested_at DESC, id DESC'),
        pool.execute('SELECT * FROM account_ledgers ORDER BY id ASC'),
        pool.execute('SELECT * FROM vouchers ORDER BY voucher_date DESC, id DESC'),
        pool.execute('SELECT * FROM line_investments ORDER BY entry_date DESC, id DESC'),
        pool.execute('SELECT * FROM staff_attendance ORDER BY att_date DESC'),
        pool.execute('SELECT * FROM staff_salary_slips ORDER BY paid_date DESC'),
        pool.execute('SELECT * FROM audit_period_locks WHERE id = 1 LIMIT 1'),
      ]);

      const cs = settingsRows[0] || {};
      const schedByLoan = new Map();
      schedRows.forEach((s) => {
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

      const lineRouteOrders = {};
      routeRows.forEach((r) => {
        if (!lineRouteOrders[r.line_id]) lineRouteOrders[r.line_id] = [];
        lineRouteOrders[r.line_id].push(r.customer_id);
      });

      const lock = lockRows[0] || {};
      const base = getMemoryStore();

      return res.json({
        ok: true,
        source: 'mysql',
        data: {
          ...base,
          branches: branchRows,
          lines: lineRows.map((l) => ({
            id: l.id,
            name: l.name,
            branchId: l.branch_id,
            staffId: l.staff_id || '',
            frequency: l.frequency,
            areaVillage: l.area_village || '',
            status: l.status,
          })),
          staff: staffRows.map((s) => ({
            id: s.id,
            name: s.name,
            mobile: s.mobile,
            branchId: s.branch_id,
            lineId: s.line_id || '',
            role: s.role,
            username: s.username,
            basicSalary: Number(s.basic_salary),
            loginFrom: s.login_from,
            loginTo: s.login_to,
            permissions: parseJsonOr(s.permissions, {}),
            status: s.status,
            joinDate: s.join_date,
          })),
          customers: customerRows.map((c) => ({
            id: c.id,
            name: c.name,
            mobile: c.mobile,
            aadhaar: c.aadhaar || '',
            pan: c.pan || '',
            dob: c.dob || '',
            age: c.age || '',
            relationTag: c.relation_tag || '',
            address: c.address || '',
            branchId: c.branch_id,
            lineId: c.line_id || '',
            lat: c.lat ? String(c.lat) : '',
            lng: c.lng ? String(c.lng) : '',
            photo: c.photo_url || '',
            idProof: c.id_proof_url || '',
            signature: c.signature_url || '',
            isBlacklisted: Boolean(c.is_blacklisted),
            blacklistReason: c.blacklist_reason || '',
          })),
          lineRouteOrders,
          loans: loanRows.map((r) => ({
            id: r.id,
            customerId: r.customer_id,
            branchId: r.branch_id,
            lineId: r.line_id,
            staffId: r.staff_id || '',
            loanType: normalizeLoanTypeFilter(r.loan_type),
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
            penaltyRule: parseJsonOr(r.penalty_rule_json, {}),
            nominee: parseJsonOr(r.nominee_json, {}),
            guarantorCheques: parseJsonOr(r.guarantor_cheques_json, []),
            ptpLogs: parseJsonOr(r.ptp_logs_json, []),
            status: r.status,
            closedDate: r.closed_date || '',
            schedule: schedByLoan.get(r.id) || [],
          })),
          collections: colRows.map((c) => ({
            id: c.id,
            loanId: c.loan_id,
            customerId: c.customer_id,
            branchId: c.branch_id,
            lineId: c.line_id,
            staffId: c.staff_id || '',
            date: c.collection_date,
            dueAmount: Number(c.due_amount),
            paidAmount: Number(c.paid_amount),
            penaltyAmount: Number(c.penalty_amount),
            originalPenalty: Number(c.original_penalty),
            deferredPrincipal: Boolean(c.is_interest_only),
            penaltyWaived: Boolean(c.penalty_waived),
            principalReduction: Number(c.principal_reduction),
            installmentIdsPaid: parseJsonOr(c.schedule_ids_json, []),
            skippedInstallmentIds: parseJsonOr(c.skipped_ids_json, []),
            selectionMode: c.selection_mode,
            paymentMode: c.payment_mode,
            cashAmount: Number(c.cash_amount),
            bankAmount: Number(c.bank_amount),
            utrRef: c.utr_ref || '',
            remarks: c.remarks || '',
            reprintCount: Number(c.reprint_count || 0),
            isVoided: Boolean(c.is_void),
            voidReason: c.void_reason || '',
          })),
          accountLedgers: ledgerRows.map((l) => ({
            id: l.id,
            name: l.name,
            group: l.ledger_group,
            openingBalance: Number(l.opening_balance),
            system: Boolean(l.is_system),
          })),
          accountEntries: voucherRows.map((v) => ({
            id: v.id,
            date: v.voucher_date,
            type: v.voucher_type,
            voucherType: v.voucher_type,
            particulars: v.particulars,
            branchId: v.branch_id,
            cashAmount: Number(v.cash_amount),
            bankAmount: Number(v.bank_amount),
            flow: v.flow,
            refId: v.ref_id || '',
          })),
          lineInvestments: linvRows.map((i) => ({
            id: i.id,
            lineId: i.line_id,
            branchId: i.branch_id,
            staffId: i.staff_id || '',
            date: i.entry_date,
            entryType: i.entry_type,
            amount: Number(i.invested_amount || i.expense_amount || 0),
            paymentMode: i.payment_mode,
            remarks: i.notes || '',
          })),
          attendance: attRows.map((a) => ({
            id: a.id,
            staffId: a.staff_id,
            date: a.att_date,
            status: a.status,
            remarks: a.remarks || '',
          })),
          salarySlips: salRows.map((s) => ({
            id: s.id,
            staffId: s.staff_id,
            branchId: s.branch_id,
            month: s.salary_month,
            basicSalary: Number(s.basic_pay),
            incentive: Number(s.incentive),
            deductions: Number(s.deductions),
            netPay: Number(s.net_pay),
            generatedDate: s.paid_date,
            paymentMode: s.payment_mode,
          })),
          settings: {
            ...base.settings,
            language: cs.language || 'en',
            enabledLoanTypes: parseJsonOr(cs.enabled_loan_types, base.settings.enabledLoanTypes).map(normalizeLoanTypeFilter),
            prefixes: parseJsonOr(cs.prefixes, base.settings.prefixes),
            receipt: parseJsonOr(cs.receipt_config, base.settings.receiptDesign),
            application: parseJsonOr(cs.application_config, base.settings.loanAppDesign),
            receiptDesign: parseJsonOr(cs.receipt_config, base.settings.receiptDesign),
            loanAppDesign: parseJsonOr(cs.application_config, base.settings.loanAppDesign),
            makerChecker: parseJsonOr(cs.maker_checker_config, base.settings.makerChecker),
            deviceSecurity: parseJsonOr(cs.device_security_config, base.settings.deviceSecurity),
            company: {
              ...base.settings.company,
              name: cs.company_name || base.settings.company.name,
              brandTitle: cs.brand_title || 'Vasool360',
              gst: cs.gst_no || '',
              licenseNo: cs.license_no || '',
              phone: cs.phone || '',
              email: cs.email || '',
              address: cs.address || '',
              logo: cs.logo_url || '',
            },
            auditLock: {
              enabled: Boolean(lock.enabled),
              lockedThroughDate: lock.locked_through_date || '',
            },
          },
          approvals: appRows,
        },
      });
    }

    const store = getMemoryStore();
    return res.json({
      ok: true,
      source: 'runtime-store',
      data: {
        ...store,
        staff: stripStaffSecrets(store.staff || []),
      },
    });
  } catch (err) {
    return next(err);
  }
});

// Branches CRUD
router.get('/master/branches', async (req, res, next) => {
  try {
    if (isMysqlConnected()) {
      const [rows] = await getPool().execute('SELECT * FROM branches ORDER BY id ASC');
      return res.json({ ok: true, branches: rows });
    }
    return res.json({ ok: true, branches: getMemoryStore().branches || [] });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/master/branches',
  requirePermission('Master', 'create'),
  [body('name').trim().notEmpty(), body('code').trim().notEmpty()],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ ok: false, error: errors.array()[0].msg });
      const branch = await withTransaction(async (connOrStore, { isMysql }) => {
        if (isMysql) {
          const [rows] = await connOrStore.execute('SELECT id FROM branches ORDER BY id DESC LIMIT 1');
          const last = rows[0]?.id || 'BR-00';
          const num = (parseInt(String(last).replace(/\D/g, ''), 10) || 0) + 1;
          const id = `BR-${String(num).padStart(2, '0')}`;
          await connOrStore.execute(
            'INSERT INTO branches (id, name, code, address, contact, status) VALUES (?, ?, ?, ?, ?, ?)',
            [id, req.body.name, req.body.code, req.body.address || '', req.body.contact || '', req.body.status || 'Active']
          );
          return { id, ...req.body, status: req.body.status || 'Active' };
        }
        const id = formatNextCode('BR-', connOrStore.branches || [], 'id', 2);
        const row = { id, status: 'Active', ...req.body };
        connOrStore.branches = [...(connOrStore.branches || []), row];
        return row;
      });
      return res.status(201).json({ ok: true, branch });
    } catch (err) {
      return next(err);
    }
  }
);

router.put('/master/branches/:id', requirePermission('Master', 'edit'), async (req, res, next) => {
  try {
    const { id } = req.params;
    await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        await connOrStore.execute(
          'UPDATE branches SET name = COALESCE(?, name), code = COALESCE(?, code), address = COALESCE(?, address), contact = COALESCE(?, contact), status = COALESCE(?, status) WHERE id = ?',
          [req.body.name ?? null, req.body.code ?? null, req.body.address ?? null, req.body.contact ?? null, req.body.status ?? null, id]
        );
        return;
      }
      connOrStore.branches = (connOrStore.branches || []).map((b) => (b.id === id ? { ...b, ...req.body } : b));
    });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.delete('/master/branches/:id', requirePermission('Master', 'delete'), async (req, res, next) => {
  try {
    const { id } = req.params;
    await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        await connOrStore.execute('DELETE FROM branches WHERE id = ?', [id]);
        return;
      }
      connOrStore.branches = (connOrStore.branches || []).filter((b) => b.id !== id);
    });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// Lines CRUD
router.get('/master/lines', async (req, res, next) => {
  try {
    if (isMysqlConnected()) {
      const [rows] = await getPool().execute('SELECT * FROM lines_master ORDER BY id ASC');
      return res.json({ ok: true, lines: rows });
    }
    return res.json({ ok: true, lines: getMemoryStore().lines || [] });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/master/lines',
  requirePermission('Master', 'create'),
  [body('name').trim().notEmpty(), body('branchId').trim().notEmpty()],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ ok: false, error: errors.array()[0].msg });
      const line = await withTransaction(async (connOrStore, { isMysql }) => {
        if (isMysql) {
          const [rows] = await connOrStore.execute('SELECT id FROM lines_master ORDER BY id DESC LIMIT 1');
          const last = rows[0]?.id || 'LN-00';
          const num = (parseInt(String(last).replace(/\D/g, ''), 10) || 0) + 1;
          const id = `LN-${String(num).padStart(2, '0')}`;
          await connOrStore.execute(
            'INSERT INTO lines_master (id, name, branch_id, staff_id, frequency, area_village, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
            [
              id,
              req.body.name,
              req.body.branchId,
              req.body.staffId || null,
              req.body.frequency || 'Daily',
              req.body.areaVillage || '',
              req.body.status || 'Active',
            ]
          );
          return { id, ...req.body };
        }
        const id = formatNextCode('LN-', connOrStore.lines || [], 'id', 2);
        const row = { id, status: 'Active', ...req.body };
        connOrStore.lines = [...(connOrStore.lines || []), row];
        return row;
      });
      return res.status(201).json({ ok: true, line });
    } catch (err) {
      return next(err);
    }
  }
);

router.put('/master/lines/:id', requirePermission('Master', 'edit'), async (req, res, next) => {
  try {
    const { id } = req.params;
    await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        await connOrStore.execute(
          'UPDATE lines_master SET name = COALESCE(?, name), branch_id = COALESCE(?, branch_id), staff_id = COALESCE(?, staff_id), frequency = COALESCE(?, frequency), area_village = COALESCE(?, area_village), status = COALESCE(?, status) WHERE id = ?',
          [
            req.body.name ?? null,
            req.body.branchId ?? null,
            req.body.staffId ?? null,
            req.body.frequency ?? null,
            req.body.areaVillage ?? null,
            req.body.status ?? null,
            id,
          ]
        );
        return;
      }
      connOrStore.lines = (connOrStore.lines || []).map((l) => (l.id === id ? { ...l, ...req.body } : l));
    });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.delete('/master/lines/:id', requirePermission('Master', 'delete'), async (req, res, next) => {
  try {
    const { id } = req.params;
    await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        await connOrStore.execute('DELETE FROM lines_master WHERE id = ?', [id]);
        return;
      }
      connOrStore.lines = (connOrStore.lines || []).filter((l) => l.id !== id);
    });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

// Route Points Ordering
router.put('/master/routes/:lineId', requirePermission('Master', 'edit'), async (req, res, next) => {
  try {
    const { lineId } = req.params;
    const { orderedCustomerIds = [] } = req.body || {};
    await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        await connOrStore.execute('DELETE FROM line_route_points WHERE line_id = ?', [lineId]);
        for (let i = 0; i < orderedCustomerIds.length; i += 1) {
          await connOrStore.execute(
            'INSERT INTO line_route_points (line_id, customer_id, route_order) VALUES (?, ?, ?)',
            [lineId, orderedCustomerIds[i], i + 1]
          );
        }
        return;
      }
      connOrStore.lineRouteOrders = {
        ...(connOrStore.lineRouteOrders || {}),
        [lineId]: orderedCustomerIds,
      };
    });
    return res.json({ ok: true, lineId, orderedCustomerIds });
  } catch (err) {
    return next(err);
  }
});

export default router;
