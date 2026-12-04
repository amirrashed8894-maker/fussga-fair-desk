import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { routeDefaultLang, useI18n } from "../lib/i18n";

/** Applies the per-route default language on navigation (Levent: English, everything else: Arabic). */
export function LanguageRouteDefault() {
  const location = useLocation();
  const { setLang } = useI18n();
  const lastKey = useRef<string | null>(null);
  useEffect(() => {
    const key = `${location.pathname}?${location.search.replace(/^\?/, "")}`;
    if (lastKey.current === key) return;
    lastKey.current = key;
    setLang(routeDefaultLang({ path: location.pathname, search: location.search }));
  }, [location.pathname, location.search, setLang]);
  return null;
}
