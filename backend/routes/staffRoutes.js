import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import {
  getMemoryStore,
  getPool,
  hashPasswordScrypt,
  isMysqlConnected,
  withTransaction,
} from '../config/db.js';
import { formatNextCode, getTodayISO } from '../../src/utils/formatters.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { loginWindowGuard } from '../middleware/loginWindowGuard.js';
import { requirePermission, requireRole } from '../middleware/permissionGuard.js';

const router = Router();
router.use(authMiddleware, loginWindowGuard);

function sanitizeStaff(s) {
  const clean = { ...s };
  delete clean.password;
  delete clean.passwordHash;
  delete clean.password_hash;
  return clean;
}

router.get('/', requirePermission('StaffRole', 'view'), async (req, res, next) => {
  try {
    if (isMysqlConnected()) {
      const [rows] = await getPool().execute(
        'SELECT id, name, mobile, branch_id, line_id, role, username, basic_salary, login_from, login_to, permissions, device_id, status, join_date FROM staff_users ORDER BY id ASC'
      );
      return res.json({
        ok: true,
        staff: rows.map((s) => ({
          id: s.id,
          name: s.name,
          mobile: s.mobile,
          branchId: s.branch_id,
          lineId: s.line_id || '',
          role: s.role,
          username: s.username,
          basicSalary: Number(s.basic_salary),
          loginFrom: s.login_from,
          loginTo: s.login_to,
          permissions: typeof s.permissions === 'string' ? JSON.parse(s.permissions) : s.permissions || {},
          status: s.status,
          joinDate: s.join_date,
        })),
      });
    }
    const store = getMemoryStore();
    return res.json({ ok: true, staff: (store.staff || []).map(sanitizeStaff) });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/',
  requireRole('SuperAdmin', 'Manager'),
  [
    body('name').trim().notEmpty(),
    body('username').trim().notEmpty(),
    body('password').trim().notEmpty(),
  ],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ ok: false, error: errors.array()[0].msg });
      const s = req.body;
      const passwordHash = hashPasswordScrypt(s.password);

      const created = await withTransaction(async (connOrStore, { isMysql }) => {
        if (isMysql) {
          const [rows] = await connOrStore.execute('SELECT id FROM staff_users ORDER BY id DESC LIMIT 1');
          const last = rows[0]?.id || 'STF-000';
          const num = (parseInt(String(last).replace(/\D/g, ''), 10) || 0) + 1;
          const id = `STF-${String(num).padStart(3, '0')}`;
          await connOrStore.execute(
            `INSERT INTO staff_users
             (id, name, mobile, branch_id, line_id, role, username, password_hash, basic_salary, login_from, login_to, permissions, status, join_date)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              s.name,
              s.mobile || '9000000000',
              s.branchId || 'BR-01',
              s.lineId || null,
              s.role || 'Collection Staff',
              s.username,
              passwordHash,
              Number(s.basicSalary || 0),
              s.loginFrom || '06:00',
              s.loginTo || '22:00',
              JSON.stringify(s.permissions || {}),
              s.status || 'Active',
              s.joinDate || getTodayISO(),
            ]
          );
          return sanitizeStaff({ ...s, id });
        }
        const id = formatNextCode('STF-', connOrStore.staff || [], 'id', 3);
        const row = { ...s, id, passwordHash, status: s.status || 'Active', joinDate: s.joinDate || getTodayISO() };
        connOrStore.staff = [...(connOrStore.staff || []), row];
        return sanitizeStaff(row);
      });
      return res.status(201).json({ ok: true, staff: created });
    } catch (err) {
      return next(err);
    }
  }
);

router.put('/:id', requireRole('SuperAdmin', 'Manager'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const u = req.body || {};
    const nextHash = u.password ? hashPasswordScrypt(u.password) : null;
    await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        await connOrStore.execute(
          `UPDATE staff_users
           SET name = COALESCE(?, name), mobile = COALESCE(?, mobile), branch_id = COALESCE(?, branch_id),
               line_id = COALESCE(?, line_id), role = COALESCE(?, role),
               password_hash = COALESCE(?, password_hash), basic_salary = COALESCE(?, basic_salary),
               login_from = COALESCE(?, login_from), login_to = COALESCE(?, login_to),
               permissions = COALESCE(?, permissions), status = COALESCE(?, status)
           WHERE id = ?`,
          [
            u.name ?? null,
            u.mobile ?? null,
            u.branchId ?? null,
            u.lineId ?? null,
            u.role ?? null,
            nextHash,
            u.basicSalary !== undefined ? Number(u.basicSalary) : null,
            u.loginFrom ?? null,
            u.loginTo ?? null,
            u.permissions ? JSON.stringify(u.permissions) : null,
            u.status ?? null,
            id,
          ]
        );
        return;
      }
      connOrStore.staff = (connOrStore.staff || []).map((s) =>
        s.id === id ? { ...s, ...u, ...(nextHash ? { passwordHash: nextHash } : {}) } : s
      );
    });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', requireRole('SuperAdmin'), async (req, res, next) => {
  try {
    const { id } = req.params;
    await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        await connOrStore.execute('DELETE FROM staff_users WHERE id = ?', [id]);
        return;
      }
      connOrStore.staff = (connOrStore.staff || []).filter((s) => s.id !== id);
    });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.post('/attendance', requirePermission('StaffRole', 'create'), async (req, res, next) => {
  try {
    const { date = getTodayISO(), staffId, status = 'Present', remarks = '' } = req.body || {};
    const record = await withTransaction(async (connOrStore, { isMysql }) => {
      const id = `ATT-${date}-${staffId}`;
      if (isMysql) {
        await connOrStore.execute(
          `INSERT INTO staff_attendance (id, staff_id, att_date, status, remarks)
           VALUES (?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE status = VALUES(status), remarks = VALUES(remarks)`,
          [id, staffId, date, status, remarks]
        );
        return { id, date, staffId, status, remarks };
      }
      const existing = (connOrStore.attendance || []).find((a) => a.date === date && a.staffId === staffId);
      if (existing) {
        connOrStore.attendance = connOrStore.attendance.map((a) =>
          a.date === date && a.staffId === staffId ? { ...a, status, remarks } : a
        );
      } else {
        connOrStore.attendance = [{ id, date, staffId, status, remarks }, ...(connOrStore.attendance || [])];
      }
      return { id, date, staffId, status, remarks };
    });
    return res.json({ ok: true, attendance: record });
  } catch (err) {
    return next(err);
  }
});

router.post('/salary', requireRole('SuperAdmin', 'Manager'), async (req, res, next) => {
  try {
    const slip = req.body || {};
    const netPay = Number(slip.basicSalary || 0) + Number(slip.incentive || 0) - Number(slip.deductions || 0);
    const created = await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        const [rows] = await connOrStore.execute('SELECT id FROM staff_salary_slips ORDER BY id DESC LIMIT 1');
        const last = rows[0]?.id || 'SAL-0000';
        const num = (parseInt(String(last).replace(/\D/g, ''), 10) || 0) + 1;
        const id = `SAL-${String(num).padStart(4, '0')}`;
        const paidDate = slip.generatedDate || getTodayISO();
        await connOrStore.execute(
          `INSERT INTO staff_salary_slips
           (id, staff_id, branch_id, salary_month, basic_pay, incentive, deductions, net_pay, paid_date, payment_mode)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            slip.staffId,
            slip.branchId || 'BR-01',
            slip.month || paidDate.slice(0, 7),
            Number(slip.basicSalary || 0),
            Number(slip.incentive || 0),
            Number(slip.deductions || 0),
            netPay,
            paidDate,
            slip.paymentMode || 'Bank',
          ]
        );
        return { ...slip, id, netPay, generatedDate: paidDate };
      }
      const id = formatNextCode('SAL-', connOrStore.salarySlips || [], 'id', 4);
      const row = { ...slip, id, netPay, generatedDate: getTodayISO() };
      connOrStore.salarySlips = [row, ...(connOrStore.salarySlips || [])];
      return row;
    });
    return res.status(201).json({ ok: true, slip: created });
  } catch (err) {
    return next(err);
  }
});

export default router;
