import { describe, expect, it } from "vitest";
import { parseAmount, parseDate, parseVoice } from "./voice-parse";

const today = new Date(2026, 11, 21); // 21 Dec 2026 (Monday)
const categories = [
  { id: "mason", name: "Mason" },
  { id: "plumber", name: "Plumber" },
  { id: "steel", name: "Steel" },
  { id: "cement", name: "Cement" },
  { id: "sand", name: "Sand and bricks" },
  { id: "transport", name: "Transport" },
  { id: "misc", name: "Miscellaneous" },
];
const contractors = [
  { id: "c-ramesh", name: "Ramesh", category_id: "mason" },
  { id: "c-suresh", name: "Suresh Kumar", category_id: "plumber" },
];
const parse = (t: string) => parseVoice(t, { categories, contractors, today });

describe("parseAmount", () => {
  it.each([
    ["5000", 5000],
    ["5,000", 5000],
    ["₹12,500", 12500],
    ["rs. 750", 750],
    ["5k", 5000],
    ["five thousand", 5000],
    ["twenty five thousand five hundred", 25500],
    ["two thousand and five hundred", 2500],
    ["1.5 lakh", 150000],
    ["one lakh twenty thousand", 120000],
    ["2 lakhs", 200000],
    ["a thousand", 1000],
    ["three hundred", 300],
    ["1 crore", 10000000],
  ])("%s -> %d", (text, expected) => {
    expect(parseAmount(text).amount).toBe(expected);
  });

  it("returns nothing when there is no number", () => {
    expect(parseAmount("paid mason by upi").amount).toBeUndefined();
  });
});

describe("parseDate", () => {
  it.each([
    ["today", "2026-12-21"],
    ["yesterday", "2026-12-20"],
    ["day before yesterday", "2026-12-19"],
    ["3 days ago", "2026-12-18"],
    ["last friday", "2026-12-18"],
    ["on monday", "2026-12-14"],
    ["15/12", "2026-12-15"],
    ["5-1-2027", "2027-01-05"],
    ["on 5th december", "2026-12-05"],
    ["december 3rd", "2026-12-03"],
    ["the fifth of december", "2026-12-05"],
    ["25th december", "2025-12-25"], // future date without a year means last year
    ["10 march 2026", "2026-03-10"],
  ])("%s -> %s", (text, expected) => {
    expect(parseDate(` ${text} `, today).date).toBe(expected);
  });

  it("leaves the date blank when none is spoken", () => {
    expect(parseDate(" paid mason 5000 ", today).date).toBeUndefined();
  });
});

describe("parseVoice", () => {
  it("handles the PRD example", () => {
    const d = parse("Today paid mason Ramesh five thousand advance by UPI");
    expect(d).toMatchObject({
      date: "2026-12-21",
      amount: 5000,
      contractorId: "c-ramesh",
      categoryId: "mason",
      entryType: "advance",
      paymentMode: "upi",
    });
  });

  it("matches a contractor by first name and inherits the category", () => {
    const d = parse("yesterday gave Suresh 2000 cash");
    expect(d).toMatchObject({ date: "2026-12-20", amount: 2000, contractorId: "c-suresh", categoryId: "plumber", paymentMode: "cash" });
  });

  it("treats material purchases as general expenses", () => {
    const d = parse("Bought 50 bags cement for 21,000 from Lakshmi traders on 15/12 by gpay");
    expect(d.categoryId).toBe("cement");
    expect(d.contractorId).toBeUndefined();
    expect(d.entryType).toBe("expense");
    expect(d.paymentMode).toBe("upi");
    expect(d.date).toBe("2026-12-15");
    expect(d.amount).toBe(21000);
  });

  it("does not take the day of the month as the amount", () => {
    const d = parse("on 5th december paid 3000 for steel rods");
    expect(d.amount).toBe(3000);
    expect(d.categoryId).toBe("steel");
    expect(d.date).toBe("2026-12-05");
  });

  it("finds paid-to names", () => {
    const d = parse("paid 4500 to Sri Venkateswara Transport for lorry by cash");
    expect(d.paidTo).toBe("Sri Venkateswara Transport");
    expect(d.categoryId).toBe("transport");
  });

  it("recognises a final payment by bank transfer", () => {
    const d = parse("final payment to Ramesh one lakh twenty thousand by NEFT");
    expect(d).toMatchObject({ amount: 120000, entryType: "final", paymentMode: "bank", contractorId: "c-ramesh" });
  });

  it("leaves unknowns blank", () => {
    const d = parse("something happened");
    expect(d.amount).toBeUndefined();
    expect(d.categoryId).toBeUndefined();
    expect(d.date).toBeUndefined();
    expect(d.transcript).toBe("something happened");
  });
});

describe("parsePaidTo from purchases", () => {
  it("reads the shop after 'from'", () => {
    const d = parseVoice("yesterday bought 50 bags cement for 21,500 from Lakshmi Traders by cash", { categories, contractors, today });
    expect(d.paidTo).toBe("Lakshmi Traders");
    expect(d.amount).toBe(21500);
  });
});

describe("quantity, rate, credit, shops and new categories", () => {
  const cats = [...categories, { id: "labour", name: "Daily labour" }, { id: "bore", name: "Borewell and water tanker" }, { id: "perm", name: "Permissions and fees" }, { id: "cent", name: "Centring" }];
  const shops = [{ id: "s-lak", name: "Lakshmi Traders", category_id: "cement" }];
  const p = (t: string) => parseVoice(t, { categories: cats, contractors, shops, today });

  it("50 bags at 380 -> ₹19,000", () => {
    expect(p("bought 50 bags cement at 380 each")).toMatchObject({ quantity: 50, unit: "bags", rate: 380, amount: 19000, categoryId: "cement" });
  });
  it("rate per unit phrasing", () => {
    expect(p("2 loads sand 9500 per load")).toMatchObject({ quantity: 2, unit: "loads", rate: 9500, amount: 19000, categoryId: "sand" });
  });
  it("keeps a spoken total when it is larger (e.g. with transport)", () => {
    expect(p("50 bags cement at 380 total 19500").amount).toBe(19500);
  });
  it("credit purchase from a known shop", () => {
    expect(p("took 100 bags cement from Lakshmi Traders on credit at 375")).toMatchObject({ shopId: "s-lak", onCredit: true, amount: 37500, quantity: 100 });
  });
  it("new Hyderabad categories", () => {
    expect(p("paid 6000 for water tanker").categoryId).toBe("bore");
    expect(p("GHMC permission fee 25000").categoryId).toBe("perm");
    expect(p("daily labour 4 people 3200 cash").categoryId).toBe("labour");
    expect(p("centering material rent 15000").categoryId).toBe("cent");
    expect(p("paid mason 5000").categoryId).toBe("mason");
  });
  it("Telugu bags, rate and credit", () => {
    const d = p("లక్ష్మీ ట్రేడర్స్ దగ్గర యాభై బస్తాలు సిమెంట్ 380 చొప్పున అప్పుగా");
    expect(d).toMatchObject({ quantity: 50, unit: "bags", rate: 380, amount: 19000, onCredit: true, categoryId: "cement" });
  });
});
