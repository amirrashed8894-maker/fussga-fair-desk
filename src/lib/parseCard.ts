export type ParsedCard = {
  fullName: string;
  jobTitle: string;
  company: string;
  country: string;
  city: string;
  phone: string;
  mobile: string;
  whatsapp: string;
  emails: string;
  website: string;
  address: string;
  social: string;
};

const COUNTRIES: { en: string; ar: string; aliases: string[] }[] = [
  { en: "Egypt", ar: "مصر", aliases: ["egypt", "مصر"] },
  { en: "Türkiye", ar: "تركيا", aliases: ["türkiye", "turkiye", "turkey", "تركيا"] },
  { en: "Saudi Arabia", ar: "السعودية", aliases: ["saudi arabia", "ksa", "السعودية", "السعوديه"] },
  { en: "United Arab Emirates", ar: "الإمارات", aliases: ["united arab emirates", "uae", "الإمارات", "الامارات"] },
  { en: "Kuwait", ar: "الكويت", aliases: ["kuwait", "الكويت"] },
  { en: "Qatar", ar: "قطر", aliases: ["qatar", "قطر"] },
  { en: "Bahrain", ar: "البحرين", aliases: ["bahrain", "البحرين"] },
  { en: "Oman", ar: "عُمان", aliases: ["oman", "عمان", "عُمان"] },
  { en: "Jordan", ar: "الأردن", aliases: ["jordan", "الأردن", "الاردن"] },
  { en: "Lebanon", ar: "لبنان", aliases: ["lebanon", "لبنان"] },
  { en: "Iraq", ar: "العراق", aliases: ["iraq", "العراق"] },
  { en: "Morocco", ar: "المغرب", aliases: ["morocco", "المغرب"] },
  { en: "Tunisia", ar: "تونس", aliases: ["tunisia", "تونس"] },
  { en: "Algeria", ar: "الجزائر", aliases: ["algeria", "الجزائر"] },
  { en: "Libya", ar: "ليبيا", aliases: ["libya", "ليبيا"] },
  { en: "Sudan", ar: "السودان", aliases: ["sudan", "السودان"] },
  { en: "Germany", ar: "ألمانيا", aliases: ["germany", "deutschland", "ألمانيا", "المانيا"] },
  { en: "Netherlands", ar: "هولندا", aliases: ["netherlands", "holland", "هولندا"] },
  { en: "France", ar: "فرنسا", aliases: ["france", "فرنسا"] },
  { en: "Italy", ar: "إيطاليا", aliases: ["italy", "italia", "إيطاليا", "ايطاليا"] },
  { en: "Spain", ar: "إسبانيا", aliases: ["spain", "españa", "إسبانيا", "اسبانيا"] },
  { en: "United Kingdom", ar: "المملكة المتحدة", aliases: ["united kingdom", "uk", "britain", "england", "المملكة المتحدة"] },
  { en: "Poland", ar: "بولندا", aliases: ["poland", "polska", "بولندا"] },
  { en: "Russia", ar: "روسيا", aliases: ["russia", "روسيا"] },
  { en: "China", ar: "الصين", aliases: ["china", "الصين"] },
  { en: "India", ar: "الهند", aliases: ["india", "الهند"] },
  { en: "United States", ar: "الولايات المتحدة", aliases: ["united states", "usa", "u.s.a", "america"] },
  { en: "Kenya", ar: "كينيا", aliases: ["kenya", "كينيا"] },
  { en: "South Africa", ar: "جنوب أفريقيا", aliases: ["south africa", "جنوب أفريقيا", "جنوب افريقيا"] },
  { en: "Greece", ar: "اليونان", aliases: ["greece", "اليونان"] },
  { en: "Romania", ar: "رومانيا", aliases: ["romania", "رومانيا"] },
];

