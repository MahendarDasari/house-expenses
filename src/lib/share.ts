import { formatDate, formatINR } from "./format";
import type { ContractorBalance, ShopBalance } from "./totals";
import { PAYMENT_MODE_LABEL, type ShopPayment, type Expense } from "./types";

type T = (s: string, v?: Record<string, string | number>) => string;

/** Indian mobile numbers to wa.me format (91XXXXXXXXXX). Returns "" if it doesn't look like one. */
export function waNumber(phone: string | null | undefined): string {
  const d = (phone ?? "").replace(/\D/g, "");
  if (d.length === 10) return `91${d}`;
  if (d.length === 12 && d.startsWith("91")) return d;
  if (d.length === 11 && d.startsWith("0")) return `91${d.slice(1)}`;
  return "";
}

export function whatsappUrl(text: string, phone?: string | null): string {
  const n = waNumber(phone);
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

const line = (e: { date: string; amount: number; mode?: string | null }, t: T) =>
  `• ${formatDate(e.date)}  ${formatINR(e.amount)}${e.mode ? ` (${t(PAYMENT_MODE_LABEL[e.mode as keyof typeof PAYMENT_MODE_LABEL] ?? e.mode)})` : ""}`;

export function contractorStatement(b: ContractorBalance, house: string, t: T): string {
  const payments = [...b.payments].reverse(); // oldest first reads naturally
  return [
    `*${house}* · ${b.contractor.name}`,
    `${t("Agreed")}: ${formatINR(b.agreed)}`,
    `${t("Total paid")}: ${formatINR(b.paid)}`,
    b.balance >= 0 ? `${t("Balance due")}: ${formatINR(b.balance)}` : `${t("Paid above agreed")}: ${formatINR(-b.balance)}`,
    "",
    `${t("Payment history")}:`,
    ...payments.map((p: Expense) => line({ date: p.expense_date, amount: p.amount, mode: p.payment_mode }, t)),
  ].join("\n");
}

export function shopStatement(b: ShopBalance, house: string, t: T): string {
  return [
    `*${house}* · ${b.shop.name}`,
    ...(Number(b.shop.opening_due) > 0 ? [`${t("Owed before the app")}: ${formatINR(Number(b.shop.opening_due))}`] : []),
    `${t("Bought on credit")}: ${formatINR(b.billed - Number(b.shop.opening_due || 0))}`,
    `${t("Total paid")}: ${formatINR(b.paid)}`,
    `${t("Still to pay")}: ${formatINR(b.due)}`,
    "",
    `${t("Credit bills")}:`,
    ...[...b.creditBills].reverse().map((e) => `• ${formatDate(e.expense_date)}  ${formatINR(e.amount)}${e.quantity ? ` (${e.quantity} ${e.unit ?? ""} × ${formatINR(e.rate ?? 0)})` : ""}`),
    ...(b.payments.length ? ["", `${t("Payments")}:`, ...[...b.payments].reverse().map((p: ShopPayment) => line({ date: p.payment_date, amount: p.amount, mode: p.payment_mode }, t))] : []),
  ].join("\n");
}
