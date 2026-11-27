// Clarity Chrome extension side panel: the core of Clarify, next to any web page.
// Reuses the web app's modules, so the X-ray, Privacy Shield and hybrid AI behave the same.
import "../src/style.css";
import "./sidepanel.css";
import { isConfigured } from "../src/firebase.js";
import { $, $$, esc, icon, skeleton, countUp, applyTheme } from "../src/ui/core.js";
import { Shield } from "../src/shield.js";
import { xray, xrayNotes } from "../src/xray.js";
import { highlight } from "../src/highlight.js";
import { toast } from "../src/notify.js";
import * as AI from "../src/ai.js";
import { loadTrust, refreshTrust, cleanDomain } from "../src/trust-loader.js";

applyTheme();
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => applyTheme());

const WEB_APP = "https://clarity-ai-9b04c.web.app";
const VERDICT = {
  safe: { label: "Looks safe", icon: "shield-check", score: 12 },
  caution: { label: "Be careful", icon: "warning", score: 58 },
  scam: { label: "Likely a scam", icon: "danger", score: 94 },
};
const TACTICS = { urgency: "Urgency", fear: "Fear", authority: "Fake authority", reward: "Bait", secrecy: "Secrecy", payment: "Payment pressure", impersonation: "Impersonation" };
let device = "checking";
let busy = false;

const badge = (source) => source === AI.InferenceSource.ON_DEVICE
  ? `<span class="badge badge-device">${icon("cpu")}On-device</span>`
  : `<span class="badge badge-cloud">${icon("cloud")}Cloud, masked</span>`;

$("#app").innerHTML = `
  <header class="ext-head">
    <span class="logo"><span class="logo-mark">${icon("scan")}</span>Clarity</span>
    <button id="dev" class="status" type="button"><span class="dot"></span><span class="txt">Checking</span></button>
  </header>
  ${isConfigured ? "" : `<div class="alert alert-warning">${icon("warning")}<span>Build the extension with your Firebase config (see README).</span></div>`}
  <section class="card card-pad shield-card" id="shieldCard"></section>
  <section class="card ext-input">
    <label for="input" class="sr-only">Message to check</label>
    <textarea id="input" placeholder="Select text on any page, right-click and choose Clarify this. Or paste a message here."></textarea>
    <div class="composer-bar"><span class="muted" style="font-size:12px">Right-click a link to check where it goes.</span><span class="grow"></span>
      <button id="go" class="btn btn-primary btn-sm" type="button">${icon("scan")}Clarify</button></div>
  </section>
  <div id="out"></div>
  <footer class="ext-foot"><a href="${WEB_APP}" target="_blank" rel="noopener">${icon("external", "size-4")}Open the full Clarity app</a></footer>`;

// ---------- On-device AI status ----------
async function refreshDevice() {
  device = await AI.deviceStatus();
  AI.setDeviceReady(device === "available");
  const map = { available: ["ok", "On-device AI"], downloadable: ["action", "Enable on-device AI"], downloading: ["action", "Downloading"], unavailable: ["cloud", "Cloud mode"], unsupported: ["cloud", "Cloud mode"] };
  const [cls, label] = map[device] || map.unavailable;
  $("#dev").className = `status ${cls}`;
  $("#dev .txt").textContent = label;
}
$("#dev").onclick = async () => {
  if (device !== "downloadable") return;
  $("#dev .txt").textContent = "Downloading";
  try { await AI.prepareDevice((p) => ($("#dev .txt").textContent = `Downloading ${Math.round(p * 100)}%`)); toast("Gemini Nano is ready on this device.", { type: "success" }); }
  catch { toast("Couldn't set up on-device AI. Clarity will use the cloud on masked text.", { type: "warn" }); }
  refreshDevice();
};
refreshDevice();

// ---------- Clarify ----------
$("#go").onclick = () => clarify($("#input").value);
$("#input").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) clarify($("#input").value); });

