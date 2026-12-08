import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../lib/i18n";
import { clientPhones } from "../lib/phones";
import { downloadBlob } from "../lib/images";
import { useProfile, type ProfileId } from "../lib/profile";
import type { Client } from "../lib/types";
import {
  canvasToPngBlob,
  renderWelcomeCanvas,
  senderDisplayName,
  welcomeFileName,
} from "../lib/welcomeCard";

const WA_ICON = "M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm0 18.15h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.42 5.83c0 4.54-3.7 8.23-8.24 8.23zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28z";

export function WaIcon({ className = "h-5 w-5" }: { className?: string }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" className={`${className} fill-current`}><path d={WA_ICON} /></svg>;
}

function canCopyImage(): boolean {
  try {
    return typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function";
  } catch {
    return false;
  }
}

type Prepared = { blob: Blob; url: string; file: File | null; revoke: boolean };

function canShareFile(file: File | null): boolean {
  if (!file) return false;
  try {
    const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
    return typeof nav.share === "function" && typeof nav.canShare === "function" && nav.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/**
 * "Send WhatsApp welcome": a big button at the bottom of the client page. Opens a sheet with the welcome image
 * (design 2, drawn on a canvas, sender = the open profile) and two steps: share/save the image, then open the client's
 * own WhatsApp chat (wa.me/<number>) with the English message ready.
 */
export function WelcomeSender({ client }: { client: Client }) {
  const { t } = useI18n();
  const { profile } = useProfile();
  const sender: ProfileId = profile ?? client.createdBy ?? "amir";
  const phones = useMemo(() => clientPhones(client), [client.phone, client.mobile, client.whatsapp, client.country]); // eslint-disable-line react-hooks/exhaustive-deps
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<"preparing" | "ready" | "error">("preparing");
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [pick, setPick] = useState(0);
  const [result, setResult] = useState<"" | "share" | "clipboard" | "download">("");
  const [shareProblem, setShareProblem] = useState(false);
  const preparedRef = useRef<Prepared | null>(null);

  const input = useMemo(() => ({ name: client.fullName, company: client.company, sender }), [client.fullName, client.company, sender]);
  const phone = phones[Math.min(pick, phones.length - 1)];
  // Build 20k: the chat link carries NO text. The welcome card image is what gets sent.
  const waHref = phone ? `https://wa.me/${phone.e164.replace(/\D/g, "")}` : "#";
  const fileName = welcomeFileName(input);
  const shareOk = canShareFile(prepared?.file ?? null) && !shareProblem;
  const clipOk = canCopyImage();

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setPhase("preparing");
    setPrepared(null);
    setResult("");
    setShareProblem(false);
    void (async () => {
      try {
        const canvas = await renderWelcomeCanvas(input);
        const blob = await canvasToPngBlob(canvas);
        let url = "";
        let revoke = false;
        try { url = URL.createObjectURL(blob); revoke = true; } catch { url = canvas.toDataURL("image/png"); }
        let file: File | null = null;
        try { file = new File([blob], fileName, { type: "image/png" }); } catch { file = null; }
        const next = { blob, url, file, revoke };
        if (!alive) { if (revoke) URL.revokeObjectURL(url); return; }
        preparedRef.current = next;
        setPrepared(next);
        setPhase("ready");
      } catch {
        if (alive) setPhase("error");
      }
    })();
    return () => {
      alive = false;
      const p = preparedRef.current;
      if (p?.revoke) { try { URL.revokeObjectURL(p.url); } catch { /* ignore */ } }
      preparedRef.current = null;
    };
  }, [open, input, fileName]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeModal(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [open]);

  /**
   * Build 20k: send the welcome CARD IMAGE itself (no text message).
   * 1) Web Share with the image file only (no text/title/url, otherwise WhatsApp may send text instead of the image);
   * 2) copy the image to the clipboard and open the client's chat (wa.me, no text) so it can be pasted and sent;
   * 3) download the image, then open the chat.
   */
  async function onSend() {
    const file = prepared?.file;
    const blob = prepared?.blob;
    if (!blob) return;
    setResult("");
    if (shareOk && file) {
      try {
        await (navigator as Navigator).share({ files: [file] });
        setResult("share");
        return;
      } catch (error) {
        if ((error as Error)?.name === "AbortError") return;
        setShareProblem(true); // fall through to the clipboard / download paths
      }
    }
    if (clipOk && phone) {
      let win: Window | null = null;
      try { win = window.open("", "_blank"); } catch { win = null; }
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        setResult("clipboard");
        if (win) win.location.href = waHref; else window.location.href = waHref;
        return;
      } catch {
        try { win?.close(); } catch { /* ignore */ }
      }
    }
    downloadBlob(blob, fileName);
    setResult("download");
    if (phone) {
      let win: Window | null = null;
      try { win = window.open(waHref, "_blank"); } catch { win = null; }
      if (!win) window.setTimeout(() => { window.location.href = waHref; }, 400);
    }
  }

  function closeModal() {
    setOpen(false);
    setPrepared(null);
    setPhase("preparing");
    setResult("");
    setShareProblem(false);
  }

  const disabled = phones.length === 0;
  const senderName = senderDisplayName(sender);

  return (
    <section className="space-y-2" data-testid="welcome-section">
      <button
        type="button"
        data-testid="welcome-open"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="flex min-h-14 w-full items-center justify-center gap-3 rounded-2xl bg-[#25D366] px-4 py-3 text-base font-bold text-white shadow-lg shadow-emerald-900/20 transition hover:brightness-95 disabled:cursor-not-allowed disabled:bg-gray-300 disabled:text-gray-500 disabled:shadow-none"
      >
        <WaIcon className="h-6 w-6" />
        {t.welcomeBtn}
      </button>
      {disabled && <p data-testid="welcome-nophone" className="text-center text-xs font-semibold text-crimson-800">{t.welcomeNoPhone}</p>}

      {open && createPortal(
        <div className="fixed inset-0 z-[70] overflow-y-auto bg-black/60 p-3" role="dialog" aria-modal="true" data-testid="welcome-modal" onClick={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
          <div className="mx-auto my-2 w-full max-w-md space-y-3 rounded-3xl bg-white p-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-serif text-2xl text-crimson-800">{t.welcomeTitle}</h2>
                <p className="text-xs text-crimson-900/60">{t.welcomeFrom}: <bdi>{senderName}</bdi></p>
              </div>
              <button type="button" onClick={closeModal} data-testid="welcome-close" className="min-h-10 shrink-0 rounded-xl border border-crimson-900/15 px-3 text-sm font-semibold text-crimson-800">{t.welcomeClose}</button>
            </div>

            {phase === "preparing" && <p data-testid="welcome-preparing" className="rounded-2xl bg-cream p-6 text-center text-sm text-crimson-900/70">{t.welcomePreparing}</p>}
            {phase === "error" && <p data-testid="welcome-error" className="rounded-2xl bg-cream p-3 text-sm font-semibold text-crimson-800">{t.welcomeFailed}</p>}
            {phase === "ready" && prepared && (
              <img data-testid="welcome-image" src={prepared.url} alt="" className="w-full rounded-2xl border border-gold-400/50 shadow" width={1080} height={1350} />
            )}

            <div className="rounded-2xl bg-cream p-3">
              <p className="mb-1 text-xs font-semibold text-crimson-900/60">{t.welcomePickPhone}</p>
              {phones.length > 1 ? (
                <div className="space-y-1" role="radiogroup">
                  {phones.map((p, i) => (
                    <label key={p.e164} className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm ${i === pick ? "border-[#25D366] bg-white" : "border-transparent"}`}>
                      <input type="radio" name="welcome-phone" checked={i === pick} onChange={() => setPick(i)} data-testid={`welcome-phone-${i}`} />
                      <bdi dir="ltr" className="font-semibold">{p.display}</bdi>
                      {!p.certain && <span className="text-[11px] font-semibold text-amber-700">⚠ {t.welcomeUnsure}</span>}
                    </label>
                  ))}
                </div>
              ) : phone ? (
                <p className="text-sm font-semibold"><bdi dir="ltr" data-testid="welcome-phone-single">{phone.display}</bdi>{!phone.certain && <span className="ms-2 text-[11px] text-amber-700">⚠ {t.welcomeUnsure}</span>}</p>
              ) : null}
            </div>

            <div className="space-y-2">
              <button
                type="button"
                data-testid="welcome-send"
                disabled={phase !== "ready" || !phone}
                onClick={() => void onSend()}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] px-4 py-3 text-base font-bold text-white shadow-lg disabled:opacity-50"
              >
                <WaIcon className="h-5 w-5" />
                <span>{t.welcomeBtn}</span>
              </button>
              {result && (
                <p data-testid="welcome-result" data-path={result} role="status" className="rounded-2xl bg-cream p-3 text-sm font-semibold text-crimson-800">
                  {result === "share" ? t.welcomeResultShare : result === "clipboard" ? t.welcomeResultClipboard : t.welcomeResultDownload}
                </p>
              )}
              <p className="text-xs text-crimson-900/60">{shareOk ? t.welcomeHintShare : clipOk ? t.welcomeHintClipboard : t.welcomeHintDownload}</p>
              <div className="flex gap-2">
                <a data-testid="welcome-download" href={prepared?.url ?? "#"} download={fileName} className={`flex min-h-11 flex-1 items-center justify-center rounded-xl border border-crimson-900/15 px-3 text-sm font-semibold text-crimson-800 ${phase !== "ready" ? "pointer-events-none opacity-50" : ""}`}>
                  {t.welcomeStep1Save}
                </a>
                <a data-testid="welcome-wa-link" href={waHref} target="_blank" rel="noopener noreferrer" aria-disabled={!phone} className="flex min-h-11 flex-1 items-center justify-center rounded-xl border border-crimson-900/15 px-3 text-sm font-semibold text-crimson-800">
                  {t.welcomeOpenChat}
                </a>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </section>
  );
}

