import { db } from "./db";
import { hasBinary, toDataUrl } from "./binary";
import { ensureSeed } from "./seed";

type Encoded = { __blob: true; mime: string; data: string };

function bytesToBase64(bytes: Uint8Array) {
  let binary = "";
  const size = 0x8000;
  for (let i = 0; i < bytes.length; i += size) binary += String.fromCharCode(...bytes.subarray(i, i + size));
  return btoa(binary);
}

function base64ToBytes(data: string) {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function encode(value: unknown): Promise<unknown> {
  if (value instanceof Blob) {
    const bytes = new Uint8Array(await value.arrayBuffer());
    const encoded: Encoded = { __blob: true, mime: value.type || "application/octet-stream", data: bytesToBase64(bytes) };
    return encoded;
  }
  if (Array.isArray(value)) return Promise.all(value.map((item) => encode(item)));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) out[key] = await encode(item);
    return out;
  }
  return value;
}

function decode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => decode(item));
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (record.__blob === true && typeof record.data === "string") {
      const bytes = base64ToBytes(record.data);
      return new Blob([bytes], { type: typeof record.mime === "string" ? record.mime : "application/octet-stream" });
    }
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(record)) out[key] = decode(item);
    return out;
  }
  return value;
}

export async function exportBackup(includePdfs: boolean) {
  const [fairs, clients, orders, products, reports, settings] = await Promise.all([
    db.fairs.toArray(),
    db.clients.toArray(),
    db.orders.toArray(),
    db.products.toArray(),
    db.reports.toArray(),
    db.settings.toArray(),
  ]);
  const reportRows = includePdfs ? reports : reports.map((report) => ({ ...report, pdf: "" }));
  return encode({
    app: "fussga-agrofoods",
    version: 1,
    exportedAt: new Date().toISOString(),
    includePdfs,
    fairs,
    clients,
    orders,
    products,
    reports: reportRows,
    settings,
  });
}

export async function importBackup(raw: unknown) {
  const data = decode(raw) as {
    version?: number;
    fairs?: unknown[];
    clients?: unknown[];
    orders?: unknown[];
    products?: unknown[];
    reports?: unknown[];
    settings?: unknown[];
  };
  if (!data || data.version !== 1 || !Array.isArray(data.fairs) || !Array.isArray(data.clients)) {
    throw new Error("This file is not a FUSSGA backup.");
  }
  // Convert any Blob (old backups) to data: URL strings so iOS Safari can store them.
  const clients = await Promise.all(((data.clients ?? []) as Record<string, unknown>[]).map(async (client) => ({
    ...client,
    cardFront: await toDataUrl(client.cardFront as never),
    cardBack: await toDataUrl(client.cardBack as never),
  })));
  const reports: Record<string, unknown>[] = [];
  for (const report of (data.reports ?? []) as Record<string, unknown>[]) {
    const pdf = await toDataUrl(report.pdf as never);
    if (pdf && hasBinary(pdf)) reports.push({ ...report, pdf });
  }
  const settings = ((data.settings ?? []) as { key?: string; value?: unknown }[]);
  for (const row of settings) {
    if (row.key === "team" && Array.isArray(row.value)) {
      row.value = await Promise.all((row.value as Record<string, unknown>[]).map(async (member) => ({
        ...member,
        photo: await toDataUrl(member.photo as never),
      })));
    }
  }
  await db.transaction("rw", [db.fairs, db.clients, db.orders, db.products, db.reports, db.settings], async () => {
    await Promise.all(db.tables.map((table) => table.clear()));
    if (data.fairs?.length) await db.fairs.bulkAdd(data.fairs as never);
    if (clients.length) await db.clients.bulkAdd(clients as never);
    if (data.orders?.length) await db.orders.bulkAdd(data.orders as never);
    if (data.products?.length) await db.products.bulkAdd(data.products as never);
    if (reports.length) await db.reports.bulkAdd(reports as never);
    if (settings.length) await db.settings.bulkPut(settings as never);
  });
  // Restored data may predate the official fairs/catalog: re-apply them (never deletes clients).
  await ensureSeed();
}
