import { starterCatalog } from "../data/catalog";
import { officialFairs, type OfficialFair } from "../data/officialFairs";
import { db, uid } from "./db";
import type { CompanyProfile, Fair, Product, TeamMember } from "./types";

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
    id: "amir",
    nameEn: "Amir RASHED",
    nameAr: "أمير راشد",
    nameTr: "Amir RASHED",
    titleEn: "General Manager, Production & Export",
    titleAr: "المدير العام، الإنتاج والتصدير",
    titleTr: "Genel Müdür, Üretim ve İhracat",
    photo: null,
  },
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
];

async function loadPhoto(file: string): Promise<Blob | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}team/${file}`);
    if (!res.ok) return null;
    return await res.blob();
  } catch {
    return null;
  }
}

function isUploaded(member: TeamMember) {
  return member.photoSource === "upload" && member.photo instanceof Blob && member.photo.size > 0;
}

async function withBundledPhotos(team: TeamMember[]) {
  const files: Record<string, string> = { amir: "amir.jpg", levent: "levent.jpg", rana: "rana.jpg" };
  let changed = false;
  const next = await Promise.all(team.map(async (member) => {
    if (isUploaded(member)) return member;
    const photo = await loadPhoto(files[member.id]);
    if (!photo || photo.size === 0) return { ...member, photoSource: member.photoSource ?? "default" };
    const sameSize = member.photo instanceof Blob && member.photo.size === photo.size && member.photoSource === "default";
    if (sameSize) return member;
    changed = true;
    return { ...member, photo, photoSource: "default" as const };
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

async function ensureCatalog() {
  const count = await db.products.count();
  if (count > 0) return;
  const products: Product[] = starterCatalog.map((item) => ({
    id: uid(),
    category: item.category,
    en: item.en,
    ar: item.ar,
    tr: item.tr,
    varieties: item.varieties.map((v) => ({ ...v, id: uid() })),
    packings: item.packings.map((v) => ({ ...v, id: uid() })),
    grades: item.grades.map((v) => ({ ...v, id: uid() })),
    sizes: item.sizes.map((v) => ({ ...v, id: uid() })),
  }));
  await db.products.bulkAdd(products);
}

export async function ensureSeed() {
  if (navigator.storage?.persist) {
    navigator.storage.persist().catch(() => undefined);
  }
  await db.open();
  await ensureOfficialFairs();
  await ensureCatalog();
  const company = await db.settings.get("company");
  if (!company?.value) await db.settings.put({ key: "company", value: defaultCompany() });
  const team = await readTeam();
  const filled = await withBundledPhotos(team);
  if (filled.changed || !(await db.settings.get("team"))) {
    await db.settings.put({ key: "team", value: filled.team });
  }
  await db.settings.put({ key: "seeded", value: true });
}

export async function readCompany() {
  const row = await db.settings.get("company");
  return (row?.value as ReturnType<typeof defaultCompany>) ?? defaultCompany();
}

export async function readTeam() {
  const row = await db.settings.get("team");
  const saved = row?.value as TeamMember[] | undefined;
  if (!saved?.length) return defaultTeam();
  const defaults = defaultTeam();
  return defaults.map((member) => saved.find((s) => s.id === member.id) ?? member);
}
