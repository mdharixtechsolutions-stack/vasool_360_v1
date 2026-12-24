import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import jwt from 'jsonwebtoken';
import {
  getJwtSecret,
  getMemoryStore,
  getPool,
  isMysqlConnected,
  verifyPasswordScrypt,
} from '../config/db.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { evaluateLoginWindow } from '../middleware/loginWindowGuard.js';
import { recordGeoLog } from '../utils/auditDiff.js';

const router = Router();

function sanitizeStaffSession(staff, branchIdOverride) {
  return {
    staffId: staff.id,
    name: staff.name,
    username: staff.username,
    role: staff.role,
    branchId: branchIdOverride || staff.branch_id || staff.branchId,
    lineId: staff.line_id || staff.lineId || '',
    loginFrom: staff.login_from || staff.loginFrom || '00:00',
    loginTo: staff.login_to || staff.loginTo || '23:59',
    permissions:
      typeof staff.permissions === 'string'
        ? JSON.parse(staff.permissions)
        : staff.permissions || {},
  };
}

router.post(
  '/login',
  [
    body('username').trim().notEmpty().withMessage('Username is required'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return res.status(400).json({ ok: false, error: errors.array()[0].msg });
      }

      const {
        username,
        password,
        branchId,
        superAdminOverride = false,
        gpsLat = '',
        gpsLng = '',
        deviceId = '',
      } = req.body;

      const cleanUser = String(username).trim().toLowerCase();
      let found = null;
      let roleTimeWindows = {};

      if (isMysqlConnected()) {
        const pool = getPool();
        const [rows] = await pool.execute(
          'SELECT * FROM staff_users WHERE LOWER(username) = ? LIMIT 1',
          [cleanUser]
        );
        found = rows[0] || null;
        if (!found) {
          const [[staffCount]] = await pool.execute('SELECT COUNT(*) AS count FROM staff_users');
          if (Number(staffCount.count) === 0) {
            return res.status(503).json({
              ok: false,
              error: 'No administrator is set up yet. Run npm run setup:admin and create your first branch.',
            });
          }
        }
        if (!found || found.status !== 'Active' || !verifyPasswordScrypt(password, found.password_hash)) {
          await recordGeoLog(pool, {
            staffId: found?.id || null,
            username: cleanUser,
            branchId: branchId || 'BR-01',
            eventType: 'Login',
            lat: gpsLat,
            lng: gpsLng,
            deviceId,
            status: 'Failed',
          });
          return res.status(401).json({ ok: false, error: 'Invalid username or password' });
        }
      } else {
        const store = getMemoryStore();
        roleTimeWindows = store.roleTimeWindows || {};
        found = (store.staff || []).find(
          (s) => s.username.toLowerCase() === cleanUser && s.status === 'Active'
        );
        const validPw =
          found &&
          (found.passwordHash
            ? verifyPasswordScrypt(password, found.passwordHash)
            : String(found.password) === String(password));
        if (!found || !validPw) {
          await recordGeoLog(store, {
            staffId: found?.id || null,
            username: cleanUser,
            branchId: branchId || 'BR-01',
            eventType: 'Login',
            lat: gpsLat,
            lng: gpsLng,
            deviceId,
            status: 'Failed',
          });
          return res.status(401).json({ ok: false, error: 'Invalid username or password' });
        }
      }

      const winCheck = evaluateLoginWindow({
        staff: found,
        roleTimeWindows,
        superAdminOverride: Boolean(superAdminOverride),
      });

      if (!winCheck.allowed) {
        if (isMysqlConnected()) {
          await recordGeoLog(getPool(), {
            staffId: found.id,
            username: found.username,
            branchId: branchId || found.branch_id,
            eventType: 'Login',
            lat: gpsLat,
            lng: gpsLng,
            deviceId,
            status: 'Blocked',
          });
        } else {
          await recordGeoLog(getMemoryStore(), {
            staffId: found.id,
            username: found.username,
            branchId: branchId || found.branchId,
            eventType: 'Login',
            lat: gpsLat,
            lng: gpsLng,
            deviceId,
            status: 'Blocked',
          });
        }
        return res.status(403).json({
          ok: false,
          needsOverride: true,
          error: winCheck.error,
        });
      }

      const resolvedBranch = branchId || found.branch_id || found.branchId || 'BR-01';
      const user = sanitizeStaffSession(found, resolvedBranch);

      if (isMysqlConnected()) {
        await recordGeoLog(getPool(), {
          staffId: user.staffId,
          username: user.username,
          branchId: resolvedBranch,
          eventType: superAdminOverride ? 'OverrideLogin' : 'Login',
          lat: gpsLat,
          lng: gpsLng,
          deviceId,
          status: superAdminOverride ? 'Override' : 'Success',
        });
      } else {
        await recordGeoLog(getMemoryStore(), {
          staffId: user.staffId,
          username: user.username,
          branchId: resolvedBranch,
          eventType: superAdminOverride ? 'OverrideLogin' : 'Login',
          lat: gpsLat,
          lng: gpsLng,
          deviceId,
          status: superAdminOverride ? 'Override' : 'Success',
        });
      }

      const token = jwt.sign(
        {
          staffId: user.staffId,
          username: user.username,
          role: user.role,
          branchId: user.branchId,
        },
        getJwtSecret(),
        { expiresIn: '12h' }
      );

      return res.json({
        ok: true,
        token,
        user,
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get('/me', authMiddleware, (req, res) => {
  return res.json({ ok: true, user: req.user });
});

router.get('/public-branches', async (req, res, next) => {
  try {
    if (isMysqlConnected()) {
      const [rows] = await getPool().execute(
        'SELECT id, name, code, status FROM branches ORDER BY id ASC'
      );
      return res.json({ ok: true, branches: rows });
    }
    const store = getMemoryStore();
    return res.json({
      ok: true,
      branches: (store.branches || []).map((b) => ({
        id: b.id,
        name: b.name,
        code: b.code,
        status: b.status,
      })),
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
