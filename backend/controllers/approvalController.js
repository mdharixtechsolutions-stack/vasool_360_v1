import { isMysqlConnected, getMemoryStore, getPool, withTransaction } from '../config/db.js';
import { formatNextCode, getTodayISO } from '../../src/utils/formatters.js';
import { postDoubleEntryVoucher } from '../utils/doubleEntryLedger.js';
import { commitCollectionTransaction } from './collectionController.js';
import { executeLoanCreation } from './loanController.js';

export async function listApprovalsHandler(req, res, next) {
  try {
    if (isMysqlConnected()) {
      const pool = getPool();
      const [rows] = await pool.execute('SELECT * FROM approvals ORDER BY requested_at DESC, id DESC');
      const approvals = rows.map((r) => ({
        ...r,
        payload: typeof r.payload === 'string' ? JSON.parse(r.payload) : r.payload,
      }));
      return res.json({ ok: true, approvals });
    }
    const store = getMemoryStore();
    return res.json({
      ok: true,
      lineCollectionApprovals: store.lineCollectionApprovals || [],
      settlementApprovals: store.settlementApprovals || [],
      makerCheckerApprovals: store.makerCheckerApprovals || [],
    });
  } catch (err) {
    return next(err);
  }
}

export async function decideApprovalHandler(req, res, next) {
  try {
    const { id } = req.params;
    const { decision = 'Approved', reviewNote = '', category = '' } = req.body || {};
    const isApproved = decision === 'Approved';

    const result = await withTransaction(async (connOrStore, { isMysql }) => {
      const today = getTodayISO();
      const reviewer = req.user?.name || 'SuperAdmin';

      if (isMysql) {
        const [rows] = await connOrStore.execute('SELECT * FROM approvals WHERE id = ? FOR UPDATE', [id]);
        const item = rows[0];
        if (!item || item.status !== 'Pending') {
          const err = new Error('Approval request not found or already reviewed');
          err.statusCode = 404;
          throw err;
        }
        const payload = typeof item.payload === 'string' ? JSON.parse(item.payload) : item.payload || {};

        if (isApproved) {
          if (item.type === 'LoanDisburse') {
            await executeLoanCreation(connOrStore, { ...payload, bypassMakerChecker: true }, req.user);
          } else if (item.type === 'SelectiveDue') {
            await commitCollectionTransaction(connOrStore, { ...payload, bypassSelectiveApproval: true }, req.user);
          } else if (item.type === 'VoidReceipt' && payload.receiptId) {
            const [receiptRows] = await connOrStore.execute(
              'SELECT * FROM collections WHERE id = ? FOR UPDATE',
              [payload.receiptId]
            );
            const receipt = receiptRows[0];
            if (!receipt || receipt.is_void) {
              const err = new Error('Receipt not found or already voided');
              err.statusCode = 409;
              throw err;
            }
            await connOrStore.execute('UPDATE collections SET is_void = 1, void_reason = ? WHERE id = ?', [
              payload.reason || 'Approved void',
              payload.receiptId,
            ]);
            await postDoubleEntryVoucher(connOrStore, {
              date: today,
              voucherType: 'Journal',
              branchId: receipt.branch_id,
              refId: payload.receiptId,
              particulars: `VOID REVERSAL ${payload.receiptId} - ${receipt.loan_id} (${payload.reason || 'Approved void'})`,
              cashAmount: Number(receipt.cash_amount || 0),
              bankAmount: Number(receipt.bank_amount || 0),
              debitAccount: 'Loan Interest & Recovery Income',
              creditAccount: Number(receipt.cash_amount || 0) > 0 ? 'Cash in Hand' : 'HDFC Current Bank A/c',
              flow: 'OUT',
              createdBy: reviewer,
            });
          } else if (item.type === 'LineCollection') {
            if (Number(payload.fuelExpense || 0) + Number(payload.teaExpense || 0) > 0) {
              await postDoubleEntryVoucher(connOrStore, {
                date: payload.date || today,
                voucherType: 'Expense',
                branchId: item.branch_id,
                refId: id,
                particulars: `Line Handover Expense - ${payload.lineId || ''}`,
                cashAmount: Number(payload.fuelExpense || 0) + Number(payload.teaExpense || 0),
                bankAmount: 0,
                debitAccount: 'Staff Salary & Field Fuel Expense',
                creditAccount: 'Cash in Hand',
                flow: 'OUT',
                createdBy: reviewer,
              });
            }
          } else if (item.type === 'Settlement' && payload.loanId) {
            const settleAmt = Number(payload.netPayable || item.amount || 0);
            const isBank = payload.paymentMode === 'Bank' || payload.paymentMode === 'UPI';
            await postDoubleEntryVoucher(connOrStore, {
              date: today,
              voucherType: 'Receipt',
              branchId: item.branch_id,
              refId: payload.loanId,
              particulars: `Approved Settlement (${payload.settlementType || 'Foreclosure'}) - ${payload.loanId}`,
              cashAmount: isBank ? 0 : settleAmt,
              bankAmount: isBank ? settleAmt : 0,
              debitAccount: isBank ? 'HDFC Current Bank A/c' : 'Cash in Hand',
              creditAccount: 'Loan Interest & Recovery Income',
              flow: 'IN',
              createdBy: reviewer,
            });
            if (payload.settlementType === 'Foreclosure') {
              await connOrStore.execute('UPDATE loans SET status = ?, closed_date = ? WHERE id = ?', [
                'Closed',
                today,
                payload.loanId,
              ]);
            }
          }
        }

        await connOrStore.execute(
          'UPDATE approvals SET status = ?, reviewed_by = ?, reviewed_at = ?, review_note = ? WHERE id = ?',
          [isApproved ? 'Approved' : 'Rejected', reviewer, today, reviewNote, id]
        );
        return { id, status: isApproved ? 'Approved' : 'Rejected' };
      }

      // Runtime store mode
      const store = connOrStore;
      const lineItem = (store.lineCollectionApprovals || []).find((x) => x.id === id);
      if (lineItem && (!category || category === 'line')) {
        lineItem.status = isApproved ? 'Approved' : 'Rejected';
        lineItem.reviewedBy = reviewer;
        lineItem.reviewedAt = today;
        lineItem.reviewNote = reviewNote;
        if (isApproved) {
          lineItem.locked = true;
          const totalExp = Number(lineItem.fuelExpense || 0) + Number(lineItem.teaExpense || 0);
          if (totalExp > 0) {
            await postDoubleEntryVoucher(store, {
              date: lineItem.date || today,
              voucherType: 'Expense',
              branchId: lineItem.branchId,
              refId: id,
              particulars: `Line Handover Expense (${lineItem.lineId})`,
              cashAmount: totalExp,
              bankAmount: 0,
              debitAccount: 'Staff Salary & Field Fuel Expense',
              creditAccount: 'Cash in Hand',
              flow: 'OUT',
              createdBy: reviewer,
            });
          }
        }
        return { id, status: lineItem.status };
      }

      const stlItem = (store.settlementApprovals || []).find((x) => x.id === id);
      if (stlItem && (!category || category === 'settlement')) {
        stlItem.status = isApproved ? 'Approved' : 'Rejected';
        stlItem.reviewedBy = reviewer;
        stlItem.reviewedAt = today;
        stlItem.reviewNote = reviewNote;
        if (isApproved) {
          const isBank = stlItem.paymentMode === 'Bank' || stlItem.paymentMode === 'UPI';
          await postDoubleEntryVoucher(store, {
            date: today,
            voucherType: 'Receipt',
            branchId: stlItem.branchId,
            refId: stlItem.loanId,
            particulars: `Approved Settlement (${stlItem.settlementType}) - ${stlItem.loanId}`,
            cashAmount: isBank ? 0 : Number(stlItem.netPayable || 0),
            bankAmount: isBank ? Number(stlItem.netPayable || 0) : 0,
            debitAccount: isBank ? 'HDFC Current Bank A/c' : 'Cash in Hand',
            creditAccount: 'Loan Interest & Recovery Income',
            flow: 'IN',
            createdBy: reviewer,
          });
          if (stlItem.settlementType === 'Foreclosure') {
            store.loans = (store.loans || []).map((l) =>
              l.id === stlItem.loanId ? { ...l, status: 'Closed', closedDate: today } : l
            );
          }
        }
        return { id, status: stlItem.status };
      }

      const mcItem = (store.makerCheckerApprovals || []).find((x) => x.id === id);
      if (!mcItem) {
        const err = new Error('Approval request not found');
        err.statusCode = 404;
        throw err;
      }
      if (isApproved && mcItem.payload) {
        if (mcItem.actionType === 'Loan Disbursement') {
          await executeLoanCreation(store, { ...mcItem.payload, bypassMakerChecker: true }, req.user);
        } else if (mcItem.actionType === 'Selective Collection') {
          await commitCollectionTransaction(store, { ...mcItem.payload, bypassSelectiveApproval: true }, req.user);
        } else if (mcItem.actionType === 'Void Receipt' && mcItem.payload.receiptId) {
          const r = (store.collections || []).find((c) => c.id === mcItem.payload.receiptId);
          if (r) {
            r.isVoided = true;
            r.voidReason = mcItem.payload.reason;
          }
        }
      }
      mcItem.status = isApproved ? 'Approved' : 'Rejected';
      mcItem.reviewedBy = reviewer;
      mcItem.reviewedAt = today;
      mcItem.reviewNote = reviewNote;
      return { id, status: mcItem.status };
    });

    return res.json({ ok: true, ...result });
  } catch (err) {
    return next(err);
  }
}

