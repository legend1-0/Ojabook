const { parseEntry } = require("./parser");
const { readBack, T } = require("./templates");

const samples = [
  "Mo ta basket tomato mẹ́ta fún Mama Bisi, ó san ẹgbẹ̀rún mẹ́ẹ̃dógún, ó ku ẹgbẹ̀rún márùn-ún",
  "Mo ta 3 basket tomato fun Mama Bisi, o san 15k, o ku 5k",
  "I don sell 2 bag rice give Alhaji Musa, him pay 80k, him still dey owe 20k",
  "Mo ra 5 crate egg ni 22000",
  "Iya Tunde san egberun meji",
  "Oga Emeka still dey owe 7500",
  "something something tomato",
];

for (const s of samples) {
  const e = parseEntry(s);
  console.log("\nSAID:   ", s);
  console.log("PARSED: ", JSON.stringify({ type: e.type, qty: e.qty, unit: e.unit, item: e.item, customer: e.customer, paid: e.paid, owed: e.owed, lang: e.lang, confidence: e.confidence }));
  console.log("SAYS BACK (yo): ", readBack(e, "yo"));
  console.log("SAYS BACK (pcm):", readBack(e, "pcm"));
}

console.log("\nREMINDER (yo): ", T.yo.reminder("Mama Bisi", 5000));
console.log("REMINDER (pcm):", T.pcm.reminder("Mama Bisi", 5000));
console.log("SUMMARY (yo):  ", T.yo.summary(142000, 3, 27500));

// The browser loads parser.js and templates.js into one shared scope: a name declared in both breaks the app.
{
  const vm = require("vm"), fs = require("fs"), ctx = { self: {} };
  vm.createContext(ctx);
  for (const f of ["parser.js", "templates.js"]) vm.runInContext(fs.readFileSync(__dirname + "/" + f, "utf8"), ctx, { filename: f });
  console.log("\nBROWSER SCOPE CHECK: parser.js + templates.js load together ✅");
}
