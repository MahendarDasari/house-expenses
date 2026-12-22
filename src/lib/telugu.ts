// Telugu support for voice entry.
//
// The phone's speech recogniser (te-IN) writes what it hears in Telugu script, and often writes
// English words the way they sound ("అడ్వాన్స్", "యూపీఐ"). Telugu also joins words together
// ("ఐదువేలు", "రమేష్‌కి"). Rather than a second parser, we rewrite the Telugu keywords we care
// about into the English words the existing parser already understands, and transliterate any
// remaining Telugu (usually names) into Latin letters so they can be matched against contractor
// names typed in English.

export const TELUGU_RE = /[\u0C00-\u0C7F]/;

export function hasTelugu(text: string): boolean {
  return TELUGU_RE.test(text);
}

// Longest keys are applied first, so "పదిహేను" (15) wins over "పది" (10), "వేలు" over "వేల".
const PHRASES: [string, string][] = [
  // dates
  ["ఈ రోజు", "today"], ["ఈరోజు", "today"], ["ఇవాళ", "today"], ["ఈ రోజే", "today"], ["ఈరోజే", "today"],
  ["నిన్నటి", "yesterday"], ["నిన్న", "yesterday"],
  ["మొన్న", "day before yesterday"],
  ["రోజుల క్రితం", "days ago"], ["రోజుల కిందట", "days ago"], ["రోజు క్రితం", "days ago"],
  ["వ తేదీన", " date"], ["వ తేదీ", " date"], ["తేదీన", "date"], ["తేదీ", "date"], ["తారీఖున", "date"], ["తారీఖు", "date"], ["తారీకు", "date"],
  ["జనవరి", " january "], ["ఫిబ్రవరి", " february "], ["మార్చి", " march "], ["ఏప్రిల్", " april "],
  ["జూన్", " june "], ["జూలై", " july "], ["ఆగస్టు", " august "], ["ఆగస్ట్", " august "],
  ["సెప్టెంబర్", " september "], ["సెప్టెంబరు", " september "], ["అక్టోబర్", " october "], ["అక్టోబరు", " october "],
  ["నవంబర్", " november "], ["నవంబరు", " november "], ["డిసెంబర్", " december "], ["డిసెంబరు", " december "],

  // numbers
  ["ఒకటిన్నర", " 1.5 "], ["రెండున్నర", " 2.5 "], ["మూడున్నర", " 3.5 "], ["నాలుగున్నర", " 4.5 "], ["ఐదున్నర", " 5.5 "],
  ["అర లక్ష", " 0.5 lakh "], ["అర వెయ్యి", " 500 "],
  ["పదకొండు", " eleven "], ["పన్నెండు", " twelve "], ["పదమూడు", " thirteen "], ["పద్నాలుగు", " fourteen "],
  ["పదిహేను", " fifteen "], ["పదహారు", " sixteen "], ["పదిహేడు", " seventeen "], ["పద్దెనిమిది", " eighteen "],
  ["పంతొమ్మిది", " nineteen "], ["పందొమ్మిది", " nineteen "],
  ["ఇరవై", " twenty "], ["ముప్పై", " thirty "], ["ముప్ఫై", " thirty "], ["నలభై", " forty "], ["నలబై", " forty "],
  ["యాభై", " fifty "], ["యాబై", " fifty "], ["అరవై", " sixty "], ["డెబ్బై", " seventy "], ["డెబ్భై", " seventy "],
  ["ఎనభై", " eighty "], ["ఎనబై", " eighty "], ["తొంభై", " ninety "], ["తొంబై", " ninety "],
  ["ఒకటి", " one "], ["ఒక ", " one "], ["రెండు", " two "], ["మూడు", " three "], ["నాలుగు", " four "], ["ఐదు", " five "],
  ["అయిదు", " five "], ["ఆరు", " six "], ["ఏడు", " seven "], ["ఎనిమిది", " eight "], ["తొమ్మిది", " nine "], ["పది", " ten "],
  ["వందలు", " hundred "], ["వందల", " hundred "], ["వంద", " hundred "], ["నూరు", " hundred "],
  ["వేలు", " thousand "], ["వేల", " thousand "], ["వెయ్యి", " thousand "], ["వేయి", " thousand "],
  ["లక్షలు", " lakh "], ["లక్షల", " lakh "], ["లక్ష", " lakh "], ["కోట్లు", " crore "], ["కోటి", " crore "],
  ["రూపాయలు", " rs "], ["రూపాయిలు", " rs "], ["రూపాయల", " rs "], ["రూపాయి", " rs "],

  // trades and materials
  ["మేస్త్రీ", " mason "], ["మేస్త్రి", " mason "], ["మేసన్", " mason "], ["తాపీ", " mason "], ["కూలీలు", " labour "], ["కూలీ", " labour "], ["కూలి", " labour "], ["సెంట్రింగ్", " centring "],
  ["ప్లంబర్", " plumber "], ["ప్లంబింగ్", " plumbing "], ["పైపులు", " pipes "], ["పైప్", " pipe "],
  ["కార్పెంటర్", " carpenter "], ["వడ్రంగి", " carpenter "], ["తలుపులు", " doors "], ["కిటికీలు", " windows "], ["చెక్క", " wood "],
  ["ఎలక్ట్రీషియన్", " electrician "], ["ఎలక్ట్రిషియన్", " electrician "], ["ఎలక్ట్రికల్", " electrical "], ["కరెంటు", " electric "], ["కరెంట్", " electric "], ["వైరింగ్", " wiring "], ["వైర్లు", " wires "],
  ["పెయింటర్", " painter "], ["పెయింటింగ్", " painting "], ["పెయింట్", " paint "], ["రంగులు", " paint "], ["పుట్టీ", " putty "],
  ["స్టీల్", " steel "], ["ఇనుము", " iron "], ["కడ్డీలు", " rods "], ["రాడ్లు", " rods "], ["రాడ్స్", " rods "],
  ["సిమెంట్", " cement "], ["సిమెంటు", " cement "],
  ["ఇసుక", " sand "], ["ఇటుకలు", " bricks "], ["ఇటికలు", " bricks "], ["ఇటుక", " bricks "], ["బ్రిక్స్", " bricks "], ["కంకర", " jelly "], ["జెల్లీ", " jelly "],
  ["టైల్స్", " tiles "], ["గ్రానైట్", " granite "], ["మార్బుల్", " marble "],
  ["ట్రాన్స్‌పోర్ట్", " transport "], ["ట్రాన్స్పోర్ట్", " transport "], ["రవాణా", " transport "], ["లారీ", " lorry "], ["ట్రాక్టర్", " tractor "], ["ఆటో", " auto "],
  ["ఇతరాలు", " others "], ["ఇతర", " other "], ["పూజ", " pooja "], ["టిఫిన్", " snacks "],

  // entry type
  ["అడ్వాన్స్‌గా", " advance "], ["అడ్వాన్సుగా", " advance "], ["అడ్వాన్స్", " advance "], ["అడ్వాన్సు", " advance "], ["ముందస్తు", " advance "],
  ["ఫైనల్ పేమెంట్", " final payment "], ["ఫైనల్", " final "], ["చివరి", " final "], ["సెటిల్మెంట్", " settlement "], ["సెటిల్", " settled "],
  ["కొన్నాను", " bought "], ["కొన్నాం", " bought "], ["కొనుగోలు", " purchase "], ["బిల్లు", " bill "],

  // payment mode
  ["ఫోన్ పే", " phonepe "], ["ఫోన్‌పే", " phonepe "], ["ఫోన్పే", " phonepe "], ["గూగుల్ పే", " gpay "], ["జీపే", " gpay "], ["జిపే", " gpay "],
  ["యూపీఐ", " upi "], ["యుపిఐ", " upi "], ["యూపిఐ", " upi "], ["పేటీఎం", " paytm "],
  ["క్యాష్", " cash "], ["క్యాషు", " cash "], ["నగదు", " cash "],
  ["చెక్కు", " cheque "], ["చెక్", " cheque "],
  ["నెఫ్ట్", " neft "], ["బ్యాంకు", " bank "], ["బ్యాంక్", " bank "], ["అకౌంట్", " account transfer "], ["ట్రాన్స్ఫర్", " transfer "], ["ట్రాన్స్‌ఫర్", " transfer "],

  // quantity, rate, credit, Hyderabad site words
  ["బస్తాలు", " bags "], ["బస్తాల", " bags "], ["బస్తా", " bag "], ["బ్యాగులు", " bags "],
  ["కిలోలు", " kg "], ["కిలో", " kg "], ["టన్నులు", " tons "], ["టన్ను", " ton "], ["లోడ్లు", " loads "], ["లోడు", " load "], ["లోడ్", " load "],
  ["ట్రిప్పులు", " trips "], ["ట్రిప్", " trip "], ["ట్యాంకర్లు", " tankers "], ["ట్యాంకర్", " tanker "],
  ["చొప్పున", " each "], ["రేటు", " rate "], ["రేట్", " rate "], ["ఒక్కొక్కటి", " each "], ["ఒక్కోటి", " each "],
  ["అరువుగా", " on credit "], ["అరువు", " on credit "], ["ఉద్దెరగా", " on credit "], ["ఉద్దెర", " on credit "], ["అప్పుగా", " on credit "], ["అప్పు", " on credit "], ["క్రెడిట్", " credit "], ["తర్వాత ఇస్తాను", " pay later "],
  ["బోర్వెల్", " borewell "], ["బోరు", " borewell "], ["బోర్", " borewell "],
  ["పర్మిషన్", " permission "], ["అనుమతి", " permission "], ["జీహెచ్ఎంసీ", " ghmc "], ["హెచ్ఎండీఏ", " hmda "], ["ఫీజు", " fee "],
  ["కనెక్షన్", " connection "], ["మీటర్", " meter "],
  ["ఆర్కిటెక్ట్", " architect "], ["ఇంజనీర్", " engineer "], ["డ్రాయింగ్", " drawing "],
  ["షట్టరింగ్", " shuttering "],

  // verbs
  ["ఇచ్చాను", " paid "], ["ఇచ్చాం", " paid "], ["ఇచ్చా", " paid "], ["కట్టాను", " paid "], ["చెల్లించాను", " paid "], ["పే చేశాను", " paid "],
];
PHRASES.sort((a, b) => b[0].length - a[0].length);

