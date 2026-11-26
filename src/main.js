import "./style.css";
import { isConfigured } from "./firebase.js";
import { Shield } from "./shield.js";
import { ledger } from "./ledger.js";
import * as AI from "./ai.js";
import { SAMPLES } from "./samples.js";
import { xray } from "./xray.js";
import { highlight, esc } from "./highlight.js";
import * as N from "./notify.js";
import * as Act from "./actions.js";

const { InferenceSource } = AI;
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const LANGS = {
  English: "en", Spanish: "es", French: "fr", German: "de", Portuguese: "pt", Italian: "it", "Chinese (Simplified)": "zh-CN",
  Japanese: "ja", Korean: "ko", Hindi: "hi", Arabic: "ar", Russian: "ru", Turkish: "tr", Vietnamese: "vi", Swahili: "sw", Twi: "ak",
};
const guessLang = () => {
  const code = (navigator.language || "en").slice(0, 2);
  return Object.keys(LANGS).find((k) => LANGS[k].startsWith(code)) || "English";
};

const TACTICS = {
  urgency: ["Urgency", "Rushes you so you don't stop to think"],
  fear: ["Fear", "Threatens a loss or punishment"],
  authority: ["Fake authority", "Claims to be an official body"],
  reward: ["Bait", "Dangles a prize, refund or deal"],
  secrecy: ["Secrecy", "Tells you not to check with anyone"],
  payment: ["Payment pressure", "Pushes you to pay or share card details"],
  impersonation: ["Impersonation", "Pretends to be someone it isn't"],
};

const state = {
  device: "checking", // available | downloadable | downloading | unavailable | unsupported
  image: null, // { base64, mimeType, url, qr }
  shield: null,
  masked: "",
  raw: null, // the text the current results belong to
  xr: null, // Message X-ray result
  understood: null, // last Understand answer (restored)
  shieldLevel: null,
  busy: false,
  installPrompt: null,
};

// ---------- Layout ----------
$("#app").innerHTML = `
  <header class="top">
    <div class="brand">
      <img src="/favicon.svg" alt="" width="36" height="36" />
      <div><h1>Clarity</h1><p>Understand anything you receive, privately.</p></div>
    </div>
    <div class="top-actions">
      <button id="installBtn" class="btn ghost small" type="button" hidden>⬇ Install app</button>
      <button id="deadlinesBtn" class="btn ghost small" type="button" aria-haspopup="dialog">⏰ Deadlines <span id="dlCount" class="count" hidden></span></button>
      <button id="devicePill" class="pill" type="button" aria-live="polite">Checking on-device AI…</button>
    </div>
  </header>

  ${isConfigured ? "" : `<div class="banner warn">Firebase isn't configured yet. Copy <code>.env.example</code> to <code>.env</code> and add your project keys (see README).</div>`}

  <main>
    <section class="card input-card">
      <label for="input" class="label">Paste a message, email, letter, bill or notice</label>
      <textarea id="input" rows="7" placeholder="e.g. “Your package is on hold. Pay $1.99 within 12 hours…”  (Tip: Ctrl+V a screenshot)"></textarea>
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

    <section id="xrayCard" class="card xray" hidden></section>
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
          <select id="lang" aria-label="Translate into">${Object.keys(LANGS).map((l) => `<option ${l === guessLang() ? "selected" : ""}>${l}</option>`).join("")}</select>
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
      <p>On-device AI can't read images in this browser. You can send the image to Gemini in the cloud to read its text, or skip that and type the text yourself.</p>
      <p class="muted">The image was re-encoded first, which removed location and camera metadata.</p>
      <menu>
        <button value="no" class="btn ghost">Skip</button>
        <button value="yes" class="btn primary">Send image</button>
      </menu>
    </form>
  </dialog>

  <dialog id="deadlines" aria-labelledby="dlTitle">
    <div class="dl-head">
      <h3 id="dlTitle">Your deadlines</h3>
      <button class="t-x" type="button" data-close aria-label="Close">×</button>
    </div>
    <p class="muted">Saved only on this device. Clarity reminds you the day before and on the day.</p>
    <div id="dlNotify"></div>
    <ul id="dlList" class="dl-list"></ul>
  </dialog>
