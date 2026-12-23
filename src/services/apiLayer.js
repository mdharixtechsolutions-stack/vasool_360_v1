// Clean localStorage + IndexedDB Persistence Layer structured for seamless Express + MySQL swap
import { buildInitialSeedData } from '../utils/seedData.js';
import { LOAN_TYPES, normalizePenaltyRule } from '../utils/loanCalculator.js';

const STORAGE_KEY = 'vasool360_state_v4';
const AUTH_KEY = 'vasool360_auth_v3';
const LEGACY_STORAGE_KEYS = [
  'vasool360_state',
  'vasool360_state_v1',
  'vasool360_state_v2',
  'vasool360_state_v3',
  'vasool360_auth',
  'vasool360_auth_v1',
  'vasool360_auth_v2',
];

const ACTIVE_STORAGE_KEYS = new Set([
  STORAGE_KEY,
  AUTH_KEY,
  'vasool360_device_id',
  'vasool360_offline_queue_fallback',
]);

const IDB_NAME = 'vasool360_state_db';
const IDB_VERSION = 1;
const IDB_STORE = 'snapshots';
const IDB_KEY = 'latest';

const ALL_LOAN_TYPES = Object.values(LOAN_TYPES);
const INLINE_BLOB_LIMIT = 16000;
const SOFT_LOCALSTORAGE_LIMIT = 1800000;

let quotaWarnedOnce = false;

function purgeLegacyStorageKeys() {
  if (typeof localStorage === 'undefined') return;
  try {
    for (const key of LEGACY_STORAGE_KEYS) {
      localStorage.removeItem(key);
    }
    const toRemove = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith('vasool360_') && !ACTIVE_STORAGE_KEYS.has(k)) {
        toRemove.push(k);
      }
    }
    for (const k of toRemove) {
      localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage access errors
  }
}

function openStateDB() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    } catch (err) {
      reject(err);
    }
  });
}

