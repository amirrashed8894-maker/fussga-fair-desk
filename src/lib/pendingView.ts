import { useEffect, useState } from "react";
import { readPending } from "./saveStore";
import type { Client, OrderLine } from "./types";

/**
 * Clients whose save could not reach IndexedDB are kept in the localStorage pending queue.
 * These helpers merge them into the clients list / client page so they are visible and printable.
 */
export function usePendingSaves() {
  const [list, setList] = useState(() => readPending());
  useEffect(() => {
    const refresh = () => setList(readPending());
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 5000);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
  }, []);
  return list;
}

export function mergePendingClients(stored: Client[] | undefined, pending: ReturnType<typeof readPending>, fairId?: string): Client[] {
  const map = new Map<string, Client>();
  for (const c of stored ?? []) map.set(c.id, c);
  for (const p of pending) {
    const current = map.get(p.client.id);
    if (!current || (p.client.updatedAt ?? 0) >= (current.updatedAt ?? 0)) {
      map.set(p.client.id, current && !p.client.cardFront && current.cardFront ? { ...p.client, cardFront: current.cardFront } : p.client);
    }
  }
  const all = [...map.values()];
  return fairId ? all.filter((c) => c.fairId === fairId) : all;
}

export function pendingOrdersFor(pending: ReturnType<typeof readPending>, clientId: string | undefined): OrderLine[] | null {
  if (!clientId) return null;
  const hit = pending.find((p) => p.client.id === clientId);
  return hit ? hit.orders : null;
}
