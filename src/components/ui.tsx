import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

const fieldClass =
  "w-full rounded-xl border border-crimson-900/15 bg-white px-3 py-2.5 text-base text-ink outline-none ring-gold-300/70 placeholder:text-crimson-900/35 focus:border-crimson-700 focus:ring-2";

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "gold" | "ghost" | "danger" }) {
  const styles = {
    primary: "bg-crimson-800 text-gold-100 hover:bg-crimson-700",
    gold: "bg-gold-300 text-crimson-950 hover:bg-gold-200",
    ghost: "bg-white text-crimson-800 border border-crimson-900/15 hover:bg-gold-100",
    danger: "bg-white text-crimson-700 border border-crimson-700/30 hover:bg-crimson-800 hover:text-white",
  }[variant];
  return (
    <button
      {...props}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:opacity-50 ${styles} ${className}`}
    />
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold tracking-wide text-crimson-900/70">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-crimson-900/50">{hint}</span>}
    </label>
  );
}

export function TextInput(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${fieldClass} ${props.className ?? ""}`} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`${fieldClass} min-h-24 ${props.className ?? ""}`} />;
}

export function SelectInput(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`${fieldClass} ${props.className ?? ""}`} />;
}

export function Badge({ children, tone = "gold" }: { children: ReactNode; tone?: "gold" | "hot" | "warm" | "cold" }) {
  const styles = {
    gold: "bg-gold-100 text-crimson-800",
    hot: "bg-crimson-800 text-gold-200",
    warm: "bg-gold-300 text-crimson-950",
    cold: "bg-white text-crimson-900/70 border border-crimson-900/10",
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${styles}`}>{children}</span>;
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="rounded-3xl border border-dashed border-crimson-800/25 bg-white px-5 py-10 text-center">
      <h2 className="font-serif text-2xl text-crimson-800">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-crimson-900/70">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
