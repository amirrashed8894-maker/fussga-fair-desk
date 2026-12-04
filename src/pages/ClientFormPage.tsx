import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { BarcodeScanner, decodeBarcodeFromBlob } from "../components/BarcodeScanner";
import { startRearCamera, stopStream, type CameraStart } from "../lib/camera";
import { parseBarcodePayload } from "../lib/parseBarcode";
import { readProfile, type ProfileId } from "../lib/profile";
import { DeepCheckButton } from "../components/DeepCheckButton";
import { resolveFair } from "../lib/fairs";
import type { RiskColor } from "../lib/types";
import { OrderEditor, withSnapshots } from "../components/OrderEditor";
import { ChipInput } from "../components/ChipInput";
import { ComboBox, type ComboOption } from "../components/ComboBox";
import { countryFromPhone, countryName, findCountryEntry, flagEmoji, loadCountryPorts, loadPorts, portLabel, portSearchText, sortedCountries, type PortEntry } from "../lib/geo";
import { Button, Field, SelectInput, TextArea, TextInput } from "../components/ui";
import { db, uid } from "../lib/db";
import { usePendingSaves } from "../lib/pendingView";
import { useBootTimeout } from "../lib/useBootTimeout";
import { useI18n } from "../lib/i18n";
import { compressForStorage, compressImage } from "../lib/images";
import { isFallbackStore } from "../lib/lsStore";
import { saveClientRecord } from "../lib/saveStore";
import { clearFormDraft, formDraftKey, readFormDraft, writeFormDraft } from "../lib/formDraft";
import { previewUrl, revokePreviewUrl, toBlob, toDataUrl, type StoredBinary } from "../lib/binary";
import { OcrServerBusyError, OcrTimeoutError, recognizeCard, warmUpOcr } from "../lib/ocr";
import { ocrLog } from "../lib/ocrDebug";
import { parseCardText, type ParsedCard } from "../lib/parseCard";
import type { Client, ClientType, Interest, OrderLine, Product } from "../lib/types";
import { mergeProducts } from "../lib/products";

type Draft = Omit<Client, "id" | "fairId" | "createdAt" | "updatedAt" | "cardFront" | "cardBack">;

const emptyDraft = (): Draft => ({
  fullName: "",
  jobTitle: "",
  company: "",
  country: "",
  city: "",
  phone: "",
  mobile: "",
  whatsapp: "",
  emails: "",
  website: "",
  address: "",
  social: "",
  barcode: "",
  clientType: "",
  interest: "",
  notes: "",
  followUpDate: "",
  ocrText: "",
});

function overlayDraft(current: Draft, parsed: ParsedCard, mode: "empty" | "replace"): Draft {
  const next = { ...current };
  (Object.keys(parsed) as (keyof ParsedCard)[]).forEach((key) => {
    const value = parsed[key].trim();
    if (!value) return;
    if (mode === "replace" || !next[key].trim()) next[key] = value;
  });
  return next;
}

function toDraft(client: Client): Draft {
  const { id: _id, fairId: _fair, createdAt: _c, updatedAt: _u, cardFront: _f, cardBack: _b, ...draft } = client;
  return draft;
}

