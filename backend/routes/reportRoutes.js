import { Router } from 'express';
import { getDashboardHandler, getReportHandler } from '../controllers/reportController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { loginWindowGuard } from '../middleware/loginWindowGuard.js';
import { requirePermission } from '../middleware/permissionGuard.js';

const router = Router();
router.use(authMiddleware, loginWindowGuard);

router.get('/dashboard', requirePermission('Dashboard', 'view'), getDashboardHandler);
router.get('/reports/:type', requirePermission('Reports', 'view'), getReportHandler);

export default router;
