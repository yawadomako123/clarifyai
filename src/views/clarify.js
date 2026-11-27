// The Clarify page: paste/snap/share a message → X-ray, Shield, verdict, actions.
import { $, $$, esc, icon, skeleton, countUp, moveIndicator, wireArrowNav } from "../ui/core.js";
import { loadImage, askCloudConsent } from "../ui/image.js";
import { speak } from "../ui/speech.js";
import { app, LANGS, guessLang, whenOnline } from "../state.js";
import { Shield } from "../shield.js";
import { ledger } from "../ledger.js";
import { xray, xrayNotes } from "../xray.js";
import { loadTrust } from "../trust-loader.js";
import { highlight } from "../highlight.js";
import * as AI from "../ai.js";
import * as N from "../notify.js";
import * as Act from "../actions.js";
import { SAMPLES } from "../samples.js";

const { InferenceSource } = AI;

const TACTICS = {
  urgency: ["Urgency", "Rushes you so you don't stop to think"],
  fear: ["Fear", "Threatens a loss or punishment"],
  authority: ["Fake authority", "Claims to be an official body"],
  reward: ["Bait", "Dangles a prize, refund or deal"],
  secrecy: ["Secrecy", "Tells you not to check with anyone"],
  payment: ["Payment pressure", "Pushes you to pay or share card details"],
  impersonation: ["Impersonation", "Pretends to be someone it isn't"],
};
const VERDICT = {
  safe: { label: "Looks safe", icon: "shield-check", score: 12 },
  caution: { label: "Be careful", icon: "warning", score: 58 },
  scam: { label: "Likely a scam", icon: "danger", score: 94 },
};
const TYPE_LABEL = { EMAIL: "Email", PHONE: "Phone", CARD: "Card", IBAN: "Bank account", SSN: "SSN", ACCOUNT: "Reference", NAME: "Name", ADDRESS: "Address", ID: "ID number", DOB: "Birth date" };
const SAMPLE_ICONS = ["sms", "mail", "scroll", "globe"];

const S = { image: null, shield: null, masked: "", raw: null, xr: null, understood: null, busy: false };

export const badge = (source) =>
  source === InferenceSource.ON_DEVICE
    ? `<span class="badge badge-device" title="Ran with Gemini Nano on this device">${icon("cpu")}On-device</span>`
    : `<span class="badge badge-cloud" title="Ran with Gemini in the cloud on masked text">${icon("cloud")}Cloud, masked</span>`;

