/**
 * Build 20c: known test/demo client records that must never reappear or be re-uploaded.
 * The server holds the same list in fussga_purged_ids; this copy lets a device purge them
 * locally even before the next cloud pull (and refuse to queue a save).
 *
 * The real client ALDAWLYA / FOR IMPORT & SUPPLIES is never matched.
 */
import { markClientDeleted, removeFromFallbackSnapshot, readSnapshotRows, readDeletedIds } from "./lsStore";
import { removePendingClient, readPending, writePending } from "./saveStore";
import { ocrLog } from "./ocrDebug";

export const KEEP_CLIENT_ID = "e3ea3ed9-db3a-4541-bd9c-d3bb493a0a70";

export const PURGED_IDS: readonly string[] = [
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

function fold(s: string) {
  return (s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

export function readPurgedCache(): Set<string> {
  const out = new Set<string>(PURGED_IDS);
  try {
    const raw = localStorage.getItem(PURGED_CACHE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (Array.isArray(list)) for (const id of list) if (id && String(id) !== KEEP_CLIENT_ID) out.add(String(id));
  } catch { /* ignore */ }
  out.delete(KEEP_CLIENT_ID);
  return out;
}

export function mergePurgedCache(ids: string[]) {
  const all = readPurgedCache();
  for (const id of ids) if (id && String(id) !== KEEP_CLIENT_ID) all.add(String(id));
  try { localStorage.setItem(PURGED_CACHE_KEY, JSON.stringify([...all])); } catch { /* ignore */ }
  return all;
}

/** True for known test ids and for the demo-card / Flow19 fingerprints. Never true for the kept real client. */
export function isPurgedClient(id: unknown, company?: unknown, fullName?: unknown): boolean {
  const cid = id === undefined || id === null ? "" : String(id);
  if (!cid || cid === KEEP_CLIENT_ID) return false;
  if (readPurgedCache().has(cid)) return true;
  if (/^(ls-fallback-|b16-pending-|cloud-test-)/i.test(cid)) return true;
  const co = fold(String(company ?? ""));
  const name = fold(String(fullName ?? ""));
  if (/^flow19(\s|$)/.test(co) || /\bflow19\s+(hang|throw|normal)\b/.test(co)) return true;
  if (/^ls fallback\b/.test(co) || /^b16 pending\b/.test(co) || /^edited19\s/.test(co)) return true;
  if (co === "cloud test co") return true;
  if (co.includes("cape citrus trading") && name.includes("thabo m. van der berg")) return true;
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

/**
 * Remove every known test/demo client from this device: tombstone, drop snapshot/pending/queue
 * copies, and best-effort IndexedDB delete. Idempotent. Never touches the kept real client.
 */
export function applyLocalTestPurge(): number {
  const ids = new Set<string>(readPurgedCache());
  const consider = (id: unknown, company?: unknown, fullName?: unknown) => {
    if (isPurgedClient(id, company, fullName) && String(id) !== KEEP_CLIENT_ID) ids.add(String(id));
  };
  try { for (const c of readSnapshotRows<{ id?: string; company?: string; fullName?: string }>("clients")) consider(c.id, c.company, c.fullName); } catch { /* ignore */ }
  try { for (const p of readPending()) consider(p.client?.id, p.client?.company, p.client?.fullName); } catch { /* ignore */ }
  ids.delete(KEEP_CLIENT_ID);
  if (!ids.size) return 0;
  let already = new Set<string>();
  try { already = readDeletedIds(); } catch { /* ignore */ }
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
