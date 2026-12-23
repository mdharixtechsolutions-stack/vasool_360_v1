import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../services/api.js';
import { apiLayer } from '../services/apiLayer.js';
import { AuthProvider } from './AuthContext.jsx';
import { LanguageProvider } from './LanguageContext.jsx';
import { AppStateProvider } from './AppStateContext.jsx';
import { addDaysISO, formatINR, formatNextCode, getClientDeviceSummary, getTodayISO } from '../utils/formatters.js';
import { buildInitialSeedData } from '../utils/seedData.js';
import {
  applyCollectionToSchedule,
  applyMonthlyInterestPartPayment,
  generateLoanPlan,
  getLoanMetrics,
  LOAN_TYPES,
  normalizePenaltyRule,
} from '../utils/loanCalculator.js';
import {
  enqueueOfflineCollection,
  getOfflineQueue,
  markOfflineSyncError,
  removeOfflineQueueItem,
} from '../utils/offlineQueue.js';
import { createTranslator } from '../utils/translations.js';

const AppContext = createContext(null);

export const DEFAULT_NAV_FILTER = {
  loanType: 'ALL',
  status: 'ALL',
  datePreset: '',
  pendingTab: '',
  branchId: 'ALL',
  nonce: 0,
};

function isTimeWithinWindow(nowHHMM, fromHHMM, toHHMM) {
  if (!fromHHMM || !toHHMM) return true;
  if (fromHHMM <= toHHMM) {
    return nowHHMM >= fromHHMM && nowHHMM <= toHHMM;
  }
  return nowHHMM >= fromHHMM || nowHHMM <= toHHMM;
}

