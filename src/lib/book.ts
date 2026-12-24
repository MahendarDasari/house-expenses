// Account-book pages. Each entry is saved once; every page here is only a different way of listing the same entries.
import { canonicalUnit, ownQuantity } from "./analytics";
import { live } from "./totals";
import type { Expense } from "./types";

const round2 = (n: number) => Math.round(n * 100) / 100;
const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Oldest first, as written in a book. Entries of the same day keep the order they were added in. */
export function bookOrder(expenses: Expense[]): Expense[] {
  const key = (e: Expense) => `${e.expense_date}|${e.created_at}|${e.id}`;
  return live(expenses)
    .map((e) => ({ e, k: key(e) }))
    .sort((a, b) => (a.k < b.k ? -1 : a.k > b.k ? 1 : 0))
    .map((x) => x.e);
}

export interface BookRow {
  e: Expense;
  /** Serial number on this page. */
  no: number;
  /** Serial number in the general account. */
  generalNo: number;
  /** Page total up to and including this row. */
  running: number;
  /** Quantity bought up to and including this row, in this row's own unit; null when the row has no quantity. */
  runningQty: number | null;
}

/** One page of the book. `ordered` is the whole general account from bookOrder; `belongs` picks this page's entries. */
export function bookPage(ordered: Expense[], belongs: (e: Expense) => boolean = () => true): BookRow[] {
  const rows: BookRow[] = [];
  const qty = new Map<string, number>();
  let running = 0;
  ordered.forEach((e, i) => {
    if (!belongs(e)) return;
    running = round2(running + Number(e.amount));
    let runningQty: number | null = null;
    if (e.quantity && e.unit) {
      const { unit, factor } = canonicalUnit(e.unit);
      const total = (qty.get(unit) ?? 0) + ownQuantity(e) * factor;
      qty.set(unit, total);
      runningQty = round3(total / factor);
    }
    rows.push({ e, no: rows.length + 1, generalNo: i + 1, running, runningQty });
  });
  return rows;
}

export interface PageTotal {
  id: string;
  count: number;
  total: number;
}

/** Entry count and total for each value of `keyOf`, largest first; entries without a value are skipped. */
export function pageTotals(ordered: Expense[], keyOf: (e: Expense) => string | null | undefined): PageTotal[] {
  const m = new Map<string, PageTotal>();
  for (const e of ordered) {
    const id = keyOf(e);
    if (!id) continue;
    const p = m.get(id) ?? { id, count: 0, total: 0 };
    p.count += 1;
    p.total = round2(p.total + Number(e.amount));
    m.set(id, p);
  }
  return Array.from(m.values()).sort((a, b) => b.total - a.total);
}
