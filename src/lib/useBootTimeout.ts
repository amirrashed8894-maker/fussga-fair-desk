import { useEffect, useState } from "react";

/**
 * Build 18 (P0 fix): pages must never stay on "جارٍ فتح فوسجا…" forever when the database
 * never answers (Lockdown Mode). After `ms` the page renders with whatever it has
 * (pending-queue clients from localStorage, static fairs/catalog) or an empty state.
 */
export const BOOT_TIMEOUT_MS = 2000;

export function useBootTimeout(ms = BOOT_TIMEOUT_MS): boolean {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setElapsed(true), ms);
    return () => window.clearTimeout(timer);
  }, [ms]);
  return elapsed;
}