`;

// ---------- On-device AI status ----------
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
    unavailable: ["cloud", "Cloud mode"],
    unsupported: ["cloud", "Cloud mode"],
    checking: ["idle", "Checking on-device AI…"],
  };
  const [cls, label] = map[state.device] || map.unavailable;
  pill.className = `pill ${cls}`;
  pill.textContent = label;
  pill.title = ["unavailable", "unsupported"].includes(state.device)
    ? "On-device AI isn't available in this browser. Clarity uses cloud Gemini on masked text instead."
    : "";
}
pill.addEventListener("click", async () => {
  if (!["downloadable", "downloading"].includes(state.device) || !isConfigured) return;
  state.device = "downloading";
  renderPill(0);
  try {
    await AI.prepareDevice((p) => renderPill(p));
    N.toast("Gemini Nano is ready. Clarity now runs on your device.", { type: "success" });
  } catch (e) {
    console.error(e);
    N.toast("Couldn't set up on-device AI. Clarity will keep using the cloud on masked text.", { type: "warn" });
  }
  refreshDevice();
});
refreshDevice();

// ---------- Input: samples, images, paste ----------
const input = $("#input");
$$("[data-sample]").forEach((b) =>
  b.addEventListener("click", () => {
    clearImage();
    input.value = SAMPLES[+b.dataset.sample].text;
    input.dispatchEvent(new Event("input"));
    input.focus();
  }),
);

$("#file").addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (file) useImage(file);
});

// Paste a screenshot straight into the page.
document.addEventListener("paste", (e) => {
  const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith("image/"));
  if (!file) return;
  e.preventDefault();
  useImage(file);
});

async function useImage(file) {
  let bmp;
  try {
    bmp = await createImageBitmap(file);
  } catch {
    N.toast("That image format can't be opened here. Try a JPEG, PNG or a screenshot.", { type: "error" });
    return;
  }
  let qr = null;
  try {
    const { decodeQR } = await import("./qr.js"); // loaded only when an image is used
    qr = decodeQR(bmp);
  } catch (e) { console.warn("QR scan failed", e); }
  state.image = { ...toJpeg(bmp), qr };
  const box = $("#imagePreview");
  box.hidden = false;
  box.innerHTML = `<img src="${state.image.url}" alt="Your image" /><button class="x" type="button" aria-label="Remove image">×</button>${qr ? `<span class="qr-tag">QR code found</span>` : ""}`;
  $(".x", box).onclick = clearImage;
  N.toast(qr ? "Image added. It contains a QR code, which Clarity will X-ray on your device." : "Image added. Press Clarify to read it.", { type: qr ? "warn" : "info" });
}
function clearImage() {
  state.image = null;
  const box = $("#imagePreview");
  box.hidden = true;
  box.innerHTML = "";
}

/** Re-encode to JPEG (strips EXIF/GPS) and cap the size for the on-device token budget. */
function toJpeg(bmp, max = 1280) {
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
    for (const id of ["#results", "#shieldCard", "#xrayCard"]) $(id).hidden = true;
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
  state.understood = null;
  $("#results").hidden = false;
  selectTab("understand");
  $("#replyOut").innerHTML = "";
  $("#transOut").innerHTML = "";
  $("#panel-understand").innerHTML = skeleton();
  try {
    const onDevice = state.device === "available";

    // 1) Image -> text (on-device first; cloud only with explicit consent). QR codes decode locally.
    if (state.image) {
      const { qr } = state.image;
      let allowCloud = onDevice && (await AI.deviceCanSeeImages());
      let readText = true;
      if (!allowCloud) {
        allowCloud = await askConsent();
        readText = allowCloud;
      }
      let text = "";
      if (readText) text = (await AI.readImage(state.image, { allowCloud: allowCloud && !onDevice })).data.text || "";
      if (qr) text += `${text ? "\n\n" : ""}[QR code in the image opens: ${qr}]`;
      if (!text && !input.value.trim()) { $("#results").hidden = true; return; }
      input.value = [input.value.trim(), text].filter(Boolean).join("\n\n");
      clearImage();
    }

    // 2) Message X-ray: links and hidden tricks, deterministic and instant
    const original = input.value.trim();
    const xr = xray(original);
    const raw = xr.cleaned.trim(); // invisible characters removed before any AI sees the text
    state.xr = xr;
    renderXray(original);

    // 3) Privacy Shield, entirely on this device
    setBusy(true, "Shielding your details…");
    const shield = new Shield();
    let masked = shield.maskPatterns(raw);
    let level = "basic";
    if (onDevice) {
      try {
        masked = shield.maskEntities(masked, await AI.findEntities(raw));
        level = "full";
      } catch (e) { console.warn("Entity scan failed; using local rules only.", e); }
    }
    Object.assign(state, { shield, masked, raw: original, shieldLevel: level });
    renderShield();

    // 4) Understand (hybrid), with the X-ray's facts as evidence
    setBusy(true, "Thinking…");
    const notes = [
      ...xr.links.flatMap((l) => l.findings.filter((f) => f.level !== "low").map((f) => `Link ${l.raw}: ${f.text}`)),
      ...xr.invisible.map((f) => f.text),
    ];
    const { data, source } = await AI.understand(masked, notes);
    state.understood = shield.restore(data);
    renderUnderstand(state.understood, source);
    renderXray(original, state.understood.tactics);
  } catch (e) {
    $("#tacticsPending")?.remove();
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

// ---------- Message X-ray ----------
function renderXray(original, tactics = []) {
  const xr = state.xr;
  const card = $("#xrayCard");
  const linkMarks = xr.links.map((l) => ({ quote: l.raw, cls: `lk-${l.risk}`, title: l.findings[0]?.text || `Opens ${l.real}` }));
  const tacticMarks = (tactics || []).filter((t) => t?.quote && TACTICS[t.tactic]).map((t) => ({ quote: t.quote, cls: `t-${t.tactic}`, title: TACTICS[t.tactic][1] }));
  const { html, found } = highlight(original, [...linkMarks, ...tacticMarks]);
  const usedTactics = [...new Set(found.filter((m) => m.cls.startsWith("t-")).map((m) => m.cls.slice(2)))];
  const issues = xr.links.filter((l) => l.risk !== "low").length + xr.invisible.length;
  const summary = xr.risk === "high" ? ["danger", "Dangerous tricks found"] : xr.risk === "medium" ? ["warn", "Some things to check"] : ["ok", "No technical tricks found"];

  card.hidden = false;
  card.innerHTML = `
    <div class="xr-head">
      <h2>Message X-ray</h2>
      <span class="xr-badge ${summary[0]}">${summary[1]}</span>
      <span class="src device" title="Runs on your device, no AI needed">On-device</span>
    </div>
    <div class="xr-message" aria-label="Your message with highlights">${html.replace(/\n/g, "<br>")}</div>
    ${usedTactics.length ? `<div class="legend">${usedTactics.map((t) => `<span class="lg t-${t}" title="${esc(TACTICS[t][1])}">${TACTICS[t][0]}</span>`).join("")}</div>`
      : state.understood ? "" : `<p id="tacticsPending" class="muted small">Looking for manipulation tactics…</p>`}
    ${xr.links.length ? `<h3>Links (${xr.links.length})</h3><ul class="links">${xr.links.map((l) => `
      <li class="lk ${l.risk}">
        <div class="lk-top"><span class="lk-risk">${{ high: "Dangerous", medium: "Suspicious", low: "Looks normal" }[l.risk]}</span><code>${esc(l.raw)}</code></div>
        <div class="lk-real">Really opens: <strong>${esc(l.real)}</strong></div>
        ${l.findings.length ? `<ul>${l.findings.map((f) => `<li>${esc(f.text)}</li>`).join("")}</ul>` : ""}
      </li>`).join("")}</ul>` : ""}
    ${xr.invisible.length ? `<h3>Hidden tricks</h3><ul class="flags">${xr.invisible.map((f) => `<li>${esc(f.text)}</li>`).join("")}</ul>` : ""}
    ${!issues && !xr.links.length ? `<p class="muted small">No links or hidden characters in this message.</p>` : ""}`;
}

// ---------- Shield ----------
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
        <span class="muted">${shieldLevel === "full" ? "Local rules + Gemini Nano scan, both on this device." : "Local rules only (numbers, contacts, names in greetings and sign-offs, street addresses). Enable on-device AI for a smarter scan."}</span>
      </div>
    </div>
    ${items.length ? `<ul class="masked-list">${items.map((i) => `<li><span class="tag">${esc(TYPE_LABEL[i.type] || i.type)}</span><span class="secret" tabindex="0" title="Click to reveal">${esc(i.original)}</span><span class="arrow">→</span><code>${esc(i.placeholder)}</code></li>`).join("")}</ul>` : ""}
    <details><summary>See exactly what the AI receives</summary><pre>${esc(masked)}</pre></details>`;
  $$(".secret", card).forEach((s) => s.addEventListener("click", () => s.classList.toggle("shown")));
}

