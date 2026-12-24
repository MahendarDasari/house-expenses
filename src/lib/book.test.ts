import { describe, expect, it } from "vitest";
import { bookOrder, bookPage, pageTotals } from "./book";
import type { Expense } from "./types";

const exp = (id: string, date: string, amount: number, category_id: string, extra: Partial<Expense> = {}): Expense => ({
  id, project_id: "p", expense_date: date, amount, category_id, contractor_id: null, entry_type: "expense", paid_to: null,
  payment_mode: null, paid_by_user_id: null, note: null, voice_transcript: null, created_by: "u", updated_by: null,
  created_at: `${date}T10:00:00Z`, updated_at: "", deleted_at: null, ...extra,
});

const list = [
  exp("d", "2026-12-05", 5000, "cement", { quantity: 1, unit: "ton" }),
  exp("c", "2026-12-03", 2000.5, "mason", { contractor_id: "r" }),
  exp("b", "2026-12-01", 3000, "cement", { quantity: 10, unit: "bags", created_at: "2026-12-09T10:00:00Z" }),
  exp("a", "2026-12-01", 100, "misc"),
  exp("x", "2026-12-01", 999, "misc", { deleted_at: "2026-12-02" }),
  exp("e", "2026-12-06", 6000, "cement", { quantity: 20, unit: "bag" }),
  exp("f", "2026-12-07", 500, "cement", { quantity: 250, unit: "kg" }),
];

describe("account book", () => {
  const ordered = bookOrder(list);

  it("lists oldest first, in the order added within a day, without deleted entries", () => {
    expect(ordered.map((e) => e.id)).toEqual(["a", "b", "c", "d", "e", "f"]);
  });

  it("numbers the general account and keeps a running total", () => {
    const rows = bookPage(ordered);
    expect(rows.map((r) => r.no)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(rows.map((r) => r.running)).toEqual([100, 3100, 5100.5, 10100.5, 16100.5, 16600.5]);
  });

  it("shows the same entry on its own page with its general number", () => {
    const [row] = bookPage(ordered, (e) => e.contractor_id === "r");
    expect(row).toMatchObject({ no: 1, generalNo: 3, running: 2000.5, runningQty: null });
  });

  it("adds up quantities per unit, treating bag and bags, or tons and kg, as the same", () => {
    const rows = bookPage(ordered, (e) => e.category_id === "cement");
    expect(rows.map((r) => r.runningQty)).toEqual([10, 1, 30, 1250]);
  });

  it("totals each page for the index", () => {
    expect(pageTotals(ordered, (e) => e.category_id)).toEqual([
      { id: "cement", count: 4, total: 14500 },
      { id: "mason", count: 1, total: 2000.5 },
      { id: "misc", count: 1, total: 100 },
    ]);
    expect(pageTotals(ordered, (e) => e.contractor_id)).toEqual([{ id: "r", count: 1, total: 2000.5 }]);
  });
});
