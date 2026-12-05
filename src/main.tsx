import "./lib/clonePolyfill";
import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import { ensureSeed } from "./lib/seed";
import { installFallbackPersistence, migrateFallbackToIndexedDb, restoreFallbackStore } from "./lib/lsStore";
import { flushPendingSaves } from "./lib/saveStore";
import { ocrLog } from "./lib/ocrDebug";
import { applyLocalTestPurge } from "./lib/testPurge";
try { applyLocalTestPurge(); } catch { /* ignore */ }
import "./index.css";

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: number | undefined;
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => { timer = window.setTimeout(() => reject(new Error(`TimeoutError: ${label} did not finish in ${ms / 1000}s`)), ms); }),
  ]).finally(() => { if (timer) window.clearTimeout(timer); });
}

/**
 * Build 18 (P0 fix): the app renders immediately. Storage restore, migration, pending-save flush and
 * seeding run in the background, each with a timeout; a stuck step is logged and skipped and can
 * never keep the user on a loading screen. Pages read the localStorage pending queue directly.
 */
function Boot() {
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const steps: [string, () => Promise<unknown>, number][] = [
        ["restore fallback store", () => restoreFallbackStore(), 6000],
        ["install fallback persistence", async () => installFallbackPersistence(), 2000],
        ["migrate fallback to IndexedDB", () => migrateFallbackToIndexedDb(), 6000],
        ["flush pending saves", () => flushPendingSaves(), 6000],
        ["seed", () => ensureSeed(), 8000],
      ];
      // Build 20: cloud sync runs independently of the local storage steps (plain fetch, works in Lockdown).
      void import("./lib/cloud").then((m) => m.startCloudSync()).catch((error) => ocrLog(`boot: cloud sync could not start ${String(error)}`));
      for (const [label, step, ms] of steps) {
        if (cancelled) return;
        try {
          await withTimeout(Promise.resolve().then(step), ms, label);
        } catch (error) {
          console.warn(`[boot] ${label} failed`, error);
          ocrLog(`boot: ${label} failed ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
        }
      }
    })().catch((error) => console.warn("[boot]", error));
    return () => { cancelled = true; };
  }, []);
  return (
    <HashRouter>
      <App />
    </HashRouter>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Boot />
  </StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  // Only reload when an already-controlling service worker is replaced by a new version.
  // On a first visit there is no controller yet; reloading there cancelled the in-flight sw.js load on WebKit.
  let hadController = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    if (sessionStorage.getItem("fussga-reloaded") === "1") return;
    sessionStorage.setItem("fussga-reloaded", "1");
    window.location.reload();
  });
  void import("virtual:pwa-register").then(({ registerSW }) => {
    registerSW({
      immediate: true,
      onRegisteredSW(_url, registration) {
        if (!registration) return;
        const refresh = () => { void registration.update(); };
        refresh();
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") refresh();
        });
      },
    });
  });
}