export function ClientFormPage() {
  const { fairId = "", clientId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const byParam = searchParams.get("by");
  const creator: ProfileId | undefined = byParam === "levent" || byParam === "rana" || byParam === "amir" ? byParam : readProfile() ?? undefined;
  const [barcodeNote, setBarcodeNote] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const cameraRequest = useRef<Promise<CameraStart> | null>(null);
  function openScanner() {
    // Start the camera request inside the tap gesture (required by iOS Safari).
    cameraRequest.current = startRearCamera();
    setScannerOpen(true);
  }
  function closeScanner() {
    const pending = cameraRequest.current;
    cameraRequest.current = null;
    void pending?.then((result) => stopStream(result.stream));
    setScannerOpen(false);
  }
  const { lang } = useI18n();


  async function onBarcodePhoto(file: File | null) {
    if (!file) return;
    const text = await decodeBarcodeFromBlob(file);
    if (text) onBarcode(text);
    else setBarcodeNote(t.barcodeNotFound);
  }

  function onBarcode(raw: string) {
    closeScanner();
    const fields = parseBarcodePayload(raw);
    const hasFields = Object.values(fields).some((value) => (value ?? "").trim());
    setDraft((current) => ({ ...overlayDraft(current, fields as ParsedCard, "empty"), barcode: raw }));
    setBarcodeNote(hasFields ? t.barcodeApplied : t.barcodeStored);
  }
  const { t } = useI18n();
  const dbExisting = useLiveQuery(() => (clientId ? db.clients.get(clientId).catch(() => undefined) : undefined), [clientId]);
  const dbExistingOrders = useLiveQuery(() => (clientId ? db.orders.where("clientId").equals(clientId).toArray().catch(() => [] as OrderLine[]) : []), [clientId]);
  // Build 18: clients saved only in the localStorage pending queue (Lockdown) can still be edited.
  const pendingSaves = usePendingSaves();
  const pendingEntry = clientId ? pendingSaves.find((p) => p.client.id === clientId) : undefined;
  const existing = dbExisting ?? pendingEntry?.client;
  const bootTimedOut = useBootTimeout();
  const existingOrders = dbExistingOrders ?? (pendingEntry ? pendingEntry.orders : !clientId || bootTimedOut ? [] : undefined);
  const storedProducts = useLiveQuery(() => db.products.toArray().catch(() => [] as Product[]), []);
  const products = useMemo(() => mergeProducts(storedProducts), [storedProducts]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [front, setFront] = useState<StoredBinary>(null);
  const [back, setBack] = useState<StoredBinary>(null);
  const [saving, setSaving] = useState(false);
  const [frontUrl, setFrontUrl] = useState<string | null>(null);
  const [backUrl, setBackUrl] = useState<string | null>(null);
  const [lines, setLines] = useState<OrderLine[]>([]);
  const [ready, setReady] = useState(!clientId);
  const [status, setStatus] = useState("");
  const [ocrProblem, setOcrProblem] = useState("");
  const [ocrPct, setOcrPct] = useState(0);
  const [error, setError] = useState("");
  const [parsed, setParsed] = useState<ParsedCard | null>(null);
  const [cameraFor, setCameraFor] = useState<"front" | "back" | null>(null);
  const loaded = useRef(false);
  const [notice, setNotice] = useState("");
  const [draftRestored, setDraftRestored] = useState(false);
  // Stable id for a new client so autosave/pending retries never create duplicates.
  const draftIdRef = useRef<string>("");
  if (!draftIdRef.current) draftIdRef.current = uid();
  const draftKey = formDraftKey(fairId, clientId, byParam);
  const draftReady = useRef(false);
  const draftSaved = useRef(false);

  // Country / destination-port dropdowns (ISO countries; UN/LOCODE seaports filtered by country).
  const geoLang = lang === "ar" ? "ar" : lang === "tr" ? "tr" : "en";
  const countryEntry = findCountryEntry(draft.country);
  const countryOptions = useMemo<ComboOption[]>(
    () => sortedCountries(geoLang).map((c) => ({ key: c.c, label: countryName(c, geoLang), prefix: flagEmoji(c.c), hint: c.dial ? `+${c.dial}` : undefined, search: `${c.en} ${c.ar} ${c.tr} ${c.c}` })),
    [geoLang],
  );
  // Port list filter: "" = client's country, "*" = all countries, or a specific ISO-2 country.
  const [portCountry, setPortCountry] = useState("");
  const portScope = portCountry === "*" ? "*" : portCountry || countryEntry?.c || "*";
  const [portData, setPortData] = useState<{ scope: string; byCountry: Record<string, PortEntry[]> } | null>(null);
  const [portsLoading, setPortsLoading] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setPortsLoading(true);
    const load = portScope === "*"
      ? loadPorts()
      : loadCountryPorts(portScope).then((list) => ({ [portScope]: list }));
    void load.then((byCountry) => {
      if (cancelled) return;
      setPortData({ scope: portScope, byCountry });
      setPortsLoading(false);
    });
    return () => { cancelled = true; };
  }, [portScope]);
  const portOptions = useMemo<ComboOption[]>(() => {
    if (!portData || portData.scope !== portScope) return [];
    const all = portScope === "*";
    const out: ComboOption[] = [];
    for (const [cc, list] of Object.entries(portData.byCountry)) {
      for (const entry of list) {
        out.push({
          key: `${cc}${entry[0]}`,
          label: portLabel(entry, geoLang),
          hint: `${cc}${entry[0]}`,
          prefix: all ? flagEmoji(cc) : undefined,
          search: portSearchText(entry, cc),
        });
      }
    }
    return out;
  }, [portData, portScope, geoLang]);

  // Auto-pick the country from an international phone code while the country is still empty.
  useEffect(() => {
    if (draft.country.trim()) return;
    const hit = countryFromPhone(draft.mobile) ?? countryFromPhone(draft.phone) ?? countryFromPhone(draft.whatsapp);
    if (hit) setDraft((current) => (current.country.trim() ? current : { ...current, country: countryName(hit, geoLang) }));
  }, [draft.mobile, draft.phone, draft.whatsapp, draft.country, geoLang]);

  useEffect(() => {
    if (!clientId || loaded.current || !existing || !existingOrders) return;
    loaded.current = true;
    setDraft(toDraft(existing));
    setFront(existing.cardFront);
    setBack(existing.cardBack);
    setLines(existingOrders);
    // Unsaved edits from before a reload / app update win over the stored copy if they are newer.
    const saved = readFormDraft(draftKey);
    if (saved && saved.savedAt > (existing.updatedAt ?? 0)) {
      const { __newId: _n, ...savedDraft } = saved.draft as Partial<Draft> & { __newId?: string };
      setDraft({ ...toDraft(existing), ...savedDraft });
      setLines(saved.lines ?? existingOrders);
      if (saved.front) setFront(saved.front);
      if (saved.back) setBack(saved.back);
      setDraftRestored(true);
    }
    draftReady.current = true;
    setReady(true);
  }, [clientId, existing, existingOrders]);

  // Build 18: never stay on "جارٍ فتح فوسجا…" if the database does not answer within 6 s.
  useEffect(() => {
    if (bootTimedOut) setReady(true);
  }, [bootTimedOut]);

  // New client: restore an autosaved draft (e.g. after the app updated itself and reloaded).
  useEffect(() => {
    if (clientId || draftReady.current) return;
    draftReady.current = true;
    const saved = readFormDraft(draftKey);
    if (!saved) return;
    const { __newId, ...savedDraft } = saved.draft as Partial<Draft> & { __newId?: string };
    if (typeof __newId === "string" && __newId) draftIdRef.current = __newId;
    setDraft((current) => ({ ...current, ...savedDraft }));
    if (saved.lines?.length) setLines(saved.lines);
    if (saved.front) setFront(saved.front);
    if (saved.back) setBack(saved.back);
    setDraftRestored(true);
  }, [clientId, draftKey]);

  const latestForm = useRef({ draft, lines, front, back });
  latestForm.current = { draft, lines, front, back };
  useEffect(() => {
    const persistNow = () => {
      if (draftSaved.current) return;
      const { draft: d, lines: l, front: f, back: b } = latestForm.current;
      const empty = !l.length && !f && !b && !Object.values(d).some((v) => typeof v === "string" && v.trim());
      if (empty) return;
      // Photos: synchronous only if already a data URL; otherwise keep the photo the debounced autosave stored.
      const prev = readFormDraft(draftKey);
      writeFormDraft(draftKey, {
        draft: { ...d, __newId: draftIdRef.current } as Record<string, unknown>,
        lines: l,
        front: typeof f === "string" && f.startsWith("data:") ? f : f ? prev?.front ?? null : null,
        back: typeof b === "string" && b.startsWith("data:") ? b : b ? prev?.back ?? null : null,
        savedAt: Date.now(),
      });
    };
    window.addEventListener("pagehide", persistNow);
    document.addEventListener("visibilitychange", persistNow);
    return () => {
      window.removeEventListener("pagehide", persistNow);
      document.removeEventListener("visibilitychange", persistNow);
    };
  }, [draftKey]);

  // Autosave the form to localStorage on every change (photos as compressed JPEG data URLs).
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!draftReady.current && clientId) return;
    if (!clientId && !draftReady.current) return;
    const empty = !draft.fullName.trim() && !draft.company.trim() && !lines.length && !front && !back
      && !Object.values(draft).some((v) => typeof v === "string" && v.trim());
    if (empty || draftSaved.current) return;
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => {
      if (draftSaved.current) return;
      void (async () => {
        const [f, b] = await Promise.all([compressForStorage(front).catch(() => null), compressForStorage(back).catch(() => null)]);
        writeFormDraft(draftKey, { draft: { ...draft, __newId: draftIdRef.current } as Record<string, unknown>, lines, front: f, back: b, savedAt: Date.now() });
      })();
    }, 400);
    return () => { if (draftTimer.current) clearTimeout(draftTimer.current); };
  }, [draft, lines, front, back, draftKey, clientId]);

  useEffect(() => {
    const url = previewUrl(front);
    setFrontUrl(url);
    return () => revokePreviewUrl(url);
  }, [front]);
  useEffect(() => {
    const url = previewUrl(back);
    setBackUrl(url);
    return () => revokePreviewUrl(url);
  }, [back]);

  async function onFile(which: "front" | "back", file: File | null) {
    if (!file) return;
    setError("");
    let image: Blob;
    try {
      image = await compressImage(file, 1200, 0.7);
    } catch {
      image = file; // e.g. a format the canvas path can't decode: keep the original
    }
    if (which === "front") setFront(image);
    else setBack(image);
    if (which === "front") await runOcr(image);
  }

  const ocrRun = useRef(0);
  const ocrWatchdog = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { warmUpOcr(); }, []);

  async function runOcr(source: StoredBinary) {
    const image = toBlob(source);
    if (!image) return;
    const run = ++ocrRun.current;
    setOcrProblem("");
    setStatus(`${t.reading} ${t.ocrStepStarting} · 0%`);
    setOcrPct(0);
    ocrLog(`--- read card requested (lang ${lang})`);
    setError("");
    // UI watchdog: whatever happens inside the OCR pipeline, the status can never stay stuck.
    if (ocrWatchdog.current) clearTimeout(ocrWatchdog.current);
    ocrWatchdog.current = setTimeout(() => {
      if (run !== ocrRun.current) return;
      ocrRun.current++;
      ocrLog("UI watchdog: no result after 50s, showing retry / manual buttons");
      setStatus("");
      setOcrProblem(t.ocrTimeout);
    }, 50000);
    try {
      const text = await recognizeCard(image, (update) => {
        if (run !== ocrRun.current) return;
        // Map engine stages onto one overall percentage that only moves forward.
        const p = Math.max(0, Math.min(1, update.progress || 0));
        const st = update.status;
        let pct = 0;
        let step = "";
        if (/^starting/.test(st)) { pct = 2; step = t.ocrStepStarting; }
        else if (/server ocr/.test(st)) { pct = 45; step = t.ocrStepServer; }
        else if (/loading tesseract core/.test(st)) { pct = p * 10; step = t.ocrStepEngine; }
        else if (/initializing tesseract/.test(st)) { pct = 10 + p * 10; step = t.ocrStepEngine; }
        else if (/loading language/.test(st)) { pct = 20 + p * 15; step = t.ocrStepLanguages; }
        else if (/initializing api/.test(st)) { pct = 35 + p * 5; step = t.ocrStepLanguages; }
        else if (/recognizing/.test(st)) { pct = 40 + p * 58; step = t.ocrStepReading; }
        else if (/preparing/.test(st)) { pct = 4; step = t.ocrStepPreparing; }
        const rounded = Math.round(pct);
        setOcrPct((current) => Math.max(current, rounded));
        setStatus(`${t.reading} ${step ? `${step} · ` : ""}${rounded}%`);
      });
      if (run !== ocrRun.current) return;
      if (ocrWatchdog.current) clearTimeout(ocrWatchdog.current);
      const next = parseCardText(text);
      setParsed(next);
      setDraft((current) => ({ ...overlayDraft(current, next, "empty"), ocrText: text }));
      setStatus("");
      if (!text.trim()) setOcrProblem(t.ocrFailed);
    } catch (reason) {
      if (run !== ocrRun.current) return;
      if (ocrWatchdog.current) clearTimeout(ocrWatchdog.current);
      if (!(reason instanceof OcrTimeoutError) && !(reason instanceof OcrServerBusyError)) console.warn("[ocr]", reason);
      setStatus("");
      setOcrProblem(reason instanceof OcrServerBusyError ? t.ocrServerBusy : reason instanceof OcrTimeoutError ? t.ocrTimeout : t.ocrFailed);
    }
  }

  function apply(mode: "empty" | "replace") {
    if (!parsed) return;
    setDraft((current) => overlayDraft(current, parsed, mode));
  }

  const storedFair = useLiveQuery(() => db.fairs.get(fairId), [fairId]);
  const formFair = resolveFair(storedFair, fairId);
  const enteredById = existing?.createdBy ?? creator;
  const deepSummary = {
    ...draft,
    fair: formFair ? (lang === "ar" ? formFair.nameAr || formFair.nameEn : formFair.nameEn) : "",
    enteredBy: enteredById ? enteredById[0].toUpperCase() + enteredById.slice(1) : "",
    clientId,
  };
  const deep = draft.deepCheck ?? { color: "" as RiskColor, notes: "", sources: "", date: "" };
  const setDeep = (patch: Partial<typeof deep>) => setDraft((current) => ({ ...current, deepCheck: { ...(current.deepCheck ?? { color: "", notes: "", sources: "", date: "" }), ...patch } }));

  const [invalidIdentity, setInvalidIdentity] = useState(false);

  function focusInvalid(el: HTMLElement | null) {
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => el.focus({ preventScroll: true }), 350);
  }

  async function save() {
    if (!draft.fullName.trim() && !draft.company.trim()) {
      setError(t.needName);
      setInvalidIdentity(true);
      focusInvalid(
        document.querySelector<HTMLInputElement>('input[data-identity="company"]') ??
          document.querySelector<HTMLInputElement>('input[data-identity="name"]'),
      );
      return;
    }
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    setInvalidIdentity(false);
    const now = Date.now();
    const id = clientId ?? draftIdRef.current;
    ocrLog(`save: pressed (orders ${lines.length}, front photo ${front ? "yes" : "no"})`);
    // iOS Safari cannot store Blobs in IndexedDB: persist card images as data: URL strings, JPEG <=1200px q0.7.
    // Never let an image conversion failure block the save.
    // Lockdown/localStorage mode: smaller working copies (800px q0.6) to fit the ~5 MB browser quota.
    const [edge, quality] = isFallbackStore ? [800, 0.6] : [1200, 0.7];
    const [frontStored, backStored, frontPdf, backPdf] = await Promise.all([
      compressForStorage(front, edge, quality).catch(() => toDataUrl(front).catch(() => null)),
      compressForStorage(back, edge, quality).catch(() => toDataUrl(back).catch(() => null)),
      // Sharp copies for the PDF (JPEG 1600px q0.85); the store drops them first if space runs out.
      compressForStorage(front, 1600, 0.85).catch(() => null),
      compressForStorage(back, 1600, 0.85).catch(() => null),
    ]);
    const client: Client = {
      ...draft,
      id,
      fairId,
      cardFront: frontStored,
      cardBack: backStored,
      cardFrontPdf: frontPdf,
      cardBackPdf: backPdf,
      createdBy: existing?.createdBy ?? (clientId ? undefined : creator),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    let stored: OrderLine[] = [];
    try {
      stored = withSnapshots(lines.map((line) => ({ ...line, clientId: id, fairId })), products ?? []);
    } catch (reason) {
      ocrLog(`save: snapshot failed ${reason instanceof Error ? `${reason.name}: ${reason.message}` : String(reason)}`);
      stored = lines.filter((line) => line.productId || line.quantity || line.port || line.period).map((line) => ({ ...line, clientId: id, fairId }));
    }
    const outcome = await saveClientRecord(client, stored);
    if (!outcome.ok) {
      // Keep the autosaved draft so nothing is lost.
      setError(`${t.saveFailed} [${outcome.error}]`);
      setSaving(false);
      return;
    }
    setSaving(false);
    // Build 19: the record is in localStorage (snapshot and/or pending queue) whatever the database did,
    // so always open the client page, using the id the record was stored under.
    const storedId = outcome.id || id;
    if (outcome.where === "pending") ocrLog(`save: database unavailable, stored locally (${storedId})`);
    draftSaved.current = true;
    if (draftTimer.current) clearTimeout(draftTimer.current);
    clearFormDraft(draftKey);
    navigate(`/fair/${fairId}/client/${storedId}`, { state: { saved: true, savedClient: client, savedOrders: stored } });
  }

  if (!ready) return <p>{t.loading}</p>;

  return (
    <form noValidate className="space-y-5 pb-28" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <h1 className="font-serif text-4xl text-crimson-800">{clientId ? t.editClient : t.newClient}</h1>
      {draftRestored && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-gold-100 px-3 py-2 text-sm font-semibold text-crimson-900" data-testid="draft-restored">
          <span>{t.draftRestored}</span>
          <button
            type="button"
            className="rounded-xl border border-crimson-900/20 bg-white px-3 py-1.5 text-xs"
            onClick={() => {
              clearFormDraft(draftKey);
              setDraft(emptyDraft());
              setLines([]);
              setFront(null);
              setBack(null);
              draftIdRef.current = uid();
              setDraftRestored(false);
            }}
          >
            {t.discardDraft}
          </button>
        </div>
      )}
      <section className="space-y-3 rounded-3xl bg-white p-4">
        <h2 className="font-serif text-2xl text-crimson-800">{t.businessCard}</h2>
        <CardSlot label={t.front} url={frontUrl} onFile={(file) => void onFile("front", file)} onCamera={() => setCameraFor("front")} cameraLabel={t.camera} uploadLabel={t.upload} empty={t.noCard} />
        <details className="rounded-2xl border border-crimson-900/10 bg-white" data-testid="back-card-details" open={back ? true : undefined}>
          <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-crimson-900/70">{t.cardBackOptional}</summary>
          <div className="px-3 pb-3">
            <CardSlot label={t.cardBack} url={backUrl} onFile={(file) => void onFile("back", file)} onCamera={() => setCameraFor("back")} cameraLabel={t.camera} uploadLabel={t.upload} empty={t.optional} />
          </div>
        </details>
        {front && !status && <Button type="button" variant="ghost" onClick={() => void runOcr(front)}>{t.readCard}</Button>}
        {status && (
          <div className="rounded-2xl bg-cream p-3" data-testid="ocr-status" role="status" aria-live="polite">
            <p className="text-sm font-semibold text-crimson-800">{status}</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-crimson-900/10">
              <div className="h-full rounded-full bg-crimson-700 transition-all" style={{ width: `${ocrPct}%` }} />
            </div>
          </div>
        )}
        {ocrProblem && !status && (
          <div className="rounded-2xl border border-crimson-700/30 bg-cream p-3" data-testid="ocr-error" role="alert">
            <p className="text-sm font-semibold text-crimson-700">{ocrProblem}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {front && <Button type="button" variant="ghost" data-testid="ocr-retry" onClick={() => void runOcr(front)}>{t.ocrRetry}</Button>}
              <Button type="button" data-testid="ocr-fill-manually" onClick={() => { setOcrProblem(""); const el = document.querySelector<HTMLInputElement>('input[data-identity="company"]'); el?.scrollIntoView({ behavior: "smooth", block: "center" }); el?.focus(); }}>✍️ {t.ocrFillManually}</Button>
            </div>
          </div>
        )}
        {error && <p className="text-sm font-semibold text-crimson-700">{error}</p>}
        {draft.ocrText && (
          <details className="rounded-2xl bg-cream p-3 text-sm">
            <summary className="cursor-pointer font-semibold">{t.rawOcr}</summary>
            <pre className="mt-2 whitespace-pre-wrap font-sans text-xs leading-5">{draft.ocrText}</pre>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button type="button" variant="ghost" onClick={() => apply("empty")}>{t.applyScan}</Button>
              <Button type="button" variant="ghost" onClick={() => apply("replace")}>{t.replaceScan}</Button>
            </div>
          </details>
        )}
      </section>

      <section className="space-y-3 rounded-3xl bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-2xl text-crimson-800">{t.barcode}</h2>
          <div className="flex flex-wrap gap-2">
            {/* Primary: native camera capture, then decode the photo. */}
            <label className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-gold-300 px-4 text-sm font-semibold text-crimson-950" data-testid="barcode-native">
              {t.scanBarcode}
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => { void onBarcodePhoto(event.target.files?.[0] ?? null); event.target.value = ""; }} />
            </label>
            <Button type="button" variant="ghost" onClick={openScanner}>{t.liveScan}</Button>
          </div>
        </div>
        <TextArea
          value={draft.barcode ?? ""}
          onChange={(event) => setDraft({ ...draft, barcode: event.target.value })}
          placeholder={t.barcode}
          aria-label={t.barcode}
          dir="ltr"
          rows={2}
          className="font-mono text-xs"
        />
        {barcodeNote && <p className="text-sm font-semibold text-crimson-800">{barcodeNote}</p>}
      </section>

      <section className="grid gap-3 rounded-3xl bg-white p-4 sm:grid-cols-2">
        <h2 className="font-serif text-2xl text-crimson-800 sm:col-span-2">{lang === "ar" ? "بيانات العميل" : lang === "tr" ? "Müşteri bilgileri" : "Client details"}</h2>
