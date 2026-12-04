import { isArabicCopy, type Client, type CompanyProfile, type Fair, type OrderLine, type ReportVariant, type TeamMember } from "./types";

export { isArabicCopy };

export type ReportPerson = {
  id: string;
  nameEn: string;
  nameAr: string;
  nameTr: string;
  titleEn: string;
  titleAr: string;
  titleTr: string;
  photoUrl: string | null;
};

export type ReportModel = {
  variant: ReportVariant;
  dir: "ltr" | "rtl";
  fair: Fair;
  client: Client;
  orders: OrderLine[];
  team: ReportPerson[];
  company: CompanyProfile;
  cardFrontUrl: string | null;
  cardBackUrl: string | null;
  createdAt: number;
};

export type Copy = {
  kicker: string;
  kicker2: string;
  prepared: string;
  prepared2: string;
  team: string;
  client: string;
  card: string;
  orders: string;
  noOrders: string;
  notes: string;
  followUp: string;
  name: string;
  title: string;
  company: string;
  country: string;
  city: string;
  phone: string;
  mobile: string;
  whatsapp: string;
  email: string;
  website: string;
  address: string;
  social: string;
  barcode: string;
  deepCheck: string;
  riskGreen: string;
  riskYellow: string;
  riskRed: string;
  riskNone: string;
  type: string;
  interest: string;
  product: string;
  packing: string;
  grade: string;
  sizes: string;
  qty: string;
  price: string;
  ship: string;
  hall: string;
  stand: string;
  confidential: string;
  page: string;
  continued: string;
};

const types = {
  importer: { en: "Importer", ar: "مستورد", tr: "İthalatçı" },
  wholesaler: { en: "Wholesaler", ar: "تاجر جملة", tr: "Toptancı" },
  retail: { en: "Retail chain", ar: "سلسلة تجزئة", tr: "Perakende zinciri" },
  distributor: { en: "Distributor", ar: "موزع", tr: "Distribütör" },
};

const interest = {
  high: { en: "Hot", ar: "جاد", tr: "Sıcak" },
  medium: { en: "Warm", ar: "محتمل", tr: "Ilık" },
  low: { en: "Cold", ar: "بارد", tr: "Soğuk" },
};

const units = {
  containers: { en: "containers", ar: "حاوية", tr: "konteyner" },
  pallets: { en: "pallets", ar: "طبلية", tr: "palet" },
  cartons: { en: "cartons", ar: "كرتونة", tr: "koli" },
  tons: { en: "tons", ar: "طن", tr: "ton" },
  container40: { en: "× 40' reefer container", ar: "حاوية 40 قدم مبردة", tr: "× 40' reefer konteyner" },
  container20: { en: "× 20' container", ar: "حاوية 20 قدم", tr: "× 20' konteyner" },
};

