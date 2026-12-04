import type { OrderLine, ReportVariant } from "./types";

type Tri = { en: string; ar: string; tr: string };

function pick(variant: ReportVariant, item: Tri) {
  return variant === "rana"
    ? [item.ar || item.en, item.en].filter((v, i, arr) => v && arr.indexOf(v) === i).join(" · ")
    : [item.en, item.tr && item.tr !== item.en ? item.tr : ""].filter(Boolean).join(" · ");
}

/** Free millimetre range, e.g. "20–40 mm" / "min 20 mm" / "max 40 mm". */
export function mmRangeText(min: string | undefined, max: string | undefined, variant: ReportVariant) {
  const lo = (min ?? "").trim();
  const hi = (max ?? "").trim();
  const unit = variant === "rana" ? "مم" : "mm";
  if (lo && hi) return `${lo}–${hi} ${unit}`;
  if (lo) return `${variant === "rana" ? "من" : "min"} ${lo} ${unit}`;
  if (hi) return `${variant === "rana" ? "حتى" : "max"} ${hi} ${unit}`;
  return "";
}

/** Sizes for a report/export: selected list sizes (e.g. orange counts) plus the free mm range. */
export function orderSizesText(order: OrderLine, variant: ReportVariant) {
  const snap = order.snapshot;
  const list = (snap.sizes ?? []).map((size) => pick(variant, size)).filter(Boolean);
  const range = mmRangeText(order.sizeMinMm ?? snap.sizeMinMm, order.sizeMaxMm ?? snap.sizeMaxMm, variant);
  return [...list, range].filter(Boolean).join(" · ");
}
