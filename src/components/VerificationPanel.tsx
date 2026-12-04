import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { db } from "../lib/db";
import { useI18n } from "../lib/i18n";
import type { CompanyVerification, VerificationCheck } from "../lib/types";
import { deepLinks, runVerification, VERIFICATION_KEYS_SETTING, type VerificationKeys, type VerifyInput } from "../lib/verification";

const DOT: Record<string, string> = { ok: "bg-emerald-500", warn: "bg-amber-400", bad: "bg-red-600", unknown: "bg-gray-300", skipped: "bg-gray-200" };
const OVERALL: Record<CompanyVerification["overall"], string> = { green: "bg-emerald-600", yellow: "bg-amber-400", red: "bg-red-600", unknown: "bg-gray-400" };

export function useVerificationText() {
  const { t } = useI18n();
  const checkLabel = (id: VerificationCheck["id"]) =>
    id === "registry" ? t.verifyRegistry : id === "sanctions" ? t.verifySanctions : id === "domain_age" ? t.verifyDomainAge : id === "email_domain" ? t.verifyEmailDomain : t.verifyWebsite;
  const summaryText = (summary: string) => {
    const [code, ...rest] = summary.split(": ");
    const tail = rest.join(": ");
    const map: Record<string, string> = {
      no_key: t.verifyNoKey, offline: t.verifyOffline, unreachable: t.verifyUnreachable, bad_key: t.verifyBadKey, no_match: t.verifyNoMatch,
      no_domain: t.verifyNoDomain, no_email: t.verifyNoEmail, no_website: t.verifyNoWebsite, reachable: t.verifyReachable, not_found: t.verifyNotFound, no_rdap: t.verifyNoRdap, no_date: t.verifyNoDate,
      match: "✓", mismatch: t.verifyMismatch, free_mail: "Gmail/Yahoo…",
    };
    if (map[code]) return tail ? `${map[code]} ${tail}` : map[code];
    return summary;
  };
  const overallLabel = (o: CompanyVerification["overall"]) => (o === "green" ? t.verifyGreen : o === "yellow" ? t.verifyYellow : o === "red" ? t.verifyRed : t.verifyUnknown);
  return { checkLabel, summaryText, overallLabel };
}

export function VerificationPanel({ input, value, onChange }: { input: VerifyInput; value?: CompanyVerification; onChange: (v: CompanyVerification) => void }) {
  const { t, lang } = useI18n();
  const keys = useLiveQuery(async () => ((await db.settings.get(VERIFICATION_KEYS_SETTING))?.value as VerificationKeys | undefined) ?? {}, []);
  const [busy, setBusy] = useState(false);
  const { checkLabel, summaryText, overallLabel } = useVerificationText();
  const canRun = input.company.trim().length > 1 || Boolean(input.website?.trim()) || Boolean(input.emails?.trim());

  async function run() {
    setBusy(true);
    try {
      onChange(await runVerification(input, keys ?? {}));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-3 rounded-3xl bg-white p-4" data-testid="verification-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-serif text-2xl text-crimson-800">{t.verifyTitle}</h2>
        <button
          type="button"
          disabled={!canRun || busy}
          onClick={() => void run()}
          className="min-h-11 rounded-xl bg-crimson-800 px-4 text-sm font-semibold text-gold-100 disabled:opacity-50"
        >
          {busy ? t.verifyRunning : t.verifyRun}
        </button>
      </div>
      <p className="text-xs text-crimson-900/60">{t.verifyIntro}</p>
      {value && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className={`inline-block h-4 w-4 rounded-full ${OVERALL[value.overall]}`} aria-hidden />
            <span className="text-sm font-semibold">{t.verifyOverall}: {overallLabel(value.overall)}</span>
            <span className="ms-auto text-xs text-crimson-900/50" dir="ltr">{new Date(value.checkedAt).toLocaleString(lang === "ar" ? "ar-EG" : lang === "tr" ? "tr-TR" : "en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>
          </div>
          <ul className="divide-y divide-crimson-900/5 rounded-2xl border border-crimson-900/10">
            {value.checks.map((check) => (
              <li key={check.id} className="flex items-start gap-2 px-3 py-2 text-sm" data-check={check.id} data-status={check.status}>
                <span className={`mt-1.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full ${DOT[check.status]}`} aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{checkLabel(check.id)}</div>
                  <div className="break-words text-crimson-900/70">{summaryText(check.summary)}</div>
                </div>
                {check.sourceUrl && (
                  <a href={check.sourceUrl} target="_blank" rel="noopener noreferrer" className="shrink-0 text-xs font-semibold text-crimson-700 underline">{t.verifySource}</a>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <p className="mb-2 text-xs font-semibold text-crimson-900/70">{t.verifyLinks}</p>
        <div className="flex flex-wrap gap-1.5">
          {deepLinks(input).map((link) => (
            <a
              key={link.id}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className={`rounded-full border border-crimson-900/15 bg-cream px-3 py-1.5 text-xs font-semibold text-crimson-900 ${input.company.trim() ? "" : "pointer-events-none opacity-40"}`}
            >
              {link.label} ↗
            </a>
          ))}
        </div>
      </div>
      <p className="text-xs text-crimson-900/50">{t.verifyManualHint}</p>
    </section>
  );
}