export function reportCopy(variant: ReportVariant): Copy {
  if (variant === "levent") {
    return {
      kicker: "Client brief",
      kicker2: "Müşteri özeti",
      prepared: "Prepared for Mr. Levent Köklü together with Amir Rashed",
      prepared2: "Sayın Levent Köklü ve Amir Rashed için hazırlanmıştır",
      team: "Team · Ekip",
      client: "Client · Müşteri",
      card: "Business card · Kartvizit",
      orders: "Order request · Sipariş talebi",
      noOrders: "No product request was recorded at the stand.",
      notes: "Notes · Notlar",
      followUp: "Follow-up · Takip",
      name: "Name · Ad",
      title: "Title · Ünvan",
      company: "Company · Firma",
      country: "Country · Ülke",
      city: "City · Şehir",
      phone: "Phone · Telefon",
      mobile: "Mobile · Cep",
      whatsapp: "WhatsApp",
      email: "Email · E-posta",
      website: "Website · Web",
      address: "Address · Adres",
      social: "Social · Sosyal",
      barcode: "Barcode / QR",
      deepCheck: "Deep check · Derin kontrol",
      riskGreen: "Green · low risk",
      riskYellow: "Yellow · unverified",
      riskRed: "Red · high risk",
      riskNone: "Not checked",
      type: "Type · Tip",
      interest: "Interest · İlgi",
      product: "Product · Ürün",
      packing: "Packing · Ambalaj",
      grade: "Grade · Kalite",
      sizes: "Sizes · Boy",
      qty: "Qty · Miktar",
      price: "Price · Fiyat",
      ship: "Shipment · Sevkiyat",
      hall: "Hall",
      stand: "Stand",
      confidential: "FUSSGA Agrofoods · stand copy",
      page: "Page",
      continued: "Order request continued · Sipariş talebi devam",
    };
  }
  if (variant === "amir") {
    return {
    kicker: "ملف العميل",
    kicker2: "Client brief",
    prepared: "نسخة الأستاذ أمير راشد",
    prepared2: "Copy for Mr. Amir Rashed",
    team: "الفريق · Team",
    client: "العميل · Client",
    card: "كارت العمل · Business card",
    orders: "طلب التوريد · Order request",
    noOrders: "لم يُسجَّل طلب منتجات أثناء المقابلة.",
    notes: "ملاحظات · Notes",
    followUp: "المتابعة · Follow-up",
    name: "الاسم · Name",
    title: "المسمى · Title",
    company: "الشركة · Company",
    country: "الدولة · Country",
    city: "المدينة · City",
    phone: "الهاتف · Phone",
    mobile: "الموبايل · Mobile",
    whatsapp: "واتساب · WhatsApp",
    email: "البريد · Email",
    website: "الموقع · Website",
    address: "العنوان · Address",
    social: "التواصل · Social",
    barcode: "الباركود · Barcode / QR",
    deepCheck: "نتيجة البحث العميق · Deep check",
    riskGreen: "أخضر · خطورة منخفضة",
    riskYellow: "أصفر · غير مؤكد",
    riskRed: "أحمر · خطورة عالية",
    riskNone: "لم يتم الفحص",
    type: "النوع · Type",
    interest: "الاهتمام · Interest",
    product: "المنتج · Product",
    packing: "التعبئة · Packing",
    grade: "الجودة · Grade",
    sizes: "المقاس · Sizes",
    qty: "الكمية · Qty",
    price: "السعر · Price",
    ship: "الشحن · Shipment",
    hall: "صالة",
    stand: "جناح",
    confidential: "فوسجا أجروفودز · نسخة الجناح",
    page: "صفحة",
    continued: "تابع طلب التوريد · Order request continued",
  };
  }
  return {
    kicker: "ملف العميل",
    kicker2: "Client brief",
    prepared: "نسخة الأستاذة رانا الخطيب",
    prepared2: "Copy for Ms. Rana El Khatib",
    team: "الفريق · Team",
    client: "العميل · Client",
    card: "كارت العمل · Business card",
    orders: "طلب التوريد · Order request",
    noOrders: "لم يُسجَّل طلب منتجات أثناء المقابلة.",
    notes: "ملاحظات · Notes",
    followUp: "المتابعة · Follow-up",
    name: "الاسم · Name",
    title: "المسمى · Title",
    company: "الشركة · Company",
    country: "الدولة · Country",
    city: "المدينة · City",
    phone: "الهاتف · Phone",
    mobile: "الموبايل · Mobile",
    whatsapp: "واتساب · WhatsApp",
    email: "البريد · Email",
    website: "الموقع · Website",
    address: "العنوان · Address",
    social: "التواصل · Social",
    barcode: "الباركود · Barcode / QR",
    deepCheck: "نتيجة البحث العميق · Deep check",
    riskGreen: "أخضر · خطورة منخفضة",
    riskYellow: "أصفر · غير مؤكد",
    riskRed: "أحمر · خطورة عالية",
    riskNone: "لم يتم الفحص",
    type: "النوع · Type",
    interest: "الاهتمام · Interest",
    product: "المنتج · Product",
    packing: "التعبئة · Packing",
    grade: "الجودة · Grade",
    sizes: "المقاس · Sizes",
    qty: "الكمية · Qty",
    price: "السعر · Price",
    ship: "الشحن · Shipment",
    hall: "صالة",
    stand: "جناح",
    confidential: "فوسجا أجروفودز · نسخة الجناح",
    page: "صفحة",
    continued: "تابع طلب التوريد · Order request continued",
  };
}

export function pair(variant: ReportVariant, en: string, ar: string, tr: string) {
  const primary = isArabicCopy(variant) ? ar || en : en;
  const secondary = isArabicCopy(variant) ? (en && en !== primary ? en : "") : tr && tr !== en ? tr : "";
  return { primary, secondary };
}

export function labelValue(variant: ReportVariant, kind: "type" | "interest" | "unit", value: string) {
  if (!value) return "";
  const table = (kind === "type" ? types : kind === "interest" ? interest : units) as Record<string, { en: string; ar: string; tr: string }>;
  const row = table[value];
  if (!row) return value;
  return pair(variant, row.en, row.ar, row.tr).primary;
}

export function personName(variant: ReportVariant, person: ReportPerson) {
  return pair(variant, person.nameEn, person.nameAr, person.nameTr);
}

export function personTitle(variant: ReportVariant, person: ReportPerson) {
  return pair(variant, person.titleEn, person.titleAr, person.titleTr);
}

export function formatFairRange(fair: Fair, variant: ReportVariant) {
  const start = new Date(`${fair.startDate}T00:00:00`);
  const end = new Date(`${fair.endDate}T00:00:00`);
  const locale = isArabicCopy(variant) ? "ar-EG-u-nu-latn" : "en-GB";
  if (start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear()) {
    const month = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(start);
    return `${start.getDate()}–${end.getDate()} ${month}`;
  }
  const fmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" });
  return `${fmt.format(start)} – ${fmt.format(end)}`;
}

export function orderChunks(orders: OrderLine[], size = 7) {
  if (!orders.length) return [[]];
  const pages: OrderLine[][] = [];
  for (let i = 0; i < orders.length; i += size) pages.push(orders.slice(i, i + size));
  return pages;
}
