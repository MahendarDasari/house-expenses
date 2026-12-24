// Everything the owner dashboard works out from the raw entries. Pure functions, no I/O.
import { agreedOf, contractorBalance, live, shopBalance } from "./totals";
import type { Category, Contractor, Expense, Phase, Shop, ShopPayment, StockCount } from "./types";

const round2 = (n: number) => Math.round(n * 100) / 100;

// ---- dates (yyyy-mm-dd strings, whole days, no time zones) ----

const toUtc = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
export const addDays = (iso: string, n: number) => new Date(toUtc(iso) + n * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) => Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
const maxIso = (a: string, b: string) => (a > b ? a : b);
const nextMonth = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
};

// ---- spend per month ----

export interface MonthTotal {
  key: string; // yyyy-mm
  total: number;
  topCategoryId: string | null;
}

/** One row per calendar month from the first entry to this month, including months with no spend. */
export function monthlySpend(expenses: Expense[], todayIso: string): MonthTotal[] {
  const thisMonth = todayIso.slice(0, 7);
  const list = live(expenses).filter((e) => e.expense_date.slice(0, 7) <= thisMonth);
  if (!list.length) return [];
  const months = new Map<string, Map<string, number>>();
  let first = thisMonth;
  for (const e of list) {
    const k = e.expense_date.slice(0, 7);
    if (k < first) first = k;
    const cats = months.get(k) ?? new Map<string, number>();
    cats.set(e.category_id, (cats.get(e.category_id) ?? 0) + Number(e.amount));
    months.set(k, cats);
  }
  const out: MonthTotal[] = [];
  for (let k = first; k <= thisMonth; k = nextMonth(k)) {
    const cats = Array.from(months.get(k) ?? []).sort((a, b) => b[1] - a[1]);
    out.push({ key: k, total: round2(cats.reduce((s, c) => s + c[1], 0)), topCategoryId: cats[0]?.[0] ?? null });
  }
  return out;
}

/** Drops the empty months after the last spend, so a house finished long ago doesn't end in blank bars. */
export function trimEmptyEnd(months: MonthTotal[]): MonthTotal[] {
  let end = months.length;
  while (end > 0 && months[end - 1].total === 0) end--;
  return months.slice(0, end);
}

/** Average of finished months, so a half-done month doesn't pull it down. */
export function averagePerMonth(months: MonthTotal[]): number {
  const full = months.length > 1 ? months.slice(0, -1) : months;
  return full.length ? Math.round(full.reduce((s, m) => s + m.total, 0) / full.length) : 0;
}

// ---- materials / work / other ----

export type SpendKind = "material" | "labour" | "other";

const TRADE = /mason|plumb|carpent|electrician|painter|weld|labou?r|cent(e)?ring|architect|engineer|contractor|coolie|fabricat/i;
const SERVICE = /transport|permission|fees?\b|connection|\bwater\b|borewell/i;
const LABOUR_ONLY = /labou?r|coolie|architect|engineer/i;
const MATERIAL = /steel|cement|sand|brick|block|tile|paint|wood|timber|plywood|glass|hardware|pipe|wire|granite|marble|aggregate|gravel|metal|door|window|sanitary|fitting|grill/i;

/** Material, work or other, from the category name and how the entry was recorded. */
export function spendKind(e: Expense, categoryName: string): SpendKind {
  if (e.contractor_id) return "labour";
  if (TRADE.test(categoryName)) {
    // Wires bought from a shop under "Electrician" are material; paying the electrician is work.
    const goods = Boolean(e.shop_id || (e.quantity && !/^days?$/i.test(e.unit ?? "")));
    return goods && !LABOUR_ONLY.test(categoryName) ? "material" : "labour";
  }
  if (SERVICE.test(categoryName)) return "other";
  // Custom categories can have any name (or be in Telugu), so a quantity is taken to mean goods.
  return MATERIAL.test(categoryName) || e.quantity ? "material" : "other";
}

