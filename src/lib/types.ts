import type { StoredBinary } from "./binary";

export type Lang = "en" | "ar" | "tr";

export type Named = { id: string; en: string; ar: string; tr: string };

export type Category = "fresh" | "frozen";

export type Product = {
  id: string;
  category: Category;
  en: string;
  ar: string;
  tr: string;
  varieties: Named[];
  packings: Named[];
  grades: Named[];
  sizes: Named[];
  /** "range" = client types a free min/max size in millimetres. Default: pick from `sizes`. */
  sizeMode?: "list" | "range";
  /** Stable key for official catalog items (used by the idempotent catalog upsert). */
  catalogKey?: string;
  /** Legacy starter item no longer in the official list; hidden from the order form. */
  retired?: boolean;
};

export type Fair = {
  id: string;
  nameEn: string;
  nameAr: string;
  clientsTitleAr: string;
  startDate: string;
  endDate: string;
  cityEn: string;
  cityAr: string;
  cityTr: string;
  venueEn: string;
  venueAr: string;
  venueTr: string;
  hall: string;
  stand: string;
  hours?: string;
  website?: string;
  key?: string;
  createdAt: number;
};

export type RiskColor = "" | "green" | "yellow" | "red";

/** Manual result of a deep company check (entered later by the team). */
export type DeepCheck = {
  color: RiskColor;
  notes: string;
  sources: string;
  date: string;
};

export type ClientType = "" | "importer" | "wholesaler" | "retail" | "distributor";
export type Interest = "" | "high" | "medium" | "low";
export type QtyUnit = "" | "containers" | "pallets" | "cartons" | "tons" | "container40" | "container20";
export type Incoterm = "" | "FOB" | "CFR" | "CIF";

export type Client = {
  id: string;
  fairId: string;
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
  /** Raw barcode / QR payload scanned for this client (badge, card QR, vCard). */
  barcode?: string;
  /** Profile that created this client (Levent EN/TR or Rana AR/EN). Older clients have none. */
  createdBy?: "levent" | "rana" | "amir";
  deepCheck?: DeepCheck;
  /** Automatic company checks from public sources + deep-link results (never a fabricated rating). */
  verification?: CompanyVerification;
  /** Destination port, free text (client level). */
  destinationPort?: string;
  /** Current suppliers the client works with in Egypt / Turkey (chip entries). */
  suppliersEgypt?: string[];
  suppliersTurkey?: string[];
  clientType: ClientType;
  interest: Interest;
  notes: string;
  /** "مواصفات العميل / Client requirements": multi-line free text. */
  requirements?: string;
  followUpDate: string;
  cardFront: StoredBinary;
  cardBack: StoredBinary;
  /** Higher-quality copies of the card photos for the PDF (JPEG ~1600px q0.85); dropped when storage is tight. */
  cardFrontPdf?: StoredBinary;
  cardBackPdf?: StoredBinary;
  ocrText: string;
  createdAt: number;
  updatedAt: number;
};

export type OrderSnapshot = {
  category: Category | "";
  productEn: string;
  productAr: string;
  productTr: string;
  varietyEn: string;
  varietyAr: string;
  varietyTr: string;
  packingEn: string;
  packingAr: string;
  packingTr: string;
  gradeEn: string;
  gradeAr: string;
  gradeTr: string;
  sizes: { en: string; ar: string; tr: string }[];
  sizeMinMm?: string;
  sizeMaxMm?: string;
};

export type OrderLine = {
  id: string;
  clientId: string;
  fairId: string;
  productId: string;
  varietyId: string;
  packingId: string;
  gradeId: string;
  sizeIds: string[];
  /** Free size range in millimetres (frozen IQF products). */
  sizeMinMm?: string;
  sizeMaxMm?: string;
  quantity: string;
  unit: QtyUnit;
  price: string;
  currency: string;
  incoterm: Incoterm;
  port: string;
  period: string;
  notes: string;
  snapshot: OrderSnapshot;
};

export type ReportVariant = "levent" | "rana" | "amir";

/** Rana and Amir copies are Arabic + English (RTL); Levent copy is English + Turkish (LTR). */
export function isArabicCopy(variant: ReportVariant) {
  return variant === "rana" || variant === "amir";
}

export type ReportRecord = {
  id: string;
  fairId: string;
  clientId: string;
  variant: ReportVariant;
  createdAt: number;
  fileName: string;
  clientName: string;
  company: string;
  pdf: StoredBinary;
};

export type TeamId = "amir" | "levent" | "rana";

export type TeamMember = {
  id: TeamId;
  nameEn: string;
  nameAr: string;
  nameTr: string;
  titleEn: string;
  titleAr: string;
  titleTr: string;
  photo: StoredBinary;
  /** upload = the owner chose this file. Anything else uses the bundled portrait. */
  photoSource?: "upload" | "default";
};

export type CompanyProfile = {
  nameEn: string;
  nameAr: string;
  email: string;
  phoneEg: string;
  phoneTr: string;
  website: string;
  addressEn: string;
  addressAr: string;
};

export type SettingRow = { key: string; value: unknown };

export const emptySnapshot = (): OrderSnapshot => ({
  category: "",
  productEn: "",
  productAr: "",
  productTr: "",
  varietyEn: "",
  varietyAr: "",
  varietyTr: "",
  packingEn: "",
  packingAr: "",
  packingTr: "",
  gradeEn: "",
  gradeAr: "",
  gradeTr: "",
  sizes: [],
});

export type VerificationStatus = "ok" | "warn" | "bad" | "unknown" | "skipped";

export type VerificationCheck = {
  id: "registry" | "sanctions" | "domain_age" | "email_domain" | "website";
  status: VerificationStatus;
  /** Short factual summary, e.g. "Registered 2014-03-02 (11 years)". */
  summary: string;
  sourceUrl?: string;
  checkedAt: number;
};

export type CompanyVerification = {
  checks: VerificationCheck[];
  /** Overall traffic light derived from the checks; "unknown" when nothing conclusive ran. */
  overall: "green" | "yellow" | "red" | "unknown";
  checkedAt: number;
};
