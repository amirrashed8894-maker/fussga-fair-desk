import { useEffect, useId, useMemo, useRef, useState } from "react";

export type ComboOption = { key: string; label: string; prefix?: string; hint?: string; /** extra searchable text (other-language names, codes) */ search?: string };

/**
 * Searchable dropdown that also accepts free text.
 * - Typing filters the list; choosing an option sets the value.
 * - Leaving the field keeps whatever was typed (free text allowed).
 */
export function ComboBox({
  value,
  onChange,
  options,
  placeholder,
  freeTextHint,
  emptyText,
  loading,
  prefix,
  ariaLabel,
  dir,
}: {
  value: string;
  onChange: (value: string, option?: ComboOption) => void;
  options: ComboOption[];
  placeholder?: string;
  freeTextHint?: string;
  emptyText?: string;
  loading?: boolean;
  prefix?: string;
  ariaLabel?: string;
  dir?: "ltr" | "rtl";
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    function onDoc(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery(null);
      }
    }
    document.addEventListener("pointerdown", onDoc);
    return () => document.removeEventListener("pointerdown", onDoc);
  }, []);

  const shown = query ?? value;
  const filtered = useMemo(() => {
    if (query == null || !query.trim()) return options;
    const q = query.toLowerCase().trim();
    const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
    const nq = norm(q);
    const starts = options.filter((o) => norm(o.label).startsWith(nq));
    const contains = options.filter((o) => !norm(o.label).startsWith(nq) && (norm(o.label).includes(nq) || norm(o.search ?? "").includes(nq) || (o.hint ?? "").toLowerCase().includes(nq)));
    return [...starts, ...contains];
  }, [options, query]);

  function pick(option: ComboOption) {
    onChange(option.label, option);
    setQuery(null);
    setOpen(false);
  }

  return (
    <div ref={rootRef} className="relative">
      <div className="flex items-center gap-2 rounded-xl border border-crimson-900/15 bg-white px-3 focus-within:border-crimson-700 focus-within:ring-2 focus-within:ring-gold-300/70">
        {prefix && <span className="shrink-0 text-lg leading-none" aria-hidden>{prefix}</span>}
        <input
          value={shown}
          dir={dir}
          aria-label={ariaLabel}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          autoComplete="off"
          placeholder={placeholder}
          className="min-h-11 w-full min-w-0 bg-transparent py-2 text-base outline-none"
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
            onChange(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, filtered.length - 1)); }
            else if (event.key === "ArrowUp") { event.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            else if (event.key === "Enter" && open && filtered[active]) { event.preventDefault(); pick(filtered[active]); }
            else if (event.key === "Escape") { setOpen(false); setQuery(null); }
          }}
        />
        {value && (
          <button type="button" aria-label="clear" className="shrink-0 px-1 text-lg text-crimson-900/40" onClick={() => { onChange(""); setQuery(null); }}>×</button>
        )}
        <button type="button" aria-label="toggle" tabIndex={-1} className="shrink-0 text-crimson-900/50" onClick={() => { setOpen((o) => !o); setQuery(null); }}>▾</button>
      </div>
      {open && (
        <ul id={listId} role="listbox" className="absolute z-50 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-crimson-900/10 bg-white py-1 shadow-xl">
          {loading && <li className="px-3 py-2 text-sm text-crimson-900/50">…</li>}
          {!loading && filtered.length === 0 && (
            <li className="px-3 py-2 text-sm text-crimson-900/60">{emptyText}{shown.trim() && freeTextHint ? ` ${freeTextHint}` : ""}</li>
          )}
          {filtered.slice(0, 300).map((option, index) => (
            <li key={option.key} role="option" aria-selected={option.label === value}>
              <button
                type="button"
                className={`flex min-h-11 w-full items-center gap-2 px-3 py-1.5 text-start text-base ${index === active ? "bg-cream" : ""} ${option.label === value ? "font-semibold text-crimson-800" : ""}`}
                onPointerDown={(event) => { event.preventDefault(); pick(option); }}
              >
                {option.prefix && <span className="text-lg leading-none" aria-hidden>{option.prefix}</span>}
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                {option.hint && <span className="shrink-0 text-xs text-crimson-900/40" dir="ltr">{option.hint}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
