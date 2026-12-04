import type { CompanyVerification, VerificationCheck, VerificationStatus } from "./types";

export type VerificationKeys = { openCorporates?: string; openSanctions?: string };
export const VERIFICATION_KEYS_SETTING = "verificationKeys";

const FREE_MAIL = new Set(["gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "live.com", "icloud.com", "aol.com", "yandex.com", "mail.ru", "proton.me", "protonmail.com", "gmx.com", "gmx.de", "qq.com", "163.com"]);

export type VerifyInput = { company: string; country?: string; emails?: string; website?: string };

export function normalizeDomain(value: string | undefined): string {
  let v = (value ?? "").trim().toLowerCase();
  if (!v) return "";
  v = v.replace(/^[a-z]+:\/\//, "").replace(/^www\./, "");
  v = v.split(/[/?#\s]/)[0];
  return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(v) ? v : "";
}

function registrable(domain: string): string {
  const parts = domain.split(".");
  if (parts.length <= 2) return domain;
  const twoLevel = /^(com|co|org|net|gov|edu|ac)\.[a-z]{2}$/.test(parts.slice(-2).join("."));
  return parts.slice(twoLevel ? -3 : -2).join(".");
}

function emailDomains(emails: string | undefined): string[] {
  return [...new Set((emails ?? "").split(/[\s,;]+/).map((e) => normalizeDomain(e.split("@")[1])).filter(Boolean))];
}

async function fetchJson(url: string, headers: Record<string, string> = {}, timeoutMs = 12000): Promise<{ ok: boolean; status: number; data?: unknown; error?: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers, signal: controller.signal });
    let data: unknown;
    try { data = await res.json(); } catch { data = undefined; }
    return { ok: res.ok, status: res.status, data };
  } catch (error) {
    return { ok: false, status: 0, error: error instanceof Error ? error.name : "error" };
  } finally {
    clearTimeout(timer);
  }
}

type RdapBootstrap = { services: [string[], string[]][] };
let bootstrapPromise: Promise<Record<string, string>> | null = null;
function rdapBaseFor(tld: string): Promise<string | null> {
  bootstrapPromise ??= fetch("https://data.iana.org/rdap/dns.json")
    .then((r) => (r.ok ? r.json() : null))
    .then((data: RdapBootstrap | null) => {
      const map: Record<string, string> = {};
      for (const [tlds, urls] of data?.services ?? []) for (const t of tlds) map[t.toLowerCase()] = urls.find((u) => u.startsWith("https://")) ?? urls[0];
      return map;
    })
    .catch(() => ({}));
  return bootstrapPromise.then((map) => map[tld] ?? null);
}

async function checkRegistry(input: VerifyInput, keys: VerificationKeys, offline: boolean): Promise<VerificationCheck> {
  const now = Date.now();
  const sourceUrl = `https://opencorporates.com/companies?q=${encodeURIComponent(input.company)}`;
  if (!keys.openCorporates) return { id: "registry", status: "skipped", summary: "no_key", sourceUrl, checkedAt: now };
  if (offline) return { id: "registry", status: "unknown", summary: "offline", sourceUrl, checkedAt: now };
  const res = await fetchJson(`https://api.opencorporates.com/v0.4/companies/search?q=${encodeURIComponent(input.company)}&api_token=${encodeURIComponent(keys.openCorporates)}`);
  if (!res.ok) return { id: "registry", status: "unknown", summary: res.status === 401 ? "bad_key" : "unreachable", sourceUrl, checkedAt: now };
  const companies = ((res.data as { results?: { companies?: { company: { name: string; jurisdiction_code?: string; incorporation_date?: string; current_status?: string; opencorporates_url?: string } }[] } })?.results?.companies ?? []).map((c) => c.company);
  if (!companies.length) return { id: "registry", status: "warn", summary: "no_match", sourceUrl, checkedAt: now };
  const top = companies[0];
  const bits = [top.name, top.jurisdiction_code?.toUpperCase(), top.incorporation_date ? `est. ${top.incorporation_date}` : "", top.current_status ?? ""].filter(Boolean);
  return { id: "registry", status: "ok", summary: `${bits.join(" · ")} (${companies.length} result${companies.length > 1 ? "s" : ""})`, sourceUrl: top.opencorporates_url ?? sourceUrl, checkedAt: now };
}

async function checkSanctions(input: VerifyInput, keys: VerificationKeys, offline: boolean): Promise<VerificationCheck> {
  const now = Date.now();
  const sourceUrl = `https://www.opensanctions.org/search/?q=${encodeURIComponent(input.company)}`;
  if (!keys.openSanctions) return { id: "sanctions", status: "skipped", summary: "no_key", sourceUrl, checkedAt: now };
  if (offline) return { id: "sanctions", status: "unknown", summary: "offline", sourceUrl, checkedAt: now };
  const res = await fetchJson(`https://api.opensanctions.org/search/default?q=${encodeURIComponent(input.company)}&limit=5`, { Authorization: `ApiKey ${keys.openSanctions}` });
  if (!res.ok) return { id: "sanctions", status: "unknown", summary: res.status === 401 ? "bad_key" : "unreachable", sourceUrl, checkedAt: now };
  const results = ((res.data as { results?: { caption?: string; score?: number; datasets?: string[] }[] })?.results ?? []);
  const strong = results.filter((r) => (r.score ?? 0) >= 0.7);
  if (strong.length) return { id: "sanctions", status: "bad", summary: `${strong.length} possible match: ${strong.map((r) => r.caption).filter(Boolean).slice(0, 3).join(", ")}`, sourceUrl, checkedAt: now };
  return { id: "sanctions", status: "ok", summary: "no_match", sourceUrl, checkedAt: now };
}

async function checkDomainAge(domain: string, offline: boolean): Promise<VerificationCheck> {
  const now = Date.now();
  const sourceUrl = domain ? `https://lookup.icann.org/en/lookup?q=${encodeURIComponent(domain)}` : undefined;
  if (!domain) return { id: "domain_age", status: "skipped", summary: "no_domain", checkedAt: now };
  if (offline) return { id: "domain_age", status: "unknown", summary: "offline", sourceUrl, checkedAt: now };
  const reg1 = registrable(domain);
  const tld = reg1.split(".").pop() ?? "";
  await rdapBaseFor(tld);
  const map = await bootstrapPromise!;
  const baseUrl = map[tld] ?? null;
  let res: { ok: boolean; status: number; data?: unknown };
  if (baseUrl) {
    res = await fetchJson(`${baseUrl.replace(/\/?$/, "/")}domain/${encodeURIComponent(reg1)}`);
  } else if (Object.keys(map).length) {
    // The TLD has no RDAP service in the IANA bootstrap (e.g. .sa, .ae, .eg, .de): skip the request that would 404.
    return { id: "domain_age", status: "unknown", summary: "no_rdap", sourceUrl, checkedAt: now };
  } else {
    res = await fetchJson(`https://rdap.org/domain/${encodeURIComponent(reg1)}`);
  }
  if (!res.ok) return { id: "domain_age", status: "unknown", summary: res.status === 404 ? "not_found" : "unreachable", sourceUrl, checkedAt: now };
  const events = ((res.data as { events?: { eventAction?: string; eventDate?: string }[] })?.events ?? []);
  const reg = events.find((e) => e.eventAction === "registration")?.eventDate;
  if (!reg) return { id: "domain_age", status: "unknown", summary: "no_date", sourceUrl, checkedAt: now };
  const date = new Date(reg);
  const years = (now - date.getTime()) / (365.25 * 24 * 3600 * 1000);
  const status: VerificationStatus = years >= 2 ? "ok" : "warn";
  return { id: "domain_age", status, summary: `${date.toISOString().slice(0, 10)} (${years < 1 ? `${Math.max(0, Math.round(years * 12))} mo` : `${years.toFixed(1)} yr`})`, sourceUrl, checkedAt: now };
}

function checkEmailDomain(input: VerifyInput, webDomain: string): VerificationCheck {
  const now = Date.now();
  const domains = emailDomains(input.emails);
  if (!domains.length) return { id: "email_domain", status: "skipped", summary: "no_email", checkedAt: now };
  const corporate = domains.filter((d) => !FREE_MAIL.has(registrable(d)));
  if (!webDomain) {
    if (!corporate.length) return { id: "email_domain", status: "warn", summary: `free_mail: ${domains.join(", ")}`, checkedAt: now };
    return { id: "email_domain", status: "unknown", summary: `no_website: ${corporate.join(", ")}`, checkedAt: now };
  }
  const match = domains.some((d) => registrable(d) === registrable(webDomain));
  if (match) return { id: "email_domain", status: "ok", summary: `match: ${registrable(webDomain)}`, checkedAt: now };
  if (!corporate.length) return { id: "email_domain", status: "warn", summary: `free_mail: ${domains.join(", ")}`, checkedAt: now };
  return { id: "email_domain", status: "warn", summary: `mismatch: ${domains.join(", ")} / ${webDomain}`, checkedAt: now };
}

async function checkWebsite(domain: string, offline: boolean): Promise<VerificationCheck> {
  const now = Date.now();
  if (!domain) return { id: "website", status: "skipped", summary: "no_website", checkedAt: now };
  const sourceUrl = `https://${domain}`;
  if (offline) return { id: "website", status: "unknown", summary: "offline", sourceUrl, checkedAt: now };
  // Browsers cannot read cross-origin responses; an opaque response still proves the server answered.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    await fetch(sourceUrl, { mode: "no-cors", signal: controller.signal, cache: "no-store" });
    return { id: "website", status: "ok", summary: "reachable", sourceUrl, checkedAt: now };
  } catch {
    // Network failure can mean the site is down or blocks foreign requests: try loading its icon as an image
    // (image loads are not subject to CORS); if that loads, the server answered.
    if (await imageProbe(`https://${domain}/favicon.ico`, 8000)) return { id: "website", status: "ok", summary: "reachable", sourceUrl, checkedAt: now };
    return { id: "website", status: "warn", summary: "unreachable", sourceUrl, checkedAt: now };
  } finally {
    clearTimeout(timer);
  }
}

function imageProbe(url: string, timeoutMs: number): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof Image === "undefined") return resolve(false);
    const img = new Image();
    const timer = setTimeout(() => { img.src = ""; resolve(false); }, timeoutMs);
    img.onload = () => { clearTimeout(timer); resolve(true); };
    // A 404 icon still means the server answered; only network/TLS failures are inconclusive, and those also fire onerror.
    img.onerror = () => { clearTimeout(timer); resolve(false); };
    img.referrerPolicy = "no-referrer";
    img.src = url;
  });
}

