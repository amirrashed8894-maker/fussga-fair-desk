import { Link, useLocation, useMatch, useNavigate } from "react-router-dom";
import { useEffect, useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Logo } from "./Logo";
import { featuredFairId } from "../lib/fairs";
import { db } from "../lib/db";
import { useI18n, writeManualLang } from "../lib/i18n";
import { languagesForContext } from "../lib/localeText";
import { PROFILE_ORDER, profileInfo, teamPhoto, useProfile, type ProfileId } from "../lib/profile";
import type { Lang } from "../lib/types";
import { FlagPair } from "./Flags";

const langLabel: Record<Lang, string> = { en: "EN", ar: "عربي", tr: "TR" };

type IconName = "home" | "star" | "clients" | "catalog" | "reports" | "settings";

function Icon({ name, className = "h-5 w-5" }: { name: IconName; className?: string }) {
  const common = { className, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (name) {
    case "home":
      return <svg {...common}><path d="M3 11.5 12 4l9 7.5" /><path d="M5.5 10v9.5h13V10" /></svg>;
    case "star":
      return <svg {...common}><path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9l-5.3 2.8 1.1-5.9-4.3-4.1 5.9-.8z" /></svg>;
    case "clients":
      return <svg {...common}><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" /><circle cx="17" cy="9" r="2.4" /><path d="M16 14.6c2.3.2 4 1.8 4.5 4.4" /></svg>;
    case "catalog":
      return <svg {...common}><path d="M4 7.5 12 3.5l8 4-8 4z" /><path d="M4 12l8 4 8-4" /><path d="M4 16.5l8 4 8-4" /></svg>;
    case "reports":
      return <svg {...common}><path d="M7 3.5h7l4 4v13H7z" /><path d="M14 3.5v4h4" /><path d="M10 12h5M10 15.5h5" /></svg>;
    case "settings":
      return <svg {...common}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>;
  }
}

function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useI18n();
  const { profile } = useProfile();
  const location = useLocation();
  const languages = languagesForContext(location.pathname, location.search, profile);
  return (
    <div
      dir="ltr"
      data-testid="lang-toggle"
      className={`inline-flex items-center rounded-full border border-gold-300/50 bg-crimson-950/80 p-0.5 shadow-sm ${compact ? "text-xs" : "text-sm"}`}
      role="group"
      aria-label="Language"
    >
      {languages.map((code) => (
        <button
          key={code}
          type="button"
          data-testid={`lang-${code}`}
          aria-pressed={lang === code}
          onClick={() => { writeManualLang(code); setLang(code); }}
          className={`inline-flex min-h-11 items-center justify-center rounded-full font-semibold transition ${languages.length > 2 ? "min-w-10 px-2" : "min-w-11 px-2.5 min-[400px]:px-3"} ${lang === code ? "bg-gold-300 text-crimson-950" : "text-gold-100/90 hover:text-white"}`}
        >
          {compact && code === "ar" ? "AR" : langLabel[code]}
        </button>
      ))}
    </div>
  );
}

function ProfileSwitcher({ onNavigate }: { onNavigate?: () => void }) {
  const { t, lang } = useI18n();
  const { profile } = useProfile();
  return (
    <div className="space-y-1.5">
      <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-gold-300/80">{t.activeProfile}</p>
      {PROFILE_ORDER.map((id) => {
        const info = profileInfo[id];
        const active = profile === id;
        return (
          <Link
            key={id}
            to={`/${id}`}
            onClick={onNavigate}
            className={`flex items-center gap-3 rounded-2xl px-3 py-2 transition ${active ? "bg-gold-300/15 ring-1 ring-gold-300/60" : "hover:bg-white/5"}`}
          >
            <span className="flex -space-x-2 rtl:space-x-reverse">
              {info.photos.map((photo) => (
                <img key={photo} src={teamPhoto(photo)} alt="" className="h-8 w-8 rounded-full border-2 border-crimson-900 object-cover" />
              ))}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-gold-100">{lang === "ar" ? info.nameAr : info.nameEn}</span>
              <span className="block text-[11px] text-gold-200/70">{info.langs}</span>
            </span>
            {active && <span className="h-2 w-2 rounded-full bg-gold-300" aria-hidden="true" />}
          </Link>
        );
      })}
    </div>
  );
}