export function renderClarify(root) {
  root.innerHTML = `
  <section class="hero">
    <span class="eyebrow reveal"><span class="pill">${icon("sparkles")}Hybrid AI</span>Gemini Nano on-device, Gemini in the cloud</span>
    <h1 class="reveal" style="--i:1">Understand anything <span class="gradient-text">you receive.</span></h1>
    <p class="lead reveal" style="--i:2">Paste, snap or share a message, letter or bill. See if it's safe, what it means, how to reply and what's due, without your personal details ever leaving your device.</p>

    <div class="composer reveal" style="--i:3" id="composer">
      <div class="composer-inner">
        <label for="input" class="sr-only">Message to clarify</label>
        <textarea id="input" placeholder="Paste a text, email, letter or bill here. You can also paste a screenshot."></textarea>
        <div id="attach"></div>
        <div class="composer-bar">
          <button id="fileBtn" class="btn btn-ghost btn-sm" type="button" title="Add a photo or screenshot">${icon("camera")}<span>Photo</span></button>
          <input id="file" type="file" accept="image/*" capture="environment" hidden />
          <span class="grow"></span>
          <span class="muted" style="font-size:12px" id="charCount"></span>
          <button id="go" class="btn btn-primary" type="button">${icon("scan")}<span>Clarify</span><kbd>Ctrl</kbd><kbd>${icon("enter", "size-3")}</kbd></button>
        </div>
      </div>
    </div>
    <div class="samples reveal" style="--i:4">
      <span class="muted" style="font-size:13px;align-self:center">Try:</span>
      ${SAMPLES.map((s, i) => `<button class="chip" data-sample="${i}" type="button">${icon(SAMPLE_ICONS[i] || "scroll")}${esc(s.label)}</button>`).join("")}
    </div>
    <div class="trust reveal" style="--i:5">
      <span>${icon("lock")}Personal details masked on-device</span>
      <span>${icon("radar")}Link and QR X-ray without AI</span>
      <span>${icon("shield-check")}Protected by Firebase App Check</span>
    </div>
  </section>

  <section id="results" class="results" hidden>
    <article id="verdictCard" class="card card-pad col-7"></article>
    <article id="shieldCard" class="card card-pad col-5"></article>
    <article id="xrayCard" class="card card-pad col-12"></article>
    <article id="workCard" class="card card-pad col-12">
      <div class="card-head">
        <div class="tabs" role="tablist" id="workTabs">
          <span class="indicator"></span>
          <button role="tab" type="button" data-tab="steps" aria-selected="true" aria-controls="panel-steps">${icon("list")}Next steps</button>
          <button role="tab" type="button" data-tab="reply" aria-selected="false" aria-controls="panel-reply">${icon("send")}Reply</button>
          <button role="tab" type="button" data-tab="translate" aria-selected="false" aria-controls="panel-translate">${icon("languages")}Translate</button>
          <button role="tab" type="button" data-tab="ask" aria-selected="false" aria-controls="panel-ask">${icon("chat")}Ask</button>
        </div>
      </div>
      <div id="panel-steps" class="panel" role="tabpanel"></div>
      <div id="panel-reply" class="panel" role="tabpanel" hidden>
        <div class="row">
          <label for="intent" class="sr-only">What you want to say</label>
          <input id="intent" class="input" type="text" placeholder="Optional: what do you want to say? For example, say no politely" />
          <button id="replyGo" class="btn btn-primary" type="button">${icon("sparkles")}Draft replies</button>
        </div>
        <div id="replyOut" style="margin-top:16px"></div>
      </div>
      <div id="panel-translate" class="panel" role="tabpanel" hidden>
        <div class="row">
          <select id="lang" class="select" aria-label="Translate into">${Object.keys(LANGS).map((l) => `<option ${l === guessLang() ? "selected" : ""}>${l}</option>`).join("")}</select>
          <button id="transGo" class="btn btn-primary" type="button">${icon("languages")}Translate</button>
        </div>
        <div id="transOut" style="margin-top:16px"></div>
      </div>
      <div id="panel-ask" class="panel" role="tabpanel" hidden>
        <div id="askThread" class="ask-thread" aria-live="polite"></div>
        <div id="askSuggest" class="samples" style="justify-content:flex-start;margin:0 0 12px"></div>
        <form id="askForm" class="row" autocomplete="off">
          <label for="askInput" class="sr-only">Ask a question about this message</label>
          <input id="askInput" class="input" type="text" placeholder="Ask anything about this message" maxlength="300" />
          <button class="btn btn-primary" type="submit" id="askGo">${icon("send")}Ask</button>
        </form>
        <p class="muted" style="font-size:12px;margin-top:8px">Your question is masked the same way as the message before any AI sees it.</p>
      </div>
    </article>
  </section>

  <section class="card card-pad" style="margin-top:16px">
    <div class="card-head">
      <span class="icon-tile">${icon("fingerprint")}</span>
      <div><h2>Privacy ledger</h2><p class="muted" style="font-size:13px">Every AI request, where it ran, and exactly what it received.</p></div>
    </div>
    <ol id="ledger" class="ledger"><li class="empty">No requests yet.</li></ol>
  </section>`;

  wireInput(root);
  wireTabs();
  wireReply();
  wireTranslate();
  wireAsk();
  wireLedger();
}

// ---------- Input ----------
function wireInput(root) {
  const input = $("#input", root);
  const count = $("#charCount", root);
  const updateCount = () => (count.textContent = input.value.length ? `${input.value.length.toLocaleString()} characters` : "");
  $$("[data-sample]", root).forEach((b) => (b.onclick = () => {
    clearImage();
    input.value = SAMPLES[+b.dataset.sample].text;
    input.dispatchEvent(new Event("input"));
    input.focus();
  }));
  $("#fileBtn", root).onclick = () => $("#file", root).click();
  $("#file", root).onchange = (e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) useImage(f); };
  input.addEventListener("input", () => {
    updateCount();
    if (S.raw != null && input.value.trim() !== S.raw) { $("#results").hidden = true; S.raw = null; }
  });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) clarify(); });
  $("#go", root).onclick = clarify;
}

/** Called for uploads, pasted screenshots and images shared from other apps. */
export async function useImage(file) {
  const img = await loadImage(file);
  if (!img) return;
  S.image = img;
  $("#attach").innerHTML = `<div class="attach reveal">
    <img src="${img.url}" alt="Attached image" />
    <div style="display:grid;gap:4px">
      <span style="font-size:13px;font-weight:500">Image attached</span>
      ${img.qr ? `<span class="badge badge-warning">${icon("qr")}QR code found</span>` : `<span class="muted" style="font-size:12px">Metadata removed on-device</span>`}
    </div>
    <button class="btn btn-ghost btn-icon btn-sm" type="button" id="rmImg" aria-label="Remove image">${icon("x")}</button>
  </div>`;
  $("#rmImg").onclick = clearImage;
  N.toast(img.qr ? "Image added. It contains a QR code, which Clarity will X-ray on your device." : "Image added. Press Clarify to read it.", { type: img.qr ? "warn" : "info" });
}
function clearImage() {
  S.image = null;
  const a = $("#attach");
  if (a) a.innerHTML = "";
}
export function setInput(text) {
  const input = $("#input");
  input.value = text;
  input.dispatchEvent(new Event("input"));
}