export function spendByKind(expenses: Expense[], categories: Category[]): Record<SpendKind, number> {
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const out: Record<SpendKind, number> = { material: 0, labour: 0, other: 0 };
  for (const e of live(expenses)) out[spendKind(e, names.get(e.category_id) ?? "")] += Number(e.amount);
  return { material: round2(out.material), labour: round2(out.labour), other: round2(out.other) };
}

export function spendByPerson(expenses: Expense[]): { userId: string | null; total: number }[] {
  const m = new Map<string | null, number>();
  for (const e of live(expenses)) {
    if (e.on_credit) continue; // nobody has handed over money for this yet
    m.set(e.paid_by_user_id, (m.get(e.paid_by_user_id) ?? 0) + Number(e.amount));
  }
  return Array.from(m, ([userId, total]) => ({ userId, total: round2(total) })).sort((a, b) => b.total - a.total);
}

export function stillToPay(contractors: Contractor[], expenses: Expense[], shops: Shop[], payments: ShopPayment[]) {
  const toContractors = contractors
    .filter((c) => c.is_active && agreedOf(c) > 0)
    .reduce((s, c) => s + Math.max(0, contractorBalance(c, expenses).balance), 0);
  const toShops = shops.reduce((s, sh) => s + Math.max(0, shopBalance(sh, expenses, payments).due), 0);
  return { toContractors: round2(toContractors), toShops: round2(toShops) };
}

// ---- phases ----

export interface PhaseTemplate {
  kind: string;
  name: string;
  share: number;
  days: number;
}

// Typical shares and durations for an independent RCC house in India. Midpoints of ranges published by
// houseyog.com (cost of a 1,000 sq ft house), studiomatrx.org and bricknbolt.com (stage timeline), rounded to add to 100.
// They are only a starting point: the owner can change days and amounts for every phase.
export const PHASE_TEMPLATES: PhaseTemplate[] = [
  { kind: "foundation", name: "Foundation and plinth", share: 12, days: 45 },
  { kind: "structure", name: "Pillars, beams and slabs", share: 26, days: 90 },
  { kind: "walls", name: "Brick walls", share: 12, days: 45 },
  { kind: "services", name: "Electrical and plumbing", share: 12, days: 30 },
  { kind: "plaster", name: "Plastering", share: 8, days: 40 },
  { kind: "flooring", name: "Flooring and tiles", share: 11, days: 35 },
  { kind: "doors", name: "Doors and windows", share: 9, days: 25 },
  { kind: "finishing", name: "Painting and finishing", share: 10, days: 45 },
];

/** Spreads the finish dates of already completed phases between the start date and today, by typical length. */
export function guessDoneDates(days: number[], currentIndex: number, startIso: string, todayIso: string): (string | null)[] {
  const done = days.slice(0, currentIndex);
  // The current phase is assumed to be about half way through.
  const total = done.reduce((s, d) => s + d, 0) + (days[currentIndex] ?? 0) / 2;
  const elapsed = Math.max(0, daysBetween(startIso, todayIso));
  let run = 0;
  return days.map((d, i) => {
    if (i >= currentIndex) return null;
    run += d;
    return addDays(startIso, Math.floor((elapsed * run) / total));
  });
}

export type PhaseStatus = "done" | "current" | "upcoming";

export interface PhaseStat {
  phase: Phase;
  status: PhaseStatus;
  start: string;
  end: string;
  /** Days past its planned finish (current phase only). */
  lateDays: number;
  /** Owner's figure, or the typical share of the total budget; null when neither is known. */
  estimate: number | null;
  spent: number;
  count: number;
  remaining: number;
  overBy: number;
}

/** An overdue phase is assumed to need at least this much longer. */
const MIN_DAYS_LEFT = 7;

const ordered = (phases: Phase[]) => [...phases].sort((a, b) => a.sort_order - b.sort_order);