function NavItems({ featuredId, onNavigate }: { featuredId: string; onNavigate?: () => void }) {
  const { t } = useI18n();
  const location = useLocation();
  const path = location.pathname;
  const items: { to: string; label: string; icon: IconName; active: boolean }[] = [
    { to: "/", label: t.home, icon: "home", active: path === "/" },
    { to: `/fair/${featuredId}`, label: t.foodAfrica, icon: "star", active: path === `/fair/${featuredId}` },
    { to: "/clients", label: t.clients, icon: "clients", active: path === "/clients" },
    { to: `/fair/${featuredId}/catalog`, label: t.productsCatalog, icon: "catalog", active: path.endsWith("/catalog") },
    { to: `/fair/${featuredId}/reports`, label: t.reports, icon: "reports", active: path.endsWith("/reports") },
    { to: "/settings", label: t.settings, icon: "settings", active: path === "/settings" },
  ];
  return (
    <nav className="space-y-1">
      {items.map((item) => (
        <Link
          key={item.label}
          to={item.to}
          onClick={onNavigate}
          aria-current={item.active ? "page" : undefined}
          className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition ${item.active ? "bg-gold-300 text-crimson-950 shadow-sm" : "text-gold-100/90 hover:bg-white/10"}`}
        >
          <Icon name={item.icon} />
          <span>{item.label}</span>
        </Link>
      ))}
    </nav>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  const fair = useMatch("/fair/:fairId/*");
  const fairId = fair?.params.fairId;
  const onForm = /\/client\/new$|\/edit$/.test(location.pathname);
  const fairs = useLiveQuery(() => db.fairs.toArray().catch(() => []), []);
  const featuredId = featuredFairId(fairs ?? []);
  const clientFairId = fairId || featuredId;
  const { profile } = useProfile();
  const [online, setOnline] = useState(navigator.onLine);
  const [drawer, setDrawer] = useState(false);
  // Build 20j: every page change starts at the top, under the sticky header (after a save the old scroll
  // position used to leave the new page's title cut off).
  useEffect(() => {
    try { window.scrollTo(0, 0); } catch { /* ignore */ }
  }, [location.pathname]);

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

  useEffect(() => { setDrawer(false); }, [location.pathname]);

  const isHome = location.pathname === "/";
  const backTarget = fairId && location.pathname !== `/fair/${fairId}` ? `/fair/${fairId}` : profile ? `/${profile}` : "/";
  const newClientTo = `/fair/${clientFairId}/client/new${profile ? `?by=${profile}` : ""}`;
  const profileName = profile ? profileInfo[profile] : null;

  return (
    <div className="min-h-screen bg-[#F8F3EA]">
      {/* Fixed right sidebar (desktop / tablet) — stays on the right in RTL and LTR */}
      <aside dir="ltr" className="fixed inset-y-0 right-0 z-40 hidden w-72 flex-col bg-gradient-to-b from-crimson-900 to-crimson-950 px-4 py-5 text-gold-100 shadow-2xl lg:flex" style={{ paddingTop: "calc(env(safe-area-inset-top) + 1rem)" }}>
        <div className="mb-4 flex justify-end"><LanguageToggle /></div>
        <div dir="auto">
          <Link to="/" aria-label={t.home} className="block px-2 pb-5"><Logo /></Link>
          <div className="mb-5"><NavItems featuredId={featuredId} /></div>
          <ProfileSwitcher />
        </div>
      </aside>

      {/* Mobile drawer from the right */}
      <div className={`fixed inset-0 z-50 lg:hidden ${drawer ? "" : "pointer-events-none"}`} aria-hidden={!drawer}>
        <div
          className={`absolute inset-0 bg-crimson-950/50 backdrop-blur-[2px] transition-opacity duration-300 ${drawer ? "opacity-100" : "opacity-0"}`}
          onClick={() => setDrawer(false)}
        />
        <aside
          dir="ltr"
          className={`absolute inset-y-0 right-0 flex w-[82%] max-w-xs flex-col bg-gradient-to-b from-crimson-900 to-crimson-950 px-4 pb-6 text-gold-100 shadow-2xl transition-transform duration-300 ease-out ${drawer ? "translate-x-0" : "translate-x-full"}`}
          style={{ paddingTop: "calc(env(safe-area-inset-top) + 1rem)" }}
        >
          <div dir="auto" className="flex h-full flex-col">
            <div className="flex items-center gap-2 px-2 pb-5">
              <Logo />
              <div className="ms-auto flex items-center gap-2">
                {drawer ? <LanguageToggle compact /> : null}
                <button type="button" aria-label={t.closeMenu} onClick={() => setDrawer(false)} className="flex h-11 w-11 items-center justify-center rounded-full border border-gold-300/40 text-xl">×</button>
              </div>
            </div>
            <NavItems featuredId={featuredId} onNavigate={() => setDrawer(false)} />
            <div className="mt-5"><ProfileSwitcher onNavigate={() => setDrawer(false)} /></div>
          </div>
        </aside>
      </div>

      <div className="lg:pr-72">
        <header className="app-chrome sticky top-0 z-30 border-b border-crimson-900/10 bg-crimson-800/95 text-gold-100 backdrop-blur" style={{ paddingTop: "env(safe-area-inset-top)" }}>
          <div dir="ltr" className="mx-auto flex max-w-4xl items-center gap-2 px-3 py-3 min-[400px]:gap-3 min-[400px]:px-4">
            {!isHome ? (
              <button
                type="button"
                onClick={() => navigate(backTarget)}
                className="shrink-0 rounded-full border border-gold-300/40 px-2.5 py-1 text-xs font-semibold min-[400px]:px-3"
              >
                {t.back}
              </button>
            ) : null}
            {/* Logo always visible; flags sit beside it (never replace it). */}
            <div className="flex shrink-0 items-center gap-2 lg:hidden">
              <Link to="/" className="shrink-0" aria-label={t.home}>
                <Logo compact={!isHome} />
              </Link>
            </div>
            {profileName && (
              <Link to={`/${profile}`} className="hidden items-center gap-2 rounded-full bg-white/10 px-2 py-1 text-xs font-semibold lg:inline-flex">
                <img src={teamPhoto(profileName.photos[0])} alt="" className="h-6 w-6 rounded-full object-cover" />
                {profileName.nameEn} · {profileName.langs}
              </Link>
            )}
            <div className="ms-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
              {/* Non-home pages have a Back button: hide header flags on narrow phones (hero keeps its flags). */}
              <FlagPair size="h-4 sm:h-5" className="me-0.5 hidden lg:inline-flex" />
              <button
                type="button"
                aria-label={t.menu}
                aria-expanded={drawer}
                onClick={() => setDrawer(true)}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-gold-300/50 lg:hidden"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
              </button>
              <div className="lg:hidden"><LanguageToggle compact /></div>
            </div>
          </div>
          <div className="bg-crimson-950/40 px-4 py-1 text-center text-[11px] tracking-wide text-gold-200">
            {online ? t.online : t.offline}
          </div>
        </header>

        <main className="mx-auto max-w-4xl px-4 py-5 lg:pb-16" style={{ paddingBottom: "calc(11rem + env(safe-area-inset-bottom))" }}>{children}</main>
      </div>

      {/* Prominent New client FAB (mobile + desktop), hidden on the form itself */}
      {!onForm && clientFairId && !isHome && (
        // Desktop/tablet only: on phones the bottom tab bar already has the prominent New client button.
        <Link
          to={newClientTo}
          className="fixed z-30 hidden h-14 lg:flex items-center gap-2 rounded-full bg-gold-300 px-5 text-sm font-semibold text-crimson-950 shadow-xl shadow-crimson-950/30 transition hover:bg-gold-200 lg:bottom-8 lg:right-[19.5rem]"
          aria-label={t.newClient}
        >
          <span className="text-2xl leading-none">+</span>
          {t.newClient}
        </Link>
      )}

      {/* Bottom tab bar (mobile) */}
      {/* Hidden on the client form: the sticky Save bar takes the bottom there (no overlap, no gap). */}
      <nav
        className={`app-chrome fixed inset-x-0 bottom-0 z-30 border-t border-gold-400/30 bg-crimson-900/95 text-gold-100 backdrop-blur lg:hidden ${onForm ? "hidden" : ""}`}
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="mx-auto grid max-w-3xl grid-cols-5">
          <BottomTab to="/" label={t.home} icon="home" active={isHome} />
          <BottomTab to={`/${profile ?? "levent"}`} label={profile === "rana" ? profileInfo.rana.nameEn.split(" ")[0] : profile === "amir" ? "Amir" : "Levent"} icon="clients" active={PROFILE_ORDER.some((p) => location.pathname === `/${p}`)} />
          <Link to={newClientTo} className="relative flex flex-col items-center justify-end pb-2 text-[11px] font-semibold" aria-label={t.newClient}>
            <span className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-gold-300 text-3xl leading-none text-crimson-950 shadow-lg ring-4 ring-crimson-900">+</span>
            <span className="mt-1">{t.newClient}</span>
          </Link>
          <BottomTab to={`/fair/${featuredId}`} label={t.foodAfrica.replace(" 2026", "")} icon="star" active={location.pathname === `/fair/${featuredId}`} />
          <BottomTab to="/settings" label={t.settings} icon="settings" active={location.pathname === "/settings"} />
        </div>
      </nav>
    </div>
  );
}

function BottomTab({ to, label, icon, active }: { to: string; label: string; icon: IconName; active: boolean }) {
  return (
    <Link to={to} className={`flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] font-semibold ${active ? "text-gold-300" : "text-gold-100/80"}`}>
      <Icon name={icon} className="h-5 w-5" />
      <span className="truncate">{label}</span>
    </Link>
  );
}

export type { ProfileId };
