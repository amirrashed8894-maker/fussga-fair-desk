import type { CSSProperties, ReactNode } from "react";
import {
  formatFairRange,
  labelValue,
  orderChunks,
  pair,
  personName,
  personTitle,
  reportCopy,
  type ReportModel,
} from "../lib/report";
import { isArabicCopy, type OrderLine } from "../lib/types";
import { orderSizesText } from "../lib/sizeText";

const ink = "#3C1520";
const crimson = "#7A1730";
const deep = "#5C1020";
const gold = "#E8C97A";
const goldDeep = "#C6A15B";
const cream = "#FBF6EE";
const line = "#E7D7C4";
const font = '"IBM Plex Sans Arabic", "IBM Plex Sans", sans-serif';
const serif = '"Cormorant Garamond", Georgia, serif';

function LogoLockup() {
  return (
    <img
      src={`${import.meta.env.BASE_URL}brand/fussga-logo.png`}
      alt="FUSSGA Agrofoods"
      style={{ height: "22mm", width: "auto", display: "block" }}
    />
  );
}

/** Crisp static vector flags with a slight wave-styled outline for the PDF header. */
function StaticFlags({ slim }: { slim: boolean }) {
  const h = slim ? "5.5mm" : "7.5mm";
  const style = {
    height: h,
    width: "auto",
    display: "block",
    borderRadius: "0.8mm",
    border: "0.25mm solid rgba(232,201,122,0.85)",
    clipPath: "polygon(0% 6%, 25% 0%, 50% 6%, 75% 0%, 100% 6%, 100% 94%, 75% 100%, 50% 94%, 25% 100%, 0% 94%)",
  } as const;
  return (
    <div dir="ltr" style={{ display: "flex", gap: "1.6mm", alignItems: "center" }}>
      <img src={`${import.meta.env.BASE_URL}brand/flag-eg.svg`} alt="Egypt" style={style} />
      <img src={`${import.meta.env.BASE_URL}brand/flag-tr.svg`} alt="Türkiye" style={style} />
    </div>
  );
}

function Sheet({ children, dir }: { children: ReactNode; dir: "ltr" | "rtl" }) {
  return (
    <article
      className="sheet"
      dir={dir}
      style={{
        width: "210mm",
        height: "297mm",
        background: "#fff",
        color: ink,
        fontFamily: font,
        display: "flex",
        flexDirection: "column",
        boxSizing: "border-box",
        overflow: "hidden",
      }}
    >
      {children}
    </article>
  );
}

function rosterFor(model: ReportModel) {
  return (model.variant === "rana" ? ["rana"] : model.variant === "amir" ? ["amir"] : ["levent", "amir"])
    .map((id) => model.team.find((person) => person.id === id))
    .filter((person) => person != null);
}

/**
 * Bottom band on every page: the photo(s) of the person who prepared the copy at the physical
 * bottom-left (Levent copy: Levent + Amir, Rana copy: Rana), and the faint Al-Rashed logo
 * at the bottom centre. Laid out left-to-right regardless of the page direction.
 */
