import { CATALOG_VERSION, legacyAliases, legacyStarterNames, officialCatalog, type SeedNamed } from "../data/catalog";
import { officialFairs, type OfficialFair } from "../data/officialFairs";
import { db } from "./db";
import type { CompanyProfile, Fair, Named, Product, TeamMember } from "./types";
import { hasBinary, toDataUrl } from "./binary";

export const defaultCompany = (): CompanyProfile => ({
  nameEn: "FUSSGA Agrofoods",
  nameAr: "فوسجا أجروفودز",
  email: "info@fussga.com",
  phoneEg: "+20 102 019 4966",
  phoneTr: "+90 532 252 9426",
  website: "https://fussga.com",
  addressEn: "El Fekria St, next to Karim Central, Damanhour, Beheira, Egypt",
  addressAr: "شارع الفكرية، بجوار كريم سنترال، دمنهور، البحيرة، مصر",
});

export const defaultTeam = (): TeamMember[] => [
  {
    id: "levent",
    nameEn: "Levent KÖKLÜ",
    nameAr: "ليفنت كوكلو",
    nameTr: "Levent KÖKLÜ",
    titleEn: "Owner, FUSSGA Agrofoods",
    titleAr: "المالك، فوسجا أجروفودز",
    titleTr: "Sahip, FUSSGA Agrofoods",
    photo: null,
  },
  {
    id: "rana",
    nameEn: "Rana El Khatib",
    nameAr: "رانا الخطيب",
    nameTr: "Rana El Khatib",
    titleEn: "Owner, FUSSGA Agrofoods",
    titleAr: "المالكة، فوسجا أجروفودز",
    titleTr: "Sahip, FUSSGA Agrofoods",
    photo: null,
  },
  {
    id: "amir",
    nameEn: "Amir RASHED",
    nameAr: "أمير راشد",
    nameTr: "Amir RASHED",
    titleEn: "General Manager, Production & Export",
    titleAr: "المدير العام، الإنتاج والتصدير",
    titleTr: "Genel Müdür, Üretim ve İhracat",
    photo: null,
  },
];

