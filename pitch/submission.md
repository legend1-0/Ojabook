# OjaBook: Zura Hack workspace answers

**Project name:** OjaBook

**One-line description:** Say your sales in Yoruba or Pidgin and your phone keeps the book. Works fully offline.

**Track:** Fintech & payments

**Code repository:** https://github.com/legend1-0/Ojabook

**Live link:** https://legend1-0.github.io/Ojabook/

## What it does and how you built it

**The problem.** Most market traders in Nigeria keep their books in their heads. Without a record of sales and debts they can't show a lender, an ajo group or a supplier what their business earns, and small debts get forgotten. Bookkeeping apps expect typing in English and steady data. The market runs on talk, Yoruba and Pidgin, and patchy network.

**The solution.** OjaBook is a voice bookkeeper. The trader holds the mic and says the sale the way they already talk: "Mo ta àpò gàárí kan fún Ìyá Ṣadé, ó san ẹgbẹ̀rún méje" (I sold one bag of garri to Iya Sade, she paid ₦7,000). OjaBook turns it into an entry with the type (sale, purchase, payment or debt), item, customer and naira amount. It reads the entry back in Yoruba or Pidgin, and saves it only when the trader says yes. The daily book adds up sales and who still owes money. Everything runs on the phone: after one download on Wi-Fi it works in airplane mode.

**How we built it.**
- Installable offline web app (PWA): plain JavaScript and a service worker that caches the app and the AI models.
- Speech-to-text: a Yoruba fine-tuned Whisper model (Apache-2.0) that we converted to ONNX and run in the browser with transformers.js and WebAssembly (fp16 encoder + 8-bit decoder, about 360 MB).
- A market-talk parser for Yoruba numbers, Pidgin and code-switching. It also repairs common speech mistakes: it splits glued words, matches misspelt money words and asks the trader to confirm when an amount is unclear.
- Read-back: an on-device Yoruba voice (Meta MMS-TTS; non-commercial licence, used for the demo only). Pidgin uses the phone's own voice.
- The book is stored on the device. Hosted on GitHub Pages; the large model files are split into pieces and joined again by the service worker.

**Results so far.** 10 of 12 Yoruba test entries were fully right, with about 10 seconds per voice entry on a laptop CPU and about 2 seconds for the Yoruba read-back. The whole flow works in airplane mode. The test voices were synthetic Yoruba speech, so real traders' voices are the next test.

**What's next.**
- Record real traders to fine-tune the speech model.
- Test on low-cost Android phones.
- Get native speakers to review the Yoruba.
- Add Hausa and Igbo.
- Add debt reminders in the trader's voice.
- Add phone-to-phone Bluetooth sync.
- Add ajo group books.
- Make a shareable trading history that lenders can use as a credit record.
- Replace the demo voice with one licensed for commercial use.
