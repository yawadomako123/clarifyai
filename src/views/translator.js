// Translator page for travellers: type, speak or snap; listen, copy, or show it big.
import { $, $$, esc, icon, skeleton, store, moveIndicator, wireArrowNav } from "../ui/core.js";
import { loadImage, askCloudConsent } from "../ui/image.js";
import { speak, dictate, canDictate } from "../ui/speech.js";
import { app, LANGS, guessLang, whenOnline } from "../state.js";
import { PHRASES, ALL_PHRASES } from "../phrasebook.js";
import * as Off from "../offline.js";
import { Shield } from "../shield.js";
import * as AI from "../ai.js";
import * as N from "../notify.js";
import { badge, showError } from "./clarify.js";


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
          <button id="trFileBtn" class="btn btn-ghost btn-icon btn-sm" type="button" title="Translate a photo of a sign or menu" aria-label="Translate a photo">${icon("camera")}</button>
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
      <div class="tabs phrase-cats" id="phraseCats" role="tablist" aria-label="Phrase categories"><span class="indicator"></span>
        ${Object.keys(PHRASES).map((c) => `<button role="tab" type="button" data-cat="${esc(c)}" aria-selected="${c === T.cat}">${esc(c)}</button>`).join("")}
      </div>
      <div class="phrases" id="phrases"></div>
    </div>
    <aside style="grid-column:span 4;display:grid;gap:16px;align-content:start;min-width:0">
      <div class="card card-pad reveal" style="--i:5">
        <div class="card-head"><span class="icon-tile">${icon("download")}</span><div><h2>Offline packs</h2><p class="muted" style="font-size:12.5px">Translate travel phrases with no internet.</p></div></div>
        <div id="packCurrent"></div>
        <div id="packList" class="samples" style="justify-content:flex-start;margin-top:12px"></div>
      </div>
      <div class="card card-pad reveal" style="--i:6">
        <div class="card-head"><span class="icon-tile">${icon("history")}</span><h2>Recent</h2><span class="spacer"></span>
          <button id="trClearRecent" class="btn btn-ghost btn-xs" type="button">Clear</button></div>
        <div class="recent" id="recent"></div>
      </div>
    </aside>
  </section>`;

  wire();
  renderPhrases();
  renderRecent();
  renderPacks();
}

function wire() {
  const input = $("#trInput");
  const src = $("#trSource");
  const tgt = $("#trTarget");
  src.onchange = () => store.set("clarity-tr-source", src.value);
  tgt.onchange = () => { store.set("clarity-tr-target", tgt.value); renderPacks(); if (input.value.trim()) translateNow(); };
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
    renderPacks();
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

  $("#trFileBtn").onclick = () => $("#trFile").click();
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
    if (!app.online) {
      const last = T.last;
      if (whenOnline("tips", () => { if (T.last === last) btn.click(); })) N.toast("Local tips need the internet. They'll load when you're back online.", { type: "info" });
      return;
    }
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
  wireArrowNav($("#phraseCats"), "[data-cat]");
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
    // Phrasebook phrases come straight from a downloaded pack: instant, offline, no AI call.
    const fromPack = await packPhrase(text, target);
    if (fromPack) { showOffline(text, target, fromPack); return; }
    if (!app.online && app.device !== "available") { await translateOffline(text, target); return; }
    const shield = new Shield();
    const masked = shield.maskPatterns(text);
    let data, where;
    try {
      ({ data, source: where } = await AI.translate(masked, target, source));
    } catch (err) {
      if (err.offline) { await translateOffline(text, target); return; }
      throw err;
    }
    const r = shield.restore(data);
    T.last = { text, translation: r.translation || "", pronunciation: r.pronunciation || "", target, detected: source ? "" : r.sourceLanguage, masked, shield };
    setOutput(T.last, where);
    Off.rememberTranslation(target, text, T.last);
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
  $("#trSrc").innerHTML = !on ? "" : where === "offline"
    ? `<span class="badge badge-device" title="No internet or AI needed">${icon("download")}Offline</span>`
    : badge(where);
  for (const id of ["#trListen", "#trCopy", "#trShow", "#trTips"]) $(id).disabled = !on;
  if (on && where === "offline") $("#trTips").disabled = true;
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

// ---------- Offline ----------
async function packPhrase(text, target) {
  if (!ALL_PHRASES.includes(text)) return null;
  const pack = await Off.getPack(target);
  const it = pack?.items.find((i) => i.en === text);
  return it ? { kind: "pack", exact: true, phrase: text, translation: it.t, pronunciation: it.say } : null;
}

function showOffline(text, target, r) {
  T.last = { text, translation: r.translation, pronunciation: r.pronunciation || "", target, detected: "", offline: r };
  setOutput(T.last, "offline");
  $("#trDetected").textContent = r.kind === "saved" ? "Saved translation"
    : r.exact ? `From your ${target} pack` : `Closest phrase in your pack: "${r.phrase}"`;
}

async function translateOffline(text, target) {
  const r = await Off.offlineTranslate(text, target);
  if (r.kind === "saved" || r.kind === "pack") { showOffline(text, target, r); return; }
  setOutput(null);
  const queueIt = () => whenOnline("translate", () => { if ($("#trInput").value.trim() === text) translateNow(); });
  $("#trTipsOut").innerHTML = `<div class="alert alert-warning" style="margin-top:16px">${icon("wifi-off")}<div>
    <strong>You're offline.</strong>
    ${r.kind === "nopack"
      ? ` No ${esc(target)} pack is downloaded on this device yet. Next time you're online, download it under <em>Offline packs</em> to translate travel phrases without internet.`
      : ` That isn't one of the travel phrases in your ${esc(target)} pack. Try a shorter phrase, like "where is the toilet".`}
    <div class="row" style="margin-top:10px"><button class="btn btn-outline btn-sm" type="button" id="trQueue">${icon("clock")}Translate when back online</button></div>
  </div></div>`;
  $("#trQueue").onclick = (e) => { queueIt(); e.currentTarget.disabled = true; e.currentTarget.innerHTML = `${icon("check")}It will translate when you reconnect`; };
}

async function renderPacks() {
  const target = $("#trTarget").value;
  const packs = await Off.listPacks();
  const pack = packs.find((p) => p.lang === target);
  const box = $("#packCurrent");
  if (target === "English") {
    box.innerHTML = `<p class="muted" style="font-size:13px">The phrasebook is already in English. Pick another language to download it.</p>`;
  } else if (pack) {
    box.innerHTML = `<div class="setting" style="padding:0">
        <div><div class="s-t" style="display:flex;gap:6px;align-items:center;color:hsl(var(--success))">${icon("success", "size-4")}${esc(target)} ready offline</div>
        <div class="s-d">${pack.items.length} phrases, saved ${new Date(pack.at).toLocaleDateString()}</div></div>
        <div class="row" style="flex-wrap:nowrap">
          <button class="btn btn-ghost btn-sm" type="button" id="packUpdate" title="Download again">Update</button>
          <button class="btn btn-ghost btn-icon btn-sm" type="button" id="packRemove" aria-label="Remove ${esc(target)} pack">${icon("trash")}</button>
        </div></div>`;
  } else {
    box.innerHTML = `<button class="btn btn-primary btn-sm" type="button" id="packDownload" style="width:100%">${icon("download")}Download ${esc(target)} for offline</button>
      <p class="muted" style="font-size:12px;margin-top:8px">${ALL_PHRASES.length} travel phrases with pronunciation. A few kilobytes, saved only on this device.</p>`;
  }
  $("#packList").innerHTML = packs.filter((p) => p.lang !== target).map((p) =>
    `<button class="chip" type="button" data-pack="${esc(p.lang)}" title="Switch to ${esc(p.lang)}">${icon("download")}${esc(p.lang)}</button>`).join("");
  $$("[data-pack]").forEach((b) => (b.onclick = () => { $("#trTarget").value = b.dataset.pack; store.set("clarity-tr-target", b.dataset.pack); renderPacks(); }));
  $("#packDownload")?.addEventListener("click", (e) => downloadPack(target, e.currentTarget));
  $("#packUpdate")?.addEventListener("click", (e) => downloadPack(target, e.currentTarget));
  $("#packRemove")?.addEventListener("click", async () => { await Off.removePack(target); N.toast(`Removed the ${target} pack.`, { type: "info" }); renderPacks(); });
}

async function downloadPack(target, btn) {
  if (!app.online) { N.toast("Connect to the internet to download a language pack.", { type: "warn" }); return; }
  btn.disabled = true;
  btn.innerHTML = `${icon("loader", "spin")}Downloading ${esc(target)}`;
  try {
    const { data } = await AI.translatePack(ALL_PHRASES, target);
    const items = [];
    for (const it of data.items || []) {
      const en = ALL_PHRASES.at(Number(it.n) - 1);
      if (en && it.translation && !items.some((x) => x.en === en)) items.push({ en, t: it.translation, say: it.pronunciation || "" });
    }
    if (items.length < ALL_PHRASES.length * 0.9) throw new Error(`Only ${items.length} of ${ALL_PHRASES.length} phrases came back. Please try again.`);
    await Off.savePack(target, items);
    N.toast(`${target} is ready offline: ${items.length} phrases saved on this device.`, { type: "success", timeout: 6000 });
  } catch (err) {
    showError($("#trTipsOut"), err);
  }
  renderPacks();
}

/** Called by main.js when the connection changes. */
export function onNetworkChange() { renderPacks(); }
