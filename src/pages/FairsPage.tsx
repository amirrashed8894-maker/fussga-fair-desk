import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { NewClientLink } from "../components/NewClientLink";
import { isFoodAfrica, mergeFairs } from "../lib/fairs";
import { db, uid } from "../lib/db";
import { ensureSeed } from "../lib/seed";
import { useI18n } from "../lib/i18n";
import { triText } from "../lib/localeText";
import type { Fair } from "../lib/types";
import { formatFairRange } from "../lib/report";
import { Button, Field, TextInput } from "../components/ui";
import { PROFILE_ORDER, profileInfo, teamPhoto, useProfile } from "../lib/profile";
import { FlagPair } from "../components/Flags";

type InstallEvent = Event & { prompt: () => Promise<void> };

const emptyFair = (): Omit<Fair, "id" | "createdAt"> => ({
  nameEn: "",
  nameAr: "",
  clientsTitleAr: "",
  startDate: "",
  endDate: "",
  cityEn: "",
  cityAr: "",
  cityTr: "",
  venueEn: "",
  venueAr: "",
  venueTr: "",
  hall: "",
  stand: "",
  hours: "",
  website: "",
});

export function FairsPage() {
  const { t, lang } = useI18n();
  const { profile: activeProfile } = useProfile();
  const liveFairs = useLiveQuery(() => db.fairs.toArray(), []);
  const [directFairs, setDirectFairs] = useState<Fair[]>([]);
  useEffect(() => {
    let cancel = false;
    ensureSeed()
      .then(() => db.fairs.toArray())
      .then((rows) => { if (!cancel) setDirectFairs(rows); })
      .catch((error) => console.error(error));
    return () => { cancel = true; };
  }, []);
  // Static official fairs + DB fairs: the list is never empty, even if IndexedDB fails or is slow.
  const fairs = mergeFairs(liveFairs && liveFairs.length > 0 ? liveFairs : directFairs);
  const counts = useLiveQuery(async () => {
    const rows = await db.clients.toArray();
    const map: Record<string, number> = {};
    rows.forEach((row) => { map[row.fairId] = (map[row.fairId] ?? 0) + 1; });
    return map;
  }, []);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(emptyFair);
  const [install, setInstall] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setInstall(event as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  async function createFair() {
    if (!draft.nameEn.trim() && !draft.nameAr.trim()) return;
    await db.fairs.add({ ...draft, id: uid(), createdAt: Date.now(), nameEn: draft.nameEn || draft.nameAr });
    setDraft(emptyFair());
    setOpen(false);
  }

  return (
    <div className="space-y-5">
      <section className="rounded-3xl bg-gradient-to-br from-crimson-800 to-crimson-950 px-5 py-6 text-gold-100">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs font-semibold tracking-[0.22em] text-gold-300">FUSSGA AGROFOODS</p>
          <FlagPair size="h-6" />
        </div>
        <h1 className="mt-2 font-serif text-4xl">{t.fairFolders}</h1>
        <p className="mt-2 max-w-lg text-sm leading-6 text-gold-100/85">{t.fairFoldersHint}</p>
        <p className="mt-3 text-xs leading-5 text-gold-200/80">{t.worksOffline}</p>
      </section>

      <section aria-label={t.profilesTitle} className="space-y-3">
        <h2 className="font-serif text-2xl text-crimson-800">{t.profilesTitle}</h2>
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {PROFILE_ORDER.map((id) => {
            const info = profileInfo[id];
            return (
              <Link
                key={id}
                to={`/${id}`}
                className={`group relative flex flex-col items-center overflow-hidden rounded-3xl border bg-white p-3 text-center shadow-md shadow-crimson-950/5 transition hover:-translate-y-0.5 hover:shadow-lg ${activeProfile === id ? "border-gold-400 ring-2 ring-gold-300/60" : "border-crimson-900/10"}`}
              >
                <div className="flex justify-center -space-x-3 rtl:space-x-reverse">
                  {info.photos.map((photo) => (
                    <img key={photo} src={teamPhoto(photo)} alt="" className="h-12 w-12 sm:h-16 sm:w-16 rounded-full border-[3px] border-gold-300 object-cover shadow" />
                  ))}
                </div>
                <p className="mt-2 font-display text-base font-semibold leading-tight text-crimson-800 sm:text-xl">{lang === "ar" ? info.nameAr : info.nameEn}</p>
                <p className="text-xs text-crimson-900/70 sm:text-sm">{id === "levent" ? `${t.withAmir} · ` : ""}{info.langs}</p>
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-crimson-800 px-2.5 py-1 text-[11px] sm:text-xs font-semibold text-gold-100">
                  {id === "levent" ? t.openLevent : id === "rana" ? t.openRana : t.openAmir} <span aria-hidden="true">›</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setOpen((value) => !value)}>{t.newFair}</Button>
        {install && <Button variant="gold" onClick={() => install.prompt()}>{t.install}</Button>}
      </div>
      {install && <p className="text-xs text-crimson-900/60">{t.installHint}</p>}

      {open && (
        <form
          className="grid gap-3 rounded-3xl bg-white p-4 shadow-sm sm:grid-cols-2"
          onSubmit={(event) => { event.preventDefault(); void createFair(); }}
        >
          <Field label={t.fairName}><TextInput value={draft.nameEn} onChange={(event) => setDraft({ ...draft, nameEn: event.target.value })} required /></Field>
          <Field label={t.fairNameAr}><TextInput value={draft.nameAr} onChange={(event) => setDraft({ ...draft, nameAr: event.target.value })} /></Field>
          <Field label={t.clientsTitleAr}><TextInput value={draft.clientsTitleAr} onChange={(event) => setDraft({ ...draft, clientsTitleAr: event.target.value })} /></Field>
          <Field label={t.hallStand}>
            <div className="grid grid-cols-2 gap-2">
              <TextInput placeholder={t.hall} value={draft.hall} onChange={(event) => setDraft({ ...draft, hall: event.target.value })} />
              <TextInput placeholder={t.stand} value={draft.stand} onChange={(event) => setDraft({ ...draft, stand: event.target.value })} />
            </div>
          </Field>
          <Field label={t.start}><TextInput type="date" value={draft.startDate} onChange={(event) => setDraft({ ...draft, startDate: event.target.value })} /></Field>
          <Field label={t.end}><TextInput type="date" value={draft.endDate} onChange={(event) => setDraft({ ...draft, endDate: event.target.value })} /></Field>
          <Field label={t.city}><TextInput value={draft.cityEn} onChange={(event) => setDraft({ ...draft, cityEn: event.target.value })} /></Field>
          <Field label={t.cityAr}><TextInput value={draft.cityAr} onChange={(event) => setDraft({ ...draft, cityAr: event.target.value })} /></Field>
          <Field label={t.venue}><TextInput value={draft.venueEn} onChange={(event) => setDraft({ ...draft, venueEn: event.target.value })} /></Field>
          <Field label={t.venueAr}><TextInput value={draft.venueAr} onChange={(event) => setDraft({ ...draft, venueAr: event.target.value })} /></Field>
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit">{t.createFair}</Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t.cancel}</Button>
          </div>
        </form>
      )}

      <div className="space-y-4">
        {fairs.map((fair) => {
          
          const place = triText(lang, { en: fair.cityEn, ar: fair.cityAr, tr: fair.cityTr });
          const venue = triText(lang, { en: fair.venueEn, ar: fair.venueAr, tr: fair.venueTr });
          if (isFoodAfrica(fair)) {
            return (
              <div key={fair.id} className="overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#B4233C] via-crimson-800 to-[#3E0B16] text-gold-100 shadow-xl">
                <Link to={`/fair/${fair.id}`} className="block px-5 pb-4 pt-5">
                  <img src={`${import.meta.env.BASE_URL}brand/fussga-logo.png`} alt="FUSSGA" className="h-16 w-auto" />
                  <p className="mt-4 font-display text-3xl font-semibold leading-tight text-white">Food Africa 2026</p>
                  <p className="mt-1 font-arabic text-xl text-gold-200">عملاء معرض فود افريقيا</p>
                  <p className="mt-3 text-sm font-semibold" dir="ltr">7–10 December 2026 · {fair.hours}</p>
                  <p className="mt-1 text-sm text-gold-100/90">{place} · {venue}</p>
                  <div className="mt-4 flex gap-2">
                    <span className="rounded-2xl border border-gold-300/70 px-4 py-2 text-center">
                      <span className="block text-[10px] tracking-[0.18em] text-gold-300">{t.hall}</span>
                      <span className="font-display text-3xl text-white" dir="ltr">{fair.hall}</span>
                    </span>
                    <span className="rounded-2xl border border-gold-300/70 px-4 py-2 text-center">
                      <span className="block text-[10px] tracking-[0.18em] text-gold-300">{t.stand}</span>
                      <span className="font-display text-3xl text-white" dir="ltr">{fair.stand}</span>
                    </span>
                  </div>
                  {fair.website && (
                    <p className="mt-3 text-xs text-gold-200" dir="ltr">{fair.website.replace(/^https?:\/\//, "")}</p>
                  )}
                </Link>
                <div className="px-5 pb-5">
                  <NewClientLink fairId={fair.id} prominent />
                </div>
              </div>
            );
          }
          return (
            <Link key={fair.id} to={`/fair/${fair.id}`} className="block rounded-3xl border border-gold-400/60 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-display text-2xl leading-tight text-crimson-800">{triText(lang, { en: fair.nameEn, ar: fair.nameAr })}</h2>
                <span className="rounded-full bg-gold-100 px-3 py-1 text-xs font-semibold text-crimson-800">
                  {counts?.[fair.id] ?? 0} {t.countClients}
                </span>
              </div>
              <p className="mt-2 text-sm font-semibold" dir="ltr">
                {fair.startDate && fair.endDate ? formatFairRange(fair, lang === "ar" ? "rana" : "levent") : t.dates}
                {fair.hours ? ` · ${fair.hours}` : ""}
              </p>
              <p className="mt-1 text-sm text-crimson-900/70">{place}{venue ? ` · ${venue}` : ""}</p>
              {(fair.hall || fair.stand) && (
                <div className="mt-3 flex gap-2">
                  {fair.hall && <span className="rounded-xl bg-crimson-800 px-3 py-1.5 text-sm font-semibold text-gold-100">{t.hall} {fair.hall}</span>}
                  {fair.stand && <span className="rounded-xl bg-crimson-800 px-3 py-1.5 text-sm font-semibold text-gold-100">{t.stand} {fair.stand}</span>}
                </div>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