// ---------- Understand ----------
function badge(source) {
  return source === InferenceSource.ON_DEVICE
    ? `<span class="src device" title="Ran with Gemini Nano on this device">On-device</span>`
    : `<span class="src cloud" title="Ran with Gemini in the cloud on masked text">Cloud · masked</span>`;
}

const VERDICT = { safe: ["Looks safe", "safe"], caution: ["Be careful", "caution"], scam: ["Likely a scam", "scam"] };

function renderUnderstand(d, source) {
  // The X-ray is hard evidence: dangerous links can't be "safe", whatever the model says.
  let verdict = d.verdict;
  if (state.xr?.risk === "high" && verdict === "safe") verdict = "caution";
  const [vLabel, vCls] = VERDICT[verdict] || VERDICT.caution;
  const actions = (d.actions || []).filter((a) => a?.task);
  const isScam = verdict === "scam" || state.xr?.risk === "high";
  const panel = $("#panel-understand");

  panel.innerHTML = `
    <div class="verdict ${vCls}">
      <div><span class="v-label">${vLabel}</span><span class="v-kind">${esc(d.kind || "")}</span>
        <button class="btn icon speak" type="button" data-speak="understand" aria-label="Read aloud" title="Read aloud">🔊</button></div>
      <p>${esc(d.verdictReason || "")}</p>
    </div>
    ${isScam ? reportCard(d) : ""}
    <div class="section-head"><h3>What it means</h3>${badge(source)}</div>
    <p class="summary">${esc(d.summary || "")}</p>
    ${list("Key points", d.keyPoints)}
    ${actions.length ? `<h3>What you need to do</h3><ul class="todo">${actions.map((a, i) => todoItem(a, i)).join("")}</ul>` : ""}
    <div class="deeper">
      <button id="deepGo" class="btn soft" type="button">Go deeper with cloud Gemini</button>
      <span class="muted">Sends only the masked text shown above.</span>
    </div>
    <div id="deepOut"></div>`;

  $("[data-speak]", panel).onclick = (e) =>
    speak([`${vLabel}. ${d.verdictReason || ""}`, d.summary, ...(d.keyPoints || []), actions.length ? "What you need to do: " + actions.map((a) => a.task).join(". ") : ""].join(" "), "en", e.currentTarget);

  // To-dos: reminders and calendar
  $$(".todo [data-remind]", panel).forEach((b) => (b.onclick = async () => {
    const a = actions[+b.dataset.remind];
    await N.addDeadline({ title: d.kind ? `${d.kind[0].toUpperCase()}${d.kind.slice(1)}` : "Clarity", task: a.task, due: a.dueDate });
    b.textContent = "✓ Reminder set";
    b.disabled = true;
    const on = N.canNotify() && Notification.permission === "granted";
    N.toast(`Saved: ${a.task} (${N.whenLabel(a.dueDate)}).`, {
      type: "success",
      action: on ? { label: "View", fn: openDeadlines } : N.canNotify() ? { label: "Turn on notifications", fn: () => N.enableNotifications() } : undefined,
      timeout: 7000,
    });
  }));
  $$(".todo [data-cal]", panel).forEach((b) => (b.onclick = () => {
    const a = actions[+b.dataset.i];
    const ev = { task: a.task, due: a.dueDate, title: d.kind };
    if (b.dataset.cal === "ics") { Act.downloadIcs(ev); N.toast("Calendar file downloaded. Open it to add the event.", { type: "success" }); }
    else window.open(b.dataset.cal === "google" ? Act.googleCalendarUrl(ev) : Act.outlookCalendarUrl(ev), "_blank", "noopener");
    b.closest("details")?.removeAttribute("open");
  }));

  // Report & warn
  $("#warnFamily")?.addEventListener("click", async () => {
    const msg = Act.warnFamilyText(d.kind, d.verdictReason);
    if (!(await Act.shareText(msg, "Scam warning"))) window.open(Act.sendTargets(msg)[0].href, "_blank", "noopener");
  });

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

  if (isScam) N.toast("Careful: this looks like a scam. Don't click links or pay anything.", { type: "warn", timeout: 6000 });
  else if (actions.some((a) => validDate(a.dueDate))) N.toast("Found a deadline. You can set a reminder or add it to your calendar.", { type: "remind" });
}

