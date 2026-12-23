import { isMysqlConnected, getMemoryStore, getPool, withTransaction } from '../config/db.js';
import { formatNextCode, getTodayISO } from '../../src/utils/formatters.js';
import { postDoubleEntryVoucher } from '../utils/doubleEntryLedger.js';

export async function getAccountViewHandler(req, res, next) {
  try {
    const { view = 'daybook' } = req.params;
    const { from = '', to = '', branchId = 'ALL' } = req.query;

    let ledgers = [];
    let entries = [];

    if (isMysqlConnected()) {
      const pool = getPool();
      const [lRows] = await pool.execute('SELECT * FROM account_ledgers ORDER BY id ASC');
      ledgers = lRows.map((l) => ({
        id: l.id,
        name: l.name,
        group: l.ledger_group,
        openingBalance: Number(l.opening_balance),
        system: Boolean(l.is_system),
      }));

      const where = ['1=1'];
      const params = [];
      if (branchId && branchId !== 'ALL') {
        where.push('branch_id = ?');
        params.push(branchId);
      }
      if (from) {
        where.push('voucher_date >= ?');
        params.push(from);
      }
      if (to) {
        where.push('voucher_date <= ?');
        params.push(to);
      }
      const [vRows] = await pool.execute(
        `SELECT * FROM vouchers WHERE ${where.join(' AND ')} ORDER BY voucher_date DESC, id DESC`,
        params
      );
      entries = vRows.map((v) => ({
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
      }));
    } else {
      const store = getMemoryStore();
      ledgers = store.accountLedgers || [];
      entries = (store.accountEntries || []).filter((e) => {
        if (branchId !== 'ALL' && e.branchId !== branchId) return false;
        if (from && e.date < from) return false;
        if (to && e.date > to) return false;
        return true;
      });
    }

    const filtered =
      view === 'cashbook'
        ? entries.filter((e) => Number(e.cashAmount || 0) > 0)
        : view === 'bankbook'
        ? entries.filter((e) => Number(e.bankAmount || 0) > 0)
        : entries;

    const totalInCash = entries
      .filter((e) => e.flow === 'IN')
      .reduce((s, e) => s + Number(e.cashAmount || 0), 0);
    const totalOutCash = entries
      .filter((e) => e.flow === 'OUT')
      .reduce((s, e) => s + Number(e.cashAmount || 0), 0);
    const totalInBank = entries
      .filter((e) => e.flow === 'IN')
      .reduce((s, e) => s + Number(e.bankAmount || 0), 0);
    const totalOutBank = entries
      .filter((e) => e.flow === 'OUT')
      .reduce((s, e) => s + Number(e.bankAmount || 0), 0);

    return res.json({
      ok: true,
      view,
      ledgers,
      entries: filtered,
      summary: {
        cashBalance: totalInCash - totalOutCash,
        bankBalance: totalInBank - totalOutBank,
        totalIn: totalInCash + totalInBank,
        totalOut: totalOutCash + totalOutBank,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function createLedgerHandler(req, res, next) {
  try {
    const { name, group = 'Expenses', openingBalance = 0 } = req.body || {};
    const ledger = await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        const [rows] = await connOrStore.execute('SELECT id FROM account_ledgers ORDER BY id DESC LIMIT 1');
        const last = rows[0]?.id || 'LED-00';
        const nextNum = (parseInt(String(last).replace(/\D/g, ''), 10) || 0) + 1;
        const id = `LED-${String(nextNum).padStart(2, '0')}`;
        await connOrStore.execute(
          'INSERT INTO account_ledgers (id, name, ledger_group, opening_balance, is_system) VALUES (?, ?, ?, ?, 0)',
          [id, name, group, Number(openingBalance || 0)]
        );
        return { id, name, group, openingBalance: Number(openingBalance || 0), system: false };
      }
      const id = formatNextCode('LED-', connOrStore.accountLedgers || [], 'id', 2);
      const row = { id, name, group, openingBalance: Number(openingBalance || 0), system: false };
      connOrStore.accountLedgers = [...(connOrStore.accountLedgers || []), row];
      return row;
    });
    return res.status(201).json({ ok: true, ledger });
  } catch (err) {
    return next(err);
  }
}

export async function createVoucherHandler(req, res, next) {
  try {
    const {
      date = getTodayISO(),
      voucherType = 'Payment',
      branchId = 'BR-01',
      particulars = '',
      cashAmount = 0,
      bankAmount = 0,
      debitAccount = 'Staff Salary & Field Fuel Expense',
      creditAccount = 'Cash in Hand',
      flow = 'OUT',
    } = req.body || {};

    const entry = await withTransaction((connOrStore) =>
      postDoubleEntryVoucher(connOrStore, {
        date,
        voucherType,
        branchId,
        particulars,
        cashAmount,
        bankAmount,
        debitAccount,
        creditAccount,
        flow,
        createdBy: req.user?.name || 'Admin',
      })
    );
    return res.status(201).json({ ok: true, entry });
  } catch (err) {
    return next(err);
  }
}
