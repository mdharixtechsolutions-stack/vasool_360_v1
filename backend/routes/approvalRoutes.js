import { Router } from 'express';
import {
  decideApprovalHandler,
  listApprovalsHandler,
  submitLineHandoverHandler,
  submitSettlementHandler,
} from '../controllers/approvalController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { loginWindowGuard } from '../middleware/loginWindowGuard.js';
import { requireRole } from '../middleware/permissionGuard.js';

const router = Router();
router.use(authMiddleware, loginWindowGuard);

router.get('/', listApprovalsHandler);
router.post('/line-handover', submitLineHandoverHandler);
router.post('/settlement', submitSettlementHandler);
router.post('/:id/decide', requireRole('SuperAdmin', 'Manager'), decideApprovalHandler);

export default router;
