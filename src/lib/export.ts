import type { Category, Contractor, Expense, Profile } from "./types";
import { ENTRY_TYPE_LABEL, PAYMENT_MODE_LABEL } from "./types";
import type { ContractorBalance } from "./totals";

type Cell = string | number | null;

export interface Lookup {
  categories: Category[];
  contractors: Contractor[];
  profiles: Profile[];
  shops?: { id: string; name: string }[];
}

export const EXPENSE_HEADERS = ["Date", "Amount (INR)", "Category", "Contractor", "Type", "Paid to", "Payment mode", "Paid by", "Note", "Added by", "Shop", "On credit", "Quantity", "Unit", "Rate (INR)", "Split bill total (INR)"];

export function expenseRows(expenses: Expense[], l: Lookup): Cell[][] {
  const cat = new Map(l.categories.map((c) => [c.id, c.name]));
  const con = new Map(l.contractors.map((c) => [c.id, c.name]));
  const who = new Map(l.profiles.map((p) => [p.id, p.display_name || p.email || ""]));
  const shop = new Map((l.shops ?? []).map((s) => [s.id, s.name]));
  return expenses.map((e) => [
    e.expense_date,
    Number(e.amount),
    cat.get(e.category_id) ?? "",
    e.contractor_id ? (con.get(e.contractor_id) ?? "") : "",
    ENTRY_TYPE_LABEL[e.entry_type],
    e.paid_to ?? "",
    e.payment_mode ? PAYMENT_MODE_LABEL[e.payment_mode] : "",
    e.paid_by_user_id ? (who.get(e.paid_by_user_id) ?? "") : "",
    e.note ?? "",
    e.created_by ? (who.get(e.created_by) ?? "") : "",
    e.shop_id ? (shop.get(e.shop_id) ?? "") : "",
    e.on_credit ? "Yes" : "",
    e.quantity ?? null,
    e.unit ?? "",
    e.rate ?? null,
    e.split_total ?? null,
  ]);
}

export const BALANCE_HEADERS = ["Contractor", "Category", "Phone", "Agreed (INR)", "Paid (INR)", "Balance due (INR)", "Payments"];

export function balanceRows(balances: ContractorBalance[], categories: Category[]): Cell[][] {
  const cat = new Map(categories.map((c) => [c.id, c.name]));
  return balances.map((b) => [
    b.contractor.name,
    b.contractor.category_id ? (cat.get(b.contractor.category_id) ?? "") : "",
    b.contractor.phone ?? "",
    b.agreed,
    b.paid,
    b.balance,
    b.payments.length,
  ]);
}

function csvEscape(v: Cell): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  // Guard against spreadsheet formula injection from free-text fields.
  const safe = /^[=+\-@\t\r]/.test(s) && typeof v === "string" ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(headers: string[], rows: Cell[][]): string {
  return [headers, ...rows].map((r) => r.map(csvEscape).join(",")).join("\r\n");
}

function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function downloadCsv(fileName: string, headers: string[], rows: Cell[][]) {
  // BOM so Excel opens ₹ and Indian names correctly
  download(new Blob(["\uFEFF" + toCsv(headers, rows)], { type: "text/csv;charset=utf-8" }), fileName);
}

export async function downloadXlsx(fileName: string, headers: string[], rows: Cell[][]) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const data = [
    headers.map((h) => ({ value: h, fontWeight: "bold" as const })),
    ...rows.map((r) => r.map((v) => (typeof v === "number" ? { value: v, type: Number, format: "#,##,##0.00" } : { value: v ?? "" }))),
  ];
  await writeXlsxFile(data, { columns: headers.map((h) => ({ width: Math.max(12, h.length + 2) })) }).toFile(fileName);
}
