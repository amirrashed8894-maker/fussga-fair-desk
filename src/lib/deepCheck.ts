import { useLiveQuery } from "dexie-react-hooks";
import { toBlob, type StoredBinary } from "./binary";
import { db } from "./db";

export const DEFAULT_DEEP_CHECK_WHATSAPP = "201140302036";
export const DEEP_CHECK_WHATSAPP_KEY = "deepCheckWhatsapp";

export type DeepCheckSummary = {
  company: string;
  fullName: string;
  jobTitle?: string;
  country: string;
  website: string;
  emails: string;
  phone: string;
  mobile: string;
  whatsapp?: string;
  /** Fair name (already localized). */
  fair?: string;
  /** Who entered the client: "Levent" | "Rana" | "Amir". */
  enteredBy?: string;
  clientId?: string;
};

export function normalizeWhatsappNumber(value: string | undefined | null) {
  const digits = (value ?? "").replace(/\D/g, "").replace(/^00/, "");
  return digits || DEFAULT_DEEP_CHECK_WHATSAPP;
}

/** WhatsApp number Amir should receive company-check requests on (Settings), default +20 114 030 2036. */
export function useDeepCheckNumber() {
  const stored = useLiveQuery(async () => (await db.settings.get(DEEP_CHECK_WHATSAPP_KEY))?.value as string | undefined, []);
  return normalizeWhatsappNumber(stored);
}

export function deepCheckText(c: DeepCheckSummary, lang: string, opts: { cardAttached?: boolean } = {}) {
  const L = lang === "ar"
    ? { head: "طلب من أمير يتأكد من سمعة الشركة", company: "الشركة", contact: "جهة الاتصال", title: "المسمى الوظيفي", country: "الدولة", phones: "الهواتف", email: "البريد", website: "الموقع", fair: "المعرض", by: "أدخله", id: "رقم العميل", card: "صورة الكارت مرفقة" }
    : lang === "tr"
      ? { head: "Amir için firma kontrolü talebi", company: "Firma", contact: "İlgili kişi", title: "Unvan", country: "Ülke", phones: "Telefonlar", email: "E-posta", website: "Web sitesi", fair: "Fuar", by: "Giren", id: "Müşteri no", card: "Kartvizit fotoğrafı ektedir" }
      : { head: "Company check request for Amir", company: "Company", contact: "Contact", title: "Title", country: "Country", phones: "Phones", email: "Email", website: "Website", fair: "Fair", by: "Entered by", id: "Client ID", card: "Card photo attached" };
  const phones = [c.phone, c.mobile, c.whatsapp].map((p) => (p ?? "").trim()).filter(Boolean);
  const lines = [
    L.head,
    `${L.company}: ${c.company || "—"}`,
    `${L.contact}: ${c.fullName || "—"}`,
    `${L.title}: ${c.jobTitle || "—"}`,
    `${L.country}: ${c.country || "—"}`,
    `${L.phones}: ${[...new Set(phones)].join(" · ") || "—"}`,
    `${L.email}: ${c.emails || "—"}`,
    `${L.website}: ${c.website || "—"}`,
    `${L.fair}: ${c.fair || "—"}`,
    `${L.by}: ${c.enteredBy || "—"}`,
  ];
  if (c.clientId) lines.push(`${L.id}: ${c.clientId}`);
  if (opts.cardAttached) lines.push(`(${L.card})`);
  return lines.join("\n");
}

export function whatsappLink(number: string, text: string) {
  return `https://wa.me/${normalizeWhatsappNumber(number)}?text=${encodeURIComponent(text)}`;
}

function cardFile(card: StoredBinary): File | null {
  const blob = toBlob(card);
  if (!blob) return null;
  const type = blob.type || "image/jpeg";
  const ext = type.includes("png") ? "png" : "jpg";
  return new File([blob], `business-card.${ext}`, { type });
}

export function canShareCardFile(card: StoredBinary) {
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share !== "function" || typeof nav.canShare !== "function") return false;
  const file = cardFile(card);
  return Boolean(file && nav.canShare({ files: [file] }));
}

/**
 * Send a company-check request to Amir on WhatsApp.
 * 1) Web Share API with the card image file + text (iOS share sheet → WhatsApp → Amir's chat).
 * 2) Otherwise open wa.me/<number>?text=summary (text only; the summary says the card photo is attached/follows).
 * 3) Last resort: copy the summary to the clipboard.
 */
export async function shareDeepCheck(
  textWithCard: string,
  textForLink: string,
  card: StoredBinary,
  number: string,
): Promise<"shared" | "whatsapp" | "copied" | "cancelled" | "failed"> {
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  const file = cardFile(card);
  if (typeof nav.share === "function" && file && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({ title: "FUSSGA", text: textWithCard, files: [file] });
      return "shared";
    } catch (error) {
      if ((error as Error)?.name === "AbortError") return "cancelled";
    }
  }
  try {
    const opened = window.open(whatsappLink(number, textForLink), "_blank", "noopener");
    if (opened) return "whatsapp";
    // Popup blocked: navigate this tab (user gesture still active on iOS for location changes).
    window.location.href = whatsappLink(number, textForLink);
    return "whatsapp";
  } catch {
    /* fall through */
  }
  try {
    await navigator.clipboard.writeText(textForLink);
    return "copied";
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = textForLink;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok ? "copied" : "failed";
    } catch {
      return "failed";
    }
  }
}
