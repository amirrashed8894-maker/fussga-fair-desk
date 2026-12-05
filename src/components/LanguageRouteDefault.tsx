import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { resolveUiLang, useI18n } from "../lib/i18n";
import { useProfile } from "../lib/profile";

/**
 * Keep the user's toggle choice after navigation and reloads when that language is
 * allowed on the current screen. Levent's flow defaults to English (and may offer TR);
 * Amir's and Rana's pages, and every other screen, default to Arabic and offer AR/EN only.
 */
export function LanguageRouteDefault() {
  const location = useLocation();
  const { lang, setLang } = useI18n();
  const { profile } = useProfile();
  const last = useRef<string>("");
  useEffect(() => {
    const next = resolveUiLang({ path: location.pathname, search: location.search }, profile);
    const key = `${location.pathname}?${location.search}|${profile ?? ""}|${next}`;
    if (last.current === key && lang === next) return;
    last.current = key;
    if (lang !== next) setLang(next);
  }, [location.pathname, location.search, profile, lang, setLang]);
  return null;
}