<Field label={t.company}><TextInput data-identity="company" data-invalid={invalidIdentity || undefined} className={invalidIdentity ? "border-red-500 ring-2 ring-red-300" : ""} value={draft.company} onChange={(event) => { setInvalidIdentity(false); setDraft({ ...draft, company: event.target.value }); }} /></Field>
<Field label={t.fullName}><TextInput data-identity="name" data-invalid={invalidIdentity || undefined} className={invalidIdentity ? "border-red-500 ring-2 ring-red-300" : ""} value={draft.fullName} onChange={(event) => { setInvalidIdentity(false); setDraft({ ...draft, fullName: event.target.value }); }} /></Field>
<Field label={t.jobTitle}><TextInput value={draft.jobTitle} onChange={(event) => setDraft({ ...draft, jobTitle: event.target.value })} /></Field>
<Field label={t.phone}><TextInput value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} /></Field>
<Field label={t.mobile}><TextInput value={draft.mobile} onChange={(event) => setDraft({ ...draft, mobile: event.target.value })} /></Field>
<Field label={t.whatsapp}><TextInput value={draft.whatsapp} onChange={(event) => setDraft({ ...draft, whatsapp: event.target.value })} /></Field>
<Field label={t.emails}><TextInput value={draft.emails} onChange={(event) => setDraft({ ...draft, emails: event.target.value })} /></Field>
<Field label={t.website}><TextInput value={draft.website} onChange={(event) => setDraft({ ...draft, website: event.target.value })} /></Field>
<div className="sm:col-span-2"><Field label={t.address}><TextInput value={draft.address} onChange={(event) => setDraft({ ...draft, address: event.target.value })} /></Field></div>
        <div>
          <span className="mb-1 block text-xs font-semibold tracking-wide text-crimson-900/70">{t.country}</span>
          <ComboBox
            value={draft.country}
            ariaLabel={t.country}
            prefix={countryEntry ? flagEmoji(countryEntry.c) : undefined}
            options={countryOptions}
            placeholder={t.searchCountry}
            emptyText={t.noMatchFreeText}
            onChange={(value) => setDraft((current) => ({ ...current, country: value }))}
          />
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="block text-xs font-semibold tracking-wide text-crimson-900/70">{t.destinationPort}</span>
            <select
              data-testid="port-country"
              aria-label={t.portCountryFilter}
              value={portCountry}
              onChange={(event) => setPortCountry(event.target.value)}
              className="max-w-[55%] rounded-lg border border-crimson-900/15 bg-white px-2 py-1 text-xs"
            >
              <option value="">{countryEntry ? `${flagEmoji(countryEntry.c)} ${countryName(countryEntry, geoLang)}` : t.portAllCountries}</option>
              <option value="*">🌍 {t.portAllCountries}</option>
              {sortedCountries(geoLang).map((c) => <option key={c.c} value={c.c}>{flagEmoji(c.c)} {countryName(c, geoLang)}</option>)}
            </select>
          </div>
          <ComboBox
            value={draft.destinationPort ?? ""}
            ariaLabel={t.destinationPort}
            options={portOptions}
            loading={portsLoading}
            placeholder={t.searchPortAny}
            emptyText={t.noMatchFreeText}
            onChange={(value) => setDraft((current) => ({ ...current, destinationPort: value }))}
          />
        </div>
        <div className="sm:col-span-2">
          <Field label={t.suppliersEgypt}>
            <ChipInput values={draft.suppliersEgypt ?? []} onChange={(values) => setDraft({ ...draft, suppliersEgypt: values })} placeholder={t.suppliersPlaceholder} addLabel={t.add} removeLabel={t.remove} />
          </Field>
        </div>
        <div className="sm:col-span-2">
          <Field label={t.suppliersTurkey}>
            <ChipInput values={draft.suppliersTurkey ?? []} onChange={(values) => setDraft({ ...draft, suppliersTurkey: values })} placeholder={t.suppliersPlaceholder} addLabel={t.add} removeLabel={t.remove} />
          </Field>
        </div>
