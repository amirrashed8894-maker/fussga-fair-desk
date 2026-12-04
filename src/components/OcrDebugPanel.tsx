import { useEffect, useState } from "react";
import { clearOcrLog, deviceSummary, formatOcrLog, getOcrLog, subscribeOcrLog } from "../lib/ocrDebug";
import { useI18n } from "../lib/i18n";

/** Collapsed, copyable OCR debug log for diagnosing card reading on phones. */
export function OcrDebugPanel() {
  const { t } = useI18n();
  const [, force] = useState(0);
  const [copied, setCopied] = useState(false);
  useEffect(() => subscribeOcrLog(() => force((n) => n + 1)), []);
  const text = `${deviceSummary()}\n\n${formatOcrLog(getOcrLog()) || "(no OCR activity yet)"}`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
  return (
    <details className="rounded-3xl bg-white p-4" data-testid="ocr-debug">
      <summary className="cursor-pointer font-semibold text-crimson-800">{t.ocrDebugShow}</summary>
      <p className="mt-2 text-xs text-crimson-900/60">{t.ocrDebugHint}</p>
      <pre dir="ltr" className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl bg-cream p-3 text-left text-[11px] leading-4" data-testid="ocr-debug-log">{text}</pre>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={() => void copy()} className="rounded-xl bg-crimson-800 px-3 py-2 text-sm font-semibold text-gold-100">{copied ? t.ocrDebugCopied : t.ocrDebugCopy}</button>
        <button type="button" onClick={() => clearOcrLog()} className="rounded-xl border border-crimson-900/15 px-3 py-2 text-sm font-semibold">{t.ocrDebugClear}</button>
      </div>
    </details>
  );
}
