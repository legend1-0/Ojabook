// OjaBook service worker:
// 1. Caches the app so it opens and works with no internet.
// 2. Puts the speech model back together. Free hosts (GitHub Pages) cap files at 100 MB, so
//    big model files are split into pieces listed in models/chunks.json. The app asks for the
//    whole file; this streams the pieces back as one, and caches each piece for offline use.
// 3. Adds the two headers (COOP/COEP) browsers need before the model may use every CPU core.
//    Hosts like GitHub Pages can't send them, so they are added here.
const CACHE = "ojabook-v6";
const MODEL_CACHE = "ojabook-model-v2";
const FILES = [
  "./", "index.html", "app.js", "parser.js", "templates.js", "asr-worker.js", "tts-worker.js", "manifest.json",
  "vendor/transformers.min.js", "vendor/ort-wasm-simd-threaded.jsep.mjs", "vendor/ort-wasm-simd-threaded.jsep.wasm",
];
const scoped = (p) => new URL(p, self.registration.scope).href;

self.addEventListener("install", (e) => e.waitUntil(
  caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())
));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== MODEL_CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())
));

// ---------- headers that unlock multi-threading ----------
function isolate(res) {
  if (!res || res.status === 0) return res; // opaque responses can't be changed
  const h = new Headers(res.headers);
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Cross-Origin-Embedder-Policy", "require-corp");
  h.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

// ---------- model pieces ----------
let chunkMap = null; // { "models/.../encoder_model_fp16.onnx": { parts: ["...part00", ...], size: 123 } }
async function getChunkMap() {
  if (chunkMap) return chunkMap;
  const url = scoped("models/chunks.json");
  const cache = await caches.open(MODEL_CACHE);
  try {
    const res = await fetch(url, { cache: "no-cache" });
    if (res.ok) { await cache.put(url, res.clone()); chunkMap = await res.json(); return chunkMap; }
  } catch { /* offline: use the cached copy */ }
  const hit = await cache.match(url);
  chunkMap = hit ? await hit.json() : {};
  return chunkMap;
}

async function cachedFetch(url) {
  const cache = await caches.open(MODEL_CACHE);
  const hit = await cache.match(url);
  if (hit) return hit;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  await cache.put(url, res.clone());
  return res;
}

function joinedResponse(entry) {
  let i = 0, reader = null;
  const stream = new ReadableStream({
    async pull(controller) {
      try {
        while (true) {
          if (!reader) {
            if (i >= entry.parts.length) { controller.close(); return; }
            reader = (await cachedFetch(scoped(entry.parts[i++]))).body.getReader();
          }
          const { done, value } = await reader.read();
          if (done) { reader = null; continue; }
          controller.enqueue(value);
          return;
        }
      } catch (err) { controller.error(err); }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/octet-stream", "Content-Length": String(entry.size) } });
}

// ---------- routing ----------
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== "GET") return;

  if (url.pathname.includes("/models/")) {
    e.respondWith((async () => {
      const rel = url.href.replace(self.registration.scope, "");
      const entry = (await getChunkMap())[rel];
      if (entry) return isolate(joinedResponse(entry));
      return isolate(await cachedFetch(e.request.url)); // not split (e.g. local dev): cache whole file
    })());
    return;
  }

  e.respondWith((async () => {
    const hit = await caches.match(e.request, { ignoreSearch: true });
    if (hit) return isolate(hit);
    return isolate(await fetch(e.request));
  })());
});
