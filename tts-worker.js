// OjaBook Yoruba voice, running on the device. Loaded only the first time the trader taps 🔊.
// Model: Meta MMS-TTS Yoruba (Xenova/mms-tts-yor). LICENCE: CC-BY-NC 4.0, non-commercial only.
// Fine for the hackathon demo; replace before OjaBook is used commercially.
import { env, AutoTokenizer, VitsModel } from "./vendor/transformers.min.js";

const MODEL_ID = "mms-tts-yor";
const DTYPE = "fp32"; // 114 MB, ~2 s per line in the browser. The 38 MB "q8" was as clear but ~5.6 s.

env.allowLocalModels = true;
env.allowRemoteModels = false;
env.useBrowserCache = false; // the service worker keeps it offline
env.localModelPath = new URL("./models/", self.location.href).href;
env.backends.onnx.wasm.wasmPaths = new URL("./vendor/", self.location.href).href;

let voice = null;
async function load() {
  if (voice) return voice;
  const [tokenizer, model] = await Promise.all([
    AutoTokenizer.from_pretrained(MODEL_ID),
    VitsModel.from_pretrained(MODEL_ID, {
      dtype: DTYPE, device: "wasm",
      progress_callback: (p) => p.status === "progress" &&
        self.postMessage({ type: "progress", pct: Math.round(p.progress) }),
    }),
  ]);
  voice = { tokenizer, model, rate: model.config.sampling_rate };
  return voice;
}

self.onmessage = async ({ data }) => {
  try {
    const { tokenizer, model, rate } = await load();
    const t0 = performance.now();
    const { waveform } = await model(tokenizer(data.text));
    const audio = waveform.data;
    self.postMessage({ type: "audio", id: data.id, audio, rate, ms: Math.round(performance.now() - t0) }, [audio.buffer]);
  } catch (err) {
    self.postMessage({ type: "error", id: data.id, message: String(err?.message || err) });
  }
};
