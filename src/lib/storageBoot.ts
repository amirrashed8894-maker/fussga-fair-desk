/**
 * Storage fallback for browsers where IndexedDB is unavailable (iPhone Lockdown Mode, private modes).
 * Must be the FIRST import in main.tsx: it probes the native IndexedDB and, if unusable, installs an
 * in-memory IndexedDB (fake-indexeddb, lazy chunk) BEFORE Dexie captures the global indexedDB.
 * src/lib/lsStore.ts then mirrors all tables to localStorage so data survives reloads.
 */
export type StorageMode = "indexeddb" | "localstorage";

const PROBE_NAME = "fussga-idb-probe";
const PROBE_TIMEOUT_MS = 3000;

async function nativeIndexedDbUsable(): Promise<boolean> {
  let idb: IDBFactory | undefined;
  try {
    idb = globalThis.indexedDB;
  } catch {
    return false;
  }
  if (!idb || typeof idb.open !== "function") return false;
  return new Promise<boolean>((resolve) => {
    let done = false;
    const finish = (ok: boolean) => { if (!done) { done = true; clearTimeout(timer); resolve(ok); } };
    const timer = setTimeout(() => finish(false), PROBE_TIMEOUT_MS);
    try {
      const req = idb!.open(PROBE_NAME);
      req.onsuccess = () => {
        try { req.result.close(); } catch { /* ignore */ }
        try { idb!.deleteDatabase(PROBE_NAME); } catch { /* ignore */ }
        finish(true);
      };
      req.onerror = () => finish(false);
      req.onblocked = () => finish(true);
    } catch {
      finish(false);
    }
  });
}

function install(name: string, value: unknown) {
  const g = globalThis as unknown as Record<string, unknown>;
  try {
    g[name] = value;
    if (g[name] === value) return;
  } catch { /* readonly: redefine below */ }
  try { Object.defineProperty(globalThis, name, { value, writable: true, configurable: true }); } catch { /* ignore */ }
}

let mode: StorageMode = "indexeddb";
/** Explicit IndexedDB implementation for Dexie (fallback mode only); Dexie may have captured the native one already. */
let deps: { indexedDB: IDBFactory; IDBKeyRange: typeof IDBKeyRange } | undefined;
if (!(await nativeIndexedDbUsable())) {
  try {
    const fake = await import("fake-indexeddb");
    const factory = new fake.IDBFactory();
    deps = { indexedDB: factory, IDBKeyRange: fake.IDBKeyRange as unknown as typeof IDBKeyRange };
    install("indexedDB", factory);
    // The key range must come from the same implementation (a native IDBKeyRange makes the shim throw DataError).
    install("IDBKeyRange", fake.IDBKeyRange);
    mode = "localstorage";
  } catch (error) {
    console.warn("[storage] fallback IndexedDB could not be installed", error);
  }
}

export const storageMode: StorageMode = mode;
export const fallbackIdbDeps = deps;
export const LS_SNAPSHOT_KEY = "fussga-ls-db-v1";
