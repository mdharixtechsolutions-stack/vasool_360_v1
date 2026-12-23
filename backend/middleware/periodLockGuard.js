import { getMemoryStore, getPool, isMysqlConnected } from '../config/db.js';

export async function getLockedThroughDate() {
  if (isMysqlConnected()) {
    const pool = getPool();
    const [rows] = await pool.execute(
      'SELECT enabled, locked_through_date FROM audit_period_locks WHERE id = 1 LIMIT 1'
    );
    const lock = rows[0];
    return lock && lock.enabled && lock.locked_through_date ? lock.locked_through_date : '';
  }
  const store = getMemoryStore();
  const lock = store.settings?.auditLock;
  return lock?.enabled && lock?.lockedThroughDate ? lock.lockedThroughDate : '';
}

export async function isDateLocked(dateISO) {
  const lockedThrough = await getLockedThroughDate();
  if (!lockedThrough || !dateISO) return false;
  return String(dateISO).slice(0, 10) <= String(lockedThrough).slice(0, 10);
}

export function periodLockGuard(dateExtractor) {
  return async (req, res, next) => {
    try {
      const targetDate =
        typeof dateExtractor === 'function'
          ? await dateExtractor(req)
          : req.body?.date || req.body?.disbursementDate || req.body?.loanDate || '';

      if (!targetDate) return next();

      const lockedThrough = await getLockedThroughDate();
      if (lockedThrough && String(targetDate).slice(0, 10) <= String(lockedThrough).slice(0, 10)) {
        if (req.user?.role === 'SuperAdmin' && req.body?.bypassPeriodLock === true) {
          return next();
        }
        return res.status(423).json({
          ok: false,
          code: 'PERIOD_LOCKED',
          error: `Audit period locked through ${lockedThrough}. Backdated edits on locked dates are blocked.`,
        });
      }
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
