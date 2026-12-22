// Turns a spoken sentence such as
//   "Yesterday paid mason Ramesh five thousand advance by UPI"
// into a draft entry. Anything it cannot work out is left undefined so the form
// can highlight it. Runs entirely in the browser; no paid speech service.

import type { EntryType, PaymentMode } from "./types";
import { hasTelugu, normaliseTelugu, soundsLike, teluguPaidTo, transliterate } from "./telugu";

export interface NamedItem {
  id: string;
  name: string;
}

export interface ContractorItem extends NamedItem {
  category_id: string | null;
}

export interface VoiceDraft {
  date?: string; // yyyy-mm-dd
  amount?: number;
  quantity?: number;
  unit?: string;
  rate?: number;
  onCredit?: boolean;
  shopId?: string;
  categoryId?: string;
  contractorId?: string;
  entryType?: EntryType;
  paymentMode?: PaymentMode;
  paidTo?: string;
  transcript: string;
}

const UNITS: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fourty: 40,
  fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, a: 1, an: 1,
};

const MULTIPLIERS: Record<string, number> = {
  hundred: 100,
  thousand: 1_000,
  k: 1_000,
  lakh: 100_000,
  lakhs: 100_000,
  lac: 100_000,
  lacs: 100_000,
  million: 1_000_000,
  crore: 10_000_000,
  crores: 10_000_000,
};

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5,
  jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9,
  oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

const ORDINAL_WORDS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9,
  tenth: 10, eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15,
  sixteenth: 16, seventeenth: 17, eighteenth: 18, nineteenth: 19, twentieth: 20,
  thirtieth: 30, "twenty-first": 21,
};

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

export function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(d: Date, n: number): Date {
  const c = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  c.setDate(c.getDate() + n);
  return c;
}

function validDate(y: number, m: number, d: number): Date | undefined {
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return undefined;
  return dt;
}

/** A spoken date without a year means the most recent such date, not a future one. */
function pastOrThisYear(m: number, d: number, today: Date): Date | undefined {
  let dt = validDate(today.getFullYear(), m, d);
  if (dt && dt > today) dt = validDate(today.getFullYear() - 1, m, d);
  return dt;
}