// ---------- Main flow ----------
async function clarify() {
  const input = $("#input");
  if (S.busy) return;
  if (!input.value.trim() && !S.image) { input.focus(); return; }
  setBusy(true, "Reading");
  S.understood = null;
  showLoading();
  try {
    const onDevice = app.device === "available";

    // 1) Image -> text (on-device first; cloud only with consent). QR codes decode locally.
    if (S.image) {
      const { qr } = S.image;
      const canSeeOnDevice = onDevice && (await AI.deviceCanSeeImages());
      const allowCloud = canSeeOnDevice ? false : await askCloudConsent();
      let text = "";
      if (canSeeOnDevice || allowCloud) text = (await AI.readImage(S.image, { allowCloud })).data.text || "";
      if (qr) text += `${text ? "\n\n" : ""}[QR code in the image opens: ${qr}]`;
      if (!text && !input.value.trim()) { $("#results").hidden = true; return; }
      input.value = [input.value.trim(), text].filter(Boolean).join("\n\n");
      clearImage();
    }

    // 2) Message X-ray: links and hidden tricks, deterministic and instant
    await Promise.race([loadTrust(), new Promise((r) => setTimeout(r, 2500))]); // the Trust Index, if it's ready in time
    const original = input.value.trim();
    S.xr = xray(original);
    const raw = S.xr.cleaned.trim();
    renderXray(original);

    // 3) Privacy Shield, entirely on this device
    setBusy(true, "Shielding");
    const shield = new Shield();
    let masked = shield.maskPatterns(raw);
    let level = "basic";
    if (onDevice) {
      try { masked = shield.maskEntities(masked, await AI.findEntities(raw)); level = "full"; }
      catch (e) { console.warn("Entity scan failed; using local rules only.", e); }
    }
    Object.assign(S, { shield, masked, raw: original });
    renderShield(level);

    // 4) Understand (hybrid), with the X-ray's facts as evidence
    setBusy(true, "Thinking");
    const notes = xrayNotes(S.xr);
    const { data, source } = await AI.understand(masked, notes);
    S.understood = shield.restore(data);
    renderVerdict(S.understood, source);
    renderSteps(S.understood);
    renderXray(original, S.understood.tactics);
  } catch (e) {
    $("#tacticsPending")?.remove();
    if (e.offline) showOfflineVerdict();
    else showError($("#verdictCard"), e);
  } finally {
    setBusy(false);
  }
}

function setBusy(on, label) {
  S.busy = on;
  const b = $("#go");
  b.disabled = on;
  $("#composer").classList.toggle("busy", on);
  b.innerHTML = on ? `${icon("loader", "spin")}<span>${label}…</span>` : `${icon("scan")}<span>Clarify</span><kbd>Ctrl</kbd><kbd>${icon("enter", "size-3")}</kbd>`;
}

