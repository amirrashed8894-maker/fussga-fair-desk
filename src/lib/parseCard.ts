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
  "Antalya", "Mersin", "Bursa", "Adana", "Gaziantep", "Konya", "Sharjah", "Ajman", "Medina", "Mecca",
  "Basra", "Baghdad", "Erbil", "Tripoli", "Benghazi", "Khartoum", "Rabat", "Marrakech", "Agadir", "Valencia",
  "Barcelona", "Munich", "Frankfurt", "Cologne", "Lyon", "Marseille", "Athens", "Bucharest", "Kyiv", "Odessa",
  "St. Petersburg", "Shanghai", "Beijing", "Delhi", "Karachi", "Lagos", "Accra", "Addis Ababa", "Johannesburg", "Cape Town",
  "6th of October", "10th of Ramadan", "Sadat City", "Port Said", "Suez", "Ismailia", "Tanta", "Mansoura", "Luxor", "Aswan",
  "المنصورة", "طنطا", "بورسعيد", "السويس", "الإسماعيلية", "الشارقة", "عجمان", "المدينة المنورة", "مكة", "الدمام",
  "الكويت", "الدوحة", "المنامة", "مسقط", "عمان", "بيروت", "بغداد", "البصرة", "أربيل", "طرابلس", "الخرطوم", "الدار البيضاء",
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

const fold = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i").toLowerCase();

function findCity(line: string) {
  const hay = fold(line);
  const sorted = [...CITIES].sort((a, b) => b.length - a.length);
  return sorted.find((city) => hay.includes(fold(city)));
}

const DIAL_CODES: [string, string][] = [
  ["971", "United Arab Emirates"], ["966", "Saudi Arabia"], ["965", "Kuwait"], ["974", "Qatar"],
  ["973", "Bahrain"], ["968", "Oman"], ["962", "Jordan"], ["961", "Lebanon"], ["964", "Iraq"],
  ["963", "Syria"], ["970", "Palestine"], ["212", "Morocco"], ["216", "Tunisia"], ["213", "Algeria"],
  ["218", "Libya"], ["249", "Sudan"], ["967", "Yemen"], ["20", "Egypt"], ["90", "Türkiye"],
  ["49", "Germany"], ["31", "Netherlands"], ["33", "France"], ["39", "Italy"], ["34", "Spain"],
  ["44", "United Kingdom"], ["7", "Russia"], ["86", "China"], ["91", "India"], ["1", "United States"],
  ["254", "Kenya"], ["27", "South Africa"], ["30", "Greece"], ["40", "Romania"], ["32", "Belgium"],
  ["41", "Switzerland"], ["43", "Austria"], ["48", "Poland"], ["46", "Sweden"], ["45", "Denmark"],
  ["351", "Portugal"], ["353", "Ireland"], ["55", "Brazil"], ["52", "Mexico"], ["81", "Japan"],
  ["82", "South Korea"], ["60", "Malaysia"], ["62", "Indonesia"], ["65", "Singapore"], ["92", "Pakistan"],
  ["880", "Bangladesh"], ["234", "Nigeria"], ["251", "Ethiopia"],
];

export function countryFromDialCode(phone: string): string {
  const compact = phone.replace(/[^\d+]/g, "");
  let digits = "";
  if (compact.startsWith("+")) digits = compact.slice(1);
  else if (compact.startsWith("00")) digits = compact.slice(2);
  else return "";
  const sorted = [...DIAL_CODES].sort((a, b) => b[0].length - a[0].length);
  return sorted.find(([code]) => digits.startsWith(code))?.[1] ?? "";
}