export function parseDate(text: string, today: Date): { date?: string; rest: string } {
  let t = text;
  const take = (re: RegExp) => {
    t = t.replace(re, " ");
  };

  if (/\bday before yesterday\b/.test(t)) {
    take(/\b(on )?day before yesterday\b/);
    return { date: toIsoDate(addDays(today, -2)), rest: t };
  }
  if (/\byesterday\b/.test(t)) {
    take(/\b(on )?yesterday\b/);
    return { date: toIsoDate(addDays(today, -1)), rest: t };
  }
  if (/\btoday\b/.test(t)) {
    take(/\b(on )?today\b/);
    return { date: toIsoDate(today), rest: t };
  }

  const ago = t.match(/\b(\d+|one|two|three|four|five|six|seven)\s+days?\s+(ago|back)\b/);
  if (ago) {
    const n = /^\d+$/.test(ago[1]) ? Number(ago[1]) : UNITS[ago[1]];
    take(new RegExp(ago[0]));
    return { date: toIsoDate(addDays(today, -n)), rest: t };
  }

  const wd = t.match(/\b(last|on)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
  if (wd) {
    const target = WEEKDAYS.indexOf(wd[2]);
    let diff = (today.getDay() - target + 7) % 7;
    if (diff === 0) diff = 7;
    take(new RegExp(wd[0]));
    return { date: toIsoDate(addDays(today, -diff)), rest: t };
  }

  // 15/12, 15-12-2026, 15.12.26 (Indian day-first order)
  // "2.5" is an amount ("2.5 lakh"), so dotted dates need a year: 15.12.26
  const num = t.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/) ?? t.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{2,4})\b/);
  if (num) {
    const d = Number(num[1]);
    const m = Number(num[2]);
    let y = num[3] ? Number(num[3]) : undefined;
    if (y !== undefined && y < 100) y += 2000;
    const dt = y ? validDate(y, m, d) : pastOrThisYear(m, d, today);
    if (dt) {
      take(new RegExp(num[0].replace(/[.]/g, "\\.")));
      return { date: toIsoDate(dt), rest: t };
    }
  }

  // "5 date" / "date 5" (Telugu "5వ తేదీ"), with or without a month after it
  const dn = t.match(/\b(\d{1,2})\s+date\b(?:\s+(?:of\s+)?([a-z]+))?/);
  if (dn) {
    const day = Number(dn[1]);
    const month = dn[2] && MONTHS[dn[2]] ? MONTHS[dn[2]] : undefined;
    const dt = month ? pastOrThisYear(month, day, today) : (() => {
      let d = validDate(today.getFullYear(), today.getMonth() + 1, day);
      if (d && d > today) d = validDate(today.getMonth() === 0 ? today.getFullYear() - 1 : today.getFullYear(), today.getMonth() === 0 ? 12 : today.getMonth(), day);
      return d;
    })();
    if (dt) {
      take(new RegExp(dn[0]));
      return { date: toIsoDate(dt), rest: t };
    }
  }

  const monthNames = Object.keys(MONTHS).join("|");
  const ordWords = Object.keys(ORDINAL_WORDS).join("|");
  const dayPart = `(\\d{1,2})(?:st|nd|rd|th)?|${ordWords}`;
  // "5th december", "the 5th of december 2026", "fifth december"
  const dm = t.match(
    new RegExp(`\\b(?:on\\s+)?(?:the\\s+)?(${dayPart})\\s+(?:of\\s+)?(${monthNames})\\b(?:,?\\s+(\\d{4}))?`),
  );
  // "december 5th", "december 5 2026"
  const md = t.match(
    new RegExp(`\\b(?:on\\s+)?(${monthNames})\\s+(?:the\\s+)?(${dayPart})\\b(?:,?\\s+(\\d{4}))?`),
  );
  const pick = dm
    ? { day: dm[1], month: dm[3], year: dm[4], whole: dm[0] }
    : md
      ? { day: md[2], month: md[1], year: md[4], whole: md[0] }
      : undefined;
  if (pick) {
    const dayNum = /^\d/.test(pick.day) ? parseInt(pick.day, 10) : ORDINAL_WORDS[pick.day];
    const m = MONTHS[pick.month];
    const dt = pick.year ? validDate(Number(pick.year), m, dayNum) : pastOrThisYear(m, dayNum, today);
    if (dt) {
      take(new RegExp(pick.whole));
      return { date: toIsoDate(dt), rest: t };
    }
  }

  return { rest: t };
}

/** Parses number words and digits: "5000", "5,000", "5k", "1.5 lakh", "twenty five thousand five hundred". */
export function parseAmount(text: string): { amount?: number; rest: string } {
  const tokens = text
    .replace(/₹|rs\.?|inr/g, " ")
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/(\d)\s*k\b/g, "$1 k")
    .replace(/-/g, " ")
    .split(/\s+/)
    .filter(Boolean);

  let best: { value: number; start: number; end: number } | undefined;

  for (let i = 0; i < tokens.length; i++) {
    let total = 0;
    let current = 0;
    let j = i;
    let used = false;
    let sawNumber = false;
    while (j < tokens.length) {
      const w = tokens[j];
      if (/^\d+(\.\d+)?$/.test(w)) {
        if (sawNumber && current !== 0 && !MULTIPLIERS[tokens[j - 1]]) break;
        current += parseFloat(w);
        sawNumber = true;
        used = true;
      } else if (w in UNITS && (w !== "a" && w !== "an" ? true : j + 1 < tokens.length && tokens[j + 1] in MULTIPLIERS)) {
        current += UNITS[w];
        sawNumber = true;
        used = true;
      } else if (w in MULTIPLIERS && (used || (w !== "k" && j === i))) {
        used = true;
        const mult = MULTIPLIERS[w];
        if (mult === 100) {
          current = (current || 1) * 100;
        } else {
          total += (current || 1) * mult;
          current = 0;
        }
      } else if (w === "and" && used && j + 1 < tokens.length && (tokens[j + 1] in UNITS || /^\d/.test(tokens[j + 1]))) {
        // "two thousand and five hundred"
      } else if (w === "point" && used && j + 1 < tokens.length && /^\d$|^(one|two|three|four|five|six|seven|eight|nine)$/.test(tokens[j + 1])) {
        const next = tokens[j + 1];
        const digit = /^\d$/.test(next) ? Number(next) : UNITS[next];
        current += digit / 10;
        j++;
      } else {
        break;
      }
      j++;
    }
    const value = Math.round((total + current) * 100) / 100;
    if (used && value > 0 && (!best || value > best.value)) {
      best = { value, start: i, end: j };
    }
    if (used) i = Math.max(i, j - 1);
  }

  if (!best) return { rest: text };
  const rest = [...tokens.slice(0, best.start), ...tokens.slice(best.end)].join(" ");
  return { amount: best.value, rest };
}

