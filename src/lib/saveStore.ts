import { db } from "./db";
import { ocrLog } from "./ocrDebug";
import { readDeletedIds, replaceSnapshotOrders, upsertSnapshotRows } from "./lsStore";
import type { Client, OrderLine } from "./types";

/**
 * Robust client saving.
 * - One IndexedDB transaction (client + order rows), with a timeout so a stuck DB never hangs the Save button.
 * - Handles multi-tab DB upgrades: this tab closes its connection on `versionchange` (so other tabs can upgrade)
 *   and shows a message when our own open is `blocked` by another tab.
 * - If IndexedDB fails, the record goes to a localStorage "pending" queue and is retried later
 *   (app start, back online, tab visible), so data is never lost.
 */

export type SaveOutcome =
  | { ok: true; where: "indexeddb"; id: string }
  | { ok: true; where: "pending"; error: string; id: string }
  | { ok: false; error: string; id: string };

export type PendingSave = { client: Client; orders: OrderLine[]; queuedAt: number; lastError?: string };

const PENDING_KEY = "fussga-pending-saves";
const IDB_TIMEOUT_MS = 12000;

export function describeError(error: unknown): string {
  if (error && typeof error === "object") {
    const e = error as { name?: string; message?: string; inner?: { name?: string; message?: string } };
    const inner = e.inner && (e.inner.name || e.inner.message) ? ` (${e.inner.name ?? ""}: ${e.inner.message ?? ""})` : "";
    return `${e.name ?? "Error"}: ${e.message ?? String(error)}${inner}`;
  }
  return String(error);
}

