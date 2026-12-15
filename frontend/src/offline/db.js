// ============================================================================
// src/offline/db.js — IndexedDB v2
// - openDB mémorisé (perf)
// - queue générique (sale, payment, customer, cash_session)
// - champs sync : status, retry_count, last_error, idempotency_key
// - indexes shop_id + status
// ============================================================================

const DB_NAME = "powerstock_offline";
const DB_VERSION = 2;
const STORE_CACHE = "cache";
const STORE_QUEUE = "sales_queue"; // nom conservé pour compat

let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains(STORE_CACHE)) {
        db.createObjectStore(STORE_CACHE, { keyPath: "key" });
      }

      let queueStore;
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        queueStore = db.createObjectStore(STORE_QUEUE, { keyPath: "local_id" });
      } else {
        queueStore = event.target.transaction.objectStore(STORE_QUEUE);
      }
      if (!queueStore.indexNames.contains("shop_id")) {
        queueStore.createIndex("shop_id", "shop_id", { unique: false });
      }
      if (!queueStore.indexNames.contains("status")) {
        queueStore.createIndex("status", "status", { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error);
    };
  });
  return dbPromise;
}

// ---------- Cache ----------

export async function cacheSet(key, data) {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, "readwrite");
      tx.objectStore(STORE_CACHE).put({ key, data, updated_at: new Date().toISOString() });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    return false;
  }
}

export async function cacheGet(key) {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, "readonly");
      const req = tx.objectStore(STORE_CACHE).get(key);
      req.onsuccess = () => {
        if (req.result) {
          resolve(req.result.data); // peut être null, [], {}, 0, ""
        } else {
          resolve(undefined); // clé absente du cache
        }
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return undefined;
  }
}

// ---------- Queue ----------

export function generateLocalId() {
  return `local_${
    crypto.randomUUID
      ? crypto.randomUUID()
      : Date.now() + "_" + Math.random().toString(36).slice(2)
  }`;
}

function notifyQueueChanged() {
  window.dispatchEvent(new CustomEvent("offline:queue-updated"));
}

export async function queueAddMutation(mutation) {
  const local_id = mutation.local_id || generateLocalId();
  const type = mutation.type || "sale";
  const entry = {
    local_id,
    type,
    shop_id: mutation.shop_id,
    payload: mutation.payload || {},
    status: "pending",
    retry_count: 0,
    last_error: null,
    idempotency_key: mutation.idempotency_key || `${type}:${local_id}`,
    created_at: mutation.created_at || new Date().toISOString(),
    ...mutation,
  };

  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, "readwrite");
    tx.objectStore(STORE_QUEUE).put(entry);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
  notifyQueueChanged();
  return entry;
}

export async function queueUpdateMutation(localId, patch) {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, "readwrite");
    const store = tx.objectStore(STORE_QUEUE);
    const req = store.get(localId);
    req.onsuccess = () => {
      if (!req.result) return reject(new Error("Mutation introuvable"));
      store.put({ ...req.result, ...patch });
    };
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
  notifyQueueChanged();
}

export async function queueRemoveMutation(localId) {
  const db = await openDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, "readwrite");
    tx.objectStore(STORE_QUEUE).delete(localId);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
  notifyQueueChanged();
}

export async function queueGetAll(shopId = null, status = null) {
  try {
    const db = await openDB();
    const all = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, "readonly");
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
    return all
      .filter((m) => (!shopId || m.shop_id === shopId) && (!status || m.status === status))
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  } catch {
    return [];
  }
}

export async function getPendingCount(shopId = null) {
  const all = await queueGetAll(shopId, "pending");
  return all.length;
}

// ---------- Quota / Logout ----------

export async function checkStorageQuota() {
  if (!navigator.storage?.estimate) return null;
  const est = await navigator.storage.estimate();
  return {
    usage: est.usage,
    quota: est.quota,
    percent: est.quota ? Math.round((est.usage / est.quota) * 100) : 0,
  };
}

export async function clearAllLocalData() {
  // Utilisé au logout : vide cache + queue + supprime la base
  try {
    if (dbPromise) {
      const db = await dbPromise;
      db.close();
      dbPromise = null;
    }
  } catch {}
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve(true);
    req.onerror = () => resolve(false);
    req.onblocked = () => resolve(false);
  });
}