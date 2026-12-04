import Dexie, { type Table } from "dexie";
import type { Client, Fair, OrderLine, Product, ReportRecord, SettingRow } from "./types";

export class FussgaDB extends Dexie {
  fairs!: Table<Fair, string>;
  clients!: Table<Client, string>;
  orders!: Table<OrderLine, string>;
  products!: Table<Product, string>;
  reports!: Table<ReportRecord, string>;
  settings!: Table<SettingRow, string>;

  constructor() {
    super("fussga-agrofoods");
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

export const uid = () => crypto.randomUUID();