export function overallFromChecks(checks: VerificationCheck[]): CompanyVerification["overall"] {
  if (checks.some((c) => c.status === "bad")) return "red";
  const conclusive = checks.filter((c) => c.status === "ok" || c.status === "warn");
  if (!conclusive.length) return "unknown";
  if (checks.some((c) => c.status === "warn")) return "yellow";
  // Green only if at least two independent checks are positive.
  return conclusive.filter((c) => c.status === "ok").length >= 2 ? "green" : "unknown";
}

export async function runVerification(input: VerifyInput, keys: VerificationKeys): Promise<CompanyVerification> {
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const webDomain = normalizeDomain(input.website) || emailDomains(input.emails).find((d) => !FREE_MAIL.has(registrable(d))) || "";
  const [registry, sanctions, domainAge, website] = await Promise.all([
    checkRegistry(input, keys, offline),
    checkSanctions(input, keys, offline),
    checkDomainAge(webDomain, offline),
    checkWebsite(normalizeDomain(input.website), offline),
  ]);
  const checks = [registry, sanctions, domainAge, checkEmailDomain(input, normalizeDomain(input.website)), website];
  return { checks, overall: overallFromChecks(checks), checkedAt: Date.now() };
}

export type DeepLink = { id: string; label: string; url: string };

