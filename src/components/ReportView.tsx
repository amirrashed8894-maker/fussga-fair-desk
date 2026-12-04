import type { CSSProperties, ReactNode } from "react";
import {
  formatFairRange,
  labelValue,
  pair,
  personName,
  personTitle,
  reportCopy,
  type ReportModel,
} from "../lib/report";
import { emptySnapshot, isArabicCopy, type OrderLine } from "../lib/types";
import { briefCopy } from "../lib/briefCopy";
import { orderSizesText } from "../lib/sizeText";
import { BidiText, BidiBlock, autoDir } from "./BidiText";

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
  // Each copy shows only its owner's photo (Levent copy: Levent only; the title still says "with Amir Rashed").
  return [model.variant]
    .map((id) => model.team.find((person) => person.id === id))
    .filter((person) => person != null);
}

/** Signature band: preparer photo(s) bottom-left with a signature line, faint Al-Rashed logo bottom-centre. */
function SignatureBand({ model }: { model: ReportModel }) {
  const roster = rosterFor(model);
  const copy = briefCopy(model.variant);
  return (
    <div dir="ltr" style={{ position: "relative", height: "30mm", background: "#fff", borderTop: `0.2mm solid ${line}`, boxSizing: "border-box" }}>
      <div style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", opacity: 0.16, height: "24mm", display: "flex", alignItems: "center" }}>
        <img src={`${import.meta.env.BASE_URL}brand/alrashed-logo.png`} alt="Al-Rashed" style={{ height: "24mm", width: "auto", display: "block" }} />
      </div>
      <div style={{ position: "absolute", left: "10mm", top: "3mm", display: "flex", gap: "8mm", alignItems: "flex-start" }}>
        {roster.map((person) => {
          const name = personName(model.variant, person);
          const initials = person.nameEn.split(/\s+/).slice(0, 2).map((part) => part[0]).join("");
          return (
            <div key={person.id} style={{ textAlign: "center", width: "30mm" }}>
              <Portrait src={person.photoUrl} initials={initials} size="15mm" />
              <div style={{ marginTop: "1.2mm", borderTop: `0.25mm solid ${ink}`, paddingTop: "0.8mm", fontSize: "8px", fontWeight: 700, color: ink, lineHeight: 1.2 }}>{name.primary}</div>
              <div style={{ fontSize: "6.5px", color: "#8A6070", letterSpacing: "0.06em" }}>{copy.signature}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Footer({ model, page, pages }: { model: ReportModel; page: number; pages: number }) {
  const copy = reportCopy(model.variant);
  return (
    <div style={{ marginTop: "auto", flexShrink: 0 }}>
      <SignatureBand model={model} />
      <footer dir={model.dir} style={{ borderTop: `0.5mm solid ${goldDeep}`, background: "#fff", color: "#5C3A45", padding: "2mm 10mm 2.5mm", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", fontSize: "7.5px", lineHeight: 1.4 }}>
        <div style={{ fontWeight: 700, color: crimson }}>{isArabicCopy(model.variant) ? model.company.nameAr : model.company.nameEn}</div>
        <div dir="ltr">{model.company.email} · {model.company.website.replace(/^https?:\/\//, "")}</div>
        <div dir="ltr">EG {model.company.phoneEg} · TR {model.company.phoneTr}</div>
        <div>{copy.confidential}</div>
        <div style={{ fontWeight: 700 }}>{copy.page} {page} / {pages}</div>
      </footer>
    </div>
  );
}

/** Clean white header: logo left, fair details + small flags right, thin gold rule. Physical left/right. */
function Header({ model, slim = false }: { model: ReportModel; slim?: boolean }) {
  const copy = reportCopy(model.variant);
  const b = briefCopy(model.variant);
  const ar = isArabicCopy(model.variant);
  const fairPrimary = ar ? model.fair.clientsTitleAr || model.fair.nameAr : model.fair.nameEn;
  const fairSecondary = ar ? model.fair.nameEn : model.fair.nameAr;
  const venue = ar ? model.fair.venueAr : model.variant === "levent" ? model.fair.venueTr || model.fair.venueEn : model.fair.venueEn;
  const city = ar ? model.fair.cityAr : model.variant === "levent" ? model.fair.cityTr || model.fair.cityEn : model.fair.cityEn;
  return (
    <header dir="ltr" style={{ padding: slim ? "5mm 10mm 0" : "7mm 10mm 0", background: "#fff" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8mm" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "4mm" }}>
          <img src={`${import.meta.env.BASE_URL}brand/fussga-logo.png`} alt="FUSSGA Agrofoods" style={{ height: slim ? "13mm" : "17mm", width: "auto", display: "block" }} />
        </div>
        <div dir={model.dir} style={{ textAlign: model.dir === "rtl" ? "left" : "right", display: "flex", flexDirection: "column", alignItems: model.dir === "rtl" ? "flex-start" : "flex-end", gap: "0.6mm" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "3mm", flexDirection: model.dir === "rtl" ? "row-reverse" : "row" }}>
            <div style={{ fontFamily: serif, fontSize: slim ? "15px" : "19px", fontWeight: 700, color: crimson, lineHeight: 1.1 }}>{fairPrimary}</div>
            <StaticFlags slim />
          </div>
          {fairSecondary && fairSecondary !== fairPrimary && <div style={{ fontSize: "8.5px", color: "#8A6070" }}>{fairSecondary}</div>}
          <div style={{ fontSize: "8.5px", color: ink }}>
            <span dir="ltr">{formatFairRange(model.fair, model.variant)}</span>
            {city ? ` · ${city}` : ""}
          </div>
          <div style={{ fontSize: "8.5px", color: ink }}>
            {[venue, model.fair.hall ? `${copy.hall} ${model.fair.hall}` : "", model.fair.stand ? `${copy.stand} ${model.fair.stand}` : ""].filter(Boolean).join(" · ")}
          </div>
          <div style={{ display: "none" }}>{b.title}</div>
        </div>
      </div>
      <div style={{ height: "0.6mm", background: goldDeep, marginTop: slim ? "2.5mm" : "3.5mm" }} />
      <div style={{ height: "0.2mm", background: goldDeep, marginTop: "0.5mm", opacity: 0.6 }} />
    </header>
  );
}

function cardSideLabels(variant: ReportModel["variant"]): [string, string] {
  if (variant === "levent") return ["Front · Ön yüz", "Back · Arka yüz"];
  return ["الوجه الأمامي · Front", "الوجه الخلفي · Back"];
}

/** One business-card image, fitted to its box; marked for high-resolution embedding in the PDF. */
function CardImage({ src, caption, single = false }: { src: string | null; caption: string; single?: boolean }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: 0, alignItems: "center" }}>
      <div style={{ flex: 1, minHeight: 0, width: single ? "62%" : "100%", display: "flex", alignItems: "center", justifyContent: "center", border: `0.3mm solid ${goldDeep}`, borderRadius: "1.5mm", padding: "2mm", background: "#fff", boxSizing: "border-box" }}>
        {src ? (
          <img data-pdf-hq="card" src={src} alt="" style={{ maxWidth: "100%", maxHeight: "100%", width: "auto", height: "auto", objectFit: "contain", display: "block" }} />
        ) : (
          <div style={{ color: "#8A6070", fontSize: "9px" }}>—</div>
        )}
      </div>
      <div style={{ marginTop: "1.2mm" }}><LabelStack label={caption} align="center" /></div>
    </div>
  );
}

function Portrait({ src, initials, size = "24mm" }: { src: string | null; initials: string; size?: string }) {
  // Painted as a CSS background: WebKit's html-to-image drops <img> content inside clipped
  // (overflow: hidden / border-radius) boxes when rasterising to canvas for the PDF.
  return (
    <div
      data-pdf-hq={src ? "portrait" : undefined}
      data-pdf-src={src ?? undefined}
      style={{
        width: size,
        height: size,
        borderRadius: "50%",
        border: `0.5mm solid ${goldDeep}`,
        background: "#fff",
        backgroundImage: src ? `url("${src}")` : undefined,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
        margin: "0 auto",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: crimson,
        fontFamily: serif,
        fontSize: "14px",
      }}
    >
      {src ? null : initials}
    </div>
  );
}

/** Split a bilingual label "الاسم · Name" into its two languages so each gets its own line. */
function labelLines(label: string) {
  return label.split(/\s+·\s+/).map((s) => s.trim()).filter(Boolean);
}

function LabelStack({ label, align = "start" }: { label: string; align?: "start" | "center" }) {
  const parts = labelLines(label);
  return (
    <div style={{ textAlign: align, lineHeight: 1.25 }}>
      <div dir={autoDir(parts[0])} style={{ fontSize: "8px", fontWeight: 700, color: crimson }}><BidiText text={parts[0]} /></div>
      {parts[1] && <div dir={autoDir(parts[1])} style={{ fontSize: "7px", color: "#8A6070" }}><BidiText text={parts[1]} /></div>}
    </div>
  );
}

function SectionTitle({ label }: { label: string }) {
  const parts = labelLines(label);
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: "2.5mm", borderBottom: `0.3mm solid ${goldDeep}`, paddingBottom: "1mm", marginBottom: "2.5mm" }}>
      <span dir={autoDir(parts[0])} style={{ fontSize: "11.5px", fontWeight: 700, color: crimson }}><BidiText text={parts[0]} /></span>
      {parts[1] && <span dir={autoDir(parts[1])} style={{ fontSize: "8.5px", color: "#8A6070" }}><BidiText text={parts[1]} /></span>}
    </div>
  );
}

function Value({ value, size = "10px" }: { value: string; size?: string }) {
  const ltr = !/[\u0600-\u06FF]/.test(value);
  const dir = ltr ? "ltr" : autoDir(value);
  return <span dir={dir} style={{ display: "block", direction: dir, textAlign: dir === "rtl" ? "right" : "left", fontSize: size, whiteSpace: "pre-wrap" }}><BidiText text={value || "—"} /></span>;
}

type InfoRow = { label: string; value: string; span?: boolean };

function InfoTable({ rows }: { rows: InfoRow[] }) {
  const visible = rows.filter((r) => r.value && r.value.trim());
  const cells: (InfoRow | null)[] = [];
  for (const row of visible) {
    if (row.span) {
      if (cells.length % 2 === 1) cells.push(null);
      cells.push(row, null);
    } else cells.push(row);
  }
  const pairs: (InfoRow | null)[][] = [];
  for (let i = 0; i < cells.length; i += 2) pairs.push([cells[i] ?? null, cells[i + 1] ?? null]);
  const labelStyle: CSSProperties = { width: "24mm", background: cream, border: `0.2mm solid ${line}`, padding: "1.4mm 2mm", verticalAlign: "top" };
  const valueStyle: CSSProperties = { border: `0.2mm solid ${line}`, padding: "1.4mm 2mm", verticalAlign: "top", fontWeight: 600 };
  return (
    <table style={{ width: "100%", borderCollapse: "collapse" }}>
      <tbody>
        {pairs.map((pairRows, i) => (
          <tr key={i}>
            {pairRows.map((row, j) => {
              if (!row) return null;
              const span = row.span || (j === 0 && !pairRows[1]);
              return [
                <td key={`l${j}`} style={labelStyle}><LabelStack label={row.label} /></td>,
                <td key={`v${j}`} colSpan={span ? 3 : 1} style={valueStyle}><Value value={row.value} size="10.5px" /></td>,
              ];
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function barcodeKind(raw: string) {
  const t = raw.trim();
  if (/^BEGIN:VCARD/i.test(t)) return "vCard";
  if (/^MECARD:/i.test(t)) return "MECARD";
  if (/^https?:\/\//i.test(t)) return "URL";
  if (/^mailto:/i.test(t)) return "email";
  if (/^(tel|sms):/i.test(t)) return "phone";
  return "ID";
}

function TriStack({ en, ar, tr, variant, bold = false }: { en: string; ar: string; tr: string; variant: ReportModel["variant"]; bold?: boolean }) {
  const names = pair(variant, en, ar, tr);
  if (!names.primary && !names.secondary) return <span>—</span>;
  return (
    <div style={{ lineHeight: 1.3 }}>
      <div dir={autoDir(names.primary)} style={{ fontWeight: bold ? 700 : 500 }}><BidiText text={names.primary} /></div>
      {names.secondary && <div dir={autoDir(names.secondary)} style={{ color: "#6E4A56", fontSize: "7.5px" }}><BidiText text={names.secondary} /></div>}
    </div>
  );
}

const th: CSSProperties = { background: crimson, color: "#F8E7B8", padding: "1.6mm 1.2mm", fontWeight: 700, border: `0.2mm solid ${crimson}`, verticalAlign: "middle", textAlign: "start" };
const cell: CSSProperties = { border: `0.2mm solid ${line}`, padding: "1.6mm 1.2mm", verticalAlign: "top", lineHeight: 1.3 };

function OrderTable({ model, rows, startIndex }: { model: ReportModel; rows: OrderLine[]; startIndex: number }) {
  const b = briefCopy(model.variant);
  const headers: { label: string; width: string }[] = [
    { label: "#", width: "8mm" },
    { label: b.product, width: "auto" },
    { label: b.size, width: "30mm" },
    { label: b.packing, width: "34mm" },
    { label: b.grade, width: "26mm" },
    { label: b.qty, width: "30mm" },
  ];
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "9px", tableLayout: "fixed" }}>
      <colgroup>{headers.map((h, i) => <col key={i} style={{ width: h.width }} />)}</colgroup>
      <thead>
        <tr>
          {headers.map((h, i) => (
            <th key={i} style={th}>{h.label === "#" ? "#" : <HeaderStack label={h.label} />}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 && (
          <tr><td colSpan={headers.length} style={{ ...cell, textAlign: "center", color: "#8A6070", padding: "4mm" }}>{reportCopy(model.variant).noOrders}</td></tr>
        )}
        {rows.map((order, index) => {
          const snap = order.snapshot ?? emptySnapshot();
          const qty = [order.quantity, labelValue(model.variant, "unit", order.unit)].filter(Boolean).join(" ");
          const sizes = orderSizesText(order, model.variant);
          // Optional extras (only if filled in "More details"): one discreet line under the product.
          const variety = model.variant === "levent" ? snap.varietyEn : snap.varietyAr || snap.varietyEn;
          const extras = [
            variety,
            [order.price, order.price ? order.currency : ""].filter(Boolean).join(" "),
            order.incoterm,
            order.port,
            order.period,
            order.notes,
          ].filter((v) => v && v.trim()).join(" · ");
          return (
            <tr key={order.id} style={{ background: index % 2 ? cream : "white" }}>
              <td style={{ ...cell, textAlign: "center", fontWeight: 700 }}>{startIndex + index + 1}</td>
              <td style={cell}>
                <TriStack variant={model.variant} bold en={snap.productEn || "—"} ar={snap.productAr} tr={snap.productTr} />
                {extras && <div dir={autoDir(extras)} style={{ marginTop: "0.8mm", color: "#6E4A56", fontSize: "7.5px" }}><BidiText text={extras} /></div>}
              </td>
              <td style={cell} dir="ltr"><BidiText text={sizes || "—"} /></td>
              <td style={cell}><TriStack variant={model.variant} en={snap.packingEn} ar={snap.packingAr} tr={snap.packingTr} /></td>
              <td style={cell}><TriStack variant={model.variant} en={snap.gradeEn} ar={snap.gradeAr} tr={snap.gradeTr} /></td>
              <td style={{ ...cell, fontWeight: 700 }}><div dir={autoDir(qty)}><BidiText text={qty || "—"} /></div></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function HeaderStack({ label }: { label: string }) {
  const parts = labelLines(label);
  return (
    <div style={{ lineHeight: 1.25 }}>
      <div dir={autoDir(parts[0])} style={{ fontSize: "8px" }}><BidiText text={parts[0]} /></div>
      {parts[1] && <div dir={autoDir(parts[1])} style={{ fontSize: "7px", color: gold, fontWeight: 500 }}><BidiText text={parts[1]} /></div>}
    </div>
  );
}

function formatDate(ts: number, variant: ReportModel["variant"]) {
  const d = new Date(ts || Date.now());
  const locale = isArabicCopy(variant) ? "ar-EG-u-nu-latn" : variant === "levent" ? "en-GB" : "en-GB";
  return new Intl.DateTimeFormat(locale, { day: "2-digit", month: "short", year: "numeric" }).format(d);
}

function shortId(id: string) {
  return (id || "").replace(/-/g, "").slice(0, 8).toUpperCase();
}

function CompanyCheck({ model }: { model: ReportModel }) {
  const client = model.client;
  const copy = reportCopy(model.variant);
  const b = briefCopy(model.variant);
  const dc = client.deepCheck;
  if (!dc || !(dc.color || dc.notes || dc.sources)) return null;
  const color = dc.color === "green" ? "#2E9E5B" : dc.color === "yellow" ? "#E0A800" : dc.color === "red" ? "#C62828" : "#BDBDBD";
  const label = dc.color === "green" ? copy.riskGreen : dc.color === "yellow" ? copy.riskYellow : dc.color === "red" ? copy.riskRed : copy.riskNone;
  return (
    <div style={{ border: `0.25mm solid ${line}`, borderRadius: "1.5mm", padding: "2mm 3mm", display: "flex", gap: "3mm", alignItems: "flex-start" }}>
      <div style={{ minWidth: "34mm" }}>
        <LabelStack label={b.companyCheck} />
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ display: "inline-flex", alignItems: "center", gap: "1.5mm", border: `0.25mm solid ${color}`, borderRadius: "3mm", padding: "0.4mm 2.2mm" }}>
          <span style={{ display: "inline-block", width: "2.6mm", height: "2.6mm", borderRadius: "50%", background: color }} />
          <span style={{ fontSize: "8.5px", fontWeight: 700 }}>{label}</span>
          {dc.date && <span dir="ltr" style={{ fontSize: "7.5px", color: "#6E4A56" }}>· {dc.date}</span>}
        </div>
        {dc.notes && <div dir={autoDir(dc.notes)} style={{ fontSize: "8.5px", marginTop: "1mm", whiteSpace: "pre-wrap" }}><BidiText text={dc.notes} /></div>}
        {dc.sources && <div style={{ fontSize: "7.5px", color: "#6E4A56", marginTop: "0.5mm" }}><span style={{ fontWeight: 700 }}>{b.sources}: </span><span dir="ltr">{dc.sources}</span></div>}
      </div>
    </div>
  );
}

export function ReportView({ model }: { model: ReportModel }) {
  const copy = reportCopy(model.variant);
  const b = briefCopy(model.variant);
  const client = model.client;
  const firstPageRows = 9;
  const restSize = 16;
  const firstRows = model.orders.slice(0, firstPageRows);
  const rest = model.orders.slice(firstPageRows);
  const chunks: OrderLine[][] = [];
  for (let i = 0; i < rest.length; i += restSize) chunks.push(rest.slice(i, i + restSize));
  const pages = 1 + chunks.length;
  const typeLabel = labelValue(model.variant, "type", client.clientType);
  const interestLabel = labelValue(model.variant, "interest", client.interest);
  const titleParts = labelLines(b.title);
  const preparedName = model.variant === "levent"
    ? "Levent KÖKLÜ with Amir Rashed · Levent KÖKLÜ ve Amir Rashed ile"
    : rosterFor(model).map((p) => personName(model.variant, p).primary).join(" + ");

  // Destination port: client-level field, falling back to a port typed on a product row.
  const destinationPort = (client.destinationPort ?? "").trim() || (model.orders.find((o) => (o.port ?? "").trim())?.port ?? "").trim();
  const hasNotes = Boolean(client.notes && client.notes.trim());
  const hasRequirements = Boolean(client.requirements && client.requirements.trim());
  const hasCheck = Boolean(client.deepCheck && (client.deepCheck.color || client.deepCheck.notes || client.deepCheck.sources));
  const infoRows: InfoRow[] = [
    { label: copy.company, value: client.company, span: true },
    { label: copy.name, value: client.fullName },
    { label: copy.title, value: client.jobTitle },
    { label: copy.city, value: client.city },
    { label: copy.phone, value: client.phone },
    { label: copy.mobile, value: client.mobile },
    { label: copy.whatsapp, value: client.whatsapp },
    { label: copy.email, value: client.emails },
    { label: copy.website, value: client.website },
    { label: copy.type, value: typeLabel },
    { label: copy.interest, value: interestLabel },
    { label: copy.followUp, value: client.followUpDate },
    { label: copy.social, value: client.social },
    { label: copy.address, value: client.address, span: true },
    { label: b.suppliersEgypt, value: (client.suppliersEgypt ?? []).join(" · "), span: true },
    { label: b.suppliersTurkey, value: (client.suppliersTurkey ?? []).join(" · "), span: true },
    { label: copy.barcode, value: client.barcode ? `${b.scanned} (${barcodeKind(client.barcode)})` : "" },
  ];

  const meta: { label: string; value: string }[] = [
    { label: b.clientId, value: shortId(client.id) },
    { label: b.date, value: formatDate(client.updatedAt || model.createdAt, model.variant) },
    { label: b.preparedBy, value: preparedName },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8mm" }}>
      <Sheet dir={model.dir}>
        <Header model={model} />
        <div style={{ padding: "5mm 10mm 4mm", flex: 1, minHeight: 0, overflow: "hidden", display: "flex", flexDirection: "column", gap: "5mm" }}>
          {/* Title + document meta */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "6mm" }}>
            <div>
              <div style={{ fontFamily: serif, fontSize: "24px", fontWeight: 700, color: crimson, lineHeight: 1.05 }}>{titleParts[0]}</div>
              {titleParts[1] && <div style={{ fontSize: "11px", color: "#8A6070", marginTop: "0.8mm" }}>{titleParts[1]}</div>}
            </div>
            <table style={{ borderCollapse: "collapse", fontSize: "8px" }}>
              <tbody>
                {meta.map((m) => (
                  <tr key={m.label}>
                    <td style={{ padding: "0.5mm 2.5mm", borderBottom: `0.2mm solid ${line}`, verticalAlign: "top" }}><LabelStack label={m.label} /></td>
                    <td dir={autoDir(m.value)} style={{ padding: "0.5mm 2.5mm", borderBottom: `0.2mm solid ${line}`, fontWeight: 700, verticalAlign: "top", minWidth: "32mm" }}><BidiText text={m.value || "—"} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 1. Client info (full width) */}
          <div>
            <SectionTitle label={copy.client} />
            <InfoTable rows={infoRows} />
          </div>

          {/* 2. Products requested */}
          <div>
            <SectionTitle label={copy.orders} />
            <OrderTable model={model} rows={firstRows} startIndex={0} />
          </div>

          {/* 3. Client requirements / notes + company check */}
          {hasNotes || hasCheck || hasRequirements ? (
            <div style={{ display: "grid", gridTemplateColumns: [hasNotes, hasRequirements, hasCheck].filter(Boolean).length > 1 ? "1fr 1fr" : "1fr", gap: "4mm", alignItems: "start" }}>
              {hasRequirements && (
                <div style={{ border: `0.25mm solid ${line}`, borderRadius: "1.5mm", padding: "3mm 3.5mm", background: cream, gridColumn: [hasNotes, hasRequirements, hasCheck].filter(Boolean).length === 3 ? "1 / -1" : undefined }}>
                  <LabelStack label={b.requirements} />
                  <div style={{ fontSize: "10.5px", marginTop: "1.5mm", whiteSpace: "pre-wrap", lineHeight: 1.5 }}><BidiBlock text={client.requirements} /></div>
                </div>
              )}
              {hasNotes && (
                <div style={{ border: `0.25mm solid ${line}`, borderRadius: "1.5mm", padding: "3mm 3.5mm", background: cream }}>
                  <LabelStack label={b.preferences} />
                  <div style={{ fontSize: "10.5px", marginTop: "1.5mm", whiteSpace: "pre-wrap", lineHeight: 1.5 }}><BidiBlock text={client.notes} /></div>
                </div>
              )}
              {hasCheck ? <CompanyCheck model={model} /> : null}
            </div>
          ) : null}

          {/* 4. Destination port + country (always printed) */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", border: `0.4mm solid ${goldDeep}`, borderRadius: "1.5mm", overflow: "hidden", background: cream }} data-testid="report-destination">
            {[
              { label: b.destinationPort, value: destinationPort },
              { label: copy.country, value: client.country },
            ].map((item, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: "3mm", padding: "2.5mm 3.5mm", borderInlineStart: i ? `0.3mm solid ${goldDeep}` : undefined }}>
                <div style={{ flexShrink: 0 }}><LabelStack label={item.label} /></div>
                <div style={{ fontSize: "13px", fontWeight: 700, color: crimson, minWidth: 0 }}><Value value={item.value} size="13px" /></div>
              </div>
            ))}
          </div>

          {/* 5. Business card: front and back side by side, about half the page width each. Grows to fill the page. */}
          <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
            <SectionTitle label={copy.card} />
            <div style={{ flex: 1, minHeight: 0, display: "grid", gridTemplateColumns: model.cardBackUrl ? "1fr 1fr" : "1fr", gap: "5mm", alignItems: "stretch" }}>
              <CardImage src={model.cardFrontUrl} caption={cardSideLabels(model.variant)[0]} single={!model.cardBackUrl} />
              {model.cardBackUrl && <CardImage src={model.cardBackUrl} caption={cardSideLabels(model.variant)[1]} />}
            </div>
          </div>
        </div>
        <Footer model={model} page={1} pages={pages} />
      </Sheet>

      {chunks.map((rows, index) => (
        <Sheet key={index} dir={model.dir}>
          <Header model={model} slim />
          <div style={{ padding: "5mm 10mm 4mm", flex: 1 }}>
            <SectionTitle label={copy.continued} />
            <div style={{ fontSize: "10px", marginBottom: "2mm", fontWeight: 600 }}>{client.company || client.fullName}</div>
            <OrderTable model={model} rows={rows} startIndex={firstPageRows + index * restSize} />
          </div>
          <Footer model={model} page={index + 2} pages={pages} />
        </Sheet>
      ))}
    </div>
  );
}
