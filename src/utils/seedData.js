import { LOAN_TYPES } from './loanCalculator.js';

const PERMISSION_KEYS = ['view', 'create', 'edit', 'delete', 'print'];
const fullPermissions = () => Object.fromEntries(PERMISSION_KEYS.map((key) => [key, true]));

export function buildInitialSeedData() {
  const modules = ['Dashboard', 'Master', 'Customer', 'LoanEntry', 'Collections', 'PendingList', 'Reports', 'Accounts', 'StaffRole', 'Settings'];
  const allPermissions = Object.fromEntries(modules.map((module) => [module, fullPermissions()]));
  const permissionSet = (allowedModules) => Object.fromEntries(
    modules.map((module) => [module, allowedModules.includes(module) ? fullPermissions() : Object.fromEntries(PERMISSION_KEYS.map((key) => [key, false]))])
  );
  const rolePermissions = {
    SuperAdmin: allPermissions,
    Manager: permissionSet(['Dashboard', 'Master', 'Customer', 'LoanEntry', 'Collections', 'PendingList', 'Reports', 'Accounts', 'StaffRole']),
    'Office Staff': permissionSet(['Dashboard', 'Customer', 'LoanEntry', 'Collections', 'PendingList', 'Reports', 'Accounts']),
    'Collection Staff': permissionSet(['Dashboard', 'Customer', 'Collections', 'PendingList', 'Reports']),
  };

  return {
    branches: [],
    lines: [],
    lineInvestments: [],
    lineRouteOrders: {},
    customers: [],
    loans: [],
    collections: [],
    accountLedgers: [],
    accountEntries: [],
    staff: [],
    attendance: [],
    salarySlips: [],
    rolePermissions,
    roleTimeWindows: {
      SuperAdmin: { loginFrom: '00:00', loginTo: '23:59', overrideAllowed: true },
      Manager: { loginFrom: '07:00', loginTo: '22:00', overrideAllowed: false },
      'Office Staff': { loginFrom: '08:30', loginTo: '20:30', overrideAllowed: false },
      'Collection Staff': { loginFrom: '06:00', loginTo: '21:30', overrideAllowed: false },
    },
    settings: {
      company: {
        name: '',
        brandTitle: 'Vasool360',
        tagline: '',
        logo: '',
        address: '',
        gstNo: '',
        licenseNo: '',
        phone: '',
        email: '',
      },
      prefixes: {
        customer: 'CUS-', daily: 'DLY-', weekly: 'WKL-', biweekly: 'BWK-',
        monthlyEmi: 'EMI-', monthlyInt: 'INT-', receipt: 'RCP-',
      },
      language: 'en',
      enabledLoanTypes: Object.values(LOAN_TYPES),
      receiptDesign: { paperSize: '80mm', showLogo: true, headerText: '', footerTerms: '', showSignature: true, signatureLabel: '' },
      loanAppDesign: { headerTitle: '', subHeader: '', termsText: '', showWitnessBlock: true, showGuarantorBlock: true },
      makerChecker: {
        disbursementThreshold: 50000,
        requireVoidApproval: true,
        requireSettlementApproval: true,
        requireLineHandoverApproval: true,
        allowSelectiveDue: true,
        selectiveGuardMode: 'approval_required',
        managerApprovalPin: '',
      },
      auditLock: { enabled: false, lockedThroughDate: '', lockedBy: '', note: '' },
      deviceSecurity: { enforceRegisteredDevice: false, allowNewDeviceAutoRegister: true },
    },
    lineCollectionApprovals: [],
    settlementApprovals: [],
    makerCheckerApprovals: [],
    voidAuditLogs: [],
    activityAuditLogs: [],
    branchTransferLogs: [],
    loanSchemes: [],
    authorizedDevices: [],
    loginAuditLogs: [],
    documentVault: [],
    referrals: [],
    geoLogs: [],
  };
}
