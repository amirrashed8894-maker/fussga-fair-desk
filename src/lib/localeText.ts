import type { Lang } from "./types";

/** Pick the language-specific label so product/fair names switch fully with the UI. */
export function triText(lang: Lang, item: { en?: string; ar?: string; tr?: string } | null | undefined): string {
  if (!item) return "";
  if (lang === "ar") return (item.ar || item.en || item.tr || "").trim();
  if (lang === "tr") return (item.tr || item.en || item.ar || "").trim();
  return (item.en || item.tr || item.ar || "").trim();
}

export function isLeventContext(path: string, search = "", profile?: string | null): boolean {
  if (profile === "levent") return true;
  if (/^\/levent(\/|$)/.test(path)) return true;
  try {
    if (new URLSearchParams(search.replace(/^\?/, "")).get("by") === "levent") return true;
  } catch { /* ignore */ }
  return false;
}

/** Languages offered in the header toggle. Turkish only in Levent's flow. */
export function languagesForContext(path: string, search = "", profile?: string | null): Lang[] {
  return isLeventContext(path, search, profile) ? ["en", "ar", "tr"] : ["ar", "en"];
}

export function defaultLangForContext(path: string, search = "", profile?: string | null): Lang {
  return isLeventContext(path, search, profile) ? "en" : "ar";
}