const EMAIL_RE = /[A-Z0-9._%+-]+\s?@\s?[A-Z0-9-]+(?:\s?\.\s?[A-Z0-9-]+)*\s?\.\s?[A-Z]{2,}/gi;
const URL_RE = /(?:https?:\/\/|www\.)[^\s|,;]+|\b(?:[a-z0-9-]+\.)+(?:com|net|org|eg|tr|sa|ae|co|io|de|uk|info|biz|eu|ru|cn|qa|kw|bh|om|jo|lb|ma|tn|dz)(?:\.[a-z]{2})?(?:\/[^\s|,;]*)?/gi;
const SOCIAL_HANDLE_RE = /(?:^|[\s|,(])(@[A-Za-z0-9._]{3,30})\b/g;
const PHONE_RE = /(?:\+|00)?\s?\(?\d[\d\s().\-/]{5,22}\d/g;
// A label must be followed by ":" / "." / "-" or directly by the number, so "M" in "Mehmet" is never a label.
const LABEL_PHONE_RE = /^\s*(?:telephone|telefon|phone|tel|ph|office|off|landline|fax|sabit|t|p|f|هاتف|تليفون|تلفون|فاكس)(?:\s*[:.\-]\s*|\s+(?=[+(\d]))/i;
const LABEL_MOBILE_RE = /^\s*(?:mobile|mobil|mob|cell|gsm|cep|m|جوال|موبايل|محمول)(?:\s*[:.\-]\s*|\s+(?=[+(\d]))/i;
const LABEL_WA_RE = /^\s*(?:whats?\s*app|wa|واتس|واتساب)(?:\s*[:.\-]\s*|\s+(?=[+(\d]))/i;
const FAX_RE = /\bfax\b|فاكس/i;

/** Build 20j: field labels printed on cards. They are never a company or a name. */
const LABEL_WORD = "e-?mail|e\\.?\\s?mail|mail|web(?:site)?|www|url|site|tel(?:ephone)?|telefon|phone|mobile|mobil|mob|cell|gsm|cep|fax|address|addr|adres|office|direct|whats?\\s*app|skype|linkedin|contact|ph|tlf|بريد|إيميل|ايميل|موقع|هاتف|تليفون|جوال|موبايل|فاكس|عنوان|واتساب";
const LABEL_ONLY_RE = new RegExp(`^(?:${LABEL_WORD})(?:\\s*(?:[:.\\-/|]\\s*)?(?:${LABEL_WORD}))*\\s*[:.\\-]*$`, "i");
const LEADING_LABEL_RE = new RegExp(`^(?:${LABEL_WORD})\\s*[:.\\-]\\s*`, "i");
export function isLabelWord(value: string): boolean {
  return LABEL_ONLY_RE.test(value.trim().replace(/[\s:;.\-|]+$/g, "").trim());
}
/** Build 20j: OCR noise ("EEE EEE ——m—m—m———S=S—SSS") is never a company or a name. */
export function isNoise(value: string): boolean {
  const compact = value.replace(/\s/g, "");
  if (compact.length < 2) return true;
  const letters = (compact.match(/[\p{L}]/gu) ?? []).length;
  if (letters / compact.length < 0.8) return true;
  const words = value.split(/\s+/).filter(Boolean);
  const real = words.filter((w) => /[\p{L}]{2,}/u.test(w) && !/^(.)\1+$/iu.test(w));
  return real.length === 0 || real.length < Math.ceil(words.length / 2);
}
const isAllCaps = (value: string) => /[A-Z]{2}/.test(value) && value === value.toUpperCase() && !/[a-z]/.test(value);

const SALUTATION_RE = /^(mr|mrs|ms|miss|dr|eng|prof|ing|müh|sayın)\.?\s+/i;

const TITLE_WORDS = /(manager|director|owner|buyer|purchas|sales|ceo|cfo|coo|cto|founder|officer|head of|president|chairman|partner|executive|supervisor|coordinator|specialist|consultant|engineer|representative|müdür|müdür[üu]|mudur|genel müdür|ihracat|satın alma|satış|sahibi|ortak|yönetici|مدير|مديرة|مالك|مالكة|صاحب|صاحبة|مشتريات|رئيس|مسؤول|مهندس|تنفيذي)/i;
const COMPANY_WORDS = /(\b(ltd|llc|inc|gmbh|company|corp|trading|imports?|exports?|foods?|agro|group|holding|industries|san|tic|şti|a\.ş|limited)\b|l\.l\.c|s\.a\.e|\bco\.|ltd\.|şti\.|a\.ş\.|شركة|مؤسسة|للتجارة|للاستيراد|للتصدير|مصنع|محدودة|شركه)/i;
const ADDRESS_WORDS = /(street|st\.|road|rd\.|avenue|ave\.|district|floor|building|bldg|p\.o|po box|box\b|zone|industrial|block|plaza|tower|mah\.|mahalle|cad\.|cadde|sok\.|sokak|no[:.]?\s*\d|kat\b|شارع|حي|مبنى|الدور|منطقة|عمارة|طريق|ميدان)/i;

/**
 * Expected total digits INCLUDING the country code, for international numbers.
 * [dial code, min total digits, max total digits]
 */
const INTL_LENGTHS: [string, number, number][] = [
  ["966", 12, 12], ["971", 12, 12], ["965", 11, 11], ["974", 11, 11], ["973", 11, 11], ["968", 11, 11],
  ["962", 11, 12], ["961", 10, 11], ["964", 12, 13], ["20", 11, 12], ["90", 12, 12], ["49", 11, 14],
  ["44", 12, 12], ["33", 11, 11], ["39", 11, 13], ["34", 11, 11], ["31", 11, 11], ["7", 11, 11],
  ["86", 12, 13], ["91", 12, 12], ["1", 11, 11],
];

function dialForCountry(country: string): string {
  return DIAL_CODES.find(([, name]) => name === country)?.[0] ?? "";
}

function intlLengthOk(digits: string): boolean {
  const sorted = [...INTL_LENGTHS].sort((a, b) => b[0].length - a[0].length);
  const row = sorted.find(([code]) => digits.startsWith(code));
  if (!row) return digits.length >= 8 && digits.length <= 15;
  return digits.length >= row[1] && digits.length <= row[2];
}

/** Junk from OCR noise: too few distinct digits (e.g. 888888880) or too short. */
function isJunkNumber(digits: string): boolean {
  if (digits.length < 7) return true;
  const counts = new Map<string, number>();
  for (const d of digits) counts.set(d, (counts.get(d) ?? 0) + 1);
  if (counts.size <= 2) return true;
  const top = Math.max(...counts.values());
  return top / digits.length >= 0.7;
}

/**
 * Normalise one extracted phone.
 * - "4966…" where the "+" was misread as "4": drop the 4 and use "+".
 * - numbers written with the country code but no "+": add "+".
 * - junk (repeated digits / wrong length) → "".
 * contextDial = dial code of the card's country (from address/city/website/email), used to disambiguate.
 */
function normalizePhone(value: string, contextDial: string): string {
  const plus = value.startsWith("+");
  let digits = value.replace(/\D/g, "");
  if (plus) return isJunkNumber(digits) ? "" : `+${digits}`;
  if (digits.startsWith("00")) digits = digits.slice(2);

  const misreadCandidate = digits.startsWith("4") ? digits.slice(1) : "";
  const misreadOk = Boolean(misreadCandidate) && countryFromDialCode(`+${misreadCandidate}`) !== "" && intlLengthOk(misreadCandidate);
  const directOk = countryFromDialCode(`+${digits}`) !== "" && intlLengthOk(digits);

  if (misreadOk && directOk) {
    // Ambiguous (e.g. 4966… = Germany 49 or misread +966). Prefer the card's country.
    if (contextDial && misreadCandidate.startsWith(contextDial) && !digits.startsWith(contextDial)) return `+${misreadCandidate}`;
    if (contextDial && digits.startsWith(contextDial) && !misreadCandidate.startsWith(contextDial)) return `+${digits}`;
    // No context: a leading "4" before a 3-digit Gulf/Arab code (966, 971, 965…) is almost always a misread "+".
    if (/^4(96[0-9]|97[0-9])/.test(digits)) return `+${misreadCandidate}`;
    return `+${digits}`;
  }
  if (misreadOk) return `+${misreadCandidate}`;
  if (directOk) return `+${digits}`;

  // National format: if we know the country and the number starts with 0, convert to international.
  if (contextDial && digits.startsWith("0") && intlLengthOk(contextDial + digits.slice(1))) return `+${contextDial}${digits.slice(1)}`;
  if (isJunkNumber(digits)) return "";
  return digits;
}

type PhoneHit = { value: string; kind: "phone" | "mobile" | "whatsapp" };

function cleanPhone(raw: string) {
  let compact = raw.replace(/[^\d+]/g, "");
  if (compact.startsWith("00")) compact = `+${compact.slice(2)}`;
  const plus = compact.startsWith("+");
  const digits = compact.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return "";
  return plus ? `+${digits}` : digits;
}

function extractPhones(line: string): PhoneHit[] {
  const hits: PhoneHit[] = [];
  // Split on separators that usually divide two numbers: " / ", " | ", "  " (2+ spaces), ","
  const pieces = line
    .split(/\s+\/\s+|\s*\|\s*|\s{2,}|\s+·\s+|,\s+(?=\+|\d{3})/)
    .flatMap((part) => part.split(/\s+(?=(?:mob(?:ile)?|mobil|cell|gsm|cep|tel|phone|fax|whats?\s*app|جوال|موبايل|محمول|هاتف|فاكس|واتساب)\s*[:.\-]?\s*[+(\d])/i));
  for (const piece of pieces) {
    if (EMAIL_RE.test(piece)) { EMAIL_RE.lastIndex = 0; continue; }
    EMAIL_RE.lastIndex = 0;
    let kind: PhoneHit["kind"] = "phone";
    if (LABEL_WA_RE.test(piece) || WHATSAPP_RE.test(piece)) kind = "whatsapp";
    else if (LABEL_MOBILE_RE.test(piece) || MOBILE_RE.test(piece)) kind = "mobile";
    else if (FAX_RE.test(piece)) kind = "phone";
    for (const m of piece.match(PHONE_RE) ?? []) {
      const value = cleanPhone(m);
      if (!value) continue;
      // reject things like dates or postal codes: needs >= 7 digits
      if (value.replace(/\D/g, "").length < 7) continue;
      hits.push({ value, kind });
    }
  }
  return hits;
}

function isLikelyName(line: string) {
  const words = line.replace(SALUTATION_RE, "").split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 5) return false;
  if (/\d/.test(line)) return false;
  if (TITLE_WORDS.test(line) || COMPANY_WORDS.test(line) || ADDRESS_WORDS.test(line)) return false;
  const latin = words.every((w) => /^[A-ZÀ-Ý][\p{L}'’.-]*$|^[A-ZÀ-Ý.'’-]+$/u.test(w));
  const arabic = ARABIC_RE.test(line) && words.every((w) => ARABIC_RE.test(w));
  return latin || arabic;
}

export function parseCardText(raw: string): ParsedCard {
  const text = normalizeDigits(raw)
    .replace(/\r/g, "")
    // Invisible bidi marks inserted by OCR around mixed-direction text.
    .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
    // A single stray Arabic letter at the end of a Latin line (noise from the mixed model).
    .split("\n")
    .map((line) => (/[A-Za-z]{4}/.test(line) && !/[\u0600-\u06FF]{2}/.test(line) ? line.replace(/\s+[\u0600-\u06FF]\s*$/, "") : line))
    .join("\n")
    // "domain, com" / "domain. com" -> "domain.com"
    .replace(/([a-z0-9-])[,.]\s+(com|net|org|eg|sa|ae|tr|de|uk|co)\b/gi, "$1.$2");
  const lines = text
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean);
  const wide = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  // Emails (OCR sometimes inserts spaces around @ or dots)
  const emails = uniq((text.match(EMAIL_RE) ?? []).map((e) => e.replace(/\s+/g, "").toLowerCase()));
  let withoutEmails = text;
  for (const e of text.match(EMAIL_RE) ?? []) withoutEmails = withoutEmails.split(e).join(" ");

  const urlMatches = withoutEmails.match(URL_RE) ?? [];
  const urls = uniq(
    urlMatches
      .map((u) => u.replace(/[),.;:]+$/, ""))
      .filter((u) => u.includes(".") && !/^\d/.test(u) && !emails.some((e) => e.endsWith(u.toLowerCase()))),
  );
  const social: string[] = urls.filter((u) => SOCIAL_RE.test(u));
  const websites = urls.filter((u) => !SOCIAL_RE.test(u));
  for (const line of lines) {
    for (const m of line.matchAll(SOCIAL_HANDLE_RE)) {
      const handle = m[1];
      if (!handle.includes(".") || SOCIAL_RE.test(line)) social.push(SOCIAL_RE.test(line) ? `${line.match(SOCIAL_RE)?.[0]} ${handle}` : handle);
    }
  }

  const phones: string[] = [];
  const mobiles: string[] = [];
  const whatsapps: string[] = [];
  for (const line of wide) {
    const stripped = line.replace(EMAIL_RE, " ").replace(URL_RE, " ");
    EMAIL_RE.lastIndex = 0;
    URL_RE.lastIndex = 0;
    for (const hit of extractPhones(stripped)) {
      if (hit.kind === "whatsapp") whatsapps.push(hit.value);
      else if (hit.kind === "mobile") mobiles.push(hit.value);
      else phones.push(hit.value);
    }
  }
  // If nothing was labelled mobile but one of the plain numbers is an international mobile, keep as is.

  const consumed = new Set<number>();
  let country = "";
  let city = "";
  const titles: string[] = [];
  const companies: string[] = [];
  const addresses: string[] = [];

  const stripContacts = (line: string) =>
    line
      .replace(EMAIL_RE, "")
      .replace(URL_RE, "")
      .replace(PHONE_RE, "")
      .replace(LABEL_WA_RE, "")
      .replace(LABEL_MOBILE_RE, "")
      .replace(LABEL_PHONE_RE, "")
      .replace(/^[\s|:;,-]+|[\s|:;,-]+$/g, "")
      .replace(LEADING_LABEL_RE, "")
      .trim();
  const cleanLeftover = (line: string) => { const s = stripContacts(line); return isLabelWord(s) ? "" : s; };

  lines.forEach((line, index) => {
    EMAIL_RE.lastIndex = 0; URL_RE.lastIndex = 0; PHONE_RE.lastIndex = 0;
    const stripped = cleanLeftover(line);
    if (!stripped || stripped.length < 2 || !/[\p{L}]/u.test(stripped)) {
      consumed.add(index);
      return;
    }
    const countryHit = findCountry(stripped);
    const cityHit = findCity(stripped);
    const isAddress = ADDRESS_WORDS.test(stripped) || /\d/.test(stripped);
    if ((countryHit || cityHit) && !isAddress && stripped.length < 40) {
      if (countryHit) country = country || countryHit.en;
      if (cityHit && (!countryHit || cityHit.toLowerCase() !== countryHit.en.toLowerCase())) city = city || cityHit;
      consumed.add(index);
      return;
    }
    if (countryHit) country = country || countryHit.en;
    if (cityHit) city = city || cityHit;
    if (isAddress && (ADDRESS_WORDS.test(stripped) || (cityHit && /\d/.test(stripped)))) {
      addresses.push(stripped);
      consumed.add(index);
      return;
    }
    if (COMPANY_WORDS.test(stripped) && stripped.length < 90 && !TITLE_WORDS.test(stripped)) {
      companies.push(stripped);
      consumed.add(index);
      return;
    }
    if (TITLE_WORDS.test(stripped) && stripped.length < 80) {
      titles.push(stripped);
      consumed.add(index);
      return;
    }
  });

  const leftovers = lines
    .map((line, i) => ({ i, text: consumed.has(i) ? "" : cleanLeftover(line) }))
    .filter((row) => row.text.length > 1 && row.text.length < 70 && /[\p{L}]/u.test(row.text));

  const nameRows = leftovers.filter((row) => isLikelyName(row.text));
  let latinName = nameRows.find((row) => LATIN_RE.test(row.text) && !ARABIC_RE.test(row.text))?.text ?? "";
  let arabicName = nameRows.find((row) => ARABIC_RE.test(row.text))?.text ?? "";
  if (!latinName && !arabicName && leftovers.length) {
    // Fallback: first leftover near the title line, else first leftover.
    const titleIndex = lines.findIndex((line) => TITLE_WORDS.test(line));
    const near = titleIndex > 0 ? leftovers.find((row) => row.i === titleIndex - 1) : undefined;
    const pick = near ?? leftovers[0];
    if (ARABIC_RE.test(pick.text)) arabicName = pick.text;
    else latinName = pick.text;
  }
  latinName = latinName.replace(SALUTATION_RE, "").replace(/\bAI(?=-[A-Z])/g, "Al");
  if (isLabelWord(latinName) || (latinName && isNoise(latinName))) latinName = "";
  if (isLabelWord(arabicName)) arabicName = "";

  if (!companies.length) {
    // Largest leftover that is not the name, often the logo text / company.
    const ok = (row: { text: string }) => row.text !== latinName && row.text !== arabicName && row.text.split(/\s+/).length <= 6 && !isLabelWord(row.text) && !isNoise(row.text) && !TITLE_WORDS.test(row.text) && !/\d/.test(row.text);
    const candidate = leftovers.find((row) => ok(row) && isAllCaps(row.text)) ?? leftovers.find((row) => ok(row) && !(latinName && /^[A-Z][a-z]+ [A-Z]/.test(row.text)));
    if (candidate) companies.push(candidate.text);
  }

  if (!country) {
    const tld = /\.(sa|ae|eg|tr|de|kw|qa|bh|om|jo|lb)\b/i.exec(`${websites[0] ?? ""} ${emails.join(" ")}`);
    const tldCountry: Record<string, string> = { sa: "Saudi Arabia", ae: "United Arab Emirates", eg: "Egypt", tr: "Türkiye", de: "Germany", kw: "Kuwait", qa: "Qatar", bh: "Bahrain", om: "Oman", jo: "Jordan", lb: "Lebanon" };
    if (tld) country = tldCountry[tld[1].toLowerCase()] ?? "";
  }
  const contextDial = dialForCountry(country);
  const fix = (list: string[]) => uniq(list.map((p) => normalizePhone(p, contextDial)).filter(Boolean));
  const fixedPhones = fix(phones);
  const fixedMobiles = fix(mobiles);
  const fixedWhatsapps = fix(whatsapps);

  if (!country) {
    for (const p of [...fixedMobiles, ...fixedPhones, ...fixedWhatsapps]) {
      const c = countryFromDialCode(p);
      if (c) { country = c; break; }
    }
  }

  const latinTitle = titles.find((line) => LATIN_RE.test(line) && !ARABIC_RE.test(line));
  const arabicTitle = titles.find((line) => ARABIC_RE.test(line));
  const goodCompanies = companies.filter((line) => !isLabelWord(line) && !isNoise(line));
  const latinCompany = goodCompanies.find((line) => LATIN_RE.test(line) && isAllCaps(line)) ?? goodCompanies.find((line) => LATIN_RE.test(line));
  const arabicCompany = goodCompanies.find((line) => ARABIC_RE.test(line) && line !== latinCompany);

  return {
    fullName: joinPair(latinName, arabicName),
    jobTitle: joinPair(latinTitle ?? titles[0], arabicTitle && arabicTitle !== (latinTitle ?? titles[0]) ? arabicTitle : ""),
    company: joinPair(latinCompany ?? goodCompanies[0], arabicCompany),
    country,
    city,
    phone: fixedPhones.join(" · "),
    mobile: fixedMobiles.join(" · "),
    whatsapp: fixedWhatsapps.join(" · "),
    emails: emails.join(", "),
    website: websites[0] ?? "",
    address: uniq(addresses).join(", "),
    social: uniq(social).join(" · "),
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
