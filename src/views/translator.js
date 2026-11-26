// Translator page for travellers: type, speak or snap; listen, copy, or show it big.
import { $, $$, esc, icon, skeleton, store, moveIndicator } from "../ui/core.js";
import { loadImage, askCloudConsent } from "../ui/image.js";
import { speak, dictate, canDictate } from "../ui/speech.js";
import { app, LANGS, guessLang } from "../state.js";
import { Shield } from "../shield.js";
import * as AI from "../ai.js";
import * as N from "../notify.js";
import { badge, showError } from "./clarify.js";

const PHRASES = {
  Basics: ["Hello, nice to meet you", "Thank you very much", "Sorry, I don't speak the language", "Could you speak more slowly, please?", "Yes, please", "No, thank you"],
  "Getting around": ["Where is the train station?", "How do I get to this address?", "Please take me to the airport", "How much is a ticket?", "Is this the right bus for the city centre?", "Where is the nearest pharmacy?"],
  Food: ["A table for two, please", "Can I see the menu?", "I'm allergic to nuts", "I don't eat meat", "What do you recommend?", "Could we have the bill, please?"],
  Shopping: ["How much does this cost?", "Do you accept cards?", "Can I try this on?", "That's too expensive", "I'm just looking, thanks"],
  Emergency: ["I need help", "Please call an ambulance", "I've lost my passport", "Where is the police station?", "I need a doctor", "Call the police"],
};

const T = { stopDictation: null, last: null, cat: "Basics", busy: false };
const RECENT_KEY = "clarity-recent-translations";
const recent = () => { try { return JSON.parse(store.get(RECENT_KEY) || "[]"); } catch { return []; } };