function showLoading() {
  const results = $("#results");
  results.hidden = false;
  $("#verdictCard").innerHTML = `<div class="card-head"><span class="icon-tile">${icon("loader", "spin")}</span><h2>Analysing</h2></div>${skeleton(4)}`;
  $("#shieldCard").innerHTML = `<div class="card-head"><span class="icon-tile">${icon("lock")}</span><h2>Privacy Shield</h2></div>${skeleton(3)}`;
  $("#xrayCard").innerHTML = `<div class="card-head"><span class="icon-tile">${icon("radar")}</span><h2>Message X-ray</h2></div>${skeleton(2)}`;
  $("#panel-steps").innerHTML = skeleton(3);
  $("#replyOut").innerHTML = "";
  $("#transOut").innerHTML = "";
  resetAsk();
  selectTab("steps");
  [...results.children].forEach((c, i) => { c.classList.remove("reveal"); void c.offsetWidth; c.classList.add("reveal"); c.style.setProperty("--i", i); });
  results.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---------- Verdict ----------
function renderVerdict(d, source) {
  let verdict = d.verdict;
  if (S.xr?.risk === "high" && verdict === "safe") verdict = "caution"; // hard evidence beats the model
  const v = VERDICT[verdict] || VERDICT.caution;
  const score = S.xr?.risk === "high" ? Math.max(v.score, 82) : v.score;
  const C = 2 * Math.PI * 46;
  const card = $("#verdictCard");
  card.innerHTML = `
    <div class="card-head"><span class="icon-tile">${icon("scan")}</span><h2>Verdict</h2><span class="spacer"></span>
      ${badge(source)}
      <button class="btn btn-ghost btn-icon btn-sm" type="button" id="speakV" title="Read aloud" aria-label="Read aloud">${icon("volume")}</button>
    </div>
    <div class="verdict ${verdict}">
      <div class="gauge" role="img" aria-label="Risk ${score} out of 100">
        <svg viewBox="0 0 100 100"><circle class="track" cx="50" cy="50" r="46" fill="none" stroke-width="7"/>
          <circle class="bar" cx="50" cy="50" r="46" fill="none" stroke-width="7" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>
        <div class="val"><div><div class="num">0</div><div class="lbl">Risk</div></div></div>
      </div>
      <div>
        <div class="v-label">${icon(v.icon)}${v.label}</div>
        <div class="v-kind">${esc(d.kind || "")}</div>
        <p class="v-reason">${esc(d.verdictReason || "")}</p>
      </div>
    </div>
    <div class="section-title">What it means</div>
    <p class="summary">${esc(d.summary || "")}</p>
    ${(d.keyPoints || []).length ? `<div class="section-title">Key points</div><ul class="clean">${d.keyPoints.map((k) => `<li>${icon("check")}<span>${esc(k)}</span></li>`).join("")}</ul>` : ""}`;
  requestAnimationFrame(() => {
    $(".gauge .bar", card).style.strokeDashoffset = C * (1 - score / 100);
    countUp($(".gauge .num", card), score);
  });
  $("#speakV").onclick = (e) => speak([`${v.label}. ${d.verdictReason || ""}`, d.summary, ...(d.keyPoints || [])].join(" "), "en", e.currentTarget);
  if (verdict === "scam" || S.xr?.risk === "high") N.toast("Careful: this looks like a scam. Don't click links or pay anything.", { type: "warn", timeout: 6000 });
}

// ---------- Shield ----------
function renderShield(level) {
  const items = S.shield.items;
  const card = $("#shieldCard");
  card.innerHTML = `
    <div class="card-head"><span class="icon-tile">${icon("lock")}</span><h2>Privacy Shield</h2><span class="spacer"></span>
      <span class="badge badge-device">${icon("cpu")}On-device</span></div>
    <div class="stat"><span class="n" id="maskN">0</span><span class="muted">personal detail${items.length === 1 ? "" : "s"} masked before any AI saw the text</span></div>
    <p class="muted" style="font-size:12.5px;margin-top:6px">${level === "full" ? "Local rules and a Gemini Nano scan, both on this device." : "Local rules for numbers, contacts, names and addresses. Turn on on-device AI for a deeper scan."}</p>
    ${items.length ? `<ul class="clean masked">${items.map((i) => `<li><span class="type">${esc(TYPE_LABEL[i.type] || i.type)}</span><span class="secret" role="button" tabindex="0" aria-pressed="false" title="Click or press Enter to reveal">${esc(i.original)}</span><code>${esc(i.placeholder)}</code></li>`).join("")}</ul>` : ""}
    <details class="disclosure"><summary>See exactly what the AI receives ${icon("chevron-down")}</summary><pre class="payload">${esc(S.masked)}</pre></details>`;
  countUp($("#maskN", card), items.length, 600);
  $$(".secret", card).forEach((s) => {
    const toggle = () => s.setAttribute("aria-pressed", String(s.classList.toggle("shown")));
    s.onclick = toggle;
    s.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } };
  });
}