const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "") && !isNaN(new Date(s + "T00:00:00"));

function todoItem(a, i) {
  const dated = validDate(a.dueDate);
  const when = dated ? N.whenLabel(a.dueDate) : a.deadline && !/^none$/i.test(a.deadline) ? a.deadline : "";
  return `<li>
    <div class="todo-main"><span>${esc(a.task)}</span>${when ? `<em>${esc(when)}</em>` : ""}</div>
    ${dated ? `<div class="todo-actions">
      <button class="btn tiny" type="button" data-remind="${i}">⏰ Remind me</button>
      <details class="menu"><summary class="btn tiny">📅 Add to calendar</summary>
        <div class="menu-pop">
          <button type="button" data-cal="google" data-i="${i}">Google Calendar</button>
          <button type="button" data-cal="outlook" data-i="${i}">Outlook</button>
          <button type="button" data-cal="ics" data-i="${i}">Apple / other (.ics)</button>
        </div>
      </details>
    </div>` : ""}
  </li>`;
}

function reportCard() {
  const r = Act.reportInfo();
  return `<div class="report">
    <h3>🚨 What to do about it</h3>
    <ol>
      <li>Don't click links, call numbers or reply to this message.</li>
      ${r.steps.map((s) => `<li>${esc(s)}</li>`).join("")}
      <li>Block the sender, then delete the message.</li>
    </ol>
    <div class="report-actions">
      ${r.link ? `<a class="btn tiny" href="${esc(r.link)}" target="_blank" rel="noopener">Report it${r.name ? ` (${esc(r.name)})` : ""} ↗</a>` : ""}
      <button id="warnFamily" class="btn tiny" type="button">👪 Warn family &amp; friends</button>
    </div>
  </div>`;
}