function normalise(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\u0900-\u0dff ]+/g, " ").replace(/\s+/g, " ").trim();
}

/** Category aliases so "steel rods" or "electrical" still land in the right bucket. */
const CATEGORY_ALIASES: Record<string, string[]> = {
  mason: ["mason", "masonry", "mestri", "maistry", "mistri"],
  "daily labour": ["labour", "labor", "labourers", "coolie", "kooli", "daily wage", "daily wages"],
  centring: ["centring", "centering", "shuttering", "centring work"],
  "borewell and water tanker": ["borewell", "bore well", "bore", "tanker", "water tanker", "water"],
  "permissions and fees": ["permission", "permissions", "ghmc", "hmda", "approval", "plan approval", "fees", "fee", "registration", "tax"],
  "electricity and water connection": ["connection", "meter", "current connection", "water connection", "electricity connection", "tsspdcl", "hmwssb"],
  "architect and engineer": ["architect", "engineer", "drawing", "drawings", "structural", "design"],
  plumber: ["plumber", "plumbing", "pipes", "pipe"],
  carpenter: ["carpenter", "carpentry", "wood", "door", "doors", "window", "windows"],
  electrician: ["electrician", "electrical", "electric", "wiring", "wires", "switches"],
  painter: ["painter", "painting", "paint", "putty"],
  steel: ["steel", "rods", "rod", "iron", "tmt", "binding wire"],
  cement: ["cement"],
  "sand and bricks": ["sand", "bricks", "brick", "blocks", "jelly", "aggregate", "metal"],
  tiles: ["tiles", "tile", "granite", "marble", "flooring"],
  transport: ["transport", "lorry", "truck", "tractor", "auto", "delivery", "freight"],
  miscellaneous: ["misc", "miscellaneous", "other", "others", "tea", "snacks", "pooja", "puja"],
};

function containsWord(hay: string, needle: string): boolean {
  if (!needle) return false;
  return (` ${hay} `).includes(` ${needle} `);
}

export function matchContractor(text: string, contractors: ContractorItem[]): ContractorItem | undefined {
  const t = normalise(text);
  let best: { c: ContractorItem; score: number } | undefined;
  for (const c of contractors) {
    const name = normalise(hasTelugu(c.name) ? transliterate(c.name) : c.name);
    if (!name) continue;
    let score = 0;
    if (containsWord(t, name)) score = 100 + name.length;
    else {
      const parts = name.split(" ").filter((p) => p.length >= 3);
      const hits = parts.filter((p) => containsWord(t, p));
      if (hits.length) score = 10 * hits.length + hits.join("").length;
    }
    if (score === 0) {
      // Spoken in Telugu: "రమేష్" arrives as "ramesh"/"rameshu"; compare by sound.
      const words = t.split(" ");
      const parts = name.split(" ").filter((p) => p.length >= 3);
      const hits = parts.filter((p) => words.some((w) => soundsLike(w, p)));
      if (hits.length) score = 5 * hits.length;
    }
    if (score > 0 && (!best || score > best.score)) best = { c, score };
  }
  return best?.c;
}