// ---------- X-ray ----------
function renderXray(original, tactics) {
  const xr = S.xr;
  const card = $("#xrayCard");
  const linkMarks = xr.links.map((l) => ({ quote: l.raw, cls: `lk-${l.risk}`, title: l.findings[0]?.text || `Opens ${l.real}` }));
  const tacticMarks = (tactics || []).filter((t) => t?.quote && TACTICS[t.tactic]).map((t) => ({ quote: t.quote, cls: `t-${t.tactic}`, title: TACTICS[t.tactic][1] }));
  const { html, found } = highlight(original, [...linkMarks, ...tacticMarks]);
  const used = [...new Set(found.filter((m) => m.cls.startsWith("t-")).map((m) => m.cls.slice(2)))];
  const sum = xr.risk === "high" ? ["badge-danger", "danger", "Dangerous tricks found"] : xr.risk === "medium" ? ["badge-warning", "warning", "Some things to check"] : ["badge-success", "success", "No technical tricks"];
  card.innerHTML = `
    <div class="card-head"><span class="icon-tile">${icon("radar")}</span>
      <div><h2>Message X-ray</h2><p class="muted" style="font-size:12.5px">Links, QR codes and hidden characters, checked without AI.</p></div>
      <span class="spacer"></span><span class="badge ${sum[0]}">${icon(sum[1])}${sum[2]}</span><span class="badge badge-device">${icon("cpu")}On-device</span></div>
    <div class="xr-message ${tactics ? "" : "scanline"}">${html.replace(/\n/g, "<br>")}</div>
    ${used.length ? `<div class="legend">${used.map((t) => `<span class="lg t-${t}" title="${esc(TACTICS[t][1])}">${TACTICS[t][0]}</span>`).join("")}</div>`
      : tactics ? "" : `<p id="tacticsPending" class="muted" style="font-size:12.5px;margin-top:10px;display:flex;gap:6px;align-items:center">${icon("loader", "spin")}Looking for manipulation tactics</p>`}
    ${xr.links.length ? `<div class="section-title">Links</div><div class="links">${xr.links.map((l) => `
      <div class="lk ${l.risk}">
        <div class="lk-top"><span class="badge ${{ high: "badge-danger", medium: "badge-warning", low: "badge-success" }[l.risk]}">${{ high: "Dangerous", medium: "Suspicious", low: "Looks normal" }[l.risk]}</span><code>${esc(l.raw)}</code></div>
        <div class="lk-real">${icon("external", "size-4")}Really opens <strong>${esc(l.real)}</strong></div>
        ${l.findings.length ? `<ul class="clean flags" style="margin-top:8px">${l.findings.map((f) => `<li>${icon("warning")}<span>${esc(f.text)}</span></li>`).join("")}</ul>` : ""}
      </div>`).join("")}</div>` : ""}
    ${xr.invisible.length ? `<div class="section-title">Hidden tricks</div><ul class="clean flags">${xr.invisible.map((f) => `<li>${icon("eye")}<span>${esc(f.text)}</span></li>`).join("")}</ul>` : ""}`;
}

// ---------- Next steps: to-dos, report, deeper ----------
const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "") && !isNaN(new Date(s + "T00:00:00"));

function renderSteps(d) {
  const actions = (d.actions || []).filter((a) => a?.task);
  const isScam = d.verdict === "scam" || S.xr?.risk === "high";
  const panel = $("#panel-steps");
  panel.innerHTML = `
    ${isScam ? reportBlock() : ""}
    ${actions.length ? `<div class="section-title" style="margin-top:${isScam ? 18 : 0}px">What you need to do</div><div class="todo">${actions.map(todoItem).join("")}</div>`
      : isScam ? "" : `<p class="muted">Nothing you need to do.</p>`}
    <div class="row" style="margin-top:20px;padding-top:16px;border-top:1px dashed hsl(var(--border))">
      <button id="deepGo" class="btn btn-soft" type="button">${icon("sparkles")}Go deeper with cloud Gemini</button>
      <span class="muted" style="font-size:12.5px">Sends only the masked text.</span>
    </div>
    <div id="deepOut" style="margin-top:14px"></div>`;

  $$("[data-remind]", panel).forEach((b) => (b.onclick = async () => {
    const a = actions[+b.dataset.remind];
    await N.addDeadline({ title: d.kind || "Clarity", task: a.task, due: a.dueDate });
    b.innerHTML = `${icon("check")}Reminder set`;
    b.disabled = true;
    const on = N.canNotify() && Notification.permission === "granted";
    N.toast(`Saved: ${a.task} (${N.whenLabel(a.dueDate)}).`, {
      type: "success", timeout: 7000,
      action: on ? { label: "View", fn: () => (location.hash = "#/deadlines") } : N.canNotify() ? { label: "Turn on alerts", fn: () => N.enableNotifications() } : undefined,
    });
  }));
  $$("[data-cal]", panel).forEach((b) => (b.onclick = () => {
    const a = actions[+b.dataset.i];
    const ev = { task: a.task, due: a.dueDate, title: d.kind };
    if (b.dataset.cal === "ics") { Act.downloadIcs(ev); N.toast("Calendar file downloaded. Open it to add the event.", { type: "success" }); }
    else window.open(b.dataset.cal === "google" ? Act.googleCalendarUrl(ev) : Act.outlookCalendarUrl(ev), "_blank", "noopener");
    b.closest("details")?.removeAttribute("open");
  }));
  $("#warnFamily")?.addEventListener("click", async () => {
    const msg = Act.warnFamilyText(d.kind, d.verdictReason);
    if (!(await Act.shareText(msg, "Scam warning"))) window.open(Act.sendTargets(msg)[0].href, "_blank", "noopener");
  });
  $("#deepGo").onclick = async (e) => {
    const out = $("#deepOut");
    if (!app.online) {
      const btn = e.currentTarget;
      if (whenOnline("deep", () => { if (S.understood === d) btn.click(); })) {
        btn.innerHTML = `${icon("clock")}Will run when you're back online`;
        N.toast("Saved. The deeper explanation will run when you're back online.", { type: "info" });
      }
      return;
    }
    e.currentTarget.disabled = true;
    out.innerHTML = skeleton(4);
    try {
      const { data, source } = await AI.goDeeper(S.masked);
      const r = S.shield.restore(data);
      out.innerHTML = `<div class="card card-pad reveal" style="box-shadow:none">
        <div class="card-head"><h3>The full picture</h3><span class="spacer"></span>${badge(source)}</div>
        ${String(r.explanation || "").split(/\n+/).map((p) => `<p style="margin-bottom:10px">${esc(p)}</p>`).join("")}
        ${list("Red flags", r.redFlags, "warning")}${list("Next steps", r.nextSteps, "check")}${list("Questions to ask", r.questionsToAsk, "info")}
      </div>`;
    } catch (err) { showError(out, err); e.target.disabled = false; }
  };
  if (!isScam && actions.some((a) => validDate(a.dueDate))) N.toast("Found a deadline. Set a reminder or add it to your calendar.", { type: "remind" });
}

