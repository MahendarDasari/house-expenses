import type { Category, Contractor, Expense } from "./types";

export function live(expenses: Expense[]): Expense[] {
  return expenses.filter((e) => !e.deleted_at);
}

export function sum(expenses: Expense[]): number {
  return Math.round(expenses.reduce((s, e) => s + Number(e.amount), 0) * 100) / 100;
}

/** yyyy-mm prefix of the given date, local time. */
export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function spentInMonth(expenses: Expense[], today: Date): number {
  const key = monthKey(today);
  return sum(live(expenses).filter((e) => e.expense_date.startsWith(key)));
}

export interface CategoryTotal {
  category: Category;
  total: number;
  count: number;
}

export function byCategory(expenses: Expense[], categories: Category[]): CategoryTotal[] {
  const map = new Map<string, { total: number; count: number }>();
  for (const e of live(expenses)) {
    const cur = map.get(e.category_id) ?? { total: 0, count: 0 };
    cur.total += Number(e.amount);
    cur.count += 1;
    map.set(e.category_id, cur);
  }
  return categories
    .map((c) => ({ category: c, total: Math.round((map.get(c.id)?.total ?? 0) * 100) / 100, count: map.get(c.id)?.count ?? 0 }))
    .filter((c) => c.count > 0)
    .sort((a, b) => b.total - a.total);
}

export function agreedOf(c: Contractor): number {
  return Number(c.revised_amount ?? c.agreed_amount ?? 0);
}

export interface ContractorBalance {
  contractor: Contractor;
  agreed: number;
  paid: number;
  balance: number;
  payments: Expense[];
  overPaid: boolean;
}

export function contractorBalance(c: Contractor, expenses: Expense[]): ContractorBalance {
  const payments = live(expenses)
    .filter((e) => e.contractor_id === c.id)
    .sort((a, b) => (a.expense_date < b.expense_date ? 1 : a.expense_date > b.expense_date ? -1 : 0));
  const paid = sum(payments);
  const agreed = agreedOf(c);
  const balance = Math.round((agreed - paid) * 100) / 100;
  return { contractor: c, agreed, paid, balance, payments, overPaid: agreed > 0 && paid > agreed };
}

/** Would adding `amount` (optionally replacing an existing entry) push this contractor past the agreed amount? */
export function wouldExceedAgreed(
  c: Contractor,
  expenses: Expense[],
  amount: number,
  replacingExpenseId?: string,
): { exceeds: boolean; newPaid: number; agreed: number } {
  const others = live(expenses).filter((e) => e.contractor_id === c.id && e.id !== replacingExpenseId);
  const newPaid = Math.round((sum(others) + amount) * 100) / 100;
  const agreed = agreedOf(c);
  return { exceeds: agreed > 0 && newPaid > agreed, newPaid, agreed };
}

export interface BudgetStatus {
  budget: number | null;
  spent: number;
  remaining: number | null;
  ratio: number | null;
  level: "none" | "ok" | "warn" | "over";
}

export function budgetStatus(budget: number | null | undefined, expenses: Expense[]): BudgetStatus {
  const spent = sum(live(expenses));
  if (!budget || budget <= 0) return { budget: null, spent, remaining: null, ratio: null, level: "none" };
  const ratio = spent / budget;
  return {
    budget,
    spent,
    remaining: Math.round((budget - spent) * 100) / 100,
    ratio,
    level: ratio > 1 ? "over" : ratio > 0.9 ? "warn" : "ok",
  };
}