/** The phase running on a date: the first one not yet finished by then. */
export function phaseOnDate(phases: Phase[], iso: string): Phase | undefined {
  const list = ordered(phases);
  return list.find((p) => !p.done_on || p.done_on >= iso) ?? list[list.length - 1];
}

export function phaseOf(e: Expense, phases: Phase[]): Phase | undefined {
  return phases.find((p) => p.id === e.phase_id) ?? phaseOnDate(phases, e.expense_date);
}

export function phaseStats(phases: Phase[], expenses: Expense[], startIso: string, budget: number | null, todayIso: string): PhaseStat[] {
  const spent = new Map<string, { total: number; count: number }>();
  for (const e of live(expenses)) {
    const p = phaseOf(e, phases);
    if (!p) continue;
    const cur = spent.get(p.id) ?? { total: 0, count: 0 };
    spent.set(p.id, { total: cur.total + Number(e.amount), count: cur.count + 1 });
  }
  let start = startIso;
  let seenCurrent = false;
  return ordered(phases).map((phase) => {
    const status: PhaseStatus = phase.done_on ? "done" : seenCurrent ? "upcoming" : "current";
    if (status === "current") seenCurrent = true;
    const planEnd = addDays(start, phase.planned_days - 1);
    const lateDays = status === "current" ? Math.max(0, daysBetween(planEnd, todayIso)) : 0;
    const end = phase.done_on ?? (status === "current" && start <= todayIso ? maxIso(planEnd, addDays(todayIso, MIN_DAYS_LEFT - 1)) : planEnd);
    const s = spent.get(phase.id) ?? { total: 0, count: 0 };
    const estimate = phase.budget ?? (budget ? Math.round((budget * phase.share_pct) / 100) : null);
    const total = round2(s.total);
    const stat: PhaseStat = {
      phase,
      status,
      start,
      end,
      lateDays,
      estimate,
      spent: total,
      count: s.count,
      remaining: status === "done" || estimate === null ? 0 : Math.max(0, round2(estimate - total)),
      overBy: estimate === null ? 0 : Math.max(0, round2(total - estimate)),
    };
    start = addDays(end, 1);
    return stat;
  });
}

/**
 * Likely final cost: finished phases at what they really cost, the rest at the larger of estimate and spend.
 * A finished phase with no entries (finished before the app was used) counts at its estimate.
 */
export function likelyFinalCost(stats: PhaseStat[]): number | null {
  if (!stats.length || stats.some((s) => s.estimate === null)) return null;
  return Math.round(
    stats.reduce((sum, s) => sum + (s.status === "done" ? (s.count ? s.spent : s.estimate!) : Math.max(s.spent, s.estimate!)), 0),
  );
}

export interface ForecastMonth {
  key: string;
  amount: number;
  /** Phases that need the money, largest first. */
  phases: { phase: Phase; amount: number }[];
}

/** Spreads what each unfinished phase still needs evenly over its remaining days, then adds it up by month. */
export function cashForecast(stats: PhaseStat[], todayIso: string): ForecastMonth[] {
  const months = new Map<string, Map<string, number>>();
  const byId = new Map(stats.map((s) => [s.phase.id, s.phase]));
  for (const s of stats) {
    if (s.status === "done") continue;
    const from = maxIso(s.start, todayIso);
    const days = daysBetween(from, s.end) + 1;
    if (days <= 0) continue;
    for (let i = 0; i < days; i++) {
      const k = addDays(from, i).slice(0, 7);
      const m = months.get(k) ?? new Map<string, number>();
      m.set(s.phase.id, (m.get(s.phase.id) ?? 0) + s.remaining / days);
      months.set(k, m);
    }
  }
  return Array.from(months, ([key, m]) => {
    const phases = Array.from(m, ([id, amount]) => ({ phase: byId.get(id)!, amount: Math.round(amount) }))
      .filter((p) => p.amount > 0)
      .sort((a, b) => b.amount - a.amount);
    return { key, amount: phases.reduce((s, p) => s + p.amount, 0), phases };
  }).sort((a, b) => (a.key < b.key ? -1 : 1));
}

