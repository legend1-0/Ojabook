// OjaBook app: hold the mic, speak, see it parsed, confirm, save. All on the device.
const $ = (id) => document.getElementById(id);
// parseEntry (parser.js) and readBack, T, naira (templates.js) are loaded before this file.

let lang = localStorage.getItem("oja.lang") || "yo";
let pending = null;
const ledger = JSON.parse(localStorage.getItem("oja.ledger") || "[]");

// ---------- UI text in both languages ----------
const UI = {
  yo:  { hint: "Tẹ̀ mọ́lẹ̀, kí o sọ̀rọ̀", listening: "Mo ń gbọ́…", thinking: "Mo ń ronú…", ready: "Ó ti ṣetán — kò nílò íńtánẹ́ẹ̀tì",
         loading: "Ń gba ohùn sílẹ̀ (ẹ̀ẹ̀kan ṣoṣo)…", heard: "Ohun tí mo gbọ́", says: "OjaBook sọ pé", fix: "Ṣàtúnṣe",
         no: "Rárá", yes: "Bẹ́ẹ̀ ni, fi pamọ́", ledger: "Ìwé ọjà lónìí", empty: "Kò sí nǹkan síbẹ̀.", noMic: "Kò rí máíkì. Ẹ kọ ọ́ sílẹ̀ dípò.",
         saved: "Mo ti fi pamọ́ ✅", modelErr: "Ohùn kò tíì ṣiṣẹ́. Ẹ kọ ọ́ sílẹ̀ dípò." },
  pcm: { hint: "Press hold, talk", listening: "I dey hear you…", thinking: "I dey reason am…", ready: "E don ready — no need data",
         loading: "Dey download voice (one time only)…", heard: "Wetin I hear", says: "OjaBook talk say", fix: "Check am again",
         no: "No", yes: "Yes, save am", ledger: "Today market book", empty: "Nothing dey yet.", noMic: "I no see mic. Type am instead.",
         saved: "I don save am ✅", modelErr: "Voice never work. Type am instead." },
};
const u = () => UI[lang];

function applyLang() {
  document.querySelectorAll(".lang button").forEach((b) => b.classList.toggle("on", b.dataset.lang === lang));
  $("hint").textContent = u().hint;
  $("heardLabel").textContent = u().heard;
  $("resultLabel").textContent = u().says;
  $("reparse").textContent = u().fix;
  $("heard").placeholder = lang === "yo" ? "Tàbí kọ ọ́: Mo ta 3 basket tomato fún Mama Bisi, ó san 15k…" : "Or type am: I sell 2 bag rice give Alhaji Musa, him pay 80k…";
  if (modelFailed) status(u().modelErr);
  else if (!modelReady) status(lang === "yo" ? "Ń múra ohùn sílẹ̀… ẹ lè kọ ọ́ sílẹ̀ báyìí" : "Voice dey load… you fit type am now");
  $("cancel").textContent = u().no;
  $("save").textContent = u().yes;
  $("ledgerLabel").textContent = u().ledger;
  document.documentElement.lang = lang === "yo" ? "yo" : "pcm";
  if (pending) showResult(pending);
  renderLedger();
}
document.querySelectorAll(".lang button").forEach((b) =>
  b.addEventListener("click", () => { lang = b.dataset.lang; localStorage.setItem("oja.lang", lang); applyLang(); }));

const status = (t) => ($("status").textContent = t);

// ---------- Speech worker ----------
let worker = null;
let modelReady = false, modelFailed = false;
const onWorkerMessage = ({ data }) => {
  if (data.type === "progress") {
    $("bar").classList.remove("hidden");
    $("bar").firstElementChild.style.width = data.pct + "%";
    status(`${u().loading} ${data.pct}%`);
  } else if (data.type === "ready") {
    modelReady = true;
    modelFailed = false;
    $("bar").classList.add("hidden");
    $("mic").disabled = false;
    status(u().ready);
  } else if (data.type === "text") {
    console.log("speech-to-text took", data.ms, "ms");
    handleText(data.text);
  } else if (data.type === "error") {
    console.error(data.message);
    if (!modelReady) modelFailed = true;
    status(u().modelErr);
    showHeard(""); // let them type
    $("mic").disabled = !modelReady;
  }
};

