import "./style.css";
import { isConfigured } from "./firebase.js";
import { Shield } from "./shield.js";
import { ledger } from "./ledger.js";
import * as AI from "./ai.js";
import { SAMPLES } from "./samples.js";

const { InferenceSource } = AI;
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const LANGS = ["English", "Spanish", "French", "German", "Portuguese", "Italian", "Chinese (Simplified)", "Japanese", "Korean", "Hindi", "Arabic", "Russian", "Turkish", "Vietnamese", "Swahili", "Twi"];
const guessLang = () => {
  const code = (navigator.language || "en").slice(0, 2);
  return { es: "Spanish", fr: "French", de: "German", pt: "Portuguese", it: "Italian", zh: "Chinese (Simplified)", ja: "Japanese", ko: "Korean", hi: "Hindi", ar: "Arabic", ru: "Russian", tr: "Turkish", vi: "Vietnamese", sw: "Swahili" }[code] || "English";
};

const state = {
  device: "checking", // available | downloadable | downloading | unavailable | unsupported
  image: null, // { base64, mimeType, url }
  shield: null,
  masked: "",
  raw: null, // the text the current results belong to
  shieldLevel: null, // "full" | "basic"
  tab: "understand",
  busy: false,
};

// ---------- Layout ----------
$("#app").innerHTML = `
  <header class="top">
    <div class="brand">
      <img src="/favicon.svg" alt="" width="36" height="36" />
      <div><h1>Clarity</h1><p>Understand anything you receive, privately.</p></div>
    </div>
    <button id="devicePill" class="pill" type="button" aria-live="polite">Checking on-device AI…</button>
  </header>

  ${isConfigured ? "" : `<div class="banner warn">Firebase isn't configured yet. Copy <code>.env.example</code> to <code>.env</code> and add your project keys (see README).</div>`}

  <main>
    <section class="card input-card">
      <label for="input" class="label">Paste a message, email, letter, bill or notice</label>
      <textarea id="input" rows="7" placeholder="e.g. “Your package is on hold. Pay $1.99 within 12 hours…”"></textarea>
      <div id="imagePreview" class="image-preview" hidden></div>
      <div class="input-actions">
        <label class="btn ghost" for="file">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3v13H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="13" r="4" fill="none" stroke="currentColor" stroke-width="2"/></svg>
          Snap or upload
        </label>
        <input id="file" type="file" accept="image/*" capture="environment" hidden />
        <div class="samples" role="group" aria-label="Try an example">
          ${SAMPLES.map((s, i) => `<button class="chip" data-sample="${i}" type="button">${esc(s.label)}</button>`).join("")}
        </div>
        <button id="go" class="btn primary" type="button">Clarify</button>
      </div>
    </section>

    <section id="shieldCard" class="card shield" hidden></section>

    <section id="results" class="card results" hidden>
      <div class="tabs" role="tablist">
        <button role="tab" data-tab="understand" aria-selected="true">Understand</button>
        <button role="tab" data-tab="reply" aria-selected="false">Reply</button>
        <button role="tab" data-tab="translate" aria-selected="false">Translate</button>
      </div>
      <div id="panel-understand" class="panel"></div>
      <div id="panel-reply" class="panel" hidden>
        <div class="row">
          <input id="intent" type="text" placeholder="Optional: what do you want to say? e.g. “say no politely”" />
          <button id="replyGo" class="btn primary" type="button">Draft replies</button>
        </div>
        <div id="replyOut"></div>
      </div>
      <div id="panel-translate" class="panel" hidden>
        <div class="row">
          <select id="lang" aria-label="Translate into">${LANGS.map((l) => `<option ${l === guessLang() ? "selected" : ""}>${l}</option>`).join("")}</select>
          <button id="transGo" class="btn primary" type="button">Translate</button>
        </div>
        <div id="transOut"></div>
      </div>
    </section>

    <section class="card ledger-card">
      <div class="ledger-head">
        <h2>Privacy ledger</h2>
        <span class="muted">Every AI request, and exactly where it ran</span>
      </div>
      <ol id="ledger" class="ledger"><li class="muted empty">No requests yet.</li></ol>
    </section>
  </main>

  <footer class="foot">
    Built with Firebase AI Logic hybrid inference: Gemini Nano on your device, Gemini in the cloud only for masked text.
  </footer>

  <dialog id="consent">
    <form method="dialog">
      <h3>Read this image in the cloud?</h3>
      <p>On-device AI isn't available in this browser, so Clarity can't read the image privately. You can send the image to Gemini in the cloud to read it, or type the text yourself instead.</p>
      <p class="muted">Tip: the image is re-encoded first, which removes location and camera metadata.</p>
      <menu>
        <button value="no" class="btn ghost">Cancel</button>
        <button value="yes" class="btn primary">Send image</button>
      </menu>
    </form>
  </dialog>
