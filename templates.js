// OjaBook writing: messages back to the trader and their customers,
// in Yoruba (with full tone marks) and Pidgin. Get a native speaker to review every line.

const naira = (n) => "₦" + Number(n).toLocaleString("en-NG");

const T = {
  yo: {
    sale: (e) =>
      `O ti ta ${e.qty ?? ""} ${e.unit ?? ""} ${e.item ?? "ọjà"}${e.customer ? ` fún ${e.customer}` : ""}` +
      `${e.paid != null ? `. Ó san ${naira(e.paid)}` : ""}` +
      `${e.owed != null ? `, ó ṣì jẹ ọ́ ${naira(e.owed)}` : ""}.`,
    purchase: (e) => `O ti ra ${e.qty ?? ""} ${e.unit ?? ""} ${e.item ?? "ọjà"}${e.paid != null ? ` ní ${naira(e.paid)}` : ""}.`,
    payment: (e) => `${e.customer ?? "Oníbàárà"} ti san ${naira(e.paid)}.`,
    debt: (e) => `${e.customer ?? "Oníbàárà"} ṣì jẹ ọ́ ${naira(e.owed)}.`,
    confirm: (e) => (e.paid ?? e.owed) != null ? `Ṣé ${naira(e.paid ?? e.owed)} ni?` : `Ẹ jọ̀ọ́, ẹ tún un sọ.`,
    reminder: (name, owed) => `Ẹ kú àsìkò yìí ${name}. Ẹ ṣì jẹ mí ${naira(owed)}. Ẹ ṣé o!`,
    summary: (total, debtors, owedTotal) =>
      `Lónìí, o ta ọjà ${naira(total)}.` + (owedTotal ? ` Èèyàn ${debtors} ṣì jẹ ọ́ ${naira(owedTotal)} lápapọ̀.` : ""),
  },
  pcm: {
    sale: (e) =>
      `You don sell ${e.qty ?? ""} ${e.unit ?? ""} ${e.item ?? "goods"}${e.customer ? ` give ${e.customer}` : ""}` +
      `${e.paid != null ? `. Dem pay ${naira(e.paid)}` : ""}` +
      `${e.owed != null ? `, dem still dey owe you ${naira(e.owed)}` : ""}.`,
    purchase: (e) => `You don buy ${e.qty ?? ""} ${e.unit ?? ""} ${e.item ?? "goods"}${e.paid != null ? ` for ${naira(e.paid)}` : ""}.`,
    payment: (e) => `${e.customer ?? "Customer"} don pay ${naira(e.paid)}.`,
    debt: (e) => `${e.customer ?? "Customer"} still dey owe you ${naira(e.owed)}.`,
    confirm: (e) => (e.paid ?? e.owed) != null ? `Na ${naira(e.paid ?? e.owed)} abi?` : `Abeg, talk am again.`,
    reminder: (name, owed) => `${name}, abeg remember say you still dey owe ${naira(owed)}. Thank you!`,
    summary: (total, debtors, owedTotal) =>
      `Today, you sell market reach ${naira(total)}.` + (owedTotal ? ` ${debtors} people still dey owe you ${naira(owedTotal)} total.` : ""),
  },
};

// ---------- Saying numbers out loud in Yoruba ----------
// The Yoruba voice can't read digits, so "₦15,000" becomes "ẹgbẹ̀rún mẹ́ẹ̀ẹ́dógún náírà".
// Covers what markets use most: 1–20, 30, 40, 50, 60, 100 thousand, and round hundreds.
// Anything else is read in English words (traders mix English numbers in anyway).
// Native speaker should review these spellings.
const YO_COUNT = {
  1: "kan", 2: "méjì", 3: "mẹ́ta", 4: "mẹ́rin", 5: "márùn-ún", 6: "mẹ́fà", 7: "méje", 8: "mẹ́jọ",
  9: "mẹ́sàn-án", 10: "mẹ́wàá", 11: "mọ́kànlá", 12: "méjìlá", 13: "mẹ́tàlá", 14: "mẹ́rìnlá",
  15: "mẹ́ẹ̀ẹ́dógún", 16: "mẹ́rìndínlógún", 17: "mẹ́tàdínlógún", 18: "méjìdínlógún", 19: "mọ́kàndínlógún",
  20: "ogún", 30: "ọgbọ̀n", 40: "ogójì", 50: "àádọ́ta", 60: "ọgọ́ta", 100: "ọgọ́rùn-ún",
};
const YO_HUNDRED_WORDS = {
  100: "ọgọ́rùn-ún", 200: "igba", 300: "ọ̀ọ́dúnrún", 400: "irinwó", 500: "ẹ̀ẹ́dẹ́gbẹ̀ta",
  600: "ẹgbẹ̀ta", 700: "ẹ̀ẹ́dẹ́gbẹ̀rin", 800: "ẹgbẹ̀rin", 900: "ẹ̀ẹ́dẹ́gbẹ̀rún",
};

function yoUnder1000(n) {
  if (n === 0) return "";
  if (YO_HUNDRED_WORDS[n]) return YO_HUNDRED_WORDS[n];
  if (n <= 20 || YO_COUNT[n]) return YO_COUNT[n] || null;
  const h = Math.floor(n / 100) * 100, rest = n % 100;
  if (h && YO_HUNDRED_WORDS[h] && YO_COUNT[rest]) return `${YO_HUNDRED_WORDS[h]} àti ${YO_COUNT[rest]}`;
  return null;
}

function yoAmount(n) {
  const k = Math.floor(n / 1000), rest = n % 1000;
  if (k === 0) return yoUnder1000(n);
  if (!YO_COUNT[k]) return null;
  const restWords = yoUnder1000(rest);
  if (restWords === null) return null;
  return `ẹgbẹ̀rún ${YO_COUNT[k]}` + (restWords ? ` àti ${restWords}` : "");
}

const EN_ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function enWords(n) {
  if (n === 0) return "zero";
  const parts = [];
  for (const [size, word] of [[1e6, "million"], [1e3, "thousand"], [100, "hundred"]]) {
    if (n >= size) { parts.push(`${enWords(Math.floor(n / size))} ${word}`); n %= size; }
  }
  if (n >= 20) { parts.push(EN_TENS[Math.floor(n / 10)] + (n % 10 ? " " + EN_ONES[n % 10] : "")); }
  else if (n > 0) parts.push(EN_ONES[n]);
  return parts.join(" ");
}

// Turn a written Yoruba line into what the voice should say.
function spokenYo(text) {
  return text
    .replace(/₦(\d{1,3}(?:,\d{3})+|\d+)/g, (_, d) => { const n = +d.replace(/,/g, ""); return `${yoAmount(n) ?? enWords(n)} náírà`; })
    .replace(/\b\d+\b/g, (d) => YO_COUNT[+d] ?? enWords(+d))
    .normalize("NFC");
}

// Pidgin: the phone's built-in voice reads it; just spell out naira.
const spokenPcm = (text) => text.replace(/₦(\d{1,3}(?:,\d{3})+|\d+)/g, (_, d) => `${d.replace(/,/g, "")} naira`);

// Read-back for the trader after each entry. Low confidence -> ask to confirm.
function readBack(entry, lang = entry.lang) {
  const t = T[lang] || T.pcm;
  if (entry.confidence < 0.7 || !entry.type) return t.confirm(entry);
  return t[entry.type](entry).replace(/\s+/g, " ");
}

if (typeof module !== "undefined") module.exports = { readBack, T, naira, spokenYo, spokenPcm, yoAmount };
else self.OjaTemplates = { readBack, T, naira, spokenYo, spokenPcm, yoAmount };
