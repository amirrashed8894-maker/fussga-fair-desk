import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { useParams } from "react-router-dom";
import { Button, EmptyState } from "../components/ui";
import { db } from "../lib/db";
import { useBootTimeout } from "../lib/useBootTimeout";
import { downloadBlob } from "../lib/images";
import { toBlob } from "../lib/binary";
import { useI18n } from "../lib/i18n";

export function ReportsPage() {
  const { fairId = "" } = useParams();
  const { t } = useI18n();
  const reports = useLiveQuery(() => db.reports.where("fairId").equals(fairId).reverse().sortBy("createdAt"), [fairId]);
  const [query, setQuery] = useState("");
  const bootTimedOut = useBootTimeout();
  if (!reports && !bootTimedOut) return <p>{t.loading}</p>;
  const filtered = (reports ?? []).filter((report) => `${report.clientName} ${report.company} ${report.fileName}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="space-y-4">
      <h1 className="font-serif text-4xl text-crimson-800">{t.reports}</h1>
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t.searchReports} className="w-full rounded-2xl border border-crimson-900/10 bg-white px-4 py-3 outline-none focus:ring-2 focus:ring-gold-300" />
      {filtered.length === 0 ? <EmptyState title={t.reportsEmpty} body={t.bothCopies} /> : (
        <div className="space-y-2">
          {filtered.map((report) => (
            <article key={report.id} className="rounded-2xl bg-white p-4">
              <p className="font-semibold">{report.company || report.clientName}</p>
              <p className="text-sm text-crimson-900/70">{report.clientName}</p>
              <p className="mt-1 text-xs font-semibold text-crimson-800">{report.variant === "levent" ? t.variantLevent : report.variant === "amir" ? t.variantAmir : t.variantRana}</p>
              <p className="text-xs text-crimson-900/50">{new Date(report.createdAt).toLocaleString()}</p>
              <div className="mt-3 flex gap-2">
                <Button type="button" onClick={() => { const blob = toBlob(report.pdf); if (blob) downloadBlob(blob, report.fileName); }}>{t.download}</Button>
                <Button type="button" variant="danger" onClick={() => void db.reports.delete(report.id)}>{t.delete}</Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
