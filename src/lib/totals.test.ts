import { describe, expect, it } from "vitest";
import { budgetStatus, byCategory, contractorBalance, spentInMonth, wouldExceedAgreed } from "./totals";
import type { Category, Contractor, Expense } from "./types";

const cat = (id: string, name: string): Category => ({ id, project_id: "p", name, sort_order: 0, is_hidden: false });
const exp = (id: string, amount: number, date: string, category_id: string, contractor_id: string | null = null, deleted = false): Expense => ({
  id, project_id: "p", expense_date: date, amount, category_id, contractor_id, entry_type: contractor_id ? "advance" : "expense",
  paid_to: null, payment_mode: "cash", paid_by_user_id: null, note: null, voice_transcript: null, created_by: "u", updated_by: null,
  created_at: "", updated_at: "", deleted_at: deleted ? "2026-12-01T00:00:00Z" : null,
});
const ramesh: Contractor = {
  id: "r", project_id: "p", category_id: "mason", name: "Ramesh", phone: null, work_description: null,
  agreed_amount: 100000, revised_amount: null, start_date: null, is_active: true,
};

const expenses = [
  exp("1", 5000, "2026-12-01", "mason", "r"),
  exp("2", 20000.5, "2026-11-20", "mason", "r"),
  exp("3", 12000, "2026-12-10", "cement"),
  exp("4", 999999, "2026-12-11", "cement", null, true), // deleted, must be ignored
];

describe("totals", () => {
  it("spent this month ignores deleted entries and other months", () => {
    expect(spentInMonth(expenses, new Date(2026, 11, 21))).toBe(17000);
  });

  it("groups by category, largest first", () => {
    const r = byCategory(expenses, [cat("mason", "Mason"), cat("cement", "Cement"), cat("tiles", "Tiles")]);
    expect(r.map((x) => [x.category.name, x.total])).toEqual([["Mason", 25000.5], ["Cement", 12000]]);
  });

  it("contractor balance = agreed - paid", () => {
    const b = contractorBalance(ramesh, expenses);
    expect(b.paid).toBe(25000.5);
    expect(b.balance).toBe(74999.5);
    expect(b.payments.map((p) => p.id)).toEqual(["1", "2"]);
  });

  it("uses the revised amount when there is one", () => {
    expect(contractorBalance({ ...ramesh, revised_amount: 120000 }, expenses).balance).toBe(94999.5);
  });

  it("warns when a payment would exceed the agreed amount", () => {
    expect(wouldExceedAgreed(ramesh, expenses, 80000).exceeds).toBe(true);
    expect(wouldExceedAgreed(ramesh, expenses, 70000).exceeds).toBe(false);
    // editing entry 2 to a bigger amount replaces it rather than adding
    expect(wouldExceedAgreed(ramesh, expenses, 95000, "2").exceeds).toBe(false);
  });

  it("budget turns amber above 90% and red above 100%", () => {
    expect(budgetStatus(null, expenses).level).toBe("none");
    expect(budgetStatus(100000, expenses).level).toBe("ok");
    expect(budgetStatus(40000, expenses).level).toBe("warn");
    expect(budgetStatus(30000, expenses).level).toBe("over");
    expect(budgetStatus(40000, expenses).remaining).toBe(2999.5);
  });
});
