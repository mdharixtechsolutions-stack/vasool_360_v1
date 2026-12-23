import crypto from 'crypto';
import mysql from 'mysql2/promise';
import { buildInitialSeedData } from '../../src/utils/seedData.js';
import { LOAN_TYPES, normalizePenaltyRule } from '../../src/utils/loanCalculator.js';

let pool = null;
let mysqlReady = false;
let mysqlLastError = null;
let memoryStore = null;

// Runtime-generated ephemeral signing key when process.env.JWT_SECRET is unset
const EPHEMERAL_JWT_SECRET = crypto.randomBytes(32).toString('hex');

export function getJwtSecret() {
  return process.env.JWT_SECRET || EPHEMERAL_JWT_SECRET;
}

export function hashPasswordScrypt(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPasswordScrypt(password, stored) {
  const raw = String(stored || '');
  if (!raw) return false;
  if (raw.startsWith('scrypt:')) {
    const [, salt, hex] = raw.split(':');
    if (!salt || !hex) return false;
    const derived = crypto.scryptSync(String(password), salt, 64);
    const target = Buffer.from(hex, 'hex');
    if (derived.length !== target.length) return false;
    return crypto.timingSafeEqual(derived, target);
  }
  if (raw.startsWith('plain:')) {
    return crypto.timingSafeEqual(Buffer.from(String(password)), Buffer.from(raw.slice(6)));
  }
  return String(password) === raw;
}

export function getMemoryStore() {
  if (!memoryStore) {
    const seed = buildInitialSeedData();
    memoryStore = {
      ...seed,
      staff: (seed.staff || []).map((s) => ({
        ...s,
        passwordHash: hashPasswordScrypt(s.password || '123'),
      })),
      loans: (seed.loans || []).map((l) => ({
        ...l,
        penaltyRule: normalizePenaltyRule(l.loanType, l.penaltyRule),
        penaltyEnabled: l.loanType !== LOAN_TYPES.DAILY,
      })),
      geoLogs: seed.geoLogs || [],
    };
  }
  return memoryStore;
}

export function resetMemoryStore() {
  memoryStore = null;
  return getMemoryStore();
}

export async function initDatabasePool() {
  const host = process.env.DB_HOST;
  const user = process.env.DB_USER;
  const database = process.env.DB_NAME || 'vasool360';

  if (!host || !user) {
    mysqlReady = false;
    mysqlLastError = 'MySQL environment variables (DB_HOST, DB_USER) not configured; running synchronized runtime engine.';
    getMemoryStore();
    return null;
  }

  try {
    pool = mysql.createPool({
      host,
      port: Number(process.env.DB_PORT || 3306),
      user,
      password: process.env.DB_PASSWORD || '',
      database,
      waitForConnections: true,
      connectionLimit: Number(process.env.DB_CONN_LIMIT || 12),
      queueLimit: 0,
      decimalNumbers: true,
      dateStrings: true,
    });
    const conn = await pool.getConnection();
    await conn.ping();
    conn.release();
    mysqlReady = true;
    mysqlLastError = null;
    return pool;
  } catch (err) {
    mysqlReady = false;
    mysqlLastError = err.message || 'Unable to connect to MySQL server';
    pool = null;
    getMemoryStore();
    return null;
  }
}

export function getPool() {
  return pool;
}

export function isMysqlConnected() {
  return Boolean(mysqlReady && pool);
}

export function getDbStatus() {
  return {
    mode: isMysqlConnected() ? 'mysql' : 'runtime-store',
    mysqlConnected: isMysqlConnected(),
    message: mysqlLastError || 'Connected to MySQL 8.x InnoDB Pool',
  };
}

/**
 * Runs a callback inside an ACID transaction (`BEGIN` -> `COMMIT` / `ROLLBACK`)
 * when MySQL is active, or with snapshot rollback isolation when running in runtime mode.
 */
export async function withTransaction(workFn) {
  if (isMysqlConnected()) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const result = await workFn(conn, { isMysql: true });
      await conn.commit();
      return result;
    } catch (err) {
      try {
        await conn.rollback();
      } catch {
        // Ignore rollback failure
      }
      throw err;
    } finally {
      conn.release();
    }
  }

  const store = getMemoryStore();
  const snapshot = JSON.stringify(store);
  try {
    return await workFn(store, { isMysql: false });
  } catch (err) {
    memoryStore = JSON.parse(snapshot);
    throw err;
  }
}
