import Dexie from "dexie";
import { db } from "./db";
import { ocrLog } from "./ocrDebug";
import { LS_SNAPSHOT_KEY, storageMode } from "./storageBoot";
import { isGuardedFallback, onFallbackSwitch } from "./idbGuard";

/**
 * localStorage-backed store for browsers without IndexedDB (iPhone Lockdown Mode):
 * - Dexie runs on an in-memory IndexedDB (installed by storageBoot.ts); every change is mirrored to
 *   localStorage (one key per table) so data survives reloads.
 * - When native IndexedDB works again, the fallback data is migrated into it automatically.
 */
type TableName = "fairs" | "clients" | "orders" | "products" | "reports" | "settings";
const TABLES: TableName[] = ["fairs", "clients", "orders", "products", "reports", "settings"];
const keyFor = (table: string) => `${LS_SNAPSHOT_KEY}:${table}`;
const META_KEY = `${LS_SNAPSHOT_KEY}:meta`;
const MIGRATED_BACKUP_PREFIX = "fussga-ls-db-migrated:";

/** True in fallback mode (boot-time detection or a later switch by the guarded factory). */
export const isFallbackStore = storageMode === "localstorage";
export function fallbackActive(): boolean {
  return storageMode === "localstorage" || isGuardedFallback();
}

/** Largest localStorage value we try to JSON.parse (a bigger one is skipped and logged). */
const MAX_PARSE_CHARS = 12_000_000;

function readTable(table: string): Record<string, unknown>[] {
  try {
    const raw = localStorage.getItem(keyFor(table));
    if (!raw) return [];
    if (raw.length > MAX_PARSE_CHARS) {
      ocrLog(`storage: ${table} snapshot too large to parse (${Math.round(raw.length / 1024)} KB), skipped`);
      return [];
    }
    const rows = JSON.parse(raw);
    return Array.isArray(rows) ? (rows.filter((r) => r && typeof r === "object") as Record<string, unknown>[]) : [];
  } catch (error) {
    ocrLog(`storage: could not read ${table} snapshot ${error instanceof Error ? error.message : String(error)}`);
    return [];
  }
}

export function hasFallbackData(): boolean {
  try {
    return TABLES.some((t) => {
      try { return Boolean(localStorage.getItem(keyFor(t))); } catch { return false; }
    });
  } catch {
    return false;
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => { timer = setTimeout(() => reject(new Error(`TimeoutError: ${label} did not finish in ${ms / 1000}s`)), ms); }),
  ]).finally(() => { if (timer) clearTimeout(timer); });
}

