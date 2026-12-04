import Dexie, { type Table } from "dexie";
import { fallbackIdbDeps } from "./storageBoot";
import type { Client, Fair, OrderLine, Product, ReportRecord, SettingRow } from "./types";

export class FussgaDB extends Dexie {
  fairs!: Table<Fair, string>;
  clients!: Table<Client, string>;
  orders!: Table<OrderLine, string>;
  products!: Table<Product, string>;
  reports!: Table<ReportRecord, string>;
  settings!: Table<SettingRow, string>;

  constructor() {
    super("fussga-agrofoods", fallbackIdbDeps ? { indexedDB: fallbackIdbDeps.indexedDB, IDBKeyRange: fallbackIdbDeps.IDBKeyRange } : undefined);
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
