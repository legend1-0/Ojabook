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

// Read-back for the trader after each entry. Low confidence -> ask to confirm.
function readBack(entry, lang = entry.lang) {
  const t = T[lang] || T.pcm;
  if (entry.confidence < 0.7 || !entry.type) return t.confirm(entry);
  return t[entry.type](entry).replace(/\s+/g, " ");
}

if (typeof module !== "undefined") module.exports = { readBack, T, naira };
else self.OjaTemplates = { readBack, T, naira };
