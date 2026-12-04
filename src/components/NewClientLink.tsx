import { Link } from "react-router-dom";
import { useI18n } from "../lib/i18n";
import { useProfile } from "../lib/profile";

export function CameraIcon({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M4 8.5h3l1.5-2h7L17 8.5h3v10H4v-10z" strokeLinejoin="round" />
      <circle cx="12" cy="13" r="3.2" />
    </svg>
  );
}

export function NewClientLink({ fairId, prominent = false }: { fairId?: string; prominent?: boolean }) {
  const { t } = useI18n();
  const { profile } = useProfile();
  if (!fairId) return null;
  const to = `/fair/${fairId}/client/new${profile ? `?by=${profile}` : ""}`;
  if (!prominent) {
    return (
      <Link to={to} className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-gold-300 px-4 py-2 text-sm font-semibold text-crimson-950">
        <CameraIcon className="h-5 w-5" />
        {t.newClient}
      </Link>
    );
  }
  return (
    <Link
      to={to}
      className="flex min-h-[4.5rem] items-center gap-4 rounded-3xl bg-gradient-to-r from-gold-300 to-gold-200 px-5 py-4 text-crimson-950 shadow-lg shadow-crimson-950/20"
    >
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-crimson-800 text-gold-200">
        <CameraIcon />
      </span>
      <span>
        <span className="block font-display text-xl font-semibold leading-tight">{t.newClient}</span>
        <span className="block text-sm font-medium text-crimson-900/80">{t.scanCard}</span>
      </span>
    </Link>
  );
}