function todoItem(a, i) {
  const dated = validDate(a.dueDate);
  const when = dated ? N.whenLabel(a.dueDate) : a.deadline && !/^none$/i.test(a.deadline) ? a.deadline : "";
  const soon = dated && N.daysUntil(a.dueDate) <= 2;
  return `<div class="todo-item">
    <div class="todo-top"><span class="check"></span><span class="task">${esc(a.task)}</span>${when ? `<span class="badge ${soon ? "badge-warning" : "badge-muted"}">${icon("clock")}${esc(when)}</span>` : ""}</div>
    ${dated ? `<div class="todo-actions">
      <button class="btn btn-outline btn-xs" type="button" data-remind="${i}">${icon("bell")}Remind me</button>
      <details class="menu"><summary class="btn btn-outline btn-xs">${icon("calendar-plus")}Add to calendar${icon("chevron-down")}</summary>
        <div class="menu-pop left">
          <button type="button" data-cal="google" data-i="${i}">${icon("calendar-plus")}Google Calendar</button>
          <button type="button" data-cal="outlook" data-i="${i}">${icon("calendar-plus")}Outlook</button>
          <button type="button" data-cal="ics" data-i="${i}">${icon("download")}Apple or other (.ics)</button>
        </div>
      </details>
    </div>` : ""}
  </div>`;
}

function reportBlock() {
  const r = Act.reportInfo();
  return `<div class="report">
    <h4>${icon("flag")}What to do about it</h4>
    <ol>
      <li>Don't click links, call numbers or reply to this message.</li>
      ${r.steps.map((s) => `<li>${esc(s)}</li>`).join("")}
      <li>Block the sender, then delete the message.</li>
    </ol>
    <div class="row">
      ${r.link ? `<a class="btn btn-outline btn-sm" href="${esc(r.link)}" target="_blank" rel="noopener">${icon("external")}Report it${r.name ? ` (${esc(r.name)})` : ""}</a>` : ""}
      <button id="warnFamily" class="btn btn-outline btn-sm" type="button">${icon("users")}Warn family and friends</button>
    </div>
  </div>`;
}

function list(title, items, ic = "check") {
  const xs = (items || []).filter(Boolean);
  return xs.length ? `<div class="section-title">${esc(title)}</div><ul class="clean ${ic === "warning" ? "flags" : ""}">${xs.map((x) => `<li>${icon(ic)}<span>${esc(x)}</span></li>`).join("")}</ul>` : "";
}

// ---------- Tabs ----------
function wireTabs() {
  const tabs = $("#workTabs");
  $$("[data-tab]", tabs).forEach((b) => (b.onclick = () => selectTab(b.dataset.tab)));
  wireArrowNav(tabs, "[data-tab]");
  addEventListener("resize", () => moveIndicator(tabs, $('[aria-selected="true"]', tabs)));
}
function selectTab(name) {
  const tabs = $("#workTabs");
  $$("[data-tab]", tabs).forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === name)));
  for (const t of ["steps", "reply", "translate", "ask"]) {
    const p = $(`#panel-${t}`);
    const show = t === name;
    if (show && p.hidden) { p.classList.remove("panel-enter"); void p.offsetWidth; p.classList.add("panel-enter"); }
    p.hidden = !show;
  }
  requestAnimationFrame(() => moveIndicator(tabs, $(`[data-tab="${name}"]`, tabs)));
}

