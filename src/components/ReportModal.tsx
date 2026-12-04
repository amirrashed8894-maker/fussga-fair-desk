import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { db, uid } from "../lib/db";
import { downloadBlob, slugFile } from "../lib/images";
import { toDataUrl } from "../lib/binary";
import { sheetsToPdf } from "../lib/pdf";
import type { ReportModel } from "../lib/report";
import { useI18n } from "../lib/i18n";
import { ReportView } from "./ReportView";
import { Button } from "./ui";

export function ReportModal({ model, onClose }: { model: ReportModel | null; onClose: () => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const fit = () => {
      const px = (210 / 25.4) * 96;
      setScale(Math.min(1, (window.innerWidth - 20) / px));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  const fileName = useMemo(() => {
    if (!model) return "FUSSGA.pdf";
    const who = model.variant === "levent" ? "Levent_EN-TR" : model.variant === "amir" ? "Amir_AR-EN" : "Rana_AR-EN";
    const fair = slugFile(model.fair.nameEn);
    const client = slugFile(model.client.company || model.client.fullName);
    return `FUSSGA_${fair}_${client}_${who}.pdf`;
  }, [model]);

  if (!model) return null;

  async function download() {
    if (!ref.current || !model) return;
    setBusy(true);
    setMessage("");
    try {
      const sheets = [...ref.current.querySelectorAll<HTMLElement>(".sheet")];
      const pdf = await sheetsToPdf(sheets);
      // Always hand the PDF to the user first; saving a copy must never block the download.
      downloadBlob(pdf, fileName);
      setMessage(t.pdfSaved);
      try {
        await db.reports.add({
        id: uid(),
        fairId: model.fair.id,
        clientId: model.client.id,
        variant: model.variant,
        createdAt: Date.now(),
        fileName,
        clientName: model.client.fullName,
        company: model.client.company,
          pdf: (await toDataUrl(pdf)) ?? "",
        });
      } catch (storeError) {
        console.warn("[report] could not save PDF copy", storeError);
      }
    } catch (error) {
      console.error(error);
      setMessage(t.pdfFailed);
    } finally {
      setBusy(false);
    }
  }

  const pageCount = 1 + Math.max(1, Math.ceil(model.orders.length / 7));
  const sheetPx = (297 / 25.4) * 96;

  return createPortal(
    <div className="report-overlay fixed inset-0 z-50 overflow-auto bg-crimson-950/80">
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center gap-2 bg-crimson-900 px-3 py-3 text-gold-100">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold">{fileName}</div>
          {message && <div className="text-xs text-gold-300">{message}</div>}
        </div>
        <Button variant="gold" onClick={download} disabled={busy}>{busy ? t.working : t.download}</Button>
        <Button variant="ghost" onClick={() => window.print()}>{t.print}</Button>
        <Button variant="ghost" onClick={onClose}>{t.close}</Button>
      </div>
      <div className="no-print mx-auto overflow-hidden py-4" style={{ width: `${210 * scale}mm`, height: `${sheetPx * pageCount * scale + 32}px` }}>
        <div style={{ transform: `scale(${scale})`, transformOrigin: "top center", width: "210mm" }}>
          <div ref={ref} className="print-root">
            <ReportView model={model} />
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
