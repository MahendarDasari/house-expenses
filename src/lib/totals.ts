import type { Category, Contractor, ContractorStage, Expense, Shop, ShopPayment } from "./types";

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

// ---- update 2 ----


export interface ShopBalance {
  shop: Shop;
  creditBills: Expense[];
  cashPurchases: Expense[];
  payments: ShopPayment[];
  billed: number;
  paid: number;
  due: number;
}

/** What you owe a shop = opening due + bills taken on credit - payments made to the shop. */
export function shopBalance(shop: Shop, expenses: Expense[], payments: ShopPayment[]): ShopBalance {
  const mine = live(expenses).filter((e) => e.shop_id === shop.id);
  const creditBills = mine.filter((e) => e.on_credit);
  const cashPurchases = mine.filter((e) => !e.on_credit);
  const shopPayments = payments.filter((p) => p.shop_id === shop.id).sort((a, b) => (a.payment_date < b.payment_date ? 1 : -1));
  const billed = Math.round((Number(shop.opening_due || 0) + sum(creditBills)) * 100) / 100;
  const paid = Math.round(shopPayments.reduce((s, p) => s + Number(p.amount), 0) * 100) / 100;
  return { shop, creditBills, cashPurchases, payments: shopPayments, billed, paid, due: Math.round((billed - paid) * 100) / 100 };
}

export interface StageStatus {
  stage: ContractorStage;
  /** Running total of stage amounts up to and including this one. */
  cumulative: number;
  paidTowards: number;
  status: "paid" | "partial" | "due";
}

/** Payments fill stages in order: the first stages are marked paid as money comes in. */
export function stageStatuses(stages: ContractorStage[], paidTotal: number): StageStatus[] {
  let cumulative = 0;
  return [...stages]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((stage) => {
      const before = cumulative;
      cumulative += Number(stage.amount);
      const paidTowards = Math.max(0, Math.min(Number(stage.amount), paidTotal - before));
      const status = paidTowards >= Number(stage.amount) && Number(stage.amount) > 0 ? "paid" : paidTowards > 0 ? "partial" : "due";
      return { stage, cumulative, paidTowards: Math.round(paidTowards * 100) / 100, status };
    });
}

export interface MaterialRate {
  categoryId: string;
  unit: string;
  count: number;
  totalQty: number;
  avgRate: number;
  minRate: number;
  maxRate: number;
  last: Expense;
  cheapest: Expense;
  purchases: Expense[];
}

/** Rates paid per material and unit, to compare shops and spot price rises. */
export function materialRates(expenses: Expense[]): MaterialRate[] {
  const groups = new Map<string, Expense[]>();
  for (const e of live(expenses)) {
    if (!e.quantity || !e.rate || !e.unit) continue;
    const key = `${e.category_id}|${e.unit.trim().toLowerCase()}`;
    const g = groups.get(key) ?? [];
    g.push(e);
    groups.set(key, g);
  }
  return Array.from(groups.entries())
    .map(([key, list]) => {
      const sorted = [...list].sort((a, b) => (a.expense_date < b.expense_date ? 1 : -1));
      const totalQty = list.reduce((s, e) => s + Number(e.quantity), 0);
      const totalAmt = list.reduce((s, e) => s + Number(e.rate) * Number(e.quantity), 0);
      const cheapest = list.reduce((m, e) => (Number(e.rate) < Number(m.rate) ? e : m));
      return {
        categoryId: key.split("|")[0],
        unit: list[0].unit!.trim(),
        count: list.length,
        totalQty,
        avgRate: Math.round((totalAmt / totalQty) * 100) / 100,
        minRate: Number(cheapest.rate),
        maxRate: Math.max(...list.map((e) => Number(e.rate))),
        last: sorted[0],
        cheapest,
        purchases: sorted,
      };
    })
    .sort((a, b) => b.count - a.count);
}

/** Splits an amount into two parts by percentage, rounding to the rupee so the parts add up exactly. */
export function splitAmount(total: number, thisPercent: number): [number, number] {
  const mine = Math.round((total * thisPercent) / 100);
  return [mine, Math.round((total - mine) * 100) / 100];
}

/** Agreed amount for a per-unit contract (e.g. 2,400 sq ft at ₹180). */
export function contractValue(rate: number | null | undefined, quantity: number | null | undefined): number {
  return Math.round(Number(rate || 0) * Number(quantity || 0) * 100) / 100;
}