// ---------- Reply ----------
function wireReply() {
  $("#replyGo").onclick = async (e) => {
    const out = $("#replyOut");
    const btn = e.currentTarget;
    btn.disabled = true;
    out.innerHTML = skeleton(3);
    try {
      const { data, source } = await AI.replies(S.masked, $("#intent").value.trim());
      const r = S.shield.restore(data);
      out.innerHTML = `<div class="card-head"><h3>Ready to send</h3><span class="spacer"></span>${badge(source)}</div>
        <div class="replies">${(r.replies || []).map((x, i) => `
          <article class="reply reveal" style="--i:${i}">
            <span class="badge badge-muted">${esc(x.tone)}</span>
            <p>${esc(x.text)}</p>
            <div class="send">
              <button class="btn btn-outline btn-xs" type="button" data-copy>${icon("copy")}Copy</button>
              <button class="btn btn-outline btn-xs" type="button" data-send="whatsapp">${icon("whatsapp")}WhatsApp</button>
              <button class="btn btn-outline btn-xs" type="button" data-send="sms">${icon("sms")}Text</button>
              <button class="btn btn-outline btn-xs" type="button" data-send="email">${icon("mail")}Email</button>
              ${navigator.share ? `<button class="btn btn-outline btn-xs" type="button" data-share>${icon("share")}Share</button>` : ""}
            </div>
          </article>`).join("")}</div>`;
      $$(".reply", out).forEach((card) => {
        const text = () => $("p", card).textContent;
        $("[data-copy]", card).onclick = async (ev) => {
          const b = ev.currentTarget;
          try { await navigator.clipboard.writeText(text()); b.innerHTML = `${icon("check")}Copied`; setTimeout(() => (b.innerHTML = `${icon("copy")}Copy`), 1500); }
          catch { N.toast("Couldn't copy. Select the text and copy it manually.", { type: "error" }); }
        };
        $$("[data-send]", card).forEach((b) => (b.onclick = () => {
          const t = Act.sendTargets(text()).find((x) => x.id === b.dataset.send);
          window.open(t.href, t.id === "whatsapp" ? "_blank" : "_self", "noopener");
        }));
        $("[data-share]", card)?.addEventListener("click", () => Act.shareText(text(), "Reply"));
      });
    } catch (err) { showError(out, err); }
    finally { btn.disabled = false; }
  };
}

// ---------- Translate (this message) ----------
function wireTranslate() {
  $("#transGo").onclick = async (e) => {
    const out = $("#transOut");
    const btn = e.currentTarget;
    const target = $("#lang").value;
    btn.disabled = true;
    out.innerHTML = skeleton(3);
    try {
      const { data, source } = await AI.translate(S.masked, target);
      const r = S.shield.restore(data);
      out.innerHTML = `<div class="card-head"><h3>${esc(r.sourceLanguage || "Original")} to ${esc(target)}</h3><span class="spacer"></span>
          <button class="btn btn-ghost btn-icon btn-sm" type="button" id="speakTr" aria-label="Read aloud" title="Read aloud">${icon("volume")}</button>${badge(source)}</div>
        <div class="xr-message" style="font-size:16px">${esc(r.translation).replace(/\n/g, "<br>")}</div>`;
      $("#speakTr").onclick = (ev) => speak(r.translation, LANGS[target], ev.currentTarget);
    } catch (err) { showError(out, err); }
    finally { btn.disabled = false; }
  };
}

// ---------- Ledger ----------
const LABELS = { shield: "Privacy scan", ocr: "Read image", understand: "Understand", replies: "Draft replies", translate: "Translate", deep: "Go deeper", culture: "Cultural context", pack: "Offline pack", ask: "Ask" };
function wireLedger() {
  ledger.subscribe((entries) => {
    const el = $("#ledger");
    if (!el) return;
    if (!entries.length) { el.innerHTML = `<li class="empty">No requests yet.</li>`; return; }
    el.innerHTML = entries.map((e) => {
      const where = e.status === "running" ? `<span class="badge badge-muted">${icon("loader", "spin")}Running</span>`
        : e.status === "error" ? `<span class="badge badge-danger">${icon("danger")}Failed</span>` : badge(e.source);
      const sentRaw = e.label === "shield" || (e.label === "ocr" && e.source === InferenceSource.ON_DEVICE);
      return `<li>
        <div class="l-row"><strong>${LABELS[e.label] || esc(e.label)}</strong>${where}<time>${e.at.toLocaleTimeString()}</time></div>
        <div class="l-note muted">${sentRaw ? "Raw content, processed on this device only." : e.hasImage ? "Image." : "Received masked text only."}</div>
        ${sentRaw || e.hasImage ? "" : `<details class="disclosure"><summary>Exactly what was sent ${icon("chevron-down")}</summary><pre class="payload">${esc(e.payload)}</pre></details>`}
      </li>`;
    }).join("");
  });
}

