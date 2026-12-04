import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { readManualLang, routeDefaultLang, useI18n } from "../lib/i18n";

/**
 * Language rules:
 * - Entering Levent's page/flow (#/levent, ?by=levent) switches to English.
 * - Elsewhere the user's manual toggle choice is kept (across navigation and reloads) until changed again;
 *   with no manual choice the default is Arabic.
 */
export function LanguageRouteDefault() {
  const location = useLocation();
  const { setLang } = useI18n();
  const lastKey = useRef<string | null>(null);
  const wasLevent = useRef<boolean | null>(null);
  useEffect(() => {
    const key = `${location.pathname}?${location.search.replace(/^\?/, "")}`;
    if (lastKey.current === key) return;
    lastKey.current = key;
    const isLevent = routeDefaultLang({ path: location.pathname, search: location.search }) === "en";
    if (isLevent) {
      if (wasLevent.current !== true) setLang("en");
    } else if (wasLevent.current === true || wasLevent.current === null) {
      setLang(readManualLang() ?? "ar");
    }
    wasLevent.current = isLevent;
  }, [location.pathname, location.search, setLang]);
  return null;
}
