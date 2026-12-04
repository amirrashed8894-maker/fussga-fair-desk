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
export async function restoreFallbackStore(): Promise<boolean> {
  if (!fallbackActive()) return true;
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
    markRestored();
    return true;
  } catch (error) {
    ocrLog(`storage: restore failed ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
    return false;
  }
}

/** Build 19: false until the localStorage snapshot has been loaded into the in-memory fallback DB. */
let restoredOk = false;
const restoreListeners = new Set<() => void>();
export function isSnapshotRestored(): boolean { return restoredOk; }
export function onSnapshotRestored(fn: () => void) { restoreListeners.add(fn); return () => { restoreListeners.delete(fn); }; }
function markRestored() {
  if (restoredOk) return;
  restoredOk = true;
  restoreListeners.forEach((fn) => { try { fn(); } catch { /* ignore */ } });
}

type SnapTable = "fairs" | "clients" | "orders" | "products" | "reports" | "settings";

/**
 * Build 19: every stored row of a table, read straight from localStorage (pending queue is separate):
 * the fallback snapshot plus, after a migration to native IndexedDB, the migrated backup copy.
 * Used by the client page / lists so a record is found even when the DB (or its restore) failed.
 */
export function readSnapshotRows<T = Record<string, unknown>>(table: SnapTable): T[] {
  const rows = readTable(table);
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? "";
      if (!k.startsWith(MIGRATED_BACKUP_PREFIX) || !k.endsWith(`:${table}`)) continue;
      try {
        const extra = JSON.parse(localStorage.getItem(k) ?? "[]");
        if (Array.isArray(extra)) rows.push(...extra.filter((r) => r && typeof r === "object"));
      } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
  return rows as T[];
}

/**
 * Build 19: merge rows into the localStorage snapshot of a table (newer updatedAt wins).
 * Synchronous and independent of IndexedDB, so a save is durable even if the DB write failed.
 */
export function upsertSnapshotRows(table: SnapTable, incoming: Record<string, unknown>[]): boolean {
  if (!incoming.length) return true;
  try {
    const keyPath = table === "settings" ? "key" : "id";
    const rows = readTable(table);
    const index = new Map<string, number>();
    rows.forEach((r, i) => index.set(String(r[keyPath]), i));
    for (const row of incoming) {
      const k = String(row[keyPath]);
      const at = index.get(k);
      if (at === undefined) { index.set(k, rows.length); rows.push(row); continue; }
      const existing = rows[at];
      if (Number(existing.updatedAt ?? 0) > Number(row.updatedAt ?? 0)) continue;
      rows[at] = row;
    }
    writeRowsSafe(table, rows);
    return true;
  } catch (error) {
    ocrLog(`storage: snapshot upsert ${table} failed ${error instanceof Error ? error.name : String(error)}`);
    return false;
  }
}

/** Build 19: replace the snapshot orders of one client with the saved set (removed lines disappear). */
export function replaceSnapshotOrders(clientId: string, orders: Record<string, unknown>[]): void {
  try {
    const rows = readTable("orders").filter((r) => String(r.clientId) !== String(clientId));
    writeRows("orders", [...rows, ...orders]);
  } catch (error) {
    ocrLog(`storage: snapshot orders write failed ${error instanceof Error ? error.name : String(error)}`);
  }
}

function writeRowsSafe(table: string, rows: Record<string, unknown>[]) {
  try {
    writeRows(table, rows);
  } catch (error) {
    if (table !== "clients") throw error;
    // Quota: drop heavy copies in steps.
    for (const step of [stripHq, stripPhotos]) {
      try { writeRows(table, rows.map(step)); return; } catch { /* next */ }
    }
    throw error;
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
    {
      // Build 19b: never let the DB copy replace the snapshot. Merge: keep snapshot rows the DB does not
      // have (newer updatedAt wins), and never write an empty clients list over a non-empty snapshot.
      const keyPath = name === "settings" ? "key" : "id";
      const snap = readTable(name);
      const snapById = new Map(snap.map((r) => [String(r[keyPath]), r]));
      rows = rows.map((r) => {
        const other = snapById.get(String(r[keyPath]));
        return other && Number(other.updatedAt ?? 0) > Number(r.updatedAt ?? 0) ? other : r;
      });
      const inDb = new Set(rows.map((r) => String(r[keyPath])));
      const keep = snap.filter((r) => !inDb.has(String(r[keyPath])));
      if (keep.length) rows = [...rows, ...keep];
    }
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
        if (raw && name === "clients") {
          // Build 20b: keep ONE merged backup (newest updatedAt wins) instead of a new key per migration,
          // so repeated cloud pulls + migrations cannot grow localStorage without limit. No row is dropped.
          const merged = new Map<string, Record<string, unknown>>();
          const oldKeys: string[] = [];
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i) ?? "";
            if (k.startsWith(MIGRATED_BACKUP_PREFIX) && k.endsWith(`:${name}`)) oldKeys.push(k);
          }
          const addRows = (list: unknown) => {
            if (!Array.isArray(list)) return;
            for (const r of list) {
              if (!r || typeof r !== "object") continue;
              const row = r as Record<string, unknown>;
              const id = String(row.id);
              const cur = merged.get(id);
              if (!cur || Number(row.updatedAt ?? 0) >= Number(cur.updatedAt ?? 0)) {
                merged.set(id, cur && !row.cardFront && cur.cardFront ? { ...row, cardFront: cur.cardFront, cardBack: row.cardBack ?? cur.cardBack } : row);
              }
            }
          };
          let allReadable = true;
          for (const k of oldKeys) { try { addRows(JSON.parse(localStorage.getItem(k) ?? "[]")); } catch { allReadable = false; } }
          addRows(JSON.parse(raw));
          const target = `${MIGRATED_BACKUP_PREFIX}merged:${name}`;
          localStorage.setItem(target, JSON.stringify([...merged.values()]));
          // Only after the merged copy is written, remove the older per-migration keys.
          if (allReadable) for (const k of oldKeys) if (k !== target) { try { localStorage.removeItem(k); } catch { /* keep */ } }
          void stamp;
        }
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
  // Build 19b: ALWAYS include the localStorage snapshot (and migrated backups). Skipping it once the
  // snapshot was "restored" made every client vanish when the in-memory DB that Dexie reads from was a
  // different (empty) instance than the one the snapshot was restored into. The snapshot can only add
  // rows; deletions are applied separately through the tombstone list.
  try {
    return readSnapshotRows<T>(table);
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
    return new Set(Array.isArray(list) ? list.filter((x) => typeof x === "string" || typeof x === "number").map((x) => String(x)) : []);
  } catch {
    return new Set();
  }
}
export function markClientDeleted(clientId: string | number) {
  if (clientId === undefined || clientId === null || clientId === "") return;
  try {
    const ids = readDeletedIds();
    ids.add(String(clientId));
    localStorage.setItem(DELETED_KEY, JSON.stringify([...ids].slice(-500)));
  } catch { /* ignore */ }
}
/** Remove a client (and its orders) from the localStorage fallback snapshot. */
export function removeFromFallbackSnapshot(clientId: string | number) {
  for (const table of ["clients", "orders"]) {
    try {
      const rows = readTable(table);
      const kept = rows.filter((r) => String(table === "clients" ? r.id : r.clientId) !== String(clientId));
      if (kept.length !== rows.length) localStorage.setItem(keyFor(table), JSON.stringify(kept));
      // Build 19b: the snapshot is now always read together with the migrated backup copies, so remove there too.
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) ?? "";
        if (!k.startsWith(MIGRATED_BACKUP_PREFIX) || !k.endsWith(`:${table}`)) continue;
        try {
          const b = JSON.parse(localStorage.getItem(k) ?? "[]");
          if (!Array.isArray(b)) continue;
          const bk = b.filter((r) => !(r && typeof r === "object") || String(table === "clients" ? r.id : r.clientId) !== String(clientId));
          if (bk.length !== b.length) localStorage.setItem(k, JSON.stringify(bk));
        } catch { /* ignore */ }
      }
    } catch { /* ignore */ }
  }
}
