-- Vasool360 MySQL 8.x Relational Schema (InnoDB, ACID Transactions, Multi-Branch Isolation)
-- Harix Tech Solutions | harixtechsolutions.com | 9342009690 / 9342009689

CREATE DATABASE IF NOT EXISTS vasool360
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE vasool360;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE TABLE IF NOT EXISTS company_settings (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
  company_name VARCHAR(160) NOT NULL,
  brand_title VARCHAR(120) NOT NULL DEFAULT 'Vasool360',
  gst_no VARCHAR(40) DEFAULT NULL,
  license_no VARCHAR(60) DEFAULT NULL,
  phone VARCHAR(40) DEFAULT NULL,
  email VARCHAR(120) DEFAULT NULL,
  address TEXT DEFAULT NULL,
  logo_url LONGTEXT DEFAULT NULL,
  language VARCHAR(8) NOT NULL DEFAULT 'en',
  enabled_loan_types JSON NOT NULL,
  prefixes JSON NOT NULL,
  receipt_config JSON NOT NULL,
  application_config JSON NOT NULL,
  maker_checker_config JSON NOT NULL,
  device_security_config JSON NOT NULL,
  amc_expiry_date DATE DEFAULT NULL,
  max_branches INT UNSIGNED NOT NULL DEFAULT 10,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS branches (
  id VARCHAR(20) NOT NULL PRIMARY KEY,
  name VARCHAR(140) NOT NULL,
  code VARCHAR(24) NOT NULL,
  address VARCHAR(255) DEFAULT NULL,
  contact VARCHAR(30) DEFAULT NULL,
  status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_branches_code (code),
  INDEX idx_branches_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS staff_users (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  name VARCHAR(140) NOT NULL,
  mobile VARCHAR(20) NOT NULL,
  branch_id VARCHAR(20) NOT NULL,
  line_id VARCHAR(24) DEFAULT NULL,
  role ENUM('SuperAdmin', 'Manager', 'Office Staff', 'Collection Staff') NOT NULL,
  username VARCHAR(60) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  basic_salary DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  login_from CHAR(5) NOT NULL DEFAULT '06:00',
  login_to CHAR(5) NOT NULL DEFAULT '22:00',
  permissions JSON NOT NULL,
  device_id VARCHAR(100) DEFAULT NULL,
  status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
  join_date DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_staff_username (username),
  INDEX idx_staff_branch_role (branch_id, role, status),
  CONSTRAINT fk_staff_branch FOREIGN KEY (branch_id) REFERENCES branches (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS lines_master (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  name VARCHAR(140) NOT NULL,
  branch_id VARCHAR(20) NOT NULL,
  staff_id VARCHAR(24) DEFAULT NULL,
  frequency ENUM('Daily', 'Weekly', 'Bi-Weekly', 'Monthly') NOT NULL DEFAULT 'Daily',
  area_village VARCHAR(180) DEFAULT NULL,
  status ENUM('Active', 'Inactive') NOT NULL DEFAULT 'Active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_lines_branch (branch_id),
  INDEX idx_lines_staff (staff_id),
  CONSTRAINT fk_lines_branch FOREIGN KEY (branch_id) REFERENCES branches (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_lines_staff FOREIGN KEY (staff_id) REFERENCES staff_users (id)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  customer_code VARCHAR(32) NOT NULL,
  name VARCHAR(150) NOT NULL,
  mobile VARCHAR(20) NOT NULL,
  aadhaar VARCHAR(20) DEFAULT NULL,
  pan VARCHAR(20) DEFAULT NULL,
  dob DATE DEFAULT NULL,
  age TINYINT UNSIGNED DEFAULT NULL,
  relation_tag VARCHAR(80) DEFAULT NULL,
  address TEXT DEFAULT NULL,
  branch_id VARCHAR(20) NOT NULL,
  line_id VARCHAR(24) DEFAULT NULL,
  lat DECIMAL(10, 7) DEFAULT NULL,
  lng DECIMAL(10, 7) DEFAULT NULL,
  photo_url LONGTEXT DEFAULT NULL,
  id_proof_url LONGTEXT DEFAULT NULL,
  signature_url LONGTEXT DEFAULT NULL,
  is_blacklisted TINYINT(1) NOT NULL DEFAULT 0,
  blacklist_reason VARCHAR(255) DEFAULT NULL,
  referred_by_id VARCHAR(24) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_customers_code (customer_code),
  INDEX idx_customers_branch_line (branch_id, line_id),
  INDEX idx_customers_mobile (mobile),
  CONSTRAINT fk_cust_branch FOREIGN KEY (branch_id) REFERENCES branches (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_cust_line FOREIGN KEY (line_id) REFERENCES lines_master (id)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS line_route_points (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  line_id VARCHAR(24) NOT NULL,
  customer_id VARCHAR(24) NOT NULL,
  route_order INT UNSIGNED NOT NULL DEFAULT 1,
  lat DECIMAL(10, 7) DEFAULT NULL,
  lng DECIMAL(10, 7) DEFAULT NULL,
  notes VARCHAR(200) DEFAULT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_line_route_cust (line_id, customer_id),
  INDEX idx_route_order (line_id, route_order),
  CONSTRAINT fk_route_line FOREIGN KEY (line_id) REFERENCES lines_master (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_route_customer FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS line_investments (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  line_id VARCHAR(24) NOT NULL,
  branch_id VARCHAR(20) NOT NULL,
  staff_id VARCHAR(24) DEFAULT NULL,
  entry_date DATE NOT NULL,
  entry_type ENUM('Invest', 'Line Income', 'Line Expense') NOT NULL DEFAULT 'Invest',
  invested_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  expense_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  balance_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  payment_mode ENUM('Cash', 'Bank', 'UPI') NOT NULL DEFAULT 'Cash',
  notes VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_line_inv_line_date (line_id, entry_date),
  CONSTRAINT fk_linv_line FOREIGN KEY (line_id) REFERENCES lines_master (id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  CONSTRAINT fk_linv_branch FOREIGN KEY (branch_id) REFERENCES branches (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS loans (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  loan_no VARCHAR(32) NOT NULL,
  customer_id VARCHAR(24) NOT NULL,
  branch_id VARCHAR(20) NOT NULL,
  line_id VARCHAR(24) NOT NULL,
  staff_id VARCHAR(24) DEFAULT NULL,
  loan_type ENUM('Daily', 'Weekly', 'Bi-Weekly', 'Monthly EMI', 'Monthly Interest') NOT NULL,
  loan_date DATE NOT NULL,
  principal DECIMAL(14, 2) NOT NULL,
  interest_rate DECIMAL(8, 3) NOT NULL,
  tenure_count INT UNSIGNED NOT NULL,
  interest_mode VARCHAR(60) NOT NULL,
  doc_charges DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  disbursed_amount DECIMAL(14, 2) NOT NULL,
  total_interest DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  total_payable DECIMAL(14, 2) NOT NULL,
  installment_amount DECIMAL(14, 2) NOT NULL,
  disbursement_mode ENUM('Cash', 'Bank', 'UPI', 'Split') NOT NULL DEFAULT 'Cash',
  penalty_enabled TINYINT(1) NOT NULL DEFAULT 1,
  penalty_rule_json JSON NOT NULL,
  nominee_json JSON DEFAULT NULL,
  guarantor_cheques_json JSON DEFAULT NULL,
  ptp_logs_json JSON DEFAULT NULL,
  parent_loan_id VARCHAR(24) DEFAULT NULL,
  status ENUM('Active', 'Closed', 'Settled') NOT NULL DEFAULT 'Active',
  closed_date DATE DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_loans_no (loan_no),
  INDEX idx_loans_type_status (loan_type, status),
  INDEX idx_loans_branch_line (branch_id, line_id),
  INDEX idx_loans_customer (customer_id),
  CONSTRAINT fk_loans_customer FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_loans_branch FOREIGN KEY (branch_id) REFERENCES branches (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_loans_line FOREIGN KEY (line_id) REFERENCES lines_master (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_loans_parent FOREIGN KEY (parent_loan_id) REFERENCES loans (id)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS loan_schedules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  loan_id VARCHAR(24) NOT NULL,
  installment_no INT UNSIGNED NOT NULL,
  due_date DATE NOT NULL,
  principal_due DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  interest_due DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  penalty_due DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  due_amount DECIMAL(14, 2) NOT NULL,
  paid_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  paid_principal DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  paid_interest DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  penalty_paid DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  deferred_principal TINYINT(1) NOT NULL DEFAULT 0,
  paid_date DATE DEFAULT NULL,
  status ENUM('Pending', 'Partial', 'Paid', 'Overdue', 'Skipped') NOT NULL DEFAULT 'Pending',
  UNIQUE KEY uq_loan_inst (loan_id, installment_no),
  INDEX idx_sched_due_status (due_date, status),
  CONSTRAINT fk_sched_loan FOREIGN KEY (loan_id) REFERENCES loans (id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS collections (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  receipt_no VARCHAR(32) NOT NULL,
  loan_id VARCHAR(24) NOT NULL,
  customer_id VARCHAR(24) NOT NULL,
  branch_id VARCHAR(20) NOT NULL,
  line_id VARCHAR(24) NOT NULL,
  staff_id VARCHAR(24) DEFAULT NULL,
  collection_date DATE NOT NULL,
  schedule_ids_json JSON DEFAULT NULL,
  skipped_ids_json JSON DEFAULT NULL,
  selection_mode ENUM('FIFO', 'Selective') NOT NULL DEFAULT 'FIFO',
  payment_mode ENUM('Cash', 'UPI', 'Bank', 'Credit', 'Split') NOT NULL DEFAULT 'Cash',
  cash_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  bank_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  utr_ref VARCHAR(80) DEFAULT NULL,
  due_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  paid_amount DECIMAL(14, 2) NOT NULL,
  penalty_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  original_penalty DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  is_interest_only TINYINT(1) NOT NULL DEFAULT 0,
  penalty_waived TINYINT(1) NOT NULL DEFAULT 0,
  principal_reduction DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  remarks VARCHAR(255) DEFAULT NULL,
  reprint_count INT UNSIGNED NOT NULL DEFAULT 0,
  is_void TINYINT(1) NOT NULL DEFAULT 0,
  void_reason VARCHAR(255) DEFAULT NULL,
  approval_status ENUM('Approved', 'Pending') NOT NULL DEFAULT 'Approved',
  gps_lat DECIMAL(10, 7) DEFAULT NULL,
  gps_lng DECIMAL(10, 7) DEFAULT NULL,
  client_txn_id VARCHAR(80) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_collections_receipt (receipt_no),
  UNIQUE KEY uq_collections_client_txn (client_txn_id),
  INDEX idx_collections_date_branch (collection_date, branch_id, line_id),
  INDEX idx_collections_loan (loan_id),
  CONSTRAINT fk_col_loan FOREIGN KEY (loan_id) REFERENCES loans (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_col_customer FOREIGN KEY (customer_id) REFERENCES customers (id)
    ON UPDATE CASCADE ON DELETE RESTRICT,
  CONSTRAINT fk_col_branch FOREIGN KEY (branch_id) REFERENCES branches (id)
    ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS approvals (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  type ENUM('LineCollection', 'Settlement', 'LoanDisburse', 'VoidReceipt', 'SelectiveDue') NOT NULL,
  ref_id VARCHAR(32) DEFAULT NULL,
  branch_id VARCHAR(20) NOT NULL,
  payload JSON NOT NULL,
  amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  summary VARCHAR(255) NOT NULL,
  status ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
  requested_by VARCHAR(100) NOT NULL,
  requested_at DATE NOT NULL,
  reviewed_by VARCHAR(100) DEFAULT NULL,
  reviewed_at DATE DEFAULT NULL,
  review_note VARCHAR(255) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_approvals_status_type (status, type, branch_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS account_ledgers (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  ledger_group ENUM('Assets', 'Liabilities', 'Income', 'Expenses', 'Equity') NOT NULL,
  opening_balance DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  is_system TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_ledger_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS vouchers (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  voucher_date DATE NOT NULL,
  voucher_type ENUM('Disbursement', 'Receipt', 'Payment', 'Contra', 'Journal', 'Income', 'Expense') NOT NULL,
  branch_id VARCHAR(20) NOT NULL,
  ref_id VARCHAR(32) DEFAULT NULL,
  particulars VARCHAR(255) NOT NULL,
  cash_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  bank_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  flow ENUM('IN', 'OUT') NOT NULL,
  is_locked TINYINT(1) NOT NULL DEFAULT 0,
  created_by VARCHAR(80) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_vouchers_date_branch (voucher_date, branch_id, voucher_type),
  INDEX idx_vouchers_ref (ref_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS voucher_lines (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  voucher_id VARCHAR(24) NOT NULL,
  ledger_name VARCHAR(120) NOT NULL,
  debit DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  credit DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
  voucher_date DATE NOT NULL,
  is_locked TINYINT(1) NOT NULL DEFAULT 0,
  INDEX idx_vlines_voucher (voucher_id),
  INDEX idx_vlines_ledger_date (ledger_name, voucher_date),
  CONSTRAINT fk_vlines_voucher FOREIGN KEY (voucher_id) REFERENCES vouchers (id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS staff_attendance (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  staff_id VARCHAR(24) NOT NULL,
  att_date DATE NOT NULL,
  status ENUM('Present', 'Half Day', 'Absent', 'Leave') NOT NULL DEFAULT 'Present',
  check_in CHAR(5) DEFAULT NULL,
  check_out CHAR(5) DEFAULT NULL,
  remarks VARCHAR(200) DEFAULT NULL,
  UNIQUE KEY uq_staff_att_date (staff_id, att_date),
  CONSTRAINT fk_att_staff FOREIGN KEY (staff_id) REFERENCES staff_users (id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS staff_salary_slips (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  staff_id VARCHAR(24) NOT NULL,
  branch_id VARCHAR(20) NOT NULL,
  salary_month CHAR(7) NOT NULL,
  basic_pay DECIMAL(12, 2) NOT NULL,
  incentive DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  deductions DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  net_pay DECIMAL(12, 2) NOT NULL,
  paid_date DATE NOT NULL,
  payment_mode ENUM('Bank', 'Cash', 'UPI') NOT NULL DEFAULT 'Bank',
  INDEX idx_salary_staff_month (staff_id, salary_month),
  CONSTRAINT fk_sal_staff FOREIGN KEY (staff_id) REFERENCES staff_users (id)
    ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_period_locks (
  id TINYINT UNSIGNED NOT NULL PRIMARY KEY DEFAULT 1,
  enabled TINYINT(1) NOT NULL DEFAULT 0,
  locked_through_date DATE DEFAULT NULL,
  updated_by VARCHAR(100) DEFAULT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS activity_diffs (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  action_name VARCHAR(120) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(32) NOT NULL,
  loan_id VARCHAR(24) DEFAULT NULL,
  customer_id VARCHAR(24) DEFAULT NULL,
  receipt_id VARCHAR(24) DEFAULT NULL,
  staff_id VARCHAR(24) DEFAULT NULL,
  staff_name VARCHAR(120) DEFAULT NULL,
  diff_json JSON DEFAULT NULL,
  note VARCHAR(255) DEFAULT NULL,
  event_date DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_diffs_entity (entity_type, entity_id),
  INDEX idx_diffs_loan (loan_id, event_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS geo_logs (
  id VARCHAR(24) NOT NULL PRIMARY KEY,
  staff_id VARCHAR(24) DEFAULT NULL,
  username VARCHAR(60) DEFAULT NULL,
  branch_id VARCHAR(20) DEFAULT NULL,
  event_type ENUM('Login', 'Collection', 'RouteCapture', 'OverrideLogin') NOT NULL,
  lat DECIMAL(10, 7) DEFAULT NULL,
  lng DECIMAL(10, 7) DEFAULT NULL,
  device_id VARCHAR(100) DEFAULT NULL,
  status VARCHAR(60) NOT NULL DEFAULT 'Success',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_geo_staff_time (staff_id, created_at)
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;
