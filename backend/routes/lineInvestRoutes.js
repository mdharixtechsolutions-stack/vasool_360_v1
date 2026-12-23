import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { getMemoryStore, getPool, isMysqlConnected, withTransaction } from '../config/db.js';
import { formatNextCode, getTodayISO } from '../../src/utils/formatters.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { loginWindowGuard } from '../middleware/loginWindowGuard.js';
import { periodLockGuard } from '../middleware/periodLockGuard.js';
import { requirePermission } from '../middleware/permissionGuard.js';
import { postDoubleEntryVoucher } from '../utils/doubleEntryLedger.js';

const router = Router();
router.use(authMiddleware, loginWindowGuard);

router.get('/', async (req, res, next) => {
  try {
    const { lineId = 'ALL', branchId = 'ALL' } = req.query;
    if (isMysqlConnected()) {
      const where = ['1=1'];
      const params = [];
      if (lineId !== 'ALL') {
        where.push('line_id = ?');
        params.push(lineId);
      }
      if (branchId !== 'ALL') {
        where.push('branch_id = ?');
        params.push(branchId);
      }
      const [rows] = await getPool().execute(
        `SELECT * FROM line_investments WHERE ${where.join(' AND ')} ORDER BY entry_date DESC, id DESC`,
        params
      );
      return res.json({
        ok: true,
        entries: rows.map((r) => ({
          id: r.id,
          lineId: r.line_id,
          branchId: r.branch_id,
          staffId: r.staff_id || '',
          date: r.entry_date,
          entryType: r.entry_type,
          amount: Number(r.invested_amount || r.expense_amount || 0),
          paymentMode: r.payment_mode,
          remarks: r.notes || '',
        })),
      });
    }
    const store = getMemoryStore();
    const entries = (store.lineInvestments || []).filter((e) => {
      if (lineId !== 'ALL' && e.lineId !== lineId) return false;
      if (branchId !== 'ALL' && e.branchId !== branchId) return false;
      return true;
    });
    return res.json({ ok: true, entries });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/',
  requirePermission('Master', 'create'),
  periodLockGuard((req) => req.body?.date),
  [body('lineId').notEmpty(), body('amount').isFloat({ gt: 0 })],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ ok: false, error: errors.array()[0].msg });

      const {
        lineId,
        branchId = 'BR-01',
        staffId = '',
        date = getTodayISO(),
        entryType = 'Invest',
        amount = 0,
        paymentMode = 'Cash',
        remarks = '',
      } = req.body;

      const amt = Number(amount);
      const isCash = paymentMode === 'Cash';

      const created = await withTransaction(async (connOrStore, { isMysql }) => {
        if (isMysql) {
          const [rows] = await connOrStore.execute('SELECT id FROM line_investments ORDER BY id DESC LIMIT 1');
          const last = rows[0]?.id || 'INV-0000';
          const num = (parseInt(String(last).replace(/\D/g, ''), 10) || 0) + 1;
          const id = `INV-${String(num).padStart(4, '0')}`;
          const investedAmt = entryType === 'Invest' || entryType === 'Line Income' ? amt : 0;
          const expenseAmt = entryType === 'Line Expense' ? amt : 0;

          await connOrStore.execute(
            `INSERT INTO line_investments
             (id, line_id, branch_id, staff_id, entry_date, entry_type, invested_amount, expense_amount, balance_amount, payment_mode, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [id, lineId, branchId, staffId || null, date, entryType, investedAmt, expenseAmt, amt, paymentMode, remarks]
          );

          const flow = entryType === 'Line Income' ? 'IN' : 'OUT';
          await postDoubleEntryVoucher(connOrStore, {
            date,
            voucherType: entryType === 'Invest' ? 'Payment' : entryType === 'Line Income' ? 'Receipt' : 'Expense',
            branchId,
            refId: id,
            particulars: `${entryType} - ${lineId}${remarks ? `: ${remarks}` : ''}`,
            cashAmount: isCash ? amt : 0,
            bankAmount: isCash ? 0 : amt,
            debitAccount: entryType === 'Line Income' ? (isCash ? 'Cash in Hand' : 'HDFC Current Bank A/c') : 'Staff Salary & Field Fuel Expense',
            creditAccount: entryType === 'Line Income' ? 'Loan Interest & Recovery Income' : isCash ? 'Cash in Hand' : 'HDFC Current Bank A/c',
            flow,
            createdBy: req.user?.name || 'Admin',
          });
          return { id, lineId, branchId, staffId, date, entryType, amount: amt, paymentMode, remarks };
        }

        const id = formatNextCode('INV-', connOrStore.lineInvestments || [], 'id', 4);
        const row = { id, lineId, branchId, staffId, date, entryType, amount: amt, paymentMode, remarks };
        connOrStore.lineInvestments = [row, ...(connOrStore.lineInvestments || [])];
        const flow = entryType === 'Line Income' ? 'IN' : 'OUT';
        await postDoubleEntryVoucher(connOrStore, {
          date,
          voucherType: entryType === 'Invest' ? 'Payment' : entryType === 'Line Income' ? 'Receipt' : 'Expense',
          branchId,
          refId: id,
          particulars: `${entryType} - ${lineId}${remarks ? `: ${remarks}` : ''}`,
          cashAmount: isCash ? amt : 0,
          bankAmount: isCash ? 0 : amt,
          debitAccount: entryType === 'Line Income' ? (isCash ? 'Cash in Hand' : 'HDFC Current Bank A/c') : 'Field Fuel & Conveyance',
          creditAccount: entryType === 'Line Income' ? 'Loan Interest & Recovery Income' : isCash ? 'Cash in Hand' : 'HDFC Current Bank A/c',
          flow,
          createdBy: req.user?.name || 'Admin',
        });
        return row;
      });

      return res.status(201).json({ ok: true, entry: created });
    } catch (err) {
      return next(err);
    }
  }
);

router.delete('/:id', requirePermission('Master', 'delete'), async (req, res, next) => {
  try {
    const { id } = req.params;
    await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        await connOrStore.execute('DELETE FROM vouchers WHERE ref_id = ?', [id]);
        await connOrStore.execute('DELETE FROM line_investments WHERE id = ?', [id]);
        return;
      }
      connOrStore.lineInvestments = (connOrStore.lineInvestments || []).filter((i) => i.id !== id);
      connOrStore.accountEntries = (connOrStore.accountEntries || []).filter((a) => a.refId !== id);
    });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

export default router;
