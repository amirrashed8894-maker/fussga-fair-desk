import { useEffect, useState } from "react";
import { readPending } from "./saveStore";
import { onSnapshotRestored, readDeletedIds, readFallbackRows } from "./lsStore";
import { applyLocalTestPurge, isPurgedClient } from "./testPurge";
applyLocalTestPurge();
import type { Client, OrderLine } from "./types";
import type { PendingSave } from "./saveStore";

/**
 * Clients whose save could not reach IndexedDB are kept in the localStorage pending queue.
 * These helpers merge them into the clients list / client page so they are visible and printable.
 */
type PendingLike = PendingSave;

/** Pending queue + localStorage fallback snapshot (fallback rows lose to newer pending copies). */
function readPendingAndFallback(): PendingLike[] {
  let pending: PendingLike[] = [];
  try { pending = readPending() as PendingLike[]; } catch { pending = []; }
  let fallbackClients: Client[] = [];
  let fallbackOrders: OrderLine[] = [];
  try { fallbackClients = readFallbackRows<Client>("clients"); } catch { /* ignore */ }
  try { fallbackOrders = readFallbackRows<OrderLine>("orders"); } catch { /* ignore */ }
  // Build 19b: compare ids as strings (Dexie auto ids are numbers, older builds may have stored either).
  const ids = new Set(pending.map((p) => String(p.client?.id)));
  const cid = (c: Client) => String(c.id);
  const extra = fallbackClients
    .filter((c) => c && c.id !== undefined && c.id !== null && !ids.has(cid(c)))
    .map((c) => ({ client: c, orders: fallbackOrders.filter((o) => o && String(o.clientId) === cid(c)), queuedAt: c.updatedAt ?? 0 }) as PendingSave);
  let deleted = new Set<string>();
  try { deleted = readDeletedIds(); } catch { /* ignore */ }
  return [...pending.filter((p) => p && p.client), ...extra].filter((p) => !deleted.has(String(p.client.id)) && !isPurgedClient(p.client.id, p.client.company, p.client.fullName));
}

export function usePendingSaves() {
  const [list, setList] = useState<PendingLike[]>(() => readPendingAndFallback());
  useEffect(() => {
    const refresh = () => setList(readPendingAndFallback());
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    const unsub = onSnapshotRestored(refresh);
    let unsubCloud = () => {};
    void import("./cloud").then((m) => { unsubCloud = m.onCloudChange(refresh); }).catch(() => undefined);
    const timer = window.setInterval(refresh, 5000);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
      unsub();
      unsubCloud();
      window.clearInterval(timer);
    };
  }, []);
  return list;
}

export function mergePendingClients(stored: Client[] | undefined, pending: ReturnType<typeof readPending>, fairId?: string): Client[] {
  const map = new Map<string, Client>();
  // Build 19b: union by string id. Sources can only add or update (newer updatedAt wins), never remove.
  for (const c of stored ?? []) if (c && c.id !== undefined && c.id !== null) map.set(String(c.id), c);
  for (const p of pending) {
    if (!p?.client || p.client.id === undefined || p.client.id === null) continue;
    const key = String(p.client.id);
    const current = map.get(key);
    if (!current || (p.client.updatedAt ?? 0) >= (current.updatedAt ?? 0)) {
      map.set(key, current && !p.client.cardFront && current.cardFront ? { ...p.client, cardFront: current.cardFront } : p.client);
    }
  }
  let deleted = new Set<string>();
  try { deleted = readDeletedIds(); } catch { /* ignore */ }
  const all = [...map.values()].filter((c) => !deleted.has(String(c.id)) && !isPurgedClient(c.id, c.company, c.fullName));
  return fairId ? all.filter((c) => c.fairId === fairId) : all;
}

export function pendingOrdersFor(pending: ReturnType<typeof readPending>, clientId: string | undefined): OrderLine[] | null {
  if (!clientId) return null;
  const hit = pending.find((p) => p.client.id === clientId);
  return hit ? hit.orders : null;
}