async function loadPhoto(file: string): Promise<string | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}team/${file}`);
    if (!res.ok) return null;
    return await toDataUrl(await res.blob());
  } catch {
    return null;
  }
}

function isUploaded(member: TeamMember) {
  return member.photoSource === "upload" && hasBinary(member.photo);
}

/** Bundled portraits are stored as data: URL strings (Blobs cannot be written to IndexedDB on iOS Safari). */
async function withBundledPhotos(team: TeamMember[]) {
  const files: Record<string, string> = { amir: "amir.jpg", levent: "levent.jpg", rana: "rana.jpg" };
  let changed = false;
  const next = await Promise.all(team.map(async (member) => {
    let current = member;
    if (current.photo != null && typeof current.photo !== "string") {
      const converted = await toDataUrl(current.photo);
      current = { ...current, photo: converted };
      changed = true;
    }
    if (isUploaded(current)) return current;
    if (typeof current.photo === "string" && current.photo.startsWith("data:") && current.photoSource === "default") return current;
    const photo = await loadPhoto(files[member.id]);
    if (!photo) return { ...current, photoSource: current.photoSource ?? "default" };
    changed = true;
    return { ...current, photo, photoSource: "default" as const };
  }));
  return { team: next, changed };
}

function sameFair(existing: Fair, spec: OfficialFair) {
  return existing.id === spec.id || existing.key === spec.key || existing.nameEn === spec.nameEn;
}

/** Insert each official fair if it is missing. Never deletes clients or duplicates a fair. */
export async function ensureOfficialFairs() {
  await db.open();
  const existing = await db.fairs.toArray();
  for (const spec of officialFairs) {
    const found = existing.find((fair) => sameFair(fair, spec));
    if (!found) {
      await db.fairs.put({ ...spec, createdAt: Date.now() });
      existing.push({ ...spec, createdAt: Date.now() });
      continue;
    }
    const patch: Partial<Fair> = {
      key: spec.key,
      nameAr: spec.nameAr,
      clientsTitleAr: spec.clientsTitleAr,
      startDate: spec.startDate,
      endDate: spec.endDate,
      cityEn: spec.cityEn,
      cityAr: spec.cityAr,
      cityTr: spec.cityTr,
      venueEn: spec.venueEn,
      venueAr: spec.venueAr,
      venueTr: spec.venueTr,
      hall: spec.hall,
      stand: spec.stand,
      hours: spec.hours,
      website: spec.website,
    };
    const stale = (Object.keys(patch) as (keyof Fair)[]).some((field) => found[field] !== patch[field]);
    if (stale) await db.fairs.update(found.id, patch);
  }
}

const norm = (value: string | undefined) => (value ?? "").trim().toLowerCase();

function toNamed(items: SeedNamed[]): Named[] {
  return items.map((item) => ({ id: item.key, en: item.en, ar: item.ar, tr: item.tr }));
}

/** Add official options that are missing (matched by English text); keep everything the user added. */
function mergeNamed(existing: Named[] | undefined, official: SeedNamed[]): Named[] {
  const list = [...(existing ?? [])];
  for (const item of official) {
    const index = list.findIndex((row) => norm(row.en) === norm(item.en) || row.id === item.key);
    if (index === -1) list.push({ id: item.key, en: item.en, ar: item.ar, tr: item.tr });
    else list[index] = { ...list[index], ar: item.ar || list[index].ar, tr: item.tr || list[index].tr };
  }
  return list;
}

/**
 * Idempotent catalog upsert: inserts Amir's official products if missing, refreshes their
 * official options, adopts matching legacy starter rows (keeps their ids), and hides the
 * other old placeholder starter items (never deletes anything).
 */
export async function ensureOfficialCatalog() {
  await db.open();
  const products = await db.products.toArray();
  const versionRow = await db.settings.get("catalogVersion");
  const version = typeof versionRow?.value === "number" ? versionRow.value : 0;
  const migrating = version < CATALOG_VERSION;
  const claimed = new Set<string>();

  for (const spec of officialCatalog) {
    // Each product is upserted independently: one bad row can never block the others.
    try {
      let found = products.find((product) => product.catalogKey === spec.key);
      if (!found) {
        const aliases = [spec.en, ...(legacyAliases[spec.key] ?? [])].map(norm);
        found = products.find((product) => !claimed.has(product.id) && !product.catalogKey
          && product.category === spec.category && aliases.includes(norm(product.en)));
      }
      if (!found) {
        const created: Product = {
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
        await db.products.put(created);
        products.push(created);
        claimed.add(created.id);
        continue;
      }
      claimed.add(found.id);
      const adopted = found.catalogKey !== spec.key;
      const next: Product = { ...found, catalogKey: spec.key, ar: spec.ar, tr: spec.tr, sizeMode: spec.sizeMode ?? found.sizeMode ?? "list" };
      if (adopted && migrating) {
        // One-time upgrade of a legacy placeholder row to the official product definition.
        next.en = spec.en;
        next.ar = spec.ar;
        next.tr = spec.tr;
        next.packings = toNamed(spec.packings);
        next.grades = toNamed(spec.grades);
        next.sizes = toNamed(spec.sizes);
        next.varieties = toNamed(spec.varieties);
        next.retired = false;
      } else {
        next.packings = mergeNamed(found.packings, spec.packings);
        next.grades = mergeNamed(found.grades, spec.grades);
        next.sizes = mergeNamed(found.sizes, spec.sizes);
        next.varieties = mergeNamed(found.varieties, spec.varieties);
      }
      if (JSON.stringify(next) !== JSON.stringify(found)) await db.products.put(next);
      } catch (error) {
      console.warn(`[seed] catalog ${spec.key} failed`, error);
    }
  }

  if (migrating) {
    for (const product of products) {
      if (product.catalogKey || claimed.has(product.id) || product.retired) continue;
      const legacy = legacyStarterNames.some((item) => item.category === product.category && norm(item.en) === norm(product.en));
      if (legacy) await db.products.update(product.id, { retired: true });
    }
    await db.settings.put({ key: "catalogVersion", value: CATALOG_VERSION });
  }
}

async function ensureCompany() {
  const company = await db.settings.get("company");
  if (!company?.value) await db.settings.put({ key: "company", value: defaultCompany() });
}

async function ensureTeam() {
  const team = await readTeam();
  const filled = await withBundledPhotos(team);
  const existing = await db.settings.get("team");
  const existingOrder = ((existing?.value as TeamMember[] | undefined) ?? []).map((m) => m.id).join(",");
  const nextOrder = filled.team.map((m) => m.id).join(",");
  if (filled.changed || !existing || existingOrder !== nextOrder) {
    await db.settings.put({ key: "team", value: filled.team });
  }
}

function seedWithTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => { timer = setTimeout(() => reject(new Error(`TimeoutError: ${label} did not finish in ${ms / 1000}s`)), ms); }),
  ]).finally(() => { if (timer) clearTimeout(timer); });
}

/**
 * Runs every seed step independently. A failure in one step (e.g. photos) can never
 * block the fairs or catalog. Resolves even if IndexedDB is unavailable.
 */
export async function ensureSeed() {
  try {
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => undefined);
  } catch {
    /* ignore */
  }
  const steps: [string, () => Promise<unknown>][] = [
    ["open", () => seedWithTimeout(db.open(), 5000, "database open")],
    ["fairs", () => seedWithTimeout(ensureOfficialFairs(), 5000, "fairs seed")],
    ["catalog", () => seedWithTimeout(ensureOfficialCatalog(), 5000, "catalog seed")],
    ["company", () => seedWithTimeout(ensureCompany(), 5000, "company seed")],
    ["team", () => seedWithTimeout(ensureTeam(), 5000, "team seed")],
  ];
  for (const [name, step] of steps) {
    try {
      await step();
    } catch (error) {
      console.warn(`[seed] ${name} failed`, error);
    }
  }
}

export async function readCompany() {
  let row;
  try {
    row = await seedWithTimeout(db.settings.get("company"), 3000, "company read");
  } catch {
    return defaultCompany();
  }
  return (row?.value as ReturnType<typeof defaultCompany>) ?? defaultCompany();
}

export async function readTeam() {
  let row;
  try {
    row = await seedWithTimeout(db.settings.get("team"), 3000, "team read");
  } catch {
    return defaultTeam();
  }
  const saved = row?.value as TeamMember[] | undefined;
  if (!saved?.length) return defaultTeam();
  const defaults = defaultTeam();
  return defaults.map((member) => saved.find((s) => s.id === member.id) ?? member);
}
