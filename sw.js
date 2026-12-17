// Caches the app so OjaBook opens and works with no internet.
// App files are cached on install; the speech model (~360 MB) is cached the first time it loads.
const CACHE = "ojabook-v3";
const MODEL_CACHE = "ojabook-model-v1";
const FILES = [
  "./", "index.html", "app.js", "parser.js", "templates.js", "asr-worker.js", "manifest.json",
  "vendor/transformers.min.js", "vendor/ort-wasm-simd-threaded.jsep.mjs", "vendor/ort-wasm-simd-threaded.jsep.wasm",
];

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== MODEL_CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())
));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== "GET") return;

  // Model files: cache-first, saved on first download.
  if (url.pathname.includes("/models/")) {
    e.respondWith(caches.open(MODEL_CACHE).then(async (c) => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    }));
    return;
  }
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)));
});
