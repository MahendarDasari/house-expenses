import { describe, expect, it } from "vitest";
import {
  averagePerMonth, cashForecast, guessDoneDates, likelyFinalCost, materialNeeds, monthlySpend, ownQuantity, PHASE_TEMPLATES,
  phaseOf, phaseStats, rateRise, spendByKind, spendByPerson, stillNeeded, stockLevels, trimEmptyEnd,
} from "./analytics";
import type { Category, Expense, Phase, StockCount } from "./types";

const cat = (id: string, name: string): Category => ({ id, project_id: "p", name, sort_order: 0, is_hidden: false });
const cats = [cat("cement", "Cement"), cat("steel", "Steel"), cat("elec", "Electrician"), cat("misc", "Miscellaneous"), cat("water", "Borewell and water tanker"), cat("te", "కిటికీ గ్రిల్స్")];
let n = 0;
const exp = (date: string, amount: number, category_id: string, extra: Partial<Expense> = {}): Expense => ({
  id: String(++n), project_id: "p", expense_date: date, amount, category_id, contractor_id: null, entry_type: "expense", paid_to: null,
  payment_mode: "cash", paid_by_user_id: "u", note: null, voice_transcript: null, created_by: "u", updated_by: null,
  created_at: `${date}T06:00:00Z`, updated_at: "", deleted_at: null, ...extra,
});
const phase = (kind: string, order: number, days: number, share: number, done: string | null = null, budget: number | null = null): Phase => ({
  id: kind, project_id: "p", kind, name: kind, sort_order: order, planned_days: days, share_pct: share, budget, done_on: done,
});
const count = (date: string, left: number, at = `${date}T12:00:00Z`): StockCount => ({
  id: date + at, project_id: "p", category_id: "cement", unit: "bags", quantity_left: left, count_date: date, created_by: "u", created_at: at,
});

describe("monthly spend", () => {
  const list = [exp("2026-10-05", 100, "cement"), exp("2026-10-06", 300, "steel"), exp("2026-12-01", 50, "cement"), exp("2026-12-02", 999, "cement", { deleted_at: "x" })];
  it("fills empty months and names the top category", () => {
    expect(monthlySpend(list, "2026-12-22")).toEqual([
      { key: "2026-10", total: 400, topCategoryId: "steel" },
      { key: "2026-11", total: 0, topCategoryId: null },
      { key: "2026-12", total: 50, topCategoryId: "cement" },
    ]);
  });
  it("crosses the year end and averages finished months only", () => {
    const m = monthlySpend(list, "2027-01-02");
    expect(m.map((x) => x.key)).toEqual(["2026-10", "2026-11", "2026-12", "2027-01"]);
    expect(averagePerMonth(m)).toBe(150);
    expect(averagePerMonth([])).toBe(0);
  });
  it("drops only the empty months after the last spend", () => {
    const m = trimEmptyEnd(monthlySpend(list, "2027-06-10"));
    expect(m.map((x) => x.key)).toEqual(["2026-10", "2026-11", "2026-12"]);
    expect(trimEmptyEnd([])).toEqual([]);
  });
});

describe("kinds and people", () => {
  it("separates material, work and other", () => {
    const r = spendByKind(
      [
        exp("2026-12-01", 10, "cement"),
        exp("2026-12-01", 20, "elec"),
        exp("2026-12-01", 40, "elec", { shop_id: "s" }),
        exp("2026-12-01", 80, "cement", { contractor_id: "c" }),
        exp("2026-12-01", 160, "water", { quantity: 2, unit: "loads" }),
        exp("2026-12-01", 320, "te", { quantity: 4, unit: "nos" }),
      ],
      cats,
    );
    expect(r).toEqual({ material: 10 + 40 + 320, labour: 20 + 80, other: 160 });
  });
  it("leaves unpaid credit bills out of who paid", () => {
    expect(spendByPerson([exp("2026-12-01", 10, "cement"), exp("2026-12-01", 90, "cement", { on_credit: true })])).toEqual([{ userId: "u", total: 10 }]);
  });
});

