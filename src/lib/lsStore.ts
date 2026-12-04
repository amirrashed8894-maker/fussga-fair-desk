import Dexie from "dexie";
import { db } from "./db";
import { ocrLog } from "./ocrDebug";
import { LS_SNAPSHOT_KEY, storageMode } from "./storageBoot";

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

export const isFallbackStore = storageMode === "localstorage";

function readTable(table: string): Record<string, unknown>[] {
  try {
    const raw = localStorage.getItem(keyFor(table));
    const rows = raw ? JSON.parse(raw) : [];
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

export function hasFallbackData(): boolean {
  try {
    return TABLES.some((t) => localStorage.getItem(keyFor(t)));
  } catch {
    return false;
  }
}

/** Restore the localStorage copy into the in-memory DB (fallback mode, at startup before seeding). */
export async function restoreFallbackStore(): Promise<void> {
  if (!isFallbackStore) return;
  try {
    await db.open();
    const counts: string[] = [];
    await db.transaction("rw", db.tables, async () => {
      for (const table of db.tables) {
        const rows = readTable(table.name);
        if (rows.length) await table.bulkPut(rows as never[]);
        counts.push(`${table.name}:${rows.length}`);
      }
    });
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
  if (!isFallbackStore) return false;
  const tables = all ? [...TABLES] : [...dirty];
  dirty.clear();
  let ok = true;
  for (const name of tables) {
    const table = db.table(name);
    let rows = (await table.toArray()) as Row[];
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

export function installFallbackPersistence() {
  if (!isFallbackStore) return;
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
  if (isFallbackStore || !hasFallbackData()) return 0;
  const tables = Object.fromEntries(TABLES.map((t) => [t, readTable(t)])) as Record<TableName, Row[]>;
  let copied = 0;
  try {
    await db.open();
    await db.transaction("rw", db.tables, async () => {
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
    });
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

