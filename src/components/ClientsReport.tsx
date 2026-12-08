import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { collectAllForReport } from "../lib/cloud";
import { buildClientsReport, memberName, type ClientsReportData, type ReportClient, type ReportLang } from "../lib/clientsReport";
import { downloadBlob } from "../lib/images";
import { sheetsToPdf } from "../lib/pdf";
import { useI18n } from "../lib/i18n";

/**
 * Build 20k: "All clients report PDF".
 * One A4 sheet per page, laid out in the browser (so Arabic is shaped by the browser itself), rasterised with
 * html2canvas and put into a jsPDF file with real tappable link annotations (wa.me / tel: / mailto:) on top.
 * No card photos. Works without IndexedDB, Workers or WASM, so it also runs in Lockdown Mode.
 */
const CRIMSON = "#7A1730";
const GOLD = "#C4A35A";
const PAGE_W = 794; // 210 mm at 96 dpi
const PAGE_H = 1123; // 297 mm
const FOOT_H = 46;
const PAD_TOP = 18;
const GAP = 10;
const RUN_H = 42;

const TEXT: Record<ReportLang, Record<string, string>> = {
  ar: {
    btn: "تقرير كل العملاء PDF",
    btnHint: "كل عملاء المعرض في ملف واحد: أرقام واتساب واتصال قابلة للضغط",
    title: "تقرير كل العملاء",
    fair: "معرض فود أفريكا القاهرة 2026",
    dates: "7–10 ديسمبر 2026 · القاهرة الجديدة",
    issued: "تاريخ الإصدار",
    cairo: "توقيت القاهرة",
    summary: "الملخص",
    total: "إجمالي العملاء",
    countriesN: "عدد الدول",
    byCountry: "حسب الدولة",
    byMember: "حسب عضو الفريق",
    clients: "العملاء",
    wa: "واتساب",
    call: "اتصال",
    phones: "الهواتف",
    email: "البريد الإلكتروني",
    products: "المنتجات المطلوبة",
    notes: "ملاحظات",
    addedBy: "أضافه",
    unassigned: "غير محدد",
    noCountry: "دولة غير محددة",
    footer: "فوسجا أجروفودز",
    preparing: "جاري جمع بيانات كل العملاء…",
    building: "جاري إنشاء ملف PDF…",
    ready: "الملف جاهز",
    share: "مشاركة / حفظ PDF",
    download: "تنزيل PDF",
    open: "فتح PDF",
    print: "طباعة",
    close: "إغلاق",
    retry: "إعادة المحاولة",
    failed: "تعذر إنشاء الملف. حاول مرة أخرى.",
    localOnly: "تعذر الاتصال بالسيرفر: التقرير من بيانات هذا الجهاز فقط.",
    empty: "لا يوجد عملاء بعد.",
    pageWord: "صفحة",
  },
  en: {
    btn: "All clients report PDF",
    btnHint: "Every client of the fair in one file, with tappable WhatsApp and call links",
    title: "All Clients Report",
    fair: "Food Africa Cairo 2026",
    dates: "7–10 December 2026 · New Cairo",
    issued: "Issued",
    cairo: "Cairo time",
    summary: "Summary",
    total: "Total clients",
    countriesN: "Countries",
    byCountry: "By country",
    byMember: "By team member",
    clients: "Clients",
    wa: "WhatsApp",
    call: "Call",
    phones: "Phones",
    email: "Email",
    products: "Products of interest",
    notes: "Notes",
    addedBy: "Added by",
    unassigned: "Not set",
    noCountry: "No country",
    footer: "FUSSGA Agrofoods",
    preparing: "Collecting every client…",
    building: "Creating the PDF…",
    ready: "The file is ready",
    share: "Share / save PDF",
    download: "Download PDF",
    open: "Open PDF",
    print: "Print",
    close: "Close",
    retry: "Try again",
    failed: "Could not create the file. Please try again.",
    localOnly: "Could not reach the server: this report uses this device's data only.",
    empty: "No clients yet.",
    pageWord: "Page",
  },
};