function list(title, items, cls = "") {
  const xs = (items || []).filter(Boolean);
  return xs.length ? `<h3>${esc(title)}</h3><ul class="${cls}">${xs.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
}

// ---------- Replies ----------
$("#replyGo").addEventListener("click", async (e) => {
  const out = $("#replyOut");
  e.target.disabled = true;
  out.innerHTML = skeleton();
  try {
    const { data, source } = await AI.replies(state.masked, $("#intent").value.trim());
    const r = state.shield.restore(data);
    out.innerHTML = `<div class="section-head"><h3>Ready to send</h3>${badge(source)}</div>
      <div class="replies">${(r.replies || []).map((x, i) => `
        <article class="reply" data-i="${i}">
          <header><span class="tone">${esc(x.tone)}</span></header>
          <p>${esc(x.text)}</p>
          <div class="send-row">
            <button class="btn tiny" type="button" data-copy>Copy</button>
            ${Act.sendTargets("").map((t) => `<button class="btn tiny" type="button" data-send="${t.id}">${t.label}</button>`).join("")}
            ${navigator.share ? `<button class="btn tiny" type="button" data-share>Share…</button>` : ""}
          </div>
        </article>`).join("")}</div>`;
    $$(".reply", out).forEach((card) => {
      const text = () => $("p", card).textContent;
      $("[data-copy]", card).onclick = async () => {
        try { await navigator.clipboard.writeText(text()); N.toast("Reply copied.", { type: "success", timeout: 2000 }); }
        catch { N.toast("Couldn't copy. Select the text and copy it manually.", { type: "error" }); }
      };
      $$("[data-send]", card).forEach((b) => (b.onclick = () => {
        const t = Act.sendTargets(text()).find((x) => x.id === b.dataset.send);
        window.open(t.href, t.id === "whatsapp" ? "_blank" : "_self", "noopener");
      }));
      $("[data-share]", card)?.addEventListener("click", () => Act.shareText(text(), "Reply"));
    });
  } catch (err) {
    showError(out, err);
  } finally {
    e.target.disabled = false;
  }
});

// ---------- Translate ----------
$("#transGo").addEventListener("click", async (e) => {
  const out = $("#transOut");
  const target = $("#lang").value;
  e.target.disabled = true;
  out.innerHTML = skeleton();
  try {
    const { data, source } = await AI.translate(state.masked, target);
    const r = state.shield.restore(data);
    out.innerHTML = `
      <div class="section-head"><h3>${esc(r.sourceLanguage || "Original")} → ${esc(target)}</h3>
        <span class="head-tools"><button class="btn icon" type="button" id="speakTr" aria-label="Read translation aloud" title="Read aloud">🔊</button>${badge(source)}</span></div>
      <blockquote class="translation">${esc(r.translation).replace(/\n/g, "<br>")}</blockquote>
      <div class="deeper">
        <button id="cultGo" class="btn soft" type="button">Cultural context &amp; pronunciation</button>
        <span class="muted">Cloud Gemini, masked text only.</span>
      </div>
      <div id="cultOut"></div>`;
    $("#speakTr").onclick = (ev) => speak(r.translation, LANGS[target], ev.currentTarget);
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

// ---------- Read aloud (on-device speech, works offline) ----------
let speakingBtn = null;
function speak(text, lang, btn) {
  if (!("speechSynthesis" in self)) { N.toast("Read-aloud isn't supported in this browser.", { type: "error" }); return; }
  const wasThis = speakingBtn === btn;
  speechSynthesis.cancel();
  speakingBtn?.classList.remove("on");
  speakingBtn = null;
  if (wasThis) return; // second click stops
  const u = new SpeechSynthesisUtterance(String(text || ""));
  u.lang = lang;
  const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang.toLowerCase().slice(0, 2)));
  if (voice) u.voice = voice;
  else if (lang !== "en") N.toast("No voice for this language is installed, so the default voice is used.", { type: "info" });
  u.rate = 0.95;
  u.onend = u.onerror = () => { btn?.classList.remove("on"); if (speakingBtn === btn) speakingBtn = null; };
  btn?.classList.add("on");
  speakingBtn = btn;
  speechSynthesis.speak(u);
}

// ---------- Tabs, helpers ----------
$$("[data-tab]").forEach((b) => b.addEventListener("click", () => selectTab(b.dataset.tab)));
function selectTab(name) {
  $$("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === name)));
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
  N.toast("Something went wrong. Details are shown on the page.", { type: "error" });
}

// ---------- Deadlines dialog ----------
const dlg = $("#deadlines");
$("#deadlinesBtn").onclick = openDeadlines;
$("[data-close]", dlg).onclick = () => dlg.close();
dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

async function openDeadlines() {
  await renderDeadlines();
  dlg.showModal();
}
async function renderDeadlines(all) {
  all ??= await N.listDeadlines();
  const open = all.filter((d) => !d.done && N.daysUntil(d.due) <= 7).length;
  const count = $("#dlCount");
  count.hidden = !open;
  count.textContent = open;

  const perm = N.canNotify() ? Notification.permission : "unsupported";
  $("#dlNotify").innerHTML = perm === "granted"
    ? `<p class="ok-line">🔔 Notifications are on.</p>`
    : perm === "unsupported" ? `<p class="muted">This browser can't show notifications, so reminders appear inside Clarity.</p>`
    : `<button id="enableNotif" class="btn soft" type="button">🔔 Turn on reminder notifications</button>`;
  $("#enableNotif")?.addEventListener("click", async () => { if (await N.enableNotifications()) renderDeadlines(); });

  $("#dlList").innerHTML = all.length
    ? all.map((d) => {
        const n = N.daysUntil(d.due);
        const cls = d.done ? "done" : n < 0 ? "overdue" : n <= 1 ? "soon" : "";
        return `<li class="${cls}">
          <label><input type="checkbox" data-done="${esc(d.id)}" ${d.done ? "checked" : ""} /> <span>${esc(d.task)}</span></label>
          <span class="dl-when">${d.done ? "Done" : esc(N.whenLabel(d.due))}</span>
          <span class="muted small">${esc(d.title || "")}</span>
          <button class="t-x" type="button" data-del="${esc(d.id)}" aria-label="Delete">×</button>
        </li>`;
      }).join("")
    : `<li class="muted empty">No deadlines yet. Clarify a bill, letter or notice and tap “Remind me”.</li>`;
  $$("[data-done]", dlg).forEach((c) => (c.onchange = () => { N.setDone(c.dataset.done, c.checked); if (c.checked) N.toast("Nice, marked as done.", { type: "success", timeout: 2000 }); }));
  $$("[data-del]", dlg).forEach((b) => (b.onclick = () => N.removeDeadline(b.dataset.del)));
}
N.onDeadlinesChange((all) => renderDeadlines(all));
renderDeadlines();