async function clarify(text, { linkOnly = false } = {}) {
  text = String(text || "").trim();
  if (!text || busy) return;
  busy = true;
  $("#go").disabled = true;
  $("#go").innerHTML = `${icon("loader", "spin")}Checking`;
  await Promise.race([loadTrust("trust-index.json"), new Promise((r) => setTimeout(r, 2500))]);
  const xr = xray(text);
  const out = $("#out");
  out.innerHTML = `<article class="card card-pad reveal" id="vCard">${skeleton(3)}</article>${xrayCard(text, xr)}`;
  if (linkOnly) {
    $("#vCard").remove();
    finish();
    return;
  }
  try {
    const shield = new Shield();
    const masked = shield.maskPatterns(xr.cleaned);
    const { data, source } = await AI.understand(masked, xrayNotes(xr));
    const d = shield.restore(data);
    let verdict = d.verdict;
    if (xr.risk === "high" && verdict === "safe") verdict = "caution";
    const v = VERDICT[verdict] || VERDICT.caution;
    const score = xr.risk === "high" ? Math.max(v.score, 82) : v.score;
    const C = 2 * Math.PI * 46;
    $("#vCard").innerHTML = `
      <div class="card-head"><h2>Verdict</h2><span class="spacer"></span>${badge(source)}</div>
      <div class="verdict ${verdict}">
        <div class="gauge"><svg viewBox="0 0 100 100"><circle class="track" cx="50" cy="50" r="46" fill="none" stroke-width="7"/><circle class="bar" cx="50" cy="50" r="46" fill="none" stroke-width="7" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}"/></svg>
          <div class="val"><div><div class="num">0</div><div class="lbl">Risk</div></div></div></div>
        <div><div class="v-label">${icon(v.icon)}${v.label}</div><div class="v-kind">${esc(d.kind || "")}</div><p class="v-reason">${esc(d.verdictReason || "")}</p></div>
      </div>
      <p class="summary" style="margin-top:12px;font-size:14.5px">${esc(d.summary || "")}</p>
      <p class="muted" style="font-size:12px;margin-top:10px">${icon("lock", "size-3")} ${shield.items.length} personal detail${shield.items.length === 1 ? "" : "s"} masked before any AI saw the text.</p>`;
    requestAnimationFrame(() => { $("#vCard .bar").style.strokeDashoffset = C * (1 - score / 100); countUp($("#vCard .num"), score); });
    const { html } = highlight(text, [
      ...xr.links.map((l) => ({ quote: l.raw, cls: `lk-${l.risk}`, title: l.findings[0]?.text || `Opens ${l.real}` })),
      ...(d.tactics || []).filter((t) => t?.quote && TACTICS[t.tactic]).map((t) => ({ quote: t.quote, cls: `t-${t.tactic}`, title: TACTICS[t.tactic] })),
    ]);
    $("#xrMsg").innerHTML = html.replace(/\n/g, "<br>");
  } catch (e) {
    $("#vCard").innerHTML = `<div class="alert ${e.offline ? "alert-warning" : "alert-danger"}">${icon(e.offline ? "wifi-off" : "danger")}<span>${esc(e.message)}</span></div>`;
  }
  finish();
}
function finish() {
  busy = false;
  $("#go").disabled = false;
  $("#go").innerHTML = `${icon("scan")}Clarify`;
}

function xrayCard(text, xr) {
  const sum = xr.risk === "high" ? ["badge-danger", "danger", "Dangerous"] : xr.risk === "medium" ? ["badge-warning", "warning", "Check this"] : ["badge-success", "success", "No tricks"];
  return `<article class="card card-pad reveal" style="--i:1">
    <div class="card-head"><h2>Message X-ray</h2><span class="spacer"></span><span class="badge ${sum[0]}">${icon(sum[1])}${sum[2]}</span></div>
    <div class="xr-message" id="xrMsg">${esc(text).replace(/\n/g, "<br>")}</div>
    ${xr.links.map((l) => `<div class="lk ${l.risk}" style="margin-top:10px">
      <div class="lk-top"><span class="badge ${{ high: "badge-danger", medium: "badge-warning", low: "badge-success" }[l.risk]}">${{ high: "Dangerous", medium: "Suspicious", low: "Looks normal" }[l.risk]}</span></div>
      <div class="lk-real">${icon("external", "size-4")}Really opens <strong>${esc(l.real)}</strong></div>
      ${l.findings.length ? `<ul class="clean flags" style="margin-top:6px">${l.findings.map((f) => `<li>${icon("warning")}<span>${esc(f.text)}</span></li>`).join("")}</ul>` : ""}
    </div>`).join("")}
    ${xr.invisible.map((f) => `<p class="muted" style="font-size:13px;margin-top:8px">${icon("eye", "size-3")} ${esc(f.text)}</p>`).join("")}
  </article>`;
}

// ---------- Text sent from the right-click menu ----------
async function takePending() {
  if (!globalThis.chrome?.storage?.session) return;
  const { pending } = await chrome.storage.session.get("pending");
  if (!pending || Date.now() - pending.at > 60_000) return;
  await chrome.storage.session.remove("pending");
  $("#input").value = pending.text;
  clarify(pending.text, { linkOnly: pending.kind === "clarify-link" });
}
globalThis.chrome?.storage?.onChanged?.addListener((changes, area) => { if (area === "session" && changes.pending?.newValue) takePending(); });
takePending();

