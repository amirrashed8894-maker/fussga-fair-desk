import * as XLSX from "xlsx";
import { officialCatalog } from "../data/catalog";
import { uid } from "./db";
import type { Named, Product } from "./types";

type Row = Record<string, string>;

const headerMap: Record<string, string> = {
  category: "category",
  cat: "category",
  product: "product_en",
  product_en: "product_en",
  producten: "product_en",
  product_name: "product_en",
  name_en: "product_en",
  product_ar: "product_ar",
  productar: "product_ar",
  name_ar: "product_ar",
  product_tr: "product_tr",
  producttr: "product_tr",
  name_tr: "product_tr",
  variety: "variety_en",
  variety_en: "variety_en",
  varietyen: "variety_en",
  variety_ar: "variety_ar",
  varietyar: "variety_ar",
  variety_tr: "variety_tr",
  varietytr: "variety_tr",
  packing: "packing_en",
  packing_en: "packing_en",
  packingen: "packing_en",
  packing_ar: "packing_ar",
  packingar: "packing_ar",
  packing_tr: "packing_tr",
  packingtr: "packing_tr",
  grades: "grades",
  grade: "grades",
  grades_ar: "grades_ar",
  gradesar: "grades_ar",
  grades_tr: "grades_tr",
  gradestr: "grades_tr",
  sizes: "sizes",
  size: "sizes",
  sizes_ar: "sizes_ar",
  sizesar: "sizes_ar",
  sizes_tr: "sizes_tr",
  sizestr: "sizes_tr",
};

function normHeader(value: string) {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/[^\w]/g, "");
}

function splitList(value: string) {
  return value
    .split(/\s*(?:\||;)\s*/g)
    .map((part) => part.trim())
    .filter(Boolean);
}

function namedList(en: string, ar: string, tr: string): Omit<Named, "id">[] {
  const enParts = splitList(en);
  const arParts = splitList(ar);
  const trParts = splitList(tr);
  return enParts.map((part, index) => ({
    en: part,
    ar: arParts[index] || part,
    tr: trParts[index] || part,
  }));
}

function addUnique(list: Named[], items: Omit<Named, "id">[]) {
  for (const item of items) {
    const key = item.en.toLowerCase();
    if (!list.some((entry) => entry.en.toLowerCase() === key)) {
      list.push({ ...item, id: uid() });
    }
  }
}

export function rowsToProducts(rows: Row[], mode: "merge" | "replace", existing: Product[]) {
  const warnings: string[] = [];
  const products: Product[] = mode === "replace" ? [] : existing.map((product) => ({
    ...product,
    varieties: product.varieties.map((item) => ({ ...item })),
    packings: product.packings.map((item) => ({ ...item })),
    grades: product.grades.map((item) => ({ ...item })),
    sizes: product.sizes.map((item) => ({ ...item })),
  }));

  rows.forEach((raw, index) => {
    const row: Record<string, string> = {};
    for (const [key, value] of Object.entries(raw)) {
      const mapped = headerMap[normHeader(key)];
      if (mapped) row[mapped] = String(value ?? "").trim();
    }
    const en = row.product_en || "";
    if (!en) {
      warnings.push(`Row ${index + 2}: missing product name`);
      return;
    }
    const category = /froz|مجم|مجمد|iqf/i.test(row.category || "") ? "frozen" : "fresh";
    let product = products.find((item) => item.category === category && item.en.toLowerCase() === en.toLowerCase());
    if (!product) {
      product = {
        id: uid(),
        category,
        en,
        ar: row.product_ar || en,
        tr: row.product_tr || en,
        varieties: [],
        packings: [],
        grades: [],
        sizes: [],
      };
      products.push(product);
    } else {
      if (row.product_ar) product.ar = row.product_ar;
      if (row.product_tr) product.tr = row.product_tr;
    }
    if (row.variety_en) addUnique(product.varieties, namedList(row.variety_en, row.variety_ar || "", row.variety_tr || ""));
    if (row.packing_en) addUnique(product.packings, namedList(row.packing_en, row.packing_ar || "", row.packing_tr || ""));
    if (row.grades) addUnique(product.grades, namedList(row.grades, row.grades_ar || "", row.grades_tr || ""));
    if (row.sizes) addUnique(product.sizes, namedList(row.sizes, row.sizes_ar || "", row.sizes_tr || ""));
  });

  return { products, warnings };
}

export function tableFromSheet(input: ArrayBuffer | string) {
  const book = typeof input === "string" ? XLSX.read(input, { type: "string" }) : XLSX.read(input, { type: "array" });
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet) return [] as Row[];
  return XLSX.utils.sheet_to_json<Row>(sheet, { defval: "", raw: false });
}

export function catalogToCsv(products: Product[]) {
  const header = [
    "category", "product_en", "product_ar", "product_tr",
    "variety_en", "variety_ar", "variety_tr",
    "packing_en", "packing_ar", "packing_tr",
    "grades", "grades_ar", "grades_tr",
    "sizes", "sizes_ar", "sizes_tr",
  ];
  const lines = [header.join(",")];
  for (const product of products) {
    const row = [
      product.category,
      product.en,
      product.ar,
      product.tr,
      product.varieties.map((item) => item.en).join("|"),
      product.varieties.map((item) => item.ar).join("|"),
      product.varieties.map((item) => item.tr).join("|"),
      product.packings.map((item) => item.en).join("|"),
      product.packings.map((item) => item.ar).join("|"),
      product.packings.map((item) => item.tr).join("|"),
      product.grades.map((item) => item.en).join("|"),
      product.grades.map((item) => item.ar).join("|"),
      product.grades.map((item) => item.tr).join("|"),
      product.sizes.map((item) => item.en).join("|"),
      product.sizes.map((item) => item.ar).join("|"),
      product.sizes.map((item) => item.tr).join("|"),
    ];
    lines.push(row.map(csvCell).join(","));
  }
  return `\uFEFF${lines.join("\n")}`;
}

function csvCell(value: string) {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function templateCsv() {
  const sample = officialCatalog[0];
  return catalogToCsv([{
    id: "template",
    category: sample.category,
    en: sample.en,
    ar: sample.ar,
    tr: sample.tr,
    varieties: sample.varieties.map((item, index) => ({ ...item, id: String(index) })),
    packings: sample.packings.map((item, index) => ({ ...item, id: String(index) })),
    grades: sample.grades.map((item, index) => ({ ...item, id: String(index) })),
    sizes: sample.sizes.map((item, index) => ({ ...item, id: String(index) })),
  }]);
}
