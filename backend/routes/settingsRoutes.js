import { Router } from 'express';
import { getMemoryStore, getPool, isMysqlConnected, withTransaction } from '../config/db.js';
import { LOAN_TYPES, normalizeLoanTypeFilter } from '../utils/loanCalculator.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import { loginWindowGuard } from '../middleware/loginWindowGuard.js';
import { requireRole } from '../middleware/permissionGuard.js';

const router = Router();
router.use(authMiddleware, loginWindowGuard);

function parseJsonOr(value, fallback) {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

router.get('/', async (req, res, next) => {
  try {
    if (isMysqlConnected()) {
      const pool = getPool();
      const [[csRows], [lockRows]] = await Promise.all([
        pool.execute('SELECT * FROM company_settings WHERE id = 1 LIMIT 1'),
        pool.execute('SELECT * FROM audit_period_locks WHERE id = 1 LIMIT 1'),
      ]);
      const cs = csRows[0] || {};
      const lock = lockRows[0] || {};
      const base = getMemoryStore().settings;
      return res.json({
        ok: true,
        settings: {
          ...base,
          language: cs.language || 'en',
          enabledLoanTypes: parseJsonOr(cs.enabled_loan_types, base.enabledLoanTypes).map(normalizeLoanTypeFilter),
          prefixes: parseJsonOr(cs.prefixes, base.prefixes),
          receipt: parseJsonOr(cs.receipt_config, base.receipt),
          application: parseJsonOr(cs.application_config, base.application),
          makerChecker: parseJsonOr(cs.maker_checker_config, base.makerChecker),
          deviceSecurity: parseJsonOr(cs.device_security_config, base.deviceSecurity),
          company: {
            ...base.company,
            name: cs.company_name || base.company.name,
            brandTitle: cs.brand_title || 'Vasool360',
            gst: cs.gst_no || '',
            licenseNo: cs.license_no || '',
            phone: cs.phone || '',
            email: cs.email || '',
            address: cs.address || '',
            logo: cs.logo_url || '',
          },
          auditLock: {
            enabled: Boolean(lock.enabled),
            lockedThroughDate: lock.locked_through_date || '',
          },
        },
      });
    }
    return res.json({ ok: true, settings: getMemoryStore().settings });
  } catch (err) {
    return next(err);
  }
});

router.put('/', requireRole('SuperAdmin', 'Manager'), async (req, res, next) => {
  try {
    const { section, data } = req.body || {};
    if (!section) {
      return res.status(400).json({ ok: false, error: 'Settings section is required' });
    }

    if (section === 'enabledLoanTypes') {
      const valid = Array.isArray(data) ? data.filter((lt) => Object.values(LOAN_TYPES).includes(lt)) : [];
      if (valid.length === 0) {
        return res.status(400).json({ ok: false, error: 'At least one finance type must remain enabled' });
      }
    }

    const updated = await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        const pool = connOrStore;
        const [rows] = await pool.execute('SELECT * FROM company_settings WHERE id = 1 LIMIT 1');
        const cur = rows[0] || {};
        if (section === 'company') {
          await pool.execute(
            `UPDATE company_settings SET company_name = ?, gst_no = ?, license_no = ?, phone = ?, email = ?, address = ?, logo_url = ? WHERE id = 1`,
            [
              data.name ?? cur.company_name,
              data.gst ?? cur.gst_no,
              data.licenseNo ?? cur.license_no,
              data.phone ?? cur.phone,
              data.email ?? cur.email,
              data.address ?? cur.address,
              data.logo ?? cur.logo_url,
            ]
          );
        } else if (section === 'enabledLoanTypes') {
          await pool.execute('UPDATE company_settings SET enabled_loan_types = ? WHERE id = 1', [
            JSON.stringify(data.map(normalizeLoanTypeFilter)),
          ]);
        } else if (section === 'language') {
          await pool.execute('UPDATE company_settings SET language = ? WHERE id = 1', [String(data || 'en')]);
        } else if (section === 'prefixes') {
          const merged = { ...parseJsonOr(cur.prefixes, {}), ...(data || {}) };
          await pool.execute('UPDATE company_settings SET prefixes = ? WHERE id = 1', [JSON.stringify(merged)]);
        } else if (section === 'receipt') {
          const merged = { ...parseJsonOr(cur.receipt_config, {}), ...(data || {}) };
          await pool.execute('UPDATE company_settings SET receipt_config = ? WHERE id = 1', [JSON.stringify(merged)]);
        } else if (section === 'application') {
          const merged = { ...parseJsonOr(cur.application_config, {}), ...(data || {}) };
          await pool.execute('UPDATE company_settings SET application_config = ? WHERE id = 1', [
            JSON.stringify(merged),
          ]);
        } else if (section === 'makerChecker') {
          const merged = { ...parseJsonOr(cur.maker_checker_config, {}), ...(data || {}) };
          await pool.execute('UPDATE company_settings SET maker_checker_config = ? WHERE id = 1', [
            JSON.stringify(merged),
          ]);
        } else if (section === 'deviceSecurity') {
          const merged = { ...parseJsonOr(cur.device_security_config, {}), ...(data || {}) };
          await pool.execute('UPDATE company_settings SET device_security_config = ? WHERE id = 1', [
            JSON.stringify(merged),
          ]);
        } else if (section === 'auditLock') {
          await pool.execute(
            `INSERT INTO audit_period_locks (id, enabled, locked_through_date, updated_by)
             VALUES (1, ?, ?, ?)
             ON DUPLICATE KEY UPDATE enabled = VALUES(enabled), locked_through_date = VALUES(locked_through_date), updated_by = VALUES(updated_by)`,
            [data.lockedThroughDate ? 1 : 0, data.lockedThroughDate || null, req.user?.name || 'SuperAdmin']
          );
        }
        return { section, data };
      }

      connOrStore.settings = {
        ...connOrStore.settings,
        [section]:
          typeof data === 'object' && !Array.isArray(data)
            ? { ...(connOrStore.settings?.[section] || {}), ...data }
            : data,
      };
      return connOrStore.settings;
    });

    return res.json({ ok: true, settings: updated });
  } catch (err) {
    return next(err);
  }
});

router.put('/audit-lock', requireRole('SuperAdmin'), async (req, res, next) => {
  try {
    const { enabled = false, lockedThroughDate = '' } = req.body || {};
    await withTransaction(async (connOrStore, { isMysql }) => {
      if (isMysql) {
        await connOrStore.execute(
          `INSERT INTO audit_period_locks (id, enabled, locked_through_date, updated_by)
           VALUES (1, ?, ?, ?)
           ON DUPLICATE KEY UPDATE enabled = VALUES(enabled), locked_through_date = VALUES(locked_through_date), updated_by = VALUES(updated_by)`,
          [enabled ? 1 : 0, lockedThroughDate || null, req.user?.name || 'SuperAdmin']
        );
        return;
      }
      connOrStore.settings.auditLock = { enabled: Boolean(enabled), lockedThroughDate };
    });
    return res.json({ ok: true, auditLock: { enabled: Boolean(enabled), lockedThroughDate } });
  } catch (err) {
    return next(err);
  }
});

export default router;
