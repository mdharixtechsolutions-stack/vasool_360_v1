import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import {
  createCollectionHandler,
  incrementReprintHandler,
  listCollectionsHandler,
  voidCollectionHandler,
} from '../controllers/collectionController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { loginWindowGuard } from '../middleware/loginWindowGuard.js';
import { periodLockGuard } from '../middleware/periodLockGuard.js';
import { requirePermission } from '../middleware/permissionGuard.js';

const router = Router();
router.use(authMiddleware, loginWindowGuard);

router.get('/', requirePermission('Collections', 'view'), listCollectionsHandler);

router.post(
  '/',
  requirePermission('Collections', 'create'),
  periodLockGuard((req) => req.body?.date),
  [body('loanId').notEmpty().withMessage('loanId is required')],
  (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ ok: false, error: errors.array()[0].msg });
    return createCollectionHandler(req, res, next);
  }
);

router.post('/:id/void', requirePermission('Collections', 'edit'), voidCollectionHandler);
router.post('/:id/reprint', incrementReprintHandler);

export default router;
