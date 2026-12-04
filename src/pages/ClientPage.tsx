import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ReportModal } from "../components/ReportModal";
import { Badge, Button, EmptyState } from "../components/ui";
import { buildReportModel } from "../lib/buildReport";
import { db } from "../lib/db";
import { resolveFair } from "../lib/fairs";
import { mmRangeText } from "../lib/sizeText";
import { previewUrl, revokePreviewUrl } from "../lib/binary";
import { useI18n } from "../lib/i18n";
import type { ReportModel } from "../lib/report";
import type { ReportVariant } from "../lib/types";

export function ClientPage() {
  const { fairId = "", clientId = "" } = useParams();
  const navigate = useNavigate();
  const { t } = useI18n();
  const storedFair = useLiveQuery(() => db.fairs.get(fairId), [fairId]);
  const fair = resolveFair(storedFair, fairId);
  const client = useLiveQuery(() => db.clients.get(clientId), [clientId]);
  const orders = useLiveQuery(() => db.orders.where("clientId").equals(clientId).toArray(), [clientId]);
  const [model, setModel] = useState<ReportModel | null>(null);
  const [busy, setBusy] = useState<ReportVariant | null>(null);
  const [frontUrl, setFrontUrl] = useState<string | null>(null);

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
    if (client === undefined || (fair === undefined && storedFair === undefined) || orders === undefined) return <p>{t.loading}</p>;
    return <EmptyState title={t.clientMissing} body={t.savedLocal} />;
  }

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
    await db.transaction("rw", db.clients, db.orders, db.reports, async () => {
      await db.orders.where("clientId").equals(clientId).delete();
      await db.reports.where("clientId").equals(clientId).delete();
      await db.clients.delete(clientId);
    });
    navigate(`/fair/${fairId}`);
  }

  const rows = [
    [t.jobTitle, client.jobTitle],
    [t.company, client.company],
    [t.country, client.country],
    [t.city, client.city],
    [t.phone, client.phone],
    [t.mobile, client.mobile],
    [t.whatsapp, client.whatsapp],
    [t.emails, client.emails],
    [t.website, client.website],
    [t.address, client.address],
    [t.social, client.social],
    [t.followUp, client.followUpDate],
  ].filter(([, value]) => value);

  return (
    <div className="space-y-4">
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
        <div className="mt-4 flex gap-2">
          <Link to={`/fair/${fairId}/client/${clientId}/edit`}><Button variant="ghost">{t.edit}</Button></Link>
          <Button variant="danger" onClick={() => void remove()}>{t.delete}</Button>
        </div>
      </div>

      <section className="rounded-3xl bg-white p-4">
        <h2 className="font-serif text-2xl text-crimson-800">{t.orderRequest}</h2>
        {orders.length === 0 && <p className="mt-2 text-sm text-crimson-900/60">{t.noOrdersYet}</p>}
        <div className="mt-3 space-y-2">
          {orders.map((order) => (
            <article key={order.id} className="rounded-2xl bg-cream p-3 text-sm">
              <p className="font-semibold">{order.snapshot.productEn}{order.snapshot.productAr ? ` · ${order.snapshot.productAr}` : ""}</p>
              <p className="text-crimson-900/70">{[order.snapshot.varietyEn, order.snapshot.packingEn, order.snapshot.gradeEn, order.snapshot.sizes.map((size) => size.en).join(", "), mmRangeText(order.sizeMinMm ?? order.snapshot.sizeMinMm, order.sizeMaxMm ?? order.snapshot.sizeMaxMm, "levent")].filter(Boolean).join(" · ")}</p>
              <p>{[order.quantity, order.unit, order.price, order.currency, order.incoterm].filter(Boolean).join(" · ")}</p>
              <p className="text-crimson-900/70">{[order.port, order.period].filter(Boolean).join(" · ")}</p>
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
      </section>
      <ReportModal model={model} onClose={() => setModel(null)} />
    </div>
  );
}