export function renderTranslator(root) {
  const target = store.get("clarity-tr-target") || (guessLang() === "English" ? "Spanish" : "English");
  const source = store.get("clarity-tr-source") || "";
  const opts = (sel, auto) => (auto ? `<option value="" ${sel === "" ? "selected" : ""}>Detect language</option>` : "") +
    Object.keys(LANGS).map((l) => `<option ${l === sel ? "selected" : ""}>${l}</option>`).join("");

  root.innerHTML = `
  <header class="page-head">
    <span class="eyebrow reveal"><span class="pill">${icon("plane")}Travel</span>Type it, say it or snap it</span>
    <h1 class="reveal" style="--i:1;margin-top:16px">Translator</h1>
    <p class="reveal" style="--i:2">Translate signs, menus and conversations. Hold up your phone with <strong>Show</strong> so the other person can read it in large text.</p>
  </header>

  <section class="reveal" style="--i:3">
    <div class="tr-langs">
      <select id="trSource" class="select" aria-label="Translate from">${opts(source, true)}</select>
      <button id="trSwap" class="btn btn-outline btn-icon tr-swap" type="button" title="Swap languages" aria-label="Swap languages">${icon("swap")}</button>
      <select id="trTarget" class="select" aria-label="Translate into">${opts(target, false)}</select>
    </div>
    <div class="tr-grid">
      <div class="card tr-pane">
        <label for="trInput" class="sr-only">Text to translate</label>
        <textarea id="trInput" placeholder="Type or paste text"></textarea>
        <div id="trAttach"></div>
        <div class="tr-bar">
          ${canDictate ? `<button id="trMic" class="btn btn-ghost btn-icon btn-sm" type="button" title="Speak (uses your browser's speech service)" aria-label="Speak">${icon("mic")}</button>` : ""}
          <label class="btn btn-ghost btn-icon btn-sm" for="trFile" title="Translate a photo of a sign or menu" aria-label="Translate a photo">${icon("camera")}</label>
          <input id="trFile" type="file" accept="image/*" capture="environment" hidden />
          <button id="trClear" class="btn btn-ghost btn-icon btn-sm" type="button" title="Clear" aria-label="Clear">${icon("x")}</button>
          <span class="tr-meta" id="trDetected"></span>
          <span class="grow"></span>
          <button id="trGo" class="btn btn-primary btn-sm" type="button">${icon("languages")}Translate</button>
        </div>
      </div>
      <div class="card tr-pane">
        <div id="trOut" class="tr-out placeholder" aria-live="polite">Translation</div>
        <div id="trPron" class="tr-meta" style="padding:0 18px 10px"></div>
        <div class="tr-bar">
          <button id="trListen" class="btn btn-ghost btn-icon btn-sm" type="button" title="Listen" aria-label="Listen" disabled>${icon("volume")}</button>
          <button id="trCopy" class="btn btn-ghost btn-icon btn-sm" type="button" title="Copy" aria-label="Copy" disabled>${icon("copy")}</button>
          <button id="trShow" class="btn btn-ghost btn-sm" type="button" disabled>${icon("maximize")}Show</button>
          <span class="grow"></span>
          <span id="trSrc"></span>
          <button id="trTips" class="btn btn-soft btn-sm" type="button" disabled>${icon("sparkles")}Local tips</button>
        </div>
      </div>
    </div>
    <div id="trTipsOut"></div>
  </section>

  <section class="dl-grid" style="margin-top:16px">
    <div class="card card-pad phrasebook reveal" style="--i:4;grid-column:span 8">
      <div class="card-head"><span class="icon-tile">${icon("globe")}</span><h2>Phrasebook</h2><span class="muted" style="font-size:13px">Tap a phrase to translate it</span></div>
      <div class="tabs phrase-cats" id="phraseCats" role="tablist"><span class="indicator"></span>
        ${Object.keys(PHRASES).map((c) => `<button role="tab" data-cat="${esc(c)}" aria-selected="${c === T.cat}">${esc(c)}</button>`).join("")}
      </div>
      <div class="phrases" id="phrases"></div>
    </div>
    <div class="card card-pad reveal" style="--i:5;grid-column:span 4">
      <div class="card-head"><span class="icon-tile">${icon("history")}</span><h2>Recent</h2><span class="spacer"></span>
        <button id="trClearRecent" class="btn btn-ghost btn-xs" type="button">Clear</button></div>
      <div class="recent" id="recent"></div>
    </div>
  </section>`;

  wire();
  renderPhrases();
  renderRecent();
}