export function showError(el, e) {
  if (e?.offline) {
    el.innerHTML = `<div class="alert alert-warning">${icon("wifi-off")}<span>${esc(e.message)} Try again when you're back online.</span></div>`;
    return;
  }
  console.error(e);
  let msg = e?.message || String(e);
  // Developers get the debug-token hint; everyone else gets the plain "refresh the page" message.
  if (/app.?check/i.test(msg) && import.meta.env.DEV) msg += " Make sure your App Check debug token is registered in the Firebase console.";
  el.innerHTML = `<div class="alert alert-danger">${icon("danger")}<span>${esc(msg)}</span></div>`;
  N.toast("Something went wrong. Details are shown on the page.", { type: "error" });
}

/** Offline with no on-device AI: the X-ray and Shield already ran; explain what's left and offer to finish later. */
function showOfflineVerdict() {
  const xr = S.xr;
  const verdict = xr?.risk === "high" ? "danger" : xr?.risk === "medium" ? "warning" : "success";
  const label = xr?.risk === "high" ? "Dangerous tricks found" : xr?.risk === "medium" ? "Some things to check" : "No technical tricks found";
  $("#verdictCard").innerHTML = `
    <div class="card-head"><span class="icon-tile">${icon("wifi-off")}</span><h2>You're offline</h2></div>
    <p>The <strong>Message X-ray</strong> and <strong>Privacy Shield</strong> ran on your device. The written explanation needs the internet, or on-device AI on desktop Chrome.</p>
    <div class="alert ${verdict === "danger" ? "alert-danger" : "alert-warning"}" style="margin-top:14px;${verdict === "success" ? "color:hsl(var(--success));border-color:hsl(var(--success)/.3);background:hsl(var(--success)/.07)" : ""}">${icon(verdict)}<span><strong>X-ray result: ${label}.</strong> ${xr?.risk === "high" ? "Don't click links or pay anything until you've checked." : "See the X-ray below for details."}</span></div>
    <div class="row" style="margin-top:14px"><button class="btn btn-outline btn-sm" type="button" id="explainLater">${icon("clock")}Explain when back online</button></div>`;
  $("#panel-steps").innerHTML = `<p class="muted">Next steps appear once the message has been explained.</p>`;
  $("#explainLater").onclick = (e) => {
    const text = $("#input").value;
    whenOnline("clarify", () => { if ($("#input").value === text) clarify(); });
    e.currentTarget.disabled = true;
    e.currentTarget.innerHTML = `${icon("check")}It will run when you reconnect`;
  };
}

// ---------- Ask: follow-up questions about the message ----------
const STARTERS = ["Is this really from them?", "What happens if I ignore it?", "Can they really ask me for that?", "What should I say if they call?"];
let askHistory = [];

function resetAsk() {
  askHistory = [];
  const t = $("#askThread");
  if (!t) return;
  t.innerHTML = `<div class="empty" style="margin-bottom:12px">Ask follow-up questions about this message, like whether a charge is allowed or what happens if you ignore it.</div>`;
  suggest(STARTERS);
}

function suggest(list) {
  const box = $("#askSuggest");
  box.innerHTML = (list || []).slice(0, 4).map((q) => `<button type="button" class="chip" data-ask="${esc(q)}">${icon("chat")}${esc(q)}</button>`).join("");
  $$("[data-ask]", box).forEach((b) => (b.onclick = () => { $("#askInput").value = b.dataset.ask; $("#askForm").requestSubmit(); }));
}

function bubble(role, html) {
  const t = $("#askThread");
  t.querySelector(".empty")?.remove();
  const el = document.createElement("div");
  el.className = `ask-msg ${role} reveal`;
  el.innerHTML = html;
  t.append(el);
  el.scrollIntoView({ block: "nearest", behavior: "smooth" });
  return el;
}

function wireAsk() {
  resetAsk();
  $("#askForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = $("#askInput");
    const q = input.value.trim();
    if (!q || !S.shield) { if (!S.shield) N.toast("Clarify a message first, then ask about it.", { type: "info" }); return; }
    input.value = "";
    const go = $("#askGo");
    go.disabled = true;
    bubble("me", esc(q));
    const pending = bubble("ai", skeleton(2));
    try {
      const maskedQ = S.shield.maskPatterns(q);
      const { data, source } = await AI.ask(S.masked, askHistory, maskedQ);
      const r = S.shield.restore(data);
      pending.innerHTML = `<p>${esc(r.answer || "")}</p><div class="ask-meta">${badge(source)}</div>`;
      askHistory = [...askHistory, { q: maskedQ, a: data.answer || "" }].slice(-4);
      suggest(r.followUps);
    } catch (err) {
      pending.innerHTML = "";
      showError(pending, err);
    } finally {
      go.disabled = false;
      input.focus();
    }
  });
}