export async function submitLineHandoverHandler(req, res, next) {
  try {
    const payload = req.body || {};
    const out = await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        const [rows] = await connOrStore.execute('SELECT id FROM approvals ORDER BY id DESC LIMIT 1');
        const last = rows[0]?.id || 'LAPP-0000';
        const nextNum = (parseInt(String(last).replace(/\D/g, ''), 10) || 0) + 1;
        const id = `LAPP-${String(nextNum).padStart(4, '0')}`;
        await connOrStore.execute(
          `INSERT INTO approvals (id, type, ref_id, branch_id, payload, amount, summary, status, requested_by, requested_at)
           VALUES (?, 'LineCollection', ?, ?, ?, ?, ?, 'Pending', ?, ?)`,
          [
            id,
            payload.lineId || 'LN-01',
            payload.branchId || req.user.branchId || 'BR-01',
            JSON.stringify(payload),
            Number(payload.actualCashHandedOver || 0),
            `Day-End Line Handover (${payload.lineId})`,
            req.user?.name || 'Staff',
            payload.date || getTodayISO(),
          ]
        );
        return { id, ...payload, status: 'Pending' };
      }
      const id = formatNextCode('LAPP-', connOrStore.lineCollectionApprovals || [], 'id', 4);
      const batch = { id, ...payload, status: 'Pending', locked: false };
      connOrStore.lineCollectionApprovals = [batch, ...(connOrStore.lineCollectionApprovals || [])];
      return batch;
    });
    return res.status(201).json({ ok: true, batch: out });
  } catch (err) {
    return next(err);
  }
}

