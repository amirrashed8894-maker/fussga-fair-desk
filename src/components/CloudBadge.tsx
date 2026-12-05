import { displayBuild } from "../lib/buildInfo";
import { useEffect, useState } from "react";
import { cloudStateFor, onCloudChange, readCloudQueue, readCloudStatus, type CloudItemState } from "../lib/cloud";
import { useI18n } from "../lib/i18n";

const TXT = {
  saved: { ar: "✓ تم الحفظ في السحابة", en: "✓ Saved to cloud", tr: "✓ Buluta kaydedildi" },
  pending: { ar: "☁ في انتظار الرفع للسحابة…", en: "☁ Waiting to upload to cloud…", tr: "☁ Buluta yüklenmeyi bekliyor…" },
  failed: { ar: "☁ لم يتم الرفع للسحابة بعد، ستتم إعادة المحاولة تلقائيًا", en: "☁ Not uploaded to cloud yet, will retry automatically", tr: "☁ Henüz buluta yüklenmedi, otomatik tekrar denenecek" },
} as const;

function useCloudTick() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const unsub = onCloudChange(() => setTick((n) => n + 1));
    const timer = window.setInterval(() => setTick((n) => n + 1), 2000);
    return () => { unsub(); window.clearInterval(timer); };
  }, []);
}

/** Build 20: per-client cloud state (client page after save). */
export function CloudBadge({ clientId }: { clientId: string }) {
  const { lang } = useI18n();
  useCloudTick();
  const state: CloudItemState = cloudStateFor(clientId);
  const l = (lang === "en" || lang === "tr" ? lang : "ar") as "ar" | "en" | "tr";
  const cls = state === "saved" ? "bg-emerald-50 text-emerald-800 border-emerald-200" : state === "failed" ? "bg-amber-50 text-amber-900 border-amber-200" : "bg-sky-50 text-sky-900 border-sky-200";
  return (
    <div role="status" data-testid="cloud-badge" data-cloud-state={state} className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${cls}`}>
      {TXT[state][l]}
    </div>
  );
}

function fmt(ts: number | undefined, lang: string) {
  if (!ts) return "—";
  try { return new Date(ts).toLocaleString(lang === "ar" ? "ar-EG" : lang === "tr" ? "tr-TR" : "en-GB", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }); } catch { return new Date(ts).toISOString(); }
}

const STATUS = {
  title: { ar: "حالة الحفظ", en: "Sync status", tr: "Senkronizasyon" },
  build: { ar: "رقم الإصدار", en: "Build", tr: "Sürüm" },
  connection: { ar: "الاتصال", en: "Connection", tr: "Bağlantı" },
  online: { ar: "متصل", en: "online", tr: "çevrimiçi" },
  offline: { ar: "غير متصل", en: "offline", tr: "çevrimdışı" },
  waiting: { ar: "في انتظار الرفع", en: "Waiting to upload", tr: "Yükleme bekleniyor" },
  savedClients: { ar: "العملاء المحفوظون", en: "Saved clients", tr: "Kayıtlı müşteriler" },
  lastUpload: { ar: "آخر رفع ناجح", en: "Last successful upload", tr: "Son başarılı yükleme" },
  lastDownload: { ar: "آخر مزامنة واردة", en: "Last download", tr: "Son indirme" },
  lastError: { ar: "آخر خطأ: ", en: "Last error: ", tr: "Son hata: " },
  syncNow: { ar: "مزامنة الآن", en: "Sync now", tr: "Şimdi senkronize et" },
  syncing: { ar: "جارٍ المزامنة…", en: "Syncing…", tr: "Senkronize ediliyor…" },
} as const;

function locale(lang: string): "ar" | "en" | "tr" {
  return lang === "en" || lang === "tr" ? lang : "ar";
}

/** Strip technical words so a raw error never shows 'cloud' / 'السحابة' / 'bulut' on Settings. */
function sanitizeStatusError(msg: string) {
  return msg
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/fussga-?cloud/gi, "sync")
    .replace(/\bclouds?\b/gi, "sync")
    .replace(/السحاب[ةه]?/g, "الحفظ")
    .replace(/bulut\w*/gi, "senkronizasyon")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Settings sync/save status + build number. No user-visible 'cloud'. */
export function CloudStatusPanel({ build }: { build: string }) {
  const { lang } = useI18n();
  useCloudTick();
  const st = readCloudStatus();
  const q = readCloudQueue();
  const l = locale(lang);
  const online = typeof navigator === "undefined" || navigator.onLine !== false;
  const [busy, setBusy] = useState(false);
  const err = st.lastError ? sanitizeStatusError(st.lastError) : "";
  return (
    <div className="rounded-3xl bg-white p-4 text-sm" data-testid="sync-status">
      <h2 className="mb-2 text-base font-semibold text-crimson-800">{STATUS.title[l]}</h2>
      <dl className="space-y-1">
        <div className="flex justify-between gap-3"><dt>{STATUS.build[l]}</dt><dd data-testid="build-number" className="font-mono">{displayBuild(build)}</dd></div>
        <div className="flex justify-between gap-3"><dt>{STATUS.connection[l]}</dt><dd>{online ? STATUS.online[l] : STATUS.offline[l]}</dd></div>
        <div className="flex justify-between gap-3"><dt>{STATUS.waiting[l]}</dt><dd>{q.length}</dd></div>
        <div className="flex justify-between gap-3"><dt>{STATUS.savedClients[l]}</dt><dd>{st.cloudClients ?? "—"}</dd></div>
        <div className="flex justify-between gap-3"><dt>{STATUS.lastUpload[l]}</dt><dd>{fmt(st.lastOkAt, lang)}</dd></div>
        <div className="flex justify-between gap-3"><dt>{STATUS.lastDownload[l]}</dt><dd>{fmt(st.lastPullAt, lang)}</dd></div>
        {err ? <div className="text-amber-800">{STATUS.lastError[l]}{err}</div> : null}
      </dl>
      <button
        type="button"
        data-testid="sync-now"
        className="mt-3 min-h-11 rounded-xl bg-crimson-800 px-4 text-sm font-semibold text-white disabled:opacity-50"
        disabled={busy}
        onClick={async () => { setBusy(true); try { const m = await import("../lib/cloud"); await m.syncCloud("settings"); await m.pullCloud("settings"); await m.migrateLocalToCloud(); } finally { setBusy(false); } }}
      >
        {busy ? STATUS.syncing[l] : STATUS.syncNow[l]}
      </button>
    </div>
  );
}
