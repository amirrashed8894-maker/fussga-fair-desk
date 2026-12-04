import { normalizeDigits, parseCardText, type ParsedCard } from "./parseCard";

export type BarcodeFields = Partial<ParsedCard>;

const empty = (): ParsedCard => ({
  fullName: "", jobTitle: "", company: "", country: "", city: "", phone: "", mobile: "",
  whatsapp: "", emails: "", website: "", address: "", social: "",
});

/** Unescape vCard text values (\, \; \n \\). */
function unesc(value: string) {
  return value.replace(/\\n/gi, ", ").replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\\\/g, "\\").trim();
}

function unfold(text: string) {
  return text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "");
}

function addPhone(target: ParsedCard, value: string, types: string) {
  const phone = value.replace(/^tel:/i, "").trim();
  if (!phone) return;
  const t = types.toLowerCase();
  const key: "mobile" | "phone" = /cell|mobile|iphone/.test(t) ? "mobile" : "phone";
  target[key] = target[key] ? `${target[key]} · ${phone}` : phone;
}

function parseVCard(raw: string): ParsedCard {
  const out = empty();
  const social: string[] = [];
  for (const line of unfold(raw).split("\n")) {
    const m = /^(?:item\d+\.)?([A-Za-z-]+)((?:;[^:]*)?):(.*)$/.exec(line.trim());
    if (!m) continue;
    const prop = m[1].toUpperCase();
    const params = m[2] ?? "";
    const value = m[3] ?? "";
    if (/ENCODING=(QUOTED-PRINTABLE|BASE64)/i.test(params) || /VALUE=(BINARY|URI)?.*BASE64/i.test(params)) continue;
    switch (prop) {
      case "FN":
        out.fullName = unesc(value);
        break;
      case "N":
        if (!out.fullName) {
          const [family = "", given = "", middle = ""] = value.split(";").map(unesc);
          out.fullName = [given, middle, family].filter(Boolean).join(" ");
        }
        break;
      case "ORG":
        out.company = value.split(";").map(unesc).filter(Boolean).join(" · ");
        break;
      case "TITLE":
      case "ROLE":
        if (!out.jobTitle) out.jobTitle = unesc(value);
        break;
      case "TEL":
        addPhone(out, unesc(value), params);
        break;
      case "EMAIL": {
        const email = unesc(value).replace(/^mailto:/i, "");
        if (email) out.emails = out.emails ? `${out.emails}, ${email}` : email;
        break;
      }
      case "URL": {
        const url = unesc(value);
        if (/linkedin|instagram|facebook|twitter|x\.com|tiktok/i.test(url)) social.push(url);
        else if (!out.website) out.website = url;
        break;
      }
      case "ADR": {
        const parts = value.split(";").map(unesc);
        // PO box, extended, street, locality, region, postal, country
        const [, , street = "", locality = "", region = "", postal = "", country = ""] = parts;
        const address = [street, locality, region, postal, country].filter(Boolean).join(", ");
        if (address && !out.address) out.address = address;
        if (locality && !out.city) out.city = locality;
        if (country && !out.country) out.country = country;
        break;
      }
      case "X-SOCIALPROFILE": {
        const url = unesc(value);
        if (url) social.push(url);
        break;
      }
      default:
        break;
    }
  }
  out.social = social.join(" · ");
  return out;
}

function parseMeCard(raw: string): ParsedCard {
  const out = empty();
  const body = raw.replace(/^mecard:/i, "").replace(/;;\s*$/, "");
  for (const part of body.split(/(?<!\\);/)) {
    const idx = part.indexOf(":");
    if (idx < 0) continue;
    const key = part.slice(0, idx).toUpperCase();
    const value = unesc(part.slice(idx + 1));
    if (key === "N") {
      const [family = "", given = ""] = value.split(",");
      out.fullName = [given.trim(), family.trim()].filter(Boolean).join(" ");
    } else if (key === "ORG") out.company = value;
    else if (key === "TEL") addPhone(out, value, "");
    else if (key === "EMAIL") out.emails = out.emails ? `${out.emails}, ${value}` : value;
    else if (key === "URL") out.website = value;
    else if (key === "ADR") out.address = value;
  }
  return out;
}

function parseUrl(raw: string): ParsedCard {
  const out = empty();
  const url = raw.trim();
  if (/^https?:\/\/(wa\.me|api\.whatsapp\.com)/i.test(url)) {
    const m = /(?:wa\.me\/|phone=)(\+?\d+)/i.exec(url);
    if (m) out.whatsapp = m[1];
    return out;
  }
  if (/linkedin|instagram|facebook|twitter|x\.com|tiktok|youtube/i.test(url)) out.social = url;
  else out.website = url;
  return out;
}

/**
 * Turn a scanned barcode/QR payload into client fields.
 * Supports vCard (2.1/3.0/4.0), MECARD, mailto:, tel:, sms:, URLs (incl. wa.me / social),
 * plain email / phone, and falls back to the business-card text parser for free text.
 */
export function parseBarcodePayload(rawInput: string): ParsedCard {
  const raw = normalizeDigits(rawInput ?? "").trim();
  if (!raw) return empty();
  if (/^BEGIN:VCARD/i.test(raw)) return parseVCard(raw);
  if (/^MECARD:/i.test(raw)) return parseMeCard(raw);
  if (/^mailto:/i.test(raw)) {
    const out = empty();
    out.emails = decodeURIComponent(raw.slice(7).split("?")[0]).trim();
    return out;
  }
  if (/^(tel|sms|smsto):/i.test(raw)) {
    const out = empty();
    out.phone = raw.replace(/^(tel|sms|smsto):/i, "").split(/[?;]/)[0].trim();
    return out;
  }
  if (/^https?:\/\//i.test(raw) || /^www\./i.test(raw)) return parseUrl(raw);
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
    const out = empty();
    out.emails = raw;
    return out;
  }
  if (/^\+?[\d\s().-]{7,20}$/.test(raw)) {
    const out = empty();
    out.phone = raw.replace(/[^\d+]/g, "");
    return out;
  }
  // A bare ID (badge number, Code128 ticket) has no client fields: keep it only as the raw barcode value.
  if (!/[\s\n|;]/.test(raw)) return empty();
  // Free text / badge payloads: reuse the business card parser line by line.
  return parseCardText(raw.replace(/\\n/g, "\n").replace(/[|;]/g, "\n"));
}
