import { describeError, removePendingClient, storageKeySummary } from "../lib/saveStore";
import { markClientDeleted, removeFromFallbackSnapshot } from "../lib/lsStore";
import { ocrLog } from "../lib/ocrDebug";
import { mergePendingClients, usePendingSaves } from "../lib/pendingView";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ReportModal } from "../components/ReportModal";
import { Badge, Button, EmptyState } from "../components/ui";
import { buildReportModel } from "../lib/buildReport";
import { db } from "../lib/db";
import { useBootTimeout } from "../lib/useBootTimeout";
import { resolveFair } from "../lib/fairs";
import { mmRangeText } from "../lib/sizeText";
import { previewUrl, revokePreviewUrl } from "../lib/binary";
import { useI18n } from "../lib/i18n";
import { triText } from "../lib/localeText";
import type { ReportModel } from "../lib/report";
import type { Client, Fair, OrderLine, ReportVariant } from "../lib/types";
import { RiskBadge } from "../components/RiskBadge";
import { DeepCheckButton } from "../components/DeepCheckButton";
import { VerificationPanel } from "../components/VerificationPanel";
import { CloudBadge } from "../components/CloudBadge";
import { WelcomeSender } from "../components/WelcomeSender";

const sameId = (a: unknown, b: unknown) => a !== undefined && a !== null && b !== undefined && b !== null && String(a) === String(b);

