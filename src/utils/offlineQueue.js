// Offline-First Collection Sync Queue using native IndexedDB (with localStorage fallback)
const DB_NAME = 'vasool360_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'collection_queue';
const FALLBACK_KEY = 'vasool360_offline_queue_fallback';

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'clientTxnId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

function readFallback() {
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeFallback(items) {
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(items));
  } catch {
    // ignore quota errors
  }
}

export async function getOfflineQueue() {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? req.result : [];
        list.sort((a, b) => (b.queuedAt || 0) - (a.queuedAt || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return readFallback();
  }
}

export async function enqueueOfflineCollection(payload) {
  const clientTxnId =
    payload.clientTxnId ||
    `OFF-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

  const item = {
    ...payload,
    clientTxnId,
    queuedAt: payload.queuedAt || Date.now(),
    attempts: payload.attempts || 0,
    lastError: '',
  };

  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(item);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
    return item;
  } catch {
    const cur = readFallback().filter((x) => x.clientTxnId !== clientTxnId);
    cur.unshift(item);
    writeFallback(cur);
    return item;
  }
}

export async function removeOfflineQueueItem(clientTxnId) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(clientTxnId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    const next = readFallback().filter((x) => x.clientTxnId !== clientTxnId);
    writeFallback(next);
  }
}

export async function markOfflineSyncError(clientTxnId, errorMessage) {
  const list = await getOfflineQueue();
  const target = list.find((i) => i.clientTxnId === clientTxnId);
  if (!target) return;
  const updated = {
    ...target,
    attempts: (target.attempts || 0) + 1,
    lastError: String(errorMessage || 'Sync conflict'),
  };
  await enqueueOfflineCollection(updated);
}

export async function clearOfflineQueue() {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    writeFallback([]);
  }
}