// ---- Multi-tab upgrade handling -------------------------------------------------------------
type DbState = { blocked: boolean; versionChanged: boolean };
const state: DbState = { blocked: false, versionChanged: false };
const listeners = new Set<() => void>();
function emit() { listeners.forEach((fn) => fn()); }
export function subscribeDbState(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function getDbState(): DbState { return { ...state }; }

let handlersInstalled = false;
export function installDbHandlers() {
  if (handlersInstalled) return;
  handlersInstalled = true;
  try {
    db.on("versionchange", () => {
      // Another tab wants to upgrade/delete the DB: release our connection so it is not blocked.
      ocrLog("DB: versionchange from another tab, closing connection");
      db.close();
      state.versionChanged = true;
      emit();
    });
    db.on("blocked", () => {
      ocrLog("DB: open blocked by another tab holding an older version");
      state.blocked = true;
      emit();
    });
  } catch (error) {
    ocrLog(`DB: could not install handlers ${describeError(error)}`);
  }
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => { timer = setTimeout(() => reject(new Error(`TimeoutError: ${label} did not finish in ${ms / 1000}s`)), ms); }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function ensureOpen() {
  if (db.isOpen()) return;
  await withTimeout(db.open(), 8000, "database open");
}

/** Plain JSON copy: strips Blobs/undefined/functions that could break structured clone or storage. */
function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

async function writeIndexedDb(client: Client, orders: OrderLine[]) {
  await ensureOpen();
  await withTimeout(
    db.transaction("rw", db.clients, db.orders, async () => {
      await db.clients.put(client);
      await db.orders.where("clientId").equals(client.id).delete();
      if (orders.length) await db.orders.bulkPut(orders);
    }),
    IDB_TIMEOUT_MS,
    "save transaction",
  );
}

// ---- Pending queue (localStorage) -----------------------------------------------------------
export function readPending(): PendingSave[] {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    const list = raw ? (JSON.parse(raw) as PendingSave[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function writePending(list: PendingSave[]) {
  localStorage.setItem(PENDING_KEY, JSON.stringify(list));
}

function queuePending(entry: PendingSave): boolean {
  const list = readPending().filter((p) => p.client.id !== entry.client.id);
  list.push(entry);
  try {
    writePending(list);
    return true;
  } catch (error) {
    ocrLog(`pending queue: write failed ${describeError(error)}, retrying without photos`);
  }
  // Out of localStorage space: first drop the high-quality PDF copies, then all photos.
  const noHq = list.map((p) => ({ ...p, client: { ...p.client, cardFrontPdf: null, cardBackPdf: null } }));
  try {
    writePending(noHq);
    return true;
  } catch { /* fall through */ }
  const slim = list.map((p) => ({ ...p, client: { ...p.client, cardFront: null, cardBack: null, cardFrontPdf: null, cardBackPdf: null } }));
  try {
    writePending(slim);
    return true;
  } catch (error) {
    ocrLog(`pending queue: write without photos failed ${describeError(error)}`);
    return false;
  }
}

/** Build 19: localStorage keys that hold saved clients, for diagnostics shown on the not-found page. */
export function storageKeySummary(): string {
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) ?? "";
      if (!/^fussga-(pending-saves|ls-db-v1:clients|ls-db-v1:orders|deleted-clients|ls-db-migrated)/.test(k)) continue;
      let n = "?";
      try { const j = JSON.parse(localStorage.getItem(k) ?? "[]"); n = Array.isArray(j) ? String(j.length) : "obj"; } catch { n = "bad"; }
      out.push(`${k.replace("fussga-", "")}=${n}`);
    }
  } catch { /* ignore */ }
  return out.join(", ");
}

/** Save client + orders. Never throws. Falls back to the pending queue if IndexedDB fails. */
export async function saveClientRecord(client: Client, orders: OrderLine[]): Promise<SaveOutcome> {
  installDbHandlers();
  let safeClient = client;
  let safeOrders = orders;
  try {
    safeClient = plain(client);
    safeOrders = plain(orders);
  } catch (error) {
    ocrLog(`save: could not clean record ${describeError(error)}`);
  }
  // Duplicate order ids would make bulkPut fail; give duplicates fresh ids.
  const seen = new Set<string>();
  safeOrders = safeOrders.map((o) => {
    if (o.id && !seen.has(o.id)) { seen.add(o.id); return o; }
    const id = `${o.id || "line"}-${Math.random().toString(36).slice(2, 8)}`;
    seen.add(id);
    return { ...o, id };
  });

  // Build 19: write the record to localStorage synchronously FIRST, so it is durable and readable by
  // the client page no matter what the database does (hang, throw, missing structuredClone, quota on
  // a later mirror). A client saved again after a delete is no longer "deleted".
  try {
    const deleted = readDeletedIds();
    if (deleted.has(safeClient.id)) {
      deleted.delete(safeClient.id);
      localStorage.setItem("fussga-deleted-clients", JSON.stringify([...deleted]));
    }
  } catch { /* ignore */ }
  let localOk = false;
  try {
    localOk = upsertSnapshotRows("clients", [safeClient as unknown as Record<string, unknown>]);
    replaceSnapshotOrders(safeClient.id, safeOrders as unknown as Record<string, unknown>[]);
  } catch (error) {
    ocrLog(`save: local snapshot write failed ${describeError(error)}`);
  }

  const errors: string[] = [];
  try {
    try {
      await writeIndexedDb(safeClient, safeOrders);
    } catch (first) {
      // iOS WebKit often loses the IndexedDB connection ("Connection to Indexed Database server lost",
      // InvalidStateError, DatabaseClosedError) after the tab was backgrounded: reopen once and retry.
      errors.push(describeError(first));
      ocrLog(`save: first attempt failed ${describeError(first)}; reopening DB and retrying`);
      try { db.close(); } catch { /* ignore */ }
      await writeIndexedDb(safeClient, safeOrders);
    }
    ocrLog(`save: ok in IndexedDB (orders ${safeOrders.length}, photo ${safeClient.cardFront ? "yes" : "no"})`);
    // Build 20: upload to the cloud (queued, retried until confirmed).
    void import("./cloud").then((m) => m.queueCloudSave(safeClient.id)).catch(() => undefined);
    // Remove any older pending copy of this client.
    const rest = readPending().filter((p) => p.client.id !== safeClient.id);
    try { writePending(rest); } catch { /* ignore */ }
    return { ok: true, where: "indexeddb", id: safeClient.id };
  } catch (error) {
    errors.push(describeError(error));
    ocrLog(`save: IndexedDB failed ${describeError(error)}`);
  }
  if (safeClient.cardFront || safeClient.cardBack) {
    try {
      await writeIndexedDb({ ...safeClient, cardFront: null, cardBack: null }, safeOrders);
      ocrLog("save: ok in IndexedDB without photos; photos kept in pending queue");
      void import("./cloud").then((m) => m.queueCloudSave(safeClient.id)).catch(() => undefined);
      queuePending({ client: safeClient, orders: safeOrders, queuedAt: Date.now(), lastError: errors.join(" | ") });
      return { ok: true, where: "indexeddb", id: safeClient.id };
    } catch (error) {
      errors.push(`without photos: ${describeError(error)}`);
      ocrLog(`save: IndexedDB without photos failed ${describeError(error)}`);
    }
  }
  const queued = queuePending({ client: safeClient, orders: safeOrders, queuedAt: Date.now(), lastError: errors.join(" | ") });
  if (queued) {
    ocrLog("save: stored in localStorage pending queue, will retry");
    void import("./cloud").then((m) => m.queueCloudSave(safeClient.id)).catch(() => undefined);
    return { ok: true, where: "pending", error: errors.join(" | "), id: safeClient.id };
  }
  if (localOk) {
    ocrLog("save: kept in localStorage snapshot");
    void import("./cloud").then((m) => m.queueCloudSave(safeClient.id)).catch(() => undefined);
    return { ok: true, where: "pending", error: errors.join(" | "), id: safeClient.id };
  }
  return { ok: false, error: errors.join(" | "), id: safeClient.id };
}

let flushing = false;
/** Retry queued saves. Returns number still pending. */
export async function flushPendingSaves(): Promise<number> {
  if (flushing) return readPending().length;
  flushing = true;
  try {
    const list = readPending();
    if (!list.length) return 0;
    const left: PendingSave[] = [];
    for (let entry of list) {
      try {
        await ensureOpen();
        const current = await db.clients.get(entry.client.id);
        if (current && (current.updatedAt ?? 0) > (entry.client.updatedAt ?? 0)) {
          // A newer version was saved later: only restore a missing photo.
          if (!current.cardFront && entry.client.cardFront) await db.clients.update(entry.client.id, { cardFront: entry.client.cardFront });
          ocrLog("pending queue: newer copy exists, skipped");
          continue;
        }
        if (current && !entry.client.cardFront && current.cardFront) entry = { ...entry, client: { ...entry.client, cardFront: current.cardFront } };
        await writeIndexedDb(entry.client, entry.orders);
        ocrLog(`pending queue: saved ${entry.client.company || entry.client.fullName || entry.client.id}`);
      } catch (error) {
        left.push({ ...entry, lastError: describeError(error) });
      }
    }
    try { writePending(left); } catch { /* ignore */ }
    return left.length;
  } finally {
    flushing = false;
  }
}

/** Remove a client from the pending queue (used when it is deleted). */
export function removePendingClient(clientId: string) {
  try {
    const list = readPending();
    const rest = list.filter((p) => p.client.id !== clientId);
    if (rest.length !== list.length) writePending(rest);
  } catch { /* ignore */ }
}
