-- Vasool360 Demo & Initial Production Seed Data (MySQL 8.x)
-- Harix Tech Solutions | harixtechsolutions.com | 9342009690 / 9342009689
-- Note: Default staff demo credentials should be rotated or updated via Staff Master on production deployment.

USE vasool360;

INSERT INTO company_settings (
  id, company_name, brand_title, gst_no, license_no, phone, email, address,
  language, enabled_loan_types, prefixes, receipt_config, application_config,
  maker_checker_config, device_security_config, amc_expiry_date, max_branches
) VALUES (
  1,
  'Sri Lakshmi Microfinance & FinCorp Pvt. Ltd.',
  'Vasool360',
  '33AABCS1429B1Z5',
  'NBFC-MFI-TN-2024-8841',
  '+91 9342009690 / 9342009689',
  'support@harixtechsolutions.com',
  '42, Usman Road, T. Nagar, Chennai - 600017, Tamil Nadu',
  'en',
  JSON_ARRAY('Daily', 'Weekly', 'Bi-Weekly', 'Monthly EMI', 'Monthly Interest'),
  JSON_OBJECT('customer','CUS-','daily','DLY-','weekly','WKL-','biweekly','BWK-','monthlyEmi','EMI-','monthlyInt','MNT-','receipt','RCP-'),
  JSON_OBJECT('paperSize','80mm','headerText','OFFICIAL COLLECTION RECEIPT','footerTerms','Thank you for your timely payment. Keep this receipt for future reference.','signatureLabel','Authorized Collection Officer','showLogo',true,'showSignature',true),
  JSON_OBJECT('headerTitle','LOAN SANCTION & PROMISSORY AGREEMENT','subHeader','Subject to Chennai Jurisdiction','termsText','1. Borrower agrees to repay on scheduled dates.\n2. Daily Collection loans carry zero overdue penalty.\n3. Foreclosure/pre-closure requires branch checker approval.','showGuarantorBlock',true,'showWitnessBlock',true),
  JSON_OBJECT('disbursementThreshold',50000,'requireVoidApproval',true,'managerApprovalPin','9999','allowSelectiveDue',true,'selectiveGuardMode','approval_required'),
  JSON_OBJECT('enforceDeviceLock',false,'captureGeoTagOnLogin',true,'allowSuperAdminOverride',true),
  DATE_ADD(CURDATE(), INTERVAL 365 DAY),
  15
) ON DUPLICATE KEY UPDATE company_name = VALUES(company_name);

