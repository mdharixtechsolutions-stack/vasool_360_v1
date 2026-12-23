import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import {
  createLedgerHandler,
  createVoucherHandler,
  getAccountViewHandler,
} from '../controllers/accountController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { loginWindowGuard } from '../middleware/loginWindowGuard.js';
import { periodLockGuard } from '../middleware/periodLockGuard.js';
import { requirePermission } from '../middleware/permissionGuard.js';

const router = Router();
router.use(authMiddleware, loginWindowGuard);

router.get('/:view', requirePermission('Accounts', 'view'), getAccountViewHandler);

router.post(
  '/ledgers',
  requirePermission('Accounts', 'create'),
  [body('name').trim().notEmpty().withMessage('Ledger name is required')],
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ ok: false, error: errors.array()[0].msg });
    return createLedgerHandler(req, res, next);
  }
);

router.post(
  '/vouchers',
  requirePermission('Accounts', 'create'),
  periodLockGuard((req) => req.body?.date),
  createVoucherHandler
);

export default router;
