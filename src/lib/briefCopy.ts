import { isArabicCopy, type ReportVariant } from "./types";

export type BriefCopy = {
  title: string;
  clientId: string;
  date: string;
  preparedBy: string;
  signature: string;
  scanned: string;
  companyCheck: string;
  sources: string;
  preferences: string;
  requirements: string;
  product: string;
  variety: string;
  grade: string;
  size: string;
  packing: string;
  qty: string;
  price: string;
  terms: string;
  notesCol: string;
  destinationPort: string;
  suppliersEgypt: string;
  suppliersTurkey: string;
};

const levent: BriefCopy = {
  title: "Client Brief / Visit Report · Müşteri Özeti / Ziyaret Raporu",
  clientId: "Client ID · Müşteri No",
  date: "Date · Tarih",
  preparedBy: "Prepared by · Hazırlayan",
  signature: "Signature · İmza",
  scanned: "Scanned · Tarandı",
  companyCheck: "Company check · Firma kontrolü",
  sources: "Sources · Kaynaklar",
  preferences: "Client preferences / notes · Müşteri tercihleri / notlar",
  requirements: "Client requirements · متطلبات العميل",
  product: "Product · Ürün",
  variety: "Variety · Çeşit",
  grade: "Grade · Kalite",
  size: "Size (count / mm) · Boy",
  packing: "Packing · Ambalaj",
  qty: "Qty + unit · Miktar",
  price: "Target price · Hedef fiyat",
  terms: "Incoterm / destination · Teslim şekli",
  notesCol: "Notes · Notlar",
  destinationPort: "Destination port · Varış limanı",
  suppliersEgypt: "Current suppliers in Egypt · Mısır'daki mevcut tedarikçiler",
  suppliersTurkey: "Current suppliers in Turkey · Türkiye'deki mevcut tedarikçiler",
};

const arabic: BriefCopy = {
  title: "ملف العميل / تقرير الزيارة · Client Brief / Visit Report",
  clientId: "رقم العميل · Client ID",
  date: "التاريخ · Date",
  preparedBy: "أعدّه · Prepared by",
  signature: "التوقيع · Signature",
  scanned: "تم المسح · Scanned",
  companyCheck: "فحص الشركة · Company check",
  sources: "المصادر · Sources",
  preferences: "تفضيلات العميل / ملاحظات · Client preferences / notes",
  requirements: "مواصفات العميل · Client requirements",
  product: "المنتج · Product",
  variety: "الصنف · Variety",
  grade: "الجودة · Grade",
  size: "المقاس (عدد / مم) · Size",
  packing: "التعبئة · Packing",
  qty: "الكمية والوحدة · Qty + unit",
  price: "السعر المستهدف · Target price",
  terms: "شرط التسليم / الوجهة · Incoterm / destination",
  notesCol: "ملاحظات · Notes",
  destinationPort: "ميناء الوصول · Destination port",
  suppliersEgypt: "شغال مع مين في مصر · Current suppliers in Egypt",
  suppliersTurkey: "شغال مع مين في تركيا · Current suppliers in Turkey",
};

export function briefCopy(variant: ReportVariant): BriefCopy {
  return isArabicCopy(variant) ? arabic : levent;
}