`;

// ---------- Device status ----------
const pill = $("#devicePill");
async function refreshDevice() {
  state.device = await AI.deviceStatus();
  renderPill();
}
function renderPill(progress) {
  const map = {
    available: ["ok", "On-device AI ready"],
    downloadable: ["idle", "Enable on-device AI"],
    downloading: ["idle", progress != null ? `Downloading Gemini Nano ${Math.round(progress * 100)}%` : "Downloading Gemini Nano…"],
    unavailable: ["cloud", "Cloud mode (device not supported)"],
    unsupported: ["cloud", "Cloud mode (use Chrome for on-device)"],
    checking: ["idle", "Checking on-device AI…"],
  };
  const [cls, label] = map[state.device] || map.unavailable;
  pill.className = `pill ${cls}`;
  pill.textContent = label;
  pill.title = state.device === "unsupported"
    ? "Open in desktop Chrome 139+ and enable chrome://flags/#prompt-api-for-gemini-nano-multimodal-input"
    : "";
}
pill.addEventListener("click", async () => {
  if (!["downloadable", "downloading"].includes(state.device) || !isConfigured) return;
  state.device = "downloading";
  renderPill(0);
  try {
    await AI.prepareDevice((p) => renderPill(p));
  } catch (e) {
    console.error(e);
  }
  refreshDevice();
});
refreshDevice();

// ---------- Input ----------
const input = $("#input");
document.querySelectorAll("[data-sample]").forEach((b) =>
  b.addEventListener("click", () => {
    clearImage();
    input.value = SAMPLES[+b.dataset.sample].text;
    input.focus();
  }),
);

$("#file").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  try {
    state.image = await toJpeg(file);
  } catch {
    alert("That image format can't be opened in this browser. Try a JPEG or PNG (or a screenshot).");
    return;
  }
  const box = $("#imagePreview");
  box.hidden = false;
  box.innerHTML = `<img src="${state.image.url}" alt="Your image" /><button class="x" type="button" aria-label="Remove image">×</button>`;
  $(".x", box).onclick = clearImage;
});
function clearImage() {
  state.image = null;
  const box = $("#imagePreview");
  box.hidden = true;
  box.innerHTML = "";
}

/** Re-encode to JPEG (strips EXIF/GPS) and cap the size for the on-device token budget. */
async function toJpeg(file, max = 1280) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale);
  c.height = Math.round(bmp.height * scale);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const url = c.toDataURL("image/jpeg", 0.88);
  return { url, base64: url.split(",")[1], mimeType: "image/jpeg" };
}

function askConsent() {
  const d = $("#consent");
  return new Promise((resolve) => {
    d.addEventListener("close", () => resolve(d.returnValue === "yes"), { once: true });
    d.showModal();
  });
}

// Results always belong to the text that produced them: editing the text hides them.
input.addEventListener("input", () => {
  if (state.raw != null && input.value.trim() !== state.raw) {
    $("#results").hidden = true;
    $("#shieldCard").hidden = true;
    state.raw = null;
  }
});

// ---------- Main flow ----------
$("#go").addEventListener("click", clarify);
input.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) clarify(); });

async function clarify() {
  if (state.busy) return;
  if (!input.value.trim() && !state.image) { input.focus(); return; }
  setBusy(true, "Reading…");
  // Show the results area first, so an error at any step has somewhere to appear.
  $("#results").hidden = false;
  selectTab("understand");
  $("#replyOut").innerHTML = "";
  $("#transOut").innerHTML = "";
  $("#panel-understand").innerHTML = skeleton();
  try {
    const onDevice = state.device === "available";

    // 1) Image -> text (on-device first; cloud only with explicit consent)
    if (state.image) {
      let allowCloud = false;
      if (!onDevice || !(await AI.deviceCanSeeImages())) {
        allowCloud = await askConsent();
        if (!allowCloud) { $("#results").hidden = true; return; }
      }
      const { data } = await AI.readImage(state.image, { allowCloud });
      input.value = [input.value.trim(), data.text || ""].filter(Boolean).join("\n\n");
      clearImage();
    }
    const raw = input.value.trim();

    // 2) Privacy shield, entirely on this device
    setBusy(true, "Shielding your details…");
    const shield = new Shield();
    let masked = shield.maskPatterns(raw);
    let level = "basic";
    if (onDevice) {
      try {
        masked = shield.maskEntities(masked, await AI.findEntities(raw));
        level = "full";
      } catch (e) { console.warn("Entity scan failed; using pattern shield only.", e); }
    }
    Object.assign(state, { shield, masked, raw, shieldLevel: level });
    renderShield();

    // 3) Understand (hybrid: on-device preferred, cloud fallback on masked text)
    setBusy(true, "Thinking…");
    const { data, source } = await AI.understand(masked);
    renderUnderstand(shield.restore(data), source);
  } catch (e) {
    showError($("#panel-understand"), e);
  } finally {
    setBusy(false);
  }
}

function setBusy(on, label) {
  state.busy = on;
  const b = $("#go");
  b.disabled = on;
  b.textContent = on ? label : "Clarify";
}

// ---------- Rendering ----------
const TYPE_LABEL = { EMAIL: "Email", PHONE: "Phone", CARD: "Card number", IBAN: "Bank account", SSN: "SSN", ACCOUNT: "Account / ref no.", NAME: "Name", ADDRESS: "Address", ID: "ID number", DOB: "Date of birth" };

function renderShield() {
  const { shield, masked, shieldLevel } = state;
  const items = shield.items;
  const card = $("#shieldCard");
  card.hidden = false;
  card.innerHTML = `
    <div class="shield-head">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l8 3v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5z" fill="currentColor"/></svg>
      <div>
        <strong>${items.length ? `${items.length} personal detail${items.length > 1 ? "s" : ""} masked on your device` : "No personal details found"}</strong>
        <span class="muted">${shieldLevel === "full" ? "Pattern scan + Gemini Nano scan, both on this device." : "Local rules only (numbers, contacts, names in greetings and sign-offs, street addresses). Enable on-device AI for a smarter scan."}</span>
      </div>
    </div>
    ${items.length ? `<ul class="masked-list">${items.map((i) => `<li><span class="tag">${esc(TYPE_LABEL[i.type] || i.type)}</span><span class="secret" tabindex="0" title="Click to reveal">${esc(i.original)}</span><span class="arrow">→</span><code>${esc(i.placeholder)}</code></li>`).join("")}</ul>` : ""}
    <details><summary>See exactly what the AI receives</summary><pre>${esc(masked)}</pre></details>`;
  card.querySelectorAll(".secret").forEach((s) => s.addEventListener("click", () => s.classList.toggle("shown")));
}

function badge(source) {
  return source === InferenceSource.ON_DEVICE
    ? `<span class="src device" title="Ran with Gemini Nano on this device">On-device</span>`
    : `<span class="src cloud" title="Ran with Gemini in the cloud on masked text">Cloud · masked</span>`;
}

const VERDICT = {
  safe: ["Looks safe", "safe"],
  caution: ["Be careful", "caution"],
  scam: ["Likely a scam", "scam"],
};

function renderUnderstand(d, source) {
  const [vLabel, vCls] = VERDICT[d.verdict] || VERDICT.caution;
  const actions = (d.actions || []).filter((a) => a?.task);
  $("#panel-understand").innerHTML = `
    <div class="verdict ${vCls}">
      <div><span class="v-label">${vLabel}</span><span class="v-kind">${esc(d.kind || "")}</span></div>
      <p>${esc(d.verdictReason || "")}</p>
    </div>
    <div class="section-head"><h3>What it means</h3>${badge(source)}</div>
    <p class="summary">${esc(d.summary || "")}</p>
    ${list("Key points", d.keyPoints)}
    ${actions.length ? `<h3>What you need to do</h3><ul class="todo">${actions.map((a) => `<li><span>${esc(a.task)}</span>${a.deadline && !/^none$/i.test(a.deadline) ? `<em>${esc(a.deadline)}</em>` : ""}</li>`).join("")}</ul>` : ""}
    <div class="deeper">
      <button id="deepGo" class="btn soft" type="button">Go deeper with cloud Gemini</button>
      <span class="muted">Sends only the masked text shown above.</span>
    </div>
    <div id="deepOut"></div>`;
  $("#deepGo").onclick = async (e) => {
    const out = $("#deepOut");
    e.target.disabled = true;
    out.innerHTML = skeleton();
    try {
      const { data, source } = await AI.goDeeper(state.masked);
      const r = state.shield.restore(data);
      out.innerHTML = `
        <div class="deep-box">
          <div class="section-head"><h3>The full picture</h3>${badge(source)}</div>
          ${String(r.explanation || "").split(/\n+/).map((p) => `<p>${esc(p)}</p>`).join("")}
          ${list("Red flags", r.redFlags, "flags")}
          ${list("Next steps", r.nextSteps)}
          ${list("Questions to ask", r.questionsToAsk)}
        </div>`;
    } catch (err) {
      showError(out, err);
      e.target.disabled = false;
    }
  };
}

function list(title, items, cls = "") {
  const xs = (items || []).filter(Boolean);
  return xs.length ? `<h3>${esc(title)}</h3><ul class="${cls}">${xs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
}