export function ClientPage() {
  const params = useParams();
  const fairId = params.fairId ?? "";
  let clientId = params.clientId ?? "";
  try { clientId = decodeURIComponent(clientId); } catch { /* keep raw */ }
  const navigate = useNavigate();
  const { t, lang } = useI18n();
  const storedFair = useLiveQuery(() => db.fairs.get(fairId).catch(() => undefined), [fairId]);
  const resolvedFair = resolveFair(storedFair, fairId);
  // Build 19: an unknown fair id must not hide a saved client.
  const fair: Fair | undefined = resolvedFair ?? (clientId ? { id: fairId, nameEn: fairId, nameAr: fairId, createdAt: 0 } as Fair : undefined);
  const storedClient = useLiveQuery(() => db.clients.get(clientId).catch(() => undefined), [clientId]);
  const storedOrders = useLiveQuery(() => db.orders.where("clientId").equals(clientId).toArray().catch(() => [] as OrderLine[]), [clientId]);
  const pendingSaves = usePendingSaves();
  const location = useLocation();
  const navState = location.state as { saved?: boolean; savedClient?: Client; savedOrders?: OrderLine[] } | null;
  const stateClient = navState?.savedClient && sameId(navState.savedClient.id, clientId) ? navState.savedClient : undefined;
  // Build 19: look in every local source (DB / in-memory fallback, pending queue, fallback snapshot,
  // and the record handed over by the save navigation), comparing ids as strings.
  const found = mergePendingClients(storedClient ? [storedClient] : [], pendingSaves).find((c) => sameId(c.id, clientId));
  // Build 20: the shared cloud copy (other team members' clients, or photos this device does not have).
  const [cloudHit, setCloudHit] = useState<{ client: Client | null; orders: OrderLine[]; done: boolean }>({ client: null, orders: [], done: false });
  const needCloud = !found || !found.cardFront;
  useEffect(() => {
    if (!clientId || !needCloud) return;
    let alive = true;
    void import("../lib/cloud").then((m) => m.fetchCloudClient(clientId)).then((r) => {
      if (alive) setCloudHit({ client: r.client, orders: r.orders, done: true });
    }).catch(() => { if (alive) setCloudHit((c) => ({ ...c, done: true })); });
    return () => { alive = false; };
  }, [clientId, needCloud]);
  const cloudClient = cloudHit.client && sameId(cloudHit.client.id, clientId) ? cloudHit.client : undefined;
  const client = found
    ? (!found.cardFront && cloudClient?.cardFront ? { ...found, cardFront: cloudClient.cardFront, cardBack: found.cardBack ?? cloudClient.cardBack } : found)
    : stateClient ?? cloudClient;
  const pendingOrders = pendingSaves.find((p) => sameId(p.client.id, clientId))?.orders ?? null;
  const pendingIsNewer = Boolean(pendingSaves.find((p) => sameId(p.client.id, clientId) && (p.client.updatedAt ?? 0) >= (storedClient?.updatedAt ?? 0)));
  const orders: OrderLine[] | undefined = pendingOrders && (pendingIsNewer || !storedOrders?.length)
    ? pendingOrders
    : (storedOrders && (storedOrders.length || !cloudClient || found) ? storedOrders : undefined)
      ?? (client ? (stateClient && navState?.savedOrders ? navState.savedOrders : cloudClient ? cloudHit.orders : []) : undefined);
  const [model, setModel] = useState<ReportModel | null>(null);
  const [busy, setBusy] = useState<ReportVariant | null>(null);
  const [frontUrl, setFrontUrl] = useState<string | null>(null);
  const bootTimedOut = useBootTimeout();
  const [justSaved, setJustSaved] = useState(Boolean(navState?.saved));

  useEffect(() => {
    if (!justSaved) return;
    // Build 19: do NOT call history.replaceState here: it wipes React Router's history state, which
    // carries the just-saved client used as a fallback source for this page.
    const timer = window.setTimeout(() => setJustSaved(false), 5000);
    return () => window.clearTimeout(timer);
  }, [justSaved]);

  useEffect(() => {
    if (!client?.cardFront) {
      setFrontUrl(null);
      return;
    }
    const url = previewUrl(client.cardFront);
    setFrontUrl(url);
    return () => revokePreviewUrl(url);
  }, [client]);

  if (!client || !fair || !orders) {
    // Build 19: never show "not found" right after a save, and give every source up to 2 s.
    if (!bootTimedOut || (!cloudHit.done && needCloud)) return <p>{t.loading}</p>;
    return (
      <EmptyState
        title={t.clientMissing}
        body={`${t.savedLocal} · ID: ${clientId || "—"} · ${storageKeySummary() || "localStorage: —"}`}
      />
    );
  }

  const deepSummary = {
    ...client,
    fair: triText(lang, { en: fair.nameEn, ar: fair.nameAr }),
    enteredBy: client.createdBy ? client.createdBy[0].toUpperCase() + client.createdBy.slice(1) : "",
    clientId: client.id,
  };

  async function openReport(variant: ReportVariant) {
    setBusy(variant);
    try {
      setModel(await buildReportModel(fair!, client!, orders!, variant));
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!confirm(t.deleteClient)) return;
    // Build 18: record the deletion locally first, so it sticks even if the database never answers.
    removePendingClient(clientId);
    markClientDeleted(clientId);
    removeFromFallbackSnapshot(clientId);
    try {
      await Promise.race([
        db.transaction("rw", db.clients, db.orders, db.reports, async () => {
          await db.orders.where("clientId").equals(clientId).delete();
          await db.reports.where("clientId").equals(clientId).delete();
          await db.clients.delete(clientId);
        }),
        new Promise((_, reject) => window.setTimeout(() => reject(new Error("TimeoutError: delete did not finish in 4s")), 4000)),
      ]);
    } catch (error) {
      ocrLog(`delete: IndexedDB failed ${describeError(error)}`);
    }
    removePendingClient(clientId);
    markClientDeleted(clientId);
    removeFromFallbackSnapshot(clientId);
    void import("../lib/cloud").then((m) => m.queueCloudDelete(clientId)).catch(() => undefined);
    navigate(`/fair/${fairId}`);
  }

  const rows = [
    [t.jobTitle, client.jobTitle],
    [t.company, client.company],
    [t.country, client.country],
    [t.destinationPort, client.destinationPort ?? ""],
    [t.suppliersEgypt, (client.suppliersEgypt ?? []).join(" · ")],
    [t.suppliersTurkey, (client.suppliersTurkey ?? []).join(" · ")],
    [t.city, client.city],
    [t.phone, client.phone],
    [t.mobile, client.mobile],
    [t.whatsapp, client.whatsapp],
    [t.emails, client.emails],
    [t.website, client.website],
    [t.address, client.address],
    [t.social, client.social],
    [t.barcode, client.barcode ?? ""],
    [t.followUp, client.followUpDate],
  ].filter(([, value]) => value);

  return (
    <div className="space-y-4">
      {justSaved && (
        <div role="status" data-testid="saved-toast" className="flex items-center gap-2 rounded-2xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-lg">
          <span aria-hidden>✓</span> {t.clientSavedToast}
        </div>
      )}
      <CloudBadge clientId={String(client.id)} />
      <div className="rounded-3xl bg-white p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="font-serif text-4xl leading-tight text-crimson-800">{client.fullName || client.company}</h1>
            <p className="text-sm text-crimson-900/70">{client.company}</p>
          </div>
          {client.interest && <Badge tone={client.interest === "high" ? "hot" : client.interest === "medium" ? "warm" : "cold"}>{client.interest === "high" ? t.hot : client.interest === "medium" ? t.warm : t.cold}</Badge>}
        </div>
        {client.clientType && <p className="mt-2 text-sm font-semibold">{client.clientType === "importer" ? t.importer : client.clientType === "wholesaler" ? t.wholesaler : client.clientType === "retail" ? t.retail : t.distributor}</p>}
        {frontUrl && <img src={frontUrl} alt="" className="mt-4 max-h-56 rounded-2xl border border-gold-400/40 object-contain" />}
        <dl className="mt-4 grid gap-2 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-semibold text-crimson-900/50">{label}</dt>
              <dd className="text-sm">{value}</dd>
            </div>
          ))}
        </dl>
        {client.notes && <p className="mt-3 whitespace-pre-wrap rounded-2xl bg-cream p-3 text-sm">{client.notes}</p>}
        {client.requirements && (
          <div className="mt-3 rounded-2xl bg-cream p-3 text-sm" data-testid="client-requirements-view">
            <p className="text-xs font-semibold text-crimson-900/60">{t.clientRequirements}</p>
            <p className="whitespace-pre-wrap">{client.requirements}</p>
          </div>
        )}
        {(client.deepCheck?.color || client.deepCheck?.notes || client.deepCheck?.sources) && (
          <div className="mt-3 space-y-1 rounded-2xl border border-crimson-900/10 p-3 text-sm">
            <div className="flex items-center gap-2"><span className="text-xs font-semibold text-crimson-900/60">{t.deepCheckResult}</span><RiskBadge color={client.deepCheck?.color} /></div>
            {client.deepCheck?.notes && <p className="whitespace-pre-wrap">{client.deepCheck.notes}</p>}
            {client.deepCheck?.sources && <p className="text-xs text-crimson-900/60" dir="ltr">{client.deepCheck.sources}</p>}
            {client.deepCheck?.date && <p className="text-xs text-crimson-900/60" dir="ltr">{client.deepCheck.date}</p>}
          </div>
        )}
        <div className="mt-3">
          <DeepCheckButton summary={deepSummary} card={client.cardFront} />
        </div>
        <div className="mt-4 flex gap-2">
          <Link to={`/fair/${fairId}/client/${clientId}/edit`}><Button variant="ghost">{t.edit}</Button></Link>
          <Button variant="danger" onClick={() => void remove()}>{t.delete}</Button>
        </div>
      </div>

      <VerificationPanel
        input={{ company: client.company || client.fullName, country: client.country, emails: client.emails, website: client.website }}
        value={client.verification}
        onChange={(verification) => { void db.clients.update(client.id, { verification }).catch(() => undefined); }}
      />

      <section className="rounded-3xl bg-white p-4">
        <h2 className="font-serif text-2xl text-crimson-800">{t.orderRequest}</h2>
        {orders.length === 0 && <p className="mt-2 text-sm text-crimson-900/60">{t.noOrdersYet}</p>}
        <div className="mt-3 space-y-2">
          {orders.map((order) => (
            <article key={order.id} className="rounded-2xl bg-cream p-3 text-sm">
              <p className="font-semibold">{triText(lang, { en: order.snapshot?.productEn, ar: order.snapshot?.productAr, tr: order.snapshot?.productTr })}</p>
              <p className="text-crimson-900/70">{[triText(lang, { en: order.snapshot?.varietyEn, ar: order.snapshot?.varietyAr, tr: order.snapshot?.varietyTr }), triText(lang, { en: order.snapshot?.packingEn, ar: order.snapshot?.packingAr, tr: order.snapshot?.packingTr }), triText(lang, { en: order.snapshot?.gradeEn, ar: order.snapshot?.gradeAr, tr: order.snapshot?.gradeTr }), (order.snapshot?.sizes ?? []).map((size) => triText(lang, size)).filter(Boolean).join(", ")].filter(Boolean).join(" · ")}{mmRangeText(order.sizeMinMm ?? order.snapshot.sizeMinMm, order.sizeMaxMm ?? order.snapshot.sizeMaxMm, lang === "ar" ? "rana" : lang === "tr" ? "levent" : "levent") ? <> · <bdi dir="ltr">{mmRangeText(order.sizeMinMm ?? order.snapshot.sizeMinMm, order.sizeMaxMm ?? order.snapshot.sizeMaxMm, lang === "ar" ? "rana" : "levent")}</bdi></> : null}</p>
              <p className="font-semibold">{[order.quantity, order.unit === "tons" ? t.unitTon : order.unit === "container40" || order.unit === "containers" ? t.unitC40 : order.unit === "container20" ? t.unitC20 : order.unit].filter(Boolean).join(" ")}</p>
              {(order.price || order.period || order.notes) && <p className="text-crimson-900/70">{[order.price && `${order.price} ${order.currency} ${order.incoterm}`, order.period, order.notes].filter(Boolean).join(" · ")}</p>}
              {order.port && <p className="text-crimson-900/70">{order.port}</p>}
            </article>
          ))}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="font-serif text-2xl text-crimson-800">{t.brief}</h2>
        <p className="text-sm text-crimson-900/70">{t.bothCopies}</p>
        <Button className="w-full" disabled={!!busy} onClick={() => void openReport("levent")}>
          {busy === "levent" ? t.preparing : `${t.copyLevent} · ${t.enTr}`}
        </Button>
        <p className="-mt-1 text-xs text-crimson-900/50">{t.leventWith}</p>
        <Button variant="gold" className="w-full" disabled={!!busy} onClick={() => void openReport("rana")}>
          {busy === "rana" ? t.preparing : `${t.copyRana} · ${t.arEn}`}
        </Button>
        <p className="-mt-1 text-xs text-crimson-900/50">{t.ranaFor}</p>
        <Button variant="ghost" className="w-full" disabled={!!busy} onClick={() => void openReport("amir")}>
          {busy === "amir" ? t.preparing : `${t.copyAmir} · ${t.arEn}`}
        </Button>
      </section>
      <WelcomeSender client={client} />
      <ReportModal model={model} onClose={() => setModel(null)} />
    </div>
  );
}