// A keyword only counts when it isn't the start of a longer conjunct: "లక్ష" (lakh) must not
// match inside the name "లక్ష్మీ", so the next character can't be a vowel sign or virama.
const reCache = new Map<string, RegExp>();
function keywordRe(te: string): RegExp {
  let re = reCache.get(te);
  if (!re) {
    const esc = te.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    re = new RegExp(`(?<![\u0C4D])${esc}(?![\u0C3E-\u0C4D\u0C55\u0C56])`, "g");
    reCache.set(te, re);
  }
  re.lastIndex = 0;
  return re;
}

// Suffixes that hang off names and nouns: రమేష్‌కి (to Ramesh), రమేష్‌కు, మేస్త్రీకి.
const SUFFIX_RE = /(\u200c)?(కి|కు|గారికి|గారు|తో|లో)(?=\s|$)/g;

// ---- transliteration (for names) ----

const VOWELS: Record<string, string> = {
  "అ": "a", "ఆ": "aa", "ఇ": "i", "ఈ": "ee", "ఉ": "u", "ఊ": "oo", "ఋ": "ru", "ఎ": "e", "ఏ": "e", "ఐ": "ai", "ఒ": "o", "ఓ": "o", "ఔ": "au",
};
const SIGNS: Record<string, string> = {
  "ా": "aa", "ి": "i", "ీ": "ee", "ు": "u", "ూ": "oo", "ృ": "ru", "ె": "e", "ే": "e", "ై": "ai", "ొ": "o", "ో": "o", "ౌ": "au",
};
const CONSONANTS: Record<string, string> = {
  "క": "k", "ఖ": "kh", "గ": "g", "ఘ": "gh", "ఙ": "n", "చ": "ch", "ఛ": "chh", "జ": "j", "ఝ": "jh", "ఞ": "n",
  "ట": "t", "ఠ": "th", "డ": "d", "ఢ": "dh", "ణ": "n", "త": "t", "థ": "th", "ద": "d", "ధ": "dh", "న": "n",
  "ప": "p", "ఫ": "ph", "బ": "b", "భ": "bh", "మ": "m", "య": "y", "ర": "r", "ఱ": "r", "ల": "l", "ళ": "l", "వ": "v",
  "శ": "sh", "ష": "sh", "స": "s", "హ": "h",
};
const VIRAMA = "్";

