import Dexie, { type Table } from "dexie";
import { fallbackIdbDeps } from "./storageBoot";
import { createGuardedFactory, createGuardedKeyRange } from "./idbGuard";
import type { Client, Fair, OrderLine, Product, ReportRecord, SettingRow } from "./types";

function dbDeps() {
  if (fallbackIdbDeps) return { indexedDB: fallbackIdbDeps.indexedDB, IDBKeyRange: fallbackIdbDeps.IDBKeyRange };
  let native: IDBFactory | undefined;
  try { native = globalThis.indexedDB; } catch { native = undefined; }
  // Guarded factory: if the native open hangs or fails asynchronously, it serves the in-memory fallback.
  let nativeKR: typeof IDBKeyRange | undefined;
  try { nativeKR = globalThis.IDBKeyRange; } catch { nativeKR = undefined; }
  return { indexedDB: createGuardedFactory(native), IDBKeyRange: createGuardedKeyRange(nativeKR) };
}

export class FussgaDB extends Dexie {
  fairs!: Table<Fair, string>;
  clients!: Table<Client, string>;
  orders!: Table<OrderLine, string>;
  products!: Table<Product, string>;
  reports!: Table<ReportRecord, string>;
  settings!: Table<SettingRow, string>;

  constructor() {
    super("fussga-agrofoods", dbDeps());
    this.version(1).stores({
      fairs: "id, createdAt",
      clients: "id, fairId, updatedAt",
      orders: "id, clientId, fairId",
      products: "id, category",
      reports: "id, fairId, clientId, createdAt",
      settings: "key",
    });
  }
}

export const db = new FussgaDB();

export const uid = () => {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch {
    /* fall through */
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
};
