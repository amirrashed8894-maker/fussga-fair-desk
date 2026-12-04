import { fallbackDeps } from "./storageBoot";
import { ocrLog } from "./ocrDebug";

/**
 * Build 18: guarded IndexedDB factory passed to Dexie.
 *
 * Some browsers (Lockdown edge cases, corrupted DB) return an open request that never fires
 * success/error. The guarded factory detects that: if a native open does not settle within
 * NATIVE_OPEN_TIMEOUT_MS, or fails, it switches to the in-memory fallback (fake-indexeddb),
 * notifies listeners, and serves all later opens from the fallback. Callers that were waiting on
 * the stuck native open are re-issued against the fallback.
 */
export const NATIVE_OPEN_TIMEOUT_MS = 2500;

type Listener = (reason: string) => void;
const listeners = new Set<Listener>();
let useFallback = false;

export function onFallbackSwitch(fn: Listener) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export function isGuardedFallback(): boolean {
  return useFallback;
}

function switchToFallback(reason: string) {
  if (useFallback) return;
  useFallback = true;
  ocrLog(`storage: switching to localStorage fallback (${reason})`);
  for (const fn of listeners) {
    try { fn(reason); } catch { /* ignore */ }
  }
}

function makeRequest(): IDBOpenDBRequest {
  const target = new EventTarget() as unknown as IDBOpenDBRequest & Record<string, unknown>;
  const props: Record<string, unknown> = { result: undefined, error: null, readyState: "pending", transaction: null, source: null };
  for (const key of Object.keys(props)) {
    Object.defineProperty(target, key, { get: () => props[key], set: (v) => { props[key] = v; }, configurable: true, enumerable: true });
  }
  for (const h of ["onsuccess", "onerror", "onupgradeneeded", "onblocked"]) {
    let fn: unknown = null;
    Object.defineProperty(target, h, { get: () => fn, set: (v) => { fn = v; }, configurable: true, enumerable: true });
  }
  return target;
}

function fire(req: IDBOpenDBRequest, type: string, source?: Event) {
  const ev = new Event(type);
  // Dexie reads oldVersion/newVersion on upgradeneeded to decide which stores to create.
  if (source) {
    for (const key of ["oldVersion", "newVersion"]) {
      const value = (source as unknown as Record<string, unknown>)[key];
      if (value !== undefined) Object.defineProperty(ev, key, { value, enumerable: true });
    }
  }
  try { req.dispatchEvent(ev); } catch { /* ignore */ }
  const handler = (req as unknown as Record<string, unknown>)[`on${type}`];
  if (typeof handler === "function") {
    try { (handler as (e: Event) => void).call(req, ev); } catch (error) { setTimeout(() => { throw error; }, 0); }
  }
}

function forward(from: IDBOpenDBRequest, to: IDBOpenDBRequest, onSettled: () => void, onFail: (reason: string) => void) {
  from.onsuccess = () => {
    (to as unknown as Record<string, unknown>).result = from.result;
    (to as unknown as Record<string, unknown>).readyState = "done";
    onSettled();
    fire(to, "success");
  };
  from.onupgradeneeded = (event) => {
    (to as unknown as Record<string, unknown>).result = from.result;
    (to as unknown as Record<string, unknown>).transaction = from.transaction;
    fire(to, "upgradeneeded", event);
  };
  from.onblocked = (event) => fire(to, "blocked", event);
  from.onerror = () => {
    onFail("native open error");
  };
}

export function createGuardedFactory(native: IDBFactory | undefined): IDBFactory {
  const fallback = () => fallbackDeps().indexedDB;
  const openOn = (factory: IDBFactory, name: string, version?: number) => (version === undefined ? factory.open(name) : factory.open(name, version));

  const guarded = {
    open(name: string, version?: number): IDBOpenDBRequest {
      if (useFallback || !native) return openOn(fallback(), name, version);
      const proxy = makeRequest();
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const retryOnFallback = (reason: string) => {
        if (settled) return;
        settled = true;
        if (timer) clearTimeout(timer);
        switchToFallback(reason);
        const fb = openOn(fallback(), name, version);
        fb.onsuccess = () => {
          (proxy as unknown as Record<string, unknown>).result = fb.result;
          (proxy as unknown as Record<string, unknown>).readyState = "done";
          fire(proxy, "success");
        };
        fb.onupgradeneeded = (event) => {
          (proxy as unknown as Record<string, unknown>).result = fb.result;
          (proxy as unknown as Record<string, unknown>).transaction = fb.transaction;
          fire(proxy, "upgradeneeded", event);
        };
        fb.onblocked = (event) => fire(proxy, "blocked", event);
        fb.onerror = () => {
          (proxy as unknown as Record<string, unknown>).error = fb.error;
          fire(proxy, "error");
        };
      };
      let nativeReq: IDBOpenDBRequest;
      try {
        nativeReq = openOn(native, name, version);
      } catch (error) {
        setTimeout(() => retryOnFallback(`native open threw ${error instanceof Error ? error.name : String(error)}`), 0);
        return proxy;
      }
      timer = setTimeout(() => retryOnFallback(`native open did not finish in ${NATIVE_OPEN_TIMEOUT_MS / 1000}s`), NATIVE_OPEN_TIMEOUT_MS);
      forward(nativeReq, proxy, () => { settled = true; if (timer) clearTimeout(timer); }, retryOnFallback);
      return proxy;
    },
    deleteDatabase(name: string): IDBOpenDBRequest {
      const factory = useFallback || !native ? fallback() : native;
      try { return factory.deleteDatabase(name); } catch { return fallback().deleteDatabase(name); }
    },
    databases() {
      const factory = useFallback || !native ? fallback() : native;
      return typeof factory.databases === "function" ? factory.databases() : Promise.resolve([]);
    },
    cmp(a: IDBValidKey, b: IDBValidKey) {
      const factory = useFallback || !native ? fallback() : native;
      return factory.cmp(a, b);
    },
  };
  return guarded as unknown as IDBFactory;
}

/**
 * IDBKeyRange proxy: uses the native implementation while the native DB is in use and the
 * fake-indexeddb one after a switch (a native IDBKeyRange passed to fake-indexeddb throws DataError).
 */
export function createGuardedKeyRange(nativeKR: typeof IDBKeyRange | undefined): typeof IDBKeyRange {
  const pick = (): typeof IDBKeyRange => (useFallback || !nativeKR ? (fallbackDeps().IDBKeyRange as typeof IDBKeyRange) : nativeKR);
  const proxy = {
    bound: (...args: Parameters<typeof IDBKeyRange.bound>) => pick().bound(...args),
    lowerBound: (...args: Parameters<typeof IDBKeyRange.lowerBound>) => pick().lowerBound(...args),
    upperBound: (...args: Parameters<typeof IDBKeyRange.upperBound>) => pick().upperBound(...args),
    only: (...args: Parameters<typeof IDBKeyRange.only>) => pick().only(...args),
  };
  return proxy as unknown as typeof IDBKeyRange;
}