export async function submitSettlementHandler(req, res, next) {
  try {
    const payload = req.body || {};
    const out = await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        const [rows] = await connOrStore.execute('SELECT id FROM approvals ORDER BY id DESC LIMIT 1');
        const last = rows[0]?.id || 'STL-0000';
        const nextNum = (parseInt(String(last).replace(/\D/g, ''), 10) || 0) + 1;
        const id = `STL-${String(nextNum).padStart(4, '0')}`;
        await connOrStore.execute(
          `INSERT INTO approvals (id, type, ref_id, branch_id, payload, amount, summary, status, requested_by, requested_at)
           VALUES (?, 'Settlement', ?, ?, ?, ?, ?, 'Pending', ?, ?)`,
          [
            id,
            payload.loanId,
            payload.branchId || req.user.branchId || 'BR-01',
            JSON.stringify(payload),
            Number(payload.netPayable || 0),
            `${payload.settlementType || 'Foreclosure'} - ${payload.loanId}`,
            req.user?.name || 'Staff',
            getTodayISO(),
          ]
        );
        return { id, ...payload, status: 'Pending' };
      }
      const id = formatNextCode('STL-', connOrStore.settlementApprovals || [], 'id', 4);
      const reqObj = {
        id,
        ...payload,
        requestedBy: req.user?.name || 'Staff',
        requestedDate: getTodayISO(),
        status: 'Pending',
      };
      connOrStore.settlementApprovals = [reqObj, ...(connOrStore.settlementApprovals || [])];
      return reqObj;
    });
    return res.status(201).json({ ok: true, settlement: out });
  } catch (err) {
    return next(err);
  }
}
