/**
 * Build 20c+: known test/demo client records that must never reappear or be re-uploaded.
 * The server holds the same list in fussga_purged_ids; this copy lets a device purge them
 * locally even before the next pull (and refuse to queue a save).
 *
 * Build 20i: purge is by EXACT ID ONLY (this list + the server's fussga_purged_ids). It never looks at
 * what the user typed: company/contact-name fingerprints (Flow19, Cape Citrus/Thabo, ...) silently dropped a
 * real client that Amir saved on 5 Dec, so they are gone. ALDAWLYA (e3ea3ed9-…) is on the id list only.
 */
import { markClientDeleted, removeFromFallbackSnapshot, readSnapshotRows, readDeletedIds } from "./lsStore";
import { removePendingClient, readPending, writePending } from "./saveStore";
import { ocrLog } from "./ocrDebug";

export const PURGED_IDS: readonly string[] = [
  "e3ea3ed9-db3a-4541-bd9c-d3bb493a0a70",
  "a4904ba5-0a15-4cdf-9c3d-a3c4eb650407",
  "b87f3459-637b-4b77-b4b1-8ad1f256842d",
  "eee5a531-3765-4493-a3f9-4f8171a2e094",
  "7e4f52bd-d668-4fb6-a996-e23f1f16a259",
  "a874bb37-de8d-4aa0-a23b-948eade87e5a",
  "8c4fc00a-8f59-42fc-83ce-143ac3bfaf37",
  "df60503c-3e14-4d15-9565-0548b6bc89c5",
  "a1eb3c55-c150-4225-be24-895a7714c4d8",
  "cef6b495-060f-4476-9d36-a5a1d4598205",
  "eb935ade-a7fc-4b6d-963d-d13634a8c3d2",
  "8946379a-405c-4ca9-bf40-a851ecb678a3",
  "c5f474d6-6d5a-4a50-8517-d29ef318d4f9",
  "c864a341-0efe-4b9b-8bb5-5f33ee28220f",
  "ls-fallback-0",
  "ls-fallback-1",
  "ls-fallback-2",
  "b16-pending-0",
  "b16-pending-1",
  "b16-pending-2",
  "cloud-test-1",
  "7550fe02-c743-4c28-a27d-d913a8bc1a2b",
  "652e5ca6-54e9-48c7-8d32-8628c9dfa187",
  "38d68034-89e3-4aea-ab50-f4742b47af1f",
  "e02c1d88-da39-432c-9b55-f16ccca19969",
  "dc683cbd-f186-4a37-ac91-54afa0266637",
];

const PURGED_CACHE_KEY = "fussga-purged-ids";
const CLOUD_QUEUE_KEY = "fussga-cloud-queue";