// Reminders: on open, then every 30 minutes while Clarity is open.
N.checkReminders();
setInterval(() => N.checkReminders(), 30 * 60 * 1000);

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
      <div class="l-row"><strong>${LABELS[e.label] || esc(e.label)}</strong>${where}<time>${e.at.toLocaleTimeString()}</time></div>
      <div class="l-note muted">${sentRaw ? "Raw content, processed on this device only." : e.hasImage ? "Image." : "Received masked text only."}</div>
      ${sentRaw || e.hasImage ? "" : `<details><summary>Exactly what was sent</summary><pre>${esc(e.payload)}</pre></details>`}
    </li>`;
  }).join("");
});

// ---------- Installable app, share target, notification deep links ----------
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register("/sw.js").catch((e) => console.warn("Service worker failed", e));
}
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  state.installPrompt = e;
  $("#installBtn").hidden = false;
});
$("#installBtn").onclick = async () => {
  if (!state.installPrompt) return;
  state.installPrompt.prompt();
  const { outcome } = await state.installPrompt.userChoice;
  state.installPrompt = null;
  $("#installBtn").hidden = true;
  if (outcome === "accepted") N.toast("Clarity is installed. On your phone, share messages or screenshots straight to it.", { type: "success", timeout: 7000 });
};
addEventListener("appinstalled", () => ($("#installBtn").hidden = true));

(async function handleLaunch() {
  const params = new URLSearchParams(location.search);
  if (params.has("deadlines")) openDeadlines();
  if (params.has("shared")) {
    try {
      const shared = await self.clarityDB.get("share", "latest");
      await self.clarityDB.del("share", "latest");
      if (shared) {
        input.value = [shared.title, shared.text, shared.url].filter(Boolean).join("\n");
        if (shared.image) await useImage(shared.image);
        N.toast("Shared to Clarity. Press Clarify to check it.", { type: "info" });
      }
    } catch (e) { console.warn(e); }
  }
  if (params.size) history.replaceState(null, "", "/");
})();
