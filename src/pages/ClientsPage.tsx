import { mergePendingClients, usePendingSaves } from "../lib/pendingView";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { db } from "../lib/db";
import { mergeFairs } from "../lib/fairs";
import { useI18n } from "../lib/i18n";
import { triText } from "../lib/localeText";
import { profileInfo } from "../lib/profile";
import type { Client } from "../lib/types";
import { RiskBadge } from "../components/RiskBadge";

export function ClientsPage() {
  const { t, lang } = useI18n();
  const storedClients = useLiveQuery(() => db.clients.toArray().catch(() => [] as Client[]), []);
  const pendingSaves = usePendingSaves();
  const clients = mergePendingClients(storedClients, pendingSaves);
  const dbFairs = useLiveQuery(() => db.fairs.toArray().catch(() => []), []);
  const fairs = mergeFairs(dbFairs);
  const [query, setQuery] = useState("");
  const fairName = (id: string) => {
    const fair = fairs.find((f) => f.id === id);
    return fair ? triText(lang, { en: fair.nameEn, ar: fair.nameAr }) : "";
  };
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...(clients ?? [])]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .filter((c) => !q || `${c.fullName} ${c.company} ${c.country} ${c.phone} ${c.mobile} ${c.emails}`.toLowerCase().includes(q));
  }, [clients, query]);
  return (
    <div className="space-y-4">
      <h1 className="font-serif text-4xl text-crimson-800">{t.allClients}</h1>
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={t.searchClients}
        className="w-full rounded-2xl border border-crimson-900/10 bg-white px-4 py-3 text-base shadow-sm outline-none focus:ring-2 focus:ring-gold-300"
      />
      {list.length === 0 ? (
        <p className="rounded-2xl bg-white p-4 text-sm text-crimson-900/60 shadow-sm">{t.noClients}</p>
      ) : (
        <div className="space-y-2">
          {list.map((client) => (
            <Link key={client.id} to={`/fair/${client.fairId}/client/${client.id}`} className="block rounded-2xl bg-white p-4 shadow-sm transition hover:shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold">{client.fullName || client.company}</h2>
                  <p className="text-sm text-crimson-900/70">{[client.jobTitle, client.company].filter(Boolean).join(" · ")}</p>
                  <p className="text-sm text-crimson-900/60">{[client.city, client.country].filter(Boolean).join(", ")}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="rounded-full bg-gold-100 px-3 py-1 text-xs font-semibold text-crimson-800">{fairName(client.fairId)}</span>
                  {client.deepCheck?.color && <RiskBadge color={client.deepCheck.color} />}
                  {client.createdBy && <span className="text-[11px] font-semibold text-crimson-900/60">{profileInfo[client.createdBy].nameEn}</span>}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