export function transliterate(text: string): string {
  let out = "";
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];
    if (CONSONANTS[ch]) {
      out += CONSONANTS[ch];
      if (next === VIRAMA) {
        i++;
      } else if (next && SIGNS[next]) {
        out += SIGNS[next];
        i++;
      } else {
        out += "a";
      }
    } else if (VOWELS[ch]) out += VOWELS[ch];
    else if (ch === "ం") out += "m";
    else if (ch === "ః") out += "h";
    else if (ch === "\u200c" || ch === "\u200d") continue;
    else if (/[\u0C66-\u0C6F]/.test(ch)) out += String(ch.charCodeAt(0) - 0x0c66);
    else out += ch;
  }
  // "ం" before a consonant is a nasal; before b/p it sounds like m, otherwise like n.
  return out.replace(/m(?=[kgcjtdn])/g, "n");
}

/** Rough sound key so "Ramesh", "Rameshu" and "రమేష్" compare equal. */
export function soundKey(word: string): string {
  return word
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .replace(/(aa|ee|oo)/g, (m) => m[0])
    .replace(/(ch|sh|th|dh|bh|kh|gh|ph|jh)/g, (m) => m[0])
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/y$/g, "i")
    .replace(/(.)\1+/g, "$1")
    .replace(/[aeiou]+$/g, "")
    .replace(/(?<=.)[aeiou]/g, (v) => (v === "a" ? "a" : v === "e" || v === "i" ? "i" : "u"));
}

