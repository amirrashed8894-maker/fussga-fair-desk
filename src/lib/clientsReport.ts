import { clientPhones, splitPhoneValues } from "./phones";
import { countryName, findCountryEntry } from "./geo";
import type { Client, OrderLine } from "./types";

/** Build 20k: data model of the "all clients" report (pure, no DOM). */
export type ReportLang = "ar" | "en";
export const REPORT_TEAM = ["levent", "rana", "amir"] as const;
export type ReportMember = (typeof REPORT_TEAM)[number] | "";

const MEMBER_NAMES: Record<(typeof REPORT_TEAM)[number], { ar: string; en: string }> = {
  levent: { ar: "ليفنت كوكلو", en: "Levent KÖKLÜ" },
  rana: { ar: "رنا الخطيب", en: "Rana El Khatib" },
  amir: { ar: "أمير راشد", en: "Amir RASHED" },
};
export function memberName(id: ReportMember, lang: ReportLang, unassigned: string) {
  return id ? MEMBER_NAMES[id][lang] : unassigned;
}

export type ReportPhone = { display: string; e164: string | null };
export type ReportClient = {
  id: string;
  index: number;
  name: string;
  title: string;
  company: string;
  country: string;
  city: string;
  phones: ReportPhone[];
  emails: string[];
  website: string;
  products: string[];
  notes: string;
  by: ReportMember;
};
export type ClientsReportData = {
  lang: ReportLang;
  total: number;
  countries: { name: string; count: number }[];
  members: { id: ReportMember; count: number }[];
  clients: ReportClient[];
  generatedAt: number;
};

const clamp = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

export function buildClientsReport(clients: Client[], orders: OrderLine[], lang: ReportLang, noCountry: string): ClientsReportData {
  const ordersBy = new Map<string, OrderLine[]>();
  for (const o of orders) { const k = String(o.clientId); ordersBy.set(k, [...(ordersBy.get(k) ?? []), o]); }
  const rank = (m: string | undefined) => { const i = REPORT_TEAM.indexOf((m ?? "") as never); return i < 0 ? 99 : i; };
  const sorted = [...clients].sort((a, b) => rank(a.createdBy) - rank(b.createdBy) || Number(a.createdAt ?? 0) - Number(b.createdAt ?? 0));
  const rows: ReportClient[] = sorted.map((c, i) => {
    const entry = findCountryEntry(c.country);
    const phones: ReportPhone[] = clientPhones(c).map((p) => ({ display: p.display, e164: p.e164 }));
    const known = new Set(phones.map((p) => p.display.replace(/\D/g, "")));
    for (const raw of [c.mobile, c.phone, c.whatsapp].flatMap((v) => splitPhoneValues(v))) {
      const digits = raw.replace(/\D/g, "");
      if (digits && !known.has(digits) && !phones.some((p) => p.e164 && digits.endsWith(p.e164.slice(-7)))) { phones.push({ display: raw, e164: null }); known.add(digits); }
    }
    const products: string[] = [];
    for (const o of ordersBy.get(String(c.id)) ?? []) {
      const s = o.snapshot;
      const name = ((lang === "ar" ? s?.productAr : s?.productEn) || s?.productEn || s?.productAr || "").trim();
      if (name && !products.includes(name)) products.push(name);
    }
    const noteParts = [c.notes, c.requirements].map((v) => (v ?? "").trim()).filter(Boolean);
    return {
      id: String(c.id),
      index: i + 1,
      name: (c.fullName || c.company || "").trim(),
      title: (c.jobTitle ?? "").trim(),
      company: c.fullName ? (c.company ?? "").trim() : "",
      country: entry ? countryName(entry, lang) : (c.country ?? "").trim(),
      city: (c.city ?? "").trim(),
      phones,
      emails: (c.emails ?? "").split(/[\s,;]+/).filter((e) => e.includes("@")),
      website: (c.website ?? "").trim(),
      products,
      notes: clamp(noteParts.join(" — "), 420),
      by: REPORT_TEAM.includes(c.createdBy as never) ? (c.createdBy as ReportMember) : "",
    };
  });
  const cmap = new Map<string, { name: string; count: number }>();
  for (const r of rows) {
    const key = r.country || noCountry;
    const cur = cmap.get(key) ?? { name: key, count: 0 };
    cur.count += 1;
    cmap.set(key, cur);
  }
  const countries = [...cmap.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  const members = ([...REPORT_TEAM, ""] as ReportMember[])
    .map((id) => ({ id, count: rows.filter((r) => r.by === id).length }))
    .filter((m) => m.id !== "" || m.count > 0);
  return { lang, total: rows.length, countries, members, clients: rows, generatedAt: Date.now() };
}
