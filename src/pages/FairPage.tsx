import { mergePendingClients, usePendingSaves } from "../lib/pendingView";
import type { Client, OrderLine } from "../lib/types";
import { useLiveQuery } from "dexie-react-hooks";
import { Link, useParams } from "react-router-dom";
import { useState } from "react";
import { db } from "../lib/db";
import { useBootTimeout } from "../lib/useBootTimeout";
import { resolveFair } from "../lib/fairs";
import { clientsWorkbook } from "../lib/excel";
import { downloadBlob, slugFile } from "../lib/images";
import { useI18n } from "../lib/i18n";
import { triText } from "../lib/localeText";
import { useProfile } from "../lib/profile";
import { RiskBadge } from "../components/RiskBadge";
import { formatFairRange } from "../lib/report";
import { NewClientLink } from "../components/NewClientLink";
import { Badge, Button, EmptyState } from "../components/ui";

export function FairPage() {
  const { profile } = useProfile();
  const { fairId = "" } = useParams();
  const { t, lang } = useI18n();
  const storedFair = useLiveQuery(() => db.fairs.get(fairId).catch(() => undefined), [fairId]);
  const fair = resolveFair(storedFair, fairId);
  const storedClients = useLiveQuery(() => db.clients.where("fairId").equals(fairId).toArray().catch(() => [] as Client[]), [fairId]);
  const pendingSaves = usePendingSaves();
  const clients = mergePendingClients(storedClients, pendingSaves, fairId);
  const [query, setQuery] = useState("");

  const bootTimedOut = useBootTimeout();
  if (!bootTimedOut && !fair && storedFair === undefined) return <p className="text-sm">{t.loading}</p>;
  if (!fair) return <EmptyState title={t.fairMissing} body={t.savedLocal} />;

  const title = lang === "ar" ? fair.clientsTitleAr || triText(lang, { en: fair.nameEn, ar: fair.nameAr }) : triText(lang, { en: fair.nameEn, ar: fair.nameAr });
  const filtered = [...clients].sort((a, b) => b.updatedAt - a.updatedAt).filter((client) => {
    const hay = [client.fullName, client.company, client.country, client.city, client.phone, client.mobile, client.whatsapp, client.emails].join(" ").toLowerCase();
    return hay.includes(query.trim().toLowerCase());
  });

  async function exportExcel() {
    const storedOrders = await db.orders.where("fairId").equals(fairId).toArray().catch(() => [] as OrderLine[]);
    const pendingIds = new Set(pendingSaves.map((p) => p.client.id));
    const orders = [...storedOrders.filter((o) => !pendingIds.has(o.clientId)), ...pendingSaves.filter((p) => p.client.fairId === fairId).flatMap((p) => p.orders)];
    const bytes = clientsWorkbook(fair!, clients!, orders);
    downloadBlob(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), `FUSSGA_${slugFile(fair!.nameEn)}_clients.xlsx`);
  }

  const interestTone = { high: "hot", medium: "warm", low: "cold" } as const;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-serif text-4xl leading-tight text-crimson-800">{title}</h1>
        <p className="mt-1 text-sm text-crimson-900/70">
          {fair.startDate && formatFairRange(fair, lang === "ar" ? "rana" : "levent")}
          {" · "}
          {triText(lang, { en: fair.cityEn, ar: fair.cityAr, tr: fair.cityTr })}
        </p>
        <p className="text-sm text-crimson-900/70">{triText(lang, { en: fair.venueEn, ar: fair.venueAr, tr: fair.venueTr })}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {fair.hall && <span className="rounded-xl bg-crimson-800 px-3 py-1.5 text-sm font-semibold text-gold-100">{t.hall} {fair.hall}</span>}
          {fair.stand && <span className="rounded-xl bg-crimson-800 px-3 py-1.5 text-sm font-semibold text-gold-100">{t.stand} {fair.stand}</span>}
          {fair.hours && <span className="rounded-xl border border-crimson-800/20 px-3 py-1.5 text-sm font-semibold" dir="ltr">{fair.hours}</span>}
        </div>
      </div>
      <NewClientLink fairId={fair.id} prominent />
      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" onClick={() => void exportExcel()}>{t.exportExcel}</Button>
      </div>
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t.searchClients}
        className="w-full rounded-2xl border border-crimson-900/10 bg-white px-4 py-3 text-base outline-none focus:ring-2 focus:ring-gold-300"
      />
      {filtered.length === 0 ? (
        <EmptyState title={t.noClients} body={t.noClientsHint} action={<Link to={`/fair/${fair.id}/client/new${profile ? `?by=${profile}` : ""}`}><Button>{t.newClient}</Button></Link>} />
      ) : (
        <div className="space-y-2">
          {filtered.map((client) => (
            <Link key={client.id} to={`/fair/${fair.id}/client/${client.id}`} className="block rounded-2xl bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">{client.fullName || client.company}</h2>
                  <p className="text-sm text-crimson-900/70">{[client.jobTitle, client.company].filter(Boolean).join(" · ")}</p>
                  <p className="text-sm text-crimson-900/60">{[client.city, client.country].filter(Boolean).join(", ")}</p>
                </div>
                {client.deepCheck?.color && <RiskBadge color={client.deepCheck.color} className="mt-1" />}
                {client.interest && <Badge tone={interestTone[client.interest]}>{client.interest === "high" ? t.hot : client.interest === "medium" ? t.warm : t.cold}</Badge>}
              </div>
              {client.followUpDate && <p className="mt-2 text-xs font-semibold text-crimson-700">{t.follow}: {client.followUpDate}</p>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