// ---- typical material needs ----

export interface MaterialNeed {
  material: "Cement" | "Steel" | "Sand" | "Aggregate (jelly)" | "Bricks";
  unit: string;
  quantity: number;
}

// Per sq ft of built-up area, mid-range of the thumb rules on bricknbolt.com and houseyog.com:
// cement 0.35-0.45 bags, steel 3-5 kg, sand 1.2-1.6 cft, aggregate 1.5-2 cft, bricks 8-10.
// Cement by phase follows houseyog.com; the split of the other materials is our own approximation.
const NEEDS: { material: MaterialNeed["material"]; unit: string; perSqFt: number; step: number; split: Record<string, number> }[] = [
  { material: "Cement", unit: "bags", perSqFt: 0.42, step: 5, split: { foundation: 0.18, structure: 0.47, walls: 0.17, plaster: 0.13, flooring: 0.05 } },
  { material: "Steel", unit: "kg", perSqFt: 4, step: 50, split: { foundation: 0.2, structure: 0.8 } },
  { material: "Sand", unit: "cft", perSqFt: 1.4, step: 25, split: { foundation: 0.12, structure: 0.28, walls: 0.22, plaster: 0.3, flooring: 0.08 } },
  { material: "Aggregate (jelly)", unit: "cft", perSqFt: 1.7, step: 25, split: { foundation: 0.25, structure: 0.7, flooring: 0.05 } },
  { material: "Bricks", unit: "nos", perSqFt: 9, step: 100, split: { foundation: 0.1, walls: 0.9 } },
];

/** Rough quantities one phase needs in total for a house of this built-up area. */
export function materialNeeds(kind: string, area: number | null | undefined): MaterialNeed[] {
  if (!area || area <= 0) return [];
  return NEEDS.filter((n) => n.split[kind]).map((n) => ({
    material: n.material,
    unit: n.unit,
    quantity: Math.max(n.step, Math.round((area * n.perSqFt * n.split[kind]) / n.step) * n.step),
  }));
}

/** False once every phase that uses this material is finished, so leftover steel doesn't raise an alarm. */
export function stillNeeded(categoryName: string, stats: PhaseStat[]): boolean {
  const uses = NEEDS.filter((n) => new RegExp(n.material.split(" ")[0].replace(/s$/, ""), "i").test(categoryName));
  if (!stats.length || !uses.length) return true;
  return stats.some((s) => s.status !== "done" && uses.some((n) => n.split[s.phase.kind]));
}

// ---- stock on site ----

const UNIT_ALIASES: [RegExp, string, number][] = [
  [/^bags?$/, "bags", 1],
  [/^(tons?|tonnes?|mt)$/, "kg", 1000],
  [/^(kgs?|kilos?)$/, "kg", 1],
  [/^loads?$/, "loads", 1],
  [/^(nos?|numbers?|pieces?|pcs)$/, "nos", 1],
  [/^(cft|cu\.? ?ft)$/, "cft", 1],
  [/^(sq\.? ?ft|sft)$/, "sq ft", 1],
  [/^(litres?|liters?|ltrs?)$/, "litres", 1],
];
const NOT_GOODS = /^(days?|trips?|hours?)$/;

export function canonicalUnit(unit: string): { unit: string; factor: number } {
  const u = unit.trim().toLowerCase();
  const hit = UNIT_ALIASES.find(([re]) => re.test(u));
  return hit ? { unit: hit[1], factor: hit[2] } : { unit: u, factor: 1 };
}

/**
 * Quantity that belongs to this house. Bills split between houses used to keep the full quantity on the first
 * house, so when quantity x rate matches the whole bill rather than this share, scale it down.
 */
export function ownQuantity(e: Expense): number {
  const q = Number(e.quantity ?? 0);
  if (!e.split_total || !e.rate) return q;
  const value = q * Number(e.rate);
  const isWholeBill = Math.abs(value - e.split_total) < Math.abs(value - Number(e.amount));
  return isWholeBill ? (q * Number(e.amount)) / e.split_total : q;
}