function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/** True when two words probably sound the same (for names across scripts). */
export function soundsLike(a: string, b: string): boolean {
  const ka = soundKey(a);
  const kb = soundKey(b);
  if (ka.length < 3 || kb.length < 3) return false;
  if (ka === kb) return true;
  return Math.max(ka.length, kb.length) >= 5 && editDistance(ka, kb) <= 1;
}

/** "లక్ష్మీ ట్రేడర్స్ దగ్గర" / "... నుంచి" -> the shop name, kept in Telugu script. */
export function teluguPaidTo(text: string): string | undefined {
  const m = text.match(/((?:[\u0C00-\u0C7F\u200c]+\s+){0,2}[\u0C00-\u0C7F\u200c]+)\s+(?:దగ్గర|నుంచి|నుండి|షాపులో|షాప్‌లో|షాపు)/);
  if (!m) return undefined;
  const words = m[1].split(/\s+/).filter((w) => !PHRASES.some(([k]) => keywordRe(k.trim()).test(w)));
  return words.length ? words.join(" ") : undefined;
}

/**
 * Rewrites a Telugu (or mixed) sentence so the English parser can read it.
 * Returns the English-ish text, plus the transliterated words for name matching.
 */
export function normaliseTelugu(text: string): string {
  let t = ` ${text} `;
  // 5000కి -> 5000 కి ; ఐదువేలు is handled by substring replacement below
  t = t.replace(/(\d)(?=[\u0C00-\u0C7F])/g, "$1 ").replace(/([\u0C00-\u0C7F])(?=\d)/g, "$1 ");
  t = t.replace(/[\u0C66-\u0C6F]/g, (d) => String(d.charCodeAt(0) - 0x0c66));
  for (const [te, en] of PHRASES) {
    if (t.includes(te)) t = t.replace(keywordRe(te), ` ${en} `);
  }
  // "ఐదు డిసెంబర్" etc. already handled; drop case suffixes left on names, then transliterate leftovers.
  t = t.replace(SUFFIX_RE, " ");
  t = t.replace(/[\u0C00-\u0C7F\u200c\u200d]+/g, (w) => ` ${transliterate(w)} `);
  return t.replace(/\s+/g, " ").trim().toLowerCase();
}
