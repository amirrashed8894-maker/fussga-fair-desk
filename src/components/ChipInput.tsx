import { useState, type KeyboardEvent } from "react";

/** Free-text multiple entries shown as removable chips. Enter / comma / the + button adds an entry. */
export function ChipInput({
  values,
  onChange,
  placeholder,
  addLabel,
  removeLabel,
}: {
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  addLabel: string;
  removeLabel: string;
}) {
  const [text, setText] = useState("");

  function commit(raw: string) {
    const parts = raw.split(/[,،;؛\n]/).map((p) => p.trim()).filter(Boolean);
    if (!parts.length) return;
    const next = [...values];
    for (const p of parts) if (!next.some((v) => v.toLowerCase() === p.toLowerCase())) next.push(p);
    onChange(next);
    setText("");
  }

  function onKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === "," || event.key === "،") {
      event.preventDefault();
      commit(text);
    } else if (event.key === "Backspace" && !text && values.length) {
      onChange(values.slice(0, -1));
    }
  }

  return (
    // Field wraps its children in a <label>: cancel the label's default activation so taps on chips/buttons don't jump focus oddly.
    <div className="rounded-xl border border-crimson-900/15 bg-white px-2 py-2 focus-within:border-gold-400" onClick={(event) => { if ((event.target as HTMLElement).closest("button")) event.preventDefault(); }}>
      {values.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {values.map((value) => (
            <span key={value} className="inline-flex items-center gap-1 rounded-full bg-crimson-800 px-3 py-1 text-sm font-semibold text-gold-100">
              {value}
              <button
                type="button"
                aria-label={`${removeLabel} ${value}`}
                className="-me-1 flex h-6 w-6 items-center justify-center rounded-full text-gold-200 hover:bg-crimson-900"
                onClick={() => onChange(values.filter((v) => v !== value))}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKey}
          onBlur={() => commit(text)}
          placeholder={placeholder}
          className="min-h-10 min-w-0 flex-1 rounded-lg bg-cream/60 px-3 text-base outline-none"
        />
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => commit(text)}
          className="min-h-10 shrink-0 rounded-lg bg-gold-300 px-3 text-sm font-semibold text-crimson-950"
        >
          {addLabel}
        </button>
      </div>
    </div>
  );
}