export interface StockLevel {
  categoryId: string;
  unit: string;
  bought: number;
  lastCount: StockCount | null;
  /** Bought after the last count. */
  boughtSince: number;
  /** Likely quantity on site today; null until someone counts once. */
  left: number | null;
  /** True when `left` includes a guess at what was used since the count. */
  estimated: boolean;
  perDay: number | null;
  daysLeft: number | null;
}

/** Shortest gap between counts that says anything about daily use. */
const MIN_USE_DAYS = 3;

export function stockLevels(expenses: Expense[], counts: StockCount[], categories: Category[], todayIso: string): StockLevel[] {
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const groups = new Map<string, { date: string; at: number; qty: number }[]>();
  for (const e of live(expenses)) {
    if (!e.quantity || !e.unit || NOT_GOODS.test(e.unit.trim().toLowerCase())) continue;
    if (spendKind(e, names.get(e.category_id) ?? "") !== "material") continue;
    const { unit, factor } = canonicalUnit(e.unit);
    const key = `${e.category_id}|${unit}`;
    const g = groups.get(key) ?? [];
    g.push({ date: e.expense_date, at: Date.parse(e.created_at) || 0, qty: ownQuantity(e) * factor });
    groups.set(key, g);
  }
  return Array.from(groups, ([key, buys]) => {
    const [categoryId, unit] = key.split("|");
    const mine = counts
      .filter((c) => c.category_id === categoryId && c.unit === unit)
      .sort((a, b) => (a.count_date === b.count_date ? Date.parse(a.created_at) - Date.parse(b.created_at) : a.count_date < b.count_date ? -1 : 1));
    const last = mine[mine.length - 1] ?? null;
    // A same-day bill counts as "after" only if it was entered after the count.
    const boughtBy = (c: StockCount) => {
      const at = Date.parse(c.created_at);
      return buys.reduce((s, b) => s + (b.date < c.count_date || (b.date === c.count_date && b.at <= at) ? b.qty : 0), 0);
    };
    const bought = round2(buys.reduce((s, b) => s + b.qty, 0));
    const base = { categoryId, unit, bought, lastCount: last };
    if (!last) return { ...base, boughtSince: 0, left: null, estimated: false, perDay: null, daysLeft: null };

    const prev = [...mine].reverse().find((c) => c.count_date < last.count_date);
    const firstBuy = buys.reduce((m, b) => (b.date < m ? b.date : m), buys[0].date);
    const used = (prev ? prev.quantity_left + boughtBy(last) - boughtBy(prev) : boughtBy(last)) - last.quantity_left;
    const useDays = daysBetween(prev ? prev.count_date : firstBuy, last.count_date);
    const perDay = used > 0 && useDays >= MIN_USE_DAYS ? used / useDays : null;

    const boughtSince = round2(bought - boughtBy(last));
    const sinceDays = Math.max(0, daysBetween(last.count_date, todayIso));
    const left = Math.max(0, Math.round(last.quantity_left + boughtSince - (perDay ?? 0) * sinceDays));
    return {
      ...base,
      boughtSince,
      left,
      estimated: perDay !== null && sinceDays > 0,
      perDay: perDay === null ? null : Math.round(perDay * 10) / 10,
      daysLeft: perDay === null ? null : Math.floor(left / perDay),
    };
  }).sort((a, b) => b.bought - a.bought);
}

// ---- price changes ----

/** How far the latest rate is above the average of the earlier purchases, in percent. */
export function rateRise(ratesNewestFirst: number[]): number | null {
  if (ratesNewestFirst.length < 2) return null;
  const [last, ...earlier] = ratesNewestFirst;
  const avg = earlier.reduce((s, r) => s + r, 0) / earlier.length;
  return avg > 0 ? Math.round(((last - avg) / avg) * 100) : null;
}
