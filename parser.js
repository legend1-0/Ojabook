// OjaBook offline parser: Yoruba + Pidgin (+ English mixing) -> ledger entry
// Works on raw speech-to-text output, with or without tone marks.

// Strip tone marks / underdots so "ẹgbẹ̀rún" and "egberun" match the same.
function normalize(text) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/(\d),(?=\d{3})/g, "$1")  // "80,000" -> "80000"
    // Speech models hear Pidgin "dey owe" as "the O". Only rewrite after "still" or right before
    // a number, so Yoruba "dé ó" is left alone.
    .replace(/\bstill (the|de|di) o\b/g, "still dey owe")
    .replace(/\b(the|de|di) o(?=\d)/g, "dey owe ")
    .replace(/[₦$]|naira|owo/g, " ")
    .replace(/-/g, "")              // "márùn-ún" -> "marunun"
    .replace(/[,.!?;:"']/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------- Numbers ----------
// Yoruba counting forms (used after ẹgbẹ̀rún / with items), diacritics stripped.
const YO_NUM = {
  kan: 1, okan: 1, meji: 2, eji: 2, meta: 3, eta: 3, merin: 4, erin: 4,
  marun: 5, marunun: 5, arun: 5, mefa: 6, efa: 6, meje: 7, eje: 7,
  mejo: 8, ejo: 8, mesan: 9, mesanan: 9, esan: 9, mewa: 10, mewaa: 10, ewa: 10, ewaa: 10,
  mokanla: 11, mejila: 12, metala: 13, merinla: 14,
  meedogun: 15, meeedogun: 15, eedogun: 15,
  merindinlogun: 16, metadinlogun: 17, mejidinlogun: 18, mokandinlogun: 19,
  ogun: 20, ogbon: 30, ogoji: 40, aadota: 50, ogota: 60,
  ogorun: 100, ogorunun: 100,
};
const YO_MULT = { egberun: 1000, egbaa: 2000 };
// Round hundreds: ẹ̀ẹ́dẹ́gbẹ̀ta = 500 etc. (ọgọ́rùn-ún = 100 is in YO_NUM)
const YO_HUNDREDS = { igba: 200, oodunrun: 300, irinwo: 400, eedegbeta: 500, egbeta: 600, eedegberin: 700, egberin: 800, eedegberun: 900 };

const EN_NUM = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
  fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70,
  eighty: 80, ninety: 90,
};
const EN_MULT = { hundred: 100, thousand: 1000, k: 1000 };

// A Yoruba amount under 1000 after "àti": a round hundred, or a count.
function readYoUnder1000(tokens, i) {
  const t = tokens[i];
  if (YO_HUNDREDS[t]) return { value: YO_HUNDREDS[t], next: i + 1 };
  if (YO_NUM[t] && YO_NUM[t] < 1000) return { value: YO_NUM[t], next: i + 1 };
  return null;
}

// Reads one number starting at token i. Returns { value, next } or null.
function readNumber(tokens, i) {
  const t = tokens[i];
  if (t === undefined) return null;

  // 15000, 15k, 2.5k
  let m = t.match(/^(\d+(?:\.\d+)?)(k)?$/);
  if (m) {
    let v = parseFloat(m[1]) * (m[2] ? 1000 : 1);
    if (EN_MULT[tokens[i + 1]]) return { value: v * EN_MULT[tokens[i + 1]], next: i + 2 };
    return { value: v, next: i + 1 };
  }

  // Yoruba money: "egberun meedogun" = 1000 x 15, "egberun kan" = 1000
  if (YO_MULT[t]) {
    const n = YO_NUM[tokens[i + 1]];
    let value = YO_MULT[t] * (n || 1), next = i + (n ? 2 : 1);
    // "ẹgbẹ̀rún méje àti ẹ̀ẹ́dẹ́gbẹ̀ta" = 7,500
    if (["ati", "le"].includes(tokens[next])) {
      const extra = readYoUnder1000(tokens, next + 1);
      if (extra) { value += extra.value; next = extra.next; }
    }
    return { value, next };
  }
  if (YO_HUNDREDS[t]) {
    const extra = ["ati", "le"].includes(tokens[i + 1]) ? readYoUnder1000(tokens, i + 2) : null;
    return extra && extra.value < 100 ? { value: YO_HUNDREDS[t] + extra.value, next: extra.next } : { value: YO_HUNDREDS[t], next: i + 1 };
  }
  // A bare Yoruba count ("mẹ́ta") is a quantity unless it sits where money goes (see parseEntry).
  if (YO_NUM[t]) return { value: YO_NUM[t], next: i + 1, yoCount: true };

  // English / Pidgin words: "fifteen thousand", "seven thousand five hundred"
  if (EN_NUM[t]) {
    let total = 0, group = 0, j = i;
    while (j < tokens.length) {
      const w = tokens[j];
      if (EN_NUM[w] !== undefined) group += EN_NUM[w];
      else if (w === "hundred") group = (group || 1) * 100;
      else if (w === "thousand" || w === "k") { total += (group || 1) * 1000; group = 0; }
      else if (w === "and" && EN_NUM[tokens[j + 1]] !== undefined) { /* "five hundred and fifty" */ }
      else break;
      j++;
    }
    return { value: total + group, next: j };
  }
  return null;
}

// ---------- Vocabulary ----------
const UNITS = ["basket", "bag", "crate", "carton", "tin", "paint", "mudu", "derica", "kongo", "bunch", "piece",
  "apo", "agbon", "apere", "paali", "pali", "garawa", "ike"]; // Yoruba: àpò bag, apẹ̀rẹ̀ basket, páálí carton, garawa bucket
const TITLES = ["mama", "iya", "baba", "aunty", "anti", "uncle", "alhaji", "alhaja", "madam", "oga", "mr", "mrs", "iyaafin", "egbon", "aburo"];

// Words that signal each intent (Yoruba / Pidgin / English), diacritics stripped.
const SALE = ["ta", "sell", "sold", "don sell"];
const BUY = ["ra", "buy", "bought", "don buy"];
const PAID = ["san", "pay", "paid", "don pay"];
const OWE = ["je mi", "jemi", "je gbese", "owe", "dey owe", "never pay", "still owe", "ku", "oku", "remain"];

const has = (s, words) => words.some((w) => new RegExp(`(^| )${w}( |$)`).test(s));

// ---------- Main ----------
// ---------- Repairing speech-to-text mistakes ----------
// Speech models split, join and misspell Yoruba words ("ẹ̀bẹ̀rún", "márùn ún", "mórá").
// Fix the words that matter for money: numbers, ẹgbẹ̀rún, titles.
// Money words first: on a tie ("eborun" is as close to ẹgbẹ̀rún as to ọgọ́rùn-ún), ẹgbẹ̀rún wins.
const VOCAB = new Set([...Object.keys(YO_MULT), ...Object.keys(YO_NUM), ...Object.keys(YO_HUNDREDS), "mama", "baba", "iya"]);
const GLUED = { mota: "mo ta", muta: "mo ta", mora: "mo ra", mura: "mo ra", motan: "mo ta", osan: "o san", oti: "o ti" };

function editDistance(a, b) {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]; d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[b.length];
}

