import jwt from 'jsonwebtoken';
import { getJwtSecret, getMemoryStore, getPool, isMysqlConnected } from '../config/db.js';

export async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ ok: false, error: 'Authentication token required' });
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ ok: false, error: 'Authentication token missing' });
    }

    const decoded = jwt.verify(token, getJwtSecret());

    if (isMysqlConnected()) {
      const pool = getPool();
      const [rows] = await pool.execute(
        'SELECT id, name, username, role, branch_id, line_id, login_from, login_to, permissions, status FROM staff_users WHERE id = ? LIMIT 1',
        [decoded.staffId]
      );
      const staff = rows[0];
      if (!staff || staff.status !== 'Active') {
        return res.status(401).json({ ok: false, error: 'Staff session no longer active' });
      }
      req.user = {
        staffId: staff.id,
        name: staff.name,
        username: staff.username,
        role: staff.role,
        branchId: decoded.branchId || staff.branch_id,
        lineId: staff.line_id || '',
        loginFrom: staff.login_from,
        loginTo: staff.login_to,
        permissions:
          typeof staff.permissions === 'string'
            ? JSON.parse(staff.permissions)
            : staff.permissions || {},
      };
      return next();
    }

    const store = getMemoryStore();
    const staff = (store.staff || []).find((s) => s.id === decoded.staffId && s.status === 'Active');
    if (!staff) {
      return res.status(401).json({ ok: false, error: 'Staff session no longer active' });
    }
    req.user = {
      staffId: staff.id,
      name: staff.name,
      username: staff.username,
      role: staff.role,
      branchId: decoded.branchId || staff.branchId,
      lineId: staff.lineId || '',
      loginFrom: staff.loginFrom,
      loginTo: staff.loginTo,
      permissions: staff.permissions || {},
    };
    return next();
  } catch (err) {
    return res.status(401).json({
      ok: false,
      error: err.name === 'TokenExpiredError' ? 'Session expired; please log in again' : 'Invalid session token',
    });
  }
}
