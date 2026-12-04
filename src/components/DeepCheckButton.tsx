import { useState } from "react";
import type { StoredBinary } from "../lib/binary";
import { deepCheckText, shareDeepCheck, useDeepCheckNumber, whatsappLink, type DeepCheckSummary } from "../lib/deepCheck";
import { useI18n } from "../lib/i18n";

/**
 * "Send to Amir for company check" — Web Share (card image + text) first, plus a direct wa.me link.
 */
export function DeepCheckButton({ summary, card, compact = false }: { summary: DeepCheckSummary; card: StoredBinary; compact?: boolean }) {
  const { t, lang } = useI18n();
  const number = useDeepCheckNumber();
  const [note, setNote] = useState("");
  const hasCard = card != null;
  const textWithCard = deepCheckText(summary, lang, { cardAttached: hasCard });
  const textForLink = textWithCard;
  const href = whatsappLink(number, textForLink);

  async function onShare() {
    const result = await shareDeepCheck(textWithCard, textForLink, card, number);
    setNote(
      result === "shared" ? t.deepCheckShared
        : result === "whatsapp" ? t.deepCheckWhatsappOpened
          : result === "copied" ? t.deepCheckCopied
            : result === "cancelled" ? ""
              : t.deepCheckFailed,
    );
  }

  const size = compact ? "min-h-10 px-3 text-xs" : "min-h-11 px-4 text-sm";
  return (
    <div className="flex flex-col gap-1" onClick={(event) => event.stopPropagation()}>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="deep-check-share"
          onClick={(event) => { event.preventDefault(); event.stopPropagation(); void onShare(); }}
          className={`inline-flex items-center gap-2 rounded-2xl bg-[#25D366] font-semibold text-white shadow-sm transition hover:brightness-95 ${size}`}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-current"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.25-1.38a9.9 9.9 0 0 0 4.79 1.22h.01c5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2zm0 18.15h-.01a8.2 8.2 0 0 1-4.19-1.15l-.3-.18-3.12.82.83-3.04-.2-.31a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24 2.2 0 4.27.86 5.82 2.42a8.18 8.18 0 0 1 2.42 5.83c0 4.54-3.7 8.23-8.24 8.23zm4.52-6.16c-.25-.12-1.47-.72-1.69-.81-.23-.08-.39-.12-.56.12-.17.25-.64.81-.78.97-.14.17-.29.19-.54.06-.25-.12-1.05-.39-1.99-1.23-.74-.66-1.23-1.47-1.38-1.72-.14-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.41-.42-.56-.43h-.48c-.17 0-.43.06-.66.31-.22.25-.86.85-.86 2.07 0 1.22.89 2.4 1.01 2.56.12.17 1.75 2.67 4.23 3.74.59.26 1.05.41 1.41.52.59.19 1.13.16 1.56.1.48-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.22-.16-.47-.28z" /></svg>
          {t.requestDeepCheck}
        </button>
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="deep-check-walink"
          onClick={(event) => event.stopPropagation()}
          className={`inline-flex items-center gap-1 rounded-2xl border border-[#25D366]/60 bg-white font-semibold text-emerald-800 ${size}`}
          dir="ltr"
        >
          WhatsApp +{number}
        </a>
      </div>
      {note && <p className="text-xs font-semibold text-crimson-800">{note}</p>}
    </div>
  );
}
