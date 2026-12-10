/** User-visible app version. Never includes the word "cloud". */
export const DISPLAY_BUILD = "2026-12-10-AL RASHED-20l";

/** Read the deploy marker and show it without the word "cloud". */
export function displayBuild(raw?: string | null): string {
  const fromMeta = typeof document !== "undefined"
    ? document.querySelector('meta[name="fussga-build"]')?.getAttribute("content")
    : null;
  const value = (raw ?? fromMeta ?? DISPLAY_BUILD).trim() || DISPLAY_BUILD;
  return value.replace(/-cloud-/gi, "-AL RASHED-");
}
