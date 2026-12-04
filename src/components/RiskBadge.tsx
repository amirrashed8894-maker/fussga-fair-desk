import { useI18n } from "../lib/i18n";
import type { RiskColor } from "../lib/types";

export function RiskBadge({ color, className = "" }: { color: RiskColor | undefined; className?: string }) {
  const { t } = useI18n();
  const c = color || "";
  const style = c === "green"
    ? "bg-emerald-100 text-emerald-800 border-emerald-300"
    : c === "yellow"
      ? "bg-amber-100 text-amber-900 border-amber-300"
      : c === "red"
        ? "bg-red-100 text-red-800 border-red-300"
        : "bg-neutral-100 text-neutral-600 border-neutral-300";
  const dot = c === "green" ? "bg-emerald-500" : c === "yellow" ? "bg-amber-400" : c === "red" ? "bg-red-500" : "bg-neutral-400";
  const label = c === "green" ? t.riskGreen : c === "yellow" ? t.riskYellow : c === "red" ? t.riskRed : t.riskNone;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style} ${className}`}>
      <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
      {label}
    </span>
  );
}