// The service worker must control the page before the model loads: it puts the model's
// pieces back together, keeps everything offline, and adds the headers that let the
// model use every CPU core. On the very first visit that means one automatic reload.
async function ensureServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("sw.js");
    await navigator.serviceWorker.ready;
  } catch (e) { console.warn("service worker failed:", e); return; }
  if (!navigator.serviceWorker.controller || !self.crossOriginIsolated) {
    if (!sessionStorage.getItem("oja.reloaded")) {
      sessionStorage.setItem("oja.reloaded", "1");
      location.reload();
      return new Promise(() => {}); // stop here; the page is reloading
    }
  }
}

async function startSpeech() {
  await ensureServiceWorker();
  worker = new Worker("asr-worker.js" + location.search, { type: "module" }); // passes ?gpu=1 through
  worker.onmessage = onWorkerMessage;
  worker.postMessage({ type: "load" });
}
startSpeech();

// ---------- Recording (hold to talk) ----------
let recorder, chunks = [], stream;

async function startRec(e) {
  e.preventDefault();
  if ($("mic").disabled || recorder?.state === "recording") return;
  try {
    stream = stream || await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true } });
  } catch { status(u().noMic); showHeard(""); return; }
  chunks = [];
  recorder = new MediaRecorder(stream);
  recorder.ondataavailable = (ev) => ev.data.size && chunks.push(ev.data);
  recorder.onstop = onRecorded;
  recorder.start();
  $("mic").classList.add("rec");
  status(u().listening);
  if (navigator.vibrate) navigator.vibrate(30);
}

function stopRec() {
  if (recorder?.state === "recording") { recorder.stop(); $("mic").classList.remove("rec"); }
}

async function onRecorded() {
  status(u().thinking);
  $("mic").disabled = true;
  const blob = new Blob(chunks, { type: recorder.mimeType });
  // Whisper needs 16 kHz mono. Decoding into a 16 kHz AudioContext resamples for us.
  const ctx = new AudioContext({ sampleRate: 16000 });
  const audio = (await ctx.decodeAudioData(await blob.arrayBuffer())).getChannelData(0);
  ctx.close();
  worker.postMessage({ type: "transcribe", audio, lang }, [audio.buffer]);
}

const mic = $("mic");
mic.addEventListener("pointerdown", startRec);
["pointerup", "pointerleave", "pointercancel"].forEach((ev) => mic.addEventListener(ev, stopRec));
mic.addEventListener("contextmenu", (e) => e.preventDefault());

// ---------- Text -> entry ----------
function showHeard(text) {
  $("heardCard").classList.remove("hidden");
  $("heard").value = text;
  if (!text) $("heard").focus();
}

function handleText(text) {
  $("mic").disabled = false;
  status(u().ready);
  showHeard(text);
  if (text) showResult(parseEntry(text));
}

$("reparse").addEventListener("click", () => {
  const text = $("heard").value.trim();
  if (text) showResult(parseEntry(text));
});

function showResult(entry) {
  pending = entry;
  $("resultCard").classList.remove("hidden");
  $("readback").textContent = readBack(entry, lang);
  const L = lang === "yo"
    ? { item: "Ọjà", qty: "Iye", who: "Oníbàárà", paid: "Ó san", owed: "Ó ṣì jẹ" }
    : { item: "Goods", qty: "How many", who: "Customer", paid: "Pay", owed: "Still owe" };
  const f = [
    [L.item, entry.item], [L.qty, entry.qty != null ? `${entry.qty} ${entry.unit || ""}` : null],
    [L.who, entry.customer], [L.paid, entry.paid != null ? naira(entry.paid) : null],
    [L.owed, entry.owed != null ? naira(entry.owed) : null],
  ].filter(([, v]) => v != null);
  $("fields").innerHTML = f.map(([k, v]) => `<span>${k}</span><b>${escapeHtml(String(v))}</b>`).join("");
  // No type or no amount: make them fix the words first, so a ₦0 entry never gets saved.
  $("save").disabled = !entry.type || (entry.paid == null && entry.owed == null);
}

