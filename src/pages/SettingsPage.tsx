import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { Button, Field, TextInput } from "../components/ui";
import { OcrDebugPanel } from "../components/OcrDebugPanel";
import { CloudStatusPanel } from "../components/CloudBadge";
import { exportBackup, importBackup } from "../lib/backup";
import { db } from "../lib/db";
import { downloadBlob, squareCrop } from "../lib/images";
import { previewUrl, revokePreviewUrl, toDataUrl } from "../lib/binary";
import { useI18n } from "../lib/i18n";
import { defaultCompany, defaultTeam } from "../lib/seed";
import { DEEP_CHECK_WHATSAPP_KEY, DEFAULT_DEEP_CHECK_WHATSAPP, normalizeWhatsappNumber } from "../lib/deepCheck";
import type { CompanyProfile, TeamMember } from "../lib/types";
import { VERIFICATION_KEYS_SETTING, type VerificationKeys } from "../lib/verification";

export function SettingsPage() {
  const { t } = useI18n();
  const storedTeam = useLiveQuery(async () => (await db.settings.get("team"))?.value as TeamMember[] | undefined, []);
  const storedCompany = useLiveQuery(async () => (await db.settings.get("company"))?.value as CompanyProfile | undefined, []);
  const storedWa = useLiveQuery(async () => (await db.settings.get(DEEP_CHECK_WHATSAPP_KEY))?.value as string | undefined, []);
  const [waNumber, setWaNumber] = useState(DEFAULT_DEEP_CHECK_WHATSAPP);
  const [ocKey, setOcKey] = useState("");
  const [osKey, setOsKey] = useState("");
  const storedKeys = useLiveQuery(async () => (await db.settings.get(VERIFICATION_KEYS_SETTING))?.value as VerificationKeys | undefined, []);
  useEffect(() => { if (storedKeys) { setOcKey(storedKeys.openCorporates ?? ""); setOsKey(storedKeys.openSanctions ?? ""); } }, [storedKeys]);
  useEffect(() => { if (storedWa) setWaNumber(storedWa); }, [storedWa]);
  const [team, setTeam] = useState<TeamMember[]>(defaultTeam);
  const [company, setCompany] = useState<CompanyProfile>(defaultCompany);
  const [includePdfs, setIncludePdfs] = useState(false);
  const [message, setMessage] = useState("");
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => { if (storedTeam) setTeam(storedTeam); }, [storedTeam]);
  useEffect(() => { if (storedCompany) setCompany(storedCompany); }, [storedCompany]);
  useEffect(() => {
    const next: Record<string, string> = {};
    team.forEach((member) => {
      const url = previewUrl(member.photo);
      if (url) next[member.id] = url;
    });
    setUrls(next);
    return () => { Object.values(next).forEach((url) => revokePreviewUrl(url)); };
  }, [team]);

  async function save() {
    await db.settings.bulkPut([
      { key: "team", value: team },
      { key: "company", value: company },
      { key: DEEP_CHECK_WHATSAPP_KEY, value: normalizeWhatsappNumber(waNumber) },
      { key: VERIFICATION_KEYS_SETTING, value: { openCorporates: ocKey.trim(), openSanctions: osKey.trim() } },
    ]);
    setWaNumber(normalizeWhatsappNumber(waNumber));
    setMessage(t.settingsSaved);
  }

  async function onPhoto(id: TeamMember["id"], file: File | null) {
    if (!file) return;
    const photo = await toDataUrl(await squareCrop(file));
    setTeam(team.map((member) => member.id === id ? { ...member, photo, photoSource: "upload" } : member));
  }

  async function backup() {
    const data = await exportBackup(includePdfs);
    const blob = new Blob([JSON.stringify(data)], { type: "application/json" });
    downloadBlob(blob, `fussga-backup-${new Date().toISOString().slice(0, 10)}.json`);
    setMessage(t.backupDone);
  }

  async function restore(file: File | null) {
    if (!file) return;
    if (!confirm(t.restoreWarn)) return;
    try {
      await importBackup(JSON.parse(await file.text()));
      setMessage(t.restoreDone);
    } catch (error) {
      console.error(error);
      setMessage(t.invalidFile);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="font-serif text-4xl text-crimson-800">{t.settings}</h1>
      <CloudStatusPanel build={document.querySelector('meta[name="fussga-build"]')?.getAttribute("content") ?? "?"} />
      <p className="text-sm leading-6 text-crimson-900/70">{t.savedLocal}</p>
      {message && <p className="rounded-2xl bg-gold-100 px-4 py-3 text-sm font-semibold text-crimson-900">{message}</p>}
      <p className="text-xs font-semibold text-crimson-900/60" dir="ltr" data-testid="build-marker">
        {t.buildVersion}: {document.querySelector('meta[name="fussga-build"]')?.getAttribute("content") ?? "—"}
      </p>

      <section className="space-y-4">
        <h2 className="font-serif text-2xl">{t.team}</h2>
        <p className="text-sm text-crimson-900/70">{t.titlesHint}</p>
        <p className="text-sm text-crimson-900/70">{t.photoHint}</p>
        {team.map((member) => (
          <article key={member.id} className="rounded-3xl bg-white p-4">
            <div className="flex items-center gap-4">
              <div className="h-24 w-24 overflow-hidden rounded-full border-4 border-gold-300 bg-crimson-800">
                <img
                  src={urls[member.id] ?? `${import.meta.env.BASE_URL}team/${member.id}.jpg`}
                  alt=""
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <p className="font-semibold">{member.nameEn}</p>
                <label className="mt-2 inline-flex min-h-10 cursor-pointer items-center rounded-xl border border-crimson-900/15 px-3 text-sm font-semibold">
                  {t.changePhoto}
                  <input type="file" accept="image/*" className="hidden" onChange={(event) => void onPhoto(member.id, event.target.files?.[0] ?? null)} />
                </label>
              </div>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <Field label={t.nameEn}><TextInput value={member.nameEn} onChange={(event) => setTeam(team.map((row) => row.id === member.id ? { ...row, nameEn: event.target.value } : row))} /></Field>
              <Field label={t.nameAr}><TextInput value={member.nameAr} onChange={(event) => setTeam(team.map((row) => row.id === member.id ? { ...row, nameAr: event.target.value } : row))} /></Field>
              <Field label={t.nameTr}><TextInput value={member.nameTr} onChange={(event) => setTeam(team.map((row) => row.id === member.id ? { ...row, nameTr: event.target.value } : row))} /></Field>
              <Field label={`${t.jobTitle} EN`}><TextInput value={member.titleEn} onChange={(event) => setTeam(team.map((row) => row.id === member.id ? { ...row, titleEn: event.target.value } : row))} /></Field>
              <Field label={`${t.jobTitle} AR`}><TextInput value={member.titleAr} onChange={(event) => setTeam(team.map((row) => row.id === member.id ? { ...row, titleAr: event.target.value } : row))} /></Field>
              <Field label={`${t.jobTitle} TR`}><TextInput value={member.titleTr} onChange={(event) => setTeam(team.map((row) => row.id === member.id ? { ...row, titleTr: event.target.value } : row))} /></Field>
            </div>
          </article>
        ))}
      </section>

      <section className="grid gap-3 rounded-3xl bg-white p-4 sm:grid-cols-2">
        <h2 className="font-serif text-2xl sm:col-span-2">{t.companyInfo}</h2>
        <Field label={t.nameEn}><TextInput value={company.nameEn} onChange={(event) => setCompany({ ...company, nameEn: event.target.value })} /></Field>
        <Field label={t.nameAr}><TextInput value={company.nameAr} onChange={(event) => setCompany({ ...company, nameAr: event.target.value })} /></Field>
        <Field label={t.email}><TextInput value={company.email} onChange={(event) => setCompany({ ...company, email: event.target.value })} /></Field>
        <Field label={t.website}><TextInput value={company.website} onChange={(event) => setCompany({ ...company, website: event.target.value })} /></Field>
        <Field label={t.phoneEg}><TextInput value={company.phoneEg} onChange={(event) => setCompany({ ...company, phoneEg: event.target.value })} /></Field>
        <Field label={t.phoneTr}><TextInput value={company.phoneTr} onChange={(event) => setCompany({ ...company, phoneTr: event.target.value })} /></Field>
        <Field label={t.addressEn}><TextInput value={company.addressEn} onChange={(event) => setCompany({ ...company, addressEn: event.target.value })} /></Field>
        <Field label={t.addressAr}><TextInput value={company.addressAr} onChange={(event) => setCompany({ ...company, addressAr: event.target.value })} /></Field>
      </section>
      <section className="grid gap-3 rounded-3xl bg-white p-4">
        <h2 className="font-serif text-2xl">{t.requestDeepCheck}</h2>
        <Field label={t.deepCheckNumber}>
          <TextInput data-testid="deep-check-number" inputMode="tel" dir="ltr" value={waNumber} onChange={(event) => setWaNumber(event.target.value)} />
        </Field>
        <p className="text-xs text-crimson-900/60">{t.deepCheckNumberHint}</p>
      </section>
      <section className="grid gap-3 rounded-3xl bg-white p-4">
        <h2 className="font-serif text-2xl">{t.verifyKeysTitle}</h2>
        <Field label={t.verifyKeyOc}><TextInput data-testid="key-opencorporates" dir="ltr" autoComplete="off" value={ocKey} onChange={(event) => setOcKey(event.target.value)} /></Field>
        <Field label={t.verifyKeyOs}><TextInput data-testid="key-opensanctions" dir="ltr" autoComplete="off" value={osKey} onChange={(event) => setOsKey(event.target.value)} /></Field>
        <p className="text-xs text-crimson-900/60">{t.verifyKeysHint}</p>
      </section>

      <OcrDebugPanel />

      <Button onClick={() => void save()}>{t.saveSettings}</Button>

      <section className="space-y-3 rounded-3xl bg-white p-4">
        <h2 className="font-serif text-2xl">{t.backup}</h2>
        <p className="text-sm leading-6 text-crimson-900/70">{t.backupHint}</p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={includePdfs} onChange={(event) => setIncludePdfs(event.target.checked)} />
          {t.includePdfs}
        </label>
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => void backup()}>{t.backup}</Button>
          <label className="inline-flex min-h-11 cursor-pointer items-center rounded-xl border border-crimson-900/15 bg-white px-4 text-sm font-semibold">
            {t.restore}
            <input type="file" accept="application/json" className="hidden" onChange={(event) => void restore(event.target.files?.[0] ?? null)} />
          </label>
        </div>
      </section>
    </div>
  );
}
