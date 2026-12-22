import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Card({ title, icon, actions, children, className = "" }: {
  title: string;
  icon?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      <header className="flex items-center gap-2 border-b border-line px-4 py-3">
        {icon && <span className="text-accent">{icon}</span>}
        <h2 className="font-display text-[15px] font-bold text-text">{title}</h2>
        <div className="ms-auto flex items-center gap-2">{actions}</div>
      </header>
      <div className="min-h-0 flex-1 p-4">{children}</div>
    </section>
  );
}

/** Page title row shared by the Games, Profiles and Database views. */
export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="me-auto min-w-0">
        <h2 className="font-display text-2xl leading-tight font-bold">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

/** `solid` is the one main action of an area; `ghost` everything else. */
export function Button({ kind = "ghost", icon, children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: "solid" | "ghost" | "danger";
  icon?: ReactNode;
}) {
  const look = {
    solid: "cut bg-accent font-bold text-on-accent hover:brightness-110",
    ghost: "panel panel-sm panel-deep text-muted hover:text-text",
    danger: "cut bg-rose-500/20 font-bold text-rose-200 hover:bg-rose-500/30",
  }[kind];
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 font-display text-xs whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-50 ${look} ${className}`}
    >
      {icon}
      {children}
    </button>
  );
}

export function Toggle({ checked, onChange, label, hideLabel }: {
  checked: boolean;
  onChange: (v: boolean) => void;
  /** Accessible name; also shown next to the switch unless `hideLabel`. */
  label: string;
  hideLabel?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs text-muted hover:text-text">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-10 shrink-0 rounded-[3px] transition-colors ${checked ? "bg-accent" : "bg-line"}`}
      >
        <span
          className={`absolute start-0.5 top-0.5 h-4 w-4 rounded-[2px] transition-transform ${
            checked ? "translate-x-5 bg-on-accent rtl:-translate-x-5" : "bg-text"
          }`}
        />
      </button>
      {!hideLabel && label}
    </label>
  );
}

export function Chip({ children, tone = "default" }: { children: ReactNode; tone?: "default" | "ok" | "warn" | "error" | "accent" }) {
  const tones = {
    default: "bg-white/6 text-muted",
    ok: "bg-emerald-400/12 text-emerald-300",
    warn: "bg-amber-400/12 text-amber-300",
    error: "bg-rose-400/15 text-rose-300",
    accent: "bg-accent/15 text-accent",
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

/** One of several mutually exclusive filters. */
export function FilterChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`panel panel-sm px-3 py-1.5 font-display text-xs transition ${on ? "panel-on panel-raised text-accent" : "panel-deep text-muted hover:text-text"}`}
    >
      {children}
    </button>
  );
}