function wire() {
  const input = $("#trInput");
  const src = $("#trSource");
  const tgt = $("#trTarget");
  src.onchange = () => store.set("clarity-tr-source", src.value);
  tgt.onchange = () => { store.set("clarity-tr-target", tgt.value); if (input.value.trim()) translateNow(); };
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) translateNow(); });
  $("#trGo").onclick = translateNow;
  $("#trClear").onclick = () => { input.value = ""; setOutput(null); input.focus(); };

  $("#trSwap").onclick = (e) => {
    e.currentTarget.classList.toggle("turn");
    const from = src.value || T.last?.detected || "";
    if (!from) { N.toast("Pick the language you're translating from first.", { type: "info" }); return; }
    src.value = tgt.value;
    tgt.value = from;
    store.set("clarity-tr-source", src.value);
    store.set("clarity-tr-target", tgt.value);
    if (T.last) { input.value = T.last.translation; translateNow(); }
  };

  $("#trMic")?.addEventListener("click", (e) => {
    const btn = e.currentTarget;
    if (T.stopDictation) { T.stopDictation(); return; }
    const lang = LANGS[src.value] || navigator.language || "en";
    btn.classList.add("mic-live");
    N.toast("Listening. Speak now.", { type: "info", timeout: 2500 });
    T.stopDictation = dictate(lang, {
      onText: (text, final) => { input.value = text; if (final) translateNow(); },
      onEnd: () => { btn.classList.remove("mic-live"); T.stopDictation = null; },
    });
  });

  $("#trFile").onchange = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const img = await loadImage(f);
    if (!img) return;
    $("#trAttach").innerHTML = `<div class="attach"><img src="${img.url}" alt="Photo to translate" /><span class="muted" style="font-size:12.5px">${icon("loader", "spin")} Reading the photo</span></div>`;
    try {
      const onDevice = app.device === "available" && (await AI.deviceCanSeeImages());
      const allowCloud = onDevice ? false : await askCloudConsent();
      if (!onDevice && !allowCloud) { $("#trAttach").innerHTML = ""; return; }
      const { data } = await AI.readImage(img, { allowCloud });
      input.value = [data.text, img.qr ? `(QR code: ${img.qr})` : ""].filter(Boolean).join("\n");
      $("#trAttach").innerHTML = "";
      translateNow();
    } catch (err) {
      $("#trAttach").innerHTML = "";
      showError($("#trTipsOut"), err);
    }
  };

  $("#trListen").onclick = (e) => T.last && speak(T.last.translation, LANGS[T.last.target] || "en", e.currentTarget);
  $("#trCopy").onclick = async (e) => {
    const b = e.currentTarget;
    try { await navigator.clipboard.writeText(T.last.translation); b.innerHTML = icon("check"); setTimeout(() => (b.innerHTML = icon("copy")), 1400); }
    catch { N.toast("Couldn't copy. Select the text and copy it manually.", { type: "error" }); }
  };
  $("#trShow").onclick = showBig;
  $("#trTips").onclick = async (e) => {
    const btn = e.currentTarget;
    const out = $("#trTipsOut");
    btn.disabled = true;
    out.innerHTML = `<div class="card card-pad" style="margin-top:16px">${skeleton(4)}</div>`;
    try {
      const { data, source } = await AI.travelTips(T.last.masked, T.last.target);
      const c = T.last.shield.restore(data);
      out.innerHTML = `<div class="card card-pad reveal" style="margin-top:16px">
        <div class="card-head"><span class="icon-tile">${icon("sparkles")}</span><h2>Local tips</h2><span class="spacer"></span>${badge(source)}</div>
        ${(c.culturalNotes || []).length ? `<ul class="clean">${c.culturalNotes.map((x) => `<li>${icon("info")}<span>${esc(x)}</span></li>`).join("")}</ul>` : ""}
        ${(c.pronunciation || []).length ? `<div class="section-title">Say it like a local</div><div class="replies">${c.pronunciation.map((p) => `
          <div class="reply"><strong style="font-size:17px">${esc(p.phrase)}</strong><span class="muted">${esc(p.sayItLike)}</span><span style="font-size:13.5px">${esc(p.meaning)}</span></div>`).join("")}</div>` : ""}
      </div>`;
    } catch (err) { showError(out, err); }
    finally { btn.disabled = false; }
  };

  $$("#phraseCats [data-cat]").forEach((b) => (b.onclick = () => { T.cat = b.dataset.cat; renderPhrases(); }));
  $("#trClearRecent").onclick = () => { store.set(RECENT_KEY, "[]"); renderRecent(); };
}

async function translateNow() {
  const input = $("#trInput");
  const text = input.value.trim();
  if (!text || T.busy) { if (!text) input.focus(); return; }
  const target = $("#trTarget").value;
  const source = $("#trSource").value;
  if (source && source === target) { N.toast("Choose two different languages.", { type: "info" }); return; }
  T.busy = true;
  const go = $("#trGo");
  go.disabled = true;
  go.innerHTML = `${icon("loader", "spin")}Translating`;
  $("#trOut").classList.remove("placeholder");
  $("#trOut").innerHTML = skeleton(2);
  $("#trTipsOut").innerHTML = "";
  try {
    const shield = new Shield();
    const masked = shield.maskPatterns(text);
    const { data, source: where } = await AI.translate(masked, target, source);
    const r = shield.restore(data);
    T.last = { text, translation: r.translation || "", pronunciation: r.pronunciation || "", target, detected: source ? "" : r.sourceLanguage, masked, shield };
    setOutput(T.last, where);
    const list = [{ s: text, t: T.last.translation, target }, ...recent().filter((x) => x.s !== text)].slice(0, 8);
    store.set(RECENT_KEY, JSON.stringify(list));
    renderRecent();
  } catch (err) {
    setOutput(null);
    showError($("#trTipsOut"), err);
  } finally {
    T.busy = false;
    go.disabled = false;
    go.innerHTML = `${icon("languages")}Translate`;
  }
}

