export function Leaf({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path fill="currentColor" d="M16.2 28.5c.4-7.2 3.2-13.4 12-17.2-1.2 6.8-5.2 12.2-12 16.2z" />
      <path fill="currentColor" opacity="0.85" d="M15.6 27.8C9.2 22.4 5 16.2 4.2 8.8c6.4 1.2 11.2 5.6 14.2 12.2-1.2 2.2-2 4.4-2.8 6.8z" />
      <path d="M15.8 27.5c.2-6.2 2.4-11.6 8.6-15.4" fill="none" stroke="currentColor" strokeWidth="0.8" />
    </svg>
  );
}

export function Logo({ tone = "gold", compact = false }: { tone?: "gold" | "ink"; compact?: boolean }) {
  const color = tone === "gold" ? "text-gold-300" : "text-crimson-800";
  return (
    <div className={`flex items-center gap-1.5 ${color}`}>
      <div className="leading-none">
        <div className={`font-serif font-semibold tracking-[0.04em] ${compact ? "text-[1.15rem] min-[375px]:text-[1.35rem]" : "text-[1.7rem]"}`}>FUSSGA</div>
        {!compact && <div className="mt-0.5 font-sans text-[9px] font-semibold tracking-[0.22em]">FUSSGA AGROFOODS</div>}
      </div>
      <Leaf className={compact ? "h-4 w-4" : "h-6 w-6"} />
    </div>
  );
}
