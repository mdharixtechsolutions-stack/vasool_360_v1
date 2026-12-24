-- Empty production bootstrap for Vasool360.
-- Run schema.sql first. This file creates configuration and zero-balance system ledgers only.
-- Add your real company, branches, staff, customers, loans and opening balances in the application.

USE vasool360;

INSERT INTO company_settings (
  id, company_name, brand_title, language, enabled_loan_types, prefixes,
  receipt_config, application_config, maker_checker_config, device_security_config
) VALUES (
  1,
  '',
  'Vasool360',
  'en',
  JSON_ARRAY('Daily', 'Weekly', 'Bi-Weekly', 'Monthly EMI', 'Monthly Interest'),
  JSON_OBJECT('customer','CUS-','daily','DLY-','weekly','WKL-','biweekly','BWK-','monthlyEmi','EMI-','monthlyInt','MNT-','receipt','RCP-'),
  JSON_OBJECT('paperSize','80mm','showLogo',true,'showSignature',true),
  JSON_OBJECT('showGuarantorBlock',true,'showWitnessBlock',true),
  JSON_OBJECT('disbursementThreshold',50000,'requireVoidApproval',true,'allowSelectiveDue',true,'selectiveGuardMode','approval_required'),
  JSON_OBJECT('enforceDeviceLock',false,'captureGeoTagOnLogin',true,'allowSuperAdminOverride',true)
) ON DUPLICATE KEY UPDATE id = VALUES(id);

INSERT INTO account_ledgers (id, name, ledger_group, opening_balance, is_system) VALUES
  ('LED-01', 'Cash in Hand', 'Assets', 0, 1),
  ('LED-02', 'HDFC Current Bank A/c', 'Assets', 0, 1),
  ('LED-03', 'Loan Portfolio Receivable', 'Assets', 0, 1),
  ('LED-04', 'Loan Interest & Recovery Income', 'Income', 0, 1),
  ('LED-05', 'Document & Processing Fee Income', 'Income', 0, 1),
  ('LED-06', 'Staff Salary & Field Expense', 'Expenses', 0, 1),
  ('LED-07', 'Owner Capital Account', 'Equity', 0, 1)
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO audit_period_locks (id, enabled, locked_through_date, updated_by)
VALUES (1, 0, NULL, 'System')
ON DUPLICATE KEY UPDATE id = VALUES(id);
