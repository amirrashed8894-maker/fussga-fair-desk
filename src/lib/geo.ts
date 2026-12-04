import countriesJson from "../data/countries.json";

export type CountryEntry = { c: string; en: string; ar: string; tr: string; dial: string };
export type Lang3 = "ar" | "en" | "tr";

export const COUNTRIES = countriesJson as CountryEntry[];

export function flagEmoji(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return "";
  return String.fromCodePoint(...[...code].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

export function countryName(entry: CountryEntry, lang: Lang3): string {
  return (lang === "ar" ? entry.ar : lang === "tr" ? entry.tr : entry.en) || entry.en;
}

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/ı/g, "i")
    .trim();

export function sortedCountries(lang: Lang3): CountryEntry[] {
  const collator = new Intl.Collator(lang === "ar" ? "ar" : lang === "tr" ? "tr" : "en");
  return [...COUNTRIES].sort((a, b) => collator.compare(countryName(a, lang), countryName(b, lang)));
}

/** Match a stored country value (any language, or ISO code) to a country entry. */
export function findCountryEntry(value: string | undefined): CountryEntry | undefined {
  const v = fold(value ?? "");
  if (!v) return undefined;
  if (/^[a-z]{2}$/.test(v)) {
    const byCode = COUNTRIES.find((c) => c.c.toLowerCase() === v);
    if (byCode) return byCode;
  }
  const exact = COUNTRIES.find((c) => [c.en, c.ar, c.tr].some((n) => fold(n) === v));
  if (exact) return exact;
  // Common aliases
  const aliases: Record<string, string> = { uae: "AE", ksa: "SA", "المملكه العربيه السعوديه": "SA", turkey: "TR", usa: "US", uk: "GB", "الامارات": "AE" };
  if (aliases[v]) return COUNTRIES.find((c) => c.c === aliases[v]);
  return undefined;
}

export function searchCountries(query: string, lang: Lang3): CountryEntry[] {
  const q = fold(query);
  const list = sortedCountries(lang);
  if (!q) return list;
  return list.filter((c) => [c.en, c.ar, c.tr, c.c].some((n) => fold(n).includes(q)) || (q.startsWith("+") && c.dial === q.slice(1)));
}

/** Country from an international phone number (+ / 00 prefix). Longest dial code wins; shared codes (+1) prefer US, +7 prefers Russia. */
export function countryFromPhone(phone: string | undefined): CountryEntry | undefined {
  const compact = (phone ?? "").replace(/[^\d+]/g, "");
  let digits = "";
  if (compact.startsWith("+")) digits = compact.slice(1);
  else if (compact.startsWith("00")) digits = compact.slice(2);
  else return undefined;
  if (!digits) return undefined;
  const candidates = COUNTRIES.filter((c) => c.dial && digits.startsWith(c.dial));
  if (!candidates.length) return undefined;
  const longest = Math.max(...candidates.map((c) => c.dial.length));
  const top = candidates.filter((c) => c.dial.length === longest);
  const pref = top.find((c) => c.dial === "1" && c.c === "US") ?? top.find((c) => c.dial === "7" && c.c === "RU") ?? top[0];
  return pref;
}

// ---- Ports (UN/LOCODE seaports), lazy-loaded from a bundled offline JSON ----
export type PortEntry = [code: string, name: string];
let portsPromise: Promise<Record<string, PortEntry[]>> | null = null;

export function loadPorts(): Promise<Record<string, PortEntry[]>> {
  if (!portsPromise) {
    portsPromise = fetch(`${import.meta.env.BASE_URL}geo/ports.json`)
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => {
        portsPromise = null;
        return {};
      });
  }
  return portsPromise;
}

export function searchPorts(list: PortEntry[], query: string): PortEntry[] {
  const q = fold(query);
  if (!q) return list;
  return list.filter(([code, name]) => fold(name).includes(q) || code.toLowerCase().startsWith(q));
}