export function readPurgedCache(): Set<string> {
  const out = new Set<string>(PURGED_IDS);
  try {
    const raw = localStorage.getItem(PURGED_CACHE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (Array.isArray(list)) for (const id of list) if (id) out.add(String(id));
  } catch { /* ignore */ }
  return out;
}

/** Build 20i: the server list is the authority; replace the cache so an id wrongly added by an older build drops out. */
export function replacePurgedCache(ids: string[]) {
  const all = new Set<string>(PURGED_IDS);
  for (const id of ids) if (id) all.add(String(id));
  try { localStorage.setItem(PURGED_CACHE_KEY, JSON.stringify([...all])); } catch { /* ignore */ }
  return all;
}

export function mergePurgedCache(ids: string[]) {
  const all = readPurgedCache();
  for (const id of ids) if (id) all.add(String(id));
  try { localStorage.setItem(PURGED_CACHE_KEY, JSON.stringify([...all])); } catch { /* ignore */ }
  return all;
}

/** True only for ids on the purge list (built-in + server) or the old test-id prefixes. Never looks at company/name. */
export function isPurgedClient(id: unknown, _company?: unknown, _fullName?: unknown): boolean {
  const cid = id === undefined || id === null ? "" : String(id);
  if (!cid) return false;
  if (readPurgedCache().has(cid)) return true;
  if (/^(ls-fallback-|b16-pending-|cloud-test-)/i.test(cid)) return true;
  return false;
}

function dropFromCloudQueue(ids: Set<string>) {
  try {
    const raw = localStorage.getItem(CLOUD_QUEUE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return;
    const kept = list.filter((q: { id?: string }) => !ids.has(String(q?.id ?? "")));
    if (kept.length !== list.length) localStorage.setItem(CLOUD_QUEUE_KEY, JSON.stringify(kept));
  } catch { /* ignore */ }
}

const BACKUP_KEY = "fussga-purged-backup";
/** Build 20i: keep a small text-only copy (no photos) of anything the purge removes, so a wrong purge is recoverable. */
function backupBeforePurge(ids: Set<string>) {
  try {
    const rows = readSnapshotRows<Record<string, unknown>>("clients").filter((c) => ids.has(String(c.id)));
    const pend = readPending().filter((p) => ids.has(String(p.client?.id))).map((p) => p.client as unknown as Record<string, unknown>);
    const fresh = [...rows, ...pend].map((c) => { const { cardFront: _a, cardBack: _b, cardFrontPdf: _c, cardBackPdf: _d, ...rest } = c as Record<string, unknown>; return { ...rest, purgedAt: Date.now() }; });
    if (!fresh.length) return;
    let old: unknown[] = [];
    try { const x = JSON.parse(localStorage.getItem(BACKUP_KEY) ?? "[]"); if (Array.isArray(x)) old = x; } catch { /* ignore */ }
    const seen = new Set(fresh.map((c) => String((c as { id?: unknown }).id)));
    const merged = [...old.filter((c) => !seen.has(String((c as { id?: unknown })?.id))), ...fresh].slice(-30);
    localStorage.setItem(BACKUP_KEY, JSON.stringify(merged));
  } catch { /* ignore */ }
}

/**
 * Remove every known test/demo client from this device: tombstone, drop snapshot/pending/queue
 * copies, and best-effort IndexedDB delete. Idempotent.
 */
export function applyLocalTestPurge(): number {
  const ids = new Set<string>(readPurgedCache());
  const consider = (id: unknown, company?: unknown, fullName?: unknown) => {
    if (isPurgedClient(id, company, fullName)) ids.add(String(id));
  };
  try { for (const c of readSnapshotRows<{ id?: string; company?: string; fullName?: string }>("clients")) consider(c.id, c.company, c.fullName); } catch { /* ignore */ }
  try { for (const p of readPending()) consider(p.client?.id, p.client?.company, p.client?.fullName); } catch { /* ignore */ }
  if (!ids.size) return 0;
  let already = new Set<string>();
  try { already = readDeletedIds(); } catch { /* ignore */ }
  backupBeforePurge(ids);
  let n = 0;
  for (const id of ids) {
    try { markClientDeleted(id); } catch { /* ignore */ }
    try { removeFromFallbackSnapshot(id); } catch { /* ignore */ }
    try { removePendingClient(id); } catch { /* ignore */ }
    if (!already.has(String(id))) n++;
  }
  dropFromCloudQueue(ids);
  try { mergePurgedCache([...ids]); } catch { /* ignore */ }
  void import("./db").then(async ({ db }) => {
    for (const id of ids) {
      try { await db.orders.where("clientId").equals(id).delete(); } catch { /* ignore */ }
      try { await db.clients.delete(id); } catch { /* ignore */ }
    }
  }).catch(() => undefined);
  if (n) ocrLog(`purge: removed ${n} test/demo clients from this device`);
  return n;
}

/** Filter a pending queue write so a test record is never re-queued. */
export function filterPendingOfPurge() {
  try {
    const list = readPending();
    const kept = list.filter((p) => !isPurgedClient(p.client?.id, p.client?.company, p.client?.fullName));
    if (kept.length !== list.length) writePending(kept);
  } catch { /* ignore */ }
}
