import { describe, expect, it } from "vitest";
import { normaliseTelugu, soundsLike, transliterate } from "./telugu";
import { parseVoice } from "./voice-parse";

const today = new Date(2026, 11, 21); // Mon 21 Dec 2026
const categories = [
  { id: "mason", name: "Mason" },
  { id: "plumber", name: "Plumber" },
  { id: "steel", name: "Steel" },
  { id: "cement", name: "Cement" },
  { id: "sand", name: "Sand and bricks" },
  { id: "transport", name: "Transport" },
  { id: "electrician", name: "Electrician" },
  { id: "misc", name: "Miscellaneous" },
];
const contractors = [
  { id: "c-ramesh", name: "Ramesh", category_id: "mason" },
  { id: "c-suresh", name: "Suresh Kumar", category_id: "plumber" },
  { id: "c-venkat", name: "వెంకట్", category_id: "electrician" },
];
const parse = (t: string) => parseVoice(t, { categories, contractors, today });

describe("transliterate", () => {
  it.each([
    ["రమేష్", "ramesh"],
    ["సురేష్", "suresh"],
    ["లక్ష్మీ", "lakshmee"],
  ])("%s -> %s", (te, en) => expect(transliterate(te)).toBe(en));

  it("compares names by sound", () => {
    expect(soundsLike("rameshu", "Ramesh")).toBe(true);
    expect(soundsLike("ramesh", "Suresh")).toBe(false);
  });
});

describe("Telugu numbers", () => {
  it.each([
    ["ఐదు వేలు", 5000],
    ["ఐదువేలు", 5000],
    ["రెండు వేల ఐదు వందలు", 2500],
    ["ఇరవై ఐదు వేలు", 25000],
    ["ఒక లక్ష ఇరవై వేలు", 120000],
    ["లక్ష రూపాయలు", 100000],
    ["రెండున్నర లక్షలు", 250000],
    ["అర లక్ష", 50000],
    ["పదిహేను వేలు", 15000],
    ["5000 రూపాయలు", 5000],
  ])("%s -> %d", (te, n) => {
    expect(parse(`మేస్త్రీకి ${te} ఇచ్చాను`).amount).toBe(n);
  });
});

describe("Telugu sentences", () => {
  it("advance to a mason by UPI today", () => {
    const d = parse("ఈరోజు మేస్త్రి రమేష్‌కి ఐదు వేలు అడ్వాన్స్ యూపీఐ లో ఇచ్చాను");
    expect(d).toMatchObject({
      date: "2026-12-21",
      amount: 5000,
      contractorId: "c-ramesh",
      categoryId: "mason",
      entryType: "advance",
      paymentMode: "upi",
    });
    expect(d.transcript).toContain("రమేష్");
  });

  it("cement bought yesterday in cash, shop name kept in Telugu", () => {
    const d = parse("నిన్న లక్ష్మీ ట్రేడర్స్ దగ్గర యాభై బస్తాల సిమెంట్ ఇరవై ఒక్క వేల ఐదు వందలు నగదు");
    expect(d.date).toBe("2026-12-20");
    expect(d.categoryId).toBe("cement");
    expect(d.paymentMode).toBe("cash");
    expect(d.paidTo).toBe("లక్ష్మీ ట్రేడర్స్");
  });

  it("a date in the month, PhonePe, final payment", () => {
    const d = parse("15వ తేదీ సురేష్ కి ఫైనల్ పేమెంట్ ముప్పై వేలు ఫోన్ పే");
    expect(d).toMatchObject({ date: "2026-12-15", amount: 30000, entryType: "final", paymentMode: "upi", contractorId: "c-suresh" });
  });

  it("spoken month and day", () => {
    expect(parse("డిసెంబర్ 5 స్టీల్ కడ్డీలు 40000").date).toBe("2026-12-05");
    expect(parse("5 డిసెంబర్ స్టీల్ 40000").categoryId).toBe("steel");
  });

  it("contractor whose name was typed in Telugu", () => {
    const d = parse("venkat ki wiring 8000 cash");
    expect(d.contractorId).toBe("c-venkat");
    expect(parse("వెంకట్ కి 8000").contractorId).toBe("c-venkat");
  });

  it("mixed Telugu and English words", () => {
    const d = parse("yesterday Ramesh ki 10000 advance ఇచ్చాను GPay");
    expect(d).toMatchObject({ date: "2026-12-20", amount: 10000, contractorId: "c-ramesh", entryType: "advance", paymentMode: "upi" });
  });

  it("days ago and transport", () => {
    const d = parse("మూడు రోజుల క్రితం లారీ కి 4500");
    expect(d.date).toBe("2026-12-18");
    expect(d.categoryId).toBe("transport");
    expect(d.amount).toBe(4500);
  });

  it("normalises to English the parser understands", () => {
    expect(normaliseTelugu("నిన్న ఐదువేలు నగదు")).toBe("yesterday five thousand cash");
  });
});