export function AppProvider({ children }) {
  const [state, setState] = useState(() => apiLayer.loadState());
  const [authUser, setAuthUser] = useState(() => apiLayer.loadAuth());
  const [toast, setToast] = useState(null);
  const [navFilter, setNavFilterState] = useState(DEFAULT_NAV_FILTER);

  const applyNavFilter = useCallback((partial = {}) => {
    setNavFilterState({
      ...DEFAULT_NAV_FILTER,
      ...(partial || {}),
      nonce: Date.now() + Math.random(),
    });
  }, []);

  const clearNavFilter = useCallback(() => {
    setNavFilterState({
      ...DEFAULT_NAV_FILTER,
      nonce: Date.now() + Math.random(),
    });
  }, []);

  // Offline-first IndexedDB queue & network state
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState([]);
  const [syncingOffline, setSyncingOffline] = useState(false);

  const isInitialMountRef = useRef(true);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    apiLayer.saveState(state);
  }, [state]);

  useEffect(() => {
    let active = true;
    apiLayer.hydrateOffloadedMedia(state).then((hydrated) => {
      if (active && hydrated) {
        setState(hydrated);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const refreshOfflineQueue = useCallback(async () => {
    const items = await getOfflineQueue();
    setOfflineQueue(items);
  }, []);

  useEffect(() => {
    refreshOfflineQueue();
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshOfflineQueue]);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ id: Date.now(), message, type });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 2900 ? null : prev));
    }, 3100);
  }, []);

  const t = useMemo(() => createTranslator(state.settings?.language || 'en'), [state.settings?.language]);

  const enabledLoanTypes = useMemo(() => {
    const all = Object.values(LOAN_TYPES);
    const configured = state.settings?.enabledLoanTypes;
    if (!Array.isArray(configured)) return all;
    const valid = configured.filter((lt) => all.includes(lt));
    return valid.length > 0 ? valid : all;
  }, [state.settings?.enabledLoanTypes]);

  const isLoanTypeEnabled = useCallback(
    (loanType) => enabledLoanTypes.includes(loanType),
    [enabledLoanTypes]
  );

  // Period / Audit Lock Guard
  const isDateLocked = useCallback(
    (dateISO) => {
      const lockDate = state.settings?.auditLock?.lockedThroughDate;
      if (!lockDate || !dateISO) return false;
      return dateISO <= lockDate;
    },
    [state.settings?.auditLock?.lockedThroughDate]
  );

  // Pending Approvals Counter for Top Header Badge
  const pendingApprovalCounts = useMemo(() => {
    const linePending = (state.lineCollectionApprovals || []).filter((x) => x.status === 'Pending').length;
    const settlementPending = (state.settlementApprovals || []).filter((x) => x.status === 'Pending').length;
    const makerPending = (state.makerCheckerApprovals || []).filter((x) => x.status === 'Pending').length;
    return {
      linePending,
      settlementPending,
      makerPending,
      lineCount: linePending,
      settlementCount: settlementPending,
      makerCount: makerPending,
      total: linePending + settlementPending + makerPending,
    };
  }, [state.lineCollectionApprovals, state.settlementApprovals, state.makerCheckerApprovals]);

  // Real-time financial summary derived from current state
  const financialTotals = useMemo(() => {
    let cashInHand = 0;
    let bankBalance = 0;
    (state.accountEntries || []).forEach((e) => {
      const sign = e.flow === 'IN' ? 1 : -1;
      cashInHand += sign * Number(e.cashAmount || 0);
      bankBalance += sign * Number(e.bankAmount || 0);
    });

    const totalLineInvestment = (state.lineInvestments || [])
      .filter((i) => i.entryType === 'Invest')
      .reduce((s, i) => s + Number(i.amount || 0), 0);

    return { cashInHand, bankBalance, totalLineInvestment };
  }, [state.accountEntries, state.lineInvestments]);

  const syncBackend = useCallback((fn) => {
    if (!api.getAuthToken()) return;
    Promise.resolve()
      .then(fn)
      .catch((err) => {
        if (err?.response?.status && err.response.status !== 401) {
          console.warn('Backend sync notice:', err.response?.data?.error || err.message);
        }
      });
  }, []);

  const logout = useCallback(() => {
    api.clearAuthToken();
    setAuthUser(null);
    apiLayer.saveAuth(null);
  }, []);

  useEffect(() => {
    api.registerUnauthorizedHandler((msg) => {
      setAuthUser(null);
      apiLayer.saveAuth(null);
      showToast(msg || 'Session expired. Please sign in again.', 'error');
    });
    return () => api.registerUnauthorizedHandler(null);
  }, [showToast]);

  // Hydrate public branches on boot and sync server snapshot if in-memory token exists
  useEffect(() => {
    let active = true;
    api
      .getPublicBranches()
      .then((res) => {
        if (!active || !res?.ok || !Array.isArray(res.branches) || res.branches.length === 0) return;
        setState((prev) => ({
          ...prev,
          branches: prev.branches?.length ? prev.branches : res.branches,
        }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Auth handlers with Express JWT Authentication + Login Time Window + Device Security + Audit Log
  const login = async ({ username, password, branchId, superAdminOverride = false, gpsLat = '', gpsLng = '' }) => {
    const dev = getClientDeviceSummary();
    const now = new Date();
    const todayStr = getTodayISO();
    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const timestamp = `${todayStr} ${nowHHMM}`;

    // 1. Authenticate against Express REST API first
    try {
      const apiRes = await api.login({
        username: String(username || '').trim(),
        password: String(password || ''),
        branchId,
        superAdminOverride,
        gpsLat,
        gpsLng,
        deviceId: dev.fingerprint,
      });

      if (apiRes?.ok && apiRes.user) {
        let hydratedServerData = null;
        try {
          const boot = await api.bootstrap();
          if (boot?.ok && boot.data) {
            hydratedServerData = boot.data;
          }
        } catch {
          // Proceed with local cache if bootstrap snapshot unavailable
        }

        const session = {
          ...apiRes.user,
          deviceFingerprint: dev.fingerprint,
        };

        setState((prev) => {
          const merged = hydratedServerData ? { ...prev, ...hydratedServerData } : prev;
          const logEntry = {
            id: formatNextCode('LGN-', merged.loginAuditLogs || [], 'id', 4),
            timestamp,
            username: session.username,
            staffName: session.name,
            role: session.role,
            branchId: session.branchId,
            deviceFingerprint: dev.fingerprint,
            deviceLabel: dev.label,
            gpsLat: gpsLat || '',
            gpsLng: gpsLng || '',
            status: superAdminOverride ? 'Override' : 'Success',
            note: 'Authenticated via Express JWT API',
          };
          return {
            ...merged,
            loginAuditLogs: [logEntry, ...(merged.loginAuditLogs || [])].slice(0, 200),
          };
        });

        setAuthUser(session);
        apiLayer.saveAuth(session);
        showToast(`Welcome back, ${session.name}`);
        return { ok: true };
      }
    } catch (err) {
      const status = err?.response?.status;
      const errData = err?.response?.data;
      if (status === 401 || status === 403 || status === 400) {
        return {
          ok: false,
          needsOverride: Boolean(errData?.needsOverride),
          error: errData?.error || 'Authentication failed',
        };
      }
      // Fall back to local verification only when API server is unreachable offline
    }

    const found = (state.staff || []).find(
      (s) =>
        s.username.toLowerCase() === String(username).trim().toLowerCase() &&
        s.password === String(password) &&
        s.status === 'Active'
    );

    const appendAudit = (status, staffObj, note) => {
      const logEntry = {
        id: formatNextCode('LGN-', state.loginAuditLogs || [], 'id', 4),
        timestamp,
        username: String(username || '').trim(),
        staffName: staffObj?.name || 'Unknown User',
        role: staffObj?.role || 'Unknown',
        branchId: branchId || staffObj?.branchId || 'BR-01',
        deviceFingerprint: dev.fingerprint,
        deviceLabel: dev.label,
        gpsLat: gpsLat || '',
        gpsLng: gpsLng || '',
        status,
        note,
      };
      setState((prev) => ({
        ...prev,
        loginAuditLogs: [logEntry, ...(prev.loginAuditLogs || [])].slice(0, 200),
      }));
    };

    if (!found) {
      appendAudit('Failed', null, 'Invalid username or password');
      return { ok: false, error: 'Invalid username or password' };
    }

    const roleWin = state.roleTimeWindows?.[found.role] || {};
    const fromTime = found.loginFrom || roleWin.loginFrom || '00:00';
    const toTime = found.loginTo || roleWin.loginTo || '23:59';

    const isSuperAdmin = found.role === 'SuperAdmin';
    if (!isSuperAdmin && !superAdminOverride && !isTimeWithinWindow(nowHHMM, fromTime, toTime)) {
      const msg = `Access outside permitted login hours (${fromTime} – ${toTime}). Current time: ${nowHHMM}.`;
      appendAudit('Blocked', found, msg);
      return {
        ok: false,
        needsOverride: true,
        error: msg,
      };
    }

    const existingDev = (state.authorizedDevices || []).find((d) => d.fingerprint === dev.fingerprint);
    if (existingDev?.status === 'Revoked' && !isSuperAdmin && !superAdminOverride) {
      const msg = `This device (${dev.fingerprint}) has been revoked by Administrator.`;
      appendAudit('Blocked', found, msg);
      return { ok: false, error: msg };
    }

    const enforceLock = Boolean(state.settings?.deviceSecurity?.enforceRegisteredDevice);
    if (enforceLock && !isSuperAdmin && !superAdminOverride && existingDev?.status !== 'Approved') {
      const msg = `Unregistered or pending device (${dev.fingerprint}). Ask SuperAdmin to approve this terminal.`;
      appendAudit('Blocked', found, msg);
      return { ok: false, needsOverride: true, error: msg };
    }

    const session = {
      staffId: found.id,
      name: found.name,
      role: found.role,
      branchId: branchId || found.branchId,
      username: found.username,
      deviceFingerprint: dev.fingerprint,
      permissions: found.permissions || state.rolePermissions?.[found.role] || {},
    };
    setAuthUser(session);
    apiLayer.saveAuth(session);
    showToast(`Welcome back, ${found.name}`);
    return { ok: true };
  };

  // Branch CRUD
  const addBranch = (branch) => {
    const id = formatNextCode('BR-', state.branches, 'id', 2);
    setState((prev) => ({
      ...prev,
      branches: [...prev.branches, { ...branch, id }],
    }));
    syncBackend(() => api.createBranch(branch));
    showToast('Branch added successfully');
  };

  const updateBranch = (id, updates) => {
    setState((prev) => ({
      ...prev,
      branches: prev.branches.map((b) => (b.id === id ? { ...b, ...updates } : b)),
    }));
    syncBackend(() => api.updateBranch(id, updates));
    showToast('Branch updated');
  };

  const deleteBranch = (id) => {
    setState((prev) => ({
      ...prev,
      branches: prev.branches.filter((b) => b.id !== id),
    }));
    syncBackend(() => api.deleteBranch(id));
    showToast('Branch deleted');
  };

  // Line CRUD
  const addLine = (line) => {
    const id = formatNextCode('LN-', state.lines, 'id', 2);
    setState((prev) => ({
      ...prev,
      lines: [...prev.lines, { ...line, id }],
    }));
    syncBackend(() => api.createLine(line));
    showToast('Line added successfully');
  };

  const updateLine = (id, updates) => {
    setState((prev) => ({
      ...prev,
      lines: prev.lines.map((l) => (l.id === id ? { ...l, ...updates } : l)),
    }));
    syncBackend(() => api.updateLine(id, updates));
    showToast('Line updated');
  };

  const deleteLine = (id) => {
    setState((prev) => ({
      ...prev,
      lines: prev.lines.filter((l) => l.id !== id),
    }));
    syncBackend(() => api.deleteLine(id));
    showToast('Line deleted');
  };

  // Line Route Point Sequence Update
  const updateLineRouteOrder = (lineId, orderedCustomerIds) => {
    setState((prev) => ({
      ...prev,
      lineRouteOrders: {
        ...(prev.lineRouteOrders || {}),
        [lineId]: orderedCustomerIds,
      },
    }));
    syncBackend(() => api.updateRouteOrder(lineId, orderedCustomerIds));
    showToast('Line route stop sequence saved');
  };

  // Line-wise Invest Entry CRUD + Real-Time Accounts Posting
  const addLineInvestment = (entry) => {
    if (isDateLocked(entry.date)) {
      showToast(`Audit period locked through ${state.settings?.auditLock?.lockedThroughDate}`, 'error');
      return false;
    }
    const id = formatNextCode('INV-', state.lineInvestments, 'id', 4);
    const amt = Number(entry.amount || 0);
    const isCash = entry.paymentMode === 'Cash';
    const line = state.lines.find((l) => l.id === entry.lineId);
    const staffMem = state.staff.find((s) => s.id === entry.staffId);

    setState((prev) => {
      const nextEntries = [...prev.accountEntries];
      const accId = formatNextCode('ACC-', nextEntries, 'id', 4);

      const flow = entry.entryType === 'Line Income' ? 'IN' : 'OUT';
      const accType =
        entry.entryType === 'Invest'
          ? 'Line Investment'
          : entry.entryType === 'Line Income'
          ? 'Income'
          : 'Expense';

      nextEntries.unshift({
        id: accId,
        date: entry.date,
        type: accType,
        voucherType: flow === 'IN' ? 'Receipt' : 'Payment',
        particulars: `${entry.entryType} - ${line?.name || entry.lineId} (${staffMem?.name || 'Agent'})${entry.remarks ? `: ${entry.remarks}` : ''}`,
        branchId: entry.branchId || line?.branchId || 'BR-01',
        cashAmount: isCash ? amt : 0,
        bankAmount: isCash ? 0 : amt,
        debitAccount:
          entry.entryType === 'Invest'
            ? 'Line Capital Allocation'
            : entry.entryType === 'Line Expense'
            ? 'Field Fuel & Conveyance'
            : isCash
            ? 'Cash in Hand'
            : 'HDFC Current Bank A/c',
        creditAccount:
          entry.entryType === 'Line Income'
            ? 'Loan Interest & Recovery Income'
            : isCash
            ? 'Cash in Hand'
            : 'HDFC Current Bank A/c',
        flow,
        refId: id,
      });

      return {
        ...prev,
        lineInvestments: [{ ...entry, id, amount: amt }, ...(prev.lineInvestments || [])],
        accountEntries: nextEntries,
      };
    });

    syncBackend(() => api.addLineInvestment(entry));
    showToast(`${entry.entryType} ${id} recorded & synced to Accounts`);
    return true;
  };

  const deleteLineInvestment = (id) => {
    const target = (state.lineInvestments || []).find((i) => i.id === id);
    if (target && isDateLocked(target.date)) {
      showToast(`Period locked through ${state.settings?.auditLock?.lockedThroughDate}`, 'error');
      return;
    }
    setState((prev) => ({
      ...prev,
      lineInvestments: (prev.lineInvestments || []).filter((i) => i.id !== id),
      accountEntries: prev.accountEntries.filter((a) => a.refId !== id),
    }));
    syncBackend(() => api.deleteLineInvestment(id));
    showToast('Line investment entry deleted');
  };

  // Customer CRUD + Blacklist Toggle + Bulk CSV Import
  const addCustomer = (customer) => {
    const prefix = state.settings?.prefixes?.customer || 'CUS-';
    const id = formatNextCode(prefix, state.customers, 'id', 4);
    const createdAt = getTodayISO();
    setState((prev) => {
      const lineId = customer.lineId || prev.lines[0]?.id || 'LN-01';
      const existingOrder = prev.lineRouteOrders?.[lineId] || [];
      return {
        ...prev,
        customers: [{ isBlacklisted: false, blacklistReason: '', ...customer, id, createdAt }, ...prev.customers],
        lineRouteOrders: {
          ...(prev.lineRouteOrders || {}),
          [lineId]: [...existingOrder, id],
        },
      };
    });
    syncBackend(() => api.createCustomer(customer));
    showToast(`Customer ${id} created`);
    return id;
  };

  const addCustomersBulk = (rows) => {
    const prefix = state.settings?.prefixes?.customer || 'CUS-';
    let added = 0;
    setState((prev) => {
      const curList = [...prev.customers];
      const nextOrders = { ...(prev.lineRouteOrders || {}) };
      rows.forEach((r) => {
        if (!r.name || !r.mobile) return;
        const id = formatNextCode(prefix, curList, 'id', 4);
        const branchId = r.branchId || prev.branches[0]?.id || 'BR-01';
        const lineId = r.lineId || prev.lines[0]?.id || 'LN-01';
        curList.unshift({
          id,
          name: r.name,
          mobile: String(r.mobile).replace(/\D/g, '').slice(0, 10),
          altMobile: r.altMobile || '',
          aadhaar: String(r.aadhaar || '999900001111').replace(/\D/g, '').slice(0, 12),
          pan: (r.pan || '').toUpperCase(),
          address: r.address || 'Imported Customer Address',
          branchId,
          lineId,
          lat: r.lat || '',
          lng: r.lng || '',
          photo: '',
          idProof: '',
          signature: '',
          guarantorName: r.guarantorName || '',
          guarantorMobile: r.guarantorMobile || '',
          guarantorRelation: r.guarantorRelation || 'Spouse',
          createdAt: getTodayISO(),
          isBlacklisted: false,
          blacklistReason: '',
        });
        nextOrders[lineId] = [...(nextOrders[lineId] || []), id];
        added += 1;
      });
      return { ...prev, customers: curList, lineRouteOrders: nextOrders };
    });
    showToast(`Imported ${added} customers`);
  };

  const updateCustomer = (id, updates) => {
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    }));
    syncBackend(() => api.updateCustomer(id, updates));
    showToast('Customer updated');
  };

  const toggleCustomerBlacklist = (customerId, isBlacklisted, reason = '') => {
    setState((prev) => ({
      ...prev,
      customers: prev.customers.map((c) =>
        c.id === customerId
          ? {
              ...c,
              isBlacklisted: Boolean(isBlacklisted),
              blacklistReason: isBlacklisted ? reason || 'Marked defaulter by management' : '',
            }
          : c
      ),
    }));
    syncBackend(() =>
      api.updateCustomer(customerId, {
        isBlacklisted: Boolean(isBlacklisted),
        blacklistReason: isBlacklisted ? reason || 'Marked defaulter by management' : '',
      })
    );
    showToast(isBlacklisted ? `Customer ${customerId} flagged Blacklisted` : `Blacklist cleared for ${customerId}`);
  };

  const deleteCustomer = (id) => {
    setState((prev) => ({
      ...prev,
      customers: prev.customers.filter((c) => c.id !== id),
    }));
    syncBackend(() => api.deleteCustomer(id));
    showToast('Customer removed');
  };

  // Internal loan disbursement executor (also used by Maker-Checker approval & Top-Up Renewal)
  const executeLoanDisbursement = (loanForm) => {
    const prefixes = state.settings?.prefixes || {};
    let prefix = prefixes.daily || 'DLY-';
    if (loanForm.loanType === LOAN_TYPES.WEEKLY) prefix = prefixes.weekly || 'WKL-';
    else if (loanForm.loanType === LOAN_TYPES.BIWEEKLY) prefix = prefixes.biweekly || 'BWK-';
    else if (loanForm.loanType === LOAN_TYPES.MONTHLY_EMI) prefix = prefixes.monthlyEmi || 'EMI-';
    else if (loanForm.loanType === LOAN_TYPES.MONTHLY_INT) prefix = prefixes.monthlyInt || 'INT-';

    let finalCustomerId = loanForm.customerId;
    let newCustomerObj = null;

    if (loanForm.customerMode === 'new' && loanForm.newCustomer) {
      const cusPrefix = prefixes.customer || 'CUS-';
      finalCustomerId = formatNextCode(cusPrefix, state.customers, 'id', 4);
      newCustomerObj = {
        isBlacklisted: false,
        blacklistReason: '',
        ...loanForm.newCustomer,
        id: finalCustomerId,
        createdAt: getTodayISO(),
      };
    }

    const existingOfType = (state.loans || []).filter((l) => l.loanType === loanForm.loanType);
    const loanId = formatNextCode(prefix, existingOfType, 'id', 4);

    const normalizedForm = {
      ...loanForm,
      penaltyRule: normalizePenaltyRule(loanForm.loanType, loanForm.penaltyRule),
    };
    const plan = generateLoanPlan(normalizedForm);
    const customer = newCustomerObj || state.customers.find((c) => c.id === finalCustomerId);
    const custName = customer ? customer.name : finalCustomerId;

    const newLoan = {
      id: loanId,
      customerId: finalCustomerId,
      branchId: loanForm.branchId || customer?.branchId || 'BR-01',
      lineId: loanForm.lineId || customer?.lineId || 'LN-01',
      staffId: loanForm.staffId || authUser?.staffId || 'STF-001',
      loanType: loanForm.loanType,
      interestRate: Number(loanForm.interestRate),
      tenure: Number(loanForm.tenure),
      interestMode: loanForm.interestMode,
      collectionWeekday: loanForm.collectionWeekday ?? 1,
      disbursementMode: loanForm.disbursementMode || 'Cash',
      disbursementDate: loanForm.startDate || getTodayISO(),
      status: 'Active',
      principalPaidDirect: 0,
      rounding: Number(loanForm.rounding || 1),
      dayBasis: loanForm.dayBasis || '30-day',
      schemeId: loanForm.schemeId || '',
      schemeName: loanForm.schemeName || '',
      referredBy: loanForm.referredBy || customer?.referredBy || '',
      nominee: loanForm.nominee || null,
      ptpLogs: [],
      kycSnapshot: loanForm.kycSnapshot || null,
      renewedFromLoanId: loanForm.renewedFromLoanId || null,
      ...plan,
    };

    const cashDisb =
      loanForm.disbursementMode === 'Cash'
        ? plan.disbursedAmount
        : loanForm.disbursementMode === 'Split'
        ? Number(loanForm.disbCashAmount || 0)
        : 0;
    const bankDisb =
      loanForm.disbursementMode === 'Bank' || loanForm.disbursementMode === 'UPI'
        ? plan.disbursedAmount
        : loanForm.disbursementMode === 'Split'
        ? Number(loanForm.disbBankAmount || 0)
        : 0;

    setState((prev) => {
      const nextEntries = [...prev.accountEntries];
      const disbAccId = formatNextCode('ACC-', nextEntries, 'id', 4);
      nextEntries.unshift({
        id: disbAccId,
        date: newLoan.disbursementDate,
        type: 'Disbursement',
        voucherType: 'Payment',
        particulars: `Loan Disbursed - ${loanId} (${custName})${loanForm.renewedFromLoanId ? ` [Renewed from ${loanForm.renewedFromLoanId}]` : ''}`,
        branchId: newLoan.branchId,
        cashAmount: cashDisb,
        bankAmount: bankDisb,
        debitAccount: 'Loan Portfolio Receivable',
        creditAccount: cashDisb > 0 && bankDisb > 0 ? 'Cash & Bank' : cashDisb > 0 ? 'Cash in Hand' : 'HDFC Current Bank A/c',
        flow: 'OUT',
        refId: loanId,
      });

      if (plan.docCharges > 0) {
        const docAccId = formatNextCode('ACC-', nextEntries, 'id', 4);
        nextEntries.unshift({
          id: docAccId,
          date: newLoan.disbursementDate,
          type: 'Income',
          voucherType: 'Receipt',
          particulars: `Document Charges - ${loanId} (${custName})`,
          branchId: newLoan.branchId,
          cashAmount: plan.docCharges,
          bankAmount: 0,
          debitAccount: 'Cash in Hand',
          creditAccount: 'Document & Processing Fee Income',
          flow: 'IN',
          refId: loanId,
        });
      }

      const nextOrders = { ...(prev.lineRouteOrders || {}) };
      if (newCustomerObj) {
        const lnId = newCustomerObj.lineId || 'LN-01';
        nextOrders[lnId] = [...(nextOrders[lnId] || []), newCustomerObj.id];
      }

      let nextCustomers = newCustomerObj ? [newCustomerObj, ...prev.customers] : prev.customers;
      if (!newCustomerObj && loanForm.kycSnapshot) {
        nextCustomers = nextCustomers.map((c) =>
          c.id === finalCustomerId
            ? {
                ...c,
                photo: loanForm.kycSnapshot.photo || c.photo,
                idProof: loanForm.kycSnapshot.idProof || c.idProof,
                signature: loanForm.kycSnapshot.signature || c.signature,
              }
            : c
        );
      }

      const nextReferrals = [...(prev.referrals || [])];
      if (loanForm.referredBy && Number(loanForm.referralCommission || 0) > 0) {
        const refId = formatNextCode('REF-', nextReferrals, 'id', 4);
        nextReferrals.unshift({
          id: refId,
          referrerName: loanForm.referredBy,
          referrerPhone: loanForm.referrerPhone || '',
          customerId: finalCustomerId,
          loanId,
          branchId: newLoan.branchId,
          loanPrincipal: Number(loanForm.principal || 0),
          commissionAmount: Number(loanForm.referralCommission),
          status: 'Pending',
          paidDate: '',
          paymentMode: '',
          date: newLoan.disbursementDate,
          notes: `Auto-linked on disbursement of ${loanId}`,
        });
      }

      return {
        ...prev,
        customers: nextCustomers,
        lineRouteOrders: nextOrders,
        loans: [newLoan, ...prev.loans],
        accountEntries: nextEntries,
        referrals: nextReferrals,
      };
    });

    return newLoan;
  };

  // Loan Creation (Maker-Checker threshold + Audit Lock + Enabled Finance Type guard)
  const createLoan = (loanForm) => {
    if (!isLoanTypeEnabled(loanForm.loanType)) {
      showToast(`${loanForm.loanType} is currently disabled in Company Profile`, 'error');
      return null;
    }
    const disbDate = loanForm.startDate || getTodayISO();
    if (isDateLocked(disbDate)) {
      showToast(`Period locked through ${state.settings?.auditLock?.lockedThroughDate}`, 'error');
      return null;
    }

    const threshold = Number(state.settings?.makerChecker?.disbursementThreshold || 50000);
    const requiresQueue =
      !loanForm.bypassMakerChecker &&
      Number(loanForm.principal || 0) > threshold &&
      authUser?.role !== 'SuperAdmin';

    if (requiresQueue) {
      const cust = state.customers.find((c) => c.id === loanForm.customerId);
      const mcId = formatNextCode('MC-', state.makerCheckerApprovals || [], 'id', 4);
      setState((prev) => ({
        ...prev,
        makerCheckerApprovals: [
          {
            id: mcId,
            actionType: 'Loan Disbursement',
            refId: 'PROPOSED',
            branchId: loanForm.branchId || cust?.branchId || 'BR-01',
            summary: `${loanForm.loanType} ${formatINR(loanForm.principal)} for ${
              loanForm.customerMode === 'new' ? loanForm.newCustomer?.name : cust?.name || loanForm.customerId
            } — exceeds ${formatINR(threshold)} limit`,
            amount: Number(loanForm.principal),
            requestedBy: authUser?.name || 'Staff',
            requestedAt: getTodayISO(),
            status: 'Pending',
            payload: loanForm,
          },
          ...(prev.makerCheckerApprovals || []),
        ],
      }));
      showToast(`Loan routed to Approvals Hub (${mcId}) — exceeds ${formatINR(threshold)}`);
      return { queued: true, approvalId: mcId };
    }

    const newLoan = executeLoanDisbursement(loanForm);
    syncBackend(() => api.createLoan(loanForm));
    showToast(`Loan ${newLoan.id} disbursed & schedule generated`);
    return newLoan;
  };

  // Top-Up / Renewal Loan Flow: Settles old loan and creates linked new loan
  const renewTopUpLoan = ({ oldLoanId, newLoanForm, adjustOutstanding = true }) => {
    const oldLoan = state.loans.find((l) => l.id === oldLoanId);
    if (!oldLoan) return null;
    const today = newLoanForm.startDate || getTodayISO();
    if (isDateLocked(today)) {
      showToast(`Audit period locked through ${state.settings?.auditLock?.lockedThroughDate}`, 'error');
      return null;
    }

    const metrics = getLoanMetrics(oldLoan, today);
    const adjustedBal = adjustOutstanding ? metrics.preClosureAmount : 0;

    // 1. Disburse the new loan linked to oldLoanId
    const newLoan = executeLoanDisbursement({
      ...newLoanForm,
      customerMode: 'existing',
      customerId: oldLoan.customerId,
      branchId: newLoanForm.branchId || oldLoan.branchId,
      lineId: newLoanForm.lineId || oldLoan.lineId,
      renewedFromLoanId: oldLoanId,
    });

    // 2. Close old loan, link renewedToLoanId, and post settlement adjustment if applicable
    setState((prev) => {
      const nextCollections = [...prev.collections];
      const nextAccEntries = [...prev.accountEntries];

      if (adjustOutstanding && adjustedBal > 0) {
        const rcpId = formatNextCode(prev.settings?.prefixes?.receipt || 'RCP-', nextCollections, 'id', 4);
        const cust = prev.customers.find((c) => c.id === oldLoan.customerId);
        nextCollections.unshift({
          id: rcpId,
          loanId: oldLoanId,
          customerId: oldLoan.customerId,
          branchId: oldLoan.branchId,
          lineId: oldLoan.lineId,
          staffId: authUser?.staffId || oldLoan.staffId,
          date: today,
          dueAmount: adjustedBal,
          paidAmount: adjustedBal,
          penaltyAmount: 0,
          paymentMode: 'Credit',
          cashAmount: 0,
          bankAmount: 0,
          remarks: `Adjusted via Top-Up Renewal into ${newLoan.id}`,
          reprintCount: 0,
        });
        const accId = formatNextCode('ACC-', nextAccEntries, 'id', 4);
        nextAccEntries.unshift({
          id: accId,
          date: today,
          type: 'Collection',
          voucherType: 'Journal',
          particulars: `Renewal Adjustment ${rcpId} - Closed ${oldLoanId} -> ${newLoan.id} (${cust?.name || oldLoan.customerId})`,
          branchId: oldLoan.branchId,
          cashAmount: 0,
          bankAmount: 0,
          journalAmount: adjustedBal,
          debitAccount: 'Loan Portfolio Receivable',
          creditAccount: 'Loan Portfolio Receivable',
          flow: 'IN',
          refId: rcpId,
        });
      }

      return {
        ...prev,
        loans: prev.loans.map((l) => {
          if (l.id !== oldLoanId) return l;
          return {
            ...l,
            schedule: (l.schedule || []).map((inst) => ({
              ...inst,
              paidAmount: inst.dueAmount,
              paidPrincipal: inst.principalDue,
              paidInterest: inst.interestDue,
              status: 'Paid',
              paidDate: inst.paidDate || today,
            })),
            status: 'Closed',
            closedDate: today,
            renewedToLoanId: newLoan.id,
          };
        }),
        collections: nextCollections,
        accountEntries: nextAccEntries,
      };
    });

    showToast(`Loan ${oldLoanId} renewed into ${newLoan.id}`);
    return newLoan;
  };

  // Bulk Loan Import from CSV
  const addLoansBulk = (rows) => {
    let imported = 0;
    rows.forEach((r) => {
      if (!r.customerId || !r.principal) return;
      executeLoanDisbursement({
        customerMode: 'existing',
        customerId: r.customerId,
        loanType: r.loanType || LOAN_TYPES.DAILY,
        principal: Number(r.principal),
        interestRate: Number(r.interestRate || 10),
        tenure: Number(r.tenure || 100),
        interestMode: r.interestMode || 'Pre-deducted',
        docCharges: Number(r.docCharges || 0),
        startDate: r.startDate || getTodayISO(),
        disbursementMode: r.disbursementMode || 'Cash',
        nominee: { name: r.nomineeName || 'Family Nominee', relation: r.nomineeRelation || 'Spouse', mobile: r.nomineeMobile || '' },
      });
      imported += 1;
    });
    showToast(`Imported ${imported} loans`);
  };

  const updateLoan = (loanId, loanForm) => {
    const existingLoan = (state.loans || []).find((l) => l.id === loanId);
    if (!existingLoan) {
      showToast(`Loan ${loanId} not found`, 'error');
      return null;
    }

    if (authUser?.role !== 'SuperAdmin' && authUser?.permissions?.LoanEntry?.edit === false) {
      showToast('Permission denied: Your role does not allow editing loan entries', 'error');
      return null;
    }

    const nextDisbDate = loanForm.startDate || existingLoan.disbursementDate || getTodayISO();
    if (
      authUser?.role !== 'SuperAdmin' &&
      (isDateLocked(existingLoan.disbursementDate) || isDateLocked(nextDisbDate))
    ) {
      showToast(`Audit period locked through ${state.settings?.auditLock?.lockedThroughDate}`, 'error');
      return null;
    }

    if (!isLoanTypeEnabled(loanForm.loanType)) {
      showToast(`${loanForm.loanType} is currently disabled in Company Profile`, 'error');
      return null;
    }

    const normalizedRule = normalizePenaltyRule(loanForm.loanType, loanForm.penaltyRule);
    const sameTerms =
      loanForm.loanType === existingLoan.loanType &&
      Number(loanForm.principal) === Number(existingLoan.principal) &&
      Number(loanForm.interestRate) === Number(existingLoan.interestRate) &&
      (loanForm.interestInputType || 'percent') === (existingLoan.interestInputType || 'percent') &&
      Number(loanForm.interestAmountDirect || 0) === Number(existingLoan.interestAmountDirect || 0) &&
      Number(loanForm.tenure) === Number(existingLoan.tenure) &&
      loanForm.interestMode === existingLoan.interestMode &&
      Number(loanForm.docCharges || 0) === Number(existingLoan.docCharges || 0) &&
      nextDisbDate === existingLoan.disbursementDate &&
      Number(loanForm.collectionWeekday ?? 1) === Number(existingLoan.collectionWeekday ?? 1) &&
      Number(loanForm.rounding || 1) === Number(existingLoan.rounding || 1) &&
      (loanForm.dayBasis || '30-day') === (existingLoan.dayBasis || '30-day');

    let finalUpdatedLoan = null;

    setState((prev) => {
      const targetCustomerId = loanForm.customerId || existingLoan.customerId;
      let nextCustomers = prev.customers || [];

      if (loanForm.editedCustomer) {
        nextCustomers = nextCustomers.map((c) =>
          c.id === targetCustomerId
            ? {
                ...c,
                ...loanForm.editedCustomer,
                photo: loanForm.kycSnapshot?.photo || loanForm.editedCustomer.photo || c.photo,
                idProof: loanForm.kycSnapshot?.idProof || loanForm.editedCustomer.idProof || c.idProof,
                signature: loanForm.kycSnapshot?.signature || loanForm.editedCustomer.signature || c.signature,
              }
            : c
        );
      } else if (loanForm.kycSnapshot) {
        nextCustomers = nextCustomers.map((c) =>
          c.id === targetCustomerId
            ? {
                ...c,
                photo: loanForm.kycSnapshot.photo || c.photo,
                idProof: loanForm.kycSnapshot.idProof || c.idProof,
                signature: loanForm.kycSnapshot.signature || c.signature,
              }
            : c
        );
      }

      const custObj = nextCustomers.find((c) => c.id === targetCustomerId);
      const custName = custObj ? custObj.name : targetCustomerId;

      const commonFields = {
        customerId: targetCustomerId,
        branchId: loanForm.branchId || existingLoan.branchId || custObj?.branchId || 'BR-01',
        lineId: loanForm.lineId || existingLoan.lineId || custObj?.lineId || 'LN-01',
        loanType: loanForm.loanType,
        interestRate: Number(loanForm.interestRate),
        interestInputType: loanForm.interestInputType || existingLoan.interestInputType || 'percent',
        interestAmountDirect: Number(loanForm.interestAmountDirect || 0),
        tenure: Number(loanForm.tenure),
        interestMode: loanForm.interestMode,
        collectionWeekday: loanForm.collectionWeekday ?? existingLoan.collectionWeekday ?? 1,
        disbursementMode: loanForm.disbursementMode || 'Cash',
        disbursementDate: nextDisbDate,
        rounding: Number(loanForm.rounding || 1),
        dayBasis: loanForm.dayBasis || '30-day',
        schemeId: loanForm.schemeId ?? existingLoan.schemeId ?? '',
        schemeName: loanForm.schemeName ?? existingLoan.schemeName ?? '',
        referredBy: loanForm.referredBy ?? '',
        nominee: loanForm.nominee || existingLoan.nominee || null,
        kycSnapshot: loanForm.kycSnapshot || existingLoan.kycSnapshot || null,
        penaltyRule: normalizedRule,
        lastEditedBy: authUser?.name || 'Staff',
        lastEditedAt: getTodayISO(),
      };

      let rebuiltLoan;
      if (sameTerms) {
        rebuiltLoan = {
          ...existingLoan,
          ...commonFields,
        };
      } else {
        const plan = generateLoanPlan({
          ...loanForm,
          startDate: nextDisbDate,
          penaltyRule: normalizedRule,
        });

        const prevSchedulePaid = (existingLoan.schedule || []).reduce(
          (sum, inst) => sum + Number(inst.paidAmount || 0),
          0
        );
        const prevSchedulePenalty = (existingLoan.schedule || []).reduce(
          (sum, inst) => sum + Number(inst.penaltyPaid || 0),
          0
        );

        const activeReceipts = [...(prev.collections || [])]
          .filter((c) => c.loanId === loanId && !c.isVoided)
          .reverse()
          .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));

        const receiptsRegularSum = activeReceipts.reduce(
          (sum, r) => sum + Math.max(0, Number(r.paidAmount || 0) - Number(r.principalReduction || 0)),
          0
        );
        const receiptsPenaltySum = activeReceipts.reduce(
          (sum, r) => sum + Number(r.penaltyAmount || 0),
          0
        );

        const baselineRegularPaid = Math.max(0, prevSchedulePaid - receiptsRegularSum);
        const baselinePenalty = Math.max(0, prevSchedulePenalty - receiptsPenaltySum);

        rebuiltLoan = {
          ...existingLoan,
          ...commonFields,
          ...plan,
          principalPaidDirect: 0,
          status: 'Active',
          closedDate: null,
        };

        if (baselineRegularPaid > 0 || baselinePenalty > 0) {
          rebuiltLoan = applyCollectionToSchedule(
            rebuiltLoan,
            baselineRegularPaid,
            baselinePenalty,
            nextDisbDate
          );
        }

        activeReceipts.forEach((rcp) => {
          const isDeferred = Boolean(rcp.deferredPrincipal || rcp.payOption === 'InterestOnly');
          const prinRed = isDeferred ? 0 : Number(rcp.principalReduction || 0);
          const regPaid = Math.max(0, Number(rcp.paidAmount || 0) - prinRed);
          rebuiltLoan = applyCollectionToSchedule(
            rebuiltLoan,
            regPaid,
            Number(rcp.penaltyAmount || 0),
            rcp.date || nextDisbDate,
            null,
            {
              deferredPrincipal: isDeferred,
              selectedInstallmentNos:
                Array.isArray(rcp.installmentIdsPaid) && rcp.installmentIdsPaid.length > 0
                  ? rcp.installmentIdsPaid
                  : null,
            }
          );
          if (rebuiltLoan.loanType === LOAN_TYPES.MONTHLY_INT && prinRed > 0 && !isDeferred) {
            rebuiltLoan = applyMonthlyInterestPartPayment(rebuiltLoan, prinRed);
          }
        });

        const totalPaidAfter =
          (rebuiltLoan.schedule || []).reduce((s, inst) => s + Number(inst.paidAmount || 0), 0) +
          Number(rebuiltLoan.principalPaidDirect || 0);
        if (existingLoan.status === 'Closed' && existingLoan.renewedToLoanId && totalPaidAfter >= rebuiltLoan.totalPayable) {
          rebuiltLoan = {
            ...rebuiltLoan,
            status: 'Closed',
            closedDate: existingLoan.closedDate || nextDisbDate,
          };
        }
      }

      finalUpdatedLoan = rebuiltLoan;

      // Sync linked accounting disbursement & doc charges entries cleanly
      const disbMode = rebuiltLoan.disbursementMode || 'Cash';
      const cashDisb =
        disbMode === 'Cash'
          ? rebuiltLoan.disbursedAmount
          : disbMode === 'Split'
          ? Number(loanForm.disbCashAmount || 0)
          : 0;
      const bankDisb =
        disbMode === 'Bank' || disbMode === 'UPI'
          ? rebuiltLoan.disbursedAmount
          : disbMode === 'Split'
          ? Number(loanForm.disbBankAmount || 0)
          : 0;

      let foundDisbAcc = false;
      let foundDocAcc = false;
      const nextEntries = [];

      (prev.accountEntries || []).forEach((entry) => {
        if (entry.refId === loanId && entry.type === 'Disbursement') {
          foundDisbAcc = true;
          nextEntries.push({
            ...entry,
            date: rebuiltLoan.disbursementDate,
            branchId: rebuiltLoan.branchId,
            particulars: `Loan Disbursed - ${loanId} (${custName})${
              rebuiltLoan.renewedFromLoanId ? ` [Renewed from ${rebuiltLoan.renewedFromLoanId}]` : ''
            }`,
            cashAmount: cashDisb,
            bankAmount: bankDisb,
            creditAccount:
              cashDisb > 0 && bankDisb > 0
                ? 'Cash & Bank'
                : cashDisb > 0
                ? 'Cash in Hand'
                : 'HDFC Current Bank A/c',
          });
        } else if (entry.refId === loanId && entry.type === 'Income') {
          if (rebuiltLoan.docCharges > 0) {
            foundDocAcc = true;
            nextEntries.push({
              ...entry,
              date: rebuiltLoan.disbursementDate,
              branchId: rebuiltLoan.branchId,
              particulars: `Document Charges - ${loanId} (${custName})`,
              cashAmount: rebuiltLoan.docCharges,
              bankAmount: 0,
            });
          }
          // If docCharges dropped to 0, omit the stale doc charge voucher
        } else {
          nextEntries.push(entry);
        }
      });

      if (!foundDisbAcc) {
        const disbAccId = formatNextCode('ACC-', nextEntries, 'id', 4);
        nextEntries.unshift({
          id: disbAccId,
          date: rebuiltLoan.disbursementDate,
          type: 'Disbursement',
          voucherType: 'Payment',
          particulars: `Loan Disbursed - ${loanId} (${custName})`,
          branchId: rebuiltLoan.branchId,
          cashAmount: cashDisb,
          bankAmount: bankDisb,
          debitAccount: 'Loan Portfolio Receivable',
          creditAccount:
            cashDisb > 0 && bankDisb > 0
              ? 'Cash & Bank'
              : cashDisb > 0
              ? 'Cash in Hand'
              : 'HDFC Current Bank A/c',
          flow: 'OUT',
          refId: loanId,
        });
      }

      if (!foundDocAcc && rebuiltLoan.docCharges > 0) {
        const docAccId = formatNextCode('ACC-', nextEntries, 'id', 4);
        nextEntries.unshift({
          id: docAccId,
          date: rebuiltLoan.disbursementDate,
          type: 'Income',
          voucherType: 'Receipt',
          particulars: `Document Charges - ${loanId} (${custName})`,
          branchId: rebuiltLoan.branchId,
          cashAmount: rebuiltLoan.docCharges,
          bankAmount: 0,
          debitAccount: 'Cash in Hand',
          creditAccount: 'Document & Processing Fee Income',
          flow: 'IN',
          refId: loanId,
        });
      }

      return {
        ...prev,
        customers: nextCustomers,
        loans: (prev.loans || []).map((l) => (l.id === loanId ? rebuiltLoan : l)),
        accountEntries: nextEntries,
      };
    });

    syncBackend(() => api.updateLoan(loanId, loanForm));
    showToast(`Loan ${loanId} updated & schedule synchronized`);
    return finalUpdatedLoan || existingLoan;
  };

  const deleteLoan = (loanId) => {
    const loan = state.loans.find((l) => l.id === loanId);
    if (authUser?.role !== 'SuperAdmin' && authUser?.permissions?.LoanEntry?.delete === false) {
      showToast('Permission denied: Your role does not allow deleting loan entries', 'error');
      return;
    }
    if (loan && isDateLocked(loan.disbursementDate) && authUser?.role !== 'SuperAdmin') {
      showToast(`Loan falls inside locked period (${state.settings?.auditLock?.lockedThroughDate})`, 'error');
      return;
    }
    setState((prev) => ({
      ...prev,
      loans: prev.loans.filter((l) => l.id !== loanId),
      collections: prev.collections.filter((c) => c.loanId !== loanId),
      accountEntries: prev.accountEntries.filter((a) => a.refId !== loanId),
    }));
    syncBackend(() => api.deleteLoan(loanId));
    showToast(`Loan ${loanId} deleted`);
  };

  // Add PTP (Promise-to-Pay) Follow-up Log on Loan
  const addLoanPTP = (loanId, { date = getTodayISO(), note, nextReminderDate }) => {
    const ptp = {
      id: `PTP-${Date.now().toString().slice(-5)}`,
      date,
      note,
      nextReminderDate: nextReminderDate || date,
      loggedBy: authUser?.name || 'Staff',
    };
    setState((prev) => ({
      ...prev,
      loans: prev.loans.map((l) =>
        l.id === loanId ? { ...l, ptpLogs: [ptp, ...(l.ptpLogs || [])] } : l
      ),
    }));
    syncBackend(() => api.addLoanPTP(loanId, { date, note, nextReminderDate }));
    showToast(`PTP follow-up logged for ${loanId}`);
    return ptp;
  };

  // Internal collection commit (shared by online recordCollection and offlineQueue sync)
  const commitCollectionNow = useCallback(
    (payload) => {
      const {
        loanId,
        date = getTodayISO(),
        dueAmount = 0,
        paidAmount = 0,
        penaltyAmount = 0,
        paymentMode = 'Cash',
        cashAmount = 0,
        bankAmount = 0,
        targetInstallmentNo = null,
        selectedInstallmentNos = [],
        selectionMode = 'FIFO',
        remarks = '',
        principalReduction = 0,
        payOption = 'Full',
        deferredPrincipal = false,
        penaltyWaived = false,
        originalPenalty = 0,
        clientTxnId = null,
        gpsLat = '',
        gpsLng = '',
        gpsCapturedAt = '',
      } = payload;

      let createdReceipt = null;

      setState((prev) => {
        if (clientTxnId && prev.collections.some((c) => c.clientTxnId === clientTxnId)) {
          return prev; // Duplicate sync guard
        }

        const rcpPrefix = prev.settings?.prefixes?.receipt || 'RCP-';
        const receiptId = formatNextCode(rcpPrefix, prev.collections, 'id', 4);
        const targetLoan = prev.loans.find((l) => l.id === loanId);
        if (!targetLoan) return prev;
        const customer = prev.customers.find((c) => c.id === targetLoan.customerId);
        const custName = customer ? customer.name : targetLoan.customerId;

        // Business Rule: Daily Collection NEVER carries late penalty
        const effectivePenalty =
          targetLoan.loanType === LOAN_TYPES.DAILY ? 0 : Math.max(0, Number(penaltyAmount || 0));
        const isDeferred =
          Boolean(deferredPrincipal || payOption === 'InterestOnly') &&
          targetLoan.loanType !== LOAN_TYPES.DAILY;

        const explicitNos =
          Array.isArray(selectedInstallmentNos) && selectedInstallmentNos.length > 0
            ? selectedInstallmentNos.map((n) => Number(n)).filter((n) => n > 0)
            : null;

        let updatedLoan = applyCollectionToSchedule(
          targetLoan,
          paidAmount,
          effectivePenalty,
          date,
          targetInstallmentNo,
          {
            deferredPrincipal: isDeferred,
            selectedInstallmentNos: explicitNos,
          }
        );

        if (targetLoan.loanType === LOAN_TYPES.MONTHLY_INT && Number(principalReduction) > 0 && !isDeferred) {
          updatedLoan = applyMonthlyInterestPartPayment(updatedLoan, principalReduction);
        }

        const prevInstMap = new Map((targetLoan.schedule || []).map((s) => [Number(s.installmentNo), s]));
        const paidInstallmentNos = (updatedLoan.schedule || [])
          .filter((s) => {
            const prevS = prevInstMap.get(Number(s.installmentNo));
            if (!prevS) return false;
            return (
              Number(s.paidAmount || 0) > Number(prevS.paidAmount || 0) ||
              Number(s.penaltyPaid || 0) > Number(prevS.penaltyPaid || 0) ||
              (!prevS.deferredPrincipal && Boolean(s.deferredPrincipal))
            );
          })
          .map((s) => Number(s.installmentNo))
          .sort((a, b) => a - b);

        const installmentIdsPaid =
          paidInstallmentNos.length > 0 ? paidInstallmentNos : explicitNos || [];
        const maxPaidNo = installmentIdsPaid.length > 0 ? Math.max(...installmentIdsPaid) : 0;
        const skippedInstallmentIds =
          maxPaidNo > 0
            ? (updatedLoan.schedule || [])
                .filter(
                  (s) =>
                    Number(s.installmentNo) < maxPaidNo &&
                    s.status !== 'Paid' &&
                    Number(s.dueAmount || 0) > Number(s.paidAmount || 0)
                )
                .map((s) => Number(s.installmentNo))
            : [];
        const isOutOfOrder = skippedInstallmentIds.length > 0;

        if (isDeferred) {
          const ptpEntry = {
            id: `PTP-${Date.now().toString().slice(-5)}`,
            date,
            note: `Interest Only (Due Deferred): Collected ${formatINR(paidAmount)}${
              effectivePenalty > 0 ? ` + Penalty ${formatINR(effectivePenalty)}` : ''
            }. Principal installment kept pending for follow-up.`,
            nextReminderDate: addDaysISO(date, 7),
            loggedBy: authUser?.name || 'Staff',
          };
          updatedLoan = {
            ...updatedLoan,
            ptpLogs: [ptpEntry, ...(updatedLoan.ptpLogs || [])],
          };
        }

        const effectivePrincipalRed = isDeferred ? 0 : Number(principalReduction || 0);
        const totalCollected = Number(paidAmount || 0) + effectivePenalty + effectivePrincipalRed;
        const effCash =
          paymentMode === 'Cash'
            ? totalCollected
            : paymentMode === 'Split'
            ? Number(cashAmount || 0)
            : 0;
        const effBank =
          paymentMode === 'Bank' || paymentMode === 'UPI'
            ? totalCollected
            : paymentMode === 'Split'
            ? Number(bankAmount || 0)
            : 0;

        createdReceipt = {
          id: receiptId,
          loanId,
          customerId: targetLoan.customerId,
          branchId: targetLoan.branchId,
          lineId: targetLoan.lineId,
          staffId: authUser?.staffId || targetLoan.staffId,
          date,
          dueAmount: Number(dueAmount || 0),
          paidAmount: Number(paidAmount || 0) + effectivePrincipalRed,
          penaltyAmount: effectivePenalty,
          originalPenalty: targetLoan.loanType === LOAN_TYPES.DAILY ? 0 : Number(originalPenalty || effectivePenalty),
          penaltyWaived: Boolean(penaltyWaived && targetLoan.loanType !== LOAN_TYPES.DAILY),
          principalReduction: effectivePrincipalRed,
          payOption: isDeferred ? 'InterestOnly' : payOption,
          deferredPrincipal: isDeferred,
          installmentIdsPaid,
          skippedInstallmentIds,
          selectionMode: isOutOfOrder ? 'Selective' : selectionMode || 'FIFO',
          isOutOfOrder,
          paymentMode,
          cashAmount: effCash,
          bankAmount: effBank,
          remarks:
            isDeferred && !String(remarks || '').trim()
              ? 'Interest Only (Due Deferred) — principal balance retained'
              : remarks,
          reprintCount: 0,
          isVoided: false,
          gpsLat: gpsLat || '',
          gpsLng: gpsLng || '',
          gpsCapturedAt: gpsCapturedAt || (gpsLat ? `${date} ${new Date().toTimeString().slice(0, 5)}` : ''),
          clientTxnId: clientTxnId || undefined,
        };

        const duesTag =
          installmentIdsPaid.length > 0 ? ` [Dues #${installmentIdsPaid.join(', #')}]` : '';

        const accId = formatNextCode('ACC-', prev.accountEntries, 'id', 4);
        const accEntry = {
          id: accId,
          date,
          type: 'Collection',
          voucherType: 'Receipt',
          particulars: `Collection Receipt ${receiptId} - ${loanId} (${custName})${duesTag}`,
          branchId: targetLoan.branchId,
          cashAmount: effCash,
          bankAmount: effBank,
          debitAccount: effCash > 0 && effBank > 0 ? 'Cash & Bank' : effCash > 0 ? 'Cash in Hand' : 'HDFC Current Bank A/c',
          creditAccount: 'Loan Interest & Recovery Income',
          flow: 'IN',
          refId: receiptId,
        };

        let nextAuditLogs = prev.activityAuditLogs || [];
        if (isOutOfOrder || (selectionMode === 'Selective' && installmentIdsPaid.length > 0)) {
          const audId = formatNextCode('AUD-', nextAuditLogs, 'id', 4);
          const audEntry = {
            id: audId,
            timestamp: new Date().toISOString(),
            date,
            staffId: authUser?.staffId || targetLoan.staffId || 'ADMIN',
            staffName: authUser?.name || 'Admin',
            action: isOutOfOrder ? 'Selective Out-of-Order Payment' : 'Selective Installment Payment',
            loanId,
            customerId: targetLoan.customerId,
            receiptId,
            installmentIdsPaid,
            skippedInstallmentIds,
            amount: totalCollected,
            note: isOutOfOrder
              ? `Paid Due(s) #${installmentIdsPaid.join(', #')} while leaving earlier Due(s) #${skippedInstallmentIds.join(', #')} unpaid.`
              : `Manually selected Due(s) #${installmentIdsPaid.join(', #')}.`,
          };
          nextAuditLogs = [audEntry, ...nextAuditLogs].slice(0, 120);
        }

        return {
          ...prev,
          loans: prev.loans.map((l) => (l.id === loanId ? updatedLoan : l)),
          collections: [createdReceipt, ...prev.collections],
          accountEntries: [accEntry, ...prev.accountEntries],
          activityAuditLogs: nextAuditLogs,
        };
      });

      return createdReceipt;
    },
    [authUser?.staffId, authUser?.name]
  );

  // Record Collection + Offline-First Queue + Selective Guard Fallback
  const recordCollection = async (payload) => {
    const colDate = payload.date || getTodayISO();
    if (isDateLocked(colDate)) {
      showToast(`Audit period locked through ${state.settings?.auditLock?.lockedThroughDate}`, 'error');
      return null;
    }

    const targetLoan = (state.loans || []).find((l) => l.id === payload.loanId);
    const selNos = Array.isArray(payload.selectedInstallmentNos)
      ? payload.selectedInstallmentNos.map((n) => Number(n)).filter((n) => n > 0)
      : [];
    const maxSel = selNos.length > 0 ? Math.max(...selNos) : 0;
    const isOutOfOrder =
      maxSel > 0 &&
      (targetLoan?.schedule || []).some(
        (s) =>
          Number(s.installmentNo) < maxSel &&
          !selNos.includes(Number(s.installmentNo)) &&
          s.status !== 'Paid' &&
          Number(s.dueAmount || 0) > Number(s.paidAmount || 0)
      );

    const mcSettings = state.settings?.makerChecker || {};
    const allowSelective = mcSettings.allowSelectiveDue !== false;
    const guardMode = mcSettings.selectiveGuardMode || 'approval_required';
    const isSupervisor = authUser?.role === 'SuperAdmin' || authUser?.role === 'Manager';

    if (selNos.length > 0 && !allowSelective && authUser?.role !== 'SuperAdmin') {
      showToast('Selective installment mode is disabled in Company Settings', 'error');
      return null;
    }

    if (isOutOfOrder && !payload.bypassSelectiveApproval) {
      if (guardMode === 'manager_only' && !isSupervisor) {
        showToast('Out-of-order due payment requires Manager or SuperAdmin permission', 'error');
        return null;
      }

      if (guardMode === 'approval_required' && !isSupervisor) {
        const mcId = formatNextCode('MC-', state.makerCheckerApprovals || [], 'id', 4);
        const totalAmt =
          Number(payload.paidAmount || 0) +
          (targetLoan?.loanType === LOAN_TYPES.DAILY ? 0 : Number(payload.penaltyAmount || 0)) +
          (payload.deferredPrincipal ? 0 : Number(payload.principalReduction || 0));
        const skippedList = (targetLoan?.schedule || [])
          .filter(
            (s) =>
              Number(s.installmentNo) < maxSel &&
              !selNos.includes(Number(s.installmentNo)) &&
              s.status !== 'Paid' &&
              Number(s.dueAmount || 0) > Number(s.paidAmount || 0)
          )
          .map((s) => `#${s.installmentNo}`);

        const mcItem = {
          id: mcId,
          actionType: 'Selective Collection',
          refId: payload.loanId,
          branchId: targetLoan?.branchId || 'BR-01',
          requestedBy: authUser?.name || 'Collector',
          requestedAt: colDate,
          amount: totalAmt,
          summary: `${payload.loanId} · Selective Dues #${selNos.join(', #')} (Skipping ${skippedList.join(', ')})`,
          status: 'Pending',
          payload: {
            ...payload,
            clientTxnId: payload.clientTxnId || `MC-${Date.now()}`,
          },
        };
        setState((prev) => ({
          ...prev,
          makerCheckerApprovals: [mcItem, ...(prev.makerCheckerApprovals || [])],
        }));
        showToast(`Selective out-of-order payment routed to Approvals Hub (${mcId})`);
        return { queued: true, approvalId: mcId };
      }
    }

    if (!isOnline || simulateOffline) {
      const queuedItem = await enqueueOfflineCollection(payload);
      await refreshOfflineQueue();
      showToast(`Offline mode: Saved ${queuedItem.clientTxnId} to IndexedDB sync queue`);
      return { queuedOffline: true, ...queuedItem };
    }

    const rcp = commitCollectionNow(payload);
    if (rcp) {
      syncBackend(() => api.recordCollection({ ...payload, clientTxnId: rcp.clientTxnId || `TXN-${rcp.id}` }));
      showToast(`Receipt ${rcp.id} recorded & synced`);
    }
    return rcp;
  };

  // Sync IndexedDB Offline Queue when online
  const syncOfflineQueue = async () => {
    if (!isOnline || simulateOffline) {
      showToast('Go online first to sync queued receipts', 'error');
      return { synced: 0 };
    }
    const items = await getOfflineQueue();
    if (items.length === 0) return { synced: 0 };
    setSyncingOffline(true);
    let synced = 0;
    try {
      for (const item of items) {
        try {
          const existsLoan = state.loans.find((l) => l.id === item.loanId);
          if (!existsLoan) {
            await markOfflineSyncError(item.clientTxnId, `Loan ${item.loanId} not found`);
            continue;
          }
          if (api.getAuthToken()) {
            await api.recordCollection(item);
          }
          commitCollectionNow(item);
          await removeOfflineQueueItem(item.clientTxnId);
          synced += 1;
        } catch (err) {
          await markOfflineSyncError(item.clientTxnId, err?.message || 'Sync failed');
        }
      }
      await refreshOfflineQueue();
      showToast(`Synced ${synced} offline collection(s) cleanly`);
    } finally {
      setSyncingOffline(false);
    }
    return { synced };
  };

  const discardOfflineItem = async (clientTxnId) => {
    await removeOfflineQueueItem(clientTxnId);
    await refreshOfflineQueue();
    showToast('Offline queued item discarded');
  };

  // Receipt Reprint Counter
  const incrementReceiptReprint = (receiptId) => {
    setState((prev) => ({
      ...prev,
      collections: prev.collections.map((c) =>
        c.id === receiptId ? { ...c, reprintCount: Number(c.reprintCount || 0) + 1 } : c
      ),
    }));
    syncBackend(() => api.incrementReprint(receiptId));
  };

  // Void / Cancel Receipt + Account Reversal + Audit Log (or Maker-Checker queue)
  const executeVoidReceipt = (receiptId, reason) => {
    let didVoid = false;
    setState((prev) => {
      const target = prev.collections.find((c) => c.id === receiptId);
      if (!target || target.isVoided) return prev;
      didVoid = true;

      const vodId = formatNextCode('VOD-', prev.voidAuditLogs || [], 'id', 4);
      const revAccId = formatNextCode('ACC-', prev.accountEntries, 'id', 4);
      const cust = prev.customers.find((c) => c.id === target.customerId);
      const totalAmt = Number(target.paidAmount || 0) + Number(target.penaltyAmount || 0);

      const reversalEntry = {
        id: revAccId,
        date: getTodayISO(),
        type: 'Reversal',
        voucherType: 'Journal',
        particulars: `VOID REVERSAL ${receiptId} (${cust?.name || target.customerId}) — ${reason}`,
        branchId: target.branchId,
        cashAmount: Number(target.cashAmount || 0),
        bankAmount: Number(target.bankAmount || 0),
        debitAccount: 'Loan Interest & Recovery Income',
        creditAccount: Number(target.cashAmount || 0) > 0 ? 'Cash in Hand' : 'HDFC Current Bank A/c',
        flow: 'OUT',
        refId: vodId,
      };

      const auditRec = {
        id: vodId,
        receiptId,
        loanId: target.loanId,
        customerId: target.customerId,
        amount: totalAmt,
        paymentMode: target.paymentMode,
        reason,
        voidedBy: authUser?.name || 'SuperAdmin',
        voidedAt: getTodayISO(),
        reversalAccId: revAccId,
      };

      return {
        ...prev,
        collections: prev.collections.map((c) =>
          c.id === receiptId
            ? {
                ...c,
                isVoided: true,
                voidReason: reason,
                voidedBy: authUser?.name || 'SuperAdmin',
                voidedAt: getTodayISO(),
              }
            : c
        ),
        accountEntries: [reversalEntry, ...prev.accountEntries],
        voidAuditLogs: [auditRec, ...(prev.voidAuditLogs || [])],
      };
    });
    return didVoid;
  };

  const voidReceipt = ({ receiptId, reason, managerPin = '', directApprove = false }) => {
    const rcp = state.collections.find((c) => c.id === receiptId);
    if (!rcp || rcp.isVoided) return { ok: false, error: 'Receipt already voided or not found' };
    if (isDateLocked(rcp.date) && authUser?.role !== 'SuperAdmin') {
      showToast(`Receipt is inside locked period (${state.settings?.auditLock?.lockedThroughDate})`, 'error');
      return { ok: false };
    }

    const expectedPin = state.settings?.makerChecker?.managerApprovalPin || '9999';
    const isAuthorized =
      authUser?.role === 'SuperAdmin' ||
      directApprove ||
      (managerPin && managerPin === expectedPin);

    if (!isAuthorized && state.settings?.makerChecker?.requireVoidApproval) {
      const mcId = formatNextCode('MC-', state.makerCheckerApprovals || [], 'id', 4);
      setState((prev) => ({
        ...prev,
        makerCheckerApprovals: [
          {
            id: mcId,
            actionType: 'Void Receipt',
            refId: receiptId,
            branchId: rcp.branchId,
            summary: `Void Receipt ${receiptId} (${formatINR(Number(rcp.paidAmount) + Number(rcp.penaltyAmount || 0))}) — ${reason}`,
            amount: Number(rcp.paidAmount || 0) + Number(rcp.penaltyAmount || 0),
            requestedBy: authUser?.name || 'Staff',
            requestedAt: getTodayISO(),
            status: 'Pending',
            payload: { receiptId, reason },
          },
          ...(prev.makerCheckerApprovals || []),
        ],
      }));
      syncBackend(() => api.voidCollection(receiptId, { reason, managerPin }));
      showToast(`Void request ${mcId} sent to Approvals Hub`);
      return { ok: true, queued: true };
    }

    executeVoidReceipt(receiptId, reason);
    syncBackend(() => api.voidCollection(receiptId, { reason, managerPin: expectedPin }));
    showToast(`Receipt ${receiptId} voided & reversal posted to Accounts`);
    return { ok: true, queued: false };
  };

  // Pre-closure Settlement (direct or via Settlement Approval)
  const recordPreClosure = ({
    loanId,
    settlementAmount,
    rebateAmount = 0,
    penaltyWaiver = 0,
    paymentMode = 'Cash',
    cashAmount = 0,
    bankAmount = 0,
    date = getTodayISO(),
    remarks = 'Pre-closure settlement',
  }) => {
    const rcpPrefix = state.settings?.prefixes?.receipt || 'RCP-';
    const receiptId = formatNextCode(rcpPrefix, state.collections, 'id', 4);
    let receiptObj = null;

    setState((prev) => {
      const targetLoan = prev.loans.find((l) => l.id === loanId);
      if (!targetLoan) return prev;
      const customer = prev.customers.find((c) => c.id === targetLoan.customerId);
      const custName = customer ? customer.name : targetLoan.customerId;
      const metrics = getLoanMetrics(targetLoan, date);

      const closedSchedule = (targetLoan.schedule || []).map((inst) => ({
        ...inst,
        paidAmount: inst.dueAmount,
        paidPrincipal: inst.principalDue,
        paidInterest: inst.interestDue,
        status: 'Paid',
        paidDate: inst.paidDate || date,
      }));

      const closedLoan = {
        ...targetLoan,
        schedule: closedSchedule,
        principalPaidDirect: targetLoan.loanType === LOAN_TYPES.MONTHLY_INT ? targetLoan.principal : targetLoan.principalPaidDirect,
        status: 'Closed',
        closedDate: date,
        preClosureRebate: Number(rebateAmount),
        penaltyWaiver: Number(penaltyWaiver),
      };

      const effCash = paymentMode === 'Cash' ? Number(settlementAmount) : paymentMode === 'Split' ? Number(cashAmount) : 0;
      const effBank = paymentMode === 'Bank' || paymentMode === 'UPI' ? Number(settlementAmount) : paymentMode === 'Split' ? Number(bankAmount) : 0;

      receiptObj = {
        id: receiptId,
        loanId,
        customerId: targetLoan.customerId,
        branchId: targetLoan.branchId,
        lineId: targetLoan.lineId,
        staffId: authUser?.staffId || targetLoan.staffId,
        date,
        dueAmount: metrics.preClosureAmount,
        paidAmount: Number(settlementAmount),
        penaltyAmount: 0,
        paymentMode,
        cashAmount: effCash,
        bankAmount: effBank,
        remarks: `${remarks}${rebateAmount > 0 ? ` (Rebate ₹${rebateAmount})` : ''}`,
        reprintCount: 0,
      };

      const accId = formatNextCode('ACC-', prev.accountEntries, 'id', 4);
      const accEntry = {
        id: accId,
        date,
        type: 'Collection',
        voucherType: 'Receipt',
        particulars: `Pre-closure ${receiptId} - ${loanId} (${custName})`,
        branchId: targetLoan.branchId,
        cashAmount: effCash,
        bankAmount: effBank,
        debitAccount: effCash > 0 && effBank > 0 ? 'Cash & Bank' : effCash > 0 ? 'Cash in Hand' : 'HDFC Current Bank A/c',
        creditAccount: 'Loan Interest & Recovery Income',
        flow: 'IN',
        refId: receiptId,
      };

      return {
        ...prev,
        loans: prev.loans.map((l) => (l.id === loanId ? closedLoan : l)),
        collections: [receiptObj, ...prev.collections],
        accountEntries: [accEntry, ...prev.accountEntries],
      };
    });

    showToast(`Loan ${loanId} pre-closed successfully`);
    return receiptObj;
  };

  // Phase-2 Tab 1: Line-wise Collection Handover Batch & Approval
  const submitLineHandoverBatch = (batch) => {
    const id = formatNextCode('LHB-', state.lineCollectionApprovals || [], 'id', 4);
    const now = new Date();
    const submittedAt = `${batch.date || getTodayISO()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const newBatch = {
      ...batch,
      id,
      status: 'Pending',
      submittedAt,
      locked: false,
    };
    setState((prev) => ({
      ...prev,
      lineCollectionApprovals: [newBatch, ...(prev.lineCollectionApprovals || [])],
    }));
    syncBackend(() => api.submitLineHandover(batch));
    showToast(`Day-End Handover ${id} submitted for Line Collection Approval`);
    return newBatch;
  };

  const approveLineCollectionBatch = (batchId, reviewNote = '') => {
    const batch = (state.lineCollectionApprovals || []).find((b) => b.id === batchId);
    if (!batch || batch.status !== 'Pending') return;

    const line = state.lines.find((l) => l.id === batch.lineId);
    const staffMem = state.staff.find((s) => s.id === batch.staffId);
    const totalExp = Number(batch.fuelExpense || 0) + Number(batch.teaExpense || 0);
    const variance = Number(batch.varianceAmount || 0);

    setState((prev) => {
      const nextEntries = [...prev.accountEntries];
      const nextLineInv = [...(prev.lineInvestments || [])];

      if (totalExp > 0) {
        const invId = formatNextCode('INV-', nextLineInv, 'id', 4);
        nextLineInv.unshift({
          id: invId,
          date: batch.date,
          branchId: batch.branchId,
          lineId: batch.lineId,
          staffId: batch.staffId,
          entryType: 'Line Expense',
          amount: totalExp,
          paymentMode: 'Cash',
          remarks: `Day-End Fuel (${formatINR(batch.fuelExpense)}) & Tea (${formatINR(batch.teaExpense)}) [${batch.id}]`,
        });
        const accId = formatNextCode('ACC-', nextEntries, 'id', 4);
        nextEntries.unshift({
          id: accId,
          date: batch.date,
          type: 'Expense',
          voucherType: 'Payment',
          particulars: `Day-End Line Expense ${batch.id} - ${line?.name || batch.lineId} (${staffMem?.name || 'Agent'})`,
          branchId: batch.branchId,
          cashAmount: totalExp,
          bankAmount: 0,
          debitAccount: 'Field Fuel & Conveyance',
          creditAccount: 'Cash in Hand',
          flow: 'OUT',
          refId: batch.id,
        });
      }

      if (variance !== 0) {
        const accVarId = formatNextCode('ACC-', nextEntries, 'id', 4);
        nextEntries.unshift({
          id: accVarId,
          date: batch.date,
          type: variance < 0 ? 'Expense' : 'Income',
          voucherType: 'Journal',
          particulars: `Handover Cash ${variance < 0 ? 'Shortage' : 'Excess'} ${batch.id} (${line?.name || batch.lineId})`,
          branchId: batch.branchId,
          cashAmount: Math.abs(variance),
          bankAmount: 0,
          debitAccount: variance < 0 ? 'Field Fuel & Conveyance' : 'Cash in Hand',
          creditAccount: variance < 0 ? 'Cash in Hand' : 'Loan Interest & Recovery Income',
          flow: variance > 0 ? 'IN' : 'OUT',
          refId: batch.id,
        });
      }

      return {
        ...prev,
        lineInvestments: nextLineInv,
        accountEntries: nextEntries,
        lineCollectionApprovals: (prev.lineCollectionApprovals || []).map((b) =>
          b.id === batchId
            ? {
                ...b,
                status: 'Approved',
                locked: true,
                reviewedBy: authUser?.name || 'SuperAdmin',
                reviewedAt: getTodayISO(),
                reviewNote: reviewNote || 'Cash drawer & UPI verified and locked',
              }
            : b
        ),
      };
    });

    syncBackend(() => api.decideApproval(batchId, { decision: 'Approved', reviewNote, category: 'line' }));
    showToast(`Line Collection Batch ${batchId} approved, locked & synced to Accounts`);
  };

  const rejectLineCollectionBatch = (batchId, reviewNote = 'Recount required') => {
    setState((prev) => ({
      ...prev,
      lineCollectionApprovals: (prev.lineCollectionApprovals || []).map((b) =>
        b.id === batchId
          ? {
              ...b,
              status: 'Rejected',
              locked: false,
              reviewedBy: authUser?.name || 'SuperAdmin',
              reviewedAt: getTodayISO(),
              reviewNote,
            }
          : b
      ),
    }));
    syncBackend(() => api.decideApproval(batchId, { decision: 'Rejected', reviewNote, category: 'line' }));
    showToast(`Line Batch ${batchId} rejected`, 'error');
  };

  // Phase-2 Tab 2: Settlement Approvals (Foreclosure & Part-Payment)
  const submitSettlementRequest = (req) => {
    const id = formatNextCode('SET-', state.settlementApprovals || [], 'id', 4);
    const entry = {
      ...req,
      id,
      requestedBy: authUser?.name || 'Staff',
      requestedDate: getTodayISO(),
      status: 'Pending',
    };
    setState((prev) => ({
      ...prev,
      settlementApprovals: [entry, ...(prev.settlementApprovals || [])],
    }));
    syncBackend(() => api.submitSettlement(req));
    showToast(`Settlement request ${id} sent to Approvals Hub`);
    return entry;
  };

  const approveSettlementRequest = (id, reviewNote = '') => {
    const req = (state.settlementApprovals || []).find((s) => s.id === id);
    if (!req || req.status !== 'Pending') return;

    if (req.settlementType === 'Foreclosure') {
      recordPreClosure({
        loanId: req.loanId,
        settlementAmount: req.netPayable,
        rebateAmount: req.rebateAmount || 0,
        penaltyWaiver: req.penaltyWaiver || 0,
        paymentMode: req.paymentMode || 'Cash',
        remarks: `Approved Settlement ${id}${reviewNote ? ` (${reviewNote})` : ''}`,
      });
    } else {
      commitCollectionNow({
        loanId: req.loanId,
        date: getTodayISO(),
        dueAmount: req.netPayable,
        paidAmount: 0,
        penaltyAmount: 0,
        principalReduction: Number(req.principalReduction || req.netPayable),
        paymentMode: req.paymentMode || 'UPI',
        remarks: `Approved Part-Payment ${id}${reviewNote ? ` (${reviewNote})` : ''}`,
      });
    }

    setState((prev) => ({
      ...prev,
      settlementApprovals: (prev.settlementApprovals || []).map((s) =>
        s.id === id
          ? {
              ...s,
              status: 'Approved',
              reviewedBy: authUser?.name || 'SuperAdmin',
              reviewedAt: getTodayISO(),
              reviewNote,
            }
          : s
      ),
    }));
    syncBackend(() => api.decideApproval(id, { decision: 'Approved', reviewNote, category: 'settlement' }));
    showToast(`Settlement ${id} approved & posted`);
  };

  const rejectSettlementRequest = (id, reviewNote = 'Declined by checker') => {
    setState((prev) => ({
      ...prev,
      settlementApprovals: (prev.settlementApprovals || []).map((s) =>
        s.id === id
          ? {
              ...s,
              status: 'Rejected',
              reviewedBy: authUser?.name || 'SuperAdmin',
              reviewedAt: getTodayISO(),
              reviewNote,
            }
          : s
      ),
    }));
    syncBackend(() => api.decideApproval(id, { decision: 'Rejected', reviewNote, category: 'settlement' }));
    showToast(`Settlement ${id} rejected`, 'error');
  };

  // Phase-2 Tab 3: Other Maker–Checker Approvals
  const approveMakerCheckerItem = (id, reviewNote = '') => {
    const item = (state.makerCheckerApprovals || []).find((m) => m.id === id);
    if (!item || item.status !== 'Pending') return;

    if (item.actionType === 'Loan Disbursement' && item.payload) {
      executeLoanDisbursement({ ...item.payload, bypassMakerChecker: true });
    } else if (item.actionType === 'Void Receipt' && item.payload) {
      executeVoidReceipt(item.payload.receiptId, item.payload.reason);
    } else if (item.actionType === 'Delete Loan' && item.refId) {
      deleteLoan(item.refId);
    } else if (item.actionType === 'Selective Collection' && item.payload) {
      commitCollectionNow({ ...item.payload, bypassSelectiveApproval: true });
    }

    setState((prev) => ({
      ...prev,
      makerCheckerApprovals: (prev.makerCheckerApprovals || []).map((m) =>
        m.id === id
          ? {
              ...m,
              status: 'Approved',
              reviewedBy: authUser?.name || 'SuperAdmin',
              reviewedAt: getTodayISO(),
              reviewNote,
            }
          : m
      ),
    }));
    syncBackend(() => api.decideApproval(id, { decision: 'Approved', reviewNote }));
    showToast(`${item.actionType} (${id}) approved & executed`);
  };

  const rejectMakerCheckerItem = (id, reviewNote = 'Rejected by Checker') => {
    setState((prev) => ({
      ...prev,
      makerCheckerApprovals: (prev.makerCheckerApprovals || []).map((m) =>
        m.id === id
          ? {
              ...m,
              status: 'Rejected',
              reviewedBy: authUser?.name || 'SuperAdmin',
              reviewedAt: getTodayISO(),
              reviewNote,
            }
          : m
      ),
    }));
    syncBackend(() => api.decideApproval(id, { decision: 'Rejected', reviewNote }));
    showToast(`Request ${id} rejected`, 'error');
  };

  // Branch Transfer (Customer or Loan)
  const transferBranch = ({ entityType, id, targetBranchId, targetLineId, reason = '' }) => {
    const today = getTodayISO();
    setState((prev) => {
      const trfId = formatNextCode('TRF-', prev.branchTransferLogs || [], 'id', 4);
      let logEntry = null;
      let nextCustomers = prev.customers;
      let nextLoans = prev.loans;
      const nextOrders = { ...(prev.lineRouteOrders || {}) };

      if (entityType === 'Customer') {
        const cust = prev.customers.find((c) => c.id === id);
        if (!cust) return prev;
        logEntry = {
          id: trfId,
          entityType: 'Customer',
          entityId: id,
          entityLabel: cust.name,
          fromBranchId: cust.branchId,
          toBranchId: targetBranchId,
          fromLineId: cust.lineId,
          toLineId: targetLineId,
          reason: reason || 'Customer branch/route transfer',
          transferredBy: authUser?.name || 'SuperAdmin',
          date: today,
        };
        nextCustomers = prev.customers.map((c) =>
          c.id === id ? { ...c, branchId: targetBranchId, lineId: targetLineId || c.lineId } : c
        );
        // Move active loans of customer too so collections stay synced
        nextLoans = prev.loans.map((l) =>
          l.customerId === id && l.status !== 'Closed'
            ? { ...l, branchId: targetBranchId, lineId: targetLineId || l.lineId }
            : l
        );
        if (cust.lineId && targetLineId && cust.lineId !== targetLineId) {
          nextOrders[cust.lineId] = (nextOrders[cust.lineId] || []).filter((cid) => cid !== id);
          nextOrders[targetLineId] = [...(nextOrders[targetLineId] || []), id];
        }
      } else {
        const loan = prev.loans.find((l) => l.id === id);
        if (!loan) return prev;
        const cust = prev.customers.find((c) => c.id === loan.customerId);
        logEntry = {
          id: trfId,
          entityType: 'Loan',
          entityId: id,
          entityLabel: `${id} (${cust?.name || loan.customerId})`,
          fromBranchId: loan.branchId,
          toBranchId: targetBranchId,
          fromLineId: loan.lineId,
          toLineId: targetLineId,
          reason: reason || 'Loan portfolio branch transfer',
          transferredBy: authUser?.name || 'SuperAdmin',
          date: today,
        };
        nextLoans = prev.loans.map((l) =>
          l.id === id ? { ...l, branchId: targetBranchId, lineId: targetLineId || l.lineId } : l
        );
      }

      return {
        ...prev,
        customers: nextCustomers,
        loans: nextLoans,
        lineRouteOrders: nextOrders,
        branchTransferLogs: logEntry ? [logEntry, ...(prev.branchTransferLogs || [])] : prev.branchTransferLogs,
      };
    });
    showToast(`${entityType} ${id} transferred to target branch cleanly`);
  };

  // Account Ledgers CRUD
  const addLedger = (ledger) => {
    const id = formatNextCode('LDG-', state.accountLedgers, 'id', 3);
    setState((prev) => ({
      ...prev,
      accountLedgers: [...(prev.accountLedgers || []), { ...ledger, id }],
    }));
    syncBackend(() => api.createLedger(ledger));
    showToast(`Ledger ${ledger.name} created`);
  };

  const updateLedger = (id, updates) => {
    setState((prev) => ({
      ...prev,
      accountLedgers: (prev.accountLedgers || []).map((l) => (l.id === id ? { ...l, ...updates } : l)),
    }));
    showToast('Ledger updated');
  };

  const deleteLedger = (id) => {
    setState((prev) => ({
      ...prev,
      accountLedgers: (prev.accountLedgers || []).filter((l) => l.id !== id),
    }));
    showToast('Ledger deleted');
  };

  // Voucher / Account Entry CRUD (with Audit Lock enforcement)
  const addAccountEntry = (entry) => {
    if (isDateLocked(entry.date)) {
      showToast(`Audit period locked through ${state.settings?.auditLock?.lockedThroughDate}`, 'error');
      return;
    }
    const id = formatNextCode('ACC-', state.accountEntries, 'id', 4);
    const flow =
      entry.flow ||
      (entry.voucherType === 'Payment' || entry.type === 'Expense' || entry.type === 'Disbursement'
        ? 'OUT'
        : 'IN');
    setState((prev) => ({
      ...prev,
      accountEntries: [{ ...entry, id, flow }, ...prev.accountEntries],
    }));
    syncBackend(() => api.createVoucher({ ...entry, flow }));
    showToast(`${entry.voucherType || entry.type} voucher ${id} posted`);
  };

  const addContraVoucher = ({ date, branchId, fromMode, amount, particulars }) => {
    if (isDateLocked(date)) {
      showToast(`Audit period locked through ${state.settings?.auditLock?.lockedThroughDate}`, 'error');
      return;
    }
    const amt = Number(amount || 0);
    if (amt <= 0) return;
    setState((prev) => {
      const nextEntries = [...prev.accountEntries];
      const outId = formatNextCode('ACC-', nextEntries, 'id', 4);
      const isCashToBank = fromMode === 'Cash to Bank';
      nextEntries.unshift({
        id: outId,
        date,
        type: 'Contra',
        voucherType: 'Contra',
        particulars: `Contra (${fromMode}): ${particulars}`,
        branchId,
        cashAmount: isCashToBank ? amt : 0,
        bankAmount: isCashToBank ? 0 : amt,
        debitAccount: isCashToBank ? 'HDFC Current Bank A/c' : 'Cash in Hand',
        creditAccount: isCashToBank ? 'Cash in Hand' : 'HDFC Current Bank A/c',
        flow: 'OUT',
      });
      const inId = formatNextCode('ACC-', nextEntries, 'id', 4);
      nextEntries.unshift({
        id: inId,
        date,
        type: 'Contra',
        voucherType: 'Contra',
        particulars: `Contra (${fromMode}): ${particulars}`,
        branchId,
        cashAmount: isCashToBank ? 0 : amt,
        bankAmount: isCashToBank ? amt : 0,
        debitAccount: isCashToBank ? 'HDFC Current Bank A/c' : 'Cash in Hand',
        creditAccount: isCashToBank ? 'Cash in Hand' : 'HDFC Current Bank A/c',
        flow: 'IN',
      });
      return { ...prev, accountEntries: nextEntries };
    });
    showToast('Contra transfer voucher posted');
  };

  const deleteAccountEntry = (id) => {
    const target = state.accountEntries.find((a) => a.id === id);
    if (target && isDateLocked(target.date)) {
      showToast(`Entry falls inside locked audit period (${state.settings?.auditLock?.lockedThroughDate})`, 'error');
      return;
    }
    setState((prev) => ({
      ...prev,
      accountEntries: prev.accountEntries.filter((a) => a.id !== id),
    }));
    showToast('Voucher entry deleted');
  };

  // Staff, Attendance, Salary
  const addStaff = (member) => {
    const id = formatNextCode('STF-', state.staff, 'id', 3);
    setState((prev) => ({
      ...prev,
      staff: [...prev.staff, { ...member, id }],
    }));
    syncBackend(() => api.createStaff(member));
    showToast(`Staff ${member.name} created with permissions`);
  };

  const updateStaff = (id, updates) => {
    setState((prev) => ({
      ...prev,
      staff: prev.staff.map((s) => (s.id === id ? { ...s, ...updates } : s)),
    }));
    syncBackend(() => api.updateStaff(id, updates));
    showToast('Staff profile & permissions updated');
  };

  const deleteStaff = (id) => {
    setState((prev) => ({
      ...prev,
      staff: prev.staff.filter((s) => s.id !== id),
    }));
    syncBackend(() => api.deleteStaff(id));
    showToast('Staff removed');
  };

  const saveAttendance = (date, staffId, status, remarks = '') => {
    setState((prev) => {
      const existing = prev.attendance.find((a) => a.date === date && a.staffId === staffId);
      if (existing) {
        return {
          ...prev,
          attendance: prev.attendance.map((a) =>
            a.date === date && a.staffId === staffId ? { ...a, status, remarks } : a
          ),
        };
      }
      const id = `ATT-${Date.now()}-${staffId}`;
      return {
        ...prev,
        attendance: [{ id, date, staffId, status, remarks }, ...prev.attendance],
      };
    });
    syncBackend(() => api.saveAttendance({ date, staffId, status, remarks }));
    showToast('Attendance updated');
  };

  const generateSalarySlip = (slip) => {
    const id = formatNextCode('SAL-', state.salarySlips, 'id', 4);
    const netPay = Number(slip.basicSalary || 0) + Number(slip.incentive || 0) - Number(slip.deductions || 0);
    const newSlip = { ...slip, id, netPay, generatedDate: getTodayISO() };
    setState((prev) => ({
      ...prev,
      salarySlips: [newSlip, ...prev.salarySlips],
    }));
    syncBackend(() => api.generateSalarySlip(slip));
    showToast(`Salary slip ${id} generated`);
    return newSlip;
  };

  // Settings & Governance
  const updateSettings = (section, data) => {
    if (section === 'enabledLoanTypes') {
      const all = Object.values(LOAN_TYPES);
      const valid = Array.isArray(data) ? data.filter((lt) => all.includes(lt)) : [];
      if (valid.length === 0) {
        showToast('At least one finance type must remain enabled', 'error');
        return;
      }
    }
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        [section]:
          typeof data === 'object' && !Array.isArray(data)
            ? { ...(prev.settings[section] || {}), ...data }
            : data,
      },
    }));
    syncBackend(() => api.updateSettings(section, data));
    showToast('Settings saved');
  };

  const setLanguage = (lang) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, language: lang },
    }));
    syncBackend(() => api.updateSettings('language', lang));
  };

  const resetDemoData = () => {
    const fresh = apiLayer.resetToDemo();
    setState(fresh);
    syncBackend(() => api.resetDemo());
    showToast('Demo dataset restored');
  };

  // Phase-3: Loan Scheme Builder CRUD
  const addLoanScheme = (scheme) => {
    const id = formatNextCode('SCH-', state.loanSchemes || [], 'id', 3);
    setState((prev) => ({
      ...prev,
      loanSchemes: [{ status: 'Active', ...scheme, id }, ...(prev.loanSchemes || [])],
    }));
    showToast(`Loan scheme ${scheme.name} saved`);
  };

  const updateLoanScheme = (id, updates) => {
    setState((prev) => ({
      ...prev,
      loanSchemes: (prev.loanSchemes || []).map((s) => (s.id === id ? { ...s, ...updates } : s)),
    }));
    showToast('Loan scheme updated');
  };

  const deleteLoanScheme = (id) => {
    setState((prev) => ({
      ...prev,
      loanSchemes: (prev.loanSchemes || []).filter((s) => s.id !== id),
    }));
    showToast('Loan scheme removed');
  };

  // Phase-3: Document Vault CRUD
  const addDocumentVaultItem = (doc) => {
    const id = formatNextCode('DOC-', state.documentVault || [], 'id', 4);
    const item = {
      ...doc,
      id,
      uploadedBy: doc.uploadedBy || authUser?.name || 'Staff',
      uploadedAt: doc.uploadedAt || getTodayISO(),
    };
    setState((prev) => ({
      ...prev,
      documentVault: [item, ...(prev.documentVault || [])],
    }));
    showToast(`Document ${id} saved to Vault`);
    return item;
  };

  const deleteDocumentVaultItem = (id) => {
    setState((prev) => ({
      ...prev,
      documentVault: (prev.documentVault || []).filter((d) => d.id !== id),
    }));
    showToast('Document removed from Vault');
  };

  // Phase-3: Referral & Commission Tracker
  const addReferralEntry = (ref) => {
    const id = formatNextCode('REF-', state.referrals || [], 'id', 4);
    const entry = {
      status: 'Pending',
      paidDate: '',
      paymentMode: '',
      date: getTodayISO(),
      ...ref,
      id,
      commissionAmount: Number(ref.commissionAmount || 0),
    };
    setState((prev) => ({
      ...prev,
      referrals: [entry, ...(prev.referrals || [])],
    }));
    showToast(`Referral ${id} recorded`);
  };

  const payReferralCommission = (referralId, paymentMode = 'Cash') => {
    const target = (state.referrals || []).find((r) => r.id === referralId);
    if (!target || target.status === 'Paid') return;
    const today = getTodayISO();
    if (isDateLocked(today)) {
      showToast(`Audit period locked through ${state.settings?.auditLock?.lockedThroughDate}`, 'error');
      return;
    }
    const amt = Number(target.commissionAmount || 0);
    const isCash = paymentMode === 'Cash';
    setState((prev) => {
      const accId = formatNextCode('ACC-', prev.accountEntries || [], 'id', 4);
      const voucher = {
        id: accId,
        date: today,
        type: 'Expense',
        voucherType: 'Payment',
        particulars: `Referral Commission Paid (${target.id}) - ${target.referrerName} for ${target.loanId || target.customerId}`,
        branchId: target.branchId || 'BR-01',
        cashAmount: isCash ? amt : 0,
        bankAmount: isCash ? 0 : amt,
        debitAccount: 'Staff Salary & Incentives',
        creditAccount: isCash ? 'Cash in Hand' : 'HDFC Current Bank A/c',
        flow: 'OUT',
        refId: target.id,
      };
      return {
        ...prev,
        referrals: (prev.referrals || []).map((r) =>
          r.id === referralId ? { ...r, status: 'Paid', paidDate: today, paymentMode } : r
        ),
        accountEntries: [voucher, ...(prev.accountEntries || [])],
      };
    });
    showToast(`Referral payout ${referralId} marked Paid & posted to Accounts`);
  };

  const deleteReferralEntry = (id) => {
    setState((prev) => ({
      ...prev,
      referrals: (prev.referrals || []).filter((r) => r.id !== id),
    }));
    showToast('Referral record removed');
  };

  // Phase-3: Authorized Devices & Lock Governance
  const registerCurrentDevice = (customLabel = '') => {
    const dev = getClientDeviceSummary();
    const todayStr = getTodayISO();
    const nowHHMM = new Date().toTimeString().slice(0, 5);
    setState((prev) => {
      const list = prev.authorizedDevices || [];
      const exists = list.find((d) => d.fingerprint === dev.fingerprint);
      if (exists) {
        return {
          ...prev,
          authorizedDevices: list.map((d) =>
            d.fingerprint === dev.fingerprint
              ? {
                  ...d,
                  label: customLabel || d.label,
                  status: 'Approved',
                  lastSeenAt: `${todayStr} ${nowHHMM}`,
                }
              : d
          ),
        };
      }
      const id = formatNextCode('DEV-', list, 'id', 4);
      return {
        ...prev,
        authorizedDevices: [
          {
            id,
            fingerprint: dev.fingerprint,
            label: customLabel || dev.label,
            platform: dev.platform,
            browser: dev.browser,
            staffId: authUser?.staffId || 'STF-001',
            staffName: authUser?.name || 'Administrator',
            branchId: authUser?.branchId || 'BR-01',
            status: 'Approved',
            registeredAt: todayStr,
            lastSeenAt: `${todayStr} ${nowHHMM}`,
          },
          ...list,
        ],
      };
    });
    showToast(`Device ${dev.fingerprint} authorized`);
  };

  const approveDevice = (deviceId) => {
    setState((prev) => ({
      ...prev,
      authorizedDevices: (prev.authorizedDevices || []).map((d) =>
        d.id === deviceId ? { ...d, status: 'Approved' } : d
      ),
    }));
    showToast('Device approved for Vasool360 access');
  };

  const revokeDevice = (deviceId) => {
    setState((prev) => ({
      ...prev,
      authorizedDevices: (prev.authorizedDevices || []).map((d) =>
        d.id === deviceId ? { ...d, status: 'Revoked' } : d
      ),
    }));
    showToast('Device access revoked');
  };

  const deleteDevice = (deviceId) => {
    setState((prev) => ({
      ...prev,
      authorizedDevices: (prev.authorizedDevices || []).filter((d) => d.id !== deviceId),
    }));
    showToast('Device removed');
  };

  // Phase-3: JSON Backup Restore
  const restoreBackupState = (parsedBackup) => {
    if (!parsedBackup || typeof parsedBackup !== 'object') {
      showToast('Invalid backup JSON structure', 'error');
      return false;
    }
    const requiredArrays = ['branches', 'lines', 'customers', 'loans'];
    const valid = requiredArrays.every((k) => Array.isArray(parsedBackup[k]));
    if (!valid) {
      showToast('Backup file missing core Vasool360 tables (branches/lines/customers/loans)', 'error');
      return false;
    }
    const fallback = buildInitialSeedData();
    const allLoanTypes = Object.values(LOAN_TYPES);
    const restoredEnabled = parsedBackup.settings?.enabledLoanTypes;
    const enabledTypes =
      Array.isArray(restoredEnabled) && restoredEnabled.filter((lt) => allLoanTypes.includes(lt)).length > 0
        ? restoredEnabled.filter((lt) => allLoanTypes.includes(lt))
        : allLoanTypes;
    const merged = {
      ...fallback,
      ...parsedBackup,
      loans: (parsedBackup.loans || []).map((l) => ({
        ...l,
        penaltyRule: normalizePenaltyRule(l.loanType, l.penaltyRule),
      })),
      activityAuditLogs: parsedBackup.activityAuditLogs || fallback.activityAuditLogs || [],
      settings: {
        ...fallback.settings,
        ...(parsedBackup.settings || {}),
        enabledLoanTypes: enabledTypes,
        makerChecker: { ...fallback.settings.makerChecker, ...(parsedBackup.settings?.makerChecker || {}) },
        auditLock: { ...fallback.settings.auditLock, ...(parsedBackup.settings?.auditLock || {}) },
        deviceSecurity: { ...fallback.settings.deviceSecurity, ...(parsedBackup.settings?.deviceSecurity || {}) },
      },
    };
    setState(merged);
    apiLayer.saveState(merged);
    showToast('Backup restored successfully across all modules');
    return true;
  };

  const effectiveOnline = isOnline && !simulateOffline;

  const value = {
    state,
    authUser,
    toast,
    navFilter,
    applyNavFilter,
    clearNavFilter,
    t,
    enabledLoanTypes,
    isLoanTypeEnabled,
    financialTotals,
    pendingApprovalCounts,
    isDateLocked,
    isOnline: effectiveOnline,
    simulateOffline,
    setSimulateOffline,
    offlineQueue,
    syncingOffline,
    syncOfflineQueue,
    discardOfflineItem,
    login,
    logout,
    addBranch,
    updateBranch,
    deleteBranch,
    addLine,
    updateLine,
    deleteLine,
    updateLineRouteOrder,
    addLineInvestment,
    deleteLineInvestment,
    addCustomer,
    addCustomersBulk,
    updateCustomer,
    toggleCustomerBlacklist,
    deleteCustomer,
    createLoan,
    updateLoan,
    renewTopUpLoan,
    addLoansBulk,
    deleteLoan,
    addLoanPTP,
    recordCollection,
    incrementReceiptReprint,
    voidReceipt,
    recordPreClosure,
    submitLineHandoverBatch,
    approveLineCollectionBatch,
    rejectLineCollectionBatch,
    submitSettlementRequest,
    approveSettlementRequest,
    rejectSettlementRequest,
    approveMakerCheckerItem,
    rejectMakerCheckerItem,
    transferBranch,
    addLedger,
    updateLedger,
    deleteLedger,
    addAccountEntry,
    addContraVoucher,
    deleteAccountEntry,
    addStaff,
    updateStaff,
    deleteStaff,
    saveAttendance,
    generateSalarySlip,
    updateSettings,
    setLanguage,
    resetDemoData,
    addLoanScheme,
    updateLoanScheme,
    deleteLoanScheme,
    addDocumentVaultItem,
    deleteDocumentVaultItem,
    addReferralEntry,
    payReferralCommission,
    deleteReferralEntry,
    registerCurrentDevice,
    approveDevice,
    revokeDevice,
    deleteDevice,
    restoreBackupState,
    showToast,
  };

  const authContextValue = useMemo(
    () => ({
      authUser,
      login,
      logout,
      apiTokenActive: Boolean(api.getAuthToken()),
    }),
    [authUser, logout]
  );

  const languageContextValue = useMemo(
    () => ({
      language: state.settings?.language || 'en',
      setLanguage,
      t,
    }),
    [state.settings?.language, t]
  );

  const appStateContextValue = useMemo(
    () => ({
      state,
      navFilter,
      applyNavFilter,
      clearNavFilter,
      enabledLoanTypes,
      isLoanTypeEnabled,
      financialTotals,
      pendingApprovalCounts,
      isDateLocked,
      isOnline: effectiveOnline,
      offlineQueue,
      syncingOffline,
    }),
    [
      state,
      navFilter,
      applyNavFilter,
      clearNavFilter,
      enabledLoanTypes,
      isLoanTypeEnabled,
      financialTotals,
      pendingApprovalCounts,
      isDateLocked,
      effectiveOnline,
      offlineQueue,
      syncingOffline,
    ]
  );

  return (
    <AuthProvider value={authContextValue}>
      <LanguageProvider value={languageContextValue}>
        <AppStateProvider value={appStateContextValue}>
          <AppContext.Provider value={value}>{children}</AppContext.Provider>
        </AppStateProvider>
      </LanguageProvider>
    </AuthProvider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
