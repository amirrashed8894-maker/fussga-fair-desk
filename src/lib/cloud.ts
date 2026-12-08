import { ocrLog } from "./ocrDebug";
import { fallbackActive, readDeletedIds, readSnapshotRows, upsertSnapshotRows, replaceSnapshotOrders } from "./lsStore";
import { applyLocalTestPurge, isPurgedClient, replacePurgedCache } from "./testPurge";
import { readPending } from "./saveStore";
import { compressForStorage } from "./images";
import type { Client, OrderLine } from "./types";

/**
 * Build 20: cloud save (Supabase edge function fussga-cloud). Plain fetch only: no IndexedDB, no WASM,
 * no workers, so it works in Lockdown Mode. The cloud is the shared copy for Amir, Levent and Rana.
 * Local copies (localStorage snapshot / pending queue / IndexedDB) are kept as before.
 *
 * Rules: a cloud result can only ADD or UPDATE local records (newer updatedAt wins). Removals only via
 * recorded deletions (local tombstones "fussga-deleted-clients" or cloud deleted=true).
 */
export const CLOUD_URL = "https://tbajxvopdpprnwlsilkh.supabase.co/functions/v1/fussga-cloud";
const TEAM_CODE = "FUSSGA-72B82361F4E7A5A341ADB254";
const QUEUE_KEY = "fussga-cloud-queue";
const SYNCED_KEY = "fussga-cloud-synced";
const STATUS_KEY = "fussga-cloud-status";
const TIMEOUT_MS = 25000;

export type CloudQueueItem = { kind: "save" | "delete"; id: string; at: number; tries?: number; lastError?: string };
export type CloudStatus = {
  lastOkAt?: number;
  lastError?: string;
  lastErrorAt?: number;
  lastPullAt?: number;
  cloudClients?: number;
  migratedAt?: number;
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
function writeJson(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* quota: ignore */ }
}

const listeners = new Set<() => void>();
function emit() { listeners.forEach((fn) => { try { fn(); } catch { /* ignore */ } }); }
export function onCloudChange(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }

export function readCloudQueue(): CloudQueueItem[] {
  const list = readJson<CloudQueueItem[]>(QUEUE_KEY, []);
  return Array.isArray(list) ? list.filter((q) => q && q.id) : [];
}
function writeCloudQueue(list: CloudQueueItem[]) { writeJson(QUEUE_KEY, list); emit(); }
export function readCloudStatus(): CloudStatus { return readJson<CloudStatus>(STATUS_KEY, {}); }
function patchStatus(p: Partial<CloudStatus>) { writeJson(STATUS_KEY, { ...readCloudStatus(), ...p }); emit(); }
type Synced = Record<string, number>;
function readSynced(): Synced { return readJson<Synced>(SYNCED_KEY, {}); }
function markSynced(id: string, updatedAt: number) {
  const s = readSynced();
  s[String(id)] = Math.max(Number(s[String(id)] ?? 0), Number(updatedAt ?? 0));
  writeJson(SYNCED_KEY, s);
}

export function queueCloudSave(id: string) {
  try {
    const hit = allLocalClients().find((c) => String(c.id) === String(id));
    if (isPurgedClient(id, hit?.company, hit?.fullName)) { applyLocalTestPurge(); return; }
  } catch {
    if (isPurgedClient(id)) { applyLocalTestPurge(); return; }
  }
  const list = readCloudQueue().filter((q) => !(q.kind === "save" && String(q.id) === String(id)));
  // A new save after a delete means the client exists again.
  const kept = list.filter((q) => !(q.kind === "delete" && String(q.id) === String(id)));
  kept.push({ kind: "save", id: String(id), at: Date.now() });
  writeCloudQueue(kept);
  void syncCloud("save");
}
export function queueCloudDelete(id: string) {
  const list = readCloudQueue().filter((q) => String(q.id) !== String(id));
  list.push({ kind: "delete", id: String(id), at: Date.now() });
  writeCloudQueue(list);
  void syncCloud("delete");
}

