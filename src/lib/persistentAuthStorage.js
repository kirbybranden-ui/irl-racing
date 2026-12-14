/**
 * Persistent storage adapter for Supabase Auth.
 *
 * Supabase uses its normal refresh-token rotation and expiration rules; this
 * adapter only makes its *existing* storage survive localStorage failures.
 * Never use it to bypass Supabase's revocation/refresh checks.
 */
const DATABASE_NAME = "brl-device-auth-v1";
const STORE_NAME = "auth";
let dbPromise;

function openDatabase() {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        const request = indexedDB.open(DATABASE_NAME, 1);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
        };
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => db.close();
          db.onclose = () => { dbPromise = undefined; };
          resolve(db);
        };
        request.onerror = () => resolve(null);
        request.onblocked = () => resolve(null);
      } catch { resolve(null); }
    });
  }
  return dbPromise;
}

async function readBackup(key) {
  const db = await openDatabase();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const request = tx.objectStore(STORE_NAME).get(key);
      request.onsuccess = () => resolve(typeof request.result === "string" ? request.result : null);
      request.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch { resolve(null); }
  });
}

async function writeBackup(key, value) {
  const db = await openDatabase();
  if (!db) return;
  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(value, key);
      tx.oncomplete = resolve;
      tx.onerror = resolve;
      tx.onabort = resolve;
    } catch { resolve(); }
  });
}

async function deleteBackup(key) {
  const db = await openDatabase();
  if (!db) return;
  await new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = resolve;
      tx.onerror = resolve;
      tx.onabort = resolve;
    } catch { resolve(); }
  });
}

// Only the main Supabase session is subject to inactivity. PKCE and
// other helper keys must retain their original format and lifetime.
const limit = 30 * 86400000;
const isSession = key => /^sb-.+-auth-token$/.test(key);
const clock = key => key + ":brl-activity-v1";
const removed = key => key + ":brl-removed";
let current, last, timer, queue = Promise.resolve();
const memory = new Map();

function local(key) {
  try { return localStorage.getItem(key); } catch { return memory.get(key) ?? null; }
}
function put(key, value) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    memory.delete(key);
  } catch {
    if (value === null) memory.delete(key);
    else memory.set(key, value);
  }
}
function serialize(fn) {
  const result = queue.then(fn);
  queue = result.catch(() => {});
  return result;
}
function clearDisplay() {
  for (const key of ["bcl-league-session","bcl-mobile-session-v1","brl-access-cache-verified-at","brl-agreement-receipt-v1"]) put(key,null);
  try {
    for (const key of ["bcl-admin-auth","bcl-admin-auth-time","bcl-admin-session","brl-agreement-receipt-v1"]) sessionStorage.removeItem(key);
  } catch { /* unavailable */ }
}
async function forget(key) {
  put(removed(key),"1");
  put(key,null);
  if (isSession(key)) {
    clearTimeout(timer);
    current = undefined;
    last = 0;
    clearDisplay();
    put(clock(key),null);
    await Promise.all([deleteBackup(key),deleteBackup(clock(key))]);
  } else await deleteBackup(key);
}
function schedule() {
  clearTimeout(timer);
  // A single 30-day timeout overflows browser timers.
  timer = setTimeout(() => check(false), Math.max(1, Math.min(86400000,last + limit - Date.now())));
}
function stamp(key, now) {
  last = now;
  put(clock(key),String(now));
  schedule();
  return writeBackup(clock(key),String(now));
}
function expired(time) {
  return !Number.isFinite(time) || time <= 0 || time > Date.now() + 60000 || Date.now() - time >= limit;
}
function check(active) {
  const key = current;
  if (!key) return;
  last = Number(local(clock(key)) ?? last);
  if (local(removed(key)) || expired(last)) {
    current = undefined;
    clearDisplay();
    // A fresh bootstrap checks expiry before handing credentials to Auth.
    window.location.reload();
    return;
  }
  if (active && document.visibilityState === "visible") {
    void stamp(key,Date.now());
  } else schedule();
}
if (typeof window !== "undefined") {
  for (const name of ["pointerdown","keydown","touchstart","wheel","pageshow","focus"]) {
    window.addEventListener(name,e => {
      if (e.isTrusted && (name !== "wheel" || Date.now()-last > 1000)) check(true);
    },{capture:true,passive:true});
  }
  document.addEventListener("visibilitychange",()=>check(document.visibilityState==="visible"));
  window.addEventListener("storage",e=>{
    if (current && (e.key===clock(current) || e.key===removed(current) || e.key===null)) check(false);
  });
}

export const persistentAuthStorage = {
  getItem(key) {
    return serialize(async () => {
      if (local(removed(key))) return null;
      let value = local(key);
      if (value === null) {
        value = await readBackup(key);
        if (local(removed(key))) return null;
        value = local(key) ?? value;
        if (value !== null) put(key,value);
      }
      if (value === null || !isSession(key)) return value;
      const opening = current !== key;
      let time = local(clock(key)) ?? (opening ? await readBackup(clock(key)) : last);
      if (local(removed(key))) return null;
      time = local(clock(key)) ?? time;
      // Existing installations with no activity clock migrate once.
      if (time !== null && expired(Number(time))) {
        await forget(key);
        if (!opening) window.location.reload();
        return null;
      }
      current = key;
      last = Number(time ?? Date.now());
      if (opening) {
        // Seed a missing backup once for an older installation.
        if (time === null && local(key) === value) await writeBackup(key,value);
        if (document.visibilityState === "visible") last = Date.now();
        await stamp(key,last);
      }
      return value;
    });
  },
  setItem(key,value) {
    return serialize(async () => {
      if (isSession(key)) {
        // Token rotation is not member activity.
        if (current === key && (local(removed(key)) || expired(Number(local(clock(key)) ?? last)))) {
          await forget(key);
          window.location.reload();
          return;
        }
        if (current !== key) {
          current = key;
          await stamp(key,Date.now());
        }
      }
      put(key,value);
      put(removed(key),null);
      await writeBackup(key,value);
    });
  },
  removeItem(key) { return serialize(()=>forget(key)); }
};
