import { isFallbackStore } from "../lib/lsStore";
import { useEffect, useState } from "react";
import { flushPendingSaves, getDbState, installDbHandlers, readPending, subscribeDbState } from "../lib/saveStore";
import { useI18n } from "../lib/i18n";

/** Shows DB multi-tab warnings and retries saves that are waiting in the localStorage pending queue. */
export function DbStatusBanner() {
  const { lang } = useI18n();
  const [dbState, setDbState] = useState(getDbState);
  const [pending, setPending] = useState(() => readPending().length);

  useEffect(() => {
    installDbHandlers();
    const unsub = subscribeDbState(() => setDbState(getDbState()));
    const retry = () => { void flushPendingSaves().then((left) => setPending(left)); };
    retry();
    const timer = window.setInterval(retry, 30000);
    window.addEventListener("online", retry);
    document.addEventListener("visibilitychange", retry);
    return () => {
      unsub();
      window.clearInterval(timer);
      window.removeEventListener("online", retry);
      document.removeEventListener("visibilitychange", retry);
    };
  }, []);

  const text = {
    blocked: {
      ar: "قاعدة البيانات مقفلة بواسطة تبويب قديم مفتوح. أغلق التبويبات الأخرى لهذا الموقع ثم أعد تحميل الصفحة.",
      en: "The database is locked by another open tab. Close the other tabs of this site, then reload.",
      tr: "Veritabanı başka bir açık sekme tarafından kilitlendi. Bu sitenin diğer sekmelerini kapatın ve yeniden yükleyin.",
    },
    version: {
      ar: "تم تحديث قاعدة البيانات في تبويب آخر. أعد تحميل هذه الصفحة.",
      en: "The database was updated in another tab. Please reload this page.",
      tr: "Veritabanı başka bir sekmede güncellendi. Lütfen bu sayfayı yeniden yükleyin.",
    },
    pending: {
      ar: `يوجد ${pending} عميل محفوظ مؤقتًا على الجهاز في انتظار الحفظ في قاعدة البيانات. ستتم المحاولة تلقائيًا.`,
      en: `${pending} client(s) are saved temporarily on this device, waiting for the database. Retrying automatically.`,
      tr: `${pending} müşteri bu cihazda geçici olarak kayıtlı, veritabanını bekliyor. Otomatik olarak yeniden denenecek.`,
    },
  };
  const l = lang === "ar" ? "ar" : lang === "tr" ? "tr" : "en";
  const limited = isFallbackStore || (() => {
    try { return typeof WebAssembly === "undefined" || typeof Worker === "undefined"; } catch { return true; }
  })();
  const [limitedDismissed, setLimitedDismissed] = useState(() => {
    try { return sessionStorage.getItem("fussga-limited-banner") === "1"; } catch { return false; }
  });
  const limitedText = {
    ar: "وضع القفل (Lockdown) شغال، البرنامج شغال بوضع احتياطي.",
    en: "Lockdown Mode is on: the app runs in fallback mode. Your data is saved on this device; if you can, open it in normal Safari.",
    tr: "Kilit Modu (Lockdown) açık: uygulama yedek modda çalışıyor. Verileriniz bu cihaza kaydedilir; mümkünse normal Safari'de açın.",
  };
  if (!dbState.blocked && !dbState.versionChanged && !pending && !(limited && !limitedDismissed)) return null;
  return (
    <div className="space-y-1 px-3 pt-2" data-testid="db-status-banner">
      {dbState.blocked && <p className="rounded-xl bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-900">{text.blocked[l]}</p>}
      {dbState.versionChanged && (
        <p className="rounded-xl bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-900">
          {text.version[l]}{" "}
          <button type="button" className="underline" onClick={() => window.location.reload()}>↻</button>
        </p>
      )}
      {pending > 0 && <p className="rounded-xl bg-sky-50 px-3 py-2 text-sm font-semibold text-sky-900">{text.pending[l]}</p>}
      {limited && !limitedDismissed && (
        <p className="flex items-start justify-between gap-2 rounded-xl bg-amber-100 px-3 py-2 text-sm font-semibold text-amber-900" data-testid="limited-mode-banner">
          <span>{limitedText[l]}</span>
          <button type="button" aria-label="close" className="px-1" onClick={() => { setLimitedDismissed(true); try { sessionStorage.setItem("fussga-limited-banner", "1"); } catch { /* ignore */ } }}>×</button>
        </p>
      )}
    </div>
  );
}