const CSS = `
.cr-sheet{position:relative;width:${PAGE_W}px;height:${PAGE_H}px;overflow:hidden;background:#fff;color:#1A1214;box-sizing:border-box;line-height:1.45}
.cr-sheet-measure{height:auto!important;overflow:visible!important}
.cr-sheet *{box-sizing:border-box}
.cr-ar{font-family:"IBM Plex Sans Arabic","IBM Plex Sans",sans-serif}
.cr-en{font-family:"IBM Plex Sans","IBM Plex Sans Arabic",sans-serif}
.cr-num{font-family:"IBM Plex Sans","IBM Plex Sans Arabic",sans-serif;font-variant-numeric:tabular-nums}
.cr-hero{background:${CRIMSON};color:#fff;border-bottom:5px solid ${GOLD};padding:26px 34px 22px;display:flex;align-items:center;justify-content:space-between;gap:20px}
.cr-hero h1{margin:0;font-size:27px;font-weight:700;line-height:1.25;color:#fff}
.cr-hero .fair{margin:4px 0 0;font-size:18px;font-weight:600;color:${GOLD}}
.cr-hero .meta{margin:8px 0 0;font-size:11.5px;color:#f3e6ea}
.cr-hero img{height:58px;width:auto;flex:0 0 auto}
.cr-run{height:${RUN_H}px;background:${CRIMSON};border-bottom:3px solid ${GOLD};color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 34px;font-size:12px;font-weight:600}
.cr-run span:last-child{color:${GOLD}}
.cr-body{padding:${PAD_TOP}px 34px 0}
.cr-block{margin-bottom:${GAP}px}
.cr-sec{color:${CRIMSON};font-size:15px;font-weight:700;margin:0 0 8px;padding-inline-start:10px;border-inline-start:4px solid ${GOLD};line-height:1.3}
.cr-tiles{display:flex;gap:10px;margin-bottom:10px}
.cr-tile{flex:1;background:${CRIMSON};color:#fff;border-radius:10px;padding:10px 12px;text-align:center}
.cr-tile b{display:block;font-size:26px;line-height:1.1}
.cr-tile span{display:block;font-size:11px;color:#f3e6ea;margin-top:3px}
.cr-box{border:1px solid #ead9dd;border-radius:10px;padding:8px 12px 6px;background:#fff;margin-bottom:10px}
.cr-box h3{margin:0 0 6px;font-size:12px;font-weight:700;color:${CRIMSON}}
.cr-cells{display:flex;gap:8px}
.cr-cell{flex:1;background:#fbf7f8;border:1px solid #ead9dd;border-radius:8px;padding:6px 8px;text-align:center;font-size:11.5px}
.cr-cell b{display:block;font-size:19px;color:${CRIMSON}}
.cr-grid2{display:grid;grid-template-columns:1fr 1fr;gap:0 22px}
.cr-li{display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:3px 0;border-bottom:1px solid #f3e6ea}
.cr-li b{color:${CRIMSON}}
.cr-card{border:1px solid #ead9dd;border-radius:12px;background:#fff;overflow:hidden}
.cr-card:nth-of-type(even){background:#fffafb}
.cr-top{display:flex;align-items:flex-start;gap:10px;padding:9px 12px 6px;border-bottom:1px solid #f3e6ea;background:#fbf7f8}
.cr-n{flex:0 0 auto;min-width:30px;height:30px;border-radius:15px;background:${CRIMSON};color:#fff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;padding:0 6px}
.cr-id{flex:1;min-width:0}
.cr-name{font-size:15.5px;font-weight:700;color:#1A1214;line-height:1.3}
.cr-sub{font-size:12px;color:#5a4448;margin-top:1px}
.cr-loc{font-size:11.5px;color:#8a6a1f;font-weight:600;margin-top:1px}
.cr-by{flex:0 0 auto;font-size:10.5px;font-weight:700;color:${CRIMSON};background:#fbf6ea;border:1px solid ${GOLD};border-radius:10px;padding:2px 9px;white-space:nowrap}
.cr-cols{display:flex;gap:16px;padding:8px 12px 9px}
.cr-col{flex:1;min-width:0}
.cr-col.ph{flex:1.05}
.cr-lbl{font-size:10px;font-weight:700;color:#8a6a1f;margin-bottom:2px}
.cr-field{margin-bottom:5px;font-size:12px;word-break:break-word}
.cr-ph{display:flex;align-items:center;gap:6px;margin:3px 0;white-space:nowrap}
.cr-ph .num{font-size:13px;font-weight:600;min-width:132px}
.cr-btn{display:inline-block;border-radius:12px;padding:3px 13px 4px;font-size:11.5px;font-weight:700;color:#fff;text-decoration:none;line-height:1.45;white-space:nowrap}
.cr-btn>span{display:inline-block}
[data-h2c] .cr-btn>span{position:relative;top:-6px}
.cr-n>i,.cr-by>i{font-style:normal;display:inline-block}
[data-h2c] .cr-n>i{position:relative;top:-5px}
[data-h2c] .cr-by>i{position:relative;top:-4px}
.cr-btn.wa{background:#1FA855}
.cr-btn.tel{background:${CRIMSON}}
.cr-mail{color:${CRIMSON};text-decoration:none;font-weight:600}
.cr-foot{position:absolute;left:34px;right:34px;bottom:14px;height:${FOOT_H - 14}px;border-top:1px solid ${GOLD};display:flex;align-items:flex-end;justify-content:space-between;font-size:11px;color:${CRIMSON}}
`;


