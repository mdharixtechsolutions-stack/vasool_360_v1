import { isMysqlConnected } from '../config/db.js';
import { formatNextCode } from '../../src/utils/formatters.js';

/**
 * Posts balanced double-entry vouchers inside a MySQL ACID transaction
 * or synchronized runtime store.
 */
export async function postDoubleEntryVoucher(
  connOrStore,
  {
    date,
    voucherType,
    branchId,
    refId = '',
    particulars,
    cashAmount = 0,
    bankAmount = 0,
    debitAccount,
    creditAccount,
    flow = 'IN',
    createdBy = 'System',
  }
) {
  const cash = Number(cashAmount || 0);
  const bank = Number(bankAmount || 0);
  const total = Math.round((cash + bank) * 100) / 100;

  if (isMysqlConnected() && typeof connOrStore?.execute === 'function') {
    const [existing] = await connOrStore.execute('SELECT id FROM vouchers ORDER BY id DESC LIMIT 1');
    const lastId = existing[0]?.id || 'ACC-0000';
    const nextNum = (parseInt(String(lastId).replace(/\D/g, ''), 10) || 0) + 1;
    const voucherId = `ACC-${String(nextNum).padStart(4, '0')}`;

    await connOrStore.execute(
      `INSERT INTO vouchers
       (id, voucher_date, voucher_type, branch_id, ref_id, particulars, cash_amount, bank_amount, flow, is_locked, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      [voucherId, date, voucherType, branchId, refId, particulars, cash, bank, flow, createdBy]
    );

    if (cash > 0) {
      const cashDebit = flow === 'IN' ? cash : 0;
      const cashCredit = flow === 'OUT' ? cash : 0;
      await connOrStore.execute(
        'INSERT INTO voucher_lines (voucher_id, ledger_name, debit, credit, voucher_date, is_locked) VALUES (?, ?, ?, ?, ?, 0)',
        [voucherId, 'Cash in Hand', cashDebit, cashCredit, date]
      );
    }
    if (bank > 0) {
      const bankDebit = flow === 'IN' ? bank : 0;
      const bankCredit = flow === 'OUT' ? bank : 0;
      await connOrStore.execute(
        'INSERT INTO voucher_lines (voucher_id, ledger_name, debit, credit, voucher_date, is_locked) VALUES (?, ?, ?, ?, ?, 0)',
        [voucherId, 'HDFC Current Bank A/c', bankDebit, bankCredit, date]
      );
    }

    const counterAccount = flow === 'IN' ? creditAccount : debitAccount;
    await connOrStore.execute(
      'INSERT INTO voucher_lines (voucher_id, ledger_name, debit, credit, voucher_date, is_locked) VALUES (?, ?, ?, ?, ?, 0)',
      [voucherId, counterAccount, flow === 'OUT' ? total : 0, flow === 'IN' ? total : 0, date]
    );

    return {
      id: voucherId,
      date,
      type: voucherType,
      voucherType,
      particulars,
      branchId,
      cashAmount: cash,
      bankAmount: bank,
      debitAccount,
      creditAccount,
      flow,
      refId,
    };
  }

  const store = connOrStore;
  const voucherId = formatNextCode('ACC-', store.accountEntries || [], 'id', 4);
  const entry = {
    id: voucherId,
    date,
    type: voucherType,
    voucherType,
    particulars,
    branchId,
    cashAmount: cash,
    bankAmount: bank,
    debitAccount,
    creditAccount,
    flow,
    refId,
  };
  store.accountEntries = [entry, ...(store.accountEntries || [])];
  return entry;
}