function setOutput(r, where) {
  const out = $("#trOut");
  const on = Boolean(r);
  out.classList.toggle("placeholder", !on);
  out.textContent = on ? r.translation : "Translation";
  if (on) { out.classList.remove("reveal"); void out.offsetWidth; out.classList.add("reveal"); }
  $("#trPron").textContent = on && r.pronunciation ? `Say: ${r.pronunciation}` : "";
  $("#trDetected").textContent = on && r.detected ? `Detected: ${r.detected}` : "";
  $("#trSrc").innerHTML = on ? badge(where) : "";
  for (const id of ["#trListen", "#trCopy", "#trShow", "#trTips"]) $(id).disabled = !on;
  if (!on) T.last = null;
}

function showBig() {
  if (!T.last) return;
  const el = document.createElement("div");
  el.className = "showcard";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "Translation shown full screen");
  el.innerHTML = `<span class="badge badge-muted lang">${esc(T.last.target)}</span>
    <button class="btn btn-outline btn-icon close" type="button" aria-label="Close">${icon("minimize")}</button>
    <div style="display:grid;gap:22px;justify-items:center">
      <div class="big">${esc(T.last.translation)}</div>
      ${T.last.pronunciation ? `<div class="muted" style="font-size:18px">${esc(T.last.pronunciation)}</div>` : ""}
      <button class="btn btn-primary btn-lg" type="button" data-listen>${icon("volume")}Play aloud</button>
    </div>`;
  const close = () => { el.remove(); removeEventListener("keydown", onKey); };
  const onKey = (e) => e.key === "Escape" && close();
  $(".close", el).onclick = close;
  $("[data-listen]", el).onclick = (e) => speak(T.last.translation, LANGS[T.last.target] || "en", e.currentTarget);
  addEventListener("keydown", onKey);
  document.body.append(el);
  $(".close", el).focus();
}

function renderPhrases() {
  const cats = $("#phraseCats");
  $$("[data-cat]", cats).forEach((b) => b.setAttribute("aria-selected", String(b.dataset.cat === T.cat)));
  requestAnimationFrame(() => moveIndicator(cats, $(`[data-cat="${T.cat}"]`, cats)));
  $("#phrases").innerHTML = PHRASES[T.cat].map((p, i) => `<button class="chip reveal" style="--i:${i}" type="button" data-phrase="${esc(p)}">${esc(p)}</button>`).join("");
  $$("[data-phrase]").forEach((b) => (b.onclick = () => {
    $("#trSource").value = "English";
    $("#trInput").value = b.dataset.phrase;
    window.scrollTo({ top: 0, behavior: "smooth" });
    translateNow();
  }));
}

function renderRecent() {
  const list = recent();
  $("#recent").innerHTML = list.length
    ? list.map((x, i) => `<button type="button" data-recent="${i}"><span class="src-t">${esc(x.s)}</span><span class="dst-t">${esc(x.t)}</span></button>`).join("")
    : `<div class="empty">Your translations appear here. They're saved only on this device.</div>`;
  $$("[data-recent]").forEach((b) => (b.onclick = () => {
    const x = list[+b.dataset.recent];
    $("#trInput").value = x.s;
    $("#trTarget").value = x.target;
    translateNow();
  }));
}

/** Re-measure indicators when the page becomes visible. */
export function onShowTranslator() {
  const cats = $("#phraseCats");
  if (cats) moveIndicator(cats, $(`[data-cat="${T.cat}"]`, cats));
}
