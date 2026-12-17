// OjaBook speech-to-text, running fully on the device (no server).
// The model ships with the app (models/ folder). After the first visit it is cached,
// so it works in airplane mode.
import { pipeline, env } from "./vendor/transformers.min.js";

// Yoruba fine-tuned Whisper small (KalineZephyr/whisper-small-yoruba-finetuned, Apache-2.0),
// converted for the browser: half-precision encoder + 8-bit decoder, ~360 MB.
const MODEL_ID = "ojabook-whisper-small-yo";
const DTYPE = { encoder_model: "fp16", decoder_model_merged: "q8" };

env.allowLocalModels = true;
env.allowRemoteModels = false;                                          // never call out to the internet
env.localModelPath = new URL("./models/", self.location.href).href;
env.useBrowserCache = false; // the service worker already keeps the model offline; avoid storing it twice
env.backends.onnx.wasm.wasmPaths = new URL("./vendor/", self.location.href).href; // no CDN

let asr = null;

// CPU (wasm) is the tested default: ~9-10 s per entry on a 4-core test machine.
// GPU (WebGPU) should be much faster but is UNTESTED: opt in with ?gpu=1 in the page URL.
// If the GPU fails to load, it falls back to CPU.
const WANT_GPU = new URL(self.location.href).searchParams.get("gpu") === "1";

async function load() {
  if (asr) return asr;
  const opts = (device) => ({
    dtype: DTYPE, device,
    progress_callback: (p) => {
      if (p.status === "progress") self.postMessage({ type: "progress", file: p.file, pct: Math.round(p.progress) });
    },
  });
  let device = "wasm";
  if (WANT_GPU && "gpu" in self.navigator) {
    try { asr = await pipeline("automatic-speech-recognition", MODEL_ID, opts("webgpu")); device = "webgpu"; }
    catch (e) { console.warn("GPU failed, using CPU:", e); }
  }
  if (!asr) asr = await pipeline("automatic-speech-recognition", MODEL_ID, opts("wasm"));
  self.postMessage({ type: "ready", device });
  return asr;
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === "load") return void (await load());
    if (data.type === "transcribe") {
      const model = await load();
      // Yoruba mode -> "yoruba". Pidgin mode -> "english" (Whisper hears Pidgin best as English).
      const language = data.lang === "yo" ? "yoruba" : "english";
      const t0 = performance.now();
      const out = await model(data.audio, { language, task: "transcribe", chunk_length_s: 30 });
      self.postMessage({ type: "text", text: (out.text || "").trim(), ms: Math.round(performance.now() - t0) });
    }
  } catch (err) {
    self.postMessage({ type: "error", message: String(err?.message || err) });
  }
};
