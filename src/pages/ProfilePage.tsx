import { mergePendingClients, usePendingSaves } from "../lib/pendingView";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { db } from "../lib/db";
import { DeepCheckButton } from "../components/DeepCheckButton";
import { useDeepCheckNumber } from "../lib/deepCheck";
import { useI18n } from "../lib/i18n";
import { mergeFairs } from "../lib/fairs";
import { PROFILE_ORDER, profileInfo, teamPhoto, useProfile, type ProfileId } from "../lib/profile";
import type { Client } from "../lib/types";
import { RiskBadge } from "../components/RiskBadge";

export function ProfilePage({ profile }: { profile: ProfileId }) {
  const { t, lang } = useI18n();
  const { activate, profile: active } = useProfile();
  const navigate = useNavigate();
  const info = profileInfo[profile];
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [fairChoice, setFairChoice] = useState("food-africa-2026");

  useEffect(() => {
    activate(profile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile]);

  const waNumber = useDeepCheckNumber();
  const storedClients = useLiveQuery(() => db.clients.toArray().catch(() => [] as Client[]), []);
  const pendingSaves = usePendingSaves();
  const clients = mergePendingClients(storedClients, pendingSaves);
  const dbFairs = useLiveQuery(() => db.fairs.toArray().catch(() => []), []);
  const fairs = mergeFairs(dbFairs);
  const fairName = (id: string) => {
    const fair = fairs.find((f) => f.id === id);
    if (!fair) return "";
    return lang === "ar" ? fair.nameAr || fair.nameEn : fair.nameEn;
  };

  const list = useMemo(() => {
    const rows = [...(clients ?? [])].sort((a, b) => b.updatedAt - a.updatedAt);
    return scope === "mine" ? rows.filter((c) => c.createdBy === profile) : rows;
  }, [clients, scope, profile]);

  const name = lang === "ar" ? info.nameAr : info.nameEn;
  const others = PROFILE_ORDER.filter((p) => p !== profile);

  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-crimson-800 via-crimson-900 to-crimson-950 p-5 text-gold-100 shadow-xl shadow-crimson-950/20">
        <div className="flex items-center gap-4">
          <div className="flex -space-x-4 rtl:space-x-reverse">
            {info.photos.map((id) => (
              <img key={id} src={teamPhoto(id)} alt="" className="h-20 w-20 rounded-full border-4 border-gold-300 object-cover shadow-lg" />
            ))}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gold-300">{info.langs}</p>
            <h1 className="font-serif text-3xl leading-tight text-white">
              {name}
              {profile === "levent" && <span className="block text-lg text-gold-200">{t.withAmir}</span>}
            </h1>
            {active === profile && <p className="mt-1 text-xs text-gold-200/80">● {t.activeProfile}</p>}
          </div>
        </div>
        <p className="mt-4 text-sm leading-6 text-gold-100/85">{t.profileHint}</p>
        <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noopener noreferrer" data-testid="profile-wa-amir" className="mt-2 inline-flex items-center gap-2 rounded-full bg-[#25D366] px-3 py-1.5 text-xs font-semibold text-white">
          {t.requestDeepCheck} · <span dir="ltr">+{waNumber}</span>
        </a>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <select
            aria-label={t.chooseFair}
            value={fairChoice}
            onChange={(event) => setFairChoice(event.target.value)}
            className="min-h-12 max-w-full rounded-2xl border border-gold-300/60 bg-white px-3 text-sm font-semibold text-crimson-900"
          >
            {fairs.map((fair) => (
              <option key={fair.id} value={fair.id} className="text-ink">{lang === "ar" ? fair.nameAr || fair.nameEn : fair.nameEn}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => navigate(`/fair/${fairChoice}/client/new?by=${profile}`)}
            className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gold-300 px-5 text-base font-semibold text-crimson-950 shadow-lg"
          >
            <span className="text-xl leading-none">+</span> {t.newClient}
          </button>
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-serif text-2xl text-crimson-800">{scope === "mine" ? t.myClients : t.allClients}</h2>
          <div className="inline-flex rounded-full border border-crimson-900/10 bg-white p-1 text-xs font-semibold">
            <button type="button" onClick={() => setScope("mine")} className={`rounded-full px-3 py-1.5 ${scope === "mine" ? "bg-crimson-800 text-gold-100" : "text-crimson-800"}`}>{t.myClients}</button>
            <button type="button" onClick={() => setScope("all")} className={`rounded-full px-3 py-1.5 ${scope === "all" ? "bg-crimson-800 text-gold-100" : "text-crimson-800"}`}>{t.allClients}</button>
          </div>
        </div>
        {list.length === 0 ? (
          <p className="rounded-2xl bg-white p-4 text-sm text-crimson-900/60 shadow-sm">{t.noClients}</p>
        ) : (
          <div className="space-y-2">
            {list.map((client) => (
              <div key={client.id} className="rounded-2xl bg-white p-4 shadow-sm transition hover:shadow-md">
              <Link to={`/fair/${client.fairId}/client/${client.id}`} className="block">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-lg font-semibold text-ink">{client.fullName || client.company}</h3>
                    <p className="text-sm text-crimson-900/70">{[client.jobTitle, client.company].filter(Boolean).join(" · ")}</p>
                    <p className="text-sm text-crimson-900/60">{[client.city, client.country].filter(Boolean).join(", ")}</p>
                  </div>
                  <span className="shrink-0 rounded-full bg-gold-100 px-3 py-1 text-xs font-semibold text-crimson-800">{fairName(client.fairId)}</span>
                  {client.deepCheck?.color && <RiskBadge color={client.deepCheck.color} />}
                </div>
              </Link>
                <div className="mt-3"><DeepCheckButton compact summary={{ ...client, fair: fairName(client.fairId), enteredBy: client.createdBy ? client.createdBy[0].toUpperCase() + client.createdBy.slice(1) : "", clientId: client.id }} card={client.cardFront} /></div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-wrap gap-2">
        <span className="self-center text-sm font-semibold text-crimson-900/60">{t.switchProfile}:</span>
        {others.map((p) => (
          <Link key={p} to={`/${p}`} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-crimson-900/15 bg-white px-4 text-sm font-semibold text-crimson-800">
            <img src={teamPhoto(profileInfo[p].photos[0])} alt="" className="h-7 w-7 rounded-full object-cover" />
            {lang === "ar" ? profileInfo[p].nameAr : profileInfo[p].nameEn} · {profileInfo[p].langs}
          </Link>
        ))}
      </section>
    </div>
  );
}