/** Restore the localStorage copy into the in-memory DB (fallback mode, at startup before seeding). */
export async function restoreFallbackStore(): Promise<void> {
  if (!fallbackActive()) return;
  try {
    await withTimeout(db.open(), 5000, "fallback DB open");
    const counts: string[] = [];
    await withTimeout(db.transaction("rw", db.tables, async () => {
      for (const table of db.tables) {
        const deleted = readDeletedIds();
        const rows = readTable(table.name).filter((r) => {
          if (!deleted.size) return true;
          if (table.name === "clients") return !deleted.has(String(r.id));
          if (table.name === "orders") return !deleted.has(String(r.clientId));
          return true;
        });
        if (rows.length) {
          // Never overwrite a newer copy already in the DB (e.g. edits made just before a switch).
          const keyPath = table.schema.primKey.keyPath as string;
          const toPut: Record<string, unknown>[] = [];
          for (const row of rows) {
            const existing = (await table.get(row[keyPath] as string)) as Record<string, unknown> | undefined;
            if (existing && Number(existing.updatedAt ?? 0) > Number(row.updatedAt ?? 0)) continue;
            toPut.push(row);
          }
          if (toPut.length) await table.bulkPut(toPut as never[]);
        }
        counts.push(`${table.name}:${rows.length}`);
      }
    }), 5000, "fallback restore");
    ocrLog(`storage: localStorage fallback store restored (${counts.join(", ")})`);
  } catch (error) {
    ocrLog(`storage: restore failed ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
  }
}

const dirty = new Set<string>();
let timer: ReturnType<typeof setTimeout> | null = null;

function writeRows(table: string, rows: unknown[]) {
  localStorage.setItem(keyFor(table), JSON.stringify(rows));
}

type Row = Record<string, unknown>;
const stripHq = (row: Row): Row => ({ ...row, cardFrontPdf: null, cardBackPdf: null });
const stripPhotos = (row: Row): Row => ({ ...row, cardFront: null, cardBack: null, cardFrontPdf: null, cardBackPdf: null });

/** Write changed tables to localStorage. On quota errors, drops heavy data in steps and warns. */
export async function persistFallbackStore(all = false): Promise<boolean> {
  if (!fallbackActive()) return false;
  const tables = all ? [...TABLES] : [...dirty];
  dirty.clear();
  let ok = true;
  for (const name of tables) {
    const table = db.table(name);
    let rows = (await table.toArray()) as Row[];
    if (name === "clients" || name === "orders") {
      const deleted = readDeletedIds();
      if (deleted.size) rows = rows.filter((r) => !deleted.has(String(name === "clients" ? r.id : r.clientId)));
    }
    // Saved PDFs are large and can be re-generated from the client: keep only their metadata.
    if (name === "reports") rows = rows.map((r) => ({ ...r, pdf: "" }));
    try {
      writeRows(name, rows);
      continue;
    } catch (error) {
      ocrLog(`storage: localStorage write of ${name} failed (${error instanceof Error ? error.name : String(error)}), trimming`);
    }
    if (name !== "clients") { ok = false; continue; }
    // Quota: drop heavy data in steps (PDF copies of older clients, all PDF copies, older photos, all photos).
    const byNewest = [...rows].sort((a, b) => Number(b.updatedAt ?? 0) - Number(a.updatedAt ?? 0)).map((r) => r.id);
    const newest = (n: number) => new Set(byNewest.slice(0, n));
    const steps: ((r: Row) => Row)[] = [
      ((keep) => (r: Row) => (keep.has(r.id) ? r : stripHq(r)))(newest(3)),
      stripHq,
      ((keep) => (r: Row) => (keep.has(r.id) ? stripHq(r) : stripPhotos(r)))(newest(5)),
      stripPhotos,
    ];
    let written = false;
    for (const step of steps) {
      try {
        writeRows(name, rows.map(step));
        written = true;
        break;
      } catch { /* next step */ }
    }
    if (!written) {
      ok = false;
      ocrLog("storage: localStorage full, clients not persisted");
    }
    if (written) ocrLog("storage: localStorage nearly full, some photo copies were reduced");
    window.dispatchEvent(new CustomEvent("fussga-storage-quota"));
  }
  try { localStorage.setItem(META_KEY, JSON.stringify({ savedAt: Date.now() })); } catch { /* ignore */ }
  return ok;
}

function schedule(tables: string[]) {
  tables.forEach((t) => dirty.add(t));
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { void persistFallbackStore(); }, 250);
}

let persistenceInstalled = false;
export function installFallbackPersistence() {
  if (persistenceInstalled) return;
  persistenceInstalled = true;
  try {
    Dexie.on("storagemutated", (parts) => {
      const touched = new Set<string>();
      for (const key of Object.keys((parts ?? {}) as Record<string, unknown>)) {
        const m = /^idb:\/\/[^/]+\/([^/]+)/.exec(key);
        if (m && TABLES.includes(m[1] as TableName)) touched.add(m[1]);
      }
      schedule(touched.size ? [...touched] : [...TABLES]);
    });
  } catch (error) {
    ocrLog(`storage: could not watch changes ${error instanceof Error ? error.message : String(error)}`);
  }
  const flushNow = () => { if (dirty.size) void persistFallbackStore(); };
  window.addEventListener("pagehide", flushNow);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushNow(); });
}

/**
 * Native IndexedDB works again: copy fallback data into it (the newer client copy wins; other tables
 * only fill missing rows), then move the fallback copy to a backup key so it is not applied twice.
 */
export async function migrateFallbackToIndexedDb(): Promise<number> {
  if (fallbackActive() || !hasFallbackData()) return 0;
  const tables = Object.fromEntries(TABLES.map((t) => [t, readTable(t)])) as Record<TableName, Row[]>;
  let copied = 0;
  try {
    await withTimeout(db.open(), 5000, "IndexedDB open for migration");
    await withTimeout(db.transaction("rw", db.tables, async () => {
      for (const name of TABLES) {
        const table = db.table(name);
        const key = table.schema.primKey.keyPath as string;
        for (const row of tables[name]) {
          if (name === "reports" && !row.pdf) continue;
          const existing = (await table.get(row[key] as string)) as Row | undefined;
          if (existing) {
            if (name !== "clients" && name !== "orders") continue;
            if (name === "clients" && Number(existing.updatedAt ?? 0) >= Number(row.updatedAt ?? 0)) continue;
          }
          const value = name === "clients" && existing && !row.cardFront && existing.cardFront ? { ...row, cardFront: existing.cardFront, cardBack: existing.cardBack } : row;
          await table.put(value as never);
          copied++;
        }
      }
    }), 8000, "fallback migration");
    if (fallbackActive()) {
      // The open above switched to the in-memory fallback: keep the localStorage snapshot as the durable copy.
      ocrLog(`storage: copied ${copied} fallback records into the in-memory fallback DB (snapshot kept)`);
      return copied;
    }
    const stamp = Date.now();
    for (const name of TABLES) {
      try {
        const raw = localStorage.getItem(keyFor(name));
        if (raw && name === "clients") localStorage.setItem(`${MIGRATED_BACKUP_PREFIX}${stamp}:${name}`, raw);
      } catch { /* backup is best-effort */ }
      try { localStorage.removeItem(keyFor(name)); } catch { /* ignore */ }
    }
    ocrLog(`storage: migrated ${copied} records from the localStorage fallback into IndexedDB`);
  } catch (error) {
    ocrLog(`storage: migration failed ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
  }
  return copied;
}


/**
 * Build 18: rows kept in the localStorage fallback snapshot, readable synchronously without the DB.
 * Used so clients saved in fallback mode stay visible even if the native IndexedDB open hangs.
 */
export function readFallbackRows<T = Record<string, unknown>>(table: "fairs" | "clients" | "orders" | "products" | "reports" | "settings"): T[] {
  if (fallbackActive()) return []; // already restored into the in-memory DB
  try {
    return readTable(table) as T[];
  } catch {
    return [];
  }
}

// Build 18: the guarded factory switched to the fallback after boot (native open hung/failed).
// Load the localStorage snapshot into the fallback DB and start mirroring changes.
onFallbackSwitch(() => {
  installFallbackPersistence();
  void restoreFallbackStore().then(() => {
    // Persist whatever is in the fallback DB now (includes saves made before the switch).
    dirty.clear();
    void persistFallbackStore(true);
  });
});

/** Build 18: remember deleted clients so a localStorage fallback snapshot cannot resurrect them. */
const DELETED_KEY = "fussga-deleted-clients";
export function readDeletedIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DELETED_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(list) ? list.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}
export function markClientDeleted(clientId: string) {
  if (!clientId) return;
  try {
    const ids = readDeletedIds();
    ids.add(clientId);
    localStorage.setItem(DELETED_KEY, JSON.stringify([...ids].slice(-500)));
  } catch { /* ignore */ }
}
/** Remove a client (and its orders) from the localStorage fallback snapshot. */
export function removeFromFallbackSnapshot(clientId: string) {
  for (const table of ["clients", "orders"]) {
    try {
      const rows = readTable(table);
      const kept = rows.filter((r) => (table === "clients" ? r.id : r.clientId) !== clientId);
      if (kept.length !== rows.length) localStorage.setItem(keyFor(table), JSON.stringify(kept));
    } catch { /* ignore */ }
  }
}
