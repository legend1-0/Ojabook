# OjaBook — voice market book for Yoruba & Pidgin (offline)

Hold the mic, say the sale in Yoruba or Pidgin, OjaBook writes it in the book and reads it back in your language.
After the first visit it works with **no internet**.

## Run it
```
python3 serve.py          # then open http://localhost:8000
```
`serve.py` sends two headers (COOP/COEP) that let the speech model use all CPU cores — about 2x faster.
Microphones only work on `localhost` or `https://`. To use it on a phone, host the folder on any HTTPS
static host that can send those two headers (e.g. Netlify/Vercel/Cloudflare Pages with a `_headers` file).

Optional: `http://localhost:8000/?gpu=1` tries the GPU (WebGPU) first and falls back to CPU. **Not tested yet.**

## Files
| File | What it does |
|---|---|
| `index.html`, `app.js` | The app: hold-to-talk, check what it heard, confirm, save, daily book. UI in Yorùbá and Pidgin |
| `asr-worker.js` | Speech-to-text on the device (transformers.js) |
| `parser.js` | Turns what was said into a book entry; repairs speech-to-text mistakes in Yoruba money words |
| `templates.js` | Writes back in Yoruba (with tone marks) and Pidgin |
| `sw.js` | Offline cache for the app and the speech model |
| `models/ojabook-whisper-small-yo/` | Yoruba speech model, ~360 MB (fp16 encoder + 8-bit decoder) |
| `test.js` | `node test.js` — parser + writing tests |

## Speech model
Based on [KalineZephyr/whisper-small-yoruba-finetuned](https://huggingface.co/KalineZephyr/whisper-small-yoruba-finetuned)
(Apache-2.0), itself a fine-tune of OpenAI Whisper small (MIT). Converted to ONNX for the browser; the decoder was
patched to work out `cache_position` itself, and checked to give identical transcripts to the original on 12 test clips.

## How good is it (so far)
Tested on synthetic speech (Meta MMS Yoruba voice reading market sentences), not real traders yet:

| | Entries fully right | Amounts right |
|---|---|---|
| Yoruba, phone model, 12 sentences (6 unseen) | 10/12 | 12/14 |
| Pidgin, 4 sentences | 2/4 | 4/5 |

When it is unsure it asks the trader to confirm or repeat; an entry with no amount can't be saved.
Speed on a 4-core test machine, CPU only: ~9–11 s per entry. **Next:** record real traders, test on a real phone, try GPU.

## Rebuild the speech model
`tools/convert_model.sh` (needs Python 3.13+, ~5 GB disk, downloads from huggingface.co).

## Publish (GitHub Pages)
```
git lfs pull
python3 tools/build_pages.py      # builds dist/, splits model files into <50 MB pieces
```
Then push `dist/` to the `gh-pages` branch. Pages can't serve LFS files or send COOP/COEP headers,
so `sw.js` joins the model pieces back together and adds the headers itself (first visit reloads once).
