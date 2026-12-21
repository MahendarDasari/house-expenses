const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

/** ₹12,34,567 (Indian digit grouping). */
export function formatINR(value: number | null | undefined): string {
  const n = Number(value ?? 0);
  const sign = n < 0 ? "-" : "";
  return `${sign}₹${inr.format(Math.abs(n))}`;
}

/** Short form for tight spaces: ₹4.5L, ₹1.2Cr, ₹12.5K. */
export function formatINRShort(value: number): string {
  const n = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  const trim = (x: number) => (Math.round(x * 10) / 10).toString();
  if (n >= 1e7) return `${sign}₹${trim(n / 1e7)}Cr`;
  if (n >= 1e5) return `${sign}₹${trim(n / 1e5)}L`;
  if (n >= 1e3) return `${sign}₹${trim(n / 1e3)}K`;
  return `${sign}₹${trim(n)}`;
}

export function formatDate(iso: string, locale = "en-IN"): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateLong(iso: string, locale = "en-IN"): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
