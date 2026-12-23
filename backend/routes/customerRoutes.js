import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { getMemoryStore, getPool, isMysqlConnected, withTransaction } from '../config/db.js';
import { formatNextCode, getTodayISO } from '../../src/utils/formatters.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { loginWindowGuard } from '../middleware/loginWindowGuard.js';
import { requirePermission } from '../middleware/permissionGuard.js';

const router = Router();
router.use(authMiddleware, loginWindowGuard);

router.get('/', async (req, res, next) => {
  try {
    const { branchId = 'ALL', lineId = 'ALL', search = '' } = req.query;
    if (isMysqlConnected()) {
      const where = ['1=1'];
      const params = [];
      if (branchId !== 'ALL') {
        where.push('branch_id = ?');
        params.push(branchId);
      }
      if (lineId !== 'ALL') {
        where.push('line_id = ?');
        params.push(lineId);
      }
      if (search) {
        where.push('(name LIKE ? OR mobile LIKE ? OR id LIKE ?)');
        const q = `%${search}%`;
        params.push(q, q, q);
      }
      const [rows] = await getPool().execute(
        `SELECT * FROM customers WHERE ${where.join(' AND ')} ORDER BY created_at DESC`,
        params
      );
      return res.json({
        ok: true,
        customers: rows.map((c) => ({
          id: c.id,
          name: c.name,
          mobile: c.mobile,
          aadhaar: c.aadhaar || '',
          pan: c.pan || '',
          dob: c.dob || '',
          age: c.age || '',
          relationTag: c.relation_tag || '',
          address: c.address || '',
          branchId: c.branch_id,
          lineId: c.line_id || '',
          lat: c.lat ? String(c.lat) : '',
          lng: c.lng ? String(c.lng) : '',
          photo: c.photo_url || '',
          idProof: c.id_proof_url || '',
          signature: c.signature_url || '',
          isBlacklisted: Boolean(c.is_blacklisted),
          blacklistReason: c.blacklist_reason || '',
        })),
      });
    }

    const store = getMemoryStore();
    const customers = (store.customers || []).filter((c) => {
      if (branchId !== 'ALL' && c.branchId !== branchId) return false;
      if (lineId !== 'ALL' && c.lineId !== lineId) return false;
      if (search) {
        const q = String(search).toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          String(c.mobile || '').includes(q) ||
          c.id.toLowerCase().includes(q)
        );
      }
      return true;
    });
    return res.json({ ok: true, customers });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/',
  requirePermission('Customer', 'create'),
  [body('name').trim().notEmpty(), body('mobile').trim().notEmpty()],
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ ok: false, error: errors.array()[0].msg });

      const c = req.body;
      const customer = await withTransaction(async (connOrStore, { isMysql }) => {
        if (isMysql) {
          const [settingsRows] = await connOrStore.execute('SELECT prefixes FROM company_settings WHERE id = 1 LIMIT 1');
          const prefixes =
            typeof settingsRows[0]?.prefixes === 'string'
              ? JSON.parse(settingsRows[0].prefixes)
              : settingsRows[0]?.prefixes || {};
          const [rows] = await connOrStore.execute('SELECT id FROM customers ORDER BY id DESC LIMIT 1');
          const last = rows[0]?.id || 'CUS-0000';
          const num = (parseInt(String(last).replace(/\D/g, ''), 10) || 0) + 1;
          const id = `${prefixes.customer || 'CUS-'}${String(num).padStart(4, '0')}`;

          await connOrStore.execute(
            `INSERT INTO customers
             (id, customer_code, name, mobile, aadhaar, pan, dob, age, relation_tag, address, branch_id, line_id, lat, lng, photo_url, id_proof_url, signature_url, is_blacklisted)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
            [
              id,
              id,
              c.name,
              c.mobile,
              c.aadhaar || null,
              c.pan || null,
              c.dob || null,
              c.age ? Number(c.age) : null,
              c.relationTag || null,
              c.address || null,
              c.branchId || req.user.branchId || 'BR-01',
              c.lineId || null,
              c.lat ? Number(c.lat) : null,
              c.lng ? Number(c.lng) : null,
              c.photo || null,
              c.idProof || null,
              c.signature || null,
            ]
          );
          return { id, isBlacklisted: false, ...c };
        }
        const prefix = connOrStore.settings?.prefixes?.customer || 'CUS-';
        const id = formatNextCode(prefix, connOrStore.customers || [], 'id', 4);
        const row = { isBlacklisted: false, blacklistReason: '', createdAt: getTodayISO(), ...c, id };
        connOrStore.customers = [row, ...(connOrStore.customers || [])];
        return row;
      });
      return res.status(201).json({ ok: true, customer });
    } catch (err) {
      return next(err);
    }
  }
);

router.put('/:id', requirePermission('Customer', 'edit'), async (req, res, next) => {
  try {
    const { id } = req.params;
    const u = req.body || {};
    await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        await connOrStore.execute(
          `UPDATE customers
           SET name = COALESCE(?, name), mobile = COALESCE(?, mobile), aadhaar = COALESCE(?, aadhaar),
               pan = COALESCE(?, pan), address = COALESCE(?, address), branch_id = COALESCE(?, branch_id),
               line_id = COALESCE(?, line_id), lat = COALESCE(?, lat), lng = COALESCE(?, lng),
               is_blacklisted = COALESCE(?, is_blacklisted), blacklist_reason = COALESCE(?, blacklist_reason)
           WHERE id = ?`,
          [
            u.name ?? null,
            u.mobile ?? null,
            u.aadhaar ?? null,
            u.pan ?? null,
            u.address ?? null,
            u.branchId ?? null,
            u.lineId ?? null,
            u.lat ? Number(u.lat) : null,
            u.lng ? Number(u.lng) : null,
            typeof u.isBlacklisted === 'boolean' ? (u.isBlacklisted ? 1 : 0) : null,
            u.blacklistReason ?? null,
            id,
          ]
        );
        return;
      }
      connOrStore.customers = (connOrStore.customers || []).map((c) => (c.id === id ? { ...c, ...u } : c));
    });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', requirePermission('Customer', 'delete'), async (req, res, next) => {
  try {
    const { id } = req.params;
    await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        await connOrStore.execute('DELETE FROM customers WHERE id = ?', [id]);
        return;
      }
      connOrStore.customers = (connOrStore.customers || []).filter((c) => c.id !== id);
    });
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

export default router;
