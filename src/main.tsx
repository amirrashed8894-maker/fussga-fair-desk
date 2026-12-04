import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import App from "./App";
import { ensureSeed } from "./lib/seed";
import { installFallbackPersistence, migrateFallbackToIndexedDb, restoreFallbackStore } from "./lib/lsStore";
import { flushPendingSaves } from "./lib/saveStore";
import "./index.css";

function Boot() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // Never keep the user on the splash screen: show the app after 1.5 s even if IndexedDB is slow.
    const timer = window.setTimeout(() => setReady(true), 1500);
    (async () => {
      await restoreFallbackStore();
      installFallbackPersistence();
      await migrateFallbackToIndexedDb();
      await flushPendingSaves().catch(() => 0);
      await ensureSeed();
    })()
      .catch((error) => console.warn("[seed]", error))
      .finally(() => {
        window.clearTimeout(timer);
        setReady(true);
      });
    return () => window.clearTimeout(timer);
  }, []);
  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-crimson-800 font-serif text-4xl text-gold-300">
        FUSSGA
      </div>
    );
  }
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