function repairTokens(tokens) {
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i], next = tokens[i + 1];
    if (GLUED[t]) { out.push(...GLUED[t].split(" ")); continue; }
    // "motapali" -> "mo ta pali"
    const g = Object.keys(GLUED).find((k) => t.length > k.length + 2 && t.startsWith(k));
    if (g) { out.push(...GLUED[g].split(" "), t.slice(g.length)); continue; }
    // Re-join a split word: "marun un" -> "marunun", "ma ma" -> "mama"
    if (next && VOCAB.has(t + next) && !VOCAB.has(next)) { out.push(t + next); i++; continue; }
    // Close misspelling of a long money word: "eberun", "igberun", "egbanrun" -> "egberun"
    if (t.length >= 5 && !VOCAB.has(t) && !/\d/.test(t)) {
      let best = null, bestD = 99;
      for (const v of VOCAB) {
        if (v.length < 5) continue;
        const dist = editDistance(t, v);
        if (dist < bestD) { best = v; bestD = dist; }
      }
      if (bestD <= (t.length >= 6 ? 2 : 1)) { out.push(best); continue; }
    }
    out.push(t);
  }
  return out;
}

function parseEntry(raw) {
  const tokens = repairTokens(normalize(raw).split(" "));
  const s = tokens.join(" ");
  const entry = { raw, type: null, item: null, qty: null, unit: null, customer: null, paid: null, owed: null, lang: detectLang(s), confidence: 1 };

  if (has(s, SALE)) entry.type = "sale";
  else if (has(s, BUY)) entry.type = "purchase";
  else if (has(s, PAID)) entry.type = "payment";
  else if (has(s, OWE)) entry.type = "debt";

  // Collect all numbers with their position.
  const nums = [];
  for (let i = 0; i < tokens.length; ) {
    const r = readNumber(tokens, i);
    if (r) { nums.push({ ...r, at: i }); i = r.next; } else i++;
  }

  // Quantity, two word orders:
  //   Pidgin/English: "3 basket tomato"   (number, unit, item)
  //   Yoruba:         "basket tomato mẹ́ta" (unit, item, number)
  const isUnit = (w) => w && (UNITS.includes(w) || UNITS.includes(w.replace(/s$/, "")));
  for (const n of nums) {
    if (n.value >= 1000) continue; // money, not a quantity
    if (isUnit(tokens[n.next])) {
      entry.unit = tokens[n.next].replace(/s$/, "");
      const it = tokens[n.next + 1];
      entry.item = it && !isStopWord(it) && !readNumber(tokens, n.next + 1) ? it : null;
    } else if (isUnit(tokens[n.at - 2])) {
      entry.unit = tokens[n.at - 2].replace(/s$/, "");
      entry.item = tokens[n.at - 1];
    } else continue;
    entry.qty = n.value;
    n.used = true;
    break;
  }
  // No unit next to it: the first bare Yoruba count that isn't in a money spot is the quantity.
  const inMoneySpot = (n) => has(tokens.slice(Math.max(0, n.at - 3), n.at).join(" "), [...PAID, ...OWE]);
  if (entry.qty === null) {
    const q = nums.find((n) => n.yoCount && n.value < 100 && !inMoneySpot(n));
    if (q) {
      q.used = true; entry.qty = q.value;
      const u = tokens.slice(Math.max(0, q.at - 4), q.at).find(isUnit);
      if (u) { entry.unit = u.replace(/s$/, ""); entry.item = tokens[tokens.indexOf(u) + 1] ?? null; }
    }
  }

  // Money: remaining numbers. One right after an "owe/remain" word is the debt, the other is the payment.
  const money = nums.filter((n) => !n.used);
  for (const n of money) {
    if (n.yoCount) {
      if (!inMoneySpot(n)) continue;
      // "ó ku [garbled ẹgbẹ̀rún] márùn-ún": nobody owes ₦5, so guess thousands and ask to confirm.
      n.value *= 1000; entry.guessed = true;
    }
    const before = tokens.slice(Math.max(0, n.at - 2), n.at).join(" ");
    const after = tokens[n.next] || "";
    if (has(before, OWE) || ["ku", "remain"].includes(after)) entry.owed = n.value;
    else if (entry.paid === null) entry.paid = n.value;
    else if (entry.owed === null) entry.owed = n.value;
  }

  // Customer: a title + the next word ("mama bisi"), or the word after "fun" / "to" / "give".
  for (let i = 0; i < tokens.length; i++) {
    if (TITLES.includes(tokens[i]) && tokens[i + 1] && !isStopWord(tokens[i + 1])) {
      entry.customer = cap(tokens[i]) + " " + cap(tokens[i + 1]);
      break;
    }
    if (["fun", "to", "give"].includes(tokens[i]) && tokens[i + 1] && !isStopWord(tokens[i + 1]) && !readNumber(tokens, i + 1)) {
      entry.customer = cap(tokens[i + 1]);
    }
  }

  // Lower confidence when key parts are missing, so the app asks the trader to confirm.
  if (!entry.type) entry.confidence -= 0.4;
  if (entry.paid === null && entry.owed === null) entry.confidence -= 0.3;
  if (entry.type === "sale" && !entry.item) entry.confidence -= 0.2;
  if (entry.guessed) entry.confidence -= 0.35;
  entry.confidence = Math.max(0, +entry.confidence.toFixed(2));
  return entry;
}

const STOP = ["she", "he", "e", "o", "mi", "fun", "to", "give", "for", "ni", "and", "ati", "still", "dey", "never", "don", "pay", "san"];
const isStopWord = (w) => STOP.includes(w);
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);

// Rough language guess: Yoruba markers vs Pidgin markers.
function detectLang(s) {
  const yo = ["mo", "ti", "fun", "ni", "je", "san", "egberun", "o ku", "won", "si"].filter((w) => has(s, [w])).length;
  const pcm = ["don", "dey", "abeg", "na", "wey", "never", "una", "oga"].filter((w) => has(s, [w])).length;
  return yo > pcm ? "yo" : "pcm";
}

// Works in Node (tests) and in the browser (app).
if (typeof module !== "undefined") module.exports = { parseEntry, normalize, readNumber, repairTokens };
else self.OjaParser = { parseEntry, normalize, readNumber, repairTokens };