export function matchCategory(text: string, categories: NamedItem[], original?: string): NamedItem | undefined {
  if (original) {
    const hit = categories.find((c) => hasTelugu(c.name) && original.includes(c.name));
    if (hit) return hit;
  }
  const t = normalise(text);
  // 1. exact category name present (longest wins, so "sand and bricks" beats "sand")
  const byName = [...categories]
    .sort((a, b) => b.name.length - a.name.length)
    .find((c) => containsWord(t, normalise(c.name)));
  if (byName) return byName;
  // 2. alias or plural/singular forms
  for (const c of categories) {
    const key = normalise(c.name);
    const aliases = CATEGORY_ALIASES[key] ?? [key, key.replace(/s$/, ""), `${key}s`];
    if (aliases.some((a) => containsWord(t, a))) return c;
  }
  return undefined;
}

export function parseEntryType(text: string): EntryType | undefined {
  if (/\b(advance|advanced|adv)\b/.test(text)) return "advance";
  if (/\b(final|full and final|settlement|settled|balance payment|final payment)\b/.test(text)) return "final";
  if (/\b(bought|purchase|purchased|expense|spent|bill)\b/.test(text)) return "expense";
  return undefined;
}

export function parsePaymentMode(text: string): PaymentMode | undefined {
  if (/\b(upi|gpay|g pay|google pay|phonepe|phone pe|paytm|bhim)\b/.test(text)) return "upi";
  if (/\b(cash)\b/.test(text)) return "cash";
  if (/\b(cheque|check)\b/.test(text)) return "cheque";
  if (/\b(bank|neft|imps|rtgs|transfer|account transfer|net banking|netbanking)\b/.test(text)) return "bank";
  return undefined;
}