INSERT INTO branches (id, name, code, address, contact, status) VALUES
  ('BR-01', 'Chennai Main Branch', 'CHN-01', '42, Usman Road, T. Nagar, Chennai - 600017', '9840123456', 'Active'),
  ('BR-02', 'Madurai Central Branch', 'MDU-02', '18, West Tower Street, Madurai - 625001', '9842234567', 'Active'),
  ('BR-03', 'Coimbatore RS Puram', 'CBE-03', '115, DB Road, RS Puram, Coimbatore - 641002', '9843345678', 'Active')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO staff_users (
  id, name, mobile, branch_id, line_id, role, username, password_hash, basic_salary, login_from, login_to, permissions, status, join_date
) VALUES
  ('STF-001', 'Hariharan Natarajan', '9840112233', 'BR-01', NULL, 'SuperAdmin', 'admin', 'plain:123', 45000.00, '00:00', '23:59', JSON_OBJECT('all', true), 'Active', '2024-01-10'),
  ('STF-002', 'Senthil Kumar R', '9840445566', 'BR-01', 'LN-01', 'Manager', 'senthil', 'plain:123', 32000.00, '07:00', '22:00', JSON_OBJECT('manager', true), 'Active', '2024-02-15'),
  ('STF-003', 'Kumaravel M', '9840778899', 'BR-01', 'LN-01', 'Collection Staff', 'kumar', 'plain:123', 18000.00, '06:00', '21:30', JSON_OBJECT('collector', true), 'Active', '2024-04-01'),
  ('STF-004', 'Priyadharshini V', '9842112299', 'BR-02', 'LN-03', 'Office Staff', 'priya', 'plain:123', 22000.00, '08:30', '20:30', JSON_OBJECT('office', true), 'Active', '2024-06-12')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO lines_master (id, name, branch_id, staff_id, frequency, area_village, status) VALUES
  ('LN-01', 'T. Nagar Morning Daily Line', 'BR-01', 'STF-003', 'Daily', 'T. Nagar, West Mambalam, Kodambakkam', 'Active'),
  ('LN-02', 'Velachery Market Weekly Line', 'BR-01', 'STF-002', 'Weekly', 'Velachery, Guindy, Adyar', 'Active'),
  ('LN-03', 'Madurai Town Bi-Weekly Line', 'BR-02', 'STF-004', 'Bi-Weekly', 'Simmakkal, Tallakulam, Anna Nagar', 'Active'),
  ('LN-04', 'Coimbatore RS Monthly EMI Line', 'BR-03', 'STF-002', 'Monthly', 'RS Puram, Gandhipuram, Peelamedu', 'Active'),
  ('LN-05', 'Chennai Traders Interest Line', 'BR-01', 'STF-001', 'Monthly', 'Parrys, Sowcarpet, George Town', 'Active')
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO customers (
  id, customer_code, name, mobile, aadhaar, pan, dob, age, relation_tag, address, branch_id, line_id, lat, lng, is_blacklisted
) VALUES
  ('CUS-0001', 'CUS-0001', 'Muruganandam S', '9840100101', '451289012341', 'ABCDE1234F', '1986-05-14', 40, 'S/o Sundaram', '14, Ranganathan Street, T. Nagar, Chennai', 'BR-01', 'LN-01', 13.0389000, 80.2337000, 0),
  ('CUS-0002', 'CUS-0002', 'Lakshmi Narayanan', '9840100102', '451289012342', 'BCDEF2345G', '1989-11-22', 37, 'W/o Narayanan', '88, Arya Gowda Road, West Mambalam, Chennai', 'BR-01', 'LN-01', 13.0365000, 80.2274000, 0),
  ('CUS-0003', 'CUS-0003', 'Meenakshi Sundaram', '9840100103', '451289012343', 'CDEFG3456H', '1983-03-08', 43, 'D/o Subramanian', '19, 100 Feet Road, Velachery, Chennai', 'BR-01', 'LN-02', 12.9791000, 80.2185000, 0),
  ('CUS-0004', 'CUS-0004', 'Karthikeyan P', '9842200104', '451289012344', 'DEFGH4567J', '1991-07-19', 35, 'S/o Palanisamy', '7, Simmakkal Main Road, Madurai', 'BR-02', 'LN-03', 9.9252000, 78.1198000, 0),
  ('CUS-0005', 'CUS-0005', 'Selvi Muthukumar', '9843300105', '451289012345', 'EFGHJ5678K', '1987-09-02', 39, 'W/o Muthukumar', '54, DB Road, RS Puram, Coimbatore', 'BR-03', 'LN-04', 11.0085000, 76.9516000, 0)
ON DUPLICATE KEY UPDATE name = VALUES(name);

INSERT INTO line_route_points (line_id, customer_id, route_order, lat, lng, notes) VALUES
  ('LN-01', 'CUS-0001', 1, 13.0389000, 80.2337000, 'Morning first stop - Flower Shop'),
  ('LN-01', 'CUS-0002', 2, 13.0365000, 80.2274000, 'Second stop - Provision Store'),
  ('LN-02', 'CUS-0003', 1, 12.9791000, 80.2185000, 'Velachery Tailoring Unit')
ON DUPLICATE KEY UPDATE route_order = VALUES(route_order);

INSERT INTO line_investments (
  id, line_id, branch_id, staff_id, entry_date, entry_type, invested_amount, expense_amount, balance_amount, payment_mode, notes
) VALUES
  ('LINV-001', 'LN-01', 'BR-01', 'STF-003', DATE_SUB(CURDATE(), INTERVAL 15 DAY), 'Invest', 150000.00, 0.00, 150000.00, 'Cash', 'Opening daily collection float'),
  ('LINV-002', 'LN-02', 'BR-01', 'STF-002', DATE_SUB(CURDATE(), INTERVAL 12 DAY), 'Invest', 120000.00, 0.00, 120000.00, 'Bank', 'Weekly route capital allocation')
ON DUPLICATE KEY UPDATE invested_amount = VALUES(invested_amount);

INSERT INTO account_ledgers (id, name, ledger_group, opening_balance, is_system) VALUES
  ('LED-01', 'Cash in Hand', 'Assets', 250000.00, 1),
  ('LED-02', 'HDFC Current Bank A/c', 'Assets', 650000.00, 1),
  ('LED-03', 'Loan Portfolio Receivable', 'Assets', 0.00, 1),
  ('LED-04', 'Loan Interest & Recovery Income', 'Income', 0.00, 1),
  ('LED-05', 'Document & Processing Fee Income', 'Income', 0.00, 1),
  ('LED-06', 'Staff Salary & Field Fuel Expense', 'Expenses', 0.00, 1),
  ('LED-07', 'Owner Capital Account', 'Equity', 900000.00, 1)
ON DUPLICATE KEY UPDATE opening_balance = VALUES(opening_balance);

INSERT INTO audit_period_locks (id, enabled, locked_through_date, updated_by)
VALUES (1, 0, NULL, 'System')
ON DUPLICATE KEY UPDATE id = VALUES(id);
