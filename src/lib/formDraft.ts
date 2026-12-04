import type { OrderLine } from "./types";

/** Autosaved client-form draft in localStorage, so a reload / app update never loses a half-filled form. */
export type FormDraftRecord = {
  draft: Record<string, unknown>;
  lines: OrderLine[];
  front?: string | null;
  back?: string | null;
  savedAt: number;
};

const PREFIX = "fussga-form-draft:";

export function formDraftKey(fairId: string, clientId: string | undefined, by: string | null) {
  return `${PREFIX}${fairId}:${clientId ?? `new:${by ?? ""}`}`;
}

export function readFormDraft(key: string): FormDraftRecord | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as FormDraftRecord) : null;
  } catch {
    return null;
  }
}

export function writeFormDraft(key: string, record: FormDraftRecord): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(record));
    return true;
  } catch {
    // Quota: keep the text, drop photos.
    try {
      localStorage.setItem(key, JSON.stringify({ ...record, front: null, back: null }));
      return true;
    } catch {
      return false;
    }
  }
}

export function clearFormDraft(key: string) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}