async function cloudCall(body: Record<string, unknown>, timeoutMs = TIMEOUT_MS): Promise<Record<string, unknown>> {
  const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = window.setTimeout(() => { try { ctrl?.abort(); } catch { /* ignore */ } }, timeoutMs);
  try {
    const res = await fetch(CLOUD_URL, {
      method: "POST",
      headers: { "content-type": "application/json", "x-fussga-team": TEAM_CODE },
      body: JSON.stringify(body),
      signal: ctrl?.signal,
      cache: "no-store",
    });
    const text = await res.text();
    let data: Record<string, unknown> = {};
    try { data = JSON.parse(text); } catch { data = { error: text.slice(0, 200) }; }
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${String(data.error ?? "")}`);
    return data;
  } finally {
    window.clearTimeout(timer);
  }
}

// ---- Local sources -----------------------------------------------------------------------------
type Row = Record<string, unknown>;
function allLocalClients(): Client[] {
  const map = new Map<string, Client>();
  const add = (c: Client | undefined) => {
    if (!c || c.id === undefined || c.id === null) return;
    const k = String(c.id);
    const cur = map.get(k);
    if (!cur || Number(c.updatedAt ?? 0) >= Number(cur.updatedAt ?? 0)) {
      map.set(k, cur && !c.cardFront && cur.cardFront ? { ...c, cardFront: cur.cardFront, cardBack: c.cardBack ?? cur.cardBack } : c);
    }
  };
  try { readSnapshotRows<Client>("clients").forEach(add); } catch { /* ignore */ }
  try { readPending().forEach((p) => add(p.client)); } catch { /* ignore */ }
  return [...map.values()];
}
function allLocalOrders(): OrderLine[] {
  const map = new Map<string, OrderLine>();
  try { readSnapshotRows<OrderLine>("orders").forEach((o) => { if (o?.id) map.set(String(o.id), o); }); } catch { /* ignore */ }
  try { readPending().forEach((p) => (p.orders ?? []).forEach((o) => { if (o?.id) map.set(String(o.id), o); })); } catch { /* ignore */ }
  return [...map.values()];
}

async function withTimeout<T>(p: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: number | undefined;
  try {
    return await Promise.race([p, new Promise<undefined>((r) => { timer = window.setTimeout(() => r(undefined), ms); })]);
  } catch {
    return undefined;
  } finally {
    if (timer) window.clearTimeout(timer);
  }
}
async function dbClients(): Promise<Client[]> {
  const { db } = await import("./db");
  return (await withTimeout(db.clients.toArray(), 3000)) ?? [];
}
async function dbOrders(): Promise<OrderLine[]> {
  const { db } = await import("./db");
  return (await withTimeout(db.orders.toArray(), 3000)) ?? [];
}

/** Everything this device knows about clients (union of DB, snapshot, migrated backup, pending). */
export async function collectLocalRecords(): Promise<{ clients: Client[]; orders: OrderLine[] }> {
  const cmap = new Map<string, Client>();
  const omap = new Map<string, OrderLine>();
  // Build 20: in Lockdown fallback mode the DB is the in-memory fallback, already mirrored to the
  // localStorage snapshot; skip it so a hanging open never delays the cloud upload.
  const skipDb = fallbackActive();
  const dbC = skipDb ? [] : await dbClients();
  const dbO = skipDb ? [] : await dbOrders();
  for (const c of [...dbC, ...allLocalClients()]) {
    if (!c || c.id === undefined || c.id === null) continue;
    const k = String(c.id);
    const cur = cmap.get(k);
    if (!cur || Number(c.updatedAt ?? 0) >= Number(cur.updatedAt ?? 0)) {
      cmap.set(k, cur && !c.cardFront && cur.cardFront ? { ...c, cardFront: cur.cardFront, cardBack: c.cardBack ?? cur.cardBack } : c);
    } else if (cur && !cur.cardFront && c.cardFront) {
      cmap.set(k, { ...cur, cardFront: c.cardFront, cardBack: cur.cardBack ?? c.cardBack });
    }
  }
  for (const o of [...dbO, ...allLocalOrders()]) if (o?.id) omap.set(String(o.id), o);
  let deleted = new Set<string>();
  try { deleted = readDeletedIds(); } catch { /* ignore */ }
  const clients = [...cmap.values()].filter((c) => !deleted.has(String(c.id)));
  const orders = [...omap.values()].filter((o) => !deleted.has(String(o.clientId)));
  return { clients, orders };
}

// ---- Photos ------------------------------------------------------------------------------------
async function photoForCloud(value: unknown): Promise<string | null> {
  if (!value) return null;
  try {
    const out = await compressForStorage(value as never, 1600, 0.8);
    return typeof out === "string" && out.startsWith("data:") ? out : null;
  } catch {
    return typeof value === "string" && value.startsWith("data:") ? value : null;
  }
}

// ---- Push --------------------------------------------------------------------------------------
type SaveResult = { id: string | null; status: string; error?: string };

async function pushItems(items: { client: Client; orders: OrderLine[] }[]): Promise<Map<string, SaveResult>> {
  const out = new Map<string, SaveResult>();
  // Send in small batches so a big photo set does not make one huge request.
  for (let i = 0; i < items.length; i += 3) {
    const chunk = items.slice(i, i + 3);
    const payload = [];
    for (const item of chunk) {
      const c = item.client;
      const photos = { front: await photoForCloud(c.cardFront), back: await photoForCloud(c.cardBack) };
      const { cardFront: _f, cardBack: _b, cardFrontPdf: _fp, cardBackPdf: _bp, ...rest } = c as unknown as Row;
      payload.push({ client: rest, orders: item.orders, photos });
    }
    const res = await cloudCall({ action: "save", items: payload }, 60000);
    const results = (res.results as SaveResult[]) ?? [];
    for (const item of chunk) {
      const id = String(item.client.id);
      const r = results.find((x) => String(x.id) === id);
      out.set(id, r ?? { id, status: "error", error: String(res.error ?? "no result") });
    }
  }
  return out;
}

let syncing = false;
/** Upload queued saves/deletes in one batch. Returns number left in queue. */
export async function syncCloud(reason = "manual"): Promise<number> {
  if (syncing) return readCloudQueue().length;
  syncing = true;
  try {
    const queue = readCloudQueue();
    if (!queue.length) return 0;
    const done = new Set<string>();
    let anyOk = false;
    let lastErr = "";
    const saves = queue.filter((q) => q.kind === "save");
    const deletes = queue.filter((q) => q.kind === "delete");
    if (saves.length) {
      try {
        const local = await collectLocalRecords();
        const byId = new Map(local.clients.map((c) => [String(c.id), c]));
        const items: { client: Client; orders: OrderLine[] }[] = [];
        for (const q of saves) {
          const client = byId.get(String(q.id));
          if (!client) {
            // Deleted locally: drop. Otherwise keep queued (a local read may have failed temporarily).
            if (readDeletedIds().has(String(q.id)) || isPurgedClient(q.id)) done.add(`save:${q.id}`);
            continue;
          }
          if (isPurgedClient(client.id, client.company, client.fullName)) { done.add(`save:${q.id}`); applyLocalTestPurge(); continue; }
          items.push({ client, orders: local.orders.filter((o) => String(o.clientId) === String(q.id)) });
        }
        if (items.length) {
          const results = await pushItems(items);
          for (const item of items) {
            const id = String(item.client.id);
            const r = results.get(id);
            if (r && (r.status === "saved" || r.status === "stale" || r.status === "purged")) {
              done.add(`save:${id}`);
              anyOk = true;
              markSynced(id, Number(item.client.updatedAt ?? 0));
            } else {
              lastErr = r?.error ?? "save failed";
            }
          }
        }
      } catch (error) {
        lastErr = error instanceof Error ? error.message : String(error);
      }
    }
    for (const q of deletes) {
      try {
        await cloudCall({ action: "delete", id: q.id, updatedAt: q.at });
        done.add(`delete:${q.id}`);
        anyOk = true;
      } catch (error) {
        lastErr = error instanceof Error ? error.message : String(error);
      }
    }
    const left = readCloudQueue().filter((q) => !done.has(`${q.kind}:${q.id}`)).map((q) => ({ ...q, tries: (q.tries ?? 0) + 1, lastError: lastErr || q.lastError }));
    writeCloudQueue(left);
    if (anyOk) patchStatus({ lastOkAt: Date.now(), lastError: left.length ? lastErr : undefined });
    else if (lastErr) patchStatus({ lastError: lastErr, lastErrorAt: Date.now() });
    ocrLog(`sync: upload (${reason}) done ${done.size}, left ${left.length}${lastErr ? ", error " + lastErr : ""}`);
    return left.length;
  } finally {
    syncing = false;
  }
}

// ---- Pull --------------------------------------------------------------------------------------
type CloudListClient = Client & { deleted?: boolean; cloudUpdatedAt?: string };
let pulling = false;
/** Download all cloud clients and merge them into the local snapshot (add/update only; cloud tombstones become local tombstones). */
export async function pullCloud(reason = "manual"): Promise<boolean> {
  if (pulling) return false;
  pulling = true;
  try {
    const res = await cloudCall({ action: "list" });
    const incomingPurge = Array.isArray(res.purgedIds) ? (res.purgedIds as string[]) : [];
    if (incomingPurge.length) replacePurgedCache(incomingPurge);
    applyLocalTestPurge();
    const clients = (res.clients as CloudListClient[]) ?? [];
    const orders = (res.orders as OrderLine[]) ?? [];
    const cloudDeleted = new Set(clients.filter((c) => c.deleted).map((c) => String(c.id)));
    const live = clients.filter((c) => !c.deleted).map((c) => { const { deleted: _d, cloudUpdatedAt: _u, ...rest } = c; return rest as Client; });
    const localDeleted = readDeletedIds();
    const queuedDeletes = new Set(readCloudQueue().filter((q) => q.kind === "delete").map((q) => String(q.id)));
    const queuedSaves = new Set(readCloudQueue().filter((q) => q.kind === "save").map((q) => String(q.id)));
    const toStore = live.filter((c) => !localDeleted.has(String(c.id)) && !queuedDeletes.has(String(c.id)) && !isPurgedClient(c.id, c.company, c.fullName));
    // Cloud rows carry no photo data (photos live in Storage): keep the local photo copies.
    const localPhotos = new Map<string, Client>();
    for (const c of allLocalClients()) if (c.cardFront || c.cardBack) localPhotos.set(String(c.id), c);
    const merged = toStore.map((c) => {
      const lp = localPhotos.get(String(c.id));
      return lp ? { ...c, cardFront: c.cardFront ?? lp.cardFront, cardBack: c.cardBack ?? lp.cardBack } : c;
    });
    if (merged.length) upsertSnapshotRows("clients", merged as unknown as Row[]);
    // Orders: only fill clients whose local orders are absent and that have no queued local save.
    // Orders of a client are replaced by the cloud set only when the cloud copy of that client is newer
    // than the local copy (or the device has no orders for it) and there is no local save waiting to upload.
    const localOrders = allLocalOrders();
    const haveOrders = new Set(localOrders.map((o) => String(o.clientId)));
    const localClientAt = new Map<string, number>();
    for (const c of allLocalClients()) localClientAt.set(String(c.id), Number(c.updatedAt ?? 0));
    const cloudClientAt = new Map<string, number>();
    for (const c of toStore) cloudClientAt.set(String(c.id), Number(c.updatedAt ?? 0));
    const byClient = new Map<string, OrderLine[]>();
    for (const o of orders) {
      const cid = String(o.clientId);
      if (!cloudClientAt.has(cid) || queuedSaves.has(cid)) continue;
      const cloudNewer = (cloudClientAt.get(cid) ?? 0) > (localClientAt.get(cid) ?? 0);
      if (haveOrders.has(cid) && !cloudNewer) continue;
      byClient.set(cid, [...(byClient.get(cid) ?? []), o]);
    }
    for (const [cid, list] of byClient) replaceSnapshotOrders(cid, list as unknown as Row[]);
    // Build 20b: a cloud "deleted" flag only means "this client is hidden in the shared cloud list".
    // It must NEVER create a local tombstone: local copies stay on the device and stay visible.
    // (Only a delete done on this device records a local tombstone.)
    void cloudDeleted;
    // Best effort: mirror into IndexedDB when it works (normal mode).
    try {
      const { db } = await import("./db");
      await withTimeout(db.transaction("rw", db.clients, db.orders, async () => {
        for (const c of merged) {
          const ex = await db.clients.get(c.id);
          if (ex && Number(ex.updatedAt ?? 0) > Number(c.updatedAt ?? 0)) continue;
          await db.clients.put(ex && !c.cardFront && ex.cardFront ? { ...c, cardFront: ex.cardFront, cardBack: ex.cardBack } : c);
        }
        for (const [cid, list] of byClient) { await db.orders.where("clientId").equals(cid).delete(); await db.orders.bulkPut(list); }
      }), 4000);
    } catch { /* ignore */ }
    // Clients that came from the cloud (and have no local change waiting) count as saved in the cloud.
    for (const c of live) if (!queuedSaves.has(String(c.id))) markSynced(String(c.id), Number(c.updatedAt ?? 0));
    patchStatus({ lastPullAt: Date.now(), cloudClients: live.length });
    ocrLog(`sync: pull (${reason}) ${live.length} clients, ${cloudDeleted.size} deleted`);
    emit();
    return true;
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    patchStatus({ lastError: msg, lastErrorAt: Date.now() });
    ocrLog(`sync: pull failed ${msg}`);
    return false;
  } finally {
    pulling = false;
  }
}

/** Client page: fetch one client (with photos) from the cloud and cache it locally. */
export async function fetchCloudClient(id: string): Promise<{ client: Client | null; orders: OrderLine[]; deleted: boolean }> {
  try {
    const res = await cloudCall({ action: "get", id });
    if (res.purged || isPurgedClient(id)) { applyLocalTestPurge(); return { client: null, orders: [], deleted: true }; }
    const c = res.client as CloudListClient | null;
    if (!c) return { client: null, orders: [], deleted: false };
    if (c.deleted) return { client: null, orders: [], deleted: true };
    if (isPurgedClient(c.id, c.company, c.fullName)) { applyLocalTestPurge(); return { client: null, orders: [], deleted: true }; }
    const photos = (res.photos as { front?: string | null; back?: string | null }) ?? {};
    const { deleted: _d, ...rest } = c;
    const client = { ...rest, cardFront: photos.front ?? rest.cardFront ?? null, cardBack: photos.back ?? rest.cardBack ?? null } as Client;
    if (!readDeletedIds().has(String(id))) {
      upsertSnapshotRows("clients", [client as unknown as Row]);
      const orders = (res.orders as OrderLine[]) ?? [];
      if (orders.length) replaceSnapshotOrders(String(id), orders as unknown as Row[]);
      emit();
    }
    return { client, orders: (res.orders as OrderLine[]) ?? [], deleted: false };
  } catch {
    return { client: null, orders: [], deleted: false };
  }
}

// ---- First-open migration ----------------------------------------------------------------------
/** Upload every local client that the cloud does not have (or has older). Never deletes anything locally. */
export async function migrateLocalToCloud(): Promise<number> {
  const local = await collectLocalRecords();
  const synced = readSynced();
  const queued = new Set(readCloudQueue().map((q) => String(q.id)));
  const todo = local.clients.filter((c) => !queued.has(String(c.id)) && !isPurgedClient(c.id, c.company, c.fullName) && Number(synced[String(c.id)] ?? -1) < Number(c.updatedAt ?? 0));
  if (!todo.length) { patchStatus({ migratedAt: readCloudStatus().migratedAt ?? Date.now() }); return 0; }
  const q = readCloudQueue();
  for (const c of todo) q.push({ kind: "save", id: String(c.id), at: Date.now() });
  writeCloudQueue(q);
  ocrLog(`sync: queued ${todo.length} local clients for upload`);
  const left = await syncCloud("migrate");
  if (!left) patchStatus({ migratedAt: Date.now() });
  return todo.length;
}

let started = false;
export function startCloudSync() {
  if (started) return;
  started = true;
  applyLocalTestPurge();
  const run = async (reason: string) => {
    applyLocalTestPurge();
    await pullCloud(reason);
    await syncCloud(reason);
    await migrateLocalToCloud();
  };
  window.setTimeout(() => { void run("boot"); }, 800);
  window.addEventListener("online", () => { void run("online"); });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void run("visible"); });
  window.setInterval(() => { if (readCloudQueue().length) void syncCloud("interval"); }, 30000);
  window.setInterval(() => { void pullCloud("interval"); }, 60000);
}

export type CloudItemState = "saved" | "pending" | "failed";
export function cloudStateFor(id: string): CloudItemState {
  const q = readCloudQueue().find((x) => String(x.id) === String(id));
  if (!q) {
    const s = readSynced();
    return s[String(id)] !== undefined ? "saved" : "pending";
  }
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  return (q.tries ?? 0) > 0 && q.lastError && !offline ? "failed" : "pending";
}

// ---- Build 20k: everything, for the all-clients report ---------------------------------------------
/**
 * Read-only: every client on the server merged with this device's own records (newer updatedAt wins).
 * Nothing is written to the device or the server. `serverOk` is false when the server could not be reached
 * (the report is then built from the device only).
 */
export async function collectAllForReport(): Promise<{ clients: Client[]; orders: OrderLine[]; serverOk: boolean; serverCount: number; localCount: number }> {
  const local = await collectLocalRecords();
  let serverClients: Client[] = [];
  let serverOrders: OrderLine[] = [];
  let serverOk = false;
  try {
    const res = await cloudCall({ action: "list" }, 20000);
    const incomingPurge = Array.isArray(res.purgedIds) ? (res.purgedIds as string[]) : [];
    if (incomingPurge.length) replacePurgedCache(incomingPurge);
    const rows = (res.clients as CloudListClient[]) ?? [];
    serverClients = rows.filter((c) => !c.deleted).map((c) => { const { deleted: _d, cloudUpdatedAt: _u, ...rest } = c; return rest as Client; });
    serverOrders = (res.orders as OrderLine[]) ?? [];
    serverOk = true;
  } catch (error) {
    ocrLog(`report: server list failed ${error instanceof Error ? error.message : String(error)}`);
  }
  let deleted = new Set<string>();
  try { deleted = readDeletedIds(); } catch { /* ignore */ }
  const cmap = new Map<string, Client>();
  const from = new Map<string, "server" | "local">();
  for (const c of serverClients) {
    if (c?.id === undefined || c.id === null) continue;
    const k = String(c.id);
    if (deleted.has(k) || isPurgedClient(c.id, c.company, c.fullName)) continue;
    cmap.set(k, c);
    from.set(k, "server");
  }
  for (const c of local.clients) {
    const k = String(c.id);
    if (isPurgedClient(c.id, c.company, c.fullName)) continue;
    const cur = cmap.get(k);
    if (!cur || Number(c.updatedAt ?? 0) >= Number(cur.updatedAt ?? 0)) { cmap.set(k, c); from.set(k, "local"); }
  }
  const byClient = (list: OrderLine[]) => {
    const m = new Map<string, OrderLine[]>();
    for (const o of list) { const k = String(o.clientId); m.set(k, [...(m.get(k) ?? []), o]); }
    return m;
  };
  const sOrders = byClient(serverOrders);
  const lOrders = byClient(local.orders);
  const orders: OrderLine[] = [];
  for (const k of cmap.keys()) {
    const first = from.get(k) === "local" ? lOrders.get(k) : sOrders.get(k);
    const second = from.get(k) === "local" ? sOrders.get(k) : lOrders.get(k);
    orders.push(...((first && first.length ? first : second) ?? []));
  }
  return { clients: [...cmap.values()], orders, serverOk, serverCount: serverClients.length, localCount: local.clients.length };
}