// Replies
$("#replyGo").addEventListener("click", async (e) => {
  const out = $("#replyOut");
  e.target.disabled = true;
  out.innerHTML = skeleton();
  try {
    const { data, source } = await AI.replies(state.masked, $("#intent").value.trim());
    const r = state.shield.restore(data);
    out.innerHTML = `<div class="section-head"><h3>Ready to send</h3>${badge(source)}</div>
      <div class="replies">${(r.replies || []).map((x) => `
        <article class="reply">
          <header><span class="tone">${esc(x.tone)}</span><button class="copy" type="button">Copy</button></header>
          <p>${esc(x.text)}</p>
        </article>`).join("")}</div>`;
    out.querySelectorAll(".reply").forEach((card) => {
      $(".copy", card).onclick = async (ev) => {
        try {
          await navigator.clipboard.writeText($("p", card).textContent);
          ev.target.textContent = "Copied ✓";
        } catch {
          ev.target.textContent = "Select & copy";
        }
        setTimeout(() => (ev.target.textContent = "Copy"), 1500);
      };
    });
  } catch (err) {
    showError(out, err);
  } finally {
    e.target.disabled = false;
  }
});

// Translate
$("#transGo").addEventListener("click", async (e) => {
  const out = $("#transOut");
  const target = $("#lang").value;
  e.target.disabled = true;
  out.innerHTML = skeleton();
  try {
    const { data, source } = await AI.translate(state.masked, target);
    const r = state.shield.restore(data);
    out.innerHTML = `
      <div class="section-head"><h3>${esc(r.sourceLanguage || "Original")} → ${esc(target)}</h3>${badge(source)}</div>
      <blockquote class="translation">${esc(r.translation).replace(/\n/g, "<br>")}</blockquote>
      <div class="deeper">
        <button id="cultGo" class="btn soft" type="button">Cultural context &amp; pronunciation</button>
        <span class="muted">Cloud Gemini, masked text only.</span>
      </div>
      <div id="cultOut"></div>`;
    $("#cultGo").onclick = async (ev) => {
      const box = $("#cultOut");
      ev.target.disabled = true;
      box.innerHTML = skeleton();
      try {
        const { data, source } = await AI.culture(state.masked, target);
        const c = state.shield.restore(data);
        box.innerHTML = `<div class="deep-box">
          <div class="section-head"><h3>Good to know</h3>${badge(source)}</div>
          ${list("Context", c.culturalNotes)}
          ${(c.pronunciation || []).length ? `<h3>Say it like a local</h3><table class="pron"><tbody>${c.pronunciation.map((p) => `<tr><td><strong>${esc(p.phrase)}</strong></td><td>${esc(p.sayItLike)}</td><td class="muted">${esc(p.meaning)}</td></tr>`).join("")}</tbody></table>` : ""}
        </div>`;
      } catch (err) {
        showError(box, err);
        ev.target.disabled = false;
      }
    };
  } catch (err) {
    showError(out, err);
  } finally {
    e.target.disabled = false;
  }
});