// ---------- Live Shield controls ----------
const store = globalThis.chrome?.storage?.local;
async function renderShield() {
  const card = $("#shieldCard");
  if (!store) { card.remove(); return; }
  const { liveShield = true, liveShieldCloud = false, trusted = [], stats, myAccounts = [] } = await store.get(["liveShield", "liveShieldCloud", "trusted", "stats", "myAccounts"]);
  refreshTrust(myAccounts);
  const todayCount = stats && stats.day === new Date().toISOString().slice(0, 10) ? stats.blocked : 0;
  card.innerHTML = `
    <div class="card-head"><span class="icon-tile" style="color:hsl(var(--${liveShield ? "success" : "muted-foreground"}))">${icon("shield-check")}</span>
      <div><h2>Live Shield</h2><p class="muted" style="font-size:12px">${liveShield ? "Protecting every page you open" : "Off"}</p></div><span class="spacer"></span>
      <button class="switch" type="button" role="switch" id="lsOn" aria-checked="${liveShield}" aria-label="Live Shield"></button></div>
    <div class="ls-stats">
      <div><span class="n">${todayCount}</span><span class="muted">threats stopped today</span></div>
      <div><span class="n">${stats?.total || 0}</span><span class="muted">in total</span></div>
    </div>
    <ul class="clean" style="font-size:13px;margin-top:10px">
      <li>${icon("lock")}<span>Blocks fake sign-in pages before you type a password</span></li>
      <li>${icon("link")}<span>Stops fake links before they open</span></li>
      <li>${icon("mail")}<span>Checks emails you open in Gmail and Outlook</span></li>
    </ul>
    <div class="setting" style="margin-top:6px"><div><div class="s-t" style="font-size:13px">Use the cloud when on-device AI isn't available</div>
      <div class="s-d">Off: pages you browse are checked only on this device. On: email text is masked, then checked by Gemini in the cloud.</div></div>
      <button class="switch" type="button" role="switch" id="lsCloud" aria-checked="${liveShieldCloud}" aria-label="Use the cloud"></button></div>
    <details class="disclosure"><summary>My banks and accounts (${myAccounts.length}) ${icon("chevron-down")}</summary>
      <p class="muted" style="font-size:12px;margin:8px 0">Add the real websites of services you use. Any page that uses their name somewhere else is blocked.</p>
      <div style="display:grid;gap:6px">${myAccounts.map((m) => `<div class="row" style="justify-content:space-between"><span><b>${esc(m.name)}</b> <code>${esc(m.domain)}</code></span><button class="btn btn-ghost btn-xs" type="button" data-unmine="${esc(m.domain)}">Remove</button></div>`).join("")}</div>
      <form id="mineForm" style="display:grid;gap:6px;margin-top:8px" autocomplete="off">
        <input class="input" id="mineName" placeholder="Name, e.g. GCB Bank" maxlength="60" required aria-label="Bank or service name" />
        <input class="input" id="mineSite" placeholder="Real website, e.g. gcbbank.com.gh" maxlength="120" required aria-label="Real website" />
        <button class="btn btn-primary btn-sm" type="submit">${icon("check")}Add</button>
      </form></details>
    ${trusted.length ? `<details class="disclosure"><summary>Trusted sites (${trusted.length}) ${icon("chevron-down")}</summary>
      <div style="display:grid;gap:6px;margin-top:8px">${trusted.map((t) => `<div class="row" style="justify-content:space-between"><code>${esc(t)}</code><button class="btn btn-ghost btn-xs" type="button" data-untrust="${esc(t)}">Remove</button></div>`).join("")}</div></details>` : ""}`;
  $("#lsOn").onclick = async () => { await store.set({ liveShield: !liveShield }); toast(liveShield ? "Live Shield is off. Reload open tabs to apply." : "Live Shield is on. Reload open tabs to protect them.", { type: "info" }); renderShield(); };
  $("#lsCloud").onclick = async () => { await store.set({ liveShieldCloud: !liveShieldCloud }); renderShield(); };
  $("#mineForm").onsubmit = async (e) => {
    e.preventDefault();
    const name = $("#mineName").value.trim();
    const domain = cleanDomain($("#mineSite").value);
    if (!name || !domain.includes(".")) { toast("Enter a name and a real website address.", { type: "warn" }); return; }
    await store.set({ myAccounts: [...myAccounts.filter((m) => m.domain !== domain), { name, domain }] });
    toast(`Protecting ${name} on every page.`, { type: "success" });
    renderShield();
  };
  $$("[data-unmine]").forEach((b) => (b.onclick = async () => { await store.set({ myAccounts: myAccounts.filter((m) => m.domain !== b.dataset.unmine) }); renderShield(); }));
  $$("[data-untrust]").forEach((b) => (b.onclick = async () => { await store.set({ trusted: trusted.filter((t) => t !== b.dataset.untrust) }); renderShield(); }));
}
globalThis.chrome?.storage?.onChanged?.addListener((changes, area) => { if (area === "local" && (changes.stats || changes.trusted || changes.myAccounts)) renderShield(); });
renderShield();
