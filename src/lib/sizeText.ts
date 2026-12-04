import { isArabicCopy, type OrderLine, type ReportVariant } from "./types";

type Tri = { en: string; ar: string; tr: string };

function pick(variant: ReportVariant, item: Tri) {
  return isArabicCopy(variant)
    ? [item.ar || item.en, item.en].filter((v, i, arr) => v && arr.indexOf(v) === i).join(" · ")
    : [item.en, item.tr && item.tr !== item.en ? item.tr : ""].filter(Boolean).join(" · ");
}

/** Free millimetre range, e.g. "20–40 mm" / "min 20 mm" / "max 40 mm". */
export function mmRangeText(min: string | undefined, max: string | undefined, variant: ReportVariant) {
  const lo = (min ?? "").trim();
  const hi = (max ?? "").trim();
  const unit = isArabicCopy(variant) ? "مم" : "mm";
  // Isolate the numeric range so it doesn't get reordered in RTL (Arabic) copies.
  if (lo && hi) return `\u2066${lo}\u2013${hi}\u2069 ${unit}`;
  if (lo) return `${isArabicCopy(variant) ? "من" : "min"} ${lo} ${unit}`;
  if (hi) return `${isArabicCopy(variant) ? "حتى" : "max"} ${hi} ${unit}`;
  return "";
}

/** Sizes for a report/export: selected list sizes (e.g. orange counts) plus the free mm range. */
export function orderSizesText(order: OrderLine, variant: ReportVariant) {
  const snap = order.snapshot;
  const list = (snap.sizes ?? []).map((size) => pick(variant, size)).filter(Boolean);
  const range = mmRangeText(order.sizeMinMm ?? snap.sizeMinMm, order.sizeMaxMm ?? snap.sizeMaxMm, variant);
  return [...list, range].filter(Boolean).join(" · ");
}