<div className="sm:col-span-2"><Field label={t.notes}><TextArea value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></Field></div>
<div className="sm:col-span-2"><Field label={t.clientRequirements}><TextArea data-testid="client-requirements" rows={3} value={draft.requirements ?? ""} placeholder={t.clientRequirementsHint} onChange={(event) => setDraft({ ...draft, requirements: event.target.value })} /></Field></div>
      </section>

      <OrderEditor products={products ?? []} lines={lines} onChange={setLines} fairId={fairId} clientId={clientId ?? "draft"} />

      <details className="rounded-3xl bg-white p-4" data-testid="more-details">
        <summary className="cursor-pointer font-serif text-2xl text-crimson-800">{t.moreDetails}</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
<Field label={t.clientType}>
          <SelectInput value={draft.clientType} onChange={(event) => setDraft({ ...draft, clientType: event.target.value as ClientType })}>
            <option value="">{t.select}</option>
            <option value="importer">{t.importer}</option>
            <option value="wholesaler">{t.wholesaler}</option>
            <option value="retail">{t.retail}</option>
            <option value="distributor">{t.distributor}</option>
          </SelectInput>
        </Field>
<Field label={t.city}><TextInput value={draft.city} onChange={(event) => setDraft({ ...draft, city: event.target.value })} /></Field>
<Field label={t.social}><TextInput value={draft.social} onChange={(event) => setDraft({ ...draft, social: event.target.value })} /></Field>
<Field label={t.interest}>
          <SelectInput value={draft.interest} onChange={(event) => setDraft({ ...draft, interest: event.target.value as Interest })}>
            <option value="">{t.select}</option>
            <option value="high">{t.hot}</option>
            <option value="medium">{t.warm}</option>
            <option value="low">{t.cold}</option>
          </SelectInput>
        </Field>