// ---------- Speaking the read-back ----------
// Yoruba: OjaBook's own offline Yoruba voice (38 MB, downloaded the first time 🔊 is tapped).
// Pidgin: the phone's built-in voice (there is no Pidgin voice model yet).
let ttsWorker = null, speakId = 0, audioCtx = null;
const say = { yo: { loading: "Ń gba ohùn sílẹ̀ (ẹ̀ẹ̀kan ṣoṣo)…", fail: "Ohùn kò ṣiṣẹ́." },
              pcm: { loading: "Voice dey download (one time)…", fail: "Voice no work." } };

function speak(text) {
  const btn = $("speak");
  if (lang === "pcm") {
    if (!("speechSynthesis" in self)) return status(say.pcm.fail);
    speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(spokenPcm(text));
    utt.lang = "en-NG"; utt.rate = 0.95;
    btn.classList.add("busy"); utt.onend = utt.onerror = () => btn.classList.remove("busy");
    return speechSynthesis.speak(utt);
  }
  if (!ttsWorker) {
    ttsWorker = new Worker("tts-worker.js", { type: "module" });
    ttsWorker.onmessage = ({ data }) => {
      if (data.type === "progress") return status(`${say.yo.loading} ${data.pct}%`);
      if (data.id !== speakId) return; // an older request: ignore
      btn.classList.remove("busy");
      if (data.type === "error") { console.error(data.message); return status(say.yo.fail); }
      console.log("voice took", data.ms, "ms");
      status(u().ready);
      audioCtx = audioCtx || new AudioContext();
      const buf = audioCtx.createBuffer(1, data.audio.length, data.rate);
      buf.copyToChannel(data.audio, 0);
      const src = audioCtx.createBufferSource();
      src.buffer = buf; src.connect(audioCtx.destination); src.start();
    };
  }
  audioCtx = audioCtx || new AudioContext(); // create inside the tap so phones allow sound
  audioCtx.resume();
  btn.classList.add("busy");
  ttsWorker.postMessage({ id: ++speakId, text: spokenYo(text) });
}
$("speak").addEventListener("click", () => speak($("readback").textContent));

$("cancel").addEventListener("click", () => { pending = null; $("resultCard").classList.add("hidden"); });
$("save").addEventListener("click", () => {
  if (!pending?.type || (pending.paid == null && pending.owed == null)) return;
  ledger.unshift({ ...pending, at: Date.now() });
  localStorage.setItem("oja.ledger", JSON.stringify(ledger));
  pending = null;
  $("resultCard").classList.add("hidden");
  $("heard").value = "";
  status(u().saved);
  renderLedger();
});

function renderLedger() {
  const today = new Date().toDateString();
  const items = ledger.filter((e) => new Date(e.at).toDateString() === today);
  if (!items.length) { $("ledger").textContent = u().empty; return; }
  const rows = items.map((e) => {
    const line = readBack({ ...e, confidence: 1 }, lang);
    const right = [
      e.paid != null ? `<div class="paid">${naira(e.paid)}</div>` : "",
      e.owed != null ? `<div class="owe">−${naira(e.owed)}</div>` : "",
    ].join("");
    return `<div class="ledger-item"><div>${escapeHtml(line)}</div><div>${right}</div></div>`;
  });
  const sold = items.filter((e) => e.type === "sale").reduce((s, e) => s + (e.paid || 0), 0);
  const owedTotal = items.reduce((s, e) => s + (e.owed || 0), 0);
  const debtors = new Set(items.filter((e) => e.owed).map((e) => e.customer)).size;
  $("ledger").innerHTML = `<p><b>${escapeHtml(T[lang].summary(sold, debtors, owedTotal))}</b></p>` + rows.join("");
}

const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------- Offline app shell ----------

applyLang();
