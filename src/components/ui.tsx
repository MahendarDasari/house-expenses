"use client";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { formatINR } from "@/lib/format";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  variant = "primary",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  const styles: Record<Variant, string> = {
    primary: "bg-brand text-white hover:bg-brand-dark disabled:opacity-50",
    secondary:
      "bg-surface border border-line text-ink hover:bg-muted disabled:opacity-50",
    ghost: "text-ink-soft hover:bg-muted",
    danger: "bg-surface border border-red-300 text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950",
  };
  return (
    <button
      {...props}
      className={cx(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition-colors active:scale-[0.99]",
        styles[variant],
        className,
      )}
    />
  );
}

export function Card({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={cx(
        "block w-full rounded-2xl border border-line bg-surface p-4 text-left",
        onClick && "transition-colors hover:bg-muted active:bg-muted",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-6 flex items-center justify-between">
      <h2 className="text-[13px] font-semibold uppercase tracking-wide text-ink-soft">{children}</h2>
      {action}
    </div>
  );
}

export function Field({ label, hint, invalid, children }: { label: string; hint?: ReactNode; invalid?: boolean; children: ReactNode }) {
  return (
    <label className="block">
      <span className={cx("mb-1 block text-[13px] font-medium", invalid ? "text-amber-700 dark:text-amber-400" : "text-ink-soft")}>
        {label}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-soft">{hint}</span>}
    </label>
  );
}

const inputBase =
  "w-full rounded-xl border bg-surface px-3 text-[16px] text-ink outline-none transition-colors placeholder:text-ink-faint focus:border-brand focus:ring-2 focus:ring-brand/20";

export function Input({ invalid, className, ...props }: ComponentProps<"input"> & { invalid?: boolean }) {
  return (
    <input
      {...props}
      className={cx(inputBase, "min-h-11", invalid ? "border-amber-500 bg-amber-50 dark:bg-amber-950/40" : "border-line", className)}
    />
  );
}

export function Select({ invalid, className, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { invalid?: boolean }) {
  return (
    <select
      {...props}
      className={cx(inputBase, "min-h-11", invalid ? "border-amber-500 bg-amber-50 dark:bg-amber-950/40" : "border-line", className)}
    />
  );
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(inputBase, "border-line py-2", props.className)} />;
}

export function Chip({
  active,
  onClick,
  children,
  invalid,
}: {
  active?: boolean;
  onClick?: () => void;
  children: ReactNode;
  invalid?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "min-h-10 rounded-full border px-3.5 text-[14px] font-medium transition-colors",
        active
          ? "border-brand bg-brand text-white"
          : invalid
            ? "border-amber-500 bg-amber-50 text-ink dark:bg-amber-950/40"
            : "border-line bg-surface text-ink hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

export function Money({ value, className }: { value: number; className?: string }) {
  return <span className={cx("tabular-nums", className)}>{formatINR(value)}</span>;
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "brand" | "green" | "amber" | "red" }) {
  const tones = {
    neutral: "bg-muted text-ink-soft",
    brand: "bg-brand/10 text-brand-dark dark:text-brand-light",
    green: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
    amber: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
    red: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  };
  return <span className={cx("inline-flex items-center rounded-md px-1.5 py-0.5 text-[11px] font-semibold", tones[tone])}>{children}</span>;
}

export function ProgressBar({ ratio, level }: { ratio: number; level: "ok" | "warn" | "over" }) {
  const color = level === "over" ? "bg-red-500" : level === "warn" ? "bg-amber-500" : "bg-brand";
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(ratio * 100)}>
      <div className={cx("h-full rounded-full transition-all", color)} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line p-6 text-center">
      <p className="font-semibold text-ink">{title}</p>
      {children && <div className="mt-1 text-sm text-ink-soft">{children}</div>}
    </div>
  );
}

export function Header({ title, onBack, action }: { title: ReactNode; onBack?: () => void; action?: ReactNode }) {
  return (
    <header className="sticky top-0 z-20 -mx-4 mb-3 flex min-h-14 items-center gap-2 border-b border-line bg-page/90 px-4 backdrop-blur">
      {onBack && (
        <button onClick={onBack} aria-label="Back" className="-ml-2 rounded-full p-2 text-ink hover:bg-muted">
          <Icon name="back" />
        </button>
      )}
      <h1 className="flex-1 truncate text-lg font-bold text-ink">{title}</h1>
      {action}
    </header>
  );
}

const ICONS: Record<string, string> = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  list: "M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01",
  plus: "M12 5v14M5 12h14",
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z",
  chart: "M4 20V10M10 20V4M16 20v-7M21 20H3",
  mic: "M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3",
  back: "M15 18l-6-6 6-6",
  camera: "M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  clip: "M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35",
  download: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
  filter: "M22 3H2l8 9.46V19l4 2v-8.54z",
  trash: "M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6",
  edit: "M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z",
  phone: "M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z",
  x: "M18 6 6 18M6 6l12 12",
  up: "M18 15l-6-6-6 6",
  down: "M6 9l6 6 6-6",
  eye: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  eyeoff: "M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19M1 1l22 22",
};

export function Icon({ name, className = "h-5 w-5" }: { name: keyof typeof ICONS | string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={ICONS[name] ?? ""} />
    </svg>
  );
}

export function Spinner({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-ink-soft">
      <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-line border-t-brand" />
      <p className="text-sm">{label}</p>
    </div>
  );
}

export function TotalLine({ label, value, tone }: { label: string; value: number; tone?: "red" | "green" }) {
  return (
    <div className="flex items-baseline justify-between py-1">
      <span className="text-sm text-ink-soft">{label}</span>
      <Money
        value={value}
        className={cx("font-semibold", tone === "red" && "text-red-600 dark:text-red-400", tone === "green" && "text-emerald-700 dark:text-emerald-400")}
      />
    </div>
  );
}
