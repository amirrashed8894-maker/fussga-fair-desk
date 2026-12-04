export type SeedNamed = { key: string; en: string; ar: string; tr: string };
export type SeedProduct = {
  key: string;
  category: "fresh" | "frozen";
  en: string;
  ar: string;
  tr: string;
  varieties: SeedNamed[];
  packings: SeedNamed[];
  grades: SeedNamed[];
  sizes: SeedNamed[];
  sizeMode?: "list" | "range";
};

const n = (key: string, en: string, ar: string, tr = en): SeedNamed => ({ key, en, ar, tr });
const counts = (nums: string[]) => nums.map((x) => n(`count-${x}`, x, x, x));

const frozenGrades: SeedNamed[] = [
  n("grade-a-extra", "Grade A / Extra", "أولى", "A Sınıfı / Ekstra"),
  n("grade-middle", "Middle", "وسط", "Orta"),
  n("grade-b", "Grade B", "تانية", "B Sınıfı"),
];

const frozenPackings: SeedNamed[] = [
  n("bulk-carton-10kg", "Bulk carton 10 kg", "كرتونة سائب 10 كجم", "10 kg dökme koli"),
  n("carton-8kg", "Carton 8 kg", "كرتونة 8 كجم", "8 kg koli"),
  n("retail-bag-1kg", "Retail bag 1 kg", "كيس تجزئة 1 كجم", "1 kg perakende poşet"),
  n("retail-bag-500g", "Retail bag 500 g", "كيس تجزئة 500 جم", "500 g perakende poşet"),
  n("retail-bag-400g", "Retail bag 400 g", "كيس تجزئة 400 جم", "400 g perakende poşet"),
];

const frozen = (key: string, en: string, ar: string, tr: string): SeedProduct => ({
  key,
  category: "frozen",
  en,
  ar,
  tr,
  varieties: [],
  packings: frozenPackings,
  grades: frozenGrades,
  sizes: [],
  sizeMode: "range",
});

/** Amir's official product list (Food Africa 2026). */
export const officialCatalog: SeedProduct[] = [
  {
    key: "fresh-valencia-juice-oranges",
    category: "fresh",
    en: "Valencia Oranges for Juice",
    ar: "برتقال عصير فالنسيا",
    tr: "Meyve suyu için Valencia portakal",
    varieties: [],
    packings: [n("carton-15-16kg", "Carton 15–16 kg", "كرتونة 15–16 كجم", "15–16 kg koli")],
    grades: [],
    sizes: counts(["48", "56", "64", "72", "80", "88", "100", "113"]),
    sizeMode: "list",
  },
  frozen("frozen-broccoli", "Broccoli (IQF)", "بروكلي (IQF)", "Brokoli (IQF)"),
  frozen("frozen-cauliflower", "Cauliflower (IQF)", "قرنبيط (IQF)", "Karnabahar (IQF)"),
  frozen("frozen-okra", "Okra (IQF)", "بامية (IQF)", "Bamya (IQF)"),
  frozen("frozen-mixed-vegetables", "Mixed vegetables (IQF)", "خضار مشكل (IQF)", "Karışık sebze (IQF)"),
  frozen("frozen-strawberry", "Strawberry (IQF)", "فراولة (IQF)", "Çilek (IQF)"),
  frozen("frozen-artichoke", "Artichoke (IQF)", "خرشوف (IQF)", "Enginar (IQF)"),
];

/**
 * Official products that replace an old placeholder starter item with the same meaning.
 * The old row keeps its id (so saved order lines still resolve) and gets the official data.
 */
export const legacyAliases: Record<string, string[]> = {
  "frozen-okra": ["Okra"],
  "frozen-mixed-vegetables": ["Mixed vegetables"],
  "frozen-strawberry": ["Strawberries"],
  "frozen-artichoke": ["Artichoke"],
};

/** Old placeholder starter items (not in Amir's list). Hidden from the order form, never deleted. */
export const legacyStarterNames: { category: "fresh" | "frozen"; en: string }[] = [
  { category: "fresh", en: "Oranges" },
  { category: "fresh", en: "Mandarins" },
  { category: "fresh", en: "Lemons" },
  { category: "fresh", en: "Pomegranate" },
  { category: "fresh", en: "Mango" },
  { category: "fresh", en: "Grapes" },
  { category: "fresh", en: "Strawberries" },
  { category: "fresh", en: "Potatoes" },
  { category: "fresh", en: "Onions" },
  { category: "frozen", en: "Mango" },
  { category: "frozen", en: "Pomegranate arils" },
  { category: "frozen", en: "Molokhia" },
  { category: "frozen", en: "Green beans" },
  { category: "frozen", en: "Peas" },
];

export const CATALOG_VERSION = 2;
