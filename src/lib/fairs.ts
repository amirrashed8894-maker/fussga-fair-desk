import { FOOD_AFRICA_ID, officialFairs } from "../data/officialFairs";
import type { Fair } from "./types";

export function isFoodAfrica(fair: Pick<Fair, "id"> & { key?: string }) {
  return fair.id === FOOD_AFRICA_ID || fair.key === FOOD_AFRICA_ID;
}

function sameFair(a: Fair, b: Pick<Fair, "id" | "nameEn"> & { key?: string }) {
  return a.id === b.id || (!!a.key && a.key === b.key) || a.nameEn === b.nameEn;
}

/**
 * Official fairs always appear, merged with whatever is stored in IndexedDB.
 * If the database is empty, slow, or broken, the static official list is still shown.
 */
export function mergeFairs(dbFairs: Fair[] | undefined | null): Fair[] {
  const rows: Fair[] = [...(dbFairs ?? [])];
  for (const spec of officialFairs) {
    if (!rows.some((fair) => sameFair(fair, spec))) rows.push({ ...spec, createdAt: 0 });
  }
  return rows.sort((a, b) => {
    const score = (fair: Fair) => (isFoodAfrica(fair) ? 0 : 1);
    return score(a) - score(b) || (a.startDate || "").localeCompare(b.startDate || "");
  });
}

/** Find a fair by id: DB row first, then the static official list. */
export function resolveFair(dbFair: Fair | undefined | null, fairId: string): Fair | undefined {
  if (dbFair) return dbFair;
  const spec = officialFairs.find((fair) => fair.id === fairId || fair.key === fairId);
  return spec ? { ...spec, createdAt: 0 } : undefined;
}

export function featuredFairId(fairs: Fair[]): string {
  return fairs.find(isFoodAfrica)?.id ?? fairs[0]?.id ?? FOOD_AFRICA_ID;
}