<Field label={t.followUp}><TextInput type="date" value={draft.followUpDate} onChange={(event) => setDraft({ ...draft, followUpDate: event.target.value })} /></Field>
        </div>
        <div className="mt-4 space-y-3 border-t border-crimson-900/10 pt-4">
          <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-2xl text-crimson-800">{t.deepCheckResult}</h2>
          <DeepCheckButton summary={deepSummary} card={front} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t.deepCheckColor}>
            <SelectInput value={deep.color} onChange={(event) => setDeep({ color: event.target.value as RiskColor })}>
              <option value="">{t.riskNone}</option>
              <option value="green">{t.riskGreen}</option>
              <option value="yellow">{t.riskYellow}</option>
              <option value="red">{t.riskRed}</option>
            </SelectInput>
          </Field>
          <Field label={t.deepCheckDate}><TextInput type="date" value={deep.date} onChange={(event) => setDeep({ date: event.target.value })} /></Field>
          <Field label={t.deepCheckSources}><TextInput value={deep.sources} onChange={(event) => setDeep({ sources: event.target.value })} /></Field>
          <Field label={t.deepCheckNotes}><TextInput value={deep.notes} onChange={(event) => setDeep({ notes: event.target.value })} /></Field>
        </div>
                </div>
        </div>
      </details>


      {/* Sits above the mobile bottom tab bar AND its raised centre "+" button (which sticks out ~1.5rem). */}
      <div className="fixed inset-x-0 bottom-0 z-40 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] lg:right-72 border-t border-gold-400/40 bg-cream/95 px-4 py-3 backdrop-blur" data-testid="save-bar">
        {error && <p role="alert" className="mx-auto mb-2 max-w-3xl rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
        {notice && <p role="status" data-testid="save-notice" className="mx-auto mb-2 max-w-3xl rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">{notice}</p>}
        <div className="mx-auto flex max-w-3xl gap-2">
          <Button type="submit" className="flex-1">{t.saveClient}</Button>
          <Button type="button" variant="ghost" onClick={() => navigate(-1)}>{t.cancel}</Button>
        </div>
      </div>

      {cameraFor && (
        <CameraModal
          title={cameraFor === "front" ? t.front : t.cardBack}
          useLabel={t.capture}
          closeLabel={t.close}
          failed={t.cameraFailed}
          onClose={() => setCameraFor(null)}
          onShot={(blob) => {
            const which = cameraFor;
            setCameraFor(null);
            if (which === "front") {
              setFront(blob);
              void runOcr(blob);
            } else setBack(blob);
          }}
        />
      )}
      {scannerOpen && (
        <BarcodeScanner
          title={t.scanBarcode}
          closeLabel={t.close}
          photoLabel={t.barcodePhoto}
          failed={t.cameraFailed}
          denied={t.cameraDenied}
          notFound={t.barcodeNotFound}
          scanning={t.barcodeScanning}
          cameraRequest={cameraRequest.current}
          onClose={closeScanner}
          onResult={onBarcode}
        />
      )}
    </form>
  );
}

