import { legacyAliases, legacyStarterNames, officialCatalog, type SeedProduct } from "../data/catalog";
import type { Named, Product } from "./types";

const norm = (value: string | undefined) => (value ?? "").trim().toLowerCase();

export function officialProduct(spec: SeedProduct): Product {
  const toNamed = (items: { key: string; en: string; ar: string; tr: string }[]): Named[] =>
    items.map((item) => ({ id: item.key, en: item.en, ar: item.ar, tr: item.tr }));
  return {
    id: spec.key,
    catalogKey: spec.key,
    category: spec.category,
    en: spec.en,
    ar: spec.ar,
    tr: spec.tr,
    varieties: toNamed(spec.varieties),
    packings: toNamed(spec.packings),
    grades: toNamed(spec.grades),
    sizes: toNamed(spec.sizes),
    sizeMode: spec.sizeMode ?? "list",
  };
}

function mergeNamed(dbList: Named[] | undefined, officialList: Named[]): Named[] {
  const list = [...(dbList ?? [])];
  for (const item of officialList) {
    const index = list.findIndex((row) => row.id === item.id || norm(row.en) === norm(item.en));
    if (index === -1) list.push(item);
    // Official option: refresh the Arabic/Turkish labels (keeps the stored id).
    else list[index] = { ...list[index], ar: item.ar || list[index].ar, tr: item.tr || list[index].tr };
  }
  return list;
}

function findDbRow(rows: Product[], spec: SeedProduct, used: Set<string>): Product | undefined {
  const byKey = rows.find((row) => row.catalogKey === spec.key && !used.has(row.id));
  if (byKey) return byKey;
  const byId = rows.find((row) => row.id === spec.key && !used.has(row.id));
  if (byId) return byId;
  const aliases = [spec.en, ...(legacyAliases[spec.key] ?? [])].map(norm);
  return rows.find((row) => !used.has(row.id) && !row.catalogKey && row.category === spec.category && aliases.includes(norm(row.en)));
}

/**
 * The built-in official catalog (static) merged with whatever is stored in IndexedDB.
 * The official products always appear, even if the database is empty, slow or broken,
 * or the seed never ran (old installs). DB rows keep their ids so saved order lines resolve.
 */
export function mergeProducts(dbProducts: Product[] | undefined | null): Product[] {
  const rows = [...(dbProducts ?? [])];
  const used = new Set<string>();
  const official: Product[] = [];
  for (const spec of officialCatalog) {
    const found = findDbRow(rows, spec, used);
    const base = officialProduct(spec);
    if (!found) {
      official.push(base);
      continue;
    }
    used.add(found.id);
    official.push({
      ...found,
      catalogKey: spec.key,
      category: spec.category,
      en: found.en || base.en,
      // Official products always use the official Arabic/Turkish names.
      ar: base.ar || found.ar,
      tr: base.tr || found.tr,
      varieties: mergeNamed(found.varieties, base.varieties),
      packings: mergeNamed(found.packings, base.packings),
      grades: mergeNamed(found.grades, base.grades),
      sizes: mergeNamed(found.sizes, base.sizes),
      sizeMode: spec.sizeMode ?? found.sizeMode ?? "list",
      retired: false,
    });
  }
  const others: Product[] = [];
  for (const row of rows) {
    if (used.has(row.id)) continue;
    const legacy = legacyStarterNames.some((item) => item.category === row.category && norm(item.en) === norm(row.en));
    others.push(legacy && !row.catalogKey ? { ...row, retired: true } : row);
  }
  return [...official, ...others];
}