export function deepLinks(input: VerifyInput): DeepLink[] {
  const q = encodeURIComponent(input.company.trim());
  const qc = encodeURIComponent(`${input.company} ${input.country ?? ""}`.trim());
  return [
    { id: "opencorporates", label: "OpenCorporates", url: `https://opencorporates.com/companies?q=${q}` },
    { id: "opensanctions", label: "OpenSanctions", url: `https://www.opensanctions.org/search/?q=${q}` },
    { id: "bluebook", label: "Blue Book", url: `https://www.google.com/search?q=${encodeURIComponent(`site:bluebookservices.com "${input.company.trim()}"`)}` },
    { id: "drc", label: "DRC", url: `https://fvdrc.com/?s=${q}` },
    { id: "registries", label: "National registries", url: `https://www.google.com/search?q=${encodeURIComponent(`${input.company} ${input.country ?? ""} company register`.trim())}` },
    { id: "google", label: "Google", url: `https://www.google.com/search?q=${qc}` },
    { id: "maps", label: "Google Maps", url: `https://www.google.com/maps/search/${qc}` },
    { id: "complaints", label: "Complaints / scam", url: `https://www.google.com/search?q=${encodeURIComponent(`${input.company} complaints OR scam OR fraud`)}` },
    { id: "linkedin", label: "LinkedIn", url: `https://www.linkedin.com/search/results/companies/?keywords=${q}` },
    { id: "dnb", label: "D&B", url: `https://www.dnb.com/business-directory/company-search.html?term=${q}` },
  ];
}