function CardSlot({
  label, url, onFile, onCamera, cameraLabel, uploadLabel, empty,
}: {
  label: string;
  url: string | null;
  onFile: (file: File | null) => void;
  onCamera: () => void;
  cameraLabel: string;
  uploadLabel: string;
  empty: string;
}) {
  return (
    <div className="rounded-2xl bg-cream p-3">
      <p className="mb-2 text-xs font-semibold text-crimson-900/70">{label}</p>
      <div className="mb-2 flex h-36 items-center justify-center overflow-hidden rounded-xl bg-white">
        {url ? <img src={url} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-sm text-crimson-900/40">{empty}</span>}
      </div>
      <div className="flex gap-2">
        {/* Native camera capture: opens the iOS camera directly and reliably (live preview modal is unreliable on iOS Chrome). */}
        <label className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl bg-crimson-800 px-3 text-sm font-semibold text-gold-100" data-testid="card-camera-native">
          {cameraLabel}
          <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => { onFile(event.target.files?.[0] ?? null); event.target.value = ""; }} />
        </label>
        <label className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl border border-crimson-900/15 bg-white px-3 text-sm font-semibold">
          {uploadLabel}
          <input type="file" accept="image/*" className="hidden" onChange={(event) => onFile(event.target.files?.[0] ?? null)} />
        </label>
      </div>
    </div>
  );
}

function CameraModal({
  title, useLabel, closeLabel, failed, onClose, onShot,
}: {
  title: string;
  useLabel: string;
  closeLabel: string;
  failed: string;
  onClose: () => void;
  onShot: (blob: Blob) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((next) => {
        if (cancelled) {
          next.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = next;
        if (videoRef.current) videoRef.current.srcObject = next;
      })
      .catch(() => setError(failed));
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [failed]);

  async function shoot() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext("2d")?.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    if (!blob) return;
    onShot(await compressImage(blob));
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black">
      <div className="flex items-center justify-between px-4 py-3 text-gold-100">
        <span className="font-semibold">{title}</span>
        <button type="button" onClick={onClose} className="rounded-full border border-white/30 px-3 py-1">{closeLabel}</button>
      </div>
      {error ? <p className="px-4 text-gold-200">{error}</p> : <video ref={videoRef} autoPlay playsInline className="min-h-0 flex-1 object-contain" />}
      {!error && <button type="button" onClick={() => void shoot()} className="m-4 min-h-12 rounded-2xl bg-gold-300 font-semibold text-crimson-950">{useLabel}</button>}
    </div>
  );
}
