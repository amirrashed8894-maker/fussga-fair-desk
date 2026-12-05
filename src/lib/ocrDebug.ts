/** Copyable OCR debug log (kept in memory + localStorage) so a user can screenshot it from Settings. */
export type OcrLogEntry = { t: number; msg: string };

const KEY = "fussga-ocr-debug";
const MAX = 200;
let entries: OcrLogEntry[] = load();
const listeners = new Set<() => void>();

function load(): OcrLogEntry[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as OcrLogEntry[]) : [];
  } catch {
    return [];
  }
}

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(entries.slice(-MAX))); } catch { /* ignore */ }
}

export function ocrLog(msg: string) {
  entries = [...entries, { t: Date.now(), msg }].slice(-MAX);
  persist();
  listeners.forEach((fn) => fn());
}

export function getOcrLog(): OcrLogEntry[] {
  return entries;
}

export function clearOcrLog() {
  entries = [];
  persist();
  listeners.forEach((fn) => fn());
}

export function subscribeOcrLog(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function sanitizeVisibleLog(s: string): string {
  return s
    .replace(/fussga-?cloud/gi, "sync")
    .replace(/\bclouds?\b/gi, "sync")
    .replace(/السحاب[ةه]?/g, "الحفظ")
    .replace(/bulut\w*/gi, "senkronizasyon");
}

export function formatOcrLog(list: OcrLogEntry[] = entries): string {
  return list.map((e) => `${new Date(e.t).toLocaleTimeString("en-GB", { hour12: false })}  ${sanitizeVisibleLog(e.msg)}`).join("\n");
}

/** Device facts useful for diagnosing OCR on phones (no personal data). */
export function deviceSummary(): string {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return [
    `ua: ${navigator.userAgent}`,
    `worker: ${typeof Worker !== "undefined" ? "yes" : "NO"}`,
    `wasm: ${typeof WebAssembly !== "undefined" ? "yes" : "NO"}`,
    `online: ${navigator.onLine}`,
    `deviceMemory: ${nav.deviceMemory ?? "?"}`,
    `build: ${document.querySelector('meta[name="fussga-build"]')?.getAttribute("content") ?? "?"}`,
  ].join("\n");
}
