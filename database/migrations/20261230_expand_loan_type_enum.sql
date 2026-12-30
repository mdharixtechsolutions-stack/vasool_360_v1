-- Align existing production databases with the loan types used by the app.
-- Keep both legacy Biweekly spellings so existing rows remain valid.
ALTER TABLE loans
  MODIFY COLUMN loan_type ENUM(
    'Daily',
    'Weekly',
    'Bi-Weekly',
    'Biweekly',
    'Monthly EMI',
    'Monthly Interest'
  ) NOT NULL;