// Tabs
document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => selectTab(b.dataset.tab)));
function selectTab(name) {
  state.tab = name;
  document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === name)));
  for (const t of ["understand", "reply", "translate"]) $(`#panel-${t}`).hidden = t !== name;
}

function skeleton() {
  return `<div class="skeleton"><span></span><span></span><span></span></div>`;
}
function showError(el, e) {
  console.error(e);
  let msg = e?.message || String(e);
  if (/app.?check/i.test(msg)) msg += " Make sure your App Check debug token is registered in the Firebase console.";
  el.innerHTML = `<div class="banner error">${esc(msg)}</div>`;
}

// ---------- Ledger ----------
const LABELS = { shield: "Privacy scan", ocr: "Read image", understand: "Understand", replies: "Draft replies", translate: "Translate", deep: "Go deeper", culture: "Cultural context" };
ledger.subscribe((entries) => {
  const el = $("#ledger");
  if (!entries.length) { el.innerHTML = `<li class="muted empty">No requests yet.</li>`; return; }
  el.innerHTML = entries.map((e) => {
    const where = e.status === "running" ? `<span class="src pending">Running…</span>`
      : e.status === "error" ? `<span class="src err">Failed</span>`
      : badge(e.source);
    const sentRaw = e.label === "shield" || (e.label === "ocr" && e.source === InferenceSource.ON_DEVICE);
    return `<li>
      <div class="l-row"><strong>${LABELS[e.label] || e.label}</strong>${where}<time>${e.at.toLocaleTimeString()}</time></div>
      <div class="l-note muted">${sentRaw ? "Raw content, processed on this device only." : e.hasImage ? "Image." : "Received masked text only."}</div>
      ${sentRaw || e.hasImage ? "" : `<details><summary>Exactly what was sent</summary><pre>${esc(e.payload)}</pre></details>`}
    </li>`;
  }).join("");
});
