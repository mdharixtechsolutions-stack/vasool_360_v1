import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import {
  createLoanHandler,
  deleteLoanHandler,
  getLoanByIdHandler,
  listLoansHandler,
  updateLoanHandler,
} from '../controllers/loanController.js';
import { getPool, isMysqlConnected, withTransaction } from '../config/db.js';
import { getTodayISO } from '../../src/utils/formatters.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { loginWindowGuard } from '../middleware/loginWindowGuard.js';
import { periodLockGuard } from '../middleware/periodLockGuard.js';
import { requirePermission } from '../middleware/permissionGuard.js';

const router = Router();
router.use(authMiddleware, loginWindowGuard);

router.get('/', requirePermission('LoanEntry', 'view'), listLoansHandler);
router.get('/:id', requirePermission('LoanEntry', 'view'), getLoanByIdHandler);

router.post(
  '/',
  requirePermission('LoanEntry', 'create'),
  periodLockGuard((req) => req.body?.disbursementDate || req.body?.startDate),
  [
    body('loanType').notEmpty().withMessage('loanType is required'),
    body('principal').isFloat({ gt: 0 }).withMessage('Principal must be positive'),
    body('tenure').isInt({ gt: 0 }).withMessage('Tenure must be at least 1'),
  ],
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ ok: false, error: errors.array()[0].msg });
    return createLoanHandler(req, res, next);
  }
);

router.put(
  '/:id',
  requirePermission('LoanEntry', 'edit'),
  periodLockGuard((req) => req.body?.disbursementDate || req.body?.startDate),
  updateLoanHandler
);

router.post('/:id/ptp', requirePermission('Collections', 'create'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const { date = getTodayISO(), note = '', nextReminderDate = getTodayISO() } = req.body || {};
    const ptp = {
      id: `PTP-${Date.now().toString().slice(-5)}`,
      date,
      note,
      nextReminderDate,
      loggedBy: req.user?.name || 'Staff',
    };
    await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        const [rows] = await connOrStore.execute('SELECT ptp_logs_json FROM loans WHERE id = ? LIMIT 1', [id]);
        const existing = rows[0]?.ptp_logs_json
          ? typeof rows[0].ptp_logs_json === 'string'
            ? JSON.parse(rows[0].ptp_logs_json)
            : rows[0].ptp_logs_json
          : [];
        await connOrStore.execute('UPDATE loans SET ptp_logs_json = ? WHERE id = ?', [
          JSON.stringify([ptp, ...existing]),
          id,
        ]);
        return;
      }
      connOrStore.loans = (connOrStore.loans || []).map((l) =>
        l.id === id ? { ...l, ptpLogs: [ptp, ...(l.ptpLogs || [])] } : l
      );
    });
    return res.status(201).json({ ok: true, ptp });
  } catch (err) {
    return next(err);
  }
});

router.delete(
  '/:id',
  requirePermission('LoanEntry', 'delete'),
  periodLockGuard(async (req) => {
    if (!isMysqlConnected()) return '';
    const [rows] = await getPool().execute('SELECT loan_date FROM loans WHERE id = ? LIMIT 1', [req.params.id]);
    return rows[0]?.loan_date || '';
  }),
  deleteLoanHandler
);

export default router;
