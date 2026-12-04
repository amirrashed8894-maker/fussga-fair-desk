import * as fakeIndexedDb from "fake-indexeddb";
import { ocrLog } from "./ocrDebug";

/**
 * Storage fallback for browsers where IndexedDB is unavailable (iPhone Lockdown Mode, private modes).
 *
 * Build 18 (P0 fix): the check is SYNCHRONOUS. Build 17 used a top-level `await` on an async probe
 * and a lazy `import("fake-indexeddb")`; top-level await blocks the whole module graph, so if the
 * probe or the chunk never settled (service worker, Lockdown), React never mounted and the app sat on
 * the splash/loading screen forever. Now:
 *  - try indexedDB.open() synchronously: if it throws (Lockdown throws SecurityError) -> fallback;
 *  - if localStorage already holds a fallback copy (from an earlier session) -> fallback, so the data
 *    is readable even if the native DB misbehaves;
 *  - fake-indexeddb is bundled statically (no extra network chunk).
 *  - If the native DB only fails asynchronously, db.ts wraps it in a guarded factory that switches
 *    Dexie over to the fallback (see db.ts).
 */
export type StorageMode = "indexeddb" | "localstorage";

const PROBE_NAME = "fussga-idb-probe";
export const LS_SNAPSHOT_KEY = "fussga-ls-db-v1";

type IdbDeps = { indexedDB: IDBFactory; IDBKeyRange: typeof IDBKeyRange };

function install(name: string, value: unknown) {
  const g = globalThis as unknown as Record<string, unknown>;
  try {
    g[name] = value;
    if (g[name] === value) return;
  } catch { /* readonly: redefine below */ }
  try { Object.defineProperty(globalThis, name, { value, writable: true, configurable: true }); } catch { /* ignore */ }
}

/** Synchronous usability check. Returns false when opening IndexedDB throws. */
function nativeIndexedDbThrows(): boolean {
  let idb: IDBFactory | undefined;
  try {
    idb = globalThis.indexedDB;
  } catch {
    return true;
  }
  if (!idb || typeof idb.open !== "function") return true;
  try {
    const req = idb.open(PROBE_NAME);
    // Best-effort cleanup; never wait for it.
    try {
      req.onsuccess = () => {
        try { req.result.close(); } catch { /* ignore */ }
        try { idb!.deleteDatabase(PROBE_NAME); } catch { /* ignore */ }
      };
      req.onerror = () => { /* async failure: handled by the guarded factory in db.ts */ };
    } catch { /* ignore */ }
    return false;
  } catch (error) {
    ocrLog(`storage: native IndexedDB.open threw ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
    return true;
  }
}

let fallbackFactory: IDBFactory | undefined;
function getFallbackFactory(): IDBFactory {
  if (!fallbackFactory) fallbackFactory = new fakeIndexedDb.IDBFactory();
  return fallbackFactory;
}

export function fallbackDeps(): IdbDeps {
  return { indexedDB: getFallbackFactory(), IDBKeyRange: fakeIndexedDb.IDBKeyRange as unknown as typeof IDBKeyRange };
}

let mode: StorageMode = "indexeddb";
if (nativeIndexedDbThrows()) {
  try {
    const deps = fallbackDeps();
    install("indexedDB", deps.indexedDB);
    // The key range must come from the same implementation (a native IDBKeyRange makes the shim throw DataError).
    install("IDBKeyRange", deps.IDBKeyRange);
    mode = "localstorage";
  } catch (error) {
    console.warn("[storage] fallback IndexedDB could not be installed", error);
  }
}

export const storageMode: StorageMode = mode;
/** Explicit IndexedDB implementation for Dexie (fallback mode only); Dexie may have captured the native one already. */
export const fallbackIdbDeps: IdbDeps | undefined = mode === "localstorage" ? fallbackDeps() : undefined;