function cairoStamp(lang: ReportLang, at: number): string {
  try {
    const locale = lang === "ar" ? "ar-u-nu-latn" : "en-GB";
    const date = new Intl.DateTimeFormat(locale, { timeZone: "Africa/Cairo", weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(at);
    const time = new Intl.DateTimeFormat(locale, { timeZone: "Africa/Cairo", hour: "numeric", minute: "2-digit", hour12: true }).format(at);
    return `${date} · ${time}`;
  } catch {
    return new Date(at).toISOString().slice(0, 16).replace("T", " ");
  }
}

type Block = { key: string; node: React.ReactNode };

function ClientCard({ c, L, lang, first }: { c: ReportClient; L: Record<string, string>; lang: ReportLang; first: boolean }) {
  const num = String(c.index).padStart(2, "0");
  const place = [c.country, c.city].filter(Boolean).join(" · ");
  const sub = [c.title, c.company].filter(Boolean).join(" · ");
  return (
    <div>
      {first && <h2 className="cr-sec">{L.clients}</h2>}
      <div className="cr-card" data-testid="cr-card">
        <div className="cr-top">
          <span className="cr-n cr-num"><i>{num}</i></span>
          <div className="cr-id">
            <div className="cr-name"><bdi>{c.name}</bdi></div>
            {sub && <div className="cr-sub"><bdi>{sub}</bdi></div>}
            {place && <div className="cr-loc">{place}</div>}
          </div>
          <span className="cr-by"><i>{L.addedBy}: {memberName(c.by, lang, L.unassigned)}</i></span>
        </div>
        <div className="cr-cols">
          <div className="cr-col ph">
            <div className="cr-lbl">{L.phones}</div>
            {c.phones.length === 0 && <div className="cr-field">—</div>}
            {c.phones.map((p) => (
              <div className="cr-ph" key={p.display + (p.e164 ?? "")}>
                <bdi dir="ltr" className="num cr-num" style={{ unicodeBidi: "isolate" }}>{p.display}</bdi>
                {p.e164 && (
                  <>
                    <a className="cr-btn wa" data-pdf-link href={`https://wa.me/${p.e164}`}><span>{L.wa}</span></a>
                    <a className="cr-btn tel" data-pdf-link href={`tel:+${p.e164}`}><span>{L.call}</span></a>
                  </>
                )}
              </div>
            ))}
            {c.emails.length > 0 && (
              <div style={{ marginTop: 6 }}>
                <div className="cr-lbl">{L.email}</div>
                {c.emails.map((e) => (
                  <div className="cr-field" key={e} style={{ marginBottom: 2 }}><a className="cr-mail" data-pdf-link href={`mailto:${e}`}><bdi dir="ltr" style={{ unicodeBidi: "isolate" }}>{e}</bdi></a></div>
                ))}
              </div>
            )}
          </div>
          <div className="cr-col">
            {c.products.length > 0 && (
              <div className="cr-field"><div className="cr-lbl">{L.products}</div>{c.products.join(lang === "ar" ? "، " : ", ")}</div>
            )}
            {c.notes && <div className="cr-field"><div className="cr-lbl">{L.notes}</div>{c.notes}</div>}
            {c.products.length === 0 && !c.notes && <div className="cr-field" style={{ color: "#b9a7ab" }}>—</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

function Hero({ L, lang, at }: { L: Record<string, string>; lang: ReportLang; at: number }) {
  return (
    <div className="cr-hero" data-m="hero">
      <div>
        <h1>{L.title}</h1>
        <p className="fair">{L.fair}</p>
        <p className="meta">{L.dates}</p>
        <p className="meta">{L.issued}: <bdi dir="auto">{cairoStamp(lang, at)}</bdi> ({L.cairo})</p>
      </div>
      <img src={`${import.meta.env.BASE_URL}brand/fussga-logo.png`} alt="FUSSGA" />
    </div>
  );
}

function SummaryBlock({ data, L, lang }: { data: ClientsReportData; L: Record<string, string>; lang: ReportLang }) {
  return (
    <div data-testid="cr-summary">
      <h2 className="cr-sec">{L.summary}</h2>
      <div className="cr-tiles">
        <div className="cr-tile"><b className="cr-num" data-testid="cr-total">{data.total}</b><span>{L.total}</span></div>
        <div className="cr-tile"><b className="cr-num">{data.countries.filter((c) => c.name).length}</b><span>{L.countriesN}</span></div>
      </div>
      <div className="cr-box">
        <h3>{L.byMember}</h3>
        <div className="cr-cells">
          {data.members.map((m) => (
            <div className="cr-cell" key={m.id || "none"}><b className="cr-num">{m.count}</b>{memberName(m.id, lang, L.unassigned)}</div>
          ))}
        </div>
      </div>
      <div className="cr-box">
        <h3>{L.byCountry}</h3>
        <div className="cr-grid2">
          {data.countries.map((c) => (
            <div className="cr-li" key={c.name}><span>{c.name}</span><b className="cr-num">{c.count}</b></div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Lays the blocks out on A4 sheets by measuring them first (fonts loaded), then renders the finished sheets. */
function Sheets({ data, lang, onReady }: { data: ClientsReportData; lang: ReportLang; onReady: (count: number) => void }) {
  const L = TEXT[lang];
  const rtl = lang === "ar";
  const at = data.generatedAt;
  const blocks: Block[] = useMemo(() => [
    { key: "summary", node: <SummaryBlock data={data} L={L} lang={lang} /> },
    ...data.clients.map((c, i) => ({ key: c.id, node: <ClientCard c={c} L={L} lang={lang} first={i === 0} /> })),
  ], [data, L, lang]);
  const measureRef = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState<number[][] | null>(null);
  const [heroH, setHeroH] = useState(150);
  const [slack, setSlack] = useState(0);
  const checks = useRef(0);

  useLayoutEffect(() => { setPages(null); }, [blocks]);

  useEffect(() => {
    if (pages) return;
    let alive = true;
    void (async () => {
      try {
        const fonts = document.fonts;
        if (fonts?.load) {
          await Promise.all(["400", "600", "700"].flatMap((w) => [fonts.load(`${w} 14px "IBM Plex Sans Arabic"`, "ابجد"), fonts.load(`${w} 14px "IBM Plex Sans"`, "Abc 123")])).catch(() => undefined);
        }
        await fonts?.ready;
      } catch { /* ignore */ }
      await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
      if (!alive || !measureRef.current) return;
      const root = measureRef.current;
      const hero = root.querySelector<HTMLElement>("[data-m=hero]")?.offsetHeight ?? 150;
      const heights = [...root.querySelectorAll<HTMLElement>("[data-m=block]")].map((el) => el.offsetHeight);
      const out: number[][] = [[]];
      let used = 0;
      const pad = slack;
      let avail = PAGE_H - hero - PAD_TOP - FOOT_H - pad;
      heights.forEach((h, i) => {
        const need = h + GAP;
        if (used + need > avail && out[out.length - 1].length > 0) {
          out.push([]);
          used = 0;
          avail = PAGE_H - RUN_H - PAD_TOP - FOOT_H - pad;
        }
        out[out.length - 1].push(i);
        used += need;
      });
      if (!alive) return;
      setHeroH(hero);
      setPages(out);
    })();
    return () => { alive = false; };
  }, [pages, blocks, slack]);

  // Safety net: after the sheets are rendered, check that nothing runs into the footer; if it does, lay out again with more room.
  const sheetsRoot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pages) return;
    const raf = requestAnimationFrame(() => {
      const els = sheetsRoot.current?.querySelectorAll<HTMLElement>(".cr-sheet") ?? [];
      let overflow = false;
      els.forEach((sheet) => {
        const foot = sheet.querySelector<HTMLElement>(".cr-foot");
        const limit = foot ? foot.getBoundingClientRect().top : sheet.getBoundingClientRect().bottom;
        const k = sheet.getBoundingClientRect().width / PAGE_W || 1; // the preview is scaled; compare in real pixels
        sheet.querySelectorAll<HTMLElement>(".cr-block").forEach((b) => { if (b.getBoundingClientRect().bottom > limit - 4 * k) overflow = true; });
      });
      if (overflow && checks.current < 4) { checks.current += 1; setSlack((s) => s + 40); setPages(null); }
      else onReady(pages.length);
    });
    return () => cancelAnimationFrame(raf);
  }, [pages, onReady]);

  const cls = `cr-sheet sheet ${rtl ? "cr-ar" : "cr-en"}`;
  return (
    <>
      {!pages && (
        <div ref={measureRef} aria-hidden="true" style={{ position: "absolute", left: -20000, top: 0, width: PAGE_W, visibility: "hidden" }} dir={rtl ? "rtl" : "ltr"} className={`cr-sheet cr-sheet-measure ${rtl ? "cr-ar" : "cr-en"}`}>
          <div style={{ width: PAGE_W }} className={rtl ? "cr-ar" : "cr-en"}>
            <Hero L={L} lang={lang} at={at} />
            <div className="cr-body">
              {blocks.map((b) => <div key={b.key} data-m="block" style={{ marginBottom: GAP }}>{b.node}</div>)}
            </div>
          </div>
        </div>
      )}
      <div ref={sheetsRoot}>
      {pages && pages.map((idxs, p) => (
        <div key={p} className={cls} dir={rtl ? "rtl" : "ltr"} data-testid="cr-page" style={{ marginBottom: 12 }}>
          {p === 0 ? <Hero L={L} lang={lang} at={at} /> : (
            <div className="cr-run"><span>FUSSGA · {L.title}</span><span>{L.fair}</span></div>
          )}
          <div className="cr-body" style={{ minHeight: PAGE_H - (p === 0 ? heroH : RUN_H) - FOOT_H }}>
            {idxs.map((i) => <div key={blocks[i].key} className="cr-block">{blocks[i].node}</div>)}
            {data.total === 0 && p === 0 && <p>{L.empty}</p>}
          </div>
          <div className="cr-foot"><span>{L.footer}</span><span className="cr-num" dir="ltr">{p + 1} / {pages.length}</span></div>
        </div>
      ))}
      </div>
    </>
  );
}

function fileNameFor(lang: ReportLang, at: number) {
  let day = new Date(at).toISOString().slice(0, 10);
  try { day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(at); } catch { /* ignore */ }
  return `FUSSGA_Food-Africa-Cairo-2026_All-Clients_${lang === "ar" ? "AR" : "EN"}_${day}.pdf`;
}

function canShareFiles(file: File | null): boolean {
  if (!file) return false;
  try {
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
    return typeof nav.share === "function" && typeof nav.canShare === "function" && nav.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export function ClientsReportModal({ lang, onClose }: { lang: ReportLang; onClose: () => void }) {
  const L = TEXT[lang];
  const [data, setData] = useState<ClientsReportData | null>(null);
  const [serverOk, setServerOk] = useState(true);
  const [pageCount, setPageCount] = useState(0);
  const [phase, setPhase] = useState<"collect" | "layout" | "pdf" | "done" | "error">("collect");
  const [pdf, setPdf] = useState<{ blob: Blob; url: string; file: File | null; name: string } | null>(null);
  const [shareMsg, setShareMsg] = useState("");
  const sheetsRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const fit = () => setScale(Math.min(1, (window.innerWidth - 20) / PAGE_W));
    fit();
    window.addEventListener("resize", fit);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("resize", fit); document.body.style.overflow = prev; };
  }, []);

  useEffect(() => {
    let alive = true;
    setPhase("collect");
    void collectAllForReport().then((r) => {
      if (!alive) return;
      setServerOk(r.serverOk);
      setData(buildClientsReport(r.clients, r.orders, lang, TEXT[lang].noCountry));
      setPhase("layout");
    }).catch(() => { if (alive) setPhase("error"); });
    return () => { alive = false; };
  }, [lang, attempt]);

  const onReady = useCallback((count: number) => { setPageCount(count); }, []);

  useEffect(() => {
    if (!data || pageCount === 0 || pdf || phase === "pdf" || phase === "error") return;
    let alive = true;
    setPhase("pdf");
    void (async () => {
      try {
        await new Promise<void>((r) => setTimeout(r, 150));
        const sheets = [...(sheetsRef.current?.querySelectorAll<HTMLElement>(".cr-sheet") ?? [])];
        if (!sheets.length) throw new Error("no pages");
        const blob = await sheetsToPdf(sheets, { scale: 2, quality: 0.85 });
        const name = fileNameFor(lang, data.generatedAt);
        let url = "";
        try { url = URL.createObjectURL(blob); } catch { url = ""; }
        let file: File | null = null;
        try { file = new File([blob], name, { type: "application/pdf" }); } catch { file = null; }
        if (!alive) { if (url) URL.revokeObjectURL(url); return; }
        setPdf({ blob, url, file, name });
        setPhase("done");
      } catch (error) {
        console.error("[clients-report]", error);
        if (alive) setPhase("error");
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, pageCount]);

  useEffect(() => () => { if (pdf?.url) { try { URL.revokeObjectURL(pdf.url); } catch { /* ignore */ } } }, [pdf]);

  async function share() {
    if (!pdf?.file) return;
    try {
      await (navigator as Navigator).share({ files: [pdf.file] });
      setShareMsg("");
    } catch (error) {
      if ((error as Error)?.name === "AbortError") return;
      downloadBlob(pdf.blob, pdf.name);
    }
  }

  const canShare = canShareFiles(pdf?.file ?? null);
  const status = phase === "collect" ? L.preparing : phase === "layout" || phase === "pdf" ? L.building : phase === "done" ? L.ready : L.failed;
  const sheetPx = PAGE_H * scale;

  return createPortal(
    <div className="report-overlay fixed inset-0 z-[60] overflow-auto bg-crimson-950/85" data-testid="clients-report">
      <style>{CSS}</style>
      <div className="no-print sticky top-0 z-10 space-y-2 bg-crimson-900 px-3 py-3 text-gold-100">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-sm font-bold">{L.title}</div>
            <div className="text-xs text-gold-300" data-testid="clients-report-status" data-phase={phase}>{status}</div>
          </div>
          <button type="button" onClick={onClose} data-testid="clients-report-close" className="min-h-10 shrink-0 rounded-xl border border-gold-300/50 px-4 text-sm font-semibold">{L.close}</button>
        </div>
        {!serverOk && phase !== "collect" && <p className="text-xs font-semibold text-amber-200" data-testid="clients-report-localonly">{L.localOnly}</p>}
        {phase === "done" && pdf && (
          <div className="flex flex-wrap gap-2">
            {canShare && <button type="button" data-testid="clients-report-share" onClick={() => void share()} className="min-h-11 flex-1 rounded-xl bg-gold-300 px-4 text-sm font-bold text-crimson-950">{L.share}</button>}
            <button type="button" data-testid="clients-report-download" onClick={() => downloadBlob(pdf.blob, pdf.name)} className={`min-h-11 flex-1 rounded-xl px-4 text-sm font-bold ${canShare ? "border border-gold-300/60 text-gold-100" : "bg-gold-300 text-crimson-950"}`}>{L.download}</button>
            {pdf.url && <a data-testid="clients-report-open" href={pdf.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-gold-300/60 px-4 text-sm font-bold text-gold-100">{L.open}</a>}
            <button type="button" onClick={() => window.print()} className="min-h-11 rounded-xl border border-gold-300/60 px-4 text-sm font-bold text-gold-100">{L.print}</button>
          </div>
        )}
        {phase === "error" && <button type="button" data-testid="clients-report-retry" onClick={() => { setPdf(null); setPageCount(0); setData(null); setAttempt((n) => n + 1); }} className="min-h-11 w-full rounded-xl bg-gold-300 px-4 text-sm font-bold text-crimson-950">{L.retry}</button>}
        {shareMsg && <p className="text-xs text-gold-300">{shareMsg}</p>}
      </div>
      <div className="no-print mx-auto overflow-hidden py-3" style={{ width: PAGE_W * scale }}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: "top left", width: PAGE_W, height: pageCount ? (sheetPx / scale + 12) * pageCount : undefined }}>
          <div ref={sheetsRef} className="print-root" style={{ width: PAGE_W }}>
            {data && <Sheets data={data} lang={lang} onReady={onReady} />}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** The button (shown on the three team pages) plus its modal. */
export function ClientsReportButton() {
  const { lang } = useI18n();
  const reportLang: ReportLang = lang === "ar" ? "ar" : "en"; // Turkish falls back to English
  const [open, setOpen] = useState(false);
  const L = TEXT[reportLang];
  return (
    <>
      <button
        type="button"
        data-testid="all-clients-report-btn"
        onClick={() => setOpen(true)}
        className="flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl border-2 border-gold-300 bg-white px-4 py-3 text-base font-bold text-crimson-800 shadow-lg"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-6 w-6 fill-current"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm4 18H6V4h7v5h5v11zM8 13h8v1.6H8V13zm0 3h8v1.6H8V16zm0-6h4v1.6H8V10z" /></svg>
        <span>{L.btn}</span>
      </button>
      <p className="text-xs text-gold-100/80">{L.btnHint}</p>
      {open && <ClientsReportModal lang={reportLang} onClose={() => setOpen(false)} />}
    </>
  );
}
