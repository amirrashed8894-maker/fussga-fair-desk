import { Link, useLocation, useMatch } from "react-router-dom";
import { useEffect, useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Logo } from "./Logo";
import { FOOD_AFRICA_ID } from "../data/officialFairs";
import { db } from "../lib/db";
import { useI18n } from "../lib/i18n";

export function Layout({ children }: { children: ReactNode }) {
  const { t, lang, setLang } = useI18n();
  const location = useLocation();
  const fair = useMatch("/fair/:fairId/*");
  const fairId = fair?.params.fairId;
  const onForm = /\/client\/new$|\/edit$/.test(location.pathname);
  const fairs = useLiveQuery(() => db.fairs.toArray(), []);
  const featuredId = fairs?.find((fair) => fair.id === FOOD_AFRICA_ID || fair.key === FOOD_AFRICA_ID)?.id
    ?? fairs?.[0]?.id;
  const clientFairId = fairId || featuredId;
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  return (
    <div className="min-h-screen bg-cream">
      <header className="app-chrome sticky top-0 z-30 bg-crimson-800 text-gold-100">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3">
          {location.pathname !== "/" ? (
            <Link to={fairId && location.pathname !== `/fair/${fairId}` ? `/fair/${fairId}` : "/"} className="rounded-full border border-gold-300/40 px-3 py-1 text-xs font-semibold">
              {t.back}
            </Link>
          ) : null}
          <Link to="/" className="min-w-0" aria-label={t.home}>
            <Logo compact={location.pathname !== "/"} />
          </Link>
          <div className="ms-auto flex items-center gap-2">
            <button
              type="button"
              className="min-h-10 rounded-full border border-gold-300/50 px-3 text-sm font-semibold"
              onClick={() => setLang(lang === "ar" ? "en" : "ar")}
            >
              {lang === "ar" ? "EN" : "عربي"}
            </button>
            <Link to="/settings" className="min-h-10 rounded-full border border-gold-300/50 px-3 py-2 text-sm font-semibold">
              {t.settings}
            </Link>
          </div>
        </div>
        <div className="bg-crimson-950/40 px-4 py-1 text-center text-[11px] tracking-wide text-gold-200">
          {online ? t.online : t.offline}
        </div>
      </header>
      <main className={`mx-auto max-w-3xl px-4 py-5 ${onForm ? "pb-28" : "pb-28"}`}>{children}</main>
      {!onForm && clientFairId && (
        <Link
          to={`/fair/${clientFairId}/client/new`}
          className="fixed bottom-20 end-4 z-40 flex h-14 items-center gap-2 rounded-full bg-gold-300 px-4 text-sm font-semibold text-crimson-950 shadow-lg"
          aria-label={t.newClient}
        >
          <span className="text-2xl leading-none">+</span>
          {t.newClient}
        </Link>
      )}
      {fairId && !onForm && (
        <nav className="app-chrome fixed inset-x-0 bottom-0 z-30 border-t border-gold-400/40 bg-crimson-900 text-gold-100">
          <div className="mx-auto grid max-w-3xl grid-cols-3">
            <Tab to={`/fair/${fairId}`} label={t.clients} />
            <Tab to={`/fair/${fairId}/catalog`} label={t.catalog} />
            <Tab to={`/fair/${fairId}/reports`} label={t.reports} />
          </div>
        </nav>
      )}
    </div>
  );
}

function Tab({ to, label }: { to: string; label: string }) {
  const { pathname } = useLocation();
  const active = pathname === to;
  return (
    <Link to={to} className={`px-2 py-3 text-center text-sm font-semibold ${active ? "bg-crimson-800 text-gold-300" : ""}`}>
      {label}
    </Link>
  );
}
