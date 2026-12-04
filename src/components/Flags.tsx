/**
 * Official-design vector flags (public-domain artwork from Wikimedia Commons):
 * - Egypt: red / white / black bands with the gold Eagle of Saladin.
 * - Turkey: red field with white crescent and star.
 * `animated` adds a subtle waving + shimmer effect (disabled by prefers-reduced-motion).
 * PDFs use the static version (animated=false).
 */
const base = import.meta.env.BASE_URL;

export function EgyptFlag({ className = "", animated = false }: { className?: string; animated?: boolean }) {
  return (
    <span className={`flag-box ${animated ? "flag-wave" : ""} ${className}`}>
      <img src={`${base}brand/flag-eg.svg`} alt="Egypt" draggable={false} />
      {animated && <span className="flag-shimmer" aria-hidden="true" />}
    </span>
  );
}

export function TurkeyFlag({ className = "", animated = false }: { className?: string; animated?: boolean }) {
  return (
    <span className={`flag-box ${animated ? "flag-wave" : ""} ${className}`}>
      <img src={`${base}brand/flag-tr.svg`} alt="Türkiye" draggable={false} />
      {animated && <span className="flag-shimmer" aria-hidden="true" />}
    </span>
  );
}

export function FlagPair({ className = "", animated = true, size = "h-5" }: { className?: string; animated?: boolean; size?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`} aria-label="Egypt · Türkiye">
      <EgyptFlag animated={animated} className={`${size} rounded-[3px] shadow-sm`} />
      <TurkeyFlag animated={animated} className={`${size} rounded-[3px] shadow-sm`} />
    </span>
  );
}