async function saveStateToIDB(state) {
  try {
    const db = await openStateDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.put({ savedAt: Date.now(), state }, IDB_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // IndexedDB unavailable in restricted environments
  }
}

async function loadStateFromIDB() {
  try {
    const db = await openStateDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => resolve(req.result?.state || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function clearStateInIDB() {
  try {
    const db = await openStateDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      const req = store.delete(IDB_KEY);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore
  }
}

function isOversizedBlob(val) {
  return typeof val === 'string' && (val.length > INLINE_BLOB_LIMIT || (val.startsWith('data:') && val.length > 4000));
}

/**
 * Strips heavy inline base64 images/PDFs and trims verbose audit history
 * so the structured core state always fits comfortably inside localStorage quota.
 */
function compactStateForLocalStorage(state, aggressive = false) {
  if (!state || typeof state !== 'object') return state;
  const limit = aggressive ? 1024 : INLINE_BLOB_LIMIT;
  const stripIfHeavy = (val) => {
    if (typeof val !== 'string') return val;
    if (val.length > limit || (val.startsWith('data:') && val.length > (aggressive ? 512 : 4000))) {
      return '';
    }
    return val;
  };

  return {
    ...state,
    customers: Array.isArray(state.customers)
      ? state.customers.map((c) => ({
          ...c,
          photo: stripIfHeavy(c.photo),
          idProof: stripIfHeavy(c.idProof),
          signature: stripIfHeavy(c.signature),
        }))
      : state.customers,
    loans: Array.isArray(state.loans)
      ? state.loans.map((l) =>
          l.kycSnapshot
            ? {
                ...l,
                kycSnapshot: {
                  ...l.kycSnapshot,
                  photo: stripIfHeavy(l.kycSnapshot.photo),
                  idProof: stripIfHeavy(l.kycSnapshot.idProof),
                  signature: stripIfHeavy(l.kycSnapshot.signature),
                },
              }
            : l
        )
      : state.loans,
    documentVault: Array.isArray(state.documentVault)
      ? state.documentVault.map((d) => ({
          ...d,
          dataUrl: stripIfHeavy(d.dataUrl),
        }))
      : state.documentVault,
    loginAuditLogs: Array.isArray(state.loginAuditLogs)
      ? state.loginAuditLogs.slice(0, aggressive ? 30 : 100)
      : state.loginAuditLogs,
    voidAuditLogs: Array.isArray(state.voidAuditLogs)
      ? state.voidAuditLogs.slice(0, aggressive ? 50 : 150)
      : state.voidAuditLogs,
    activityAuditLogs: Array.isArray(state.activityAuditLogs)
      ? state.activityAuditLogs.slice(0, aggressive ? 40 : 120)
      : state.activityAuditLogs,
    settings: state.settings
      ? {
          ...state.settings,
          company: state.settings.company
            ? {
                ...state.settings.company,
                logo: stripIfHeavy(state.settings.company.logo),
              }
            : state.settings.company,
        }
      : state.settings,
  };
}

function hydrateWithSchemaDefaults(parsed) {
  const fallback = buildInitialSeedData();
  const rawEnabled = parsed?.settings?.enabledLoanTypes;
  const enabledLoanTypes =
    Array.isArray(rawEnabled) && rawEnabled.filter((t) => ALL_LOAN_TYPES.includes(t)).length > 0
      ? rawEnabled.filter((t) => ALL_LOAN_TYPES.includes(t))
      : ALL_LOAN_TYPES;

  const normalizedLoans = Array.isArray(parsed.loans)
    ? parsed.loans.map((l) => ({
        ...l,
        penaltyRule: normalizePenaltyRule(l.loanType, l.penaltyRule),
      }))
    : fallback.loans;

  return {
    ...fallback,
    ...parsed,
    loans: normalizedLoans,
    lineInvestments: parsed.lineInvestments || fallback.lineInvestments,
    lineRouteOrders: parsed.lineRouteOrders || fallback.lineRouteOrders,
    accountLedgers: parsed.accountLedgers || fallback.accountLedgers,
    roleTimeWindows: parsed.roleTimeWindows || fallback.roleTimeWindows,
    lineCollectionApprovals: parsed.lineCollectionApprovals || fallback.lineCollectionApprovals,
    settlementApprovals: parsed.settlementApprovals || fallback.settlementApprovals,
    makerCheckerApprovals: parsed.makerCheckerApprovals || fallback.makerCheckerApprovals,
    voidAuditLogs: parsed.voidAuditLogs || fallback.voidAuditLogs,
    activityAuditLogs: parsed.activityAuditLogs || fallback.activityAuditLogs || [],
    branchTransferLogs: parsed.branchTransferLogs || fallback.branchTransferLogs,
    loanSchemes: parsed.loanSchemes || fallback.loanSchemes,
    authorizedDevices: parsed.authorizedDevices || fallback.authorizedDevices,
    loginAuditLogs: parsed.loginAuditLogs || fallback.loginAuditLogs,
    documentVault: parsed.documentVault || fallback.documentVault,
    referrals: parsed.referrals || fallback.referrals,
    settings: {
      ...fallback.settings,
      ...(parsed.settings || {}),
      enabledLoanTypes,
      makerChecker: {
        ...fallback.settings.makerChecker,
        ...(parsed.settings?.makerChecker || {}),
      },
      auditLock: {
        ...fallback.settings.auditLock,
        ...(parsed.settings?.auditLock || {}),
      },
      deviceSecurity: {
        ...fallback.settings.deviceSecurity,
        ...(parsed.settings?.deviceSecurity || {}),
      },
    },
  };
}

function writeLocalStorageSafe(state) {
  if (typeof localStorage === 'undefined') return false;
  purgeLegacyStorageKeys();

  let json = '';
  try {
    json = JSON.stringify(state);
  } catch {
    return false;
  }

  // Proactive compaction before exceeding localStorage budget
  if (json.length <= SOFT_LOCALSTORAGE_LIMIT) {
    try {
      localStorage.setItem(STORAGE_KEY, json);
      return true;
    } catch {
      // Fall through to compact fallback on QuotaExceededError
    }
  }

  try {
    const compact = compactStateForLocalStorage(state, false);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    return true;
  } catch {
    try {
      const aggressive = compactStateForLocalStorage(state, true);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(aggressive));
      return true;
    } catch (err) {
      if (!quotaWarnedOnce) {
        quotaWarnedOnce = true;
        console.warn('localStorage quota constrained; full workspace state saved to IndexedDB.', err?.name || err);
      }
      return false;
    }
  }
}

/**
 * Hydrates persisted state safely with schema defaults, penalty-rule normalization,
 * and automatic IndexedDB fallback for large media/KYC uploads.
 */
export const apiLayer = {
  loadState() {
    purgeLegacyStorageKeys();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = buildInitialSeedData();
        writeLocalStorageSafe(seed);
        return seed;
      }
      const parsed = JSON.parse(raw);
      const hydrated = hydrateWithSchemaDefaults(parsed);
      // If stored JSON was previously bloated, proactively compact localStorage & cache full state in IDB
      if (raw.length > SOFT_LOCALSTORAGE_LIMIT) {
        saveStateToIDB(hydrated);
        writeLocalStorageSafe(hydrated);
      }
      return hydrated;
    } catch {
      return buildInitialSeedData();
    }
  },

  saveState(state) {
    // Always store full unstripped state (including high-res KYC/vault files) in IndexedDB
    saveStateToIDB(state);
    // Persist compact/full JSON to localStorage with automatic quota protection
    writeLocalStorageSafe(state);
  },

  /**
   * Restores any heavy media fields (photos, ID proofs, signatures, logos, vault dataUrls)
   * that were compacted out of localStorage due to size limits, or full IDB snapshot
   * if localStorage had zero available quota.
   */
  async hydrateOffloadedMedia(currentState) {
    const idbState = await loadStateFromIDB();
    if (!idbState || typeof idbState !== 'object') return null;

    let hasLocal = false;
    try {
      hasLocal = Boolean(localStorage.getItem(STORAGE_KEY));
    } catch {
      hasLocal = false;
    }
    if (!hasLocal) {
      return hydrateWithSchemaDefaults(idbState);
    }

    let changed = false;
    const idbCustMap = new Map((idbState.customers || []).map((c) => [c.id, c]));
    const idbLoanMap = new Map((idbState.loans || []).map((l) => [l.id, l]));
    const idbDocMap = new Map((idbState.documentVault || []).map((d) => [d.id, d]));

    const nextCustomers = (currentState.customers || []).map((c) => {
      const src = idbCustMap.get(c.id);
      if (!src) return c;
      const photo = !c.photo && isOversizedBlob(src.photo) ? src.photo : c.photo;
      const idProof = !c.idProof && isOversizedBlob(src.idProof) ? src.idProof : c.idProof;
      const signature = !c.signature && isOversizedBlob(src.signature) ? src.signature : c.signature;
      if (photo !== c.photo || idProof !== c.idProof || signature !== c.signature) {
        changed = true;
        return { ...c, photo, idProof, signature };
      }
      return c;
    });

    const nextLoans = (currentState.loans || []).map((l) => {
      const src = idbLoanMap.get(l.id);
      if (!src?.kycSnapshot || !l.kycSnapshot) return l;
      const cur = l.kycSnapshot;
      const prev = src.kycSnapshot;
      const photo = !cur.photo && isOversizedBlob(prev.photo) ? prev.photo : cur.photo;
      const idProof = !cur.idProof && isOversizedBlob(prev.idProof) ? prev.idProof : cur.idProof;
      const signature = !cur.signature && isOversizedBlob(prev.signature) ? prev.signature : cur.signature;
      if (photo !== cur.photo || idProof !== cur.idProof || signature !== cur.signature) {
        changed = true;
        return { ...l, kycSnapshot: { ...cur, photo, idProof, signature } };
      }
      return l;
    });

    const nextVault = (currentState.documentVault || []).map((d) => {
      const src = idbDocMap.get(d.id);
      if (src && !d.dataUrl && isOversizedBlob(src.dataUrl)) {
        changed = true;
        return { ...d, dataUrl: src.dataUrl };
      }
      return d;
    });

    let nextSettings = currentState.settings;
    const idbLogo = idbState.settings?.company?.logo;
    if (currentState.settings?.company && !currentState.settings.company.logo && isOversizedBlob(idbLogo)) {
      changed = true;
      nextSettings = {
        ...currentState.settings,
        company: {
          ...currentState.settings.company,
          logo: idbLogo,
        },
      };
    }

    if (!changed) return null;
    return {
      ...currentState,
      customers: nextCustomers,
      loans: nextLoans,
      documentVault: nextVault,
      settings: nextSettings,
    };
  },

  resetToDemo() {
    const seed = buildInitialSeedData();
    clearStateInIDB();
    writeLocalStorageSafe(seed);
    return seed;
  },

  loadAuth() {
    try {
      const raw = localStorage.getItem(AUTH_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  saveAuth(user) {
    try {
      if (user) {
        localStorage.setItem(AUTH_KEY, JSON.stringify(user));
      } else {
        localStorage.removeItem(AUTH_KEY);
      }
    } catch (err) {
      console.warn('Failed to save auth session:', err?.name || err);
    }
  },
};