/** "paid to Sri Lakshmi Traders", "to Venkat hardware" -> the shop / person name. */
export function parsePaidTo(text: string): string | undefined {
  const m = text.match(
    /\b(?:paid to|given to|gave to|bought from|purchased from|from|to)\s+([a-z][a-z .&'-]{1,40}?)(?=\s+(?:for|by|via|through|in|on|as|using|amount|rupees|rs)\b|[,.]|$)/,
  );
  if (!m) return undefined;
  const name = m[1].trim();
  if (!name || /^(the|a|an|mason|plumber|carpenter|electrician|painter)$/.test(name)) return undefined;
  return name.replace(/\b\w/g, (c) => c.toUpperCase());
}

const UNIT_WORDS: [RegExp, string][] = [
  [/^(bags?|bag|bastas?)$/, "bags"],
  [/^(kgs?|kilos?|kilograms?)$/, "kg"],
  [/^(tons?|tonnes?|tonne)$/, "tons"],
  [/^(loads?)$/, "loads"],
  [/^(trips?|tractors?|lorr(?:y|ies)|tankers?)$/, "trips"],
  [/^(nos|numbers?|pieces?|pcs|units?)$/, "nos"],
  [/^(bricks?)$/, "nos"],
  [/^(sft|sqft)$/, "sq ft"],
  [/^(cft)$/, "cft"],
  [/^(rft)$/, "rft"],
  [/^(days?)$/, "days"],
  [/^(litres?|liters?)$/, "litres"],
];

function unitOf(word: string): string | undefined {
  return UNIT_WORDS.find(([re]) => re.test(word))?.[1];
}

/** "50 bags ... at 380", "50 bags at 380 each", "380 per bag", "2 loads @ 9500". */
export function parseQuantityRate(text: string): { quantity?: number; unit?: string; rate?: number } {
  const t = text.replace(/sq\.?\s*ft|square feet/g, "sqft").replace(/(\d),(?=\d)/g, "$1");
  const out: { quantity?: number; unit?: string; rate?: number } = {};
  // quantity: the number (digits or words, "fifty") just before a unit word
  const tokens = t.replace(/(\d)([a-z])/g, "$1 $2").split(/\s+/).filter(Boolean);
  for (let i = 1; i < tokens.length; i++) {
    const u = unitOf(tokens[i]);
    if (!u) continue;
    let j = i;
    while (j > 0 && (/^\d+(\.\d+)?$/.test(tokens[j - 1]) || tokens[j - 1] in UNITS || tokens[j - 1] in MULTIPLIERS || tokens[j - 1] === "and")) j--;
    if (j === i) continue;
    const { amount } = parseAmount(tokens.slice(j, i).join(" "));
    if (amount) {
      out.quantity = amount;
      out.unit = u;
      break;
    }
  }
  const r =
    t.match(/(?:\bat|@|\brate(?: is| of)?)\s*(?:rs\.?\s*|₹\s*)?(\d+(?:\.\d+)?)/) ??
    t.match(/(\d+(?:\.\d+)?)\s*(?:rs\s*|rupees\s*)?(?:per|each|a|every)\s+(?:bag|kg|ton|tonne|load|trip|piece|brick|unit|sqft|day|litre|one)\b/) ??
    t.match(/(\d+(?:\.\d+)?)\s*(?:rs\s*|rupees\s*)?each\b/);
  if (r) out.rate = Number(r[1]);
  return out;
}

export function parseCredit(text: string): boolean {
  return /\b(on credit|credit|udhaar|udhar|udari|pay later|later payment|not paid|baaki|baki pettanu)\b/.test(text);
}

export function parseVoice(
  transcript: string,
  opts: { categories: NamedItem[]; contractors: ContractorItem[]; shops?: ContractorItem[]; today?: Date },
): VoiceDraft {
  const today = opts.today ?? new Date();
  const telugu = hasTelugu(transcript);
  const english = telugu ? normaliseTelugu(transcript) : transcript;
  const lower = ` ${english.toLowerCase().replace(/[!?]/g, " ")} `;
  const draft: VoiceDraft = { transcript: transcript.trim() };

  const { date, rest: afterDate } = parseDate(lower, today);
  if (date) draft.date = date;

  const { amount } = parseAmount(afterDate.replace(/\b(\d{1,2})(st|nd|rd|th)\b/g, " "));
  if (amount !== undefined) draft.amount = amount;

  // Quantity x rate: "50 bags at 380" means ₹19,000 unless a bigger total was also said.
  const qr = parseQuantityRate(afterDate);
  if (qr.quantity && qr.unit) {
    draft.quantity = qr.quantity;
    draft.unit = qr.unit;
  }
  if (qr.rate && qr.quantity) {
    draft.rate = qr.rate;
    const product = Math.round(qr.quantity * qr.rate * 100) / 100;
    if (draft.amount === undefined || draft.amount === qr.rate || draft.amount === qr.quantity || draft.amount < product) draft.amount = product;
  }
  if (parseCredit(lower)) draft.onCredit = true;

  const contractor = matchContractor(lower, opts.contractors);
  if (contractor) {
    draft.contractorId = contractor.id;
    if (contractor.category_id) draft.categoryId = contractor.category_id;
  }
  if (!draft.categoryId) {
    const cat = matchCategory(lower, opts.categories, telugu ? transcript : undefined);
    if (cat) draft.categoryId = cat.id;
  }

  draft.entryType = parseEntryType(lower) ?? (contractor ? undefined : "expense");
  draft.paymentMode = parsePaymentMode(lower);

  if (!contractor && opts.shops?.length) {
    const shop = matchContractor(lower, opts.shops);
    if (shop) {
      draft.shopId = shop.id;
      if (!draft.categoryId && shop.category_id) draft.categoryId = shop.category_id;
    }
  }

  if (!contractor && !draft.shopId) {
    const paidTo = (telugu ? teluguPaidTo(transcript) : undefined) ?? parsePaidTo(lower);
    if (paidTo) draft.paidTo = paidTo;
  }
  return draft;
}