describe("phases", () => {
  const phases = [phase("a", 1, 30, 20, "2026-11-10"), phase("b", 2, 30, 50), phase("c", 3, 30, 30)];
  it("templates add up to 100%", () => {
    expect(PHASE_TEMPLATES.reduce((s, p) => s + p.share, 0)).toBe(100);
  });
  it("puts an entry in the phase running on its date unless overridden", () => {
    expect(phaseOf(exp("2026-11-10", 1, "cement"), phases)?.id).toBe("a");
    expect(phaseOf(exp("2026-11-11", 1, "cement"), phases)?.id).toBe("b");
    expect(phaseOf(exp("2027-06-01", 1, "cement"), phases)?.id).toBe("b");
    expect(phaseOf(exp("2026-11-11", 1, "cement", { phase_id: "c" }), phases)?.id).toBe("c");
  });
  it("chains dates, pushes later phases when the current one is late", () => {
    const s = phaseStats(phases, [exp("2026-12-01", 600, "cement")], "2026-10-01", 1000, "2026-12-22");
    expect(s.map((x) => x.status)).toEqual(["done", "current", "upcoming"]);
    expect(s[1]).toMatchObject({ start: "2026-11-11", end: "2026-12-28", lateDays: 12, estimate: 500, spent: 600, remaining: 0, overBy: 100 });
    expect(s[2]).toMatchObject({ start: "2026-12-29", end: "2027-01-27", remaining: 300 });
    // finished phase had no entries, so it counts at its estimate: 200 + 600 + 300
    expect(likelyFinalCost(s)).toBe(1100);
  });
  it("spreads what is left over the months and keeps the total", () => {
    const s = phaseStats(phases, [exp("2026-12-01", 200, "cement")], "2026-10-01", 1000, "2026-12-22");
    const f = cashForecast(s, "2026-12-22");
    expect(f.map((x) => x.key)).toEqual(["2026-12", "2027-01"]);
    expect(f.reduce((t, x) => t + x.amount, 0)).toBe(600);
    expect(f[0].phases.map((p) => p.phase.id)).toEqual(["b", "c"]);
  });
  it("has no estimate without a budget, and prefers the owner's figure", () => {
    expect(likelyFinalCost(phaseStats(phases, [], "2026-10-01", null, "2026-12-22"))).toBeNull();
    expect(phaseStats([phase("a", 1, 30, 20, null, 777)], [], "2026-10-01", 1000, "2026-10-02")[0].estimate).toBe(777);
  });
  it("guesses finish dates in order, before today", () => {
    const g = guessDoneDates([45, 90, 45], 2, "2026-07-01", "2026-12-22");
    expect(g[2]).toBeNull();
    expect(g[0]! < g[1]! && g[1]! < "2026-12-22").toBe(true);
  });
  it("stops asking for steel once the structure is done", () => {
    const s = phaseStats([phase("structure", 1, 30, 50, "2026-11-01"), phase("walls", 2, 30, 50)], [], "2026-10-01", null, "2026-12-01");
    expect([stillNeeded("Steel", s), stillNeeded("Cement", s), stillNeeded("Sand and bricks", s), stillNeeded("Tiles", s)]).toEqual([false, true, true, true]);
  });
  it("needs no materials without an area", () => {
    expect(materialNeeds("walls", null)).toEqual([]);
    expect(materialNeeds("structure", 1000)[0]).toEqual({ material: "Cement", unit: "bags", quantity: 195 });
  });
});

describe("stock", () => {
  const buys = [exp("2026-12-01", 40000, "cement", { quantity: 100, unit: "Bags" }), exp("2026-12-15", 20000, "cement", { quantity: 50, unit: "bags" })];
  it("knows only what was bought until the first count", () => {
    expect(stockLevels(buys, [], cats, "2026-12-22")[0]).toMatchObject({ bought: 150, left: null, daysLeft: null });
  });
  it("works out daily use and estimates today from the last count", () => {
    // 100 bought on the 1st, 40 left on the 11th = 6 a day. 50 more came on the 15th.
    const [s] = stockLevels(buys, [count("2026-12-11", 40)], cats, "2026-12-16");
    expect(s).toMatchObject({ boughtSince: 50, perDay: 6, left: 60, estimated: true, daysLeft: 10 });
  });
  it("uses the two latest counts for daily use", () => {
    // between the counts: 40 + 50 - 50 = 40 used in 8 days
    const [s] = stockLevels(buys, [count("2026-12-11", 40), count("2026-12-19", 50)], cats, "2026-12-19");
    expect(s).toMatchObject({ perDay: 5, left: 50, estimated: false, daysLeft: 10 });
  });
  it("never goes below zero and orders same-day bills by entry time", () => {
    expect(stockLevels(buys, [count("2026-12-11", 40)], cats, "2027-02-01")[0].left).toBe(0);
    const early = count("2026-12-15", 10, "2026-12-15T05:00:00Z");
    expect(stockLevels(buys, [early], cats, "2026-12-15")[0]).toMatchObject({ boughtSince: 50, left: 60 });
  });
  it("merges tons and kg and skips things that are not goods", () => {
    const r = stockLevels(
      [exp("2026-12-01", 1, "steel", { quantity: 2, unit: "tons" }), exp("2026-12-02", 1, "steel", { quantity: 500, unit: "kg" }), exp("2026-12-02", 1, "misc", { quantity: 3, unit: "days" }), exp("2026-12-02", 1, "water", { quantity: 3, unit: "loads" })],
      [], cats, "2026-12-22",
    );
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ unit: "kg", bought: 2500 });
  });
  it("counts only this house's share of a split bill", () => {
    expect(ownQuantity(exp("2026-12-01", 10000, "cement", { quantity: 50, rate: 400, split_total: 20000 }))).toBe(25);
    expect(ownQuantity(exp("2026-12-01", 10000, "cement", { quantity: 25, rate: 400, split_total: 20000 }))).toBe(25);
  });
});

it("price rise compares the latest rate with earlier ones", () => {
  expect(rateRise([420, 400, 380])).toBe(8);
  expect(rateRise([420])).toBeNull();
});