const CITIES = [
  "Cairo", "Alexandria", "Giza", "Damanhour", "Istanbul", "Ankara", "Izmir", "Dubai", "Abu Dhabi",
  "Riyadh", "Jeddah", "Dammam", "Kuwait City", "Doha", "Manama", "Muscat", "Amman", "Beirut",
  "Casablanca", "Tunis", "Algiers", "Berlin", "Hamburg", "Rotterdam", "Amsterdam", "Paris", "Milan",
  "Rome", "Madrid", "London", "Warsaw", "Moscow", "Mumbai", "Nairobi", "القاهرة", "الإسكندرية",
  "الاسكندرية", "الجيزة", "دمنهور", "إسطنبول", "اسطنبول", "دبي", "أبوظبي", "الرياض", "جدة",
];

const COMPANY_RE =
  /(\b(ltd|llc|inc|gmbh|company|corp|trading|imports|exports|foods|agro|group|holding)\b|l\.l\.c|s\.a\.e|\bco\.|شركة|مؤسسة|للتجارة|للاستيراد|للتصدير|مصنع|محدودة)/i;
const TITLE_RE =
  /(manager|director|owner|buyer|purchas|sales|ceo|founder|officer|head of|general manager|müdür|ihracat|مدير|مديرة|مالك|مالكة|صاحب|صاحبة|مشتريات|رئيس)/i;
const ADDRESS_RE =
  /(street|st\.|road|rd\.|avenue|ave\.|district|floor|building|p\.o|po box|box\b|شارع|حي|مبنى|الدور|منطقة|عمارة)/i;
const SOCIAL_RE = /(linkedin|instagram|facebook|fb\.com|twitter|x\.com|tiktok|youtube|wa\.me)/i;
const WHATSAPP_RE = /whats?\s*app|واتس|واتساب/i;
const MOBILE_RE = /\b(mobile|mob\.?|cell|gsm)\b|جوال|موبايل|محمول/i;

const ARABIC_RE = /[\u0600-\u06FF]/;
const LATIN_RE = /[A-Za-zÀ-ÿ]/;

export function normalizeDigits(input: string) {
  return input
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

function uniq(values: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const value of values) {
    const key = value.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(value.trim());
  }
  return out;
}

function joinPair(a?: string, b?: string) {
  return uniq([a ?? "", b ?? ""]).join(" / ");
}

function findCountry(line: string) {
  const hay = line.toLowerCase();
  const sorted = [...COUNTRIES].sort((a, b) => b.en.length - a.en.length);
  return sorted.find((c) => c.aliases.some((alias) => hay.includes(alias.toLowerCase())));
}

function findCity(line: string) {
  const hay = line.toLowerCase();
  const sorted = [...CITIES].sort((a, b) => b.length - a.length);
  return sorted.find((city) => hay.includes(city.toLowerCase()));
}

function cleanPhone(raw: string) {
  const compact = raw.replace(/[^\d+]/g, "");
  const digits = compact.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 15) return "";
  if (compact.startsWith("+")) return `+${digits}`;
  return digits;
}