function SignatureBand({ model }: { model: ReportModel }) {
  const roster = rosterFor(model);
  return (
    <div
      dir="ltr"
      style={{
        position: "relative",
        height: "27mm",
        background: "#fff",
        borderTop: `0.3mm solid ${line}`,
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
          opacity: 0.2,
          height: "23mm",
          display: "flex",
          alignItems: "center",
        }}
      >
        <img
          src={`${import.meta.env.BASE_URL}brand/alrashed-logo.png`}
          alt="Al-Rashed"
          style={{ height: "23mm", width: "auto", display: "block" }}
        />
      </div>
      <div
        style={{
          position: "absolute",
          left: "8mm",
          top: "50%",
          transform: "translateY(-50%)",
          display: "flex",
          gap: "4mm",
          alignItems: "flex-start",
        }}
      >
        {roster.map((person) => {
          const name = personName(model.variant, person);
          const initials = person.nameEn.split(/\s+/).slice(0, 2).map((part) => part[0]).join("");
          return (
            <div key={person.id} style={{ textAlign: "center", width: "24mm" }}>
              <Portrait src={person.photoUrl} initials={initials} size="17mm" />
              <div style={{ marginTop: "1mm", fontSize: "8px", fontWeight: 700, color: ink, lineHeight: 1.2 }}>{name.primary}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Footer({ model, page, pages }: { model: ReportModel; page: number; pages: number }) {
  const copy = reportCopy(model.variant);
  const city = isArabicCopy(model.variant) ? model.fair.cityAr || model.fair.cityEn : model.variant === "levent" ? model.fair.cityTr || model.fair.cityEn : model.fair.cityEn;
  return (
    <div style={{ marginTop: "auto" }}>
      <SignatureBand model={model} />
      <footer style={{ background: deep, color: "#F6E3B0", padding: "3.5mm 10mm", display: "flex", justifyContent: "space-between", gap: "8px", fontSize: "8.5px", lineHeight: 1.45 }}>
        <div>
          <div style={{ fontWeight: 700 }}>{isArabicCopy(model.variant) ? model.company.nameAr : model.company.nameEn}</div>
          <div dir="ltr">{model.company.email} · {model.company.website.replace(/^https?:\/\//, "")}</div>
          <div dir="ltr">EG {model.company.phoneEg} · TR {model.company.phoneTr}</div>
        </div>
        <div style={{ textAlign: model.dir === "rtl" ? "left" : "right" }}>
          <div>{copy.hall} {model.fair.hall} · {copy.stand} {model.fair.stand} · {city}</div>
          <div>{copy.confidential}</div>
          <div>{copy.page} {page} / {pages}</div>
        </div>
      </footer>
    </div>
  );
}

function Header({ model, slim = false }: { model: ReportModel; slim?: boolean }) {
  const copy = reportCopy(model.variant);
  const fairName = isArabicCopy(model.variant)
    ? model.fair.clientsTitleAr || model.fair.nameAr
    : model.fair.nameEn;
  const fairSub = isArabicCopy(model.variant) ? model.fair.nameEn : model.fair.nameAr;
  const venue = isArabicCopy(model.variant) ? model.fair.venueAr : model.variant === "levent" ? model.fair.venueTr || model.fair.venueEn : model.fair.venueEn;
  const city = isArabicCopy(model.variant) ? model.fair.cityAr : model.variant === "levent" ? model.fair.cityTr || model.fair.cityEn : model.fair.cityEn;
  return (
    <header style={{ background: "linear-gradient(165deg, #A51E38 0%, #7A1730 48%, #4C0E1C 100%)", color: "white", padding: slim ? "5mm 10mm" : "8mm 10mm 6mm" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "12px", alignItems: "flex-start" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "2mm" }}>
          <LogoLockup />
          <StaticFlags slim={slim} />
        </div>
        <div style={{ textAlign: model.dir === "rtl" ? "left" : "right", maxWidth: "92mm" }}>
          <div style={{ fontFamily: serif, fontSize: slim ? "16px" : "20px", lineHeight: 1.15, color: gold }}>{fairName}</div>
          <div style={{ fontSize: "10px", color: "#F6E3B0", marginTop: "2px" }}>{fairSub}</div>
          <div style={{ fontSize: "10px", marginTop: "3px" }}>
            <span dir="ltr">{formatFairRange(model.fair, model.variant)}</span>
            {" · "}
            <span>{city}</span>
          </div>
          {!slim && <div style={{ fontSize: "9px", color: "#F6E3B0" }}>{venue}</div>}
        </div>
      </div>
      <div style={{ height: "1px", background: goldDeep, margin: "4mm 0 3mm" }} />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "8px" }}>
        <div>
          <div style={{ fontSize: "13px", fontWeight: 700 }}>{copy.kicker}</div>
          <div style={{ fontSize: "11px", color: gold }}>{copy.kicker2}</div>
        </div>
        <div style={{ display: "flex", gap: "6px" }}>
          {model.fair.hall ? <Pill label={copy.hall} value={model.fair.hall} /> : null}
          {model.fair.stand ? <Pill label={copy.stand} value={model.fair.stand} /> : null}
        </div>
      </div>
    </header>
  );
}

function Pill({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ border: `1px solid ${gold}`, borderRadius: "8px", minWidth: "22mm", textAlign: "center", padding: "1.5mm 2mm" }}>
      <div style={{ fontSize: "8px", letterSpacing: "0.14em", color: gold }}>{label}</div>
      <div dir="ltr" style={{ fontFamily: serif, fontSize: "16px", lineHeight: 1, color: "white" }}>{value}</div>
    </div>
  );
}

function Portrait({ src, initials, size = "24mm" }: { src: string | null; initials: string; size?: string }) {
  // Painted as a CSS background: WebKit's html-to-image drops <img> content inside clipped
  // (overflow: hidden / border-radius) boxes when rasterising to canvas for the PDF.
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        border: `0.7mm solid ${gold}`,
        background: deep,
        backgroundImage: src ? `url("${src}")` : undefined,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
        margin: "0 auto",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: gold,
        fontFamily: serif,
        fontSize: "16px",
      }}
    >
      {src ? null : initials}
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  if (!value.trim()) return null;
  const ltr = !/[\u0600-\u06FF]/.test(value);
  return (
    <div style={{ breakInside: "avoid" }}>
      <div style={{ fontSize: "8px", letterSpacing: "0.04em", color: "#8A6070", fontWeight: 700 }}>{label}</div>
      <div dir={ltr ? "ltr" : "auto"} style={{ fontSize: "11.5px", lineHeight: 1.35, fontWeight: 600, unicodeBidi: "isolate" }}>{value}</div>
    </div>
  );
}

function TriName({ en, ar, tr, variant }: { en: string; ar: string; tr: string; variant: ReportModel["variant"] }) {
  const names = pair(variant, en, ar, tr);
  return (
    <div>
      <div style={{ fontWeight: 700 }}>{names.primary || "—"}</div>
      {names.secondary && <div style={{ color: "#6E4A56", fontSize: "8.5px" }}>{names.secondary}</div>}
    </div>
  );
}

function OrderTable({ model, rows }: { model: ReportModel; rows: OrderLine[] }) {
  const copy = reportCopy(model.variant);
  const headers = [copy.product, copy.packing, copy.grade, copy.sizes, copy.qty, copy.price, copy.ship];
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "9px", marginTop: "3mm" }}>
      <thead>
        <tr>
          {headers.map((header) => (
            <th key={header} style={{ background: crimson, color: gold, textAlign: "start", padding: "2mm 1.6mm", fontWeight: 700, border: `0.2mm solid ${deep}` }}>{header}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((order, index) => {
          const snap = order.snapshot;
          const qty = [order.quantity, labelValue(model.variant, "unit", order.unit)].filter(Boolean).join(" ");
          const price = [order.price, order.currency, order.incoterm].filter(Boolean).join(" ");
          const ship = [order.port, order.period].filter(Boolean).join(" · ");
          const sizes = orderSizesText(order, model.variant);
          return (
            <tr key={order.id} style={{ background: index % 2 ? cream : "white" }}>
              <td style={cell}>
                <TriName variant={model.variant} en={snap.productEn} ar={snap.productAr} tr={snap.productTr} />
                {(snap.varietyEn || snap.varietyAr) && (
                  <div style={{ marginTop: "1px" }}>
                    <TriName variant={model.variant} en={snap.varietyEn} ar={snap.varietyAr} tr={snap.varietyTr} />
                  </div>
                )}
                {order.notes && <div style={{ marginTop: "1px", color: "#6E4A56" }}>{order.notes}</div>}
              </td>
              <td style={cell}><TriName variant={model.variant} en={snap.packingEn} ar={snap.packingAr} tr={snap.packingTr} /></td>
              <td style={cell}><TriName variant={model.variant} en={snap.gradeEn} ar={snap.gradeAr} tr={snap.gradeTr} /></td>
              <td style={cell}>{sizes || "—"}</td>
              <td style={cell}>{qty || "—"}</td>
              <td style={cell}>{price || "—"}</td>
              <td style={cell}>{ship || "—"}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

const cell: CSSProperties = {
  border: `0.2mm solid ${line}`,
  padding: "1.6mm",
  verticalAlign: "top",
  lineHeight: 1.3,
};

export function ReportView({ model }: { model: ReportModel }) {
  const copy = reportCopy(model.variant);
  const chunks = orderChunks(model.orders, 7);
  const pages = 1 + chunks.length;
  const client = model.client;
  const typeLabel = labelValue(model.variant, "type", client.clientType);
  const interestLabel = labelValue(model.variant, "interest", client.interest);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8mm" }}>
      <Sheet dir={model.dir}>
        <Header model={model} />
        <div style={{ padding: "5mm 10mm 4mm", flex: 1 }}>
          <div style={{ fontSize: "12px", fontWeight: 700 }}>{copy.prepared}</div>
          <div style={{ fontSize: "11px", color: "#6E4A56", marginBottom: "4mm" }}>{copy.prepared2}</div>
          <div style={{ fontSize: "9px", fontWeight: 700, letterSpacing: "0.08em", color: crimson, marginBottom: "2mm" }}>{copy.client}</div>
          <div style={{ display: "grid", gridTemplateColumns: "68mm 1fr", gap: "4mm" }}>
            <div>
              <div style={{ fontSize: "8px", fontWeight: 700, color: "#8A6070", marginBottom: "1mm" }}>{copy.card}</div>
              {model.cardFrontUrl ? (
                <img src={model.cardFrontUrl} alt="" style={{ width: "100%", maxHeight: "58mm", objectFit: "contain", background: cream, border: `0.3mm solid ${line}`, borderRadius: "2mm" }} />
              ) : (
                <div style={{ height: "40mm", border: `0.3mm dashed ${line}`, borderRadius: "2mm", display: "flex", alignItems: "center", justifyContent: "center", color: "#8A6070", fontSize: "10px" }}>{copy.card}</div>
              )}
              {model.cardBackUrl && (
                <img src={model.cardBackUrl} alt="" style={{ width: "100%", maxHeight: "28mm", objectFit: "contain", marginTop: "2mm", background: cream, border: `0.3mm solid ${line}`, borderRadius: "2mm" }} />
              )}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2.2mm 3mm", alignContent: "start" }}>
              <Field label={copy.name} value={client.fullName} />
              <Field label={copy.title} value={client.jobTitle} />
              <Field label={copy.company} value={client.company} />
              <Field label={copy.type} value={typeLabel} />
              <Field label={copy.country} value={client.country} />
              <Field label={copy.city} value={client.city} />
              <Field label={copy.phone} value={client.phone} />
              <Field label={copy.mobile} value={client.mobile} />
              <Field label={copy.whatsapp} value={client.whatsapp} />
              <Field label={copy.email} value={client.emails} />
              <Field label={copy.website} value={client.website} />
              <Field label={copy.interest} value={interestLabel} />
              <Field label={copy.followUp} value={client.followUpDate} />
              <Field label={copy.social} value={client.social} />
              {client.barcode ? <div style={{ gridColumn: "1 / -1" }}><Field label={copy.barcode} value={client.barcode} /></div> : null}
              <div style={{ gridColumn: "1 / -1" }}><Field label={copy.address} value={client.address} /></div>
            </div>
          </div>
          {client.notes && (
            <div style={{ marginTop: "3mm", background: cream, borderRadius: "2mm", padding: "2.5mm 3mm" }}>
              <div style={{ fontSize: "8px", fontWeight: 700, color: "#8A6070" }}>{copy.notes}</div>
              <div style={{ fontSize: "11px", whiteSpace: "pre-wrap" }}>{client.notes}</div>
            </div>
          )}
          {client.deepCheck && (client.deepCheck.color || client.deepCheck.notes || client.deepCheck.sources) && (
            <div style={{ marginTop: "3mm", borderRadius: "2mm", padding: "2.5mm 3mm", border: `0.3mm solid ${line}`, display: "flex", gap: "3mm", alignItems: "flex-start" }}>
              <span style={{
                display: "inline-block", width: "4mm", height: "4mm", borderRadius: "50%", marginTop: "0.6mm", flexShrink: 0,
                background: client.deepCheck.color === "green" ? "#2E9E5B" : client.deepCheck.color === "yellow" ? "#E0A800" : client.deepCheck.color === "red" ? "#C62828" : "#BDBDBD",
              }} />
              <div>
                <div style={{ fontSize: "8px", fontWeight: 700, color: "#8A6070" }}>{copy.deepCheck}</div>
                <div style={{ fontSize: "11px", fontWeight: 700 }}>
                  {client.deepCheck.color === "green" ? copy.riskGreen : client.deepCheck.color === "yellow" ? copy.riskYellow : client.deepCheck.color === "red" ? copy.riskRed : copy.riskNone}
                  {client.deepCheck.date ? ` · ${client.deepCheck.date}` : ""}
                </div>
                {client.deepCheck.notes && <div style={{ fontSize: "10px", whiteSpace: "pre-wrap" }}>{client.deepCheck.notes}</div>}
                {client.deepCheck.sources && <div dir="ltr" style={{ fontSize: "9px", color: "#6E4A56" }}>{client.deepCheck.sources}</div>}
              </div>
            </div>
          )}
        </div>
        <Footer model={model} page={1} pages={pages} />
      </Sheet>

      {chunks.map((rows, index) => (
        <Sheet key={index} dir={model.dir}>
          <Header model={model} slim />
          <div style={{ padding: "5mm 8mm 4mm", flex: 1 }}>
            <div style={{ fontSize: "14px", fontWeight: 700, color: crimson }}>{index === 0 ? copy.orders : copy.continued}</div>
            <div style={{ fontSize: "11px", marginTop: "1mm" }}>{client.company || client.fullName}</div>
            {rows.length === 0 ? (
              <p style={{ marginTop: "8mm", fontSize: "12px" }}>{copy.noOrders}</p>
            ) : (
              <OrderTable model={model} rows={rows} />
            )}
          </div>
          <Footer model={model} page={index + 2} pages={pages} />
        </Sheet>
      ))}
    </div>
  );
}
