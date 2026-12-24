import 'dotenv/config';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { getPool, hashPasswordScrypt, initDatabasePool } from '../config/db.js';
import { getTodayISO } from '../../src/utils/formatters.js';

const rl = createInterface({ input: stdin, output: stdout });
const ask = async (label, fallback = '') => {
  if (fallback) return fallback;
  return (await rl.question(`${label}: `)).trim();
};

try {
  await initDatabasePool();
  const pool = getPool();
  const [[staffRows], [branchRows]] = await Promise.all([
    pool.execute('SELECT COUNT(*) AS count FROM staff_users'),
    pool.execute('SELECT id FROM branches ORDER BY id ASC LIMIT 1'),
  ]);
  if (Number(staffRows[0].count) > 0) {
    throw new Error('Staff records already exist. Use Staff Master to manage administrator accounts.');
  }

  const companyName = await ask('Company name');
  const adminName = await ask('Administrator full name', process.env.INITIAL_ADMIN_NAME);
  const mobile = await ask('Administrator mobile number');
  const username = await ask('Administrator username', process.env.INITIAL_ADMIN_USERNAME);
  const password = await ask('Administrator password', process.env.INITIAL_ADMIN_PASSWORD);
  if (!companyName || !adminName || !mobile || !username || !password) {
    throw new Error('Company, administrator name, mobile number, username, and password are required.');
  }

  let branchId = branchRows[0]?.id;
  if (!branchId) {
    const branchName = await ask('First branch name');
    const branchCode = await ask('First branch code');
    if (!branchName || !branchCode) throw new Error('Branch name and branch code are required.');
    branchId = 'BR-01';
    await pool.execute(
      'INSERT INTO branches (id, name, code, status) VALUES (?, ?, ?, \'Active\')',
      [branchId, branchName, branchCode]
    );
  }

  const modules = ['Dashboard', 'Master', 'Customer', 'LoanEntry', 'Collections', 'PendingList', 'Reports', 'Accounts', 'StaffRole', 'Settings'];
  const permissions = Object.fromEntries(
    modules.map((module) => [module, { view: true, create: true, edit: true, delete: true, print: true }])
  );
  await pool.execute(
    `INSERT INTO staff_users
     (id, name, mobile, branch_id, role, username, password_hash, login_from, login_to, permissions, status, join_date)
     VALUES ('STF-001', ?, ?, ?, 'SuperAdmin', ?, ?, '00:00', '23:59', ?, 'Active', ?)`,
    [adminName, mobile, branchId, username, hashPasswordScrypt(password), JSON.stringify(permissions), getTodayISO()]
  );
  await pool.execute('UPDATE company_settings SET company_name = ? WHERE id = 1', [companyName]);
  console.log(`Created SuperAdmin '${username}' for branch ${branchId}.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  rl.close();
  const pool = getPool();
  if (pool) await pool.end();
}
