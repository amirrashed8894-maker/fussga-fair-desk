import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { BarcodeScanner } from "../components/BarcodeScanner";
import { parseBarcodePayload } from "../lib/parseBarcode";
import { readProfile, type ProfileId } from "../lib/profile";
import { DeepCheckButton } from "../components/DeepCheckButton";
import { resolveFair } from "../lib/fairs";
import type { RiskColor } from "../lib/types";
import { OrderEditor, withSnapshots } from "../components/OrderEditor";
import { Button, Field, SelectInput, TextArea, TextInput } from "../components/ui";
import { db, uid } from "../lib/db";
import { useI18n } from "../lib/i18n";
import { compressImage } from "../lib/images";
import { previewUrl, revokePreviewUrl, toBlob, toDataUrl, type StoredBinary } from "../lib/binary";
import { recognizeCard } from "../lib/ocr";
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
  const { lang } = useI18n();


  function onBarcode(raw: string) {
    setScannerOpen(false);
    const fields = parseBarcodePayload(raw);
    const hasFields = Object.values(fields).some((value) => (value ?? "").trim());
    setDraft((current) => ({ ...overlayDraft(current, fields as ParsedCard, "empty"), barcode: raw }));
    setBarcodeNote(hasFields ? t.barcodeApplied : t.barcodeStored);
  }
  const { t } = useI18n();
  const existing = useLiveQuery(() => (clientId ? db.clients.get(clientId) : undefined), [clientId]);
  const existingOrders = useLiveQuery(() => (clientId ? db.orders.where("clientId").equals(clientId).toArray() : []), [clientId]);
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
  const [error, setError] = useState("");
  const [parsed, setParsed] = useState<ParsedCard | null>(null);
  const [cameraFor, setCameraFor] = useState<"front" | "back" | null>(null);
  const loaded = useRef(false);

  useEffect(() => {
    if (!clientId || loaded.current || !existing || !existingOrders) return;
    loaded.current = true;
    setDraft(toDraft(existing));
    setFront(existing.cardFront);
    setBack(existing.cardBack);
    setLines(existingOrders);
    setReady(true);
  }, [clientId, existing, existingOrders]);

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
    const image = await compressImage(file);
    if (which === "front") setFront(image);
    else setBack(image);
    if (which === "front") await runOcr(image);
  }

  async function runOcr(source: StoredBinary) {
    const image = toBlob(source);
    if (!image) return;
    setStatus(t.reading);
    setError("");
    try {
      const text = await recognizeCard(image, (update) => {
        const pct = Math.round((update.progress || 0) * 100);
        setStatus(`${t.reading} ${pct ? `${pct}%` : update.status}`);
      });
      const next = parseCardText(text);
      setParsed(next);
      setDraft((current) => ({ ...overlayDraft(current, next, "empty"), ocrText: text }));
      setStatus("");
    } catch (reason) {
      console.error(reason);
      setStatus("");
      setError(t.ocrFailed);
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

  async function save() {
    if (!draft.fullName.trim() && !draft.company.trim()) {
      setError(t.needName);
      return;
    }
    if (saving) return;
    setSaving(true);
    setError("");
    const now = Date.now();
    const id = clientId ?? uid();
    // iOS Safari cannot store Blobs in IndexedDB: persist card images as data: URL strings.
    const [frontStored, backStored] = await Promise.all([toDataUrl(front), toDataUrl(back)]);
    const client: Client = {
      ...draft,
      id,
      fairId,
      cardFront: frontStored,
      cardBack: backStored,
      createdBy: existing?.createdBy ?? (clientId ? undefined : creator),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    const stored = withSnapshots(lines.map((line) => ({ ...line, clientId: id, fairId })), products ?? []);
    try {
      await db.transaction("rw", db.clients, db.orders, async () => {
        await db.clients.put(client);
        await db.orders.where("clientId").equals(id).delete();
        if (stored.length) await db.orders.bulkAdd(stored);
      });
    } catch (reason) {
      console.error(reason);
      // Last resort: save the client without the card images rather than lose the client's data.
      try {
        await db.transaction("rw", db.clients, db.orders, async () => {
          await db.clients.put({ ...client, cardFront: null, cardBack: null });
          await db.orders.where("clientId").equals(id).delete();
          if (stored.length) await db.orders.bulkAdd(stored);
        });
      } catch (second) {
        console.error(second);
        setError(t.saveFailed);
        setSaving(false);
        return;
      }
    }
    setSaving(false);
    navigate(`/fair/${fairId}/client/${id}`);
  }

  if (!ready) return <p>{t.loading}</p>;

  return (
    <form className="space-y-5 pb-24" onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <h1 className="font-serif text-4xl text-crimson-800">{clientId ? t.editClient : t.newClient}</h1>
      <section className="space-y-3 rounded-3xl bg-white p-4">
        <h2 className="font-serif text-2xl text-crimson-800">{t.businessCard}</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <CardSlot label={t.front} url={frontUrl} onFile={(file) => void onFile("front", file)} onCamera={() => setCameraFor("front")} cameraLabel={t.camera} uploadLabel={t.upload} empty={t.noCard} />
          <CardSlot label={t.cardBack} url={backUrl} onFile={(file) => void onFile("back", file)} onCamera={() => setCameraFor("back")} cameraLabel={t.camera} uploadLabel={t.upload} empty={t.optional} />
        </div>
        {front && <Button type="button" variant="ghost" onClick={() => void runOcr(front)}>{t.readCard}</Button>}
        {status && <p className="text-sm font-semibold text-crimson-800">{status}</p>}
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
          <Button type="button" variant="gold" onClick={() => setScannerOpen(true)}>{t.scanBarcode}</Button>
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

      <section className="space-y-3 rounded-3xl bg-white p-4">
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
      </section>

      <section className="grid gap-3 rounded-3xl bg-white p-4 sm:grid-cols-2">
        <Field label={t.fullName}><TextInput value={draft.fullName} onChange={(event) => setDraft({ ...draft, fullName: event.target.value })} /></Field>
        <Field label={t.jobTitle}><TextInput value={draft.jobTitle} onChange={(event) => setDraft({ ...draft, jobTitle: event.target.value })} /></Field>
        <Field label={t.company}><TextInput value={draft.company} onChange={(event) => setDraft({ ...draft, company: event.target.value })} /></Field>
        <Field label={t.clientType}>
          <SelectInput value={draft.clientType} onChange={(event) => setDraft({ ...draft, clientType: event.target.value as ClientType })}>
            <option value="">{t.select}</option>
            <option value="importer">{t.importer}</option>
            <option value="wholesaler">{t.wholesaler}</option>
            <option value="retail">{t.retail}</option>
            <option value="distributor">{t.distributor}</option>
          </SelectInput>
        </Field>
        <Field label={t.country}><TextInput value={draft.country} onChange={(event) => setDraft({ ...draft, country: event.target.value })} /></Field>
        <Field label={t.city}><TextInput value={draft.city} onChange={(event) => setDraft({ ...draft, city: event.target.value })} /></Field>
        <Field label={t.phone}><TextInput value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} /></Field>
        <Field label={t.mobile}><TextInput value={draft.mobile} onChange={(event) => setDraft({ ...draft, mobile: event.target.value })} /></Field>
        <Field label={t.whatsapp}><TextInput value={draft.whatsapp} onChange={(event) => setDraft({ ...draft, whatsapp: event.target.value })} /></Field>
        <Field label={t.emails}><TextInput value={draft.emails} onChange={(event) => setDraft({ ...draft, emails: event.target.value })} /></Field>
        <Field label={t.website}><TextInput value={draft.website} onChange={(event) => setDraft({ ...draft, website: event.target.value })} /></Field>
        <Field label={t.social}><TextInput value={draft.social} onChange={(event) => setDraft({ ...draft, social: event.target.value })} /></Field>
        <div className="sm:col-span-2"><Field label={t.address}><TextInput value={draft.address} onChange={(event) => setDraft({ ...draft, address: event.target.value })} /></Field></div>
        <Field label={t.interest}>
          <SelectInput value={draft.interest} onChange={(event) => setDraft({ ...draft, interest: event.target.value as Interest })}>
            <option value="">{t.select}</option>
            <option value="high">{t.hot}</option>
            <option value="medium">{t.warm}</option>
            <option value="low">{t.cold}</option>
          </SelectInput>
        </Field>
        <Field label={t.followUp}><TextInput type="date" value={draft.followUpDate} onChange={(event) => setDraft({ ...draft, followUpDate: event.target.value })} /></Field>
        <div className="sm:col-span-2"><Field label={t.notes}><TextArea value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} /></Field></div>
      </section>

      <OrderEditor products={products ?? []} lines={lines} onChange={setLines} fairId={fairId} clientId={clientId ?? "draft"} />

      <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+4.25rem)] z-20 lg:bottom-0 lg:right-72 border-t border-gold-400/40 bg-cream/95 px-4 py-3 backdrop-blur">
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
          notFound={t.barcodeNotFound}
          scanning={t.barcodeScanning}
          onClose={() => setScannerOpen(false)}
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
        <Button type="button" variant="ghost" className="flex-1" onClick={onCamera}>{cameraLabel}</Button>
        <label className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl border border-crimson-900/15 bg-white px-3 text-sm font-semibold">
          {uploadLabel}
          <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => onFile(event.target.files?.[0] ?? null)} />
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