export function parseCardText(raw: string): ParsedCard {
  const text = normalizeDigits(raw).replace(/\r/g, "");
  const lines = text
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);

  const emails = uniq(text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? []);
  let withoutEmails = text;
  for (const email of emails) withoutEmails = withoutEmails.split(email).join(" ");

  const urlMatches = withoutEmails.match(/(?:https?:\/\/|www\.)[^\s]+|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?/gi) ?? [];
  const urls = uniq(
    urlMatches
      .map((u) => u.replace(/[),.;]+$/, ""))
      .filter((u) => !emails.some((e) => e.includes(u)) && u.includes(".") && !/^\d/.test(u)),
  );
  const socialUrls = urls.filter((u) => SOCIAL_RE.test(u));
  const websites = urls.filter((u) => !SOCIAL_RE.test(u));

  const phones: string[] = [];
  const mobiles: string[] = [];
  const whatsapps: string[] = [];
  const phoneRe = /(?:\+\d{1,3}[\s().-]*)?(?:\d[\s().-]*){7,14}\d/g;
  for (const line of lines) {
    const found = line.match(phoneRe) ?? [];
    for (const rawPhone of found) {
      const phone = cleanPhone(rawPhone);
      if (!phone) continue;
      if (WHATSAPP_RE.test(line)) whatsapps.push(phone);
      else if (MOBILE_RE.test(line)) mobiles.push(phone);
      else phones.push(phone);
    }
  }

  const consumed = new Set<number>();
  let country = "";
  let city = "";
  const titles: string[] = [];
  const companies: string[] = [];
  const addresses: string[] = [];

  lines.forEach((line, index) => {
    const stripped = line
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "")
      .replace(phoneRe, "")
      .replace(/(?:https?:\/\/|www\.)\S+/gi, "")
      .replace(WHATSAPP_RE, "")
      .replace(MOBILE_RE, "")
      .replace(/^[\s|:;,-]+|[\s|:;,-]+$/g, "")
      .trim();
    if (!stripped || stripped.length < 2) {
      consumed.add(index);
      return;
    }
    const countryHit = findCountry(stripped);
    const cityHit = findCity(stripped);
    if (countryHit && (stripped.length < 40 || cityHit)) {
      country = country || countryHit.en;
      if (cityHit && cityHit.toLowerCase() !== countryHit.en.toLowerCase()) city = city || cityHit;
      consumed.add(index);
      return;
    }
    if (COMPANY_RE.test(stripped) && stripped.length < 90) {
      companies.push(stripped);
      consumed.add(index);
      return;
    }
    if (TITLE_RE.test(stripped) && stripped.length < 80) {
      titles.push(stripped);
      consumed.add(index);
      return;
    }
    if (ADDRESS_RE.test(stripped)) {
      addresses.push(stripped);
      consumed.add(index);
    }
  });

  const leftovers = lines.filter((_, i) => !consumed.has(i)).map((line) =>
    line
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "")
      .replace(phoneRe, "")
      .replace(/(?:https?:\/\/|www\.)\S+/gi, "")
      .trim(),
  ).filter((line) => line.length > 1 && line.length < 70 && /[\p{L}]/u.test(line));

  const latinName = leftovers.find((line) => LATIN_RE.test(line) && !ARABIC_RE.test(line) && line.split(/\s+/).length <= 6);
  const arabicName = leftovers.find((line) => ARABIC_RE.test(line) && line.split(/\s+/).length <= 6);
  const latinTitle = titles.find((line) => LATIN_RE.test(line) && !ARABIC_RE.test(line));
  const arabicTitle = titles.find((line) => ARABIC_RE.test(line));
  const latinCompany = companies.find((line) => LATIN_RE.test(line));
  const arabicCompany = companies.find((line) => ARABIC_RE.test(line) && line !== latinCompany);

  return {
    fullName: joinPair(latinName, arabicName),
    jobTitle: joinPair(latinTitle ?? titles[0], arabicTitle && arabicTitle !== (latinTitle ?? titles[0]) ? arabicTitle : ""),
    company: joinPair(latinCompany ?? companies[0], arabicCompany),
    country,
    city,
    phone: uniq(phones).join(" · "),
    mobile: uniq(mobiles).join(" · "),
    whatsapp: uniq(whatsapps).join(" · "),
    emails: emails.join(", "),
    website: websites[0] ?? "",
    address: addresses.join(", "),
    social: socialUrls.join(" · "),
  };
}

export function mergeParsed(current: ParsedCard, parsed: ParsedCard, mode: "empty" | "replace"): ParsedCard {
  const next = { ...current };
  (Object.keys(parsed) as (keyof ParsedCard)[]).forEach((key) => {
    const value = parsed[key].trim();
    if (!value) return;
    if (mode === "replace" || !next[key].trim()) next[key] = value;
  });
  return next;
}
