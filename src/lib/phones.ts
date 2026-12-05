import { countryFromPhone, findCountryEntry } from "./geo";

/** One WhatsApp-able number of a client, in international format (digits only, no "+"). */
export type ClientPhone = {
  /** Digits only, country code first, e.g. "201012345678". Used for wa.me/<number>. */
  e164: string;
  /** Human-readable "+20 101 234 5678". */
  display: string;
  /** What was typed / scanned. */
  original: string;
  source: "whatsapp" | "mobile" | "phone";
  /** false when the country code had to be guessed (shown with a warning). */
  certain: boolean;
};

export function splitPhoneValues(raw: string | undefined | null): string[] {
  const text = (raw ?? "").trim();
  if (!text) return [];
  return text.split(/[·•|,;/]+|\s{2,}/).map((p) => p.trim()).filter(Boolean);
}

function formatIntl(e164: string): string {
  const entry = countryFromPhone(`+${e164}`);
  const dial = entry?.dial ?? "";
  if (dial && e164.startsWith(dial)) {
    const rest = e164.slice(dial.length);
    const groups: string[] = [];
    let left = rest;
    if (left.length === 8) { groups.push(left.slice(0, 4)); left = left.slice(4); }
    while (left.length > 4) { groups.push(left.slice(0, 3)); left = left.slice(3); }
    if (left) groups.push(left);
    return `+${dial} ${groups.join(" ")}`.trim();
  }
  return `+${e164}`;
}

/** Normalise one typed number to international digits. Never invents digits beyond the country code. */
export function normalizeClientPhone(value: string, country: string | undefined): { e164: string; certain: boolean } | null {
  const raw = (value ?? "").trim().replace(/\(\s*0\s*\)/g, "");
  if (!raw) return null;
  const compact = raw.replace(/[\s\-().]/g, "");
  const digits = compact.replace(/\D/g, "");
  if (digits.length < 7) return null;
  const entry = findCountryEntry(country);
  const dial = entry?.dial ?? "";

  if (compact.startsWith("+")) return digits.length >= 8 ? { e164: digits, certain: true } : null;
  if (compact.startsWith("00")) {
    const rest = digits.slice(2);
    return rest.length >= 8 ? { e164: rest, certain: true } : null;
  }
  // Egyptian mobile (010/011/012/015), unless the client is known to be from another country.
  if (/^01[0125]\d{8}$/.test(digits) && (!entry || entry.c === "EG")) return { e164: `20${digits.slice(1)}`, certain: true };
  // National format with a leading 0 and a known client country.
  if (dial && digits.startsWith("0") && digits.length >= 9 && digits.length <= 12) return { e164: `${dial}${digits.slice(1)}`, certain: true };
  // Country code typed without "+".
  if (dial && digits.startsWith(dial) && digits.length >= dial.length + 7) return { e164: digits, certain: true };
  if (digits.length >= 11 && !digits.startsWith("0")) return { e164: digits, certain: false };
  if (digits.length >= 8 && !digits.startsWith("0")) return { e164: digits, certain: false };
  return null;
}

/** All distinct WhatsApp-able numbers of a client: WhatsApp field first, then mobile, then phone. */
export function clientPhones(c: { phone?: string; mobile?: string; whatsapp?: string; country?: string }): ClientPhone[] {
  const out: ClientPhone[] = [];
  const seen = new Set<string>();
  for (const source of ["whatsapp", "mobile", "phone"] as const) {
    for (const part of splitPhoneValues(c[source])) {
      const n = normalizeClientPhone(part, c.country);
      if (!n || seen.has(n.e164)) continue;
      seen.add(n.e164);
      out.push({ e164: n.e164, display: formatIntl(n.e164), original: part, source, certain: n.certain });
    }
  }
  return out;
}
